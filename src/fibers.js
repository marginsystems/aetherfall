import { locks } from './locks.js'
import * as T from 'three'
const { sin, cos, sqrt, abs, PI } = Math
function seeded() {
  let seed = 59173
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
// Each curl has a guide, a darker underlayer, and individual guard hairs.
// Per-strand roots let the shader bend the ends without sliding the hairline.
export function groom(head) {
  const pos = [],
    tan = [],
    attrs = [],
    roots = [],
    guides = [],
    idx = [],
    rand = seeded(),
    jitter = () => rand() - 0.5
  function fiber(path, width, value, kind, row, n = 16) {
    const start = pos.length / 3,
      root = path(0),
      centre = guides[row].path,
      // Store the fibre compliance in the fractional part of the node id.
      softness = 0.5 + jitter() * (width < 0.0016 ? 0.88 : 0.28)
    let a = root,
      b = root
    for (let j = 0; j <= n; j++) {
      const t = j / n,
        c = path(Math.min(1, (j + 1) / n))
      // A round follicle narrows progressively toward its tip.
      const r = width * (1 - 0.97 * t ** 2.5) * (0.88 + 0.12 * sin(PI * t))
      for (const s of [-1, 1]) {
        pos.push(...b)
        tan.push(c[0] - a[0], c[1] - a[1], c[2] - a[2])
        attrs.push(t, s * r, value, kind)
        roots.push(
          b[0] - root[0] - centre[j][0] + centre[0][0],
          b[1] - root[1] - centre[j][1] + centre[0][1],
          b[2] - root[2] - centre[j][2] + centre[0][2],
          row * 17 + j + softness,
        )
      }
      const k = start + 2 * j
      if (j < n) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
      a = b
      b = c
    }
  }
  // Offset a cluster around its centreline. The finer hairs are less tightly
  // bound to the guide and progressively escape onto the silhouette.
  function lock(count, kind, guide, shade, segments, thickness) {
    const row = guides.length
    const path = Array.from({ length: segments + 1 }, (_, j) =>
      guide((0.957 * j) / segments, 0, 0),
    )
    guides.push({ path, kind, phase: row * 2.39996 })
    for (let j = 0; j < count; j++) {
      const fine = j % 7 === 0,
        angle = rand() * 6.2831853,
        rad = sqrt(rand()),
        w = rad * cos(angle),
        d = rad * sin(angle)
      const stray = fine ? 1.9 : 1,
        f = rand() * 6.28,
        ripple = 9 + rand() * 13
      const reach =
        0.92 + 0.107 * jitter() + 0.047 * (1 - rad) + (fine ? 0.106 : 0)
      const tone =
        (shade + 0.26 * jitter() + 0.063 * sin(f * 3)) *
        (0.88 + 0.16 * (1 - rad))
      fiber(
        (t) => {
          const q = t * reach,
            spread = (1 - 0.76 * t * t) * (1 + (stray - 1) * t * 1.65)
          const [x, y, z] = guide(q, w * spread, d * spread)
          const rough = (0.00076 + 0.00162 * t) * stray
          return [
            x + rough * sin(t * ripple + f),
            y + rough * cos(t * ripple * 0.77 + f),
            z + rough * sin(t * ripple * 1.27 - f),
          ]
        },
        thickness * (fine ? 0.38 : j % 5 === 1 ? 1.42 : 0.77 + 0.36 * rand()),
        tone,
        kind,
        row,
        segments,
      )
    }
  }
  // Overlapping, uneven waves down the nape. Shorter layers sit on top.
  for (let layer = 0; layer < 2; layer++) {
    const count = layer ? 17 : 21
    for (let i = 0; i < count; i++) {
      const a = (i / (count - 1) - 0.5) * 3.78 + 0.041 * sin(i * 7 + layer),
        h = rand() * 6.28
      const length =
        0.82 -
        0.163 * layer -
        0.105 * abs(sin(a)) +
        0.135 * jitter() +
        0.042 * cos(i * 4)
      const bend = 0.034 + 0.029 * rand(),
        dir = sin(a)
      lock(
        layer ? 37 : 57,
        1,
        (t, w, d) => {
          const wave = t * (9.7 + 1.26 * sin(h)) + h
          const radius =
            0.222 +
            0.103 * sin(t * 2.55) +
            0.054 * layer +
            0.036 * d +
            bend * sin(wave) * (0.28 + 0.72 * t)
          const curl =
            0.046 * w + 0.034 * sin(wave + 0.7) + 0.019 * t * cos(t * 17 + h)
          const fall = t * t * (3 - 2 * t)
          return [
            sin(a) * (radius + 0.089 * fall) +
              cos(a) * curl +
              0.041 * sin(t * 7 + h) * t,
            0.153 - length * t + 0.018 * w - 0.021 * cos(wave) * t,
            0.027 +
              cos(a) * radius -
              sin(a) * curl +
              (0.16 + 0.139 * abs(dir)) * fall +
              0.042 * t * sin(wave + h),
          ]
        },
        0.83 + 0.094 * layer + 0.079 * cos(i * 5),
        16,
        0.00296,
      )
    }
  }
  // Split the beard in soft, overlapping sections rather than cutting it
  // straight across the chin. Keep the longest curls near the middle.
  for (let layer = 0; layer < 2; layer++)
    for (let i = -7; i <= 7; i++) {
      const q = i / 7 + 0.045 * jitter(),
        a = abs(q),
        phase = rand() * 6.28
      const length = 0.571 - 0.235 * a ** 1.6 - 0.122 * layer + 0.085 * jitter()
      const bend = 0.016 + 0.015 * rand()
      lock(
        layer ? 26 : 43,
        2,
        (t, w, d) => {
          const twist = t * (10 + 3 * a) + phase,
            roll = t * (0.3 + 0.7 * t)
          return [
            0.188 * q * (1 + 0.14 * sin(t * 4.6) - 0.41 * t * t) +
              w * 0.033 +
              bend * sin(twist) * (0.4 + 0.61 * t) +
              0.011 * t * cos(twist * 1.71) +
              0.021 * sin(t * 5 + q * 3) * roll,
            -0.098 +
              0.069 * a * a -
              length * t +
              0.018 * d +
              0.016 * sin(twist * 0.7) * t,
            -0.202 +
              0.082 * q * q -
              0.181 * sin(t * 1.83) -
              0.034 * layer -
              0.031 * d +
              0.017 * cos(twist) +
              0.014 * t * cos(15 * t + q * 7),
          ]
        },
        0.78 + 0.13 * layer + 0.069 * cos(4 * i),
        16,
        0.00256,
      )
    }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      // Tapered sideburns and wisps that just graze the ears.
      lock(
        44,
        3,
        (t, w, d) => [
          side *
            (0.19 +
              0.016 * i +
              0.029 * sin(3.45 * t) +
              w * 0.02 +
              0.012 * sin(8 * t + i)),
          0.153 - t * (0.309 + 0.046 * i) + 0.018 * d,
          -0.127 + 0.028 * i + 0.027 * d - 0.047 * t + 0.021 * cos(t * 7 + i),
        ],
        0.86,
        12,
        0.00194,
      )
    }
    for (let i = 0; i < 5; i++) {
      const q = i / 4,
        h = rand() * 5
      lock(
        44,
        4,
        (t, w, d) => [
          side *
            (-0.007 +
              0.018 * w +
              (0.182 + 0.059 * q) * t +
              0.004 * sin(9 * t + h)),
          -0.096 -
            0.022 * q +
            0.014 * w +
            0.014 * d -
            0.077 * t +
            0.099 * q * t ** 3 +
            0.025 * sin(t * 5.8 + h * 0.15) * t +
            0.012 * q * sin(t * 8),
          -0.276 -
            0.025 * q -
            0.056 * sin(t * 3.54) +
            0.068 * t * t +
            0.018 * d +
            0.009 * sin(8 * t + h),
        ],
        1.02 + 0.045 * q,
        13,
        0.00228,
      )
    }
    for (let i = 0; i < 3; i++)
      lock(
        43,
        5,
        (t, w, d) => [
          side * (0.018 + 0.014 * w + (0.14 + 0.017 * i) * t),
          0.052 +
            0.009 * i +
            0.03 * sin(3.65 * t) +
            0.013 * w +
            0.014 * t ** 5 +
            0.005 * sin(8 * t + i),
          -0.242 + 0.074 * t * t + 0.009 * d - 0.004 * i,
        ],
        0.98,
        8,
        0.00189,
      )
  }
  const g = new T.BufferGeometry()
  for (const [key, arr, n] of [
    ['position', pos, 3],
    ['strand', tan, 3],
    ['fiber', attrs, 4],
    ['anchor', roots, 4],
  ])
    g.setAttribute(key, new T.Float32BufferAttribute(arr, n))
  g.setIndex(idx)
  g.boundingSphere = new T.Sphere(new T.Vector3(0, -0.28, 0), 1.42)
  const solver = locks(guides)
  const boneMap = new T.DataTexture(
    solver.data,
    solver.width,
    solver.height,
    T.RGBAFormat,
    T.FloatType,
  )
  boneMap.minFilter = boneMap.magFilter = T.NearestFilter
  boneMap.generateMipmaps = false
  const energy = { value: new T.Vector4() },
    flame = { value: new T.Color() }
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { bones: { value: boneMap }, energy, flame },
    vertexShader: `
 attribute vec3 strand;
 attribute vec4 fiber,anchor;
 uniform sampler2D bones;uniform vec4 energy;
 uniform vec3 flame;
 varying vec3 silver;
 varying float across;
 vec3 bend(vec3 d,vec4 frame){
   float down=d.y*frame.x-d.z*frame.y;
   return vec3(d.x*frame.z-down*frame.w,d.x*frame.w+down*frame.z,d.y*frame.y+d.z*frame.x);
 }
 void main(){
   float t=fiber.x,kind=fiber.w,charge=energy.y,burst=energy.z;
   int node=int(anchor.w);
   ivec2 address=ivec2(2*(node%17),node/17);
   vec3 offset=texelFetch(bones,address,0).xyz;
   vec4 frame=texelFetch(bones,address+ivec2(1,0),0);
   float give=1.+(fract(anchor.w)-.5)*(.092*t);
   vec3 p=position+offset*give+bend(anchor.xyz,frame)-anchor.xyz;
   vec3 dir=bend(normalize(strand),frame);
   vec3 eye=-(modelViewMatrix*vec4(p,1.)).xyz;
   vec3 sight=normalize(eye),tanV=normalize(normalMatrix*dir);
   vec3 edge=normalize(cross(sight,tanV)+vec3(.00001));
   gl_Position=projectionMatrix*vec4(-eye+edge*fiber.y,1.);
   across=sign(fiber.y);
   // Cool sky and warm staff highlights fall on opposite sides of a curl.
   vec3 moon=normalize(mat3(viewMatrix)*vec3(.72,.85,-.52));
   vec3 lamp=normalize(normalMatrix*vec3(.91,.16,-.47));
   float k=dot(normalize(sight+moon),tanV);
   float m=dot(normalize(sight+lamp),tanV);
   float moonSheen=.31*exp(-18.*(k+.18)*(k+.18))+.23*exp(-81.*(k-.11)*(k-.11));
   float warmth=(.084+.18*exp(-23.*(m-.22)*(m-.22)))*smoothstep(-.34,.52,p.x);
   float shade=mix(.39,.97,smoothstep(.025,.42,t));
   if(kind>1.5)shade=.55+.38*smoothstep(.02,.48,t);
   if(kind>3.5)shade=.89;
   float rim=smoothstep(.22,.48,abs(p.x));
   float brightness=fiber.z*shade;
   if(kind>1.5 && kind<2.5)brightness*=.75+.28*smoothstep(.13,.41,t);
   if(kind>3.5 && kind<4.5)brightness*=1.1;
   vec3 base=mix(vec3(.168,.169,.244),vec3(.685,.69,.746),smoothstep(.51,1.11,fiber.z));
   silver=brightness*(base+vec3(.62,.86,1.12)*moonSheen+vec3(.034,.117,.21)*rim);
   silver+=flame*brightness*(warmth+.08*charge+.12*burst);
 }`,
    fragmentShader: `
 varying vec3 silver;
 varying float across;
 void main(){
   gl_FragColor=vec4(silver*(1.-.14*min(1.,across*across)),1.);
   #include <colorspace_fragment>
 }`,
  })
  head.add(new T.Mesh(g, mat))
  function render(air, color) {
    boneMap.needsUpdate = true
    energy.value.set(air.time, air.charge, air.burst, air.power)
    flame.value.set(color)
  }
  return { solver, render }
}

