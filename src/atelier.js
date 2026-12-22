import * as T from 'three'
const { sin, cos, PI, abs, exp, sqrt, pow } = Math,
  tau = PI * 2
const clamp = (x) => Math.max(0, Math.min(1, x)),
  bell = (x) => exp(-x * x)
const vec = (...p) => new T.Vector3(...p)
const rgb = (hex) => new T.Color(hex)
// Each part is a single indexed surface batch in its joint's local space.
function surface() {
  const pos = [],
    tex = [],
    tint = [],
    idx = []
  function grid(m, n, fn) {
    const start = pos.length / 3
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= m; i++) {
        const u = i / m,
          v = j / n,
          [x, y, z, c, gain = 1] = fn(u, v)
        pos.push(x, y, z)
        tex.push(u, v)
        const color = typeof c === 'number' ? rgb(c) : c
        tint.push(color.r * gain, color.g * gain, color.b * gain)
        const a = start + j * (m + 1) + i,
          b = a + m + 1
        if (i < m && j < n) idx.push(a, b, a + 1, a + 1, b, b + 1)
      }
  }
  function sweep(path, r, c, n = 14, m = 8) {
    const line = new T.CatmullRomCurve3(path.map((p) => vec(...p)))
    const frame = line.computeFrenetFrames(n, false)
    const pts = line.getSpacedPoints(n)
    grid(m, n, (u, t) => {
      const j = Math.round(t * n),
        a = tau * u,
        w = typeof r === 'function' ? r(t) : r
      const p = pts[j]
        .clone()
        .addScaledVector(frame.normals[j], cos(a) * w)
        .addScaledVector(frame.binormals[j], sin(a) * w)
      return [...p.toArray(), c, 0.83 + 0.17 * sin(PI * t)]
    })
  }
  function oval(center, size, c) {
    grid(18, 12, (u, v) => {
      const a = tau * u,
        b = PI * (v - 0.5)
      return [
        center[0] + size[0] * sin(a) * cos(b),
        center[1] + size[1] * sin(b),
        center[2] - size[2] * cos(a) * cos(b),
        c,
      ]
    })
  }
  function finish() {
    const g = new T.BufferGeometry()
    for (const [name, array, size] of [
      ['position', pos, 3],
      ['uv', tex, 2],
      ['color', tint, 3],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(array, size))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }
  return { grid, sweep, oval, finish }
}
function attach(parent, batch, material) {
  const mesh = new T.Mesh(batch.finish(), material)
  parent.add(mesh)
  return mesh
}
// Mip-filtered grain with two scales of dyed mottling and pitted highlights.
let grain
function hide(skin = false) {
  if (!grain) {
    const n = 256,
      data = new Uint8Array(n * n * 4)
    let seed = 7315
    const rand = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = (tau * x) / n,
          v = (tau * y) / n,
          i = (x + y * n) * 4
        const stain =
          sin(u * 5 + sin(v * 7)) * sin(v * 4 + cos(u * 6)) +
          0.51 * cos(13 * u + 22 * v + sin(5 * v))
        const pore = rand() ** 6
        data[i] = Math.min(255, 188 + rand() * 40 + stain * 23 - pore * 88)
        data[i + 1] = Math.min(255, 180 + rand() * 52 + stain * 19 - pore * 51)
        data[i + 2] = Math.min(255, 184 + rand() * 49 + stain * 24 - pore * 69)
        data[i + 3] = 255
      }
    grain = new T.DataTexture(data, n, n)
    grain.wrapS = grain.wrapT = T.RepeatWrapping
    grain.generateMipmaps = true
    grain.minFilter = T.LinearMipmapLinearFilter
    grain.magFilter = T.LinearFilter
    grain.needsUpdate = true
  }
  const mat = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: skin ? 0.99 : 0.94,
    map: grain,
    bumpMap: grain,
    bumpScale: skin ? 0.0014 : 0.0026,
  })
  if (skin) {
    mat.customProgramCacheKey = () => 'warm-skin'
    mat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    // Warm fill under the brim, with restrained highlights from the staff.
    float rim=pow(max(1.-abs(dot(normal,normalize(vViewPosition))),0.),2.);
    outgoingLight=outgoingLight*.84+diffuseColor.rgb*vec3(.31,.19,.15)*(1.+rim);
    outgoingLight=outgoingLight/(1.+outgoingLight*.58);
    #include <opaque_fragment>`,
      )
    }
  }
  return mat
}
export function sculpt(head) {
  const skull = surface(),
    eyes = surface()
  // Cheek and brow planes transition continuously into a hooked bridge.
  const base = rgb(0xe3a080),
    blush = rgb(0xd47b65),
    shadow = rgb(0x914753)
  skull.grid(160, 96, (u, v) => {
    const a = (u - 0.5) * tau,
      b = (v - 0.5) * PI,
      y = 0.277 * sin(b)
    const x = 0.242 * cos(b) * sin(a) * (1 - 0.15 * clamp(-y * 7)),
      q = abs(x),
      f = clamp(cos(a) * 2)
    const gauss = (cx, cy, w, h) => bell((q - cx) / w) * bell((y - cy) / h)
    const socket = gauss(0.091, 0.019, 0.058, 0.038),
      brow = gauss(0.084, 0.069, 0.083, 0.028),
      bridge = gauss(0, 0.004, 0.031, 0.089),
      tip = gauss(0, -0.041, 0.043, 0.038),
      wings = gauss(0.038, -0.053, 0.019, 0.018),
      alar = gauss(0.026, -0.063, 0.012, 0.007),
      cheek = gauss(0.131, -0.039, 0.065, 0.043),
      temple = gauss(0.192, 0.052, 0.029, 0.056),
      groove =
        bell((q - 0.065 + 0.51 * (y + 0.06)) / 0.007) *
        bell((y + 0.091) / 0.041)
    let age =
      bell((y + 0.012 + 0.013 * cos((q - 0.089) * 38)) / 0.0048) *
      bell((q - 0.095) / 0.049)
    for (let i = 0; i < 3; i++) {
      age +=
        bell(
          (y - 0.014 - (q - 0.134) * (0.35 - i * 0.41) + i * 0.004) / 0.0034,
        ) * bell((q - 0.164) / 0.025)
      age +=
        0.62 *
        bell(
          (y - 0.104 - 0.017 * i + 0.014 * cos(q * 16) + 0.002 * sin(x * 79)) /
            0.003,
        ) *
        bell(q / 0.116)
    }
    const z =
      -0.222 * cos(a) * cos(b) -
      f *
        (0.022 * brow +
          0.042 * bridge +
          0.061 * tip +
          0.025 * wings +
          0.026 * cheek -
          0.016 * socket -
          0.009 * temple -
          0.004 * age -
          0.006 * groove -
          0.009 * alar)
    const sunspot =
      pow(
        clamp(
          0.5 + 0.26 * sin(783 * x + 342 * y) + 0.27 * sin(529 * y - 231 * x),
        ),
        7,
      ) * cheek
    const c = base
      .clone()
      .lerp(blush, clamp(0.43 * cheek + 0.62 * tip + 0.41 * wings))
      .lerp(
        shadow,
        clamp(
          0.74 * socket +
            0.24 * age +
            0.37 * groove +
            0.38 * sunspot +
            0.4 * temple,
        ),
      )
    const ao =
      1 -
      0.49 * socket -
      0.22 * age -
      0.32 * groove -
      0.31 * sunspot -
      0.59 * alar -
      0.27 * bell((y + 0.075) / 0.017) -
      0.39 * clamp((y - 0.061) * 14)
    return [x, y, z, c, Math.max(0.18, ao)]
  })
  for (let side of [-1, 1]) {
    skull.oval([0.029 * side, -0.061, -0.268], [0.009, 0.004, 0.006], 0x4d1e25)
    skull.oval([0.235 * side, -0.002, -0.009], [0.052, 0.084, 0.034], 0xc7735a)
    skull.oval([0.251 * side, 0.005, -0.038], [0.024, 0.047, 0.008], 0x9a4541)
    skull.sweep(
      [
        [0.241, 0.012, -0.042],
        [0.266, 0.057, -0.034],
        [0.28, 0.023, -0.032],
        [0.255, -0.046, -0.043],
      ].map(([x, y, z]) => [x * side, y, z]),
      0.009,
      0xeaa47b,
    )
    const orbit = (u, v) => {
      const t = 2 * u - 1,
        w = 2 * v - 1
      return [
        side * (0.091 + 0.051 * t),
        0.018 + 0.031 * w + 0.002 * t,
        -0.223 + 0.018 * t + 0.015 * t * t + 0.013 * w * w,
      ]
    }
    eyes.grid(24, 12, (u, v) => [...orbit(u, v), 0xffffff])
    for (let k = 0; k < 2; k++) {
      const path = Array.from({ length: 11 }, (_, i) => {
        const t = i / 5 - 1
        return [
          side * (0.095 + t * 0.054),
          -0.006 - 0.014 * (1 - t * t) - 0.01 * k + 0.005 * t,
          -0.219 + 0.025 * t + 0.01 * t * t + 0.003 * k,
        ]
      })
      skull.sweep(
        path,
        (t) => (0.001 + 0.005 * sin(PI * t)) * (1 - 0.42 * k),
        k ? 0xba7160 : 0xec9c7b,
      )
    }
  }
  attach(head, skull, hide(true))
  const lid = { value: 1 },
    power = { value: 0 },
    gaze = { value: 0 }
  attach(
    head,
    eyes,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { lid, power, gaze },
      vertexShader: `varying vec2 p; varying float side;
 void main(){p=uv*2.-1.;side=sign(position.x);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p; varying float side; uniform float lid,power,gaze;
 void main(){
  float arch=max(0.,1.-p.x*p.x);
  if(arch<.025||abs(p.y)>.98*sqrt(arch))discard;
  float top=(.71*lid-.18)*pow(arch,.76);
  float bottom=(-.19-.31*lid)*pow(arch,.68);
  float d=min(top-p.y,p.y-bottom);
  vec3 c=mix(vec3(.17,.046,.038),vec3(.49,.186,.10),smoothstep(.04,.55,-d));
  vec2 q=vec2((p.x*side-gaze)*1.62,p.y-.036);
  float r=length(q);
  float rays=.5+.5*sin(atan(q.y,q.x)*29.+r*9.);
  vec3 iris=mix(vec3(.002,.01,.025),vec3(.016,.62,.85),smoothstep(.245,.39,r))*(.86+.17*rays+power);
  iris*=1.-.91*smoothstep(.44,.61,r);
  vec3 eye=mix(iris,vec3(.49,.44,.395),smoothstep(.59,.66,r));
  eye*=.65+.35*smoothstep(.0,.37,top-p.y);
  eye+=vec3(1.6)*(1.-smoothstep(.05,.15,length(q-vec2(.155,.18))));
  c=mix(c,vec3(.071,.022,.031),smoothstep(-.21,-.06,d));
  c=mix(c,eye,smoothstep(-.035,.062,d)*smoothstep(.03,.22,lid));
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`,
    }),
  )
  return (time, look, gather, release) => {
    const phase = time + 0.32 * sin(time * 1.4)
    const blink = Math.min(
      abs((phase % 4.64) - 3.46),
      abs((phase % 11.9) - 1.35),
    )
    lid.value =
      T.MathUtils.smoothstep(blink, 0.019, 0.133) *
      (1 - 0.24 * gather - 0.17 * release)
    gaze.value = T.MathUtils.clamp(
      -look * 0.43 + 0.032 * sin(1.6 * time),
      -0.27,
      0.27,
    )
    power.value = gather * 0.95 + release * 0.46
  }
}

