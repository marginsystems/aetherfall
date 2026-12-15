import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {
  AETHER_BOUNCE_MAX_MEMORY_BYTES,
  buildBounceGroundGrid,
  extractBounceScene,
} from '../src/bounce-scene.js'
import {
  AETHER_BOUNCE_CUSTOM_GLSL,
  AETHER_BOUNCE_UNIFORMS,
  createAetherBounceController,
  patchWizardBounceMaterial,
} from '../src/bounce.js'
import { stone } from '../src/stone.js'
import {
  bakeBounceLight,
  bakeBounceLightInSlices,
  sampleBounceVolume,
} from '../src/three-kit/bounce-light/index.ts'
import { createBounceUniforms } from '../src/three-kit/bounce-light/three-adapter.ts'

const CHUNK_GRID = 80
const CHUNK_SIZE = 12
const WORLD_HALF = 480

function packRun(loMeters, hiMeters, mat) {
  const lo = Math.max(0, Math.min(1023, Math.round(loMeters * 8)))
  const hi = Math.max(0, Math.min(1023, Math.round(hiMeters * 8)))
  return (lo | (hi << 10) | (mat << 20)) >>> 0
}

function makeSyntheticWorld(columnFn, bounds, width = 48) {
  const chunks = new Map()
  const cx0 = Math.max(0, Math.floor((bounds.minX + WORLD_HALF) / CHUNK_SIZE))
  const cx1 = Math.min(
    CHUNK_GRID - 1,
    Math.floor((bounds.maxX - 1e-6 + WORLD_HALF) / CHUNK_SIZE),
  )
  const cz0 = Math.max(0, Math.floor((bounds.minZ + WORLD_HALF) / CHUNK_SIZE))
  const cz1 = Math.min(
    CHUNK_GRID - 1,
    Math.floor((bounds.maxZ - 1e-6 + WORLD_HALF) / CHUNK_SIZE),
  )
  const cellStep = CHUNK_SIZE / width

  for (let cz = cz0; cz <= cz1; cz++) {
    const tileMinZ = cz * CHUNK_SIZE - WORLD_HALF
    for (let cx = cx0; cx <= cx1; cx++) {
      const tileMinX = cx * CHUNK_SIZE - WORLD_HALF
      const colRuns = []
      let total = width * width + 1
      for (let lz = 0; lz < width; lz++) {
        const wz = tileMinZ + (lz + 0.5) * cellStep
        for (let lx = 0; lx < width; lx++) {
          const wx = tileMinX + (lx + 0.5) * cellStep
          const list = columnFn(wx, wz)
          colRuns.push(list)
          total += list.length
        }
      }
      const runs = new Uint32Array(total)
      let k = 0
      let u = width * width + 1
      for (const list of colRuns) {
        runs[k++] = u
        for (const r of list) runs[u++] = r
      }
      runs[k] = u
      chunks.set(cx + cz * CHUNK_GRID, { width, runs })
    }
  }

  return {
    chunks,
    top(x, z) {
      const list = columnFn(x, z)
      if (!list.length) return 0
      const last = list[list.length - 1]
      return ((last >> 10) & 1023) * 0.125
    },
  }
}