// Red and green store the slopes of interlocking yarn, blue the colour of
// the yarn and alpha a wider mottled dye variation. All channels tile.
let weaveMap
function makeTwill() {
  const n = 512,
    buf = new Uint8Array(n * n * 4),
    rand = seeded()
  const yarn = Array.from({ length: 128 }, () => rand() - 0.5)
  const heights = new Float32Array(n * n)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = x + y * n,
        a = x >> 2,
        b = y >> 2,
        over = ((a - b) & 3) < 2
      const u = ((x + 0.5) * PI) / 2,
        v = ((y + 0.5) * PI) / 2
      const cord = over ? u : v,
        grain = sin(0.5 * cord) ** 2
      const shade = yarn[over ? a : b],
        fuzz = rand() - 0.5
      const s = (x * PI) / 256,
        t = (y * PI) / 256
      heights[i] =
        grain * 0.63 + 0.22 * shade + 0.15 * fuzz + 0.09 * sin((u - v) * 0.25)
      buf[4 * i + 2] = Math.min(
        255,
        130 +
          67 * (grain - 0.5) +
          68 * shade +
          79 * fuzz +
          14 * cos((u - v) * 0.25),
      )
      buf[4 * i + 3] =
        128 +
        38 * sin(6 * s + sin(5 * t)) * cos(7 * t) +
        30 * sin(13 * t + 2 * sin(7 * s)) +
        19 * cos(26 * s + 9 * t) +
        13 * sin(s * 32 - t * 56)
    }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = x + y * n
      buf[i * 4] =
        128 +
        108 *
          (heights[y * n + ((x + 1) & 511)] - heights[y * n + ((x - 1) & 511)])
      buf[i * 4 + 1] =
        128 +
        108 *
          (heights[x + ((y + 1) & 511) * n] - heights[x + ((y - 1) & 511) * n])
    }
  const tex = new T.DataTexture(buf, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}