// Cross-sections of a cobbled boot, a glove cuff or a fitted belt.
// Radius and centre vary along each row, allowing a shaped heel and instep.
function section(b, rows, c, fold = 0) {
  const curve = new T.CatmullRomCurve3(
    rows.map(([y, w, d]) => vec(y, w, d)),
    false,
    'catmullrom',
    0.25,
  )
  const drift = new T.CatmullRomCurve3(
    rows.map(([y, w, d, z = 0, x = 0]) => vec(x, 0, z)),
    false,
    'catmullrom',
    0.25,
  )
  b.grid(40, (rows.length - 1) * 4, (u, v) => {
    const a = tau * u,
      { x: y, y: w, z: d } = curve.getPoint(v),
      offset = drift.getPoint(v)
    const pinch =
      fold *
      sin(PI * v) *
      (sin(32 * v + 2 * sin(3 * a)) + 0.52 * cos(57 * v + 3 * cos(a)))
    return [
      offset.x + (w + pinch) * sin(a),
      y,
      offset.z - (d + pinch) * cos(a),
      c,
      0.89 + pitchShade(pinch, fold),
    ]
  })
}
function pitchShade(pinch, fold) {
  return fold ? (pinch * 0.19) / fold : 0
}
const suede = 0x583148,
  oxblood = 0x8a4050,
  piping = 0xc47b56,
  thread = 0xffcf81,
  sole = 0x241a2b,
  brass = 0xffbe59