test('extractBounceScene extracts all 5 emissive IDs, skips water blockers, and emits abutting walls', () => {
  const world = makeSyntheticWorld(
    (x, z) => {
      const runs = [packRun(0, 10, 7)]
      // Tall water column should never produce a blocker.
      if (x >= -24 && x < -12 && z >= -12 && z < 12) {
        runs.push(packRun(10, 18, 11))
        return runs
      }
      // Solid stone wall spanning multiple coarse cells along Z at x in [0, 2).
      if (x >= 0 && x < 2 && z >= -12 && z < 12) {
        runs.push(packRun(10, 20, 21))
        return runs
      }
      // Warm amber lantern (31).
      if (x >= -8 && x < -6 && z >= -1 && z < 1) {
        runs.push(packRun(11, 13, 31))
      }
      // Molten lava pool (46).
      if (x >= 6 && x < 10 && z >= -2 && z < 2) {
        runs.push(packRun(10, 11, 46))
      }
      // Arcane void orb (48).
      if (x >= 6 && x < 8 && z >= 10 && z < 12) {
        runs.push(packRun(12, 14, 48))
      }
      // Cyan crystal spire (49) + core (50).
      if (x >= -8 && x < -6 && z >= 10 && z < 12) {
        runs.push(packRun(10, 13, 49))
        if (x >= -7.25 && x < -6.75 && z >= 10.75 && z < 11.25) {
          runs.push(packRun(13, 14, 50))
        }
      }
      return runs
    },
    { minX: -36, maxX: 36, minZ: -36, maxZ: 36 },
  )

  const scene = extractBounceScene(world, 0, 0, { span: 72 })
  assert.ok(scene.lights.length >= 4, 'expected emitters for amber, lava, void, and cyan')

  const hasColor = (pred) => scene.lights.some((l) => pred(l.color))
  assert.ok(
    hasColor(([r, g, b]) => r > 0.9 && g > 0.45 && b < 0.25),
    'expected amber (mat 31) emitter',
  )
  assert.ok(
    hasColor(([r, g, b]) => r > 0.9 && g < 0.35 && b < 0.1),
    'expected molten lava (mat 46) emitter',
  )
  assert.ok(
    hasColor(([r, g, b]) => r > 0.6 && g < 0.35 && b > 0.9),
    'expected arcane void (mat 48) emitter',
  )
  assert.ok(
    hasColor(([r, g, b]) => r < 0.25 && g > 0.75 && b > 0.9),
    'expected cyan crystal (mat 49/50) emitter',
  )

  // Water region must contain zero blockers.
  const waterBlocker = scene.blockers.find(
    (b) => b.minX < -12 && b.maxX > -24 && b.minZ < 12 && b.maxZ > -12,
  )
  assert.equal(waterBlocker, undefined, 'water must not generate solid blockers')

  // Stone wall at x in [0, 2), z in [-12, 12) must be sealed continuously with zero Z gaps.
  const wallBoxes = scene.blockers
    .filter((b) => b.minX <= 0.01 && b.maxX >= 1.99 && b.maxY >= 19.5)
    .sort((a, b) => a.minZ - b.minZ)
  assert.ok(wallBoxes.length >= 1, 'expected solid stone wall blocker')
  assert.ok(wallBoxes[0].minZ <= -11.9, 'wall starts at z = -12')
  assert.ok(
    wallBoxes[wallBoxes.length - 1].maxZ >= 11.9,
    'wall reaches z = +12',
  )
  for (let i = 1; i < wallBoxes.length; i++) {
    assert.ok(
      wallBoxes[i].minZ <= wallBoxes[i - 1].maxZ + 1e-4,
      'adjacent wall blocker boxes must abut with zero inset gap',
    )
  }
})

