import { ascension } from './ascension.js'
import * as T from 'three'
import { fireMesh, plume, coronas } from './fire.js'
import { elementalArts } from './arts.js'
import { spells } from './runes.js'
const V = (...args) => new T.Vector3(...args),
  rand = Math.random,
  tau = 2 * Math.PI
const { sin, cos } = Math
const vector = () => V().randomDirection()
function texture(sigil = false) {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')
  g.translate(256, 256)
  if (!sigil) {
    let t = g.createRadialGradient(0, 0, 0, 0, 0, 256)
    for (let [p, a] of [
      [0, 1],
      [0.1, 0.94],
      [0.2, 0.56],
      [0.42, 0.19],
      [0.7, 0.048],
      [1, 0],
    ])
      t.addColorStop(p, 'rgba(255,255,255,' + a + ')')
    g.fillStyle = t
    g.fillRect(-256, -256, 512, 512)
  } else {
    g.strokeStyle = g.fillStyle = 'white'
    g.shadowColor = 'white'
    g.shadowBlur = 8
    for (let r of [248, 238, 196, 187, 96]) {
      g.lineWidth = r === 238 ? 5 : 2
      g.beginPath()
      g.arc(0, 0, r, 0, tau)
      g.stroke()
    }
    g.lineWidth = 3
    for (let i = 0; i < 3; i++) {
      g.beginPath()
      g.moveTo(0, -188)
      g.lineTo(163, 94)
      g.lineTo(-163, 94)
      g.closePath()
      g.stroke()
      g.rotate(tau / 9)
    }
    for (let i = 0; i < 36; i++) {
      g.rotate(tau / 36)
      g.beginPath()
      g.moveTo(-9, 207)
      g.lineTo(0, 227)
      g.lineTo(9, 207)
      if (i % 2) g.closePath()
      g.stroke()
      g.fillRect(-2, 212, 4, 5)
    }
  }
  return new T.CanvasTexture(c)
}
export function magic(scene, world, sound, hit) {
  const shocks = []
  let jobs = [],
    debris = [],
    motes = [],
    shake = 0
  const flashColor = new T.Color(0xffd491),
    tmpColor = new T.Color(),
    whiteColor = new T.Color(0xffffff)
  const sphere = new T.SphereGeometry(1, 18, 12),
    ring = new T.TorusGeometry(1, 0.012, 6, 90),
    plane = new T.PlaneGeometry(1, 1),
    glowMap = texture(),
    glyph = texture(true)
  const cube = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshLambertMaterial(),
    1800,
  )
  cube.count = 0
  cube.frustumCulled = false
  scene.add(cube)
  let dummy = new T.Object3D()
  const geom = new T.BufferGeometry()
  for (let [k, n] of [
    ['position', 3],
    ['tint', 3],
    ['radius', 1],
  ])
    geom.setAttribute(k, new T.BufferAttribute(new Float32Array(3200 * n), n))
  const sparks = new T.Points(
    geom,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { scale: { value: 800 } },
      vertexShader:
        'attribute float radius;attribute vec3 tint;varying vec3 v;uniform float scale;void main(){v=tint;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(scale*radius/max(0.1,-p.z),1.,220.);}',
      fragmentShader:
        'varying vec3 v;void main(){float a=max(0.,1.-2.*length(gl_PointCoord-.5));gl_FragColor=vec4(v,a*a*(.6+2.*a*a));}',
    }),
  )
  sparks.frustumCulled = false
  scene.add(sparks)
  function mote(p, v, r, c, time, gravity = 0) {
    if (motes.length >= 3200) motes.shift()
    motes.push({
      p: p.clone(),
      v,
      r,
      c: new T.Color(c),
      t: time,
      l: time,
      g: gravity,
    })
  }
  function obj(geo, c, p, scale = 1, add = true, map = null) {
    let m = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        color: c,
        map,
        transparent: true,
        side: T.DoubleSide,
        depthWrite: false,
        blending: add ? T.AdditiveBlending : T.NormalBlending,
        fog: false,
      }),
    )
    m.position.copy(p)
    m.scale.setScalar(scale)
    scene.add(m)
    return m
  }
  function glow(p, c, r) {
    let b = new T.Sprite(
      new T.SpriteMaterial({
        map: glowMap,
        color: c,
        blending: T.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        fog: false,
      }),
    )
    b.scale.setScalar(r)
    b.position.copy(p)
    scene.add(b)
    return b
  }
  function sigil(p, c, r) {
    let b = obj(plane, c, p, r, false, glyph)
    b.rotation.x = -Math.PI / 2
    return b
  }
  function drop(m) {
    scene.remove(m)
    m.userData.cleanup?.()
    m.material?.dispose()
    if (m.isInstancedMesh) m.dispose()
    if (m.userData.own) m.geometry.dispose()
  }
  function animate(time, fn, items = [], end = null) {
    jobs.push({ t: 0, time, fn, items, end })
  }
  function after(time, fn) {
    animate(time, () => {}, [], fn)
  }
  function wave(p, r, c, tilt = 0) {
    let w = obj(ring, c, p, 1)
    w.rotation.x = Math.PI / 2 + tilt
    animate(
      0.85,
      (t) => {
        w.scale.setScalar(r * (0.08 + 1.5 * (1 - (1 - t) ** 3)))
        w.material.opacity = (1 - t) ** 1.4
      },
      [w],
    )
  }
  function line(arr, c, r, life) {
    let path = new T.CatmullRomCurve3(arr),
      b = obj(
        new T.TubeGeometry(path, Math.max(2, arr.length * 2), r, 6, false),
        c,
        arr[0].clone().multiplyScalar(0),
      )
    b.userData.own = true
    animate(life, (t) => (b.material.opacity = (1 - t) ** 1.3), [b])
  }
  function lightning(p, high = 57) {
    let arr = []
    for (let j = 0; j <= 18; j++) {
      let a = p
        .clone()
        .add(V(rand() * 5 - 2.5, (j * high) / 18, rand() * 5 - 2.5))
      if (!j) a.copy(p)
      arr.push(a)
      if (j % 4 === 2)
        line(
          [
            a,
            a.clone().add(vector().multiplyScalar(4)),
            a.clone().add(V(rand() * 17 - 8, -9, rand() * 17 - 8)),
          ],
          0x97bfff,
          0.11,
          0.36,
        )
    }
    line(arr, 0xeafcff, 0.218, 0.58)
    line(arr, 0x2848ea, 0.69, 0.32)
  }
  function edit(p, r, type = 'blast', pull = false) {
    p = p.clone()
    return world.change(p, r, type, ({ count, bits, cores, ice }) => {
      // A destroyed heart discharges once. New blasts go through the same
      // voxel edits, so neighbouring hearts can chain without scripted paths.
      if (type !== 'mend')
        for (const [j, center] of cores.entries()) {
          const orb = glow(center, 0x56fbff, 11)
          animate(
            0.18 + 0.085 * j,
            (t) => {
              orb.scale.setScalar(8 + 18 * t)
              orb.material.opacity = t
            },
            [orb],
            () => {
              haloWave(center, 32, 0xb160ff, 0.86, 2, 0.46)
              for (let k = 0; k < 7; k++) {
                const d = vector()
                d.y = Math.abs(d.y)
                line(
                  [
                    center,
                    center
                      .clone()
                      .addScaledVector(d, 6)
                      .add(V(0, 3, 0)),
                    center.clone().addScaledVector(d, 17),
                  ],
                  0x83feff,
                  0.094,
                  0.54,
                )
              }
              boom(center, 12.8, 0x41eaff)
            },
          )
        }
      if (ice > 1800 && type === 'blast') {
        spray(p, Math.min(r + 4, 16), 0x69efff, 49, 1.1)
        sound.shatter()
        const shards = new T.InstancedMesh(
          new T.OctahedronGeometry(1),
          new T.MeshStandardMaterial({
            color: 0x4aefff,
            emissive: 0x1454ab,
            flatShading: true,
            roughness: 0.19,
            metalness: 0.31,
          }),
          72,
        )
        shards.userData.own = true
        shards.frustumCulled = false
        shards.count = 0
        scene.add(shards)
        const speeds = Array.from({ length: 72 }, () => {
          const v = vector().multiplyScalar(5 + rand() * 15)
          v.y = abs(v.y) + 8
          return v
        })
        animate(
          1.43,
          (t) => {
            shards.count = speeds.length
            const age = t * 1.43
            speeds.forEach((v, j) => {
              dummy.position.copy(p).addScaledVector(v, age)
              dummy.position.y -= 16 * age * age
              dummy.scale
                .set(0.15, 1.04 + 0.62 * sin(j), 0.17)
                .multiplyScalar(1 - t * t)
              dummy.rotation.set(j + age * 7, j * 4 + age * 3, age * 9)
              dummy.updateMatrix()
              shards.setMatrixAt(j, dummy.matrix)
            })
            shards.instanceMatrix.needsUpdate = true
          },
          [shards],
        )
      }
      if (count) hit(count, cores.length)
      if (type === 'lift') return
      const heated = type === 'lava' || r >= 15
      for (let [x, y, z, c] of bits) {
        let pos = V(x, y, z),
          v = pos.clone().sub(p).normalize().addScaledVector(vector(), 0.55)
        v.y = abs(v.y) + 0.34
        v.multiplyScalar(8 + rand() * 18)
        debris.push({
          pos,
          v,
          c,
          size: 0.19 + 0.39 * rand(),
          sx: 0.75 + rand() * 0.6,
          sy: 0.72 + rand() * 0.56,
          sz: 0.75 + rand() * 0.6,
          hot: heated && rand() < 0.22,
          age: 0,
          goal: pull ? p : null,
          life: pull ? 0.48 + rand() * 0.48 : 1.15 + rand() * 1.25,
        })
      }
      if (debris.length > 1800) debris.splice(0, debris.length - 1800)
    })
  }
  const abs = Math.abs
  function haloWave(p, r, c, duration, mode = 0, tilt = 0) {
    const disk = coronas(plane, c, mode)
    disk.position.copy(p)
    disk.rotation.x = -Math.PI * 0.5 + tilt
    scene.add(disk)
    animate(
      duration,
      (t) => {
        let extent =
          mode === 1
            ? Math.min(1, t * 3, (1 - t) * 5)
            : mode === 2
              ? 0.72 + 0.28 * Math.sin(t * Math.PI)
              : 0.2 + 0.8 * (1 - (1 - t) ** 3)
        disk.scale.setScalar(r * extent)
        disk.material.uniforms.t.value = t
        disk.rotation.z = t * 0.85
      },
      [disk],
    )
  }
  function fumes(p, r, mode, life, vel) {
    let b = plume(plane, mode)
    scene.add(b)
    b.position.copy(p)
    b.scale.setScalar(0.001)
    animate(
      life,
      (t) => {
        b.material.uniforms.age.value = t
        b.position.copy(p).addScaledVector(vel, 1 - (1 - t) ** 3)
        b.position.y += r * (mode === 2 ? 0.055 : 0.24) * t ** 1.7
        b.scale.setScalar(r * (0.1 + 0.9 * (1 - (1 - t) ** 4)) * (1 + t * 0.24))
      },
      [b],
    )
  }
  // A single draw call for a fan of curved ember trails. The tips follow ballistic arcs.
  function spray(p, r, c, n, life) {
    let xyz = [],
      indices = [],
      fade = [],
      phases = [],
      speeds = [],
      orient = []
    for (let j = 0; j < n; j++) {
      const angle = tau * rand(),
        a = rand() * 1.34 + 0.09,
        v = r * (1.06 + rand() * 1.3)
      const axis = V(
        Math.cos(angle) * Math.cos(a),
        Math.sin(a),
        Math.sin(angle) * Math.cos(a),
      ).multiplyScalar(v)
      const base = j * 26
      for (let k = 0; k <= 12; k++)
        for (let side of [-1, 1]) {
          xyz.push(0, 0, 0)
          speeds.push(...axis.toArray())
          phases.push(k / 12)
          orient.push(side)
          fade.push((j % 3 === 0 ? 0.65 : 1) * (0.32 + k / 18))
          if (k && side === 1) {
            let i = base + k * 2
            indices.push(i - 2, i - 1, i, i, i - 1, i + 1)
          }
        }
    }
    const g = new T.BufferGeometry()
    for (let [name, array, s] of [
      ['position', xyz, 3],
      ['speed', speeds, 3],
      ['portion', phases, 1],
      ['side', orient, 1],
      ['intensity', fade, 1],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(array, s))
    g.setIndex(indices)
    const m = new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: {
        color: { value: new T.Color(c) },
        t: { value: 0 },
        radius: { value: r },
      },
      vertexShader: `attribute vec3 speed;attribute float portion,side,intensity;uniform float t,radius;varying float alpha;
     void main(){
      float age=pow(t,.67)*(.2+.8*portion);
      vec3 offset=speed*age-vec3(0.,radius*age*age*.77,0.);
      vec4 mv=modelViewMatrix*vec4(offset,1.);
      vec2 tangent=(modelViewMatrix*vec4(speed-vec3(0.,radius*age*1.54,0.),0.)).xy;
      mv.xy+=normalize(vec2(-tangent.y,tangent.x)+.0001)*side*radius*.013*portion;
      alpha=intensity*portion*(1.-t*t);
      gl_Position=projectionMatrix*mv;
     }`,
      fragmentShader: `uniform vec3 color;varying float alpha;void main(){gl_FragColor=vec4(color+vec3(alpha*.88),alpha);}`,
    })
    const b = new T.Mesh(g, m)
    b.userData.own = true
    b.position.copy(p)
    b.frustumCulled = false
    scene.add(b)
    animate(life, (t) => (m.uniforms.t.value = t), [b])
  }
  function boom(p, r, c, cut = true) {
    if (cut) edit(p, r)
    if (r >= 9) {
      shocks.unshift({ p: p.clone(), t: 0, r })
      if (shocks.length > 4) shocks.pop()
    }
    world.rock.burst(p, c, r)
    sound.boom(r, c)
    const nextShake = Math.min(0.46, r * 0.0135)
    if (nextShake >= shake * 0.85) {
      tmpColor.set(c ?? 0xffd491).lerp(whiteColor, 0.38)
      flashColor.copy(tmpColor)
    }
    shake = Math.max(shake, nextShake)
    const hot = c === '#ff853d' || c === '#ff5942' || c === '#ffda5b',
      small = r < 9
    if (hot) world.rock.scorch(p, r)
    const crowded = shocks.length > 1 && r < 30
    if (r > 24 && !crowded) {
      // A second pressure front and incandescent arcs over the crater rim.
      const crown = p.clone().add(V(0, r * 0.51, 0))
      after(0.29, () => {
        haloWave(crown, 5 * r, c, 1.34, 0, 0.13)
        haloWave(crown, 3 * r, 0xffe4b2, 1.6, 1, -0.24)
        world.rock.burst(crown, c, r)
      })
      for (let k = 0; k < 18; k++) {
        const angle = k * 2.39996,
          height = r * (0.86 + 1.42 * rand()),
          distance = r * (1.07 + 0.67 * rand())
        after(0.05 + k * 0.017, () => {
          const trace = []
          for (let j = 0; j <= 26; j++) {
            const u = j / 26,
              a = angle + u * 0.38
            trace.push(
              p
                .clone()
                .add(
                  V(
                    distance * u * cos(a),
                    4 * height * u * (1 - u) + 1,
                    distance * u * sin(a),
                  ),
                ),
            )
          }
          const spark = glow(p, k % 2 ? c : 0xffebae, r * 0.27)
          let prev = 0
          animate(
            1.23 + rand() * 0.96,
            (t) => {
              const f = t * 26,
                idx = Math.min(25, Math.floor(f))
              spark.position.lerpVectors(trace[idx], trace[idx + 1], f - idx)
              spark.material.opacity = 1 - t * t
              while (prev <= f) {
                mote(
                  trace[prev++],
                  vector().multiplyScalar(3),
                  r * 0.075,
                  k % 2 ? c : 0xffdf94,
                  0.68,
                  7,
                )
              }
            },
            [spark],
          )
        })
      }
    }
    const w = p.clone().add(V(0, 1, 0)),
      flash = glow(w, c, r * 5.8)
    animate(0.63, (t) => (flash.material.opacity = (1 - t) ** 4 * 0.88), [
      flash,
    ])
    const ringColor = hot ? 0xff9935 : c
    haloWave(w, r * 4.7, ringColor, 1, 0, 0.13)
    if (!small) {
      wave(w, r * 1.25, c, -0.13)
      haloWave(w, r * 3.35, c, 0.74, 0, -0.52)
    }
    spray(w, r, ringColor, small ? 30 : 88, small ? 0.59 : 1.43)
    if (hot) {
      if (r >= 12 && !crowded) {
        // Stagger the jets and turbulent cap so the burst keeps unfolding.
        for (let sector = 0; sector < 7; sector++) {
          const a = sector * 2.4,
            d = V(cos(a), 0.3 + rand() * 0.81, sin(a))
          const off = w.clone().addScaledVector(d, 0.42 * r)
          after(0.18 + 0.035 * sector, () => {
            fumes(
              off,
              r * (0.47 + rand() * 0.51),
              0,
              1.1 + rand() * 0.63,
              d.clone().multiplyScalar(r * 0.87),
            )
            spray(off, r * 0.52, sector % 2 ? 0xff3c09 : 0xffad30, 12, 1.28)
          })
        }
        after(0.4, () => {
          const column = w.clone().add(V(0, r * 0.52, 0))
          fumes(column, r * 1.16, 0, 2.14, V(0, 1.14 * r, 0))
          for (let j = 0; j < 9; j++) {
            const angle = (tau * j) / 9
            fumes(
              column,
              0.95 * r,
              0,
              1.76 + 0.45 * rand(),
              V(r * 0.63 * cos(angle), r * 1.42, r * 0.63 * sin(angle)),
            )
          }
          world.rock.burst(column, 0xff6412, r * 0.88)
        })
      }
      // Late billows lift away from the impact, sparks and cool dust spread sideways.
      const plumes = crowded ? 6 : 15
      for (let i = 0; i < plumes; i++) {
        let a = i * 2.39996,
          h = (i + 0.6) / plumes,
          rad = (0.12 + Math.sin(h * 3.3) * 0.77) * r
        let dir = V(Math.sin(a) * rad, h * r * 1.54, Math.cos(a) * rad)
        fumes(w, r * (0.63 + rand() * 0.68), 0, 1.18 + rand() * 0.88, dir)
      }
      const dust = crowded ? 3 : 8
      for (let j = 0; j < dust; j++) {
        let a = (tau * j) / dust
        fumes(
          w,
          r * (0.36 + rand() * 0.32),
          2,
          0.68 + rand() * 0.54,
          V(Math.sin(a) * r * 1.43, 0.13 * r, Math.cos(a) * r * 1.43),
        )
      }
    } else {
      const nova = glow(w, c, r * 3)
      animate(
        0.45,
        (t) => {
          nova.scale.setScalar(r * (1 + 3 * t))
          nova.material.opacity = (1 - t) ** 2
        },
        [nova],
      )
      haloWave(w, r * 3.6, c, 0.5, 0, 1.45)
    }
    for (let j = 0; j < (small ? 96 : 310); j++) {
      let v = vector()
      v.y += 0.62
      v.multiplyScalar(r * (0.48 + rand() * 1.97))
      mote(
        w,
        v,
        r * (j % 6 ? 0.065 : 0.172),
        j % 3 ? c : 0xfff0ac,
        0.51 + rand() * (small ? 0.7 : 1.91),
        19,
      )
    }
    if (c === '#ffda5b') {
      for (let k = 0; k < 12; k++) {
        let a = (tau * k) / 12
        const e = w
          .clone()
          .add(V(Math.cos(a) * r * 1.28, 0, Math.sin(a) * r * 1.28))
        after(0.16 + rand() * 0.2, () =>
          line(
            [e, e.clone().add(V(0, r * (1 + rand()), 0))],
            0xffce47,
            0.35,
            1.08,
          ),
        )
      }
    }
  }
  function meteor(p, r, c, delay, number = 0) {
    let offset = number ? Math.sin(number * 2.22) : 1
    let a = p.clone().add(V(offset * 34, 68, -17 + 11 * Math.cos(number)))
    const ball = fireMesh(new T.IcosahedronGeometry(1, 4)),
      halo = glow(a, 0xff7720, r * 1.24)
    ball.userData.own = true
    const target = sigil(p.clone().add(V(0, 0.26, 0)), 0xffb656, r * 1.5)
    scene.add(ball)
    ball.position.copy(a)
    ball.scale.setScalar(r * 0.255)
    const tail = a.clone().sub(p).normalize()
    let trail = []
    for (let j = 0; j < 7; j++) {
      const b = plume(plane, 0)
      b.position.copy(a)
      scene.add(b)
      trail.push(b)
    }
    animate(
      delay,
      (t) => {
        ball.material.uniforms.phase.value = 0.31 * Math.sin(t * 6)
        ball.rotation.set(t * 4, 5 * t, 2 * t)
        target.rotation.z = t * 1.8
        ball.position.lerpVectors(a, p, t ** 1.54)
        halo.position.copy(ball.position)
        trail.forEach((b, j) => {
          b.position
            .copy(ball.position)
            .addScaledVector(tail, r * (0.19 + j * 0.185))
          b.position.x += 0.051 * r * Math.cos(t * 28 + j)
          b.scale.setScalar(r * (0.82 - j * 0.046))
          b.material.uniforms.age.value =
            0.21 + j * 0.103 + 0.035 * Math.sin(t * 32 + j)
        })
        for (let j = 0; j < 9; j++) {
          let v = vector().multiplyScalar(4).addScaledVector(tail, 12)
          mote(
            ball.position.clone().addScaledVector(vector(), rand() * r * 0.28),
            v,
            r * (0.06 + rand() * 0.08),
            j % 2 ? 0xff760d : 0xffcd44,
            0.17 + rand() * 0.6,
          )
        }
      },
      [ball, halo, target, ...trail],
      () => boom(p, r, c),
    )
  }

  const toolkit = {
    meteor,
    scene,
    world,
    sound,
    obj,
    glow,
    mote,
    sigil,
    wave,
    line,
    haloWave,
    fumes,
    animate,
    after,
    edit,
    boom,
    spray,
    drop,
    lightning,
    ring,
    sphere,
  }
  const arts = elementalArts(toolkit),
    ultimate = ascension(toolkit)
  function discharge(p, charge, from, dir) {
    const x = amplify(charge)
    if (charge === 1) ultimate(12, p, from, dir, '#48eeff')
    const r = 6 + 19 * x
    boom(p, r, '#48eeff')
    haloWave(p, r * 3.4, 0xff74f9, 0.84, 2, 0.32)
    for (let k = 0; k < 5; k++) {
      const a = (k * tau) / 5
      line(
        [
          p,
          p.clone().add(V(r * cos(a), r * 0.54, r * sin(a))),
          p.clone().add(V(0, 2 * r, 0)),
        ],
        k % 2 ? 0x71ffff : 0xfe6aff,
        0.16,
        0.69,
      )
    }
  }
  // Keep the old three-second strike and build well past it.
  function amplify(charge) {
    return Math.min(1, charge * 5) + 0.41 * Math.max(0, charge - 0.2)
  }
  function cast(i, p, from, dir, charge = 0) {
    const x = amplify(charge)
    const m = 1 + 0.92 * x
    let c = spells[i][1]
    sound.cast(i, Math.min(x, 1))
    if (charge === 1 && i !== 12) ultimate(i, p, from, dir, c)
    const path = p.clone().sub(from).normalize()
    const sign = sigil(from.clone().addScaledVector(path, 1.15), c, 1.45)
    sign.lookAt(p)
    sign.material.blending = T.AdditiveBlending
    animate(
      0.44,
      (t) => {
        sign.scale.setScalar((0.32 + Math.sin(Math.PI * t) * 1.46) * m)
        sign.rotateZ(0.06)
        sign.material.opacity = 0.85 * (1 - t)
      },
      [sign],
    )
    if (i === 12) return
    if (x > 0.16) {
      wave(from, 1.7 * x, c, 0.47)
      // The last of the channel unwinds along the trajectory of the spell.
      const normal = path
        .clone()
        .cross(V(0, 1, 0))
        .normalize()
      const other = path.clone().cross(normal)
      for (let j = 0; j < 3; j++) {
        const arc = []
        for (let k = 0; k <= 50; k++) {
          const f = k / 50,
            a = f * 14 + (tau * j) / 3,
            d = x * (0.3 + sin(Math.PI * f) * 2.9)
          arc.push(
            from
              .clone()
              .lerp(p, f)
              .addScaledVector(normal, cos(a) * d)
              .addScaledVector(other, sin(a) * d),
          )
        }
        line(arc, j ? c : 0xfff0bb, 0.052 * x, 0.43)
      }
    }
    if (i !== 5) {
      const bolt = glow(from, c, 1.1)
      animate(
        0.34,
        (t) => {
          bolt.position.lerpVectors(from, p, t)
          bolt.scale.setScalar((1.1 + t * 7) * m)
          for (let j = 0; j < 7; j++) {
            let q = from.clone().lerp(p, Math.max(0, t - j * 0.009))
            mote(q, vector().multiplyScalar(0.9), 0.17 + t * 0.73, c, 0.32)
          }
        },
        [bolt],
      )
    }
    for (let j = 0; j < 28; j++)
      mote(from, vector().multiplyScalar(2), 0.42, c, 0.65)
    if (i >= 8) arts.invoke(i, p, dir, c, x)
    if (i === 0) {
      const r = 16 + 20 * x
      if (charge === 1) {
        // The giant moon needs a clear silhouette. Its first shock hollows out
        // the target before the larger impact, leaving the sky clear.
        after(1.06, () => {
          edit(p, r)
          haloWave(p, r * 3.7, c, 1.36, 2)
          spray(p, r, c, 96, 1.3)
          world.rock.burst(p, c, r)
          sound.boom(r, c)
        })
      } else meteor(p, r, c, 1.06)
      if (x > 0.65)
        for (let j = 0; j < (x >= 1 ? 5 : 3); j++) {
          const a = j * 2.4,
            q = p.clone().add(V(cos(a) * r, 0, sin(a) * r))
          if (Math.max(Math.abs(q.x), Math.abs(q.z)) >= world.bound) continue
          q.y = world.top(q.x, q.z)
          after(0.42 + j * 0.114, () => meteor(q, 7 + 4 * x, c, 0.91, j + 1))
        }
    }
    if (i === 1) {
      for (let j = 0; j < 13; j++) {
        let a = j * 2.4
        fumes(
          p.clone().add(V(0, 27, 0)),
          (22 + rand() * 14) * m,
          1,
          2.2,
          V(16 * m * Math.cos(a), rand() * 3, 16 * m * Math.sin(a)),
        )
      }
      haloWave(p.clone().add(V(0, 26, 0)), 49 * m, c, 1.7, 2, 0.08)
    }
    if (i === 1)
      for (let j = 0; j < 6 + Math.floor(7 * x); j++)
        after(0.05 + j * (0.21 - 0.074 * x), () => {
          let a = p.clone()
          if (j) {
            a.x += Math.cos(j * 2.51) * 13 * m
            a.z += Math.sin(j * 2.51) * 13 * m
            a.y = world.top(a.x, a.z)
          }
          lightning(a, Math.max(17, p.y + 27 - a.y))
          boom(a, 7 * m, c)
        })
    if (i === 2) {
      let a = p.clone().add(V(0, 5, 0)),
        sun = obj(sphere, 0xffe474, a),
        halo = glow(a, c, 28 * m)
      haloWave(a, 41 * m, c, 0.86, 2, 1.16)
      haloWave(a, 44 * m, c, 0.91, 2, -0.22)
      for (let j = 0; j < 5; j++) {
        const loop = obj(ring, c, a, 11)
        animate(
          0.82,
          (t) => {
            loop.rotation.set(j + 2 * t, 2 * j + 3 * t, t)
            loop.scale.setScalar((13 - 6 * t) * m)
          },
          [loop],
        )
      }
      animate(
        0.76,
        (t) => {
          sun.scale.setScalar(1 + t * 6 * m)
          let v = vector().multiplyScalar(14)
          mote(a.clone().add(v), v.multiplyScalar(-3), 3, c, 0.32)
        },
        [sun, halo],
        () => {
          if (charge === 1) {
            edit(p, 24 * m)
            world.rock.burst(p, c, 24 * m)
            sound.boom(24 * m, c)
            haloWave(p, 167, c, 1.85, 2)
            spray(p, 44, c, 99, 1.24)
          } else boom(p, 24 * m, c)
        },
      )
    }
    if (i === 3) {
      let a = p.clone().add(V(0, 4, 0)),
        b = obj(sphere, 0x09051c, a, 1, false),
        h = glow(a, 0x9941ff, 32 * m),
        rings = []
      b.material.depthWrite = true
      b.renderOrder = -2
      haloWave(a, 58 * m, c, 2.49, 1, 0.42)
      haloWave(a, 51 * m, 0xde65ef, 2.12, 1, -0.21)
      for (let j = 0; j < 12; j++) {
        let arc = []
        for (let k = 0; k <= 32; k++) {
          let r = (6 + k * 0.6) * m,
            theta = (j * tau) / 12 + k * 0.132
          arc.push(
            V(
              Math.cos(theta) * r,
              Math.sin(theta * 2 + j) * r * 0.24,
              Math.sin(theta) * r,
            ),
          )
        }
        let thread = obj(
          new T.TubeGeometry(new T.CatmullRomCurve3(arc), 45, 0.065, 4),
          j % 2 ? 0x9449ff : 0xffa5ff,
          a,
        )
        thread.userData.own = true
        animate(
          2.3,
          (t) => {
            thread.rotation.y = 6 * t
            thread.scale.setScalar(Math.sin(t * Math.PI) ** 0.52)
            thread.material.opacity = 0.66
          },
          [thread],
        )
      }
      for (let j = 0; j < 6; j++) {
        let v = obj(ring, j % 2 ? 0x9935ff : 0xffcaff, a)
        v.rotation.x = 1 + j * 0.071
        rings.push(v)
      }
      for (let j = 0; j < 4; j++)
        after(0.14 + j * 0.42, () => edit(a, (8 + j * 5) * m, 'blast', true))
      animate(
        2.32,
        (t) => {
          let s = Math.sin(Math.PI * t ** 2) ** 0.4
          b.scale.setScalar(8 * m * s)
          rings.forEach((v, j) => {
            v.scale.setScalar((8 + j * 1.6) * m * s)
            v.rotation.y = 0.36 * Math.cos(t * 5)
            v.rotation.z = t * 3
          })
          for (let j = 0; j < 9; j++) {
            let d = vector().multiplyScalar(26 * m)
            mote(a.clone().add(d), d.multiplyScalar(-2), 2, c, 0.52)
          }
        },
        [b, h, ...rings],
        () => boom(p, 12 * m, c, false),
      )
    }
    if (i === 4 || i === 6) {
      let r = (i === 4 ? 11 : 24) * m
      if (i === 4) {
        for (let j = 0; j < 9; j++) {
          let a = j * 2.4,
            q = p.clone().add(V(7 * m * Math.cos(a), 0, 7 * m * Math.sin(a)))
          after(0.05 + j * 0.046, () => {
            let crystal = obj(
              new T.OctahedronGeometry(1),
              0x7dedff,
              q,
              1,
              false,
            )
            crystal.userData.own = true
            crystal.rotation.set(0.31 * Math.cos(a), a, 0.34 * Math.sin(a))
            animate(
              1,
              (t) => {
                let h = m * (10 + j * 1.5) * Math.sin(t ** 0.6 * Math.PI)
                crystal.scale.set(2.4 * m, h, 2.4 * m)
                crystal.position.y = q.y + h * 0.71
                crystal.material.opacity = 0.86 * (1 - t * t)
              },
              [crystal],
            )
          })
        }
        after(0.29, () => edit(p, r, 'ice'))
        haloWave(p, 36 * m, c, 1, 2)
        after(0.31, () => world.rock.burst(p, c, 14))
      } else {
        let glyph = sigil(p.clone().add(V(0, 8, 0)), 0x96ffbc, 44 * m)
        animate(
          1.2,
          (t) => {
            glyph.rotation.z = -3.5 * t
            glyph.position.y = p.y + 5 + Math.sin(Math.PI * t) * 12
            glyph.material.opacity = Math.sin(Math.PI * t)
          },
          [glyph],
        )
        for (let j = 0; j < 3; j++)
          after(j * 0.19, () => {
            edit(p, 8 * m * (j + 1), 'mend')
            world.rock.heal(p, 8 * m * (j + 1))
            haloWave(p.clone().add(V(0, 2 + j * 3, 0)), 48 * m, c, 1, 2)
          })
      }
      wave(p, r, c)
      for (let j = 0; j < 420; j++) {
        let a = p.clone().addScaledVector(vector(), r * rand())
        a.y = world.top(a.x, a.z)
        mote(a, V(0, 6 + rand() * 10, 0), rand() * 3 + 0.5, c, 1 + rand())
      }
    }
    if (i === 5) {
      const end = p.clone().addScaledVector(dir, 46 * m)
      const axis = end.clone().sub(from),
        nx = axis
          .clone()
          .cross(V(0, 1, 0))
          .normalize(),
        ny = nx.clone().cross(axis).normalize()
      for (let j = 0; j < 3; j++) {
        let points = []
        for (let k = 0; k <= 140; k++) {
          let u = k / 140,
            theta = 7 * tau * u + (j * tau) / 3,
            r = 0.062 + 2.2 * m * u
          points.push(
            from
              .clone()
              .lerp(end, u)
              .addScaledVector(nx, Math.cos(theta) * r)
              .addScaledVector(ny, Math.sin(theta) * r),
          )
        }
        line(points, 0xff3988, 0.039, 0.81)
      }
      for (let j = 0; j < 5; j++) {
        let a = from.clone().lerp(p, 0.1 + 0.19 * j),
          loop = obj(ring, 0xffbce0, a)
        loop.lookAt(end)
        animate(
          0.64,
          (t) => {
            loop.scale.setScalar(0.44 + j * 0.44 + 1.31 * t)
            loop.material.opacity = 1 - t
          },
          [loop],
        )
      }
      line([from, end], 0xffcee5, 0.12, 0.62)
      line([from, end], c, 0.29 * m, 0.45)
      for (let j = 0; j < 6 + Math.floor(x * 6); j++)
        after(0.05 + j * 0.078, () =>
          boom(p.clone().addScaledVector(dir, j * 8), 6.6 * m, c),
        )
    }
    if (i === 7) {
      haloWave(p.clone().add(V(0, 22, 0)), 92 * m, 0xff5521, 2.9, 2, 0.24)
      const circle = sigil(p.clone().add(V(0, 27, 0)), 0xff5921, 64)
      animate(
        2.25,
        (t) => {
          circle.rotation.z = t * 1.24
          circle.material.opacity = 0.59 * (1 - t)
          circle.scale.setScalar((28 + 67 * Math.sqrt(t)) * m)
        },
        [circle],
      )
      const total = 8 + Math.floor(6 * x)
      for (let j = 0; j <= total; j++) {
        const a = p.clone()
        if (j) {
          a.x += Math.cos((j * tau) / total) * 26 * m
          a.z += Math.sin((j * tau) / total) * 26 * m
          a.y = world.top(a.x, a.z)
        }
        after(0.02 + j * 0.19 + 0.083 * Math.sin(j * 4.12), () =>
          meteor(a, j ? 15 + 7 * x : 23 + 16 * x, c, 0.94, j),
        )
      }
    }
  }
  function update(dt) {
    for (let i = shocks.length - 1; i >= 0; i--) {
      shocks[i].t += dt / 0.77
      if (shocks[i].t >= 1) shocks.splice(i, 1)
    }
    shake *= Math.exp(-6 * dt)
    for (let j = jobs.length - 1; j >= 0; j--) {
      let a = jobs[j]
      a.t += dt
      a.fn(Math.min(1, a.t / a.time))
      if (a.t >= a.time) {
        jobs.splice(j, 1)
        a.items.forEach(drop)
        a.end?.()
      }
    }
    let n = 0
    for (let b of debris) {
      b.age += dt
      if (b.age > b.life) continue
      if (b.goal) {
        b.pos
          .sub(b.goal)
          .applyAxisAngle(V(0, 1, 0), dt * 4.1)
          .multiplyScalar(Math.exp(-2.5 * dt))
          .add(b.goal)
      } else {
        b.pos.addScaledVector(b.v, dt)
        b.v.y -= 35 * dt
        if (b.v.y < 0 && world.get(b.pos.x, b.pos.y, b.pos.z)) {
          b.pos.y += 0.24
          b.v.multiplyScalar(0.48)
          b.v.y *= -0.76
        }
        if (b.hot && b.age < 0.55 && rand() < dt * 11) {
          mote(
            b.pos,
            V(rand() * 2 - 1, 2.5 + rand() * 2, rand() * 2 - 1),
            0.34,
            0xff9c38,
            0.34,
            4,
          )
        }
      }
      const s = b.size * (1 - (b.age / b.life) ** 3)
      dummy.position.copy(b.pos)
      dummy.scale.set(s * b.sx, s * b.sy, s * b.sz)
      dummy.rotation.set(b.age * 6, b.age * 3, b.age * 4)
      dummy.updateMatrix()
      cube.setMatrixAt(n, dummy.matrix)
      cube.setColorAt(n, b.c)
      debris[n++] = b
    }
    cube.count = debris.length = n
    cube.instanceMatrix.needsUpdate = true
    if (cube.instanceColor) cube.instanceColor.needsUpdate = true
    n = 0
    const { position, tint, radius } = geom.attributes
    for (let b of motes) {
      b.t -= dt
      if (b.t <= 0) continue
      b.p.addScaledVector(b.v, dt)
      b.v.y -= b.g * dt
      position.setXYZ(n, b.p.x, b.p.y, b.p.z)
      tint.setXYZ(n, b.c.r, b.c.g, b.c.b)
      radius.setX(n, b.r * Math.sqrt(b.t / b.l))
      motes[n++] = b
    }
    motes.length = n
    geom.setDrawRange(0, n)
    sparks.material.uniforms.scale.value = innerHeight * 1.2
    for (let a of [position, tint, radius]) {
      a.clearUpdateRanges()
      if (n) a.addUpdateRange(0, n * a.itemSize)
      a.needsUpdate = true
    }
    return shake
  }
  return {
    cast,
    discharge,
    shocks,
    flashColor,
    beam: (on, dt, time, a, b, hit, charge = 0) =>
      arts.beam(on, dt, time, a, b, hit, amplify(charge)),
    update,
    sigil,
    glow,
    mote,
    reset() {
      for (let a of jobs) a.items.forEach(drop)
      arts.beam(false)
      jobs = []
      debris = []
      motes = []
      shake = 0
      shocks.length = 0
      update(0)
    },
  }
}
