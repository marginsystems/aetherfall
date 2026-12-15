import { applyWizardBounceMaterials } from './bounce.js'
import { tailorHat } from './millinery.js'
import { airstream, hem, drape } from './breeze.js'
import { sculpt, gloves, boots, belt, brocade } from './atelier.js'
import { groom, textile } from './fibers.js'
import { wake } from './glide.js'
import * as T from 'three'
import { mantle, makeStaff } from './regalia.js'
const { cos, sin, PI } = Math,
  tau = PI * 2
const v = (...p) => new T.Vector3(...p)
function satin(color, emissive = 0, metalness = 0) {
  return new T.MeshStandardMaterial({
    color,
    emissive,
    metalness,
    roughness: 0.55,
    side: T.DoubleSide,
  })
}
function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  let m = new T.Mesh(geometry, material)
  parent.add(m)
  m.position.set(x, y, z)
  return m
}
function joint(parent, x, y, z) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
// Two-dimensional cloth patterns, swept into 3D with custom folded profiles.
function pattern(parent, mat, U, W, fn) {
  const geo = new T.BufferGeometry(),
    verts = [],
    uv = [],
    idx = [],
    shadows = []
  for (let j = 0; j <= W; j++)
    for (let i = 0; i <= U; i++) {
      let u = i / U,
        w = j / W
      const [x, y, z, ao = 1] = fn(u, w)
      verts.push(x, y, z)
      shadows.push(ao, ao, ao)
      uv.push(u, 1 - w)
      let n = j * (U + 1) + i
      if (j < W && i < U)
        idx.push(n, n + U + 1, n + 1, n + 1, n + U + 1, n + U + 2)
    }
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (mat.roughness > 0.91) {
    geo.setAttribute('color', new T.Float32BufferAttribute(shadows, 3))
    mat.vertexColors = true
  }
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return mesh(parent, geo, mat)
}
function weave(parent, mat, rows, fold = 0) {
  const cloth = mat.roughness > 0.91 && rows.length > 2
  const sections = cloth ? 8 : 1
  const profile = rows.map(([y, r, d = r, x = 0, z = 0]) => [y, r, d, x, z])
  const sweep = new T.CatmullRomCurve3(
    profile.map(([y, r, d]) => v(y, r, d)),
    false,
    'catmullrom',
    0.43,
  )
  const drift = new T.CatmullRomCurve3(
    profile.map(([y, r, d, x, z]) => v(x, z, 0)),
    false,
    'catmullrom',
    0.43,
  )
  return pattern(
    parent,
    mat,
    fold ? 128 : cloth ? 96 : 48,
    (rows.length - 1) * sections,
    (u, w) => {
      const [y, r, depth] = sweep.getPoint(w).toArray(),
        [x, z] = drift.getPoint(w).toArray()
      const a = (u - 0.5) * tau
      let pleat =
        1 +
        fold *
          cos(10 * a + 0.7 * w * (cloth ? 1 : 0.1)) *
          (1 - w * (cloth ? 1 : 0.07))
      const sweepAngle =
        12 * a + 0.52 * sin(3 * a) + 0.63 * sin(a * 5 + w * 2) + 0.37 * w
      const gather = cos(sweepAngle) - 0.24 * cos(2 * sweepAngle)
      if (fold) pleat += 0.044 * gather * (1 - (cloth ? w : w * 0.063))
      if (cloth) {
        const pinch =
          sin(PI * w) ** 0.87 * (fold ? 0.74 : rows.length === 4 ? 0.48 : 0.81)
        pleat +=
          pinch *
          (0.041 * cos(6 * a + w * 5) +
            0.022 * sin(11 * a - 3 * w) +
            0.048 * sin(w * 28 + sin(a * 3) * 1.68 + a * 2) +
            0.013 * sin(w * 51 + cos(5 * a)))
      }
      const occlusion = fold
        ? Math.min(1, 0.83 + 0.177 * gather + 0.09 * cos(10 * a + 0.7 * w))
        : Math.min(1, 0.91 + 2.38 * (pleat - 1))
      return [x + r * sin(a) * pleat, y, z + depth * cos(a) * pleat, occlusion]
    },
  )
}
function cord(parent, mat, points, r = 0.011) {
  let curve = new T.CatmullRomCurve3(points.map((p) => v(...p)))
  return mesh(
    parent,
    new T.TubeGeometry(curve, Math.max(12, points.length * 2), r, 7),
    mat,
  )
}
export function createWizard(player, scene, magic) {
  const gold = satin(0xffcb79, 0x552705, 0.43),
    ink = textile(0x171231),
    blue = textile(0x4934ae, 1.34),
    violet = textile(0x37145e, 1.65),
    wine = textile(0xbf2779, 0.82),
    silk = textile(0x6c2da1),
    braid = textile(0xf4bb64, 1.62),
    garb = brocade(textile(0xffffff, 1.32)),
    sleeve = brocade(textile(0xffffff, 0.77), true)
  const shade = textile(0x6d6b91),
    gem = satin(0x29eaff, 0x16ffff, 0.19),
    rim = satin(0xdca856, 0x341602, 0.42)
  const aqua = satin(0x55fdff, 0x27ccff),
    lilac = satin(0xeb8fff, 0xbc34ff)
  const orb = new T.SphereGeometry(1, 22, 14)
  function ell(g, m, x, y, z, a, b, c) {
    let o = mesh(g, orb, m, x, y, z)
    o.scale.set(a, b, c)
    return o
  }
  const robe = joint(player, 0, 0, 0),
    head = joint(robe, 0, 1.69, 0)
  const foot = []
  for (let side of [-1, 1]) {
    const leg = joint(robe, 0.16 * side, 0.56, 0.04)
    foot.push(leg)
    boots(leg, side)
    leg.rotation.y = -side * 0.11
  }
  const skirtStart = robe.children.length
  weave(
    robe,
    ink,
    [
      [0.298, 0.433, 0.298],
      [0.333, 0.426, 0.29],
      [0.56, 0.325, 0.219],
      [1, 0.24, 0.18],
      [1.38, 0.3, 0.195],
      [1.48, 0.16, 0.18],
    ],
    0.073,
  )
  weave(
    robe,
    garb,
    [
      [0.37, 0.5, 0.35],
      [0.408, 0.49, 0.34],
      [0.84, 0.32, 0.23],
      [0.97, 0.274, 0.22],
      [1.19, 0.286, 0.227],
      [1.4, 0.356, 0.226],
      [1.49, 0.196, 0.185],
    ],
    0.059,
  )
  weave(
    robe,
    braid,
    [
      [0.369, 0.51, 0.36],
      [0.392, 0.508, 0.357],
    ],
    0.059,
  )
  const panels = robe.children.slice(skirtStart)
  belt(robe)
  ell(robe, rim, 0, 0.969, -0.269, 0.119, 0.093, 0.027)
  ell(robe, ink, 0, 0.969, -0.286, 0.093, 0.075, 0.024)
  ell(robe, gem, 0, 0.969, -0.305, 0.055, 0.065, 0.025)
  // Cut a scalloped cape, animate its lower edge by increasing the wind toward the hem.
  const cape = pattern(robe, silk, 84, 44, (u, w) => {
    let k = u * 2 - 1,
      h = w ** 1.8
    let width = 0.335 + 0.324 * w - 0.031 * sin(w * 5)
    const rib =
      k * PI * 5 + 0.8 * w + 0.44 * sin(w * 5 + k * 4) + 0.24 * cos(7 * k)
    const pleats =
      cos(rib) - 0.27 * cos(2 * rib) + 0.23 * cos(k * PI * 8 + 3 * w)
    const broad = 0.026 * sin(k * 7 + w * 5.4) * sin(w * PI)
    const shadows =
      Math.min(1, 0.842 + 0.151 * pleats + 0.075 * sin(PI * w)) *
      (0.58 + 0.42 * Math.min(1, w * 2.35))
    return [
      k * width,
      1.45 - 1.41 * w + h * (0.275 * Math.abs(k) + 0.042 * cos(k * PI * 3)),
      0.202 +
        0.42 * w -
        0.15 * k * k +
        (0.034 + 0.021 * w) * pleats +
        broad +
        0.008 * cos(k * PI * 12 + w * 6),
      shadows,
    ]
  })
  const illuminate = mantle(cape)
  const streamers = []
  for (let side of [-1, 1]) {
    const streamer = pattern(robe, wine, 6, 24, (u, t) => [
      side * (0.26 + t * 0.42) + 0.14 * (u - 0.5),
      1.43 - 1.37 * t + 0.12 * Math.abs(u - 0.5) * t,
      0.225 + 0.24 * t,
    ])
    const silkThread = braid
    const border = pattern(robe, silkThread, 1, 24, (u, t) => [0, 0, 0])
    streamers.push({
      side,
      fly: drape(streamer, side),
      streamer,
      border,
      trace: wake(scene, side),
      tip: v(),
    })
  }
  const billow = drape(cape)
  weave(robe, wine, [
    [1.33, 0.485, 0.287],
    [1.405, 0.462, 0.26],
    [1.49, 0.33, 0.24],
    [1.58, 0.249, 0.236],
  ])
  weave(robe, gold, [
    [1.33, 0.487, 0.289],
    [1.352, 0.489, 0.29],
  ])
  weave(robe, silk, [
    [1.437, 0.349, 0.239],
    [1.5, 0.34, 0.26],
    [1.59, 0.248, 0.244],
  ])
  const arms = []
  for (let side of [-1, 1]) {
    let arm = joint(robe, side * 0.335, 1.34, 0.005),
      fore = joint(arm, 0, -0.334, 0)
    weave(arm, sleeve, [
      [-0.39, 0.115],
      [-0.27, 0.117],
      [-0.12, 0.157],
      [0.025, 0.142],
      [0.08, 0.085],
    ])
    weave(arm, gold, [
      [-0.11, 0.169],
      [-0.065, 0.176],
      [0.044, 0.152],
      [0.12, 0.056],
    ])
    weave(arm, violet, [
      [-0.079, 0.179],
      [0.04, 0.165],
      [0.127, 0.05],
    ])
    weave(fore, sleeve, [
      [-0.395, 0.176],
      [-0.266, 0.144],
      [-0.09, 0.105],
      [0.018, 0.115],
    ])
    weave(fore, braid, [
      [-0.397, 0.188],
      [-0.361, 0.181],
      [-0.339, 0.181],
    ])
    weave(fore, wine, [
      [-0.34, 0.18],
      [-0.28, 0.168],
    ])
    ell(fore, ink, 0, -0.398, 0, 0.161, 0.015, 0.161)
    for (let r = 0; r < 3; r++) {
      let y = 0.12 - r * 0.081,
        w = 0.16 + r * 0.023
      weave(arm, r === 1 ? blue : violet, [
        [y - 0.098, w],
        [y - 0.057, w + 0.016],
        [y + 0.038, w - 0.05],
        [y + 0.048, 0.07],
      ])
      weave(arm, gold, [
        [y - 0.098, w + 0.008],
        [y - 0.074, w + 0.019],
      ])
    }
    jewel(arm, 0, -0.05, 0.213, 0.078, gold)
    jewel(arm, 0, -0.05, 0.236, 0.05, gem)
    for (let j = 0; j < 2; j++)
      weave(fore, braid, [
        [-0.228 + j * 0.065, 0.15 - j * 0.014],
        [-0.207 + j * 0.065, 0.149 - j * 0.014],
      ])
    const grip = joint(fore, 0, -0.481, 0)
    const hand = gloves(grip, side === 1)
    arms.push({ arm, fore, grip, hand, side })
  }
  // Head, swept locks, eyebrows, split beard and small ear ornaments.
  const expression = sculpt(head)
  ell(head, shade, 0, 0.018, 0.059, 0.259, 0.263, 0.214)
  for (let s of [-1, 1])
    ell(head, rim, 0.246 * s, -0.082, -0.018, 0.017, 0.03, 0.018)
  const hair = groom(head)
  for (let dir of [-1, 1]) {
    let lens = mesh(
      head,
      new T.TorusGeometry(0.064, 0.0047, 8, 40),
      rim,
      0.09 * dir,
      0.015,
      -0.247,
    )
    lens.rotation.y = -dir * 0.24
    cord(
      head,
      gold,
      [
        [0.15 * dir, 0.02, -0.231],
        [0.22 * dir, 0.03, -0.11],
        [0.246 * dir, 0.014, -0.018],
      ],
      0.006,
    )
    cord(
      robe,
      gold,
      [
        [0.326 * dir, 1.4, -0.148],
        [0.235 * dir, 1.31, -0.229],
        [0.084 * dir, 1.235, -0.252],
        [0, 1.24, -0.266],
      ],
      0.009,
    )
    for (let j = 0; j < 2; j++) {
      const seam = Array.from({ length: 16 }, (_, i) => {
        const t = i / 15
        return [
          dir * (0.104 - 0.058 * t + j * 0.022),
          0.395 + 0.48 * t,
          -0.366 + 0.127 * t - 0.006 * sin(PI * t),
        ]
      })
      panels.push(cord(robe, j ? wine : gold, seam, j ? 0.012 : 0.0048))
    }
    for (let i = 0; i < 5; i++) {
      let y = 0.422 + i * 0.106
      panels.push(
        jewel(
          robe,
          dir * (0.117 + 0.05 * (1 - i * 0.2)),
          y,
          -0.332 + 0.025 * i,
          0.032,
          gold,
        ),
      )
    }
  }
  cord(
    head,
    gold,
    [
      [-0.032, 0.02, -0.262],
      [0, 0.036, -0.274],
      [0.032, 0.02, -0.262],
    ],
    0.006,
  )
  jewel(robe, 0, 1.24, -0.272, 0.098, gold)
  jewel(robe, 0, 1.24, -0.315, 0.063, gem)
  const skirt = hem(panels)
  const hat = joint(head, 0, 0.135, 0)
  function brim(a, r) {
    return [
      r * sin(a),
      0.12 * r * r * sin(2 * a + 0.75) +
        0.048 * cos(3 * a) * r -
        0.064 * r +
        0.021,
      r * 0.88 * cos(a),
    ]
  }
  const piping = textile(0xf4b369, 1.23)
  for (let r of [0.802, 0.868])
    cord(
      hat,
      piping,
      Array.from({ length: 91 }, (_, j) => brim((j * tau) / 90, r)),
      r > 0.82 ? 0.016 : 0.007,
    )
  for (let b of [0.028, 0.158])
    weave(hat, piping, [
      [b, 0.41 - b * 0.313, 0.377 - b * 0.313],
      [b + 0.017, 0.405 - b * 0.313, 0.372 - b * 0.313],
    ])
  function jewel(parent, x, y, z, r, m) {
    let o = mesh(parent, new T.OctahedronGeometry(r), m, x, y, z)
    o.scale.set(0.84, 1.25, 0.5)
    return o
  }
  jewel(hat, 0, 0.102, 0.374, 0.122, gold)
  jewel(hat, 0, 0.102, 0.405, 0.081, gem)
  for (let i = 0; i < 18; i++) {
    let a = (tau * i) / 18
    if (i !== 0)
      jewel(hat, 0.379 * sin(a), 0.095, 0.35 * cos(a), 0.027, gold).rotation.y =
        a
  }
  const pendant = joint(hat, -0.485, 0.72, 0.079)
  cord(
    pendant,
    gold,
    [
      [0, 0, 0],
      [0, -0.09, 0],
      [0, -0.17, 0],
    ],
    0.007,
  )
  jewel(pendant, 0, -0.194, 0, 0.061, gold)
  jewel(pendant, 0, -0.197, 0.025, 0.04, gem)
  const headwear = tailorHat(hat, pendant, pattern, brim, gold)
  const gust = airstream(hair.solver, headwear)
  for (let k of [-1, 1]) {
    cord(
      hat,
      gold,
      [
        [0, 0.115, 0.38],
        [k * 0.16, 0.075, 0.371],
        [k * 0.271, 0.045, 0.28],
        [k * 0.354, 0.115, 0.12],
      ],
      0.008,
    )
    for (let i = 0; i < 4; i++) {
      let a = (i + 0.6) * 0.28
      jewel(
        hat,
        k * 0.389 * sin(a),
        0.069 - 0.021 * sin(a * 3),
        0.366 * cos(a),
        0.017,
        gem,
      )
    }
  }
  const motes = []
  function halo(parent, x, y, z, c, size) {
    let b = magic.glow(v(), c, size)
    parent.add(b)
    b.position.set(x, y, z)
    b.material.opacity = 0.58
    motes.push(b)
  }
  halo(hat, 0, 0.11, 0.463, 0x12efff, 0.64)
  halo(pendant, 0, -0.185, 0.028, 0x92faff, 0.29)
  halo(robe, 0, 0.77, 0.506, 0xa241ff, 0.65)
  halo(robe, 0, 0.58, 0.615, 0x28edff, 0.57)
  for (let side of [-1, 1]) {
    halo(robe, side * 0.413, 1.25, 0.18, 0x984aff, 0.52)
    halo(robe, side * 0.43, 0.22, 0.48, 0x36deff, 0.5)
    const chain = Array.from({ length: 23 }, (_, i) =>
      brim(side * (0.14 + i * 0.053), 0.835),
    )
    cord(hat, aqua, chain, 0.008)
    for (let j = 0; j < 6; j++) {
      let [x, y, z] = brim(side * (0.18 + j * 0.192), 0.848)
      jewel(hat, x, y + 0.012, z, 0.017, j % 2 ? aqua : lilac)
    }
  }
  halo(robe, 0, 1.24, -0.39, 0x28ebff, 0.51)
  for (let side of [-1, 1]) {
    halo(hat, side * 0.72, -0.01, 0.33, 0x895aff, 0.38)
  }
  const orbit = []
  for (let j = 0; j < 13; j++) {
    let m = jewel(
      player,
      0,
      0,
      0,
      0.013 + (j % 4) * 0.005,
      j % 2 ? aqua : lilac,
    )
    halo(m, 0, 0, 0, j % 2 ? 0x2affff : 0xda73ff, 0.29)
    orbit.push(m)
  }
  let lastRig
  const joints = [
    head,
    hat,
    pendant,
    ...foot,
    ...arms.flatMap((a) => [a.arm, a.fore, a.grip]),
  ].map((node) => ({
    node,
    previous: new T.Quaternion(),
    rate: node === head ? 28 : node === pendant ? 13 : 22,
  }))
  const staff = makeStaff(scene, magic, arms[1].hand)
  applyWizardBounceMaterials(player)
  applyWizardBounceMaterials(staff.group)
  return function animate(
    time,
    flight,
    yaw,
    cast,
    color,
    face,
    age,
    spell,
    pose,
  ) {
    const {
      bank,
      push,
      slide,
      climb,
      boost,
      turn: steer,
      surge,
      brake,
      lean,
      roll,
      twist: heading,
      sway,
      flutter,
      phase,
    } = pose
    const idle = sin(time * 2.1)
    // Each spell has an anticipation, release, hold, and follow-through.
    const [hold, reach, lift, spread, twist, pole] = [
      [0.46, 1.04, 1.03, 0.58, 0.37, 1.15],
      [0.87, 0.29, 0.95, 1.28, -0.24, -0.48],
      [0.71, 0.52, 1.26, 1.14, 0.12, -0.36],
      [1.68, 0.61, 0.39, 0.82, -0.56, 0.58],
      [0.32, 0.36, 1.12, 0.87, 0.42, -0.71],
      [0.43, 1.43, 0.12, 0.36, 0.59, 1.19],
      [0.69, 0.31, 0.56, 1.39, -0.28, 0.2],
      [1.58, 0.94, 0.74, 1.42, 0.34, 0.78],
      [1.04, 0.52, 1.41, 1.62, -0.33, -0.64],
      [1.67, 0.81, 0.79, 1.37, 0.5, 0.42],
      [0.83, 1.34, 0.37, 0.66, -0.68, 1.23],
      [1.63, 0.38, 1.59, 1.65, 0.15, -0.61],
      [0.42, 1.14, 0.38, 0.57, 0.22, 1.03],
    ][spell]
    const ease = (x) => {
      x = Math.min(1, Math.max(0, x))
      return x * x * (3 - 2 * x)
    }
    const wind = ease(age / 0.095) * (1 - ease((age - 0.09) / 0.19))
    const release = ease((age - 0.08) / 0.16) * (1 - ease((age - hold) / 0.41))
    const pulse =
      release *
      (spell === 1
        ? sin(age * 31) * 0.137
        : spell === 7
          ? sin(age * 13) * 0.24
          : 0)
    const follow =
      release +
      0.22 *
        sin(18 * (age - 0.14)) *
        Math.exp(-5 * Math.abs(age - 0.22)) *
        ease(age / 0.12)
    const circle = spell === 9 ? release : 0
    const split = spell === 10 ? release * Math.sin(age * 4.6 - 1.05) : 0
    const slam =
      spell === 11
        ? ease((age - 1.29) / 0.26) * (1 - ease((age - 1.75) / 0.53))
        : 0
    const erupt = spell === 8 ? release : 0
    const sweep = circle * sin(age * 7.9)
    const drift = sin(phase)
    const reverse = Math.max(0, -push)
    const stride = Math.abs(slide)
    const beam = spell === 12 ? release : 0
    const aimTurn = -0.46 * pose.beam * beam
    const gather = pose.gather,
      kick = pose.kick
    const leanX =
      0.23 * gather -
      0.32 * kick +
      lean +
      0.21 * wind -
      0.135 * follow -
      0.05 * pulse +
      0.2 * erupt -
      0.38 * slam
    const leanZ =
      roll +
      0.035 * sin(time * 1.55) -
      twist * follow * 0.14 +
      0.12 * sweep -
      0.16 * split
    illuminate(time, color, release + wind * 0.3 + gather * 0.86)
    for (let [j, g] of motes.entries())
      g.material.opacity =
        0.65 + 0.19 * sin(time * 2.3 + j * 0.9) + release * 0.18
    for (let [j, b] of orbit.entries()) {
      let a = j * 2.4 + time * (0.55 + 0.02 * j),
        r = 1.12 + 0.19 * cos(j + time) + release * 0.32
      b.position.set(
        sin(a) * r,
        0.15 + ((j * 0.178 + time * 0.27) % 2.04),
        cos(a) * r,
      )
      b.scale.setScalar(0.73 + 0.35 * cos(a * 3 + time))
    }
    // Bank about the ribcage. Shoulders lead the hips and the eyes stay level.
    const yawOffset =
      heading * (1 - 0.47 * release) +
      aimTurn +
      0.2 * reverse +
      0.04 * sin(time * 1.41) +
      twist * (follow - wind * 0.82) +
      0.39 * gather -
      0.19 * kick +
      0.16 * sweep +
      0.61 * split
    robe.rotation.set(leanX, yawOffset, leanZ, 'YXZ')
    robe.position.set(0, -0.96, 0).applyQuaternion(robe.quaternion)
    robe.position.y +=
      0.96 +
      0.046 * idle -
      0.11 * Math.abs(surge) +
      0.065 * brake +
      0.08 * climb +
      0.19 * erupt -
      0.18 * slam +
      0.06 * follow
    head.rotation.set(
      0.042 * idle -
        0.64 * leanX +
        0.15 * climb -
        0.07 * release +
        0.14 * wind +
        pose.lift,
      0.073 * sin(time * 1.36) +
        0.56 * pose.look -
        0.46 * yawOffset +
        0.31 * steer -
        0.35 * pose.gaze +
        0.21 * pose.beam,
      0.036 * idle - 0.64 * leanZ,
      'YXZ',
    )
    hat.rotation.x =
      0.12 * face +
      0.027 * sin(time * 2.2) -
      0.06 * pulse +
      0.23 * (flutter - lean)
    hat.rotation.z = 0.046 + 0.033 * cos(2 * time) + 0.18 * (sway + roll)
    expression(time, pose.look, gather, release)
    arms[0].hand.morphTargetInfluences[0] = Math.min(
      1,
      0.24 + 0.12 * idle + 0.65 * gather + 0.8 * release + 0.17 * flight,
    )
    const airfield = gust(time, pose, release)
    hair.render(airfield, color)
    skirt(airfield)
    billow(airfield)
    headwear.render()
    for (let [i, { arm, fore, side, grip }] of arms.entries()) {
      const beat = sin(phase + 0.9 * side),
        balance = side * bank,
        fly = 1 - 0.75 * release
      arm.rotation.z =
        side *
        ((i ? 0.89 : 0.52) +
          0.067 * idle +
          (i ? 0.42 * lift : spread) * follow +
          0.25 * wind +
          fly *
            (0.19 * flight +
              0.44 * reverse +
              0.16 * stride -
              0.24 * climb +
              0.48 * balance +
              0.11 * beat * flight +
              0.24 * brake) -
          0.55 * slam +
          (i ? 0.22 : -0.26) * sweep +
          0.14 * erupt)
      arm.rotation.x =
        (i
          ? 0.09 + reach * follow - 0.53 * wind + pulse
          : 0.85 * release - 0.24 * wind) +
        fly *
          ((i ? 0.81 : -0.57) * Math.max(0, push) +
            0.43 * reverse +
            0.34 * side * slide +
            0.19 * climb +
            0.34 * brake -
            0.14 * beat * flight) +
        0.46 * slam -
        0.36 * beam * pose.pitch +
        0.35 * split +
        0.32 * circle * cos(age * 7.9)
      arm.rotation.y =
        side * (0.075 * idle + (i ? 0.14 : -0.25) * release + 0.32 * wind) +
        0.23 * heading +
        0.16 * slide -
        0.19 * beam * pose.beam
      fore.rotation.x =
        (i ? 0.78 - 0.56 * follow + 0.52 * wind : 0.31 + 0.76 * follow) +
        fly *
          (0.17 * flight +
            0.19 * boost +
            0.13 * beat * flight +
            0.15 * balance) -
        0.34 * slam
      fore.rotation.z =
        side * (0.08 * flight * cos(phase + 0.33) + 0.22 * climb + 0.15 * wind)
      grip.rotation.z = i ? 0.13 * bank : -0.28 * release + 0.19 * beat
      grip.rotation.x = i ? -0.12 * flight : 0.18 * cos(phase) - 0.31 * follow
      // The free hand cups the spell, the staff rises, then both drive forward.
      arm.rotation.z += side * gather * (i ? 0.73 : 0.47)
      arm.rotation.x += gather * (i ? 0.61 : 1.36) + 0.27 * kick
      arm.rotation.y += gather * (i ? 0.24 : -0.68)
      fore.rotation.x += gather * (i ? 0.29 : 0.83)
      fore.rotation.z += gather * (i ? 0.21 : -0.35)
      if (!i) {
        grip.rotation.z += 0.17 * gather * sin(4 * time + side)
        grip.rotation.y =
          -0.27 - 0.49 * gather - 0.19 * release + 0.08 * sin(time * 2.4)
      }
      const leg = foot[i]
      leg.rotation.x =
        -0.16 -
        (i ? 0.66 : 0.41) * push -
        0.11 * boost +
        0.22 * climb +
        0.15 * beat * (1 + 0.32 * flight) +
        0.23 * release * side +
        0.36 * brake +
        0.23 * side * slide +
        (i ? -0.32 : 0.54) * gather -
        0.29 * kick
      leg.rotation.z =
        side * (0.095 + flight * 0.14 - 0.1 * climb) - 0.25 * slide
      leg.position.y =
        0.56 +
        (0.077 * beat - 0.075) * flight +
        0.074 * side * slide +
        0.04 * idle * side
      leg.position.z = 0.04 + 0.12 * push + 0.08 * side * flight
    }
    // Ease interruptions (such as switching spells in mid-stride) at each joint.
    for (const { node, previous, rate } of joints) {
      if (lastRig === pose.rig)
        node.quaternion.slerp(previous, Math.exp(-pose.dt * rate))
      previous.copy(node.quaternion)
    }
    lastRig = pose.rig
    for (const { streamer, border, fly, trace, tip } of streamers) {
      fly(airfield)
      const fabric = streamer.geometry.attributes.position,
        trim = border.geometry.attributes.position
      for (let j = 0; j <= 24; j++) {
        for (let k = 0; k < 2; k++) {
          const n = j * 7 + k
          trim.setXYZ(
            2 * j + k,
            fabric.getX(n),
            fabric.getY(n),
            fabric.getZ(n) + 0.003,
          )
        }
      }
      tip.fromBufferAttribute(fabric, 24 * 7 + 3)
      trace(time, streamer.localToWorld(tip), pose, pose.camera, pose.rig)
      trim.needsUpdate = true
      border.geometry.computeVertexNormals()
    }
    return staff(
      time,
      arms[1].grip,
      yaw + robe.rotation.y,
      pole * follow -
        0.34 * gather +
        0.35 * kick -
        0.83 * wind +
        pulse -
        0.38 * push -
        0.29 * boost +
        0.22 * climb +
        0.22 * surge +
        0.39 * sweep +
        1.41 * slam +
        0.23 * beam -
        0.31 * pose.pitch,
      color,
      release,
      0.56 * roll + 0.14 * drift * flight + 0.46 * split + 0.24 * sweep,
      pose,
    )
  }
}
