// All sound is generated here. No samples, soundfonts or network requests.
export function audio() {
  let a,
    bus,
    noise,
    output,
    held = null,
    muted = location.search.includes('mute')
  let lastBoom = -10,
    pressure = 0,
    lastChime = -10
  const rand = Math.random,
    between = (lo, hi) => lo + (hi - lo) * rand()
  const roots = [
    146.83, 220, 196, 130.81, 329.63, 246.94, 293.66, 123.47, 138.59, 164.81,
    174.61, 196, 220,
  ]
  function icon() {
    const btn = document.getElementById('sound')
    btn.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-5v16l-5-5H3Z ' +
      (muted ? 'M16 9l6 6m0-6-6 6' : 'M16 8q4 4 0 8m3-11q7 7 0 14') +
      '"/></svg>'
    btn.ariaLabel = muted ? 'Enable sound' : 'Mute sound'
  }
  icon()
  function gain(v) {
    const g = a.createGain()
    g.gain.value = v
    return g
  }
  function filter(type, freq, q = 0.65) {
    const f = a.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    return f
  }
  function init() {
    if (muted || !window.AudioContext) return
    if (a) {
      if (
        a.state === 'suspended' &&
        a.constructor.name !== 'OfflineAudioContext'
      )
        a.resume().catch(() => {})
      return
    }
    a = new AudioContext()
    bus = gain(1)
    output = gain(0.57)
    const master = gain(1),
      limiter = a.createDynamicsCompressor(),
      clip = a.createWaveShaper()
    limiter.threshold.value = -9
    limiter.ratio.value = 15
    limiter.knee.value = 5
    limiter.attack.value = 0.002
    limiter.release.value = 0.14
    clip.curve = Float32Array.from(
      { length: 4097 },
      (_, i) => 0.86 * Math.tanh((i / 2048 - 1) * 1.48),
    )
    master
      .connect(filter('highpass', 94, 0.541))
      .connect(filter('highpass', 94, 1.306))
      .connect(filter('lowpass', 9000))
      .connect(limiter)
      .connect(clip)
      .connect(output)
      .connect(a.destination)
    bus.connect(master)
    // Short early reflections, followed by a diffuse stereo valley tail.
    const room = a.createConvolver(),
      ir = a.createBuffer(2, Math.floor(a.sampleRate * 1.69), a.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch)
      let smooth = 0
      for (let i = 0; i < data.length; i++) {
        let t = i / a.sampleRate
        smooth += 0.33 * (rand() * 2 - 1 - smooth)
        data[i] =
          smooth * Math.exp(-4.6 * t) * Math.min(1, Math.max(0, t - 0.02) * 17)
      }
    }
    room.buffer = ir
    bus
      .connect(filter('highpass', 265))
      .connect(room)
      .connect(gain(0.32))
      .connect(master)
    for (let t of [0.112, 0.197]) {
      const pan = a.createStereoPanner(),
        echo = a.createDelay()
      echo.delayTime.value = t
      pan.pan.value = t < 0.15 ? -0.62 : 0.62
      bus
        .connect(echo)
        .connect(filter('lowpass', 2300))
        .connect(gain(t < 0.15 ? 0.1 : 0.068))
        .connect(pan)
        .connect(master)
    }
    noise = a.createBuffer(1, a.sampleRate * 5, a.sampleRate)
    const samples = noise.getChannelData(0)
    for (let j = 0; j < samples.length; j++) samples[j] = rand() * 2 - 1
  }
  // A shaped attack, body and decaying tail, with independent pitch drift.
  function voice(
    type,
    from,
    to,
    level,
    duration,
    delay = 0,
    attack = 0.006,
    pan = 0,
    q = 0.73,
  ) {
    const t = a.currentTime + delay,
      env = gain(0),
      p = a.createStereoPanner()
    p.pan.value = pan
    const air = type === 'lowpass' || type === 'bandpass' || type === 'highpass'
    let source, f
    if (air) {
      source = a.createBufferSource()
      source.buffer = noise
      f = filter(type, from, q)
      source.connect(f)
    } else {
      source = a.createOscillator()
      source.type = type
      f = source
    }
    f.frequency.setValueAtTime(from, t)
    f.frequency.exponentialRampToValueAtTime(
      to,
      t + duration * (air ? 0.83 : 0.42),
    )
    const g = env.gain
    g.setValueAtTime(0, t)
    g.linearRampToValueAtTime(level, t + attack)
    g.exponentialRampToValueAtTime(
      level * 0.26,
      t + attack + (duration - attack) * 0.39,
    )
    g.exponentialRampToValueAtTime(0.00002, t + duration)
    f.connect(env).connect(p).connect(bus)
    if (air) source.start(t, rand() * (4.9 - duration))
    else source.start(t)
    source.stop(t + duration + 0.01)
  }
  function glass(f, v, d, pan = 0) {
    for (const [h, g, decay] of [
      [1, 1, 1],
      [2.006, 0.31, 0.68],
      [3.01, 0.14, 0.4],
      [4.73, 0.06, 0.22],
    ])
      voice('sine', f * h * 1.006, f * h, g * v, 1.32 * decay, d, 0.009, pan)
  }
  function stop() {
    if (!held) return
    const t = a.currentTime
    held.level.gain.setTargetAtTime(0, t, 0.038)
    for (let node of held.sources) node.stop(t + 0.23)
    held = null
  }
  // Charge as a sequence of evolving, softly bowed chords. Each overtone
  // has its own breath and stereo position, and stops with the gesture.
  function windup(i) {
    init()
    stop()
    if (!a || muted) return
    const level = gain(0),
      sources = [],
      bands = [],
      base = roots[i] * (roots[i] > 214 ? 0.5 : 1)
    level.connect(bus)
    for (const [j, h] of [1, 1.501, 2, 2.997, 4.005, 5, 6.01, 8].entries()) {
      const f = base * h
      const volume = gain(0),
        pan = a.createStereoPanner()
      pan.pan.value = (j % 2 ? 1 : -1) * (0.08 + 0.08 * j)
      volume.connect(pan).connect(level)
      for (const sign of [-1, 1]) {
        const osc = a.createOscillator()
        osc.frequency.value = f + sign * (0.32 + 0.11 * j)
        osc.connect(volume)
        osc.start()
        sources.push(osc)
      }
      bands.push(volume.gain)
    }
    const air = a.createBufferSource()
    air.loop = true
    air.buffer = noise
    air
      .connect(filter('bandpass', i === 12 ? 750 : 355, 2))
      .connect(gain(i === 12 ? 0.17 : 0.058))
      .connect(level)
    air.start()
    sources.push(air)
    held = {
      base,
      i,
      sources,
      bands,
      level,
      stage: 0,
      start: a.currentTime,
      next: 0.42,
    }
  }
  function power(x) {
    if (!held) return
    const { level, base, i, bands } = held,
      now = a.currentTime,
      t = now - held.start
    const stage = Math.floor(5 * x + 0.00001)
    level.gain.setTargetAtTime((i === 12 ? 0.81 : 0.53) + 0.45 * x, now, 0.14)
    bands.forEach((v, j) => {
      const bloom = 0.57 + 0.43 * Math.cos(t * (0.86 + j * 0.05) + j * 2.6)
      const amount = Math.min(1, Math.max(0, 2 + x * 7 - j))
      v.setTargetAtTime(
        ((0.021 + 0.014 * x) * bloom * amount) / (1 + 0.34 * j),
        now,
        0.09,
      )
    })
    if (t > held.next) {
      const note = [2, 3, 4, 4.5, 6, 8][Math.floor(rand() * (3 + 3 * x))]
      glass(base * note, between(0.008, 0.014), 0, between(-0.72, 0.72))
      held.next = t + between(0.64, 1.32) * (1 - 0.66 * x)
    }
    if (stage > held.stage) {
      held.stage = stage
      const pitch = base * [1, 1, 1.5, 2, 3, 4][stage]
      for (let j = 0; j < (stage === 5 ? 5 : 2); j++)
        glass(
          pitch * [1, 1.5, 2, 1.5, 1][j],
          0.03 / (1 + j * 0.28),
          0.086 * j,
          j % 2 ? 0.39 : -0.39,
        )
      voice('lowpass', 200, 450, 0.225, 0.94, 0, 0.16)
      if (stage === 5) resound(base, 0.92, 0)
    }
  }
  // Inharmonic modes add a metallic ring without a pitch sweep.
  function resound(base, vel, d) {
    for (const [k, h] of [1, 1.498, 2.013, 2.99, 4.26, 6.81].entries()) {
      voice(
        'sine',
        base * h * 1.001,
        base * h,
        (vel * 0.068) / (1 + 0.75 * k),
        3.7 / (1 + 0.29 * k),
        d,
        0.026,
        k % 2 ? 0.33 : -0.33,
      )
    }
  }
  function rush(at, duration, level, pan, high) {
    voice('bandpass', 210, high, level, duration, at, duration * 0.67, pan, 1.6)
    voice(
      'lowpass',
      160,
      640,
      level * 1.28,
      duration,
      at,
      duration * 0.54,
      -pan,
    )
  }
  function grit(d, amount, n, lo, hi) {
    for (let j = 0; j < n; j++) {
      const pan = between(-0.89, 0.89),
        f = between(lo, hi),
        delay = d + rand() ** 1.5 * 1.37
      voice(
        'bandpass',
        f,
        f * 0.67,
        amount * between(0.38, 1),
        between(0.047, 0.198),
        delay,
        0.002,
        pan,
        between(2, 6),
      )
    }
  }
  function cast(i, x = 0) {
    init()
    stop()
    if (!a || muted) return
    const b = roots[i],
      amp = 0.58 + 0.28 * x
    if (i === 0 || i === 7) {
      resound(b, 0.64, 0)
      for (let j = 0; j < (i === 7 ? 5 : 1); j++) {
        const d = 0.055 + j * 0.464,
          pan = between(-0.62, 0.62)
        rush(d, 1.12, 0.23, pan, 980)
        voice('bandpass', 1550, 530, 0.14, 1.03, d, 0.77, -pan, 11)
        grit(d, 0.07, 8, 700, 2700)
      }
    } else if (i === 1) {
      grit(0, 0.16, 22, 1750, 6400)
      for (let j = 0; j < 5; j++)
        voice(
          'bandpass',
          3750,
          710,
          0.18,
          0.103,
          j * 0.026,
          0.001,
          between(-0.7, 0.7),
          1.6,
        )
    } else if (i === 2) {
      rush(0, 0.8, 0.24, 0, 2860)
      for (const h of [1, 1.5, 2, 2.5, 4])
        voice('sine', b * h, b * h * 1.01, 0.033, 0.78, 0, 0.51)
    } else if (i === 3) {
      for (let h of [1, 1.01, 1.5, 2, 2.012])
        voice('sine', b * h * 1.004, b * h, 0.041, 2.33, 0, 1.72)
      rush(0.22, 2.1, 0.31, 0.42, 1310)
      rush(0.76, 1.58, 0.23, -0.54, 550)
    } else if (i === 4 || i === 6) {
      for (const [j, h] of (i === 4
        ? [4, 3, 2, 2.01, 1.5]
        : [1, 1.5, 2, 3, 4]
      ).entries())
        glass(b * h, 0.031, j * (i === 4 ? 0.057 : 0.14), between(-0.6, 0.6))
      if (i === 4) grit(0.14, 0.13, 27, 2100, 7100)
      else rush(0, 1.38, 0.117, 0.26, 1890)
    } else if (i === 5 || i === 12) {
      const n = i === 5 ? 6 : 3
      for (let j = 0; j < n; j++) {
        voice(
          'bandpass',
          1780,
          490,
          0.176,
          0.48,
          j * 0.027,
          0.025,
          between(-0.5, 0.5),
          8,
        )
        voice(
          'sine',
          b * 2 + j,
          b * 1.51 + j,
          0.012,
          0.52,
          j * 0.018,
          0.014,
          j % 2 ? 0.4 : -0.4,
        )
      }
    } else if (i === 8) {
      for (let j = 0; j < 3; j++) {
        grit(0.25 + j * 0.51, 0.19, 18, 430, 1470)
        rush(j * 0.62, 1.39, 0.2, j % 2 ? 0.57 : -0.57, 820)
      }
    } else if (i === 9) {
      for (let j = 0; j < 8; j++)
        rush(j * 0.41, 1.43, 0.24, j % 2 ? 0.76 : -0.76, between(590, 1400))
    } else if (i === 10) {
      for (let j = 0; j < 7; j++) resound(b * (1 + j * 0.0008), 0.29, 0.136 * j)
      grit(0.17, 0.12, 20, 510, 1580)
    } else {
      rush(0.13, 1.46, 0.25, -0.37, 550)
      grit(0.2, 0.16, 31, 280, 1570)
      voice('lowpass', 1340, 190, 0.49, 0.58, 1.36, 0.27)
    }
    if (x > 0.01) voice('lowpass', 350, 150, 0.37 * amp, 0.64, 0, 0.051)
  }
  function finale(i) {
    if (!a || muted) return
    const b = roots[i]
    resound(b > 200 ? b * 0.5 : b, 0.96, 0)
    for (let k = 0; k < 4; k++) {
      const f = b * [1, 1.5, 2, 3][k]
      voice(
        'sine',
        f * 1.002,
        f,
        0.04,
        3.5,
        k * 0.16,
        0.39,
        k % 2 ? -0.48 : 0.48,
      )
    }
    rush(0.22, 1.4, 0.18, 0.55, 550 + i * 63)
    rush(1.26, 1.65, 0.24, -0.43, 890)
  }
  // Simulate a pressure front and its many reflections from different ridges.
  // Synthesize the whole stereo field once; subsequent impacts vary speed,
  // filter and starting point. Only the nearest front gets the full attack.
  let field
  function thunder() {
    const rate = a.sampleRate,
      len = Math.round(rate * 4.25)
    const buf = a.createBuffer(2, len, rate)
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch)
      for (let k = 0; k < 92; k++) {
        const direct = k === 0,
          d = direct ? 0 : rand() ** 1.6 * 3.2
        const length = direct ? 1.4 : between(0.22, 1.04),
          amp = direct ? 1 : between(0.15, 0.48) * Math.exp(-1.1 * d)
        const start = Math.floor(d * rate),
          n = Math.min(len - start, Math.floor(length * rate))
        let l = 0,
          l2 = 0,
          drift = 0
        const kf = (6.28 * between(115, 300)) / rate
        for (let j = 0; j < n; j++) {
          const t = j / n,
            white = rand() * 2 - 1
          l += kf * (white - l)
          l2 += kf * (l - l2)
          drift += 0.006 * (l2 - drift)
          const attack = Math.min(1, t * (direct ? 220 : 24))
          out[start + j] +=
            amp *
            attack *
            (1 - t) ** 3 *
            ((l2 - drift) * 5 + 0.021 * white * (1 - t) ** 12)
        }
      }
    }
    return buf
  }
  function boom(r, c) {
    if (!a || muted) return
    const now = a.currentTime,
      d = now - lastBoom
    if (d < 0.092) return
    pressure = Math.min(7, pressure * Math.exp(-d * 2.1) + 1)
    lastBoom = now
    const v = Math.min(1.21, 0.29 + 0.031 * r) / pressure ** 0.8
    const pace = between(0.9, 1.12) * (1.45 - Math.min(0.58, r * 0.02))
    if (!field) field = thunder()
    const source = a.createBufferSource()
    source.buffer = field
    source.playbackRate.value = pace
    source
      .connect(filter('lowpass', d < 0.34 ? 490 : 1450))
      .connect(gain(v * 0.59))
      .connect(bus)
    source.start(a.currentTime, d < 0.34 ? rand() * 0.24 : 0)
    if (d > 0.32) {
      voice('lowpass', between(1000, 1820), 260, 0.38 * v, 0.27, 0, 0.003)
      voice('sine', 172, 103, 0.11 * v, 0.23, 0.01, 0.006)
      grit(0.09, 0.1 * v, 13, 380, 3100)
      if (r > 16) grit(0.61, 0.105 * v, 10, 270, 1700)
    }
    if (c === '#85caff' || c === 0x41eaff) grit(0, 0.116 * v, 8, 2200, 5300)
    if (c === '#ca92ff' || c === '#fa64fa') resound(156, 0.42 * v, 0.08)
  }
  function pulse(x = 0) {
    if (!a || muted) return
    voice(
      'bandpass',
      720,
      980,
      0.114 + x * 0.04,
      0.48,
      0,
      0.086,
      between(-0.46, 0.46),
      5,
    )
    voice('bandpass', 296, 510, 0.18, 0.42, 0, 0.081, 0, 2.8)
  }

  function shatter() {
    if (!a || muted || a.currentTime - lastChime < 0.26) return
    lastChime = a.currentTime
    for (let j = 0; j < 7; j++)
      glass(between(560, 1180), 0.012, rand() * 0.19, between(-0.6, 0.6))
    voice('bandpass', 4250, 1120, 0.078, 0.66)
  }
  return {
    init,
    finale,
    windup,
    power,
    stop,
    cast,
    boom,
    pulse,
    shatter,
    toggle() {
      muted = !muted
      icon()
      if (muted) stop()
      else init()
      if (output)
        output.gain.setTargetAtTime(muted ? 0 : 0.57, a.currentTime, 0.012)
    },
  }
}
