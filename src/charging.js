import * as T from 'three'
const { sin, cos, PI } = Math,
  TAU = 2 * PI
// Continuously deform a shared ribbon mesh. The only allocations are at setup.
export function channel(scene, fx) {
  const root = new T.Group(),
    v = new T.Vector3(),
    axis = new T.Vector3(),
    pt = new T.Vector3()
  const rune = () => {
    const m = fx.sigil(v, 0xffffff, 1)
    m.material.blending = T.AdditiveBlending
    return m
  }
  const seal = rune(),
    inner = rune(),
    floor = rune(),
    echo = rune(),
    core = fx.glow(v, 0xffffff, 1),
    haze = fx.glow(v, 0xffffff, 1)
  scene.add(root)
  root.add(seal, inner, floor, echo, core, haze)
  root.visible = false
  const count = 15,
    steps = 52,
    n = 2 * (steps + 1),
    geo = new T.BufferGeometry(),
    idx = []
  const pos = new T.BufferAttribute(
    new Float32Array(n * count * 3),
    3,
  ).setUsage(T.DynamicDrawUsage)
  const col = new T.BufferAttribute(
    new Float32Array(n * count * 3),
    3,
  ).setUsage(T.DynamicDrawUsage)
  for (let k = 0; k < count; k++)
    for (let j = 0; j < steps; j++) {
      const a = k * n + j * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  geo.setIndex(idx)
  geo.setAttribute('position', pos)
  geo.setAttribute('color', col)
  const luminous = {
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    fog: false,
  }
  const trails = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      ...luminous,
      side: T.DoubleSide,
      vertexColors: true,
    }),
  )
  const stars = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial(luminous),
    168,
  )
  const star = new T.Object3D(),
    color = new T.Color(),
    light = new T.Color(),
    white = new T.Color(0xfff5dc)
  stars.frustumCulled = trails.frustumCulled = false
  stars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(trails, stars)
  const petals = Array.from({ length: 10 }, () => {
    const shard = new T.Mesh(
      stars.geometry,
      new T.MeshBasicMaterial({ ...luminous, side: T.DoubleSide }),
    )
    root.add(shard)
    return shard
  })
  const arcs = [rune(), rune(), rune()]
  root.add(...arcs)
  const hub = v.clone()
  let phase = 0,
    last = 0
  return function draw(t, x, feet, hand, camera, c, target) {
    root.visible = x > 0
    if (!root.visible) {
      last = t
      return
    }
    phase += (t - last) * (1.6 + 3.4 * x)
    last = t
    const pulse = 0.5 + 0.5 * sin(t * 13),
      fade = Math.min(1, x * 11),
      s = 0.46 + 0.6 * x + 0.035 * pulse
    color.set(c)
    function glyph(m, p, size, a, angle) {
      m.position.copy(p)
      m.material.color.copy(color)
      m.material.opacity = a * fade
      m.scale.setScalar(size)
      m.rotation.set(-PI / 2, 0, angle)
    }
    // Each milestone forges another pair of suspended prismatic feathers.
    hub.lerpVectors(feet, hand, 0.39)
    petals.forEach((m, j) => {
      const rank = Math.floor(j / 2),
        side = j % 2 ? 1 : -1
      const u = Math.min(1, Math.max(0, (x - rank * 0.2 - 0.079) * 9))
      m.visible = u > 0
      if (!m.visible) return
      const theta = 0.28 + rank * 0.35 + 0.08 * sin(3 * t + rank)
      const d = 1.36 + 0.49 * x + 0.09 * sin(2 * t + rank)
      m.position
        .set(side * cos(theta) * d, 0.16 + sin(theta) * d, -0.58)
        .applyQuaternion(camera.quaternion)
        .add(hub)
      m.quaternion.copy(camera.quaternion)
      m.rotateZ(side * (theta - PI / 2))
      m.rotateY(t * 3 + rank)
      m.scale.set(0.062 * u, (0.18 + 0.29 * x) * u, 0.081 * u)
      m.material.color.copy(color).lerp(white, 0.23 + 0.18 * sin(3 * t + rank))
      m.material.opacity = 0.84 * u
    })
    arcs.forEach((m, j) => {
      const u = Math.min(1, Math.max(0, (x - 0.24 - j * 0.3) * 7))
      m.visible = u > 0 && !!target
      if (!m.visible) return
      glyph(
        m,
        target,
        (j === 2 ? 39 : 18 + j * 8) * u,
        0.21 + 0.11 * pulse,
        (j % 2 ? 1 : -1) * phase * 0.19,
      )
      m.position.y += 7 + j * 10 + 2 * sin(t * 2.4 + j)
    })
    glyph(floor, feet, 3.58 + 1.89 * x, 0.28 + 0.33 * x, -phase * 0.42)
    glyph(seal, hand, 1.86 * s, 0.89, 0)
    seal.quaternion.copy(camera.quaternion)
    seal.rotateZ(phase * 0.83)
    glyph(inner, hand, 1.28 * s, 0.81, 0)
    inner.quaternion.copy(camera.quaternion)
    inner.rotateY(0.76 * sin(phase))
    inner.rotateZ(-phase)
    echo.visible = !!target
    if (target) {
      glyph(echo, target, 10 + 23 * x, 0.42 + 0.24 * pulse, phase * 0.43)
      echo.position.y += 0.7
    }
    core.position.copy(hand)
    haze.position.copy(hand)
    core.scale.setScalar(s * (1 + 0.24 * pulse))
    core.material.opacity = fade
    haze.material.color.copy(color)
    haze.material.opacity = fade * (0.39 + 0.2 * pulse)
    haze.scale.setScalar(s * 3.3)
    for (let k = 0; k < count; k++) {
      const base = k * 2.39996
      for (let j = 0; j <= steps; j++) {
        const u = j / steps,
          a = base + phase + u * (k < 6 ? 4.6 : TAU),
          f = k * n + 2 * j
        let w = 0.008 + 0.009 * x
        if (k < 6) {
          const q = 1 - u,
            r = q * (1.38 + 0.94 * x)
          pt.lerpVectors(feet, hand, u).add(
            v.set(cos(a) * r, 0.25 * q + q * 0.31 * sin(a * 2), sin(a) * r),
          )
          w *=
            0.79 *
            sin(PI * u) ** 0.61 *
            (0.69 + 0.31 * cos(13 * u - 3 * phase + base))
        } else if (k < 9) {
          const r = s * (0.63 + 0.106 * (k - 6))
          pt.set(r * cos(a), r * sin(a), 0)
          pt.applyAxisAngle(
            axis.set(cos(base), sin(base), 0),
            1.13 + 0.27 * sin(base + phase),
          )
            .applyQuaternion(camera.quaternion)
            .add(hand)
          w *= 0.45 + 0.38 * sin(a * 2)
        } else {
          const q = 1 - u,
            r = q * (0.91 + x * 0.78),
            b = base + phase * 0.61 + 1.82 * u
          const jitter =
            (0.035 + 0.052 * x) *
            sin(j * 3.17 + base + Math.floor(t * 19)) *
            sin(PI * u)
          pt.set(
            r * cos(b) + jitter,
            r * sin(b) + jitter * sin(j * 2),
            q * 0.37 * cos(base * 3),
          )
            .applyQuaternion(camera.quaternion)
            .add(hand)
          w *=
            sin(PI * u) *
            Math.max(0, 2 * x - 1) *
            (0.56 + 0.45 * cos(base + t * 15))
        }
        axis
          .set(cos(a), sin(a), 0.33)
          .applyQuaternion(camera.quaternion)
          .multiplyScalar(w)
        light
          .copy(color)
          .lerp(white, 0.28 + 0.21 * sin(phase * 3 - u * 12 + base))
          .multiplyScalar(fade)
        for (let i = 0; i < 2; i++) {
          const sign = i ? 1 : -1
          pos.setXYZ(
            f + i,
            pt.x + axis.x * sign,
            pt.y + axis.y * sign,
            pt.z + axis.z * sign,
          )
          col.setXYZ(f + i, light.r, light.g, light.b)
        }
      }
    }
    pos.needsUpdate = col.needsUpdate = true
    stars.count = Math.floor(62 + 106 * x)
    for (let i = 0; i < stars.count; i++) {
      const u = (0.61803 * i + phase * (0.11 + 0.032 * (i % 4))) % 1,
        a = phase + i * 2.399 + u * 4,
        r = (1 - u) * (0.6 + 1.8 * x)
      star.position
        .lerpVectors(feet, hand, u)
        .add(v.set(r * cos(a), r * sin(i * 13.8) + 0.6 * (1 - u), r * sin(a)))
      const d = (0.009 + (0.024 * (i % 7)) / 6) * sin(PI * u) ** 0.5 * fade
      star.scale.set(d, d, d * (i % 4 === 0 ? 5 : 1.6))
      star.lookAt(hand)
      star.updateMatrix()
      stars.setMatrixAt(i, star.matrix)
      stars.setColorAt(i, i % 3 ? color : white)
    }
    stars.instanceMatrix.needsUpdate = stars.instanceColor.needsUpdate = true
  }
}