function metal() {
  return new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.54,
    metalness: 0.32,
    emissive: 0x482108,
  })
}
function stitches(b, fn, count, r = 0.002) {
  for (let i = 0; i < count; i++)
    b.sweep([fn(i / count), fn((i + 0.63) / count)], r, thread, 2, 5)
}
export function boots(leg, side) {
  const b = surface(),
    trim = surface()
  section(
    b,
    [
      [-0.34, 0.092, 0.094],
      [-0.24, 0.095, 0.106],
      [-0.09, 0.119, 0.116],
      [0, 0.111, 0.117],
    ],
    0x362043,
    0.008,
  )
  section(
    b,
    [
      [-0.464, 0.096, 0.109],
      [-0.393, 0.102, 0.115],
      [-0.307, 0.088, 0.092],
      [-0.218, 0.112, 0.113],
      [-0.16, 0.12, 0.128],
    ],
    suede,
    0.006,
  )
  section(
    b,
    [
      [-0.535, 0.001, 0.001, -0.075],
      [-0.534, 0.103, 0.182, -0.075],
      [-0.518, 0.115, 0.193, -0.075],
      [-0.494, 0.113, 0.193, -0.075],
    ],
    sole,
  )
  section(
    b,
    [
      [-0.502, 0.116, 0.196, -0.075],
      [-0.492, 0.118, 0.198, -0.075],
      [-0.484, 0.113, 0.193, -0.075],
    ],
    piping,
  )
  section(
    b,
    [
      [-0.491, 0.115, 0.195, -0.075],
      [-0.45, 0.113, 0.192, -0.075],
      [-0.424, 0.103, 0.174, -0.067],
      [-0.401, 0.097, 0.129, -0.026],
      [-0.37, 0.093, 0.107, -0.009],
    ],
    suede,
    0.002,
  )
  // The cap follows the vamp up from the welt and rolls over the toe.
  const cap = (u, t) => {
    const a = (u - 0.5) * 2.44
    const bend = t * t
    return [
      sin(a) * (0.118 - 0.016 * bend),
      -0.493 + 0.076 * sin(t * PI * 0.52) + 0.016 * bend * cos(a),
      -0.075 - (0.201 - 0.056 * bend) * cos(a),
      oxblood,
    ]
  }
  b.grid(32, 12, cap)
  stitches(b, (t) => cap(t, 0.93).slice(0, 3), 15, 0.0026)
  for (let i = 0; i < 2; i++) {
    const y = -0.356 + 0.119 * i,
      r = 0.107 + 0.014 * i
    section(
      b,
      [
        [y - 0.028, r - 0.01, r],
        [y - 0.022, r, r + 0.005],
        [y + 0.02, r + 0.001, r + 0.006],
        [y + 0.028, r - 0.004, r + 0.002],
      ],
      oxblood,
    )
    for (const h of [-0.019, 0.019])
      stitches(
        b,
        (t) => [sin(t * tau) * r, y + h, -cos(t * tau) * (r + 0.006)],
        26,
      )
    const x = 0.038 * side
    trim.sweep(
      [
        [x - 0.036, y - 0.023, -r],
        [x - 0.033, y + 0.023, -r],
        [x + 0.035, y + 0.023, -r],
        [x + 0.035, y - 0.023, -r],
        [x - 0.036, y - 0.023, -r],
      ],
      0.007,
      brass,
      20,
    )
    trim.sweep(
      [
        [x - 0.026, y, -r - 0.005],
        [x + 0.012, y, -r - 0.012],
      ],
      0.005,
      brass,
      3,
    )
  }
  attach(leg, b, hide())
  attach(leg, trim, metal())
}
export function gloves(grip, staff) {
  function glove(open) {
    const b = surface()
    if (staff) {
      // Palm and thenar pad sit behind the shaft. Each digit hooks around
      // it at a different angle and the thumb locks over the index finger.
      b.oval([-0.046, -0.004, 0.045], [0.065, 0.085, 0.047], suede)
      b.oval([-0.077, 0.022, -0.008], [0.043, 0.061, 0.057], oxblood)
      b.sweep(
        [
          [-0.139, 0, 0.008],
          [-0.098, 0.004, 0.015],
          [-0.047, 0, 0.041],
        ],
        (t) => 0.066 - 0.011 * t,
        suede,
        10,
        14,
      )
      for (let j = 0; j < 4; j++) {
        const y = [0.057, 0.016, -0.024, -0.059][j],
          r = [0.022, 0.023, 0.021, 0.0178][j]
        const lean = (j - 1.5) * 0.004
        const tip = [-0.014, -0.026, -0.024, -0.009][j]
        const z = -0.057 + 0.002 * j
        b.sweep(
          [
            [-0.057, y, 0.056],
            [-0.01, y, 0.069],
            [0.034, y + 0.003, 0.057],
            [0.061, y + 0.002 + lean, 0.015],
            [0.058, y + lean, -0.02],
            [0.033, y + lean - 0.004, z + 0.009],
            [tip, y + lean - 0.009, z],
          ],
          (t) => r * (0.98 + 0.09 * cos(t * 6 * PI) - 0.32 * t ** 5),
          j % 2 ? 0x713747 : 0x894453,
          20,
          10,
        )
        b.oval(
          [tip, y + lean - 0.009, z],
          [r * 0.78, r * 0.79, r * 0.76],
          oxblood,
        )
        // Narrow stitched welts on the back of each knuckle.
        b.sweep(
          [
            [-0.038, y, 0.085],
            [-0.004, y, 0.092],
            [0.04, y + 0.002, 0.074],
            [0.068, y + lean, 0.042],
          ],
          0.0024,
          piping,
          9,
        )
      }
      b.sweep(
        [
          [-0.094, 0.002, 0.002],
          [-0.078, 0.039, -0.033],
          [-0.056, 0.056, -0.065],
          [-0.023, 0.043, -0.082],
          [0.008, 0.024, -0.084],
        ],
        (t) => 0.033 - 0.014 * t,
        oxblood,
        17,
        12,
      )
      b.oval([0.008, 0.024, -0.084], [0.019, 0.02, 0.018], oxblood)
      b.sweep(
        [
          [-0.098, 0.021, -0.051],
          [-0.085, 0.049, -0.061],
          [-0.056, 0.065, -0.087],
          [-0.026, 0.055, -0.098],
        ],
        0.0025,
        piping,
      )
      b.sweep(
        [
          [-0.099, 0.064, 0.01],
          [-0.085, 0.048, 0.068],
          [-0.072, 0, 0.09],
          [-0.086, -0.053, 0.063],
          [-0.1, -0.066, 0.005],
        ],
        0.003,
        thread,
      )
    } else {
      section(
        b,
        [
          [-0.063, 0.032, 0.078],
          [-0.025, 0.057, 0.093],
          [0.027, 0.058, 0.082],
          [0.081, 0.051, 0.063],
          [0.136, 0.062, 0.069],
        ],
        suede,
        0.002,
      )
      for (let j = 0; j < 4; j++) {
        const spread = (j - 1.5) * 0.04,
          len = [0.106, 0.122, 0.11, 0.084][j],
          bend = (0.59 + 0.135 * j) * (1 - open) + 0.085
        const pt = (t) => [
          0.005 + (len * (1 - cos(2 * bend * t))) / (2 * bend),
          -0.045 - (len * sin(2 * bend * t)) / (2 * bend),
          spread * (1 + t * (0.14 + 0.46 * open)),
        ]
        b.sweep(
          [pt(0), pt(0.38), pt(0.72), pt(1)],
          (t) => 0.022 * (1 - 0.42 * t ** 9 + 0.09 * cos(6 * PI * t)),
          oxblood,
          16,
          10,
        )
        b.oval(pt(1), [0.014, 0.015, 0.013], oxblood)
        b.sweep(
          [
            [-0.033, -0.066, spread],
            [-0.052, -0.031, spread],
            [-0.054, 0.03, spread * 0.68],
          ],
          0.003,
          piping,
          7,
        )
      }
      b.sweep(
        [
          [0.006, 0.036, -0.043],
          [0.019, 0.003, -0.082],
          [0.047, -0.036, -0.103 - 0.025 * open],
          [0.064, -0.06, -0.071 - 0.059 * open],
        ],
        (t) => 0.034 - 0.016 * t,
        oxblood,
      )
      b.oval([-0.053, 0.009, 0], [0.008, 0.041, 0.041], piping)
      b.oval([-0.062, 0.009, 0], [0.006, 0.031, 0.03], 0x321734)
      b.sweep(
        [
          [-0.07, 0.042, 0],
          [-0.07, 0.009, 0.019],
          [-0.07, -0.025, 0],
          [-0.07, 0.009, -0.019],
          [-0.07, 0.042, 0],
        ],
        0.004,
        thread,
      )
    }
    return b
  }
  const hand = attach(grip, glove(0), hide())
  if (!staff) {
    const target = glove(1).finish()
    for (const key of ['position', 'normal'])
      hand.geometry.morphAttributes[key] = [target.attributes[key]]
    hand.updateMorphTargets()
  }
  const cuff = surface()
  section(
    cuff,
    [
      [0.048, 0.084, 0.094],
      [0.056, 0.092, 0.097],
      [0.103, 0.106, 0.112],
      [0.114, 0.104, 0.111],
    ],
    oxblood,
    0.003,
  )
  section(
    cuff,
    [
      [0.053, 0.094, 0.099],
      [0.064, 0.097, 0.102],
    ],
    thread,
  )
  attach(grip, cuff, hide())
  return hand
}
export function belt(robe) {
  const b = surface(),
    fittings = surface()
  section(
    b,
    [
      [0.873, 0.334, 0.267],
      [0.889, 0.344, 0.271],
      [0.955, 0.335, 0.261],
      [1.021, 0.325, 0.255],
      [1.045, 0.321, 0.254],
    ],
    suede,
    0.003,
  )
  for (const [y, w, d] of [
    [0.895, 0.345, 0.274],
    [1.024, 0.329, 0.257],
  ]) {
    stitches(b, (t) => [w * sin(tau * t), y, -d * cos(tau * t)], 81, 0.0038)
  }
  for (let s of [-1, 1]) {
    for (let a of [0.48, 1.12, 1.51, 2.18]) {
      const x = s * 0.344 * sin(a),
        z = -0.273 * cos(a)
      fittings.sweep(
        [
          [x, 0.887, z],
          [x * 0.993, 0.96, z * 0.991],
          [x * 0.954, 1.032, z * 0.946],
        ],
        0.014,
        brass,
        7,
      )
      for (let y of [0.918, 0.997])
        fittings.oval([x, y, z], [0.017, 0.017, 0.017], thread)
    }
    // Tooled leather satchels, with a rolled flap and a brass snap.
    const x = s * 0.313
    section(
      b,
      [
        [0.693, 0.041, 0.031, -0.112, x],
        [0.712, 0.084, 0.073, -0.111, x],
        [0.811, 0.093, 0.082, -0.112, x],
        [0.906, 0.081, 0.067, -0.105, x],
        [0.935, 0.013, 0.01, -0.104, x],
      ],
      oxblood,
      0.003,
    )
    b.grid(22, 8, (u, v) => [
      x + 0.095 * sin((u - 0.5) * PI),
      0.839 + 0.094 * v - 0.046 * sin(PI * u),
      -0.108 - (0.094 - 0.042 * v ** 3) * sin(PI * u),
      suede,
    ])
    stitches(
      b,
      (t) => [
        x + 0.096 * sin((t - 0.5) * PI),
        0.849 - 0.046 * sin(PI * t),
        -0.11 - 0.094 * sin(PI * t),
      ],
      14,
    )
    fittings.oval([x, 0.825, -0.204], [0.018, 0.018, 0.01], brass)
  }
  attach(robe, b, hide())
  attach(robe, fittings, metal())
}

