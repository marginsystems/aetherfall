import * as T from 'three'
const { sin, cos, min, max, abs, sqrt, exp, PI } = Math
const clamp = (x, a = 0, b = 1) => min(b, max(a, x))
const tau = 2 * PI,
  step = 1 / 120
// A grid of coupled, damped angular springs. Charge gusts travel from
// pinned shoulders/waist to the tips. The cape resists transverse shear.
function sheet(cols, rows, loop = false) {
  const count = cols * rows,
    make = () => new Float32Array(count)
  const x = make(),
    y = make(),
    vx = make(),
    vy = make(),
    px = make(),
    py = make(),
    a = make(),
    b = make()
  const tx = make(),
    ty = make()
  function advance() {
    for (let i = 0; i < count; i++) {
      const u = i % cols,
        v = (i / cols) | 0
      const l = u ? i - 1 : loop ? i + cols - 1 : i,
        r = u === cols - 1 ? (loop ? i - cols + 1 : i) : i + 1
      const up = v ? i - cols : i,
        down = v === rows - 1 ? i : i + cols
      const t = v / (rows - 1)
      const spring = (loop ? 410 : 530) * (1 - 0.61 * t)
      const damp = 2 * sqrt(spring) * (0.86 - 0.23 * t)
      const across = loop ? 235 : 435
      vx[i] +=
        step *
        (spring * (tx[i] - x[i]) -
          damp * vx[i] +
          across * (x[l] + x[r] - 2 * x[i]) +
          310 * (x[up] - x[i]) +
          135 * (x[down] - x[i]))
      vy[i] +=
        step *
        (spring * (ty[i] - y[i]) -
          damp * vy[i] +
          across * (y[l] + y[r] - 2 * y[i]) +
          310 * (y[up] - y[i]) +
          135 * (y[down] - y[i]))
    }
    px.set(x)
    py.set(y)
    for (let i = 0; i < count; i++) {
      x[i] += vx[i] * step
      y[i] += vy[i] * step
    }
  }
  return {
    tx,
    ty,
    a,
    b,
    advance,
    reset() {
      for (const f of [x, y, vx, vy, px, py, a, b]) f.fill(0)
    },
    interpolate(f) {
      for (let i = 0; i < count; i++) {
        a[i] = px[i] + (x[i] - px[i]) * f
        b[i] = py[i] + (y[i] - py[i]) * f
      }
    },
  }
}
const C = 15,
  R = 12,
  N = 32,
  H = 7