test('solid stone wall blocks light bleed and preserves lava vs cyan color separation', () => {
  const world = makeSyntheticWorld(
    (x, z) => {
      const runs = [packRun(0, 10, 7)]
      // Long opaque stone barrier at x in [-1, 1), y in [10, 26), z in [-30, 30).
      if (x >= -1 && x < 1 && z >= -30 && z < 30) {
        runs.push(packRun(10, 26, 21))
        return runs
      }
      // Molten lava on the -X side (x in [-7, -4), z in [-2, 2)).
      if (x >= -7 && x < -4 && z >= -2 && z < 2) {
        runs.push(packRun(10, 11, 46))
      }
      // Cyan crystal on the +X side (x in [4, 7), z in [-2, 2)).
      if (x >= 4 && x < 7 && z >= -2 && z < 2) {
        runs.push(packRun(10, 14, 49))
      }
      return runs
    },
    { minX: -36, maxX: 36, minZ: -36, maxZ: 36 },
  )

  const scene = extractBounceScene(world, 0, 0, { span: 72 })
  const volume = bakeBounceLight(scene)
  assert.ok(
    volume.stats.textureBytes <= AETHER_BOUNCE_MAX_MEMORY_BYTES,
    `GPU bytes ${volume.stats.textureBytes} must stay within 512 KB`,
  )

  const lavaSide = sampleBounceVolume(volume, -3, 12, 0, -1, 0, 0)
  const cyanSide = sampleBounceVolume(volume, 3, 12, 0, 1, 0, 0)

  assert.ok(
    lavaSide.irradiance[0] > 0.25,
    `expected strong red lava irradiance on -X side, got ${lavaSide.irradiance}`,
  )
  assert.ok(
    lavaSide.irradiance[0] > lavaSide.irradiance[2] * 3,
    `expected zero cyan bleed on lava side, got ${lavaSide.irradiance}`,
  )
  assert.ok(
    cyanSide.irradiance[2] > 0.25,
    `expected strong cyan irradiance on +X side, got ${cyanSide.irradiance}`,
  )
  assert.ok(
    cyanSide.irradiance[2] > cyanSide.irradiance[0] * 3,
    `expected zero lava bleed on cyan side, got ${cyanSide.irradiance}`,
  )

  // Verify sealed unlit side of a single-emitter wall has strictly zero bleed.
  const singleWorld = makeSyntheticWorld(
    (x, z) => {
      const runs = [packRun(0, 10, 7)]
      if (x >= -1 && x < 1 && z >= -36 && z < 36) {
        runs.push(packRun(10, 32, 21))
        return runs
      }
      if (x >= -6 && x < -4 && z >= -1 && z < 1) {
        runs.push(packRun(11, 13, 31))
      }
      return runs
    },
    { minX: -36, maxX: 36, minZ: -36, maxZ: 36 },
  )
  const singleVol = bakeBounceLight(
    extractBounceScene(singleWorld, 0, 0, { span: 72 }),
  )
  const lit = sampleBounceVolume(singleVol, -3, 12, 0, -1, 0, 0)
  const dark = sampleBounceVolume(singleVol, 4, 12, 0, -1, 0, 0)
  assert.ok(lit.irradiance[0] > 0.1, 'lit side should receive amber light')
  assert.equal(dark.irradiance[0], 0, 'dark side behind solid wall must have zero bleed R')
  assert.equal(dark.irradiance[1], 0, 'dark side behind solid wall must have zero bleed G')
  assert.equal(dark.irradiance[2], 0, 'dark side behind solid wall must have zero bleed B')
})

test('BounceGroundGrid follows terrain elevation while stripping narrow building spikes', () => {
  const world = makeSyntheticWorld(
    (x, z) => {
      // Wide plateau at y = 26 for x >= 12, valley at y = 10 for x < 12.
      const baseY = x >= 12 ? 26 : 10
      const runs = [packRun(0, baseY, 7)]
      // Narrow 6 m x 6 m tower in the valley should be stripped by morphological opening.
      if (x >= -15 && x < -9 && z >= -3 && z < 3) {
        runs.push(packRun(10, 28, 21))
      }
      // Valley amber light + plateau cyan light.
      if (x >= -24 && x < -22 && z >= -1 && z < 1) {
        runs.push(packRun(11, 13, 31))
      }
      if (x >= 26 && x < 28 && z >= -1 && z < 1) {
        runs.push(packRun(27, 29, 49))
      }
      return runs
    },
    { minX: -48, maxX: 48, minZ: -48, maxZ: 48 },
  )

  const grid = buildBounceGroundGrid(world, 0, 0, { span: 96 })
  const idx = (wx, wz) => {
    const c = Math.round(((wx - grid.minX) / grid.spanX) * (grid.cols - 1))
    const r = Math.round(((wz - grid.minZ) / grid.spanZ) * (grid.rows - 1))
    return grid.heights[r * grid.cols + c]
  }
  assert.equal(idx(-24, 0), 10, 'valley ground stays at y = 10')
  assert.equal(idx(-12, 0), 10, 'narrow tower roof spike is flattened to valley ground')
  assert.equal(idx(28, 0), 26, 'wide plateau stays at y = 26')

  const scene = extractBounceScene(world, 0, 0, { span: 96 })
  const volume = bakeBounceLight(scene)
  const valleySample = sampleBounceVolume(volume, -20, 12, 0, -1, 0, 0)
  const plateauSample = sampleBounceVolume(volume, 24, 28, 0, 1, 0, 0)
  assert.ok(
    valleySample.irradiance[0] > 0.15,
    'valley emitter illuminates valley layer above y = 10',
  )
  assert.ok(
    plateauSample.irradiance[2] > 0.15,
    'plateau emitter illuminates plateau layer above y = 26',
  )
})

