// Two bending angles per link. The scalp and chin are fixed anchors.
// One chain controls each clump, with the individual curls retained on the GPU.
const { sin, cos, exp, abs, sqrt, min, max } = Math
const clamp = (x, r = 1) => max(-r, min(r, x))
export function locks(guides) {
  const stride = 17,
    width = stride * 2,
    size = guides.length * stride
  const array = () => new Float32Array(size)
  const pitch = array(),
    bank = array(),
    vp = array(),
    vb = array(),
    oldP = array(),
    oldB = array()
  const data = new Float32Array(8 * size)
  const chains = guides.map(({ path, kind, phase }, index) => {
    const n = path.length - 1,
      root = path[0],
      links = []
    let length = 0
    for (let j = 1; j <= n; j++) {
      const [x, y, z] = path[j].map((v, k) => v - path[j - 1][k])
      length += Math.hypot(x, y, z)
      const t = (j - 0.5) / n
      links.push({ x, y, z, t, flex: 1 - exp(-4.45 * t) })
    }
    const side = clamp(root[0] / (kind === 1 ? 0.245 : 0.13))
    // The heavy beard is less responsive than the ends of the mane.
    const rate = clamp(0.73 / length, 1.21) * (kind === 2 ? 0.86 : 1)
    // Outer, shorter layers are sheltered by the brim and longer hair.
    const exposure =
      min(1, 0.69 + 0.47 * (length - 0.6)) * (1 - 0.24 * abs(side))
    return { start: index * stride, links, side, kind, phase, rate, exposure }
  })
  function reset() {
    for (const values of [pitch, bank, vp, vb, oldP, oldB]) values.fill(0)
  }
  function advance(air, dt) {
    const { phase, charge, flow, side, climb, burst, power, lean } = air
    const headwind = max(0, flow),
      reverse = max(0, -flow)
    const drag = sqrt(headwind),
      tension = headwind * headwind
    // At high speed a charging updraft widens the fan of hair, without
    // piling more lift on top of the air already flowing over the hat.
    const plume = charge * (1 - 0.64 * drag)
    const pull = clamp(
      0.925 * drag +
        0.23 * lean +
        0.535 * plume +
        0.25 * burst -
        0.24 * climb -
        0.27 * reverse,
      0.825,
    )
    const lateral = clamp(
      0.83 * side + 0.075 * charge * sin(phase * 0.53),
      0.83,
    )
    const gust = 0.055 + 0.135 * power - 0.057 * tension
    oldP.set(pitch)
    oldB.set(bank)
    for (const chain of chains) {
      const { start, links, side: s, phase: h, kind, rate, exposure } = chain
      if (kind === 5) continue
      const bias = sin(h),
        arc = phase + 0.94 * s + 0.38 * bias
      const flutter = phase * 1.63 + h
      const stiff = rate * (1 + 0.17 * tension + 0.05 * bias)
      for (let j = 1; j <= links.length; j++) {
        const i = start + j,
          { t, flex } = links[j - 1],
          next = j === links.length ? i : i + 1
        // Eddies pass from roots to ends. Shorter locks have a smaller lag.
        const wave = sin(arc - 5.35 * t) + 0.36 * sin(flutter - 7.3 * t)
        const cross =
          cos(0.81 * phase - 4.62 * t + 1.6 * s + 0.42 * bias) +
          0.4 * cos(flutter - 6.4 * t)
        const ripple = gust * (0.37 + 0.9 * t)
        let p, b
        if (kind === 1) {
          p = flex * (-pull * exposure + ripple * wave + 0.06 * bias * power)
          b =
            flex *
            (lateral * (0.7 + 0.3 * exposure) +
              0.22 * s * charge +
              0.064 * s * burst +
              ripple * cross)
        } else if (kind === 2) {
          // Separate the hanging locks at the collar. Forward motion sweeps
          // the outer curls to the shoulders, never straight through the chest.
          p =
            flex *
            (0.104 +
              0.23 * reverse +
              (0.075 - 0.37 * abs(s) * t) * drag +
              0.485 * plume +
              0.22 * burst -
              0.12 * climb +
              0.66 * ripple * wave)
          b =
            flex *
            (0.73 * lateral +
              s * (0.83 * drag + 0.395 * charge + 0.17 * burst) +
              1.04 * ripple * cross +
              0.19 * charge * sin(phase * 0.71 - 3.2 * t))
        } else if (kind === 3) {
          p = flex * (-0.32 * pull + 0.35 * ripple * wave)
          b =
            flex * (0.36 * lateral + s * 0.116 * charge + 0.38 * ripple * cross)
        } else {
          p = flex * (-0.15 * headwind + 0.12 * plume + 0.33 * ripple * wave)
          b =
            flex *
            (s * (0.16 * plume + 0.095 * burst) +
              0.14 * lateral +
              0.33 * ripple * cross)
        }
        // Angular elasticity and damping, with more drag at a loose end.
        // A backward coupling to the next link smooths kinks in deep turns.
        const omega = (29 - 14 * t) * stiff,
          k = omega * omega
        const damping = 2 * omega * (0.79 - 0.16 * t + 0.08 * tension)
        const prev = 510 - 175 * t
        vp[i] +=
          dt *
          (k * (p - pitch[i]) -
            damping * vp[i] +
            prev * (pitch[i - 1] - pitch[i]) +
            184 * (pitch[next] - pitch[i]))
        vb[i] +=
          dt *
          (k * (b - bank[i]) -
            damping * vb[i] +
            prev * (bank[i - 1] - bank[i]) +
            184 * (bank[next] - bank[i]))
      }
      for (let i = start + 1; i <= start + links.length; i++) {
        pitch[i] += vp[i] * dt
        bank[i] += vb[i] * dt
      }
    }
  }
  // Integrate rotated rest links rather than stretching the ends. The
  // shader gets displacement plus an orthonormal rotation at each vertex.
  function interpolate(alpha) {
    for (const { start, links } of chains) {
      let dx = 0,
        dy = 0,
        dz = 0
      data[8 * start + 4] = data[8 * start + 6] = 1
      for (let j = 1; j <= links.length; j++) {
        const i = start + j,
          k = i * 8
        const { x, y, z } = links[j - 1]
        const p = oldP[i] + (pitch[i] - oldP[i]) * alpha,
          b = oldB[i] + (bank[i] - oldB[i]) * alpha
        const cp = cos(p),
          sp = sin(p),
          cb = cos(b),
          sb = sin(b)
        const down = y * cp - z * sp
        dx += x * cb - down * sb - x
        dy += x * sb + down * cb - y
        dz += y * sp + z * cp - z
        data[k] = dx
        data[k + 1] = dy
        data[k + 2] = dz
        data[k + 4] = cp
        data[k + 5] = sp
        data[k + 6] = cb
        data[k + 7] = sb
      }
    }
  }
  return { width, height: guides.length, data, reset, advance, interpolate }
}
