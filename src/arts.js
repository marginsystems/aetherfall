import * as T from 'three'
import { fireMesh } from './fire.js'
const V = (...args) => new T.Vector3(...args)
const { sin, cos, PI, random } = Math,
  TAU = 2 * PI
const ease = (x) => {
  x = T.MathUtils.clamp(x, 0, 1)
  return x * x * (3 - 2 * x)
}
export function elementalArts({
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
}) {
  function ground(p) {
    p.y = world.top(p.x, p.z)
    return p
  }
  function arc(points, r, c) {
    const m = obj(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points),
        points.length * 2,
        r,
        6,
      ),
      c,
      V(),
    )
    m.userData.own = true
    return m
  }
  function caldera(p, dir, c, x) {
    const m = 1 + 0.84 * x
    const center = p.clone().add(V(0, 2, 0))
    haloWave(center, 49 * m, c, 0.47, 2)
    after(0.33, () => {
      edit(p, 17 * m, 'lava')
      boom(p, 14 * m, '#ff853d', false)
      const heat = glow(center, 0xff4913, 48 * m)
      animate(
        3.8,
        (t) => {
          heat.material.opacity = (1 - t) * (0.42 + 0.16 * cos(t * 28))
        },
        [heat],
      )
      // Each piece of magma follows its own arc and explodes where it lands.
      for (let j = 0; j < 15 + Math.floor(13 * x); j++) {
        const a = j * 2.4,
          r = (19 + (j % 4) * 4.2) * m
        const v = V(r * cos(a), 0, r * sin(a))
        let end = ground(p.clone().add(v))
        const height = (22 + 19 * random()) * m,
          duration = 1.14 + 0.71 * random()
        const path = (t) =>
          p
            .clone()
            .lerp(end, t)
            .add(V(0, 4 * t * (1 - t) * height, 0))
        after(0.067 * j, () => {
          let lava = fireMesh(new T.IcosahedronGeometry(1, 2))
          lava.userData.own = true
          scene.add(lava)
          const halo = glow(p, 0xff4206, 9)
          const stream = arc(
            Array.from({ length: 49 }, (_, k) => path(k / 48)),
            0.14 + 0.23 * random(),
            j % 2 ? 0xff4609 : 0xff9316,
          )
          stream.geometry.setDrawRange(0, 0)
          lava.position.copy(p)
          const count = stream.geometry.index.count
          let emitted = 0
          animate(
            duration,
            (t) => {
              const q = path(t)
              lava.position.copy(q)
              halo.position.copy(q)
              lava.rotation.set(t * 6, t * 8, 0)
              lava.material.uniforms.phase.value = t * 0.37
              lava.scale.setScalar(1.15 * m + 0.33 * sin(17 * t))
              const start = Math.floor((Math.max(0, t - 0.35) * count) / 3) * 3
              stream.geometry.setDrawRange(
                start,
                Math.floor((count * t) / 3) * 3 - start,
              )
              stream.material.opacity = 0.88 - 0.32 * t
              while (emitted < t * 76) {
                const s = path(emitted++ / 76)
                mote(
                  s,
                  V(random() * 4 - 2, random() * 6, random() * 4 - 2),
                  1.9,
                  j % 3 ? 0xff5408 : 0xffc941,
                  0.55,
                  18,
                )
              }
            },
            [lava, stream, halo],
            () => {
              if (
                Math.abs(end.x) >= world.bound ||
                Math.abs(end.z) >= world.bound
              )
                return
              edit(end, 4.35 * m, 'lava')
              spray(end, 5.4 * m, 0xff6810, 23, 0.73)
              world.rock.burst(end, c, 6)
              fumes(end, 8 * m, 0, 0.93, V(0, 5, 0))
              if (j % 4 === 0) sound.boom(4)
            },
          )
        })
      }
    })
  }
  function cyclone(p, dir, c, x) {
    const m = 1 + 0.84 * x
    const start = p.clone(),
      threads = []
    let q = start.clone(),
      last = -1
    for (let k = 0; k < 16; k++) {
      const phase = k * 2.4
      const path = Array.from({ length: 74 }, (_, j) => {
        const h = j / 73,
          a = h * (9 + (k % 4)) + phase,
          r = (1 + h * h * 12 + h * 4) * (1 + 0.18 * sin(phase + h * 5))
        return V(r * cos(a) + 3 * h, 43 * h, r * sin(a))
      })
      let swirl = arc(
        path,
        k % 3 === 0 ? 0.225 : 0.085,
        k % 3 === 0 ? 0xd1fff9 : c,
      )
      threads.push(swirl)
    }
    const fog = obj(new T.CylinderGeometry(15, 1, 43, 54, 54, true), c, start)
    fog.userData.own = true
    fog.material.dispose()
    fog.material = new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: { time: { value: 0 }, opacity: { value: 0 } },
      vertexShader: `varying vec2 q;void main(){q=uv;vec3 p=position;p.xz*=.44+.56*q.y*q.y;p.x+=q.y*3.;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec2 q;uniform float time,opacity;void main(){
    float a=q.x*6.283185+q.y*14.-time*27.;
    float ribbons=.5+.5*sin(a*5.+sin(3.*a+q.y*14.)+sin(q.y*46.-time*12.));
    vec3 color=mix(vec3(.025,.079,.24),vec3(.27,.96,.96),pow(ribbons,3.));
    gl_FragColor=vec4(color,(.4+.48*ribbons)*(1.-smoothstep(.72,1.,q.y))*opacity);}`,
    })
    const halo = glow(p, c, 24)
    const rocks = []
    const stones = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshLambertMaterial(),
      184,
    )
    stones.userData.own = true
    stones.frustumCulled = false
    scene.add(stones)
    for (let j = 0; j < 184; j++) {
      rocks.push([random(), random() * TAU, 0.2 + random() * 0.83])
      stones.setColorAt(
        j,
        new T.Color([0x624357, 0x69968a, 0xe4ad76, 0x3d4972][j % 4]),
      )
    }
    const rock = new T.Object3D()
    const axis = V(dir.x, 0, dir.z).normalize(),
      side = V(-axis.z, 0, axis.x)
    animate(
      3.35,
      (t) => {
        const strength = ease(t * 8) * ease((1 - t) * 6)
        q.copy(start)
          .addScaledVector(axis, t * 44 * m)
          .addScaledVector(side, sin(8 * t) * 7)
        q.x = T.MathUtils.clamp(q.x, 1 - world.bound, world.bound - 1)
        q.z = T.MathUtils.clamp(q.z, 1 - world.bound, world.bound - 1)
        if (Math.floor(t * 14) > last) {
          last = Math.floor(t * 14)
          const hit = ground(q.clone())
          if (!last) hit.copy(start)
          edit(hit, 8.3 * m, 'blast', true)
          world.rock.burst(hit, c, 10)
          if (last % 3 === 0) {
            lightning(hit, 40 * m)
            sound.boom(5)
          }
          fumes(hit, 14, 1, 1.16, V(0, 11, 0))
        }
        q.y = Math.max(0, Math.min(start.y, world.top(q.x, q.z)) - 2)
        halo.position.copy(q)
        halo.material.opacity = strength * 0.68
        fog.position.copy(q)
        fog.position.y += 21.5 * m
        fog.scale.setScalar(m)
        fog.material.uniforms.time.value = t
        fog.material.uniforms.opacity.value = strength
        threads.forEach((m, k) => {
          m.position.copy(q)
          m.rotation.y = 29 * t + k * 0.48
          m.material.opacity = strength * (0.49 + 0.27 * sin(t * 26 + k))
          m.scale.set(strength, 1, strength).multiplyScalar(1 + 0.84 * x)
        })
        rocks.forEach(([u, a, s], j) => {
          const h = (u + t * 1.65) % 1,
            r = 2 + 14 * h * h + 2 * s,
            angle = a - t * 34 + 9 * h
          rock.position
            .copy(q)
            .add(V(r * cos(angle), h * 41, r * sin(angle)).multiplyScalar(m))
          rock.rotation.set(angle, h * 15, angle * 0.61)
          rock.scale.setScalar(s * strength * sin(PI * h) ** 0.35)
          rock.updateMatrix()
          stones.setMatrixAt(j, rock.matrix)
        })
        stones.instanceMatrix.needsUpdate = true
      },
      [...threads, fog, halo, stones],
      () => {
        boom(ground(q), 12 * m, c)
      },
    )
  }
  function fault(p, dir, c, x) {
    const m = 1 + 0.84 * x
    const across = V(-dir.z, 0, dir.x).normalize(),
      deep = V(dir.x, 0, dir.z).normalize()
    const origin = p.clone().add(V(0, 2, 0))
    for (const side of [-1, 1]) {
      let prev = origin
      for (let i = 0; i < 11 + Math.floor(8 * x); i++) {
        const a = p
          .clone()
          .addScaledVector(across, side * i * 4.9)
          .addScaledVector(deep, 2.2 * sin(i * 4.2 + side))
        if (Math.abs(a.x) > world.bound - 1 || Math.abs(a.z) > world.bound - 1)
          break
        if (i) ground(a)
        else if (side === 1) continue
        const from = prev,
          tip = a.clone().add(V(0, 2, 0))
        prev = tip
        after(0.25 + i * 0.079, () => {
          edit(a, 5.55 * m, 'fault')
          world.rock.burst(a, c, 9)
          line([from, tip], 0xffc3ff, 0.42, 1.5)
          const peak = tip
            .clone()
            .addScaledVector(across, side * 4)
            .add(V(0, (10 + 21 * random()) * m, 0))
          line([tip, peak], c, 0.41, 1)
          const shard = obj(new T.OctahedronGeometry(1), c, tip)
          shard.userData.own = true
          shard.rotation.z = -0.19 * side
          animate(
            0.95,
            (t) => {
              const height = peak.y - tip.y
              const h = height * sin(PI * Math.sqrt(t)) * 0.65
              shard.position.y = tip.y + h * 0.45
              shard.scale.set(2.4, h, 1.4)
              shard.material.opacity = 0.65 * (1 - t)
            },
            [shard],
          )
          spray(tip, 6 * m, c, 18, 1)
          if (i % 4 === 0) boom(tip, 6 * m, c, false)
        })
      }
    }
  }
  function skybreak(p, dir, c, x) {
    const m = 1 + 0.84 * x
    const disc = sigil(p.clone().add(V(0, 2, 0)), c, 41 * m)
    const high = p.clone().add(V(0, 35 * m, 0))
    haloWave(high, 48 * m, c, 1.8, 2)
    animate(
      1.9,
      (t) => {
        disc.rotation.z = t * 3
        disc.material.opacity = 1 - t * t
      },
      [disc],
    )
    after(0.32, () => {
      const group = edit(p, 14 * m, 'lift')
      group.position.copy(p)
      scene.add(group)

      const halo = glow(p, c, 36)
      for (let i = 0; i < 9; i++) {
        const q = p
          .clone()
          .add(V(14 * m * cos((i * TAU) / 9), 0, 14 * m * sin((i * TAU) / 9)))
        line([q, q.clone().add(V(0, 41 * m, 0))], c, 0.09, 1.62)
      }
      animate(
        1.55,
        (t) => {
          const h =
            34 * m * ease(t * 1.98) - (34 * m + 4) * ease((t - 0.69) / 0.31)
          group.position.copy(p).add(V(0, h, 0))
          group.rotation.set(
            0.16 * sin(PI * t),
            0.43 * ease(t * 1.46),
            -0.13 * sin(PI * t),
          )
          halo.position.copy(group.position)
          halo.position.y -= 6
          halo.material.opacity = 0.53
          for (let i = 0; i < 4; i++) {
            const angle = TAU * random()
            mote(
              group.position
                .clone()
                .add(V(13 * cos(angle), -4, 13 * sin(angle))),
              V(0, -9, 0),
              1.6,
              c,
              0.88,
            )
          }
        },
        [halo, group],
        () => boom(p, 23 * m, c),
      )
      group.userData.cleanup = () =>
        group.children.forEach((piece) => piece.geometry.dispose())
    })
  }
  let beamParts,
    interval = 0,
    burst = 0
  function beam(on, dt, clock, from, to, contact, x = 0) {
    if (!on) {
      if (beamParts) beamParts.all.forEach(drop)
      beamParts = null
      interval = burst = 0
      return
    }
    if (!beamParts) {
      const beams = [],
        rings = []
      for (let j = 0; j < 6; j++) {
        const spiral = j > 2
        const points = Array.from({ length: spiral ? 164 : 2 }, (_, k) => {
          let t = k / (spiral ? 163 : 1),
            r = spiral ? 0.16 + 0.96 * sin(Math.pow(t, 0.64) * PI) : 0,
            a = Math.pow(t, 0.61) * 31 + (j * TAU) / 3
          return V(cos(a) * r, sin(a) * r, t * 110)
        })
        const m = arc(
          points,
          [0.072, 0.17, 0.36, 0.061, 0.052, 0.036][j],
          [0xffffff, 0x25eeff, 0x4566ff, 0xff38dc, 0x66ffff, 0xffed96][j],
        )
        beams.push(m)
      }
      for (let i = 0; i < 7; i++)
        rings.push(obj(ring, i % 2 ? 0xff69fb : 0x73ffff, from))
      const source = sigil(from, 0x93fcff, 1.45)
      source.material.blending = T.AdditiveBlending
      let head = glow(from, 0x4eeaff, 2.8),
        tip = glow(to, 0x4defff, 16),
        core = glow(to, 0xff79fb, 10)
      beamParts = {
        beams,
        rings,
        source,
        head,
        tip,
        core,
        all: [...beams, ...rings, source, head, tip, core],
      }
    }
    const { beams, rings, source, head, tip, core } = beamParts
    const length = from.distanceTo(to),
      pulse = (0.96 + 0.13 * sin(clock * 38)) * (1 + 1.75 * x)
    beams.forEach((m, j) => {
      m.position.copy(from)
      m.lookAt(to)
      m.rotateZ(-clock * 10)
      m.scale.set(pulse, pulse, length / 110)
      m.material.opacity = [1, 0.36, 0.055, 0.8, 0.79, 0.64][j]
    })
    source.position.copy(from).lerp(to, Math.min(0.4, 1.22 / length))
    source.lookAt(to)
    source.rotateZ(clock * 3.8)
    head.position.copy(from)
    tip.position.copy(to)
    tip.scale.setScalar(16 + 15 * x)
    source.scale.setScalar(1.45 + x)
    core.position.copy(to)
    core.visible = tip.visible = contact
    rings.forEach((m, j) => {
      const t = (clock * 1.36 + j / 7) % 1
      m.position.lerpVectors(from, to, t)
      m.lookAt(to)
      m.scale.setScalar(
        0.36 + sin(t * PI) * (0.93 + 1.3 * x) + 0.24 * cos(clock * 22 + j),
      )
      m.material.opacity = 1 - t * 0.7
    })
    interval -= dt
    burst -= dt
    if (contact && interval <= 0) {
      interval = 0.073
      edit(to, 4.7 + 5 * x)
      world.rock.scorch(to, 5 + 5 * x)
      world.rock.burst(to, 0x24f4ff, 8)
      spray(to, 4.9 + 5 * x, 0x49faff, 23, 0.37)
      for (let j = 0; j < 40; j++)
        mote(
          to,
          V()
            .randomDirection()
            .multiplyScalar(14 + random() * 11),
          1.3,
          j % 2 ? 0x56ffff : 0xff42cd,
          0.51,
          12,
        )
      if (burst <= 0) {
        wave(to, 5, 0xff61e5, 0.65)
        sound.pulse(x)
        burst = 0.28
      }
    }
  }
  return {
    beam,
    invoke(i, p, dir, c, x = 0) {
      ;[caldera, cyclone, fault, skybreak][i - 8](p, dir, c, x)
    },
  }
}
