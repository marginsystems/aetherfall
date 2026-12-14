import * as T from 'three'
import { textile } from './fibers.js'
const { PI, sin, cos, abs, max, min, sqrt, exp } = Math,
  TAU = 2 * PI
const V = (...p) => new T.Vector3(...p)
const clip = (x, l = 0, h = 1) => max(l, min(h, x))
const falloff = (x) => exp(-x * x)

// Cut and embroider the felt in pattern space. The gold thread and seam
// shadows bend with the cloth, including on the underside of the brim.
function felt(part) {
  const c = document.createElement('canvas'),
    W = (c.width = 1536),
    H = (c.height = part === 'band' ? 192 : 768)
  const g = c.getContext('2d')
  const gradient = g.createLinearGradient(0, 0, 0, H)
  const tones =
    part === 'brim'
      ? ['#190e3d', '#362365', '#503184', '#372463', '#241740']
      : part === 'band'
        ? ['#53143d', '#b33965', '#782049', '#a83364', '#561638']
        : ['#201443', '#403089', '#503898', '#44308a', '#24205f']
  tones.forEach((col, i) => gradient.addColorStop(i / 4, col))
  g.fillStyle = gradient
  g.fillRect(0, 0, W, H)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  function stroke(points, color, width, dash = []) {
    g.strokeStyle = color
    g.lineWidth = width
    g.setLineDash(dash)
    g.beginPath()
    for (const [x, y] of points) g.lineTo(x, y)
    g.stroke()
  }
  function stitch(path, w = 3) {
    stroke(path, '#160d3899', w + 5)
    stroke(path, '#e9ac71', w, [6, 6])
  }
  function star(x, y, r, light) {
    g.fillStyle = light ? '#ffdb92' : '#ac9bdb'
    g.beginPath()
    for (let j = 0; j < 8; j++) {
      const p = (j * PI) / 4,
        d = j % 2 ? 0.27 * r : r
      g.lineTo(x + sin(p) * d, y + cos(p) * 1.32 * d)
    }
    g.fill()
  }
  if (part === 'crown') {
    for (let k = 0; k < 6; k++) {
      const x = (k + 0.5) * 256
      const seam = Array.from({ length: 30 }, (_, i) => [
        x + 12 * sin(i * 0.25),
        i * 27,
      ])
      stroke(seam, '#160e39aa', 14)
      stroke(seam, '#a387d4a0', 7, [9, 7])
      stroke(
        seam.map(([x, y]) => [x + 9, y]),
        '#b798ed88',
        4,
        [9, 7],
      )
      const q = x + 128
      const stars = [
        [q - 95, 247],
        [q - 33, 208],
        [q + 6, 285],
        [q + 69, 303],
        [q + 96, 248],
      ]
      stroke(stars, '#d8ab858c', 2)
      stars.forEach(([x, y], i) => star(x, y, i === 2 ? 13 : 6, i % 2 === 0))
      star(q + 31, 414, 8, true)
      star(q - 65, 515, 6, false)
    }
    for (const y of [141, 156, 644, 669])
      stitch(
        [
          [0, y],
          [W, y],
        ],
        4,
      )
    for (let j = 0; j < 96; j++)
      star((j * 601) % W, 184 + ((j * 169) % 491), 2 + (j % 3), false)
  } else {
    const ring = part === 'brim'
    const lines = ring ? [94, 614, 629, 709, 736] : [28, 162]
    for (const y of lines)
      stitch(
        [
          [0, y],
          [W, y],
        ],
        ring ? 4 : 5,
      )
    for (let i = 0; i < 48; i++) {
      const x = i * 32
      if (ring) {
        star(x, 669, i % 3 ? 4 : 8, i % 3 === 0)
        if (i % 2 === 0)
          star(x, 510 + 38 * sin((i * PI) / 6), i % 4 ? 4 : 8, false)
        stroke(
          [
            [x - 16, 757],
            [x, 748],
            [x + 16, 757],
          ],
          '#d69350',
          5,
        )
      } else {
        stroke(
          [
            [x - 16, 84],
            [x, 53],
            [x + 16, 84],
          ],
          '#ffc47765',
          3,
        )
        stroke(
          [
            [x - 16, 104],
            [x, 135],
            [x + 16, 104],
          ],
          '#ffcf9665',
          3,
        )
      }
    }
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  map.wrapS = T.RepeatWrapping
  const cloth = textile(
    0xffffff,
    part === 'brim' ? 1.58 : part === 'band' ? 1.08 : 0.94,
  )
  cloth.map = map
  return cloth
}

// Separate spring chains run on the same 120 Hz clock as the mantle.
// Positive pitch carries the cloth toward the back, yaw sweeps the hook,
// and roll uncoils the point during a spell.
const links = 20
function bendChain(kind) {
  const feather = kind >= 0,
    dim = (links + 1) * 3
  const angle = new Float32Array(dim),
    velocity = angle.slice(),
    last = angle.slice(),
    display = angle.slice()
  const goal = [0, 0, 0],
    q = new T.Quaternion(),
    e = new T.Euler()
  function advance(a, dt) {
    const { flow, charge, burst, phase, side, power, climb } = a
    const speed = sqrt(max(0, flow)),
      reverse = max(0, -flow)
    const wind = speed - 0.52 * reverse
    const lift = charge * (1 - 0.51 * speed)
    last.set(angle)
    for (let j = 1; j <= links; j++) {
      const t = j / links,
        flex = feather ? 1 - exp(-3.65 * t) : clip((t - 0.14) / 0.86) ** 1.32
      const wave = phase - t * (feather ? 4.93 : 3.82) + kind * 1.83
      const gust = sin(wave) + 0.38 * sin(wave * 1.63 + kind * 0.76)
      const cross = cos(0.73 * phase - 3.6 * t + kind) + 0.39 * cos(1.52 * wave)
      if (feather) {
        const loose = flex * (1 - 0.115 * kind)
        goal[0] =
          loose *
          (1.03 * wind +
            0.43 * lift +
            0.26 * burst +
            (0.074 + 0.201 * power) * gust)
        goal[1] =
          loose *
          (0.58 * wind +
            0.34 * lift +
            0.24 * side +
            (0.053 + 0.172 * power) * cross)
        goal[2] =
          loose *
          (-0.65 * side -
            0.29 * lift +
            0.094 * wind +
            0.085 * burst +
            (0.063 + 0.142 * power) * cross)
      } else {
        goal[0] =
          flex *
          (0.79 * wind +
            0.26 * lift +
            0.18 * burst +
            (0.076 + 0.19 * power) * gust)
        goal[1] =
          flex *
          (1.31 * wind +
            0.47 * lift +
            0.25 * burst +
            0.31 * side +
            (0.084 + 0.22 * power) * cross)
        goal[2] =
          flex *
          (-1.04 * lift -
            0.76 * side +
            0.21 * climb +
            0.26 * burst +
            (0.12 + 0.24 * power) * gust)
      }
      const w = (feather ? 33 + kind * 3 : 24) * (1 - 0.47 * t)
      const damp = 2 * w * ((feather ? 0.67 : 0.75) + 0.09 * speed)
      for (let k = 0; k < 3; k++) {
        const i = j * 3 + k
        velocity[i] +=
          dt *
          (w * w * (goal[k] - angle[i]) -
            damp * velocity[i] +
            448 * (angle[i - 3] - angle[i]) +
            (j === links ? 0 : 179 * (angle[i + 3] - angle[i])))
      }
    }
    for (let i = 3; i < dim; i++) angle[i] += dt * velocity[i]
  }
  function rotate(t) {
    const low = min(links - 1, Math.floor(t * links)),
      f = t * links - low,
      i = 3 * low
    const x = display[i] + (display[i + 3] - display[i]) * f
    const y = display[i + 1] + (display[i + 4] - display[i + 1]) * f
    const z = display[i + 2] + (display[i + 5] - display[i + 2]) * f
    return q.setFromEuler(e.set(x, y, z, 'YZX'))
  }
  return {
    advance,
    rotate,
    display,
    reset() {
      angle.fill(0)
      velocity.fill(0)
      last.fill(0)
      display.fill(0)
    },
    interpolate(f) {
      for (let i = 0; i < dim; i++)
        display[i] = last[i] + (angle[i] - last[i]) * f
    },
  }
}

// Sweep cross sections perpendicular to an arc. Rotating the links keeps the
// centreline length unchanged while the point curls and the quills flex.
function spine(parent, kind, path, rows) {
  const spring = bendChain(kind),
    points = Array.from({ length: rows + 1 }, (_, j) => path(j / rows))
  const frames = points.map((p, i) => {
    const axis = points[min(rows, i + 1)]
      .clone()
      .sub(points[max(0, i - 1)])
      .normalize()
    const u = V(axis.y, -axis.x, 0).normalize()
    return {
      u,
      v: u.clone().cross(axis).normalize(),
      step: i ? p.clone().sub(points[i - 1]) : V(),
    }
  })
  const parts = [],
    centre = points[0].clone(),
    x = V(),
    z = V(),
    d = V()
  function plot(pattern, mat, cols, fn) {
    const rest = new Float32Array((cols + 1) * (rows + 1) * 2)
    const piece = pattern(parent, mat, cols, rows, (u, t) => {
      const [cx, cz, ao = 1] = fn(u, t)
      const i = Math.round(t * rows),
        k = 2 * (i * (cols + 1) + Math.round(u * cols))
      rest[k] = cx
      rest[k + 1] = cz
      const frame = frames[i]
      return [
        ...points[i]
          .clone()
          .addScaledVector(frame.u, cx)
          .addScaledVector(frame.v, cz)
          .toArray(),
        ao,
      ]
    })
    const geo = piece.geometry
    geo.boundingSphere = new T.Sphere(V(0, 0.45, 0), 1.7)
    geo.attributes.position.setUsage(T.DynamicDrawUsage)
    parts.push({ rest, geo, cols })
  }
  function render() {
    centre.copy(points[0])
    for (let j = 0; j <= rows; j++) {
      const rotation = spring.rotate(j / rows),
        frame = frames[j]
      centre.add(d.copy(frame.step).applyQuaternion(rotation))
      x.copy(frame.u).applyQuaternion(rotation)
      z.copy(frame.v).applyQuaternion(rotation)
      for (const { geo, rest, cols } of parts) {
        const p = geo.attributes.position
        for (let i = j * (cols + 1), end = i + cols; i <= end; i++) {
          const r = rest[2 * i],
            s = rest[2 * i + 1]
          p.setXYZ(
            i,
            centre.x + r * x.x + s * z.x,
            centre.y + r * x.y + s * z.y,
            centre.z + r * x.z + s * z.z,
          )
        }
      }
    }
    for (const { geo } of parts) {
      geo.attributes.position.needsUpdate = true
      geo.computeVertexNormals()
    }
    return centre
  }
  return { spring, plot, render }
}

// Directional barbs and splits are drawn into the vane. Narrow pieces of
// the edge are cut away at the same locations, keeping a soft silhouette.
function vane(j, cuts) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 1024
  const g = c.getContext('2d')
  const schemes = [
    ['#153684', '#3aaaee', '#8fffff'],
    ['#513691', '#ce8aff', '#fff5dd'],
    ['#7b174d', '#fc585d', '#ffce67'],
  ]
  const colors = schemes[j],
    gradient = g.createLinearGradient(0, 0, 0, 1024)
  colors.forEach((s, k) => gradient.addColorStop(k / 2, s))
  g.fillStyle = gradient
  g.fillRect(0, 0, 256, 1024)
  for (let side of [-1, 1]) {
    for (let i = 0; i < 270; i++) {
      const h = i * 4
      g.strokeStyle = i % 3 ? '#fffee47d' : '#191635ad'
      g.lineWidth = 1.3 + sin(i * 5) * 0.75
      g.beginPath()
      g.moveTo(128, h)
      g.quadraticCurveTo(
        128 + side * 65,
        h + 17,
        128 + side * 136,
        h + 81 + 11 * sin(h * 0.017),
      )
      g.stroke()
    }
    for (const [t, s] of cuts)
      if (side === s) {
        g.fillStyle = '#000'
        g.globalCompositeOperation = 'destination-out'
        g.beginPath()
        g.moveTo(128 + side * 136, t * 1024 - 17)
        g.lineTo(128 + side * 51, t * 1024 - 54)
        g.lineTo(128 + side * 136, t * 1024 + 10)
        g.fill()
        g.globalCompositeOperation = 'source-over'
      }
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.MeshStandardMaterial({
    map,
    side: T.DoubleSide,
    roughness: 0.94,
    alphaTest: 0.4,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.6,
  })
}

export function tailorHat(hat, pendant, pattern, brim, gold) {
  const crownPath = new T.CatmullRomCurve3([
    V(0, -0.009, 0),
    V(0, 0.163, 0),
    V(0.002, 0.237, 0.003),
    V(0.035, 0.374, 0.018),
    V(0.045, 0.527, 0.035),
    V(0.013, 0.659, 0.044),
    V(-0.074, 0.782, 0.056),
    V(-0.201, 0.844, 0.065),
    V(-0.327, 0.837, 0.076),
    V(-0.449, 0.762, 0.087),
    V(-0.505, 0.668, 0.093),
  ])
  const crown = spine(hat, -1, (t) => crownPath.getPointAt(t), 80)
  const radius = new T.CatmullRomCurve3(
    [
      0.383, 0.35, 0.313, 0.289, 0.245, 0.195, 0.148, 0.118, 0.092, 0.075,
      0.056, 0.032, 0.004,
    ].map((r, i) => V(r, i * 0.1, 0)),
  )
  crown.plot(pattern, felt('crown'), 96, (u, t) => {
    const a = TAU * u,
      r = radius.getPoint(t).x
    const gather = falloff((t - 0.225) / 0.106)
    const crease = sin(6 * a - 0.86 * sin(t * 9)) + 0.52 * cos(11 * a + 6 * t)
    const pinch = sin(52 * t + 2 * cos(3 * a) + sin(a + 8 * t))
    const ridge =
      0.045 * crease * (1 - 0.46 * t) +
      0.076 * pinch * gather +
      0.021 * sin(t * 39 + 2 * a)
    const width = r * (1 + ridge * clip((t - 0.124) / 0.052))
    return [
      sin(a) * width,
      cos(a) * width * (0.918 + 0.065 * t),
      clip(0.93 + ridge * 2.9 - 0.23 * gather, 0.42, 1),
    ]
  })
  // Stiff felt with a folded binding and decorative stitching on both faces.
  pattern(hat, felt('brim'), 144, 28, (u, t) => {
    const a = u * TAU,
      r = 0.268 + 0.6 * t
    const [x, y, z] = brim(a, r)
    return [
      x,
      y + 0.011 * sin(t * PI) * sin(8 * a + t * 3),
      z,
      0.53 + 0.45 * min(1, t * 2.34),
    ]
  })
  pattern(hat, felt('band'), 112, 12, (u, t) => {
    const a = u * TAU,
      y = 0.024 + t * 0.14
    const fold = 0.008 * sin(12 * t + sin(a * 3) * 1.8) * sin(PI * t)
    return [
      (0.399 - 0.043 * t + fold) * sin(a),
      y,
      (0.367 - 0.041 * t + fold) * cos(a),
      0.89 + 12 * fold,
    ]
  })
  const feathers = []
  for (let j = 0; j < 3; j++) {
    const quill = spine(
      hat,
      j,
      (t) =>
        V(
          -0.266 - (0.403 + 0.122 * j) * t + 0.07 * sin(PI * t),
          0.082 + (0.765 - 0.166 * j) * t + 0.103 * sin(PI * t),
          0.251 - 0.111 * t + 0.128 * t * t + 0.018 * j,
        ),
      64,
    )
    const cuts = [
      [0.27 + 0.023 * j, 1],
      [0.38 - 0.016 * j, -1],
      [0.49 + 0.023 * j, 1],
      [0.657 - 0.017 * j, -1],
      [0.714 + 0.023 * j, 1],
      [0.81 + 0.013 * j, -1],
    ]
    quill.plot(pattern, vane(j, cuts), 10, (u, t) => {
      const s = 2 * u - 1
      let w =
        (0.078 - 0.008 * j) *
        sin(PI * t) ** 0.69 *
        clip((t - 0.056) / 0.119) *
        (0.93 + 0.05 * cos(t * 82 + j))
      for (const [cut, side] of cuts)
        if (side * s > 0) w *= 1 - 0.43 * falloff((cut - t) / 0.011)
      return [
        s * w,
        0.025 * abs(s) * sin(PI * t) + 0.017 * sin(t * 10 + j) * s,
        0.85 + 0.14 * s,
      ]
    })
    quill.plot(pattern, gold, 6, (u, t) => {
      const r = 0.009 * (1 - 0.87 * t)
      return [r * sin(u * TAU), r * cos(u * TAU)]
    })
    feathers.push(quill)
  }
  const all = [crown, ...feathers]
  let dx = 0,
    dy = 0,
    px = 0,
    py = 0,
    vx = 0,
    vy = 0,
    roll = 0,
    swing = 0
  return {
    reset() {
      for (const part of all) part.spring.reset()
      px = py = vx = vy = dx = dy = roll = swing = 0
    },
    advance(a, dt) {
      for (const part of all) part.spring.advance(a, dt)
      // The bead is suspended in gravity. Let it trail the much heavier felt.
      px = dx
      py = dy
      vx +=
        dt * (88 * (0.57 * a.side + 0.135 * sin(a.phase * 0.83) - dx) - 9 * vx)
      vy +=
        dt *
        (96 * (-0.76 * a.flow - 0.34 * a.charge + 0.15 * cos(a.phase) - dy) -
          10 * vy)
      dx += vx * dt
      dy += vy * dt
    },
    interpolate(alpha) {
      for (const part of all) part.spring.interpolate(alpha)
      roll = px + (dx - px) * alpha
      swing = py + (dy - py) * alpha
    },
    render() {
      pendant.position.copy(crown.render())
      const tail = crown.spring.display
      pendant.rotation.set(
        swing - 0.29 * tail[links * 3],
        0,
        roll + 0.18 * tail[links * 3 + 2],
      )
      for (const f of feathers) f.render()
    },
  }
}
