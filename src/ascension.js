import * as T from 'three'
import { fireMesh } from './fire.js'
const { sin, cos, PI } = Math,
  tau = 2 * PI,
  V = (...x) => new T.Vector3(...x)
const up = V(0, 1, 0)
const clamp = (x) => Math.max(0, Math.min(1, x))
const envelope = (t) => clamp(7 * t) * clamp(6 * (1 - t))
const rainbow = [
  0xff315d, 0xff974d, 0xffed66, 0x54ff95, 0x48faff, 0x6286ff, 0xdc5bff,
]
// Every effect is attached to the same timeline as its terrain edits.
// reset() can tear down an unfinished sequence, including airborne chunks.
export function ascension({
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
  lightning,
  ring,
  sphere,
  meteor,
}) {
  function beam(a, b, c, r = 0.6, life = 0.75) {
    line([a, b], c, r * 1.91, life)
    line([a, b], 0xfff5f0, r * 0.48, life * 0.82)
  }
  function crystal(p, c, r, h, life) {
    const m = obj(new T.OctahedronGeometry(), c, p, 1, false)
    m.userData.own = true
    m.material.depthWrite = true
    m.material.opacity = 0.86
    const edge = obj(m.geometry, 0xfff7ef, p)
    edge.material.wireframe = true
    animate(
      life,
      (t) => {
        const f = envelope(t)
        m.scale.set(r * f, h * f, r * f)
        edge.scale.copy(m.scale)
        edge.position.copy(m.position)
        edge.quaternion.copy(m.quaternion)
      },
      [m, edge],
    )
    return m
  }
  // A moving sheet of vertically striated plasma, wrapped onto a funnel.
  function veil(p, c, base, top, height, life, twist = 1) {
    const m = new T.Mesh(
      new T.CylinderGeometry(top, base, height, 96, 32, true),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        uniforms: {
          t: { value: 0 },
          tone: { value: new T.Color(c) },
          spin: { value: twist },
        },
        vertexShader: `varying vec2 v; uniform float t,spin;
     void main(){v=uv; vec3 p=position;
      float a=uv.x*6.283185;
      p.xz*=1.+.065*sin(7.*a+11.*uv.y-14.*t)+.045*cos(17.*a-8.*uv.y+24.*t);
      p.y+=sin(5.*a+9.*t)*uv.y*2.;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
        fragmentShader: `varying vec2 v;uniform float t,spin;uniform vec3 tone;
     void main(){
       float a=6.283185*v.x+spin*(v.y*2.7-t*6.);
       float u=a+.045*sin(13.*a-v.y*7.+t*9.)+.018*cos(v.y*16.-t*22.);
       float fil=pow(abs(sin(9.*u)),15.)+.6*pow(abs(cos(23.*u)),24.);
       float flare=pow(abs(cos(3.*u+v.y*2.)),4.);
       float f=(.055+.44*fil+.25*flare)*pow(max(1.-v.y,0.),.63);
       f*=smoothstep(0.,.13,t)*(1.-smoothstep(.76,1.,t));
       gl_FragColor=vec4(mix(tone,vec3(1.),fil*.27),f);
     }`,
      }),
    )
    m.userData.own = true
    scene.add(m)
    m.position.copy(p)
    m.position.y += height * 0.5
    animate(
      life,
      (t) => {
        m.material.uniforms.t.value = t
        m.scale.set(envelope(t), 1, envelope(t))
      },
      [m],
    )
    return m
  }
  // Hundreds of independently orbiting streaks, drawn together.
  function orbit(center, c, r, life, tilt, reverse = false) {
    const count = 360,
      m = new T.InstancedMesh(
        new T.OctahedronGeometry(1),
        new T.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
        count,
      )
    m.userData.own = true
    m.frustumCulled = false
    scene.add(m)
    const b = new T.Object3D()
    for (let k = 0; k < count; k++)
      m.setColorAt(k, new T.Color(k % 6 ? c : 0xfff9df))
    animate(
      life,
      (t) => {
        m.position.copy(center)
        m.rotation.set(tilt, t * 1.9, 0, 'YXZ')
        m.material.opacity = envelope(t)
        for (let k = 0; k < count; k++) {
          const f = (k * 0.61803 + t * 1.42) % 1,
            q = reverse ? 1 - f : f
          const a = k * 2.4 + 5 * f + t * 6,
            d = r * (0.22 + 0.86 * q)
          b.position.set(cos(a) * d, sin(k * 12) * d * 0.066, sin(a) * d)
          b.rotation.y = -a
          const size = r * 0.005 * sin(f * PI)
          b.scale.set(size, size, size * (4 + (k % 15)))
          b.updateMatrix()
          m.setMatrixAt(k, b.matrix)
        }
        m.instanceMatrix.needsUpdate = true
      },
      [m],
    )
  }
  return function ultimate(i, p, from, dir, c) {
    sound.finale(i)
    const front = V(dir.x, 0, dir.z)
    if (front.lengthSq() < 0.0001) front.z = -1
    front.normalize()
    const side = V(-front.z, 0, front.x)
    const at = (x, z, h = 0) =>
      p
        .clone()
        .addScaledVector(front, z)
        .addScaledVector(side, x)
        .addScaledVector(up, h)
    const radial = (a, r, h = 0) => at(cos(a) * r, sin(a) * r, h)
    const terrain = (q) => {
      const w = world.bound - 1
      q.x = T.MathUtils.clamp(q.x, -w, w)
      q.z = T.MathUtils.clamp(q.z, -w, w)
      q.y = world.top(q.x, q.z)
      return q
    }
    const summit = at(0, 0, 38)
    function strike(q, r, color = c, mode = 'blast', pull = false) {
      edit(q, r, mode, pull)
      world.rock.burst(q, color, r)
      sound.boom(r, color)
      spray(q, r, color, 41, 1.02)
      haloWave(q.clone().add(V(0, 2, 0)), r * 3.8, color, 0.89, 0, 0.13)
      const g = glow(q, color, 3.7 * r)
      animate(0.59, (t) => (g.material.opacity = (1 - t) ** 3 * 0.8), [g])
    }
    // Moonfall. An eclipsing body descends through its broken orbital rings.
    if (i === 0) {
      const high = at(-21, 47, 54),
        center = high.clone(),
        moon = fireMesh(new T.IcosahedronGeometry(1, 5))
      moon.userData.own = true
      scene.add(moon)
      const light = glow(high, 0xff6024, 137)
      orbit(center, 0xff8339, 52, 3.14, 0.54, true)
      orbit(center, 0xffce60, 43, 3.14, -0.27, true)
      animate(
        3.14,
        (t) => {
          center.lerpVectors(high, p, t ** 3.2)
          moon.position.copy(center)
          moon.scale.setScalar(26 * clamp(t * 4))
          moon.rotation.set(0.9 * t, 2 * t, -t)
          moon.material.uniforms.phase.value = t * 0.83
          light.position.copy(center)
          light.material.opacity = clamp(t * 5) * 0.65
        },
        [moon, light],
        () => {
          boom(p, 54, c)
          veil(p, c, 50, 90, 78, 1.97, -0.44)
          for (let j = 0; j < 14; j++)
            after(0.13 + j * 0.094, () => {
              const q = terrain(radial(j * 2.4, 61 + (j % 3) * 5))
              strike(q, 19, 0xff7c27, 'lava')
              fumes(q, 31, 0, 1.74, V(0, 29, 0))
            })
        },
      )
    }
    // Storm Cathedral. Chained ground strikes close into a crown of arcs.
    if (i === 1) {
      const eye = at(0, 0, 55)
      orbit(eye, c, 84, 4.4, 0.1, true)
      haloWave(eye, 170, c, 4.3, 1)
      for (let k = 0; k < 16; k++)
        after(0.48 + k * 0.192, () => {
          const a = (k * tau) / 16,
            q = terrain(radial(a, 61 + 10 * (k % 2)))
          lightning(q, eye.y - q.y + 8)
          const path = Array.from({ length: 25 }, (_, j) => {
            const t = j / 24
            return eye
              .clone()
              .lerp(q, t)
              .add(
                V(
                  sin(442 * j) * 2,
                  37 * sin(t * PI) + sin(77 * j) * 3,
                  cos(91 * j) * 2,
                ),
              )
          })
          line(path, c, 1.1, 1.04)
          line(path, 0xf6fbff, 0.38, 1.26)
          strike(q, 20)
        })
      after(3.64, () => {
        veil(p, c, 12, 34, 142, 1.1)
        lightning(p, 143)
        boom(p, 36, c)
      })
    }
    // Helios. Solar flares sweep a spiral path out from the star.
    if (i === 2) {
      const star = glow(summit, c, 106),
        core = obj(sphere, 0xffffca, summit)
      orbit(summit, c, 31, 4.1, 0.49)
      animate(
        4.1,
        (t) => {
          core.scale.setScalar(12 * envelope(t))
          star.material.opacity = envelope(t) * 0.88
        },
        [star, core],
      )
      for (let j = 0; j < 28; j++)
        after(0.9 + 0.11 * j, () => {
          const a = j * 0.618,
            r = 38 + j * 2.05,
            q = terrain(radial(a, r))
          beam(summit, q, j % 2 ? c : 0xff7f33, 1.43, 0.47)
          strike(q, 20, 0xffb639)
          world.rock.scorch(q, 24)
          fumes(q, 31, 0, 1.34, V(0, 22, 0))
        })
      after(4, () => {
        beam(summit, p, c, 6)
        boom(p, 49, c)
      })
    }
    // Binary Collapse. Two dark stars consume opposing halves of a shrinking orbit.
    if (i === 3) {
      for (const sign of [-1, 1]) {
        const q = radial(0, sign * 76, 17),
          b = obj(sphere, 0x040112, q, 12, false),
          h = glow(q, c, 69)
        b.material.depthWrite = true
        b.renderOrder = -2
        const rim = obj(ring, sign > 0 ? 0xff8bd6 : 0x9fbcff, q)
        const disk = obj(ring, c, q)
        disk.rotation.set(1.25, 0, 0.48 * sign)
        const path = (t) =>
          radial(t * 6.3, sign * 78 * (1 - t ** 2.4), 11 + 8 * sin(t * PI))
        orbit(q, sign === 1 ? c : 0xff57db, 36, 4.48, sign * 0.51, true)
        animate(
          4.48,
          (t) => {
            q.copy(path(t))
            b.position.copy(q)
            h.position.copy(q)
            b.scale.setScalar(14 * envelope(t))
            rim.position.copy(q)
            rim.lookAt(from)
            rim.scale.setScalar(14.53 * envelope(t))
            disk.position.copy(q)
            disk.scale.set(28, 24, 60).multiplyScalar(envelope(t))
            h.material.opacity = 0.8 * envelope(t)
          },
          [b, h, rim, disk],
        )
        for (let j = 0; j < 17; j++)
          after(0.17 + j * 0.237 + (sign + 1) * 0.055, () => {
            const z = terrain(path(j / 18))
            strike(z, 21, c, 'blast', true)
            beam(z, q, c, 0.4, 0.35)
          })
      }
      after(4.45, () => {
        boom(p, 50, c)
        veil(p, c, 40, 2, 103, 1.74)
      })
    }
    // Winter Crown. An ice wall folds into the centre, then detonates.
    if (i === 4) {
      for (let k = 0; k < 14; k++) {
        const q = terrain(radial((tau * k) / 14, 49))
        after(0.17 + k * 0.083, () => {
          edit(q, 14, 'ice')
          const a = q.clone().add(V(0, 20, 0))
          const m = crystal(a, c, 5, 25, 2.74)
          m.lookAt(summit)
          m.rotateX(0.19)
          animate(2.74, (t) => {
            const u = clamp((t - 0.61) / 0.39)
            m.position.lerpVectors(a, p, u * u)
            m.position.y += sin(PI * u) * 25
            m.rotation.x = 0.19 + u * 1.46
          })
        })
        after(1.93 + 0.083 * k, () => {
          strike(q, 20)
          sound.shatter()
          beam(q, summit, c, 0.69)
        })
      }
      after(3.28, () => {
        boom(p, 41, c)
        orbit(p, c, 93, 1.61, 0.42)
        sound.shatter()
      })
    }
    // Heaven's Shears. Two crossing blades cut perpendicular trenches.
    if (i === 5) {
      for (let k = 0; k < 2; k++) {
        const a = PI * (0.25 + 0.5 * k),
          start = radial(a, -99, 6),
          end = radial(a, 99, 6)
        after(0.19 + 0.74 * k, () => {
          beam(start, end, c, 1.45, 2.8)
          for (let j = 0; j <= 14; j++)
            after(0.12 * j, () => {
              const q = terrain(start.clone().lerp(end, j / 14))
              const tip = q
                .clone()
                .addScaledVector(up, 78)
                .addScaledVector(side, k ? 27 : -27)
              beam(q, tip, k ? 0xffcae6 : c, 1.76, 0.51)
              strike(q, 17, c, 'fault')
            })
        })
      }
      after(2.97, () => {
        haloWave(summit, 154, c, 1.2, 2, -0.8)
        boom(p, 31, c)
      })
    }

    // Last Hour. The clock races backwards, undoing the ring of devastation.
    if (i === 6) {
      const face = at(0, 0, 21),
        clock = sigil(face, c, 161)
      clock.material.blending = T.AdditiveBlending
      const hand = obj(new T.BoxGeometry(1, 1, 1), 0xffeabd, face)
      hand.userData.own = true
      hand.scale.set(1.3, 0.7, 59)
      animate(
        5.65,
        (t) => {
          clock.rotation.z = t * 1.2
          clock.material.opacity = envelope(t) * 0.87
          const a = tau * (t < 0.43 ? t / 0.43 : 1 - (t - 0.43) / 0.57)
          hand.position.copy(face).add(V(sin(a) * 29, 0, cos(a) * 29))
          hand.rotation.y = a
        },
        [clock, hand],
      )
      orbit(face, c, 77, 5.65, 0.06, true)
      for (let j = 0; j < 16; j++) {
        const a = (j * tau) / 16,
          q = terrain(radial(a, 55))
        const tick = radial(a, 68, 21)
        crystal(tick, 0xffefbc, 2, 6, 5.64)
        after(0.28 + j * 0.125, () => {
          beam(tick, q, c)
          strike(q, 19, c, 'blast', true)
        })
        after(2.66 + (15 - j) * 0.143, () => {
          edit(q, 28, 'mend')
          world.rock.heal(q, 28)
          haloWave(q, 55, c, 0.9, 2)
          spray(q, 19, 0xb1ffcd, 34, 1.1)
        })
      }
      after(5.03, () => {
        edit(p, 48, 'mend')
        world.rock.heal(p, 48)
        haloWave(face, 204, c, 1.58, 2)
      })
    }
    // Skyfire. A moving front, three rows of falling stars.
    if (i === 7) {
      for (let row = 0; row < 3; row++) {
        const z = 44 + row * 32
        after(1.17 + row * 0.99, () => {
          const a = at(-103, z, 51),
            b = at(103, z, 51)
          beam(a, b, 0xff4321, 1.3, 1.36)
          for (let k = 0; k < 7; k++) {
            const q = terrain(at((k - 3) * 31 + (row % 2 ? 7 : 0), z))
            after(0.119 * k, () => {
              const high = q.clone().add(V(-12, 88, -15))
              const ball = fireMesh(new T.IcosahedronGeometry(1, 2))
              ball.userData.own = true
              scene.add(ball)
              ball.scale.setScalar(5)
              beam(high, q, 0xff9f44, 0.62, 1.13)
              animate(
                0.84,
                (t) => {
                  ball.material.uniforms.phase.value = t
                  ball.position.lerpVectors(high, q, t * t)
                  mote(ball.position, V(0, 8, 0), 12, c, 0.53)
                },
                [ball],
                () => {
                  strike(q, 22)
                  fumes(q, 43, 0, 1.67, V(0, 29, 0))
                  world.rock.scorch(q, 22)
                },
              )
            })
          }
        })
      }
    }
    // Magma Delta. Volcanic fountains feed six branching rivers.
    if (i === 8) {
      veil(p, 0xff5a12, 13, 31, 88, 4.8, 0.56)
      for (let j = 0; j < 6; j++) {
        let prev = p
        for (let k = 0; k < 6; k++) {
          const a = (j * tau) / 6 + 0.28 * sin(k * 0.85),
            q = terrain(radial(a, 26 + k * 13))
          const origin = prev
          prev = q
          after(0.64 + 0.59 * k + j * 0.094, () => {
            const crest = origin
              .clone()
              .lerp(q, 0.5)
              .add(V(0, 35 - k * 3, 0))
            line([origin, crest, q], 0xff6418, 1.33, 1.16)
            strike(q, 16, 0xff731a, 'lava')
            fumes(q, 28, 0, 1.72, V(0, 26, 0))
          })
        }
      }
      after(4.23, () => {
        boom(p, 37, c, false)
        veil(p, c, 6, 55, 71, 1.92)
      })
    }
    // Three satellite funnels skirt the parent tornado and cross its path.
    if (i === 9) {
      for (let k = 0; k < 3; k++) {
        const path = (t) =>
          terrain(radial((k * tau) / 3 + 3.4 * t, 34 + 47 * t))
        const base = path(0),
          f = veil(base, c, 4, 24, 73, 5.2, 2.8)
        const eye = base.clone()
        orbit(eye, k === 1 ? 0x71afff : c, 23, 5.2, 0.29, true)
        animate(5.2, (t) => {
          const q = path(t)
          f.position.copy(q)
          f.position.y += 36.5
          eye.copy(q).add(V(0, 52, 0))
        })
        for (let j = 0; j < 13; j++)
          after(0.17 + 0.375 * j + k * 0.115, () => {
            const q = path(j / 13)
            strike(q, 16, c, 'blast', true)
            if (j % 3 === 1) lightning(q, 69)
            fumes(q, 26, 1, 1.22, V(0, 34, 0))
          })
      }
    }
    // The Maw. A vertical gate tears a second, branching fault.
    if (i === 10) {
      const gate = at(0, 12, 23),
        hole = obj(sphere, 0x0d001b, gate, 1, false)
      hole.material.depthWrite = true
      hole.renderOrder = -2
      hole.lookAt(from)
      orbit(gate, c, 48, 4.53, 1.47, true)
      const rim = obj(ring, c, gate)
      rim.lookAt(from)
      animate(
        4.53,
        (t) => {
          const r = 31 * envelope(t)
          hole.scale.set(r * 0.85, r, 3)
          rim.scale.set(r * 0.87, r * 1.02, 96 * envelope(t))
        },
        [hole, rim],
      )
      for (let j = 0; j < 25; j++)
        after(0.54 + j * 0.147, () => {
          const a = j * 2.4,
            q = terrain(radial(a, 48 + (j % 4) * 13))
          const path = Array.from({ length: 33 }, (_, k) => {
            const f = k / 32,
              d = 17 * sin(PI * f),
              v = gate.clone().lerp(q, f)
            return v.add(
              V(
                cos(9 * f + a) * d,
                sin(7 * f + a) * d + 1.6 * d,
                sin(a + 8 * f) * d,
              ),
            )
          })
          line(path, c, 1.08, 1.21)
          line(path, 0xffd7ed, 0.43, 1.1)
          strike(q, 16, c, 'fault')
        })
      after(4.38, () => {
        boom(p, 36, c)
        veil(p, c, 33, 1, 132, 1.46)
      })
    }
    // Earth Choir. Whole slabs of the valley rise, tumble and land elsewhere.
    if (i === 11) {
      for (let k = 0; k < 10; k++)
        after(0.14 + 0.209 * k, () => {
          const a = (k * tau) / 10,
            q = terrain(radial(a, 53)),
            dest = terrain(radial(a + 0.36, 82))
          const group = edit(q, 16, 'lift')
          group.position.copy(q)
          scene.add(group)

          group.userData.cleanup = () =>
            group.children.forEach((m) => m.geometry.dispose())
          const orb = glow(q, c, 39)
          beam(q, q.clone().add(V(0, 78, 0)), c, 0.54, 1.87)
          animate(
            2.77,
            (t) => {
              group.position.lerpVectors(q, dest, t * t)
              group.position.y += sin(PI * t ** 1.8) * 62
              group.rotation.set(3 * t, 4 * t, 1.5 * t)
              orb.position.copy(group.position)
            },
            [group, orb],
            () => {
              boom(dest, 23, c)
              lightning(dest, 59)
            },
          )
        })
    }
    // Spectrum. Seven shards relay the beam along different radial cuts.
    if (i === 12) {
      const focus = at(0, 0, 44)
      crystal(focus, 0xffffff, 6, 13, 3.35)
      beam(from, focus, c, 0.62, 1.29)
      haloWave(focus, 84, c, 2.77, 2, -0.49)
      rainbow.forEach((color, j) => {
        const a = (j - 3) * 0.47 + PI / 2,
          lens = radial(a, 23, 32)
        crystal(lens, color, 2.53, 7, 3.4)
        after(0.11 * j + 0.15, () => {
          beam(focus, lens, color, 0.85, 2.32)
          for (let k = 0; k < 6; k++)
            after(k * 0.343, () => {
              const q = terrain(radial(a, 22 + k * 15))
              beam(lens, q, color, 1.21, 0.68)
              strike(q, 15, color)
              world.rock.scorch(q, 14)
            })
        })
      })
      after(3.22, () => {
        beam(focus, p, 0xffffff, 3.7)
        boom(p, 38, c)
      })
    }
  }
}
