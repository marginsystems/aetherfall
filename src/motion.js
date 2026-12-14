// Damped oscillators evaluated analytically for each step, including slow frames.
// Drive pose channels from a blend of control intent and measured velocity.
export function flightRig() {
  const joints = new Map(),
    trail = []
  let lastYaw = 0,
    phase = 0
  function spring(name, goal, rate, dt, damping = 0.74) {
    if (!joints.has(name)) joints.set(name, { x: 0, v: 0 })
    const j = joints.get(name),
      x = j.x - goal,
      a = rate * damping,
      b = rate * Math.sqrt(1 - damping * damping)
    const c = Math.cos(b * dt),
      s = Math.sin(b * dt) / b,
      f = Math.exp(-a * dt)
    j.x = goal + f * (x * c + (j.v + a * x) * s)
    j.v = f * (j.v * c - (rate * rate * x + a * j.v) * s)
    return j.x
  }
  return function step(dt, forward, side, rise, fast, yaw) {
    const limit = (v) => Math.max(-1, Math.min(1, v))
    let rate = limit(((yaw - lastYaw) / Math.max(0.001, dt)) * 0.37)
    lastYaw = yaw
    const stride = Math.hypot(forward, side, rise)
    const push = spring('push', forward, 16, dt),
      slide = spring('slide', side, 17, dt)
    const climb = spring('climb', rise, 14, dt),
      boost = spring('boost', fast * stride, 9, dt)
    const turn = spring('turn', rate, 12, dt),
      speed = spring('speed', stride, 14, dt)
    const bank = limit(-slide + 0.68 * turn)
    const surge = limit(joints.get('push').v * 0.16),
      bob = limit(joints.get('climb').v * 0.16)
    const brake = spring(
      'brake',
      Math.max(0, -joints.get('speed').v * 0.21),
      17,
      dt,
    )
    const lean =
      -push * (push > 0 ? 0.53 + 0.28 * boost : 0.27 + 0.14 * boost) -
      0.12 * surge +
      0.18 * climb -
      0.14 * Math.max(0, -climb)
    const roll = bank * (0.45 + 0.16 * boost)
    const twist = -0.85 * slide + 0.24 * turn
    const sway = spring('pendulum', -roll - 0.14 * surge, 8, dt, 0.36)
    const flutter = spring('flutter', lean, 8, dt, 0.5)
    phase += dt * (3.32 + speed * 1.36 + boost * 1.5)
    let x = bank * 0.49 + turn * 0.34,
      z =
        Math.max(0, push) * (0.78 + 0.32 * boost) +
        Math.abs(slide) * 0.29 +
        0.22 * speed
    let y = -climb * 0.37 + z * 0.28 + brake * 0.34
    // Disturbances travel down the cloth from the shoulders to the free hem.
    const inputs = [x, y, z]
    const steps = Math.max(1, Math.ceil(dt * 120))
    for (let j = 0; j < steps; j++) {
      ;[x, y, z] = inputs
      for (let i = 0; i <= 12; i++) {
        let row = (trail[i] ??= { x: 0, y: 0, z: 0 })
        const mix = 1 - Math.exp((-dt / steps) * (i ? 45 : 15))
        x = row.x += (x - row.x) * mix
        y = row.y += (y - row.y) * mix
        z = row.z += (z - row.z) * mix
      }
    }
    return {
      push,
      slide,
      climb,
      boost,
      turn,
      speed,
      bank,
      surge,
      bob,
      brake,
      lean,
      roll,
      twist,
      sway,
      flutter,
      phase,
      trail,
    }
  }
}