export function textile(color, scale = 1) {
  return nap(
    new T.MeshStandardMaterial({ color, roughness: 0.995, side: T.DoubleSide }),
    scale,
  )
}
export function nap(mat, scale = 1, embroidery) {
  weaveMap ??= makeTwill()
  mat.customProgramCacheKey = () => 'twill-' + scale + '-' + !!embroidery
  mat.onBeforeCompile = (s) => {
    if (embroidery) embroidery(s)
    s.uniforms.twill = { value: weaveMap }
    s.vertexShader =
      'varying vec2 loom;\n' +
      s.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\nloom=uv;',
      )
    s.fragmentShader =
      'varying vec2 loom;uniform sampler2D twill;\n' +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
     vec2 st=loom*vec2(${scale.toFixed(3)},${(scale * (embroidery ? 1.08 : 0.73)).toFixed(3)});
     vec4 grain=texture2D(twill,st)-.5;
     vec4 ply=texture2D(twill,.294*st)-.5;
     float dye=texture2D(twill,.488*st+grain.xy*.002).a-.5;
     // Recover the fabric axes from the live surface. These rotate with a fold
     // even when the robe is viewed from underneath.
     vec3 dpX=dFdx(-vViewPosition),dpY=dFdy(-vViewPosition);
     vec2 du=dFdx(st),dv=dFdy(st);
     vec3 weft=dpX*dv.y-dpY*du.y,warp=dpY*du.x-dpX*dv.x;
     float orient=sign(du.x*dv.y-du.y*dv.x);
     weft*=orient*inversesqrt(max(1.e-20,dot(weft,weft)));
     warp*=orient*inversesqrt(max(1.e-20,dot(warp,warp)));
     float pile=grain.b*.92+ply.b*.71+grain.a*.61+dye*.32;
     // Short heather fibres at a second scale keep the ribbing readable
     // when individual threads are smaller than a pixel.
     float fibreNoise=texture2D(twill,st*vec2(.25,.086)).b-.5;
     pile+=.57*fibreNoise;
     vec2 slope=.56*grain.xy+.215*ply.xy;
     vec3 clothN=normal;
     normal=normalize(normal-weft*slope.x-warp*slope.y);
     diffuseColor.rgb*=max(.39,1.+pile);
     // Broad, low ridges of the stitched pattern break up smooth highlights.
     #ifdef USE_MAP
       float stitch=smoothstep(.077,.47,diffuseColor.g);
       float ridge=sin(loom.x*1496.+loom.y*569.)*(1.-smoothstep(.001,.006,fwidth(loom.x)));
       diffuseColor.rgb*=1.+.24*stitch*ridge;
       normal=normalize(normal-.13*weft*stitch*ridge);
     #endif
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
     vec3 eyeDir=normalize(vViewPosition);
     float graze=1.-clamp(dot(clothN,eyeDir),0.,1.);
     float comb=1.-abs(dot(eyeDir,warp));
     float sheen=(.42+.58*comb)*pow(graze,2.35);
     vec3 napTint=sqrt(max(diffuseColor.rgb,vec3(.001)));
     outgoingLight+=sheen*(.82+grain.b+ply.b*.52)*(.255*napTint+vec3(.028,.046,.075));
     #include <opaque_fragment>`,
        )
  }
  return mat
}