export function airstream(...attachments) {
  const mantle = sheet(C, R),
    skirt = sheet(N, H, true)
  const a = {
    mantle,
    skirt,
    time: 0,
    phase: 0,
    power: 0,
    charge: 0,
    burst: 0,
    flow: 0,
    side: 0,
    climb: 0,
    lean: 0,
  }
  let rig,
    carry = 0,
    pace = 0,
    turn = 0,
    speed = 0,
    flare = 0
  function update(p, release) {
    const follow = (old, value, rate) =>
      old + (value - old) * (1 - exp(-rate * step))
    const forward = clamp(p.windForward / 38, -1, 1),
      lateral = clamp(p.windSide / 38, -1, 1)
    const velocity = clamp(p.velocity / 38)
    speed = follow(speed, velocity, 10)
    turn = follow(turn, p.turn, 7)
    a.flow = follow(a.flow, forward, 9)
    a.side = follow(a.side, -lateral + 0.42 * turn, 9)
    a.lean = follow(a.lean, p.lean, 12)
    a.climb = follow(a.climb, p.climb, 8)
    a.charge = follow(a.charge, p.gather, 7)
    // Evaluate the release pulse at the substep, even on long frames.
    const age = p.castAge - (carry - step)
    const impulse = p.castStrength * sin(PI * clamp((age - 0.06) / 0.41))
    a.burst = follow(
      a.burst,
      min(1, impulse + 0.42 * release),
      impulse > 0.15 ? 15 : 5,
    )
    const { flow, charge, side, climb, burst } = a
    const fast = flow > 0 ? sqrt(flow) : 0
    const pressure = 1 - exp(-1.97 * speed - 1.5 * charge - 1.04 * burst)
    a.power = pressure
    pace = follow(pace, 2.22 + 3.68 * pressure + 1.85 * speed + 1.7 * charge, 6)
    a.phase += step * pace
    const phase = a.phase
    flare = follow(flare, 0.22 * charge + 0.14 * burst + 0.085 * pressure, 9)
    // Blend gravity and airflow in the leaning torso's frame. At speed the
    // train goes taut. Most small ripples survive only near the free edge.
    const tension = clamp(speed * speed + 0.25 * charge)
    const drag = clamp(
      0.91 * fast + 0.27 * flow + 0.88 * a.lean + 0.14 * abs(side),
      -0.08,
      0.56,
    )
    const rise = clamp(
      drag + (0.98 * charge + 0.36 * burst) * (1 - 0.86 * fast) - 0.19 * climb,
      0.0,
      1.03 - 0.49 * fast,
    )
    const gust = sin(0.48 * phase + 0.62 * sin(0.24 * phase))
    for (let j = 0; j < R; j++) {
      const t = j / (R - 1),
        flex = 1 - exp(-5 * t)
      for (let i = 0; i < C; i++) {
        const k = j * C + i,
          u = (i * 2) / (C - 1) - 1
        const wave =
          phase -
          6.21 * t +
          1.1 * u +
          0.55 * gust +
          0.29 * sin(u * 5 + phase * 0.43)
        const flutter =
          sin(wave) +
          0.45 * sin(1.58 * wave + 2.28 * u) +
          0.21 * cos(2.58 * wave - u * 4)
        const ripple =
          (0.046 + 0.315 * pressure) *
          (0.4 + 0.71 * t) *
          flutter *
          (1 - 0.49 * tension)
        const edge =
          u *
          u *
          (0.077 * pressure + 0.073 * charge * cos(0.73 * phase - 4 * t + u))
        mantle.tx[k] = flex * (rise + edge + ripple + 0.062 * gust * charge)
        mantle.ty[k] =
          flex *
          (0.56 * side +
            0.17 * turn +
            (0.036 + 0.118 * pressure) * cos(0.74 * wave - u) +
            0.107 * u * charge +
            0.046 * charge * sin(wave * 0.44))
      }
    }
    for (let j = 0; j < H; j++) {
      const t = j / (H - 1)
      for (let i = 0; i < N; i++) {
        const k = j * N + i,
          q = (i * tau) / N,
          back = max(0, cos(q))
        const w = phase - 3.93 * t + q * 3 + 0.32 * gust
        const rip =
          sin(w) +
          0.46 * cos(1.58 * phase - t * 5 - q * 5) +
          0.26 * sin(q * 7 - 2.2 * t + 0.74 * phase)
        skirt.tx[k] =
          flare + 0.24 * back * flow + (0.017 + 0.092 * pressure) * rip
        skirt.ty[k] =
          0.03 * abs(side) +
          back * 0.115 * flow +
          0.08 * charge +
          0.045 * burst -
          0.03 * climb +
          (0.009 + 0.033 * pressure) * sin(w - 0.61)
      }
    }
    for (const part of attachments) part.advance(a, step)
    mantle.advance()
    skirt.advance()
  }
  return (time, pose, release) => {
    if (rig !== pose.rig) {
      rig = pose.rig
      carry = 0
      pace = 2.22
      speed = turn = flare = 0
      for (const part of attachments) part.reset()
      mantle.reset()
      skirt.reset()
      for (const key of [
        'phase',
        'power',
        'charge',
        'burst',
        'flow',
        'side',
        'climb',
        'lean',
      ])
        a[key] = 0
    }
    a.time = time
    carry += min(0.1, pose.dt)
    while (carry + 1e-10 >= step) {
      update(pose, release)
      carry -= step
    }
    for (const part of attachments) part.interpolate(carry / step)
    mantle.interpolate(carry / step)
    skirt.interpolate(carry / step)
    return a
  }
}
function sample(data, index, stride, fx, fy, offset = 1) {
  const base = data[index] + (data[index + offset] - data[index]) * fx
  index += stride
  return (
    base + (data[index] + (data[index + offset] - data[index]) * fx - base) * fy
  )
}
export function hem(pieces) {
  const bindings = pieces.map((mesh) => {
    const p = mesh.geometry.attributes.position,
      local = mesh.position
    const jewel = mesh.geometry.type === 'OctahedronGeometry',
      data = []
    for (let i = 0; i < (jewel ? 1 : p.count); i++) {
      const x = jewel ? local.x : p.getX(i),
        y = jewel ? local.y : p.getY(i),
        z = jewel ? local.z : p.getZ(i)
      if (y > 0.9) continue
      const t = clamp((0.9 - y) / 0.596),
        q = ((Math.atan2(x, z) / tau + 1) % 1) * N,
        v = t * (H - 1)
      const col = q | 0,
        row = min(H - 2, v | 0)
      data.push({
        i,
        x,
        y,
        z,
        w: t * t,
        index: row * N + col,
        fx: q - col,
        fy: v - row,
        off: col === N - 1 ? 1 - N : 1,
      })
    }
    return { mesh, p, jewel, data }
  })
  return ({ phase, side, flow, charge, power, skirt }) => {
    const twist = (0.11 * charge + 0.045 * power) * sin(phase * 0.58)
    for (const { mesh, p, jewel, data } of bindings) {
      for (const { i, x, y, z, w, index, fx, fy, off } of data) {
        const f = sample(skirt.a, index, N, fx, fy, off) * w
        const rise = sample(skirt.b, index, N, fx, fy, off) * w
        const dx =
          x * (1 + f) +
          w * (twist * z + side * 0.167 + 0.014 * cos(phase - 2 * w))
        const dy = y + rise
        const dz = z * (1 + f) + w * (0.084 * flow - twist * x)
        if (jewel) mesh.position.set(dx, dy, dz)
        else p.setXYZ(i, dx, dy, dz)
      }
      if (!jewel) {
        p.needsUpdate = true
        mesh.geometry.computeVertexNormals()
      }
    }
  }
}
// Integrate along each warp thread so the woven panel cannot stretch
// when the wizard turns or dives. Render at a finer resolution than the solver.
export function drape(mesh, ribbon = 0) {
  const geo = mesh.geometry,
    pos = geo.attributes.position,
    rest = pos.array.slice()
  const W = ribbon ? 6 : 84,
    D = ribbon ? 24 : 44,
    stride = (W + 1) * 3
  geo.boundingSphere = new T.Sphere(new T.Vector3(0, 0.94, 0.82), 2.5)
  return ({ mantle, phase, power, charge, side }) => {
    for (let i = 0; i <= W; i++) {
      const u = (i / W) * 2 - 1,
        v = ribbon ? ribbon * (0.95 + 0.05 * u) : u
      const col = (v + 1) * 0.5 * (C - 1),
        x0 = min(C - 2, col | 0),
        dx = col - x0
      let x = rest[i * 3],
        y = rest[i * 3 + 1],
        z = rest[i * 3 + 2]
      for (let j = 1; j <= D; j++) {
        const t = j / D,
          row = t * (R - 1),
          y0 = min(R - 2, row | 0),
          dy = row - y0,
          index = y0 * C + x0
        const k = (j * (W + 1) + i) * 3
        let pitch = sample(mantle.a, index, C, dx, dy),
          sway = sample(mantle.b, index, C, dx, dy)
        if (ribbon) {
          const ripple = phase * 0.91 - t * 7 + ribbon * 1.8
          pitch +=
            t * (0.068 + 0.086 * charge + (0.11 + 0.155 * power) * sin(ripple))
          sway +=
            t *
            (ribbon * (0.12 + 0.12 * charge) +
              (0.15 + 0.148 * power) * cos(ripple * 0.78) +
              side * 0.1)
        }
        const rx = rest[k] - rest[k - stride],
          ry = rest[k + 1] - rest[k + 1 - stride],
          rz = rest[k + 2] - rest[k + 2 - stride]
        const down = ry * cos(pitch) + rz * sin(pitch)
        x += rx * cos(sway) - down * sin(sway)
        y += rx * sin(sway) + down * cos(sway)
        z += rz * cos(pitch) - ry * sin(pitch)
        pos.setXYZ(k / 3, x, y, z)
      }
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
  }
}
