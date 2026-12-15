import * as T from 'three'
import {
  BOUNCE_FRAGMENT_HEADER,
  BOUNCE_SHADER,
  bakeBounceLightAsync,
  createBounceArrival,
} from './three-kit/bounce-light/index.ts'
import {
  clearBounceVolume,
  createBounceUniforms,
  installBounceVolume,
  patchStandardMaterial,
  setBounceStrength,
  setBounceWetness,
} from './three-kit/bounce-light/three-adapter.ts'

export const AETHER_BOUNCE_ARRIVAL_SECONDS = 0.65

export const AETHER_BOUNCE_TUNING = {
  diffuseGain: 2.55,
  ambientFloor: 0.14,
  specularGain: 0.82,
  wetSpecularBoost: 1.35,
  wetRoadSheen: 0.55,
  clearcoatGain: 0.85,
}

export const AETHER_BOUNCE_UNIFORMS = createBounceUniforms(AETHER_BOUNCE_TUNING)

const BOUNCE_HEADER_NO_VARYING = BOUNCE_FRAGMENT_HEADER.replace(
  /^varying\s+vec3\s+vBounceWorld;\s*\n?/m,
  '',
)

export const AETHER_BOUNCE_CUSTOM_GLSL = [
  BOUNCE_HEADER_NO_VARYING,
  'vec3 sampleAetherBounce( vec3 worldPos, vec3 worldN, vec3 albedo ) {',
  `  if ( uBounceStrength <= ${BOUNCE_SHADER.minStrength.toFixed(3)} ) return vec3( 0.0 );`,
  '  vec3 n = normalize( worldN );',
  `  vec3 sampleAt = worldPos + n * mix( ${BOUNCE_SHADER.sampleOffset.toFixed(2)}, ${BOUNCE_SHADER.groundSampleOffset.toFixed(2)}, abs( n.y ) );`,
  '  vec4 irradTap;',
  '  vec4 dirTap;',
  '  float topAtten = sampleBounceVolumeGpu( sampleAt, irradTap, dirTap );',
  `  if ( topAtten <= ${BOUNCE_SHADER.minTopAtten.toFixed(4)} ) return vec3( 0.0 );`,
  '  vec3 irrad = irradTap.rgb * irradTap.rgb * uBounceParams.y * topAtten;',
  '  vec3 dirVec = clamp( ( dirTap.rgb * 255.0 - 128.0 ) / 127.0, -1.0, 1.0 );',
  '  float dirLen = min( length( dirVec ), 1.0 );',
  `  vec3 dominant = dirLen > ${BOUNCE_SHADER.minDirLen.toFixed(3)} ? dirVec / dirLen : vec3( 0.0, 1.0, 0.0 );`,
  '  float facing = max( 0.0, dot( n, dominant ) );',
  `  float wrap = max( uBounceFadeGains.w, irradTap.a * ${BOUNCE_SHADER.bounceWrap.toFixed(2)} );`,
  '  float diffuseWeight = mix( wrap, 1.0, mix( 1.0 - dirLen, facing, dirLen ) );',
  '  vec3 diffuse = irrad * diffuseWeight * ( albedo + vec3( 0.032 ) ) * ( 0.31830988618 * uBounceFadeGains.z );',
  '  vec3 viewDir = normalize( cameraPosition - worldPos );',
  '  vec3 refl = reflect( -viewDir, n );',
  '  float specLobe = pow( max( dot( refl, dominant ), 0.0 ), 8.0 );',
  `  float specIso = mix( ${BOUNCE_SHADER.specIsoFloor.toFixed(2)}, specLobe, dirLen );`,
  '  float fresnel = 0.05 + 0.38 * pow( max( 1.0 - max( dot( n, viewDir ), 0.0 ), 0.0 ), 4.0 );',
  '  vec3 spec = irrad * specIso * fresnel * uBounceSpecGains.x * 0.32;',
  '  vec3 total = diffuse + spec;',
  '  float peak = max( total.r, max( total.g, total.b ) );',
  '  total /= ( 1.0 + peak * 0.42 );',
  '  return total * uBounceStrength;',
  '}',
].join('\n')

export function patchWizardBounceMaterial(
  material,
  uniforms = AETHER_BOUNCE_UNIFORMS,
) {
  if (material instanceof T.MeshStandardMaterial) {
    return patchStandardMaterial(material, uniforms)
  }
  return material
}