test('stone.js shader anchors, uniform identity, and fragment sampler budget stay valid', () => {
  assert.doesNotMatch(
    AETHER_BOUNCE_CUSTOM_GLSL,
    /\bvarying\s+vec3\s+vBounceWorld\b/,
    'custom GLSL must not include orphan vBounceWorld varying',
  )
  const rock = stone(new Uint8Array(4 * 4 * 4), 4, 4)
  const frag = rock.material.fragmentShader

  assert.equal(
    rock.material.uniforms.uBounceStrength,
    AETHER_BOUNCE_UNIFORMS.uBounceStrength,
    'stone material must share live bounce strength uniform reference',
  )
  assert.ok(frag.includes('sampleBounceVolumeGpu('))
  assert.ok(frag.includes('vec3 albedo=c;'))
  const bounceIdx = frag.indexOf('sampleAetherBounce(w,n,albedo)')
  const lampIdx = frag.indexOf('if(m==31)')
  const lavaIdx = frag.indexOf('if(m==46||m==48)')
  const crystalIdx = frag.indexOf('if(m==49||m==50)')
  const fragOutIdx = frag.indexOf('gl_FragColor=vec4(c,1.);')
  assert.ok(bounceIdx > 0, 'stone fragment shader calls sampleAetherBounce')
  assert.ok(bounceIdx < lampIdx, 'bounce applies before mat 31 emissive overwrite')
  assert.ok(bounceIdx < lavaIdx, 'bounce applies before mat 46/48 emissive overwrite')
  assert.ok(bounceIdx < crystalIdx, 'bounce applies before mat 49/50 emissive overwrite')
  assert.ok(bounceIdx < fragOutIdx, 'bounce applies before final fog and output')

  const samplerMatches = frag.match(/\buniform\s+(?:lowp\s+|mediump\s+|highp\s+)?sampler(?:2D|3D)\b/g) ?? []
  assert.ok(
    samplerMatches.length <= 16,
    `stone fragment shader uses ${samplerMatches.length} samplers (must be <= 16)`,
  )
  assert.equal(samplerMatches.length, 6, 'expected 2 stone + 4 bounce fragment samplers')
})

