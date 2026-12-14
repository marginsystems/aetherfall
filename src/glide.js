import * as T from 'three'
// Integrate the requested velocity exactly for each interval. Direction
// changes get a faster response than launches, with separate sprint thrust.
export function pilot() {
  const velocity = new T.Vector3(),
    wish = velocity.clone(),
    travel = velocity.clone()
  let thrust = 0,
    drive = 0,
    cameraY = 0,
    zoom = 0,
    offset = 0
  return function fly(dt, command, fast, pos, forward, right, world) {
    const intent = command.lengthSq() > 0
    const sprint = fast && intent
    let remaining = dt
    while (remaining > 1e-6) {
      const h = Math.min(1 / 120, remaining)
      remaining -= h
      thrust = T.MathUtils.damp(thrust, sprint ? 1 : 0, sprint ? 8.5 : 13, h)
      const rate = !intent
        ? 19
        : velocity.dot(command) < 0
          ? 27
          : velocity.lengthSq() > 49
            ? 16
            : 13
      const k = -Math.expm1(-rate * h)
      wish.copy(command).multiplyScalar(15 + 23 * thrust)
      pos
        .addScaledVector(wish, h - k / rate)
        .addScaledVector(velocity, k / rate)
      velocity.lerp(wish, k)
    }
    if (!intent && velocity.lengthSq() < 0.0004) velocity.setScalar(0)
    for (const axis of ['x', 'z']) {
      if (Math.abs(pos[axis]) >= world.bound - 5) {
        pos[axis] = Math.sign(pos[axis]) * (world.bound - 5)
        if (pos[axis] * velocity[axis] > 0) velocity[axis] = 0
      }
    }
    const horizontal = Math.hypot(velocity.x, velocity.z)
    let floor = 1,
      lead = 1
    // Look ahead along actual travel. Clear tall trees and towers in an arc.
    for (let i = 0; i <= (horizontal > 1 ? 16 : 0); i++) {
      const t = i / 16
      const x = pos.x + velocity.x * 0.48 * t,
        z = pos.z + velocity.z * 0.48 * t
      let height = 0
      for (const a of [-0.52, 0, 0.52])
        for (const b of [-0.52, 0, 0.52])
          height = Math.max(height, world.top(x + a, z + b))
      if (!i) floor = height + 1
      lead = Math.max(lead, height + 1.35 - t * t * 80)
    }
    const oldY = pos.y
    pos.y = T.MathUtils.clamp(
      pos.y + Math.max(0, lead - pos.y) * (1 - Math.exp(-12 * dt)),
      floor,
      106,
    )
    if ((pos.y <= floor && velocity.y < 0) || (pos.y >= 106 && velocity.y > 0))
      velocity.y = 0
    const speed = velocity.length()
    travel.copy(velocity).multiplyScalar(1 / Math.max(15, speed))
    drive = T.MathUtils.damp(drive, Math.min(1, speed / 15), 10, dt)
    zoom = T.MathUtils.damp(zoom, Math.max(0, (speed - 15) / 23), 7, dt)
    offset = T.MathUtils.damp(offset, travel.dot(right), 8, dt)
    const lag = pos.y - oldY
    cameraY = T.MathUtils.clamp((cameraY - lag) * Math.exp(-10 * dt), -1.6, 0)
    const inputWeight = 0.32
    return {
      speed,
      velocity,
      zoom,
      offset,
      drive,
      cameraY,
      thrust,
      // A small lead on the torso starts the pose on the same frame as input.
      direction: travel.clone().lerp(command, inputWeight),
      gaze: command.dot(right),
      aimForward: command.dot(forward),
    }
  }
}

// A pair of short ribbons drawn through actual world-space cape positions.
// Sampling by time keeps the length independent of display refresh rate.
export function wake(scene, side) {
  const N = 30,
    history = [],
    g = new T.BufferGeometry(),
    tri = []
  const positions = new T.Float32BufferAttribute(new Float32Array(N * 6), 3)
  const fade = new T.Float32BufferAttribute(new Float32Array(N * 2), 1)
  g.setAttribute('position', positions)
  g.setAttribute('fade', fade)
  for (let i = 1; i < N; i++) {
    let k = i * 2
    tri.push(k - 2, k - 1, k, k - 1, k + 1, k)
  }
  g.setIndex(tri)
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: {
        tint: { value: new T.Color(side > 0 ? 0x37ffff : 0xc471ff) },
      },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      vertexShader: `attribute float fade; varying float strength; void main(){strength=fade;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform vec3 tint; varying float strength; void main(){gl_FragColor=vec4(tint+strength*.28,strength);}`,
    }),
  )
  mesh.frustumCulled = false
  scene.add(mesh)
  const prev = new T.Vector3(),
    axis = new T.Vector3(),
    cam = new T.Vector3()
  let stamp = 0,
    identity
  return function trace(now, source, pose, camera, rig) {
    if (identity !== rig) {
      history.length = 0
      identity = rig
      stamp = now
      prev.copy(source)
    }
    const power = pose.speed * (0.39 + 0.42 * pose.boost)
    while (stamp + 1 / 90 <= now) {
      stamp += 1 / 90
      history.unshift({
        p: prev
          .clone()
          .lerp(source, 1 - (now - stamp) / Math.max(0.0112, pose.dt)),
        power,
      })
      if (history.length > N - 1) history.pop()
    }
    prev.copy(source)
    const n = history.length
    mesh.visible = n > 2 && history.some((a) => a.power > 0.025)
    if (!mesh.visible) return
    for (let j = 0; j <= n; j++) {
      const p = j ? history[j - 1].p : source
      const width = (1 - j / N) * (j ? history[j - 1].power : power)
      axis
        .subVectors(j < n ? history[j].p : p, j > 1 ? history[j - 2].p : source)
        .cross(cam.subVectors(camera.position, p))
        .normalize()
        .multiplyScalar(0.072 * width)
      positions.setXYZ(j * 2, p.x + axis.x, p.y + axis.y, p.z + axis.z)
      positions.setXYZ(j * 2 + 1, p.x - axis.x, p.y - axis.y, p.z - axis.z)
      fade.setX(j * 2, width * 0.94)
      fade.setX(j * 2 + 1, width * 0.17)
    }
    g.setDrawRange(0, n * 6)
    positions.needsUpdate = fade.needsUpdate = true
  }
}