// Draw the repeat on the garment pattern before it is folded around the rig.
export function brocade(material, sleeve = false) {
  const c = document.createElement('canvas')
  c.width = 1536
  c.height = 768
  const g = c.getContext('2d')
  const base = g.createLinearGradient(0, 0, 0, 768)
  for (const [t, col] of [
    [0, '#211448'],
    [0.27, '#403787'],
    [0.47, '#251953'],
    [0.68, '#5334a9'],
    [0.92, '#2d2079'],
    [1, '#180f3f'],
  ])
    base.addColorStop(t, col)
  g.fillStyle = base
  g.fillRect(0, 0, 1536, 768)
  const line = (points, col, w = 3) => {
    g.strokeStyle = col
    g.lineWidth = w
    g.beginPath()
    for (const [x, y] of points) g.lineTo(x, y)
    g.stroke()
  }
  const star = (x, y, w, h, col) => {
    g.fillStyle = col
    g.beginPath()
    for (let i = 0; i < 8; i++) {
      const t = (i * PI) / 4,
        s = i % 2 ? 0.29 : 1
      g.lineTo(x + w * sin(t) * s, y + h * cos(t) * s)
    }
    g.fill()
  }
  // This pattern is sewn from the hem up, unlike the shoulder-pinned cape.
  if (!sleeve) {
    g.translate(0, 768)
    g.scale(1, -1)
  }
  g.lineJoin = 'round'
  for (let j = -1; j <= 16; j++) {
    const x = j * 96
    for (let y = 0; y < 768; y += 64) {
      line(
        [
          [x - 48, y],
          [x, y - 32],
          [x + 48, y],
          [x, y + 32],
          [x - 48, y],
        ],
        '#b691ff37',
        2,
      )
      star(x, y, 6, 8, '#e1acfb59')
    }
    const hem = sleeve ? 482 : 503
    line(
      [
        [x - 48, hem + 40],
        [x, hem - 32],
        [x + 48, hem + 40],
      ],
      '#ad88e7',
      4,
    )
    line(
      [
        [x - 48, hem + 52],
        [x, hem - 19],
        [x + 48, hem + 52],
      ],
      '#f4bc74',
      5,
    )
    line(
      [
        [x - 24, hem + 47],
        [x, hem + 10],
        [x + 24, hem + 47],
        [x, hem + 93],
        [x - 24, hem + 47],
      ],
      '#d68461',
      3,
    )
    star(x, hem + 45, 14, 29, '#95eaff')
    star(x, hem - 64, 9, 24, '#ffdf9c')
    if (!sleeve) {
      for (let s of [-1, 1]) {
        line(
          [
            [x, hem - 104],
            [x + 32 * s, hem - 161],
            [x, hem - 211],
          ],
          '#ad8be59c',
          3,
        )
        line(
          [
            [x, hem - 110],
            [x + 12 * s, hem - 145],
            [x, hem - 161],
          ],
          '#f1ad73',
          3,
        )
      }
      star(x, hem - 180, 9, 18, '#ffcf85')
    }
  }
  for (let y of sleeve ? [120, 138, 315, 594] : [101, 117, 703, 716]) {
    line(
      [
        [0, y],
        [1536, y],
      ],
      '#e9b464',
      5,
    )
    g.setLineDash([5, 6])
    line(
      [
        [0, y - 7],
        [1536, y - 7],
      ],
      '#ffdfb6',
      3,
    )
    g.setLineDash([])
  }
  if (!sleeve)
    for (let x of [0, 1536]) {
      line(
        [
          [x, 0],
          [x, 768],
        ],
        '#251339',
        114,
      )
      for (let s of [-1, 1])
        line(
          [
            [x + s * 50, 0],
            [x + s * 50, 768],
          ],
          '#ca7c4f',
          5,
        )
    }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  material.map = map
  material.color.set(0xffffff)
  return material
}