test('patchWizardBounceMaterial chains customProgramCacheKey and onBeforeCompile cleanly', () => {
  const uniforms = createBounceUniforms()
  const twillMat = new T.MeshStandardMaterial({ color: 0x4934ae, roughness: 0.995 })
  let prevCalled = 0
  twillMat.customProgramCacheKey = () => 'twill-1.18-true'
  twillMat.onBeforeCompile = (shader) => {
    prevCalled++
    shader.uniforms.twill = { value: null }
    shader.fragmentShader =
      'uniform sampler2D twill;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight += vec3(0.01);\n#include <opaque_fragment>',
      )
  }

  patchWizardBounceMaterial(twillMat, uniforms)
  // Idempotent second call should not double-wrap key or hook.
  patchWizardBounceMaterial(twillMat, uniforms)
  assert.equal(twillMat.customProgramCacheKey(), 'twill-1.18-true|bounce-light')

  const shader = {
    uniforms: {},
    vertexShader: T.ShaderLib.standard.vertexShader,
    fragmentShader: T.ShaderLib.standard.fragmentShader,
  }
  twillMat.onBeforeCompile(shader, null)
  assert.equal(prevCalled, 1, 'previous onBeforeCompile hook runs exactly once')
  assert.ok(shader.vertexShader.includes('varying vec3 vBounceWorld;'))
  assert.ok(shader.fragmentShader.includes('sampleBounceVolumeGpu('))
  assert.ok(shader.fragmentShader.includes('outgoingLight += vec3(0.01);'))
  assert.equal(shader.uniforms.uBounceStrength, uniforms.uBounceStrength)

  const samplers =
    shader.fragmentShader.match(
      /\buniform\s+(?:lowp\s+|mediump\s+|highp\s+)?sampler(?:2D|3D)\b/g,
    ) ?? []
  assert.ok(
    samplers.length <= 16,
    `patched wizard shader uses ${samplers.length} samplers (must be <= 16)`,
  )
})

test('controller handles sliced rebake cancellation, arrival ramp, instant toggle, and disposal', async () => {
  const uniforms = createBounceUniforms()
  const controller = createAetherBounceController({ uniforms, arrivalSeconds: 0.65 })
  const makeScene = (x, color) => ({
    lights: [{ kind: 'point', position: [x, 2, 0], color, power: 40, reach: 20 }],
    blockers: [],
    settings: {
      bounds: { minX: -24, maxX: 24, minZ: -24, maxZ: 24 },
      pageMetres: 12,
      heights: [0.8, 3.5, 9.5, 22.0],
      topFade: [24.0, 38.0],
      maxMemoryBytes: AETHER_BOUNCE_MAX_MEMORY_BYTES,
      includeAutoBounce: false,
      sliceMs: 1,
    },
  })

  // Also verify direct bakeBounceLightInSlices runs cleanly.
  const directVol = await bakeBounceLightInSlices(makeScene(0, [1, 0.5, 0.1]))
  assert.ok(directVol !== null && directVol.stats.pageCount > 0)

  // Launch two overlapping rebakes; the first must be canceled cleanly.
  const firstPromise = controller.rebake(makeScene(-6, [1, 0.2, 0.05]))
  const secondPromise = controller.rebake(makeScene(6, [0.1, 0.86, 1.0]))
  const [firstResult, secondResult] = await Promise.all([firstPromise, secondPromise])
  assert.equal(firstResult, null, 'superseded rebake must abort and resolve null')
  assert.ok(secondResult !== null, 'latest rebake must complete')
  assert.equal(controller.stats().ready, true)

  // Arrival ramps smoothly from 0 to 1 over 0.65 s.
  assert.equal(controller.update(1.0), 0)
  const mid = controller.update(1.325)
  assert.ok(mid > 0.45 && mid < 0.55, `expected ~0.5 mid-arrival, got ${mid}`)
  const full = controller.update(1.7)
  assert.equal(full, 1)

  // Instant setEnabled(false -> true) without resetting arrival.
  assert.equal(controller.setEnabled(false), 0)
  assert.equal(uniforms.uBounceStrength.value, 0)
  controller.update(2.0)
  assert.equal(uniforms.uBounceStrength.value, 0)
  assert.equal(controller.setEnabled(true), 1)
  assert.equal(uniforms.uBounceStrength.value, 1)

  // Dispose aborts in-flight rebake and clears GPU volume.
  const thirdPromise = controller.rebake(makeScene(0, [1, 0.6, 0.2]))
  controller.dispose()
  const thirdResult = await thirdPromise
  assert.equal(thirdResult, null, 'dispose must abort in-flight rebake')
  assert.equal(uniforms.uBounceStrength.value, 0)
  assert.equal(controller.stats().ready, false)
})
