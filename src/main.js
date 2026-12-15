import { atlas, sites } from './atlas.js'
import { createAetherBounceController } from './bounce.js'
import { extractBounceScene } from './bounce-scene.js'
import { channel } from './charging.js'
import { pilot } from './glide.js'
import { flightRig } from './motion.js'
import { radiance } from './radiance.js'
import { firmament, lights } from './night.js'
import * as T from 'three'
import { createWizard } from './wizard.js'
import { Scenes } from '@kestrel/app'
import { valley } from './valley.js'
import { magic } from './magic.js'
import { ultimates, spells, shortcuts, laser, ui, audio, el } from './runes.js'
const V = (...a) => new T.Vector3(...a),
  clamp = T.MathUtils.clamp
const delays = [
  0.38, 1.1, 0.7, 1.5, 0.26, 0.5, 0.26, 3, 2.1, 3.2, 1.4, 2.4, 0.32,
]
const app = new Scenes({
  valley: async ({ scope, events }) => {
    const canvas = el('view'),
      renderer = scope.use(
        new T.WebGLRenderer({
          canvas,
          antialias: false,
          alpha: false,
          powerPreference: 'high-performance',
        }),
      )
    const draw = radiance(renderer, scope)
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(60, 1, 0.12, 650)
    scene.fog = new T.FogExp2(0x6a7fc9, 0.0043)
    scene.add(new T.HemisphereLight(0xc0d8ff, 0xaa59c9, 1.12))
    const sun = new T.DirectionalLight(0x87efff, 4.23)
    sun.position.set(60, 54, -55)
    scene.add(sun)
    const fill = new T.DirectionalLight(0xe3c1ff, 1.87)
    fill.position.set(-4, 6, 5)
    scene.add(fill)
    const edge = new T.DirectionalLight(0x9956ff, 2.68)
    edge.position.set(-6, 1, -5)
    scene.add(edge)
    const runeLight = new T.PointLight(0x17bfff, 0.54, 2.1, 1.45)
    scene.add(runeLight)
    const staffLight = new T.PointLight(0xff9933, 1.8, 4, 1.6)
    scene.add(staffLight)
    const dusk = { value: 0 }
    const sky = new T.Mesh(
      new T.SphereGeometry(500, 32, 18),
      new T.ShaderMaterial({
        side: T.BackSide,
        uniforms: { dusk, nightTime: { value: 0 } },
        depthWrite: false,
        vertexShader:
          'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: firmament,
      }),
    )
    scene.add(sky)
    let clouds = new T.InstancedMesh(
        new T.BoxGeometry(),
        new T.MeshLambertMaterial({
          color: 0xffe2ea,
          emissive: 0x8e5955,
          fog: false,
        }),
        192,
      ),
      tmp = new T.Object3D()
    for (let i = 0; i < 192; i++) {
      let j = Math.floor(i / 12),
        angle = j * 2.4,
        r = 180 + ((j * 61) % 115)
      tmp.position.set(
        Math.sin(angle) * r + Math.sin(i * 8) * 14,
        104 + ((j * 37) % 91) + Math.sin(i) * 3,
        Math.cos(angle) * r + Math.cos(i * 8) * 8,
      )
      tmp.scale.set(17 + Math.sin(i * 2) * 12, 1 + (i % 6), 11)
      tmp.updateMatrix()
      clouds.setMatrixAt(i, tmp.matrix)
    }
    clouds.rotation.y = 0.24
    scene.add(clouds)
    let jumping = false
    const opening = sites[0]
    const landing = (s) => V(s[1], s[3], s[2] + s[4])
    const loading = (message) => {
      el('loading').hidden = !message
      el('status').textContent = message || ''
    }
    const world = await valley(scene, landing(opening), loading),
      sound = audio(),
      player = new T.Group()
    scene.add(player)
    scope.use(world)
    const bounce = scope.use(createAetherBounceController())
    scope.on(window, 'beforeunload', () => bounce.dispose())
    let bounceAnchorX = Number.NaN,
      bounceAnchorZ = Number.NaN,
      cameraOverride = null
    const siteBounceCenter = (site) => [
      site[1],
      site[2] + Math.min(site[4] * 0.35, 24),
    ]
    function triggerBounceRebake(cx, cz, anchorX, anchorZ, keepCurrent = false) {
      bounceAnchorX = anchorX
      bounceAnchorZ = anchorZ
      const bounceScene = extractBounceScene(world, cx, cz)
      return bounce
        .rebake(bounceScene, { keepCurrent, center: [cx, cz] })
        .catch((err) => console.error(err))
    }
    {
      const openPos = landing(opening)
      const [bcx, bcz] = siteBounceCenter(opening)
      void triggerBounceRebake(bcx, bcz, openPos.x, openPos.z, false)
    }
    const night = lights(scene, world)
    let blocks = 0,
      shownBlocks = 0,
      countPulse = 0,
      chainCooldown = 0
    events.on('destroy', (n) => {
      blocks += n
      if (n > 0) {
        countPulse = Math.min(1, countPulse + (n > 80000 ? 0.85 : 0.45))
      } else {
        shownBlocks = blocks
        el('count').textContent = blocks.toLocaleString('en-US')
      }
    })
    const fx = magic(scene, world, sound, (n, chains = 0) => {
      events.send('destroy', n)
      if (chains > 0 && chainCooldown <= 0 && notice <= 0) {
        notify(chains > 1 ? 'Crystal Resonance!' : 'Crystal Shatter!')
        chainCooldown = 2.4
      }
    })
    const chargeFX = channel(scene, fx)
    const animateWizard = createWizard(player, scene, fx)
    const aura = fx.sigil(V(), 0x5deeff, 3.2),
      mark = fx.sigil(V(), 0xffcc80, 6)

    let state = {},
      keys = {},
      drag = null,
      point = new T.Vector2(),
      time = 0,
      notice = 0,
      hand = V(),
      ray = new T.Raycaster(),
      target,
      frames = [],
      last = 0
    function cancel() {
      state.holding = null
      state.charge = 0
      state.contact = null
      state.firing = false
      sound.stop()
      el('meter').hidden = true
      el('ascend').hidden = true
    }
    function select(i) {
      cancel()
      state.i = (i + spells.length) % spells.length
      if (state.i !== laser) state.firing = false
      state.cool = state.timers[state.i]
      let [name, c] = spells[state.i]
      el('name').textContent = name
      Array.from(el('bar').children).forEach((e, j) =>
        e.classList.toggle('active', state.i === j),
      )
      mark.material.color.set(c)
      el('aim').style.setProperty('--tone', c)
    }
    function notify(msg) {
      el('notice').textContent = msg
      notice = 1.6
    }
    function spawn() {
      state = {
        i: 0,
        pos: landing(opening),
        yaw: 0,
        pitch: 0.218,
        timers: delays.map(() => 0),
        cool: 0,
        casting: 10,
        speed: 0,
        motion: flightRig(),
        pilot: pilot(),
        boom: 0,
        castIndex: 0,
        lastCharge: 0,
        wide: 0,
        gather: 0,
        heading: 0,
        bodyYaw: 0,
        portrait: 0,
        headroom: 0,
        casts: 0,
        firing: false,
      }
      for (let b of el('bar').children) b.style.removeProperty('--wait')
      keys = {}
      drag = null
      aim(innerWidth / 2, innerHeight / 2)
      select(0)
    }
    async function reset() {
      if (jumping) return
      clear()
      cameraOverride = null
      jumping = true
      loading('Restoring the realm')
      fx.reset()
      await world.reset()
      const openPos = landing(opening)
      await world.jump(openPos)
      const [bcx, bcz] = siteBounceCenter(opening)
      void triggerBounceRebake(bcx, bcz, openPos.x, openPos.z, false)
      jumping = false
      loading(null)
      blocks = 0
      events.send('destroy', 0)
      spawn()
      notify('Valley restored')
    }
    ui(select, reset, () => sound.toggle())
    async function travelToSite(site) {
      if (jumping) return
      jumping = true
      clear()
      cameraOverride = null
      loading('Flying to ' + site[0])
      const p = landing(site)
      await world.jump(p)
      state.pos.copy(p)
      state.yaw = state.heading = state.bodyYaw = state.boom = 0
      state.pitch = site[5] ?? (site === sites[4] ? 0.178 : 0.235)
      state.pilot = pilot()
      state.motion = flightRig()
      aim(innerWidth / 2, innerHeight / 2)
      const [bcx, bcz] = siteBounceCenter(site)
      const rebakePromise = triggerBounceRebake(bcx, bcz, p.x, p.z, false)
      loading(null)
      jumping = false
      notify(site[0])
      return rebakePromise
    }
    const map = atlas(world, (site) => {
      void travelToSite(site)
    })
    function showMap() {
      if (!jumping && !el('book').open) {
        clear()
        map(state.pos)
      }
    }
    el('travel').onclick = showMap
    const paused = () => jumping || el('atlas').open || el('book').open
    function aim(x, y) {
      point.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2)
      el('aim').style.left = x + 'px'
      el('aim').style.top = y + 'px'
    }
    function resize() {
      renderer.setPixelRatio(
        Math.min(
          devicePixelRatio,
          1.6,
          Math.sqrt(2700000 / (innerWidth * innerHeight)),
        ),
      )
      renderer.setSize(innerWidth, innerHeight, false)
      camera.aspect = innerWidth / innerHeight
      camera.updateProjectionMatrix()
      aim(innerWidth / 2, innerHeight / 2)
    }
    resize()
    spawn()
    scope.on(window, 'resize', resize)
    let markGoal = V(),
      markShown = false
    function pick() {
      ray.setFromCamera(point, camera)
      target = world.trace(ray.ray.origin, ray.ray.direction)
      if (
        target &&
        (Math.abs(target.x) >= world.bound || Math.abs(target.z) >= world.bound)
      )
        target = null
      mark.visible = !!target
      if (target) {
        markGoal.copy(target).add(V(0, 0.28, 0))
        if (!markShown) {
          mark.position.copy(markGoal)
          markShown = true
        }
      } else markShown = false
    }
    // The hold uses wall time, independent of slow frames during a large voxel edit.
    function strength() {
      const elapsed = performance.now() - state.started
      return elapsed < 3000
        ? clamp((elapsed - 135) / 2865, 0, 1) * 0.2
        : clamp(elapsed / 15000, 0, 1)
    }
    function start(source) {
      if (
        state.holding ||
        (state.i === laser && state.cool > 0) ||
        el('book').open
      )
        return
      sound.init()
      state.started = performance.now()
      state.holding = source
      state.charge = 0
      state.contact = null
      state.singing = state.i === laser
      if (state.singing) {
        cast(0)
        sound.windup(laser)
      }
    }
    function release(source) {
      if (state.holding !== source) return
      if (el('book').open) {
        cancel()
        return
      }
      const x = strength()
      if (x === 1 && state.i !== laser) {
        state.cool = state.timers[state.i] = 0
        el('bar').children[state.i].style.removeProperty('--wait')
      }
      state.holding = null
      state.charge = 0
      el('meter').hidden = true
      el('ascend').hidden = true
      sound.stop()
      if (state.i !== laser) {
        cast(x)
        return
      }
      state.lastCharge = x
      pick()
      if (target) state.contact = target.clone()
      if (x > 0.036 && state.contact) {
        fx.discharge(state.contact, x, hand.clone(), ray.ray.direction.clone())
        if (x === 1) notify(ultimates[laser][0])
      }
      if (state.casting >= 0.32) state.firing = false
    }
    function cast(x) {
      if (el('book').open) return
      if (state.cool > 0) {
        notify('Spell recharging')
        return
      }
      pick()
      if (!target && state.i !== laser) {
        notify('Aim at the valley')
        return
      }
      state.cool = state.timers[state.i] = delays[state.i]
      state.casting = 0
      state.castIndex = state.i
      state.casts++
      state.heading = state.yaw
      state.lastCharge = x
      notice = 0

      if (x === 1) notify(ultimates[state.i][0])
      state.firing = state.i === laser
      fx.cast(
        state.i,
        target?.clone() ?? ray.ray.at(180, V()),
        hand.clone(),
        ray.ray.direction.clone(),
        x,
      )
    }
    scope.on(window, 'keydown', (e) => {
      if (jumping || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'KeyB' && !e.repeat) {
        showMap()
        return
      }
      if (el('atlas').open) return
      if (e.code === 'KeyH' && !e.repeat) {
        clear()
        el('book').open ? el('book').close() : el('book').showModal()
        return
      }
      if (el('book').open) return
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
      keys[e.code] = true
      if (e.repeat) return
      const slot = shortcuts.indexOf(e.code.replace(/^(Digit|Key)/, ''))
      if (slot >= 0 && /^(Digit[0-9]|Key[QEL])$/.test(e.code)) select(slot)
      if (e.code === 'Escape') clear()
      if (e.code === 'KeyF') start('key')
      if (e.code === 'KeyM') sound.toggle()
      if (e.code === 'KeyR') reset()
    })
    scope.on(window, 'keyup', (e) => {
      keys[e.code] = false
      if (e.code === 'KeyF') release('key')
    })
    function clear() {
      keys = {}
      drag = null
      cancel()
    }
    scope.on(window, 'blur', clear)
    scope.on(el('help'), 'click', clear)
    scope.on(document, 'visibilitychange', () => {
      if (document.hidden) clear()
    })
    scope.on(el('book'), 'close', clear)
    scope.on(canvas, 'contextmenu', (e) => e.preventDefault())
    scope.on(canvas, 'wheel', (e) => {
      e.preventDefault()
      if (!state.scroll || time - state.scroll > 0.18) {
        select(state.i + Math.sign(e.deltaY))
        state.scroll = time
      }
    })
    scope.on(canvas, 'pointerdown', (e) => {
      if (drag) return
      canvas.setPointerCapture(e.pointerId)
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        moved: e.button !== 0,
        laser: state.i === laser && e.button === 0,
      }
      aim(e.clientX, e.clientY)
      if (e.button === 0) start('pointer')
    })
    scope.on(canvas, 'pointermove', (e) => {
      if (drag && e.pointerId === drag.id) {
        if (
          drag.laser ||
          (!drag.moved && state.holding === 'pointer' && strength() > 0)
        ) {
          aim(e.clientX, e.clientY)
          return
        }
        let dx = e.clientX - drag.x,
          dy = e.clientY - drag.y
        if (!drag.moved && Math.hypot(dx, dy) < 4) return
        if (!drag.moved && state.holding === 'pointer') cancel()
        // A half turn fits on both a touch screen and a desktop trackpad.
        state.yaw -= dx * Math.max(0.006, Math.PI / (innerWidth * 0.77))
        state.pitch = clamp(state.pitch + dy * 0.005, -0.37, 1.28)
        drag.moved = true
        drag.x = e.clientX
        drag.y = e.clientY
        aim(innerWidth / 2, innerHeight / 2)
      } else if (!drag) aim(e.clientX, e.clientY)
    })
    scope.on(canvas, 'pointerup', (e) => {
      if (drag?.id !== e.pointerId) return
      if (!drag.moved) {
        const { clientX: x, clientY: y } = e
        if (state.holding === 'pointer') {
          if (
            x < 0 ||
            y < 0 ||
            x >= innerWidth ||
            y >= innerHeight ||
            document.elementFromPoint(x, y) !== canvas
          )
            cancel()
          else {
            aim(x, y)
            release('pointer')
          }
        }
      }
      drag = null
    })
    scope.on(canvas, 'pointercancel', clear)
    scope.on(canvas, 'lostpointercapture', (e) => {
      if (drag?.id === e.pointerId) clear()
    })
    for (let b of document.querySelectorAll('[data-key]')) {
      b.onpointerdown = (e) => {
        b.setPointerCapture(e.pointerId)
        keys[b.dataset.key] = true
      }
      b.onlostpointercapture = () => (keys[b.dataset.key] = false)
    }
    function update(dt) {
      if (paused()) return
      time += dt
      notice -= dt
      chainCooldown = Math.max(0, chainCooldown - dt)
      el('notice').style.opacity = clamp(notice * 3, 0, 1)
      if (shownBlocks !== blocks) {
        const diff = blocks - shownBlocks
        shownBlocks +=
          Math.abs(diff) < 12 ? diff : Math.ceil(diff * (1 - Math.exp(-14 * dt)))
        el('count').textContent = shownBlocks.toLocaleString('en-US')
      }
      if (countPulse > 0.002) {
        countPulse *= Math.exp(-7 * dt)
        const countEl = el('count')
        countEl.parentElement.style.transform = `scale(${(1 + 0.07 * countPulse).toFixed(3)})`
        countEl.style.textShadow = `0 0 ${Math.round(14 * countPulse)}px #ffe6a4`
      } else if (countPulse > 0) {
        countPulse = 0
        const countEl = el('count')
        countEl.parentElement.style.transform = ''
        countEl.style.textShadow = ''
      }
      let s = state
      for (let i = 0; i < spells.length; i++) {
        if (s.timers[i] <= 0) continue
        s.timers[i] = Math.max(0, s.timers[i] - dt)
        el('bar').children[i].style.setProperty(
          '--wait',
          (s.timers[i] / delays[i]) * 100 + '%',
        )
      }
      // Allow the next spell to wind up during recovery.
      s.cool = s.timers[s.i]
      s.casting += dt
      if (s.holding) {
        s.charge = strength()
        if (s.charge > 0 && !s.singing) {
          s.singing = true
          sound.windup(s.i)
        }
        if (s.singing) sound.power(s.charge)
        const gauge = el('meter')
        gauge.hidden = s.charge <= 0
        gauge.style.setProperty('--tone', spells[s.i][1])
        gauge.style.setProperty('--power', s.charge * 360 + 'deg')
        gauge.lastElementChild.textContent =
          s.charge === 1 ? 'MAX' : Math.floor(s.charge * 100) + '%'
        const tier = Math.floor(s.charge * 5),
          caption = el('ascend')
        caption.hidden = s.charge <= 0
        caption.style.setProperty('--spell', spells[s.i][1])
        caption.classList.toggle('ready', tier === 5)
        caption.querySelector('span').textContent =
          tier === 5
            ? ultimates[s.i][0] + ' · Release'
            : (
                Math.ceil((15000 - performance.now() + s.started) / 100) / 10
              ).toFixed(1) +
              's to ' +
              ultimates[s.i][0]
        for (let j = 0; j < 5; j++)
          caption.children[j].style.setProperty(
            '--fill',
            clamp(s.charge * 5 - j, 0, 1) * 100 + '%',
          )
      }
      s.gather = T.MathUtils.damp(
        s.gather,
        s.charge > 0 ? 0.34 + 0.66 * Math.sqrt(s.charge) : 0,
        s.holding ? 10 : 16,
        dt,
      )
      if (s.firing && s.casting >= 0.32 && !drag?.laser && !keys.KeyF)
        s.firing = false
      if (s.firing) s.casting = Math.min(0.38, s.casting)
      const down = (k) => (keys[k] ? 1 : 0)
      s.yaw += (down('ArrowLeft') - down('ArrowRight')) * dt * 1.9
      s.pitch = clamp(
        s.pitch + dt * (down('ArrowDown') - down('ArrowUp')),
        -0.37,
        1.28,
      )
      const forward = V(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)),
        right = V(-forward.z, 0, forward.x)
      let move = forward
        .clone()
        .multiplyScalar(down('KeyW') - down('KeyS'))
        .addScaledVector(right, down('KeyD') - down('KeyA'))
      move.y = down('Space') - down('KeyC')
      move.normalize()

      // Movement is camera-relative. An orbit is independent of the rig,
      // and stays where it was left until the next move or cast.
      const orbiting = drag?.moved || keys.ArrowLeft || keys.ArrowRight
      const delta = (a) => Math.atan2(Math.sin(a), Math.cos(a))
      if (
        !orbiting &&
        !keys.KeyZ &&
        !keys.KeyV &&
        (move.x || move.z || s.firing || s.charge > 0)
      )
        s.heading = s.yaw
      const wanted = keys.KeyV ? s.yaw + Math.PI : s.heading
      s.bodyYaw += delta(wanted - s.bodyYaw) * (1 - Math.exp(-12 * dt))
      const bodyForward = V(-Math.sin(s.bodyYaw), 0, -Math.cos(s.bodyYaw))
      const bodyRight = V(-bodyForward.z, 0, bodyForward.x)
      const drive = s.pilot(
        dt,
        move,
        keys.ShiftLeft || keys.ShiftRight,
        s.pos,
        forward,
        right,
        world,
      )
      s.drive = drive
      const pose = s.motion(
        dt,
        drive.direction.dot(bodyForward),
        drive.direction.dot(bodyRight),
        drive.direction.y,
        drive.thrust,
        s.bodyYaw,
      )
      pose.dt = dt
      pose.windForward = drive.velocity.dot(bodyForward)
      pose.windSide = drive.velocity.dot(bodyRight)
      pose.velocity = drive.speed
      pose.gather = s.gather * (s.firing ? 0.32 : 1)
      pose.castAge = s.casting
      pose.castStrength = s.firing ? 0 : s.lastCharge
      pose.kick =
        s.lastCharge *
        Math.sin(Math.PI * clamp((s.casting - 0.06) / 0.41, 0, 1)) *
        (s.firing ? 0 : 1)
      pose.camera = camera
      pose.rig = s.motion
      pose.gaze = move.dot(bodyRight)
      pose.forward = move.dot(bodyForward)
      pose.beam = s.firing ? point.x : 0
      pose.pitch = s.firing ? point.y : 0
      s.speed = pose.speed
      s.pose = pose
      let weight = clamp(Math.min(s.casting * 14, (0.83 - s.casting) * 4), 0, 1)
      player.position.copy(s.pos)
      player.position.y +=
        0.48 * s.gather -
        0.26 * pose.kick +
        Math.sin(2 * time) * (0.13 - 0.08 * pose.speed) +
        0.05 * pose.speed * Math.sin(pose.phase) -
        0.11 * pose.bob +
        0.13 * pose.brake
      player.rotation.set(0, s.bodyYaw, 0, 'YXZ')
      aura.position.copy(player.position)
      aura.position.y -= 0.1
      aura.rotation.set(-Math.PI * 0.5 + pose.lean * 0.35, s.bodyYaw, 0, 'YXZ')
      aura.rotateZ(time * 0.44)
      aura.scale.set(3.2 - 0.84 * drive.drive, 3.2 + 0.35 * drive.zoom, 1)
      aura.position
        .addScaledVector(bodyRight, -pose.roll * 0.44)
        .addScaledVector(bodyForward, pose.lean * 0.64)
      aura.material.opacity =
        (0.75 + 0.15 * Math.sin(time * 1.9)) * (1 - 0.78 * drive.drive)
      aura.material.blending = T.AdditiveBlending
      const face = T.MathUtils.smoothstep(
        -Math.cos(s.yaw - s.bodyYaw),
        -0.15,
        0.98,
      )
      const front = face * (1 - s.portrait)
      pose.look =
        face * delta(s.yaw + Math.PI - s.bodyYaw + 0.24 * (1 - s.portrait))
      pose.lift = face * clamp(0.12 + 0.8 * s.pitch, -0.13, 0.46)
      s.portrait = T.MathUtils.damp(s.portrait, keys.KeyZ ? 1 : 0, 9, dt)
      document.body.classList.toggle('portrait', s.portrait > 0.12)
      hand.copy(
        animateWizard(
          time,
          s.speed,
          s.bodyYaw,
          weight,
          spells[s.i][1],
          face,
          s.casting,
          s.castIndex,
          pose,
        ),
      )
      const power = [
        0.25, 0.65, 0.36, 0.85, 0.09, 0.27, 0.07, 0.59, 0.32, 0.38, 0.56, 0.35,
        0.16,
      ][s.castIndex]
      const duration = [
        1.12, 1.25, 0.8, 2.37, 0.49, 0.58, 0.56, 2.8, 2.9, 3.1, 1.6, 2.12, 0.68,
      ][s.castIndex]
      const shade =
        (power + 0.18 * s.lastCharge) *
        clamp(s.casting * 4.4, 0, 1) *
        clamp(1 + (duration - s.casting) * 1.55, 0, 1)
      dusk.value = Math.max(shade, 0.31 * s.gather)
      sky.material.uniforms.nightTime.value = time
      clouds.material.color.setRGB(0.044, 0.062, 0.131)
      clouds.material.emissive.setRGB(0.028, 0.032, 0.094)
      sun.intensity = 3.65 - 1.21 * shade
      night(time, s.pos)
      world.rock.tick(dt, shade, dusk.value, time)
      if (s.speed > 0.14)
        for (let j of [-1, 1]) {
          let a = player.position.clone().addScaledVector(bodyRight, j * 0.42)
          fx.mote(a, V(0, 0.45, 0), 0.36, 0xffdc74, 0.45)
        }
      if (drive.zoom > 0.16 && Math.random() < drive.zoom * 0.85) {
        const sideSign = Math.random() < 0.5 ? -1 : 1
        const wisp = player.position
          .clone()
          .addScaledVector(bodyRight, sideSign * (0.85 + Math.random() * 0.7))
          .add(V(0, 0.5 + Math.random() * 1.1, 0))
          .addScaledVector(bodyForward, 0.4)
        fx.mote(
          wisp,
          drive.velocity.clone().multiplyScalar(-0.18),
          0.2 + 0.14 * drive.zoom,
          sideSign > 0 ? 0x7ef8ff : 0xd5a8ff,
          0.34,
        )
      }
      if (Math.random() < 0.55)
        fx.mote(
          hand,
          V(Math.random() - 0.5, 1, Math.random() - 0.5),
          0.18,
          spells[s.i][1],
          0.64,
        )
      if (s.firing) {
        pick()
        if (target) s.contact = target.clone()
      }
      fx.beam(
        s.firing,
        dt,
        time,
        hand,
        target ?? ray.ray.at(180, V()),
        !!target,
        s.charge,
      )
      let shake = fx.update(dt)
      world.flush(dt)
      const detailForward = cameraOverride
        ? V(-Math.sin(cameraOverride.yaw), 0, -Math.cos(cameraOverride.yaw))
        : forward
      world.detail(
        cameraOverride ? cameraOverride.pos : s.pos,
        detailForward,
        drive.velocity,
      )
      bounce.update(time)
      if (
        !jumping &&
        !cameraOverride &&
        Math.hypot(s.pos.x - bounceAnchorX, s.pos.z - bounceAnchorZ) > 56
      ) {
        void triggerBounceRebake(
          s.pos.x + forward.x * 24,
          s.pos.z + forward.z * 24,
          s.pos.x,
          s.pos.z,
          true,
        )
      }
      runeLight.position
        .set(0, 0.1, 0.63)
        .applyQuaternion(player.quaternion)
        .add(player.position)
      runeLight.intensity = 0.42 + 0.11 * Math.sin(time * 2) + weight * 0.38
      staffLight.position.copy(hand)
      staffLight.color.set(spells[s.i][1])
      staffLight.intensity =
        2.15 + weight * 3.65 + s.gather * (6 + 1.4 * Math.cos(time * 15))
      world.rock.staff(hand, spells[s.i][1])
      const flashAlpha = Math.max(0, shake - 0.12) * 0.58
      if (flashAlpha > 0.002) {
        const fc = fx.flashColor
        el('flash').style.background = `rgba(${Math.round(fc.r * 255)},${Math.round(fc.g * 255)},${Math.round(fc.b * 255)},${flashAlpha.toFixed(3)})`
      } else {
        el('flash').style.background = 'transparent'
      }
      const follow = 1 - s.portrait
      const spectacle =
        s.lastCharge === 1 && !s.holding
          ? clamp((6.1 - s.casting) / 1.2, 0, 1)
          : 0
      s.wide = T.MathUtils.damp(s.wide, spectacle, 4.9, dt)
      const fov =
        60 + follow * (drive.drive * 1.6 + drive.zoom * 5.5 + 14 * s.wide)
      if (Math.abs(camera.fov - fov) > 0.002) {
        camera.fov = fov
        camera.updateProjectionMatrix()
      }
      camera.rotation.set(-s.pitch, s.yaw, 0, 'YXZ')
      let dir = camera.getWorldDirection(V()),
        up = right.clone().cross(dir)
      // Follow magical levitation in the close-up and leave room for the felt to unfurl.
      s.headroom = T.MathUtils.damp(s.headroom, s.gather, 6, dt)
      let center = s.pos
        .clone()
        .add(V(0, 1.36 + drive.cameraY + 0.48 * s.portrait * s.gather, 0))
      const pan =
          (Math.min(2.22, camera.aspect * 1.68) -
            0.32 * drive.offset -
            0.21 * drive.zoom) *
          follow *
          (1 - 0.38 * face),
        rise =
          0.79 -
          (0.8 + 0.052 * face) * s.portrait -
          0.58 * front +
          follow * (0.12 * drive.drive - 0.24 * pose.climb)
      let offset = dir
        .multiplyScalar(
          -6.76 +
            (3.47 + 0.37 * face - 0.46 * s.headroom) * s.portrait +
            1.31 * front -
            follow * (0.31 * drive.drive + 0.68 * drive.zoom) -
            Math.max(0, 1 - camera.aspect) * 5,
        )
        .addScaledVector(right, pan)
        .addScaledVector(up, rise)
      camera.position.copy(center).add(offset)
      let obstruction = 0
      for (let j = 1; j <= 12; j++) {
        let a = center.clone().addScaledVector(offset, j / 12)
        obstruction = Math.max(
          obstruction,
          ((world.top(a.x, a.z) + 0.6 - a.y) * 12) / j,
        )
      }
      const targetBoom = Math.min(obstruction, 16)
      s.boom = T.MathUtils.damp(
        s.boom,
        targetBoom,
        targetBoom > s.boom ? 22 : 9,
        dt,
      )
      if (s.boom > 0.005) {
        camera.position.y += Math.min(16, s.boom)
        if (obstruction > 16) {
          const dir = camera.position.clone().sub(center).normalize()
          let hit = world.trace(center, dir, camera.position.distanceTo(center))
          if (hit) camera.position.copy(hit).addScaledVector(dir, -0.34)
        }
        camera.lookAt(
          center.clone().addScaledVector(right, pan).addScaledVector(up, rise),
        )
      }
      if (shake > 0.005) {
        const sx =
            Math.sin(time * 47.3) * 0.65 + Math.cos(time * 83.1) * 0.35,
          sy =
            Math.cos(time * 53.7) * 0.65 + Math.sin(time * 91.4) * 0.35,
          sz = Math.sin(time * 61.9) * 0.5
        camera.position
          .addScaledVector(right, sx * shake * 0.58)
          .addScaledVector(up, sy * shake * 0.52)
          .addScaledVector(forward, sz * shake * 0.25)
        camera.rotateZ(Math.sin(time * 39.2) * shake * 0.032)
      }
      if (cameraOverride) {
        camera.position.copy(cameraOverride.pos)
        camera.rotation.set(-cameraOverride.pitch, cameraOverride.yaw, 0, 'YXZ')
      }
      sky.position.copy(camera.position)
      camera.updateMatrixWorld()
      pick()
      if (target) {
        if (mark.position.distanceToSquared(markGoal) > 256)
          mark.position.copy(markGoal)
        else mark.position.lerp(markGoal, 1 - Math.exp(-30 * dt))
      }
      chargeFX(
        time,
        s.charge,
        player.position,
        hand,
        camera,
        spells[s.i][1],
        target,
      )
      mark.rotation.z = -time * (0.5 + 1.8 * s.charge)
      mark.material.opacity = 0.72 + 0.18 * s.charge + 0.08 * Math.sin(time * 5)
      if (target) {
        const desired =
          clamp(target.distanceTo(camera.position) * 0.125, 2, 13) *
          (1 + 0.18 * s.charge)
        mark.scale.setScalar(T.MathUtils.damp(mark.scale.x, desired, 22, dt))
      }
      if (last) {
        frames.push(performance.now() - last)
        if (frames.length > 150) frames.shift()
      }
      last = performance.now()
    }
    loading(null)
    window.aetherfallBounce = {
      stats: () => bounce.stats(),
      setEnabled: (on) => bounce.setEnabled(on),
      async jump(siteName) {
        const needle = String(siteName ?? '').trim().toLowerCase()
        const site =
          sites.find((s) => s[0].toLowerCase() === needle) ??
          sites.find((s) => s[0].toLowerCase().includes(needle))
        if (!site) throw new Error('Unknown site: ' + siteName)
        if (jumping) throw new Error('Jump already in progress: ' + siteName)
        await travelToSite(site)
        return bounce.stats()
      },
      setCamera(pos, yaw = 0, pitch = 0, wizardPos = null) {
        const [x, y, z] = (
          Array.isArray(pos) ? pos : [pos.x, pos.y, pos.z]
        ).map(Number)
        const [wx, wy, wz] = wizardPos
          ? (Array.isArray(wizardPos)
              ? wizardPos
              : [wizardPos.x, wizardPos.y, wizardPos.z]
            ).map(Number)
          : [0, 0, 0]
        if (![x, y, z].every(Number.isFinite))
          throw new Error('setCamera: pos must be 3 finite numbers')
        if (wizardPos && ![wx, wy, wz].every(Number.isFinite))
          throw new Error('setCamera: wizardPos must be 3 finite numbers')
        cameraOverride = {
          pos: V(x, y, z),
          yaw: Number(yaw) || 0,
          pitch: Number(pitch) || 0,
        }
        if (wizardPos) {
          state.pos.set(wx, wy, wz)
          state.pilot = pilot()
          state.motion = flightRig()
          state.yaw = state.heading = state.bodyYaw = cameraOverride.yaw
        }
      },
      clearCamera() {
        cameraOverride = null
      },
    }
    scope.use({
      dispose() {
        delete window.aetherfallBounce
      },
    })
    window.kestrelProbe = () => ({
      voxelSize: 0.125,
      mapWidth: world.bound * 2,
      spell: spells[state.i][0],
      blocks,
      shocks: fx.shocks.length,
      casts: state.casts,
      charge: state.charge,
      lastCharge: state.lastCharge,
      ultimate: state.lastCharge === 1 ? ultimates[state.castIndex][0] : null,
      holding: state.holding,
      position: state.pos.toArray(),
      cameraYaw: state.yaw,
      bodyYaw: state.bodyYaw,
      aim: target?.toArray(),
      cool: state.cool,
      draws: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      velocity: state.drive?.velocity.toArray(),
      fov: camera.fov,
      motion:
        state.pose &&
        [
          state.pose.lean,
          state.pose.roll,
          state.pose.climb,
          state.pose.boost,
          state.pose.brake,
          state.pose.trail[12].z,
        ].map((x) => +x.toFixed(3)),
      revision: world.revision,
      firing: state.firing,
      paused: paused(),
      travel: jumping,
      waiting: world.pending,
      tiles: world.chunks.size,
      frameMs: frames.slice().sort((a, b) => a - b)[
        Math.floor(frames.length * 0.5)
      ],
    })
    return {
      update,
      render() {
        draw(scene, camera, fx.shocks)
      },
    }
  },
})
app
  .open('valley')
  .then(() => {
    let previous = performance.now()
    function tick(t) {
      let dt = Math.min(0.085, Math.max(0, (t - previous) * 0.001))
      previous = t
      app.update(dt)
      app.render()
      requestAnimationFrame(tick)
    }
    tick(previous)
  })
  .catch((err) => {
    el('loading').hidden = true
    el('notice').textContent = 'Unable to open valley • ' + err.message
    console.error(err)
  })