export function applyWizardBounceMaterials(
  root,
  uniforms = AETHER_BOUNCE_UNIFORMS,
) {
  if (!root || typeof root.traverse !== 'function') return
  root.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    for (const mat of mats) {
      if (mat instanceof T.MeshStandardMaterial) {
        patchWizardBounceMaterial(mat, uniforms)
      }
    }
  })
}

export function createAetherBounceController(options = {}) {
  const uniforms = options.uniforms ?? AETHER_BOUNCE_UNIFORMS
  const arrival = createBounceArrival({
    seconds: options.arrivalSeconds ?? AETHER_BOUNCE_ARRIVAL_SECONDS,
  })
  if (typeof options.wetness === 'number') {
    setBounceWetness(uniforms, options.wetness)
  }

  let enabled = true
  let disposed = false
  let baking = false
  let bakeSeq = 0
  let arrivalToken = 0
  let abortController = null
  let gpuVolume = null
  let lastVolume = null
  let lastBlockerCount = 0
  let lastCenter = [0, 0]
  let lastElapsed = 0

  function syncStrength() {
    if (disposed) return 0
    const next = enabled ? arrival.currentStrength() : 0
    setBounceStrength(uniforms, next)
    return next
  }

  async function rebake(scene, opts = {}) {
    if (disposed || !scene) return null
    const keepCurrent = Boolean(opts.keepCurrent) && gpuVolume !== null && arrival.isReady()
    if (abortController) {
      abortController.abort()
      abortController = null
    }
    const mySeq = ++bakeSeq
    const controller = new AbortController()
    abortController = controller
    baking = true

    if (Array.isArray(opts.center) && opts.center.length >= 2) {
      lastCenter = [opts.center[0], opts.center[1]]
    } else if (scene.settings?.bounds) {
      const b = scene.settings.bounds
      lastCenter = [(b.minX + b.maxX) * 0.5, (b.minZ + b.maxZ) * 0.5]
    }

    let myArrivalToken = arrivalToken
    if (!keepCurrent) {
      myArrivalToken = arrival.begin()
      arrivalToken = myArrivalToken
      setBounceStrength(uniforms, 0)
    }

    let volume = null
    try {
      // Single-file dist/index.html uses inline JS with no external worker file URL,
      // so always bake asynchronously via built-in time-sliced bakeBounceLightInSlices.
      volume = await bakeBounceLightAsync(scene, {
        useWorker: false,
        signal: controller.signal,
      })
    } finally {
      if (abortController === controller) {
        abortController = null
        baking = false
      }
    }

    if (disposed || controller.signal.aborted || mySeq !== bakeSeq || volume === null) {
      return null
    }

    gpuVolume = installBounceVolume(uniforms, volume, gpuVolume)
    lastVolume = volume
    lastBlockerCount = scene.blockers?.length ?? 0

    if (!keepCurrent) {
      arrival.markReady(myArrivalToken)
      syncStrength()
    } else {
      syncStrength()
    }

    return volume
  }

  function update(elapsedSeconds) {
    if (disposed) return 0
    if (Number.isFinite(elapsedSeconds)) lastElapsed = elapsedSeconds
    if (arrival.isReady()) {
      arrival.update(1, lastElapsed)
    }
    return syncStrength()
  }

  function setEnabled(next) {
    enabled = Boolean(next)
    return syncStrength()
  }

  function setWetness(next) {
    if (!disposed) setBounceWetness(uniforms, next)
  }

  function stats() {
    const s = lastVolume?.stats
    return {
      enabled,
      baking,
      ready: !disposed && arrival.isReady(),
      strength: uniforms.uBounceStrength.value,
      center: lastCenter.slice(),
      pageCount: s?.pageCount ?? 0,
      textureBytes: s?.textureBytes ?? 0,
      bakeMs: s?.bakeMs ?? 0,
      innerCells: s?.innerCells ?? 0,
      dirInnerCells: s?.dirInnerCells ?? 0,
      lightCount: s?.lightCount ?? 0,
      patchCount: s?.patchCount ?? 0,
      blockerCount: lastBlockerCount,
    }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    bakeSeq++
    if (abortController) {
      abortController.abort()
      abortController = null
    }
    baking = false
    arrival.reset()
    clearBounceVolume(uniforms, gpuVolume)
    gpuVolume = null
    lastVolume = null
  }

  return {
    uniforms,
    rebake,
    update,
    setEnabled,
    setWetness,
    stats,
    dispose,
  }
}
