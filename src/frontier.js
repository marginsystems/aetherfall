export function wilds() {
  // All architecture is built directly into the editable quarter-metre columns.
  const { abs, max, min, hypot, sin, cos, round, PI, atan2 } = Math
  const smooth = (x) => {
    x = min(1, max(0, x))
    return x * x * (3 - 2 * x)
  }
  function frontier({ L, fill, put, top, box, tower, cottage, noise, hash }) {
    const tau = PI * 2
    const firs = []
    for (let z = -L; z < L; z++)
      for (let x = -L; x < L; x++) {
        const edge = max(abs(x), abs(z))
        if (edge < 350) continue
        const a = x * 0.25,
          b = z * 0.25
        const grain = noise(a * 0.18, b * 0.18),
          hills = noise(a * 0.041, b * 0.041),
          fold = abs(noise(a * 0.02, b * 0.02) - 0.45) * 2
        let h = 15 + 14 * hills + 2 * grain + fold * 6,
          mat = grain < 0.38 ? 2 : 1
        const wall = smooth((edge - 819) / 137)
        const volcano = hypot(a - 169, b + 15),
          ice = hypot(a + 174, b + 12),
          lake = hypot(a, b + 170)
        if (volcano < 91) {
          const theta = atan2(b + 15, a - 169)
          const r = volcano + 2.9 * sin(5 * theta) + grain * 2
          const fissure = cos(theta * 8 + r * 0.093 + grain * 1.25)
          h += max(0, 53 - r * 0.92) + 5 * fold
          mat = r < 61 ? 47 : 8
          if (r < 16) {
            h = 58 + 0.8 * grain
            mat = 46
          } else if (fissure > 0.881 && r < 56) {
            h -= 1
            mat = 46
          } else if (r < 23) h += 7 + 4 * grain
        } else if (ice < 91) {
          const r = hypot((a + 174) * 0.9, b + 12)
          h = 24 + 8 * grain + 6 * hills + min(1, r / 69) * 23 * fold
          mat = grain > 0.4 ? 35 : 43
          if (abs(a + 174 + 9 * sin(b * 0.089)) < 5 + 2 * grain) {
            mat = 44
            h = 23
          }
        } else if (lake < 84) {
          h = 10 + grain * 2 + smooth((lake - 42) / 28) * (13 + fold * 15)
          mat = h < 18 ? 9 : grass(grain)
        } else if (b > 109) {
          const r = abs(b - 172 - 8 * sin(a * 0.042))
          h = 22 + 3 * hills + grain * 1.5 - 13 * smooth((17 - r) / 9)
          mat = r < 13 ? 9 : grass(grain)
        }
        h += wall * (9 + 18 * fold + 7 * grain)
        if (wall > 0.36) mat = h > 51 ? 35 : 8
        // Blend the existing ridgeline into the new terrain.
        if (edge < 480) {
          const t = smooth((edge - 350) / 130)
          h = h * t + top(x, z) * 0.25 * (1 - t)
          if (h > 49) mat = 35
          else if (h > 35) mat = 8
        }
        const y = round(min(90, h) * 4)
        fill(x, z, y, mat)
        if (
          edge > 501 &&
          edge < 850 &&
          x % 13 === 0 &&
          z % 13 === 0 &&
          mat <= 3 &&
          h > 18 &&
          hash(x, z) < 0.086 &&
          !(b > 118 && abs(a) < 110 && abs(b - 172) < 50)
        )
          firs.push([x, z, y])
      }
    function grass(n) {
      return n > 0.64 ? 3 : 2
    }
    function bloom(x, z, pink = false) {
      const y = top(x, z),
        h = 22 + round(22 * hash(x, z))
      box(x - 1, y - 6, z - 1, 3, h + 5, 3, 13)
      for (let i = -13; i <= 13; i++)
        for (let j = -13; j <= 13; j++) {
          const d = hypot(i, j) + hash(x + i, z + j) * 1.7
          if (pink) {
            const r = 12 + 1.7 * sin(atan2(j, i) * 5)
            if (d > r) continue
            const w = round(sqrtSafe(r * r - d * d) * 0.74)
            const k =
              y + h + round(2 * sin((x + i) * 0.45) + 1.9 * cos(j * 0.54))
            put(x + i, z + j, k - w, k + w + 1, 36)
            if (w > 4) put(x + i, z + j, k + w - 2, k + w + 1, 37)
          } else if (d < 11) {
            const bottom = y + round(0.27 * h + d * 0.38)
            put(
              x + i,
              z + j,
              bottom,
              bottom + round((11 - d) * h * 0.08) + 2,
              d < 5 ? 16 : d < 8 ? 15 : 14,
            )
          }
        }
    }
    function sqrtSafe(x) {
      return Math.sqrt(max(0, x))
    }
    for (const f of firs) bloom(f[0], f[1])
    // Sunken causeway with vaulted stone arches and twin rows of fluted columns.
    for (let side of [-1, 1]) {
      const z = -680 + side * 42
      for (let x = -302; x <= 302; x++) {
        const span = abs(((x + 302) % 60) - 30)
        const base = 48 + round(2 * sqrtSafe(26 ** 2 - span ** 2))
        box(x, base, z - 5, 1, 121 - base, 11, 23)
        box(x, 117, z - 6, 1, 5, 13, 21)
        box(x, 122, z - 6, 1, 2, 13, 28)
        if ((x + 302) % 60 === 0) {
          box(x - 6, 31, z - 7, 13, 93, 15, 23)
          box(x - 7, 124, z - 8, 15, 4, 17, 24)
          box(x - 4, 128, z - 4, 9, 42, 9, 21)
          box(x - 6, 170, z - 6, 13, 5, 13, 28)
          box(x - 3, 175, z - 3, 7, 8, 7, 31)
          box(x - 4, 183, z - 4, 9, 2, 9, 24)
        }
      }
      for (const x of [-277, -121, 121, 277])
        tower(x, 92, z, 13, 95 + round(hash(x, z) * 38), false)
    }
    // South shore market, covered bridges and spring orchards.
    for (const sign of [-1, 1]) {
      for (let i = -6; i <= 6; i++) {
        let x = i * 60 + sign * 18,
          z =
            688 +
            sign * (96 + round(23 * hash(i, sign))) +
            round(32 * sin(x * 0.0105))
        cottage(x, z)
        bloom(x + 26, z + sign * 17, true)
        bloom(x + 31, z - sign * 12, true)
      }
      for (const i of [-1, 0, 1]) {
        const x = i * 222 + sign * 11
        for (let z = 570; z < 810; z++) {
          const h = 101 + round(13 * cos(((z - 690) * PI) / 235))
          box(x - 11, h - 6, z, 23, 6, 1, 13)
          box(x, h, z, 2, 5, 1, 22)
          if (z % 30 === 0) {
            box(x - 1, 34, z, 4, h - 25, 4, 13)
            box(x - 1, h + 9, z, 4, 5, 4, 31)
          }
        }
      }
    }
    // The ferry fleet. Timbers curve up at the prow around a square-rigged mast.
    function ferry(x, z, c) {
      for (let i = -21; i <= 21; i++) {
        const half = round(8 * (1 - (abs(i) / 22) ** 2))
        const deck = 68 + round(4 * (abs(i) / 21) ** 4)
        for (let j = -half; j <= half; j++) {
          put(x + i, z + j, 59, deck, 13)
          put(
            x + i,
            z + j,
            deck,
            deck + (abs(j) === half ? 4 : 1),
            abs(j) === half ? 28 : 41,
          )
        }
      }
      box(x - 1, 64, z - 1, 3, 43, 3, 13)
      for (let k = 0; k < 3; k++) box(x - 14, 78 + k * 11, z, 29, 1, 2, 28)
      for (let i = -12; i <= 12; i++)
        for (let y = 79; y < 100; y++) {
          const billow = round(4 * sin(((y - 79) * PI) / 21))
          put(x + i, z + billow + 1, y, y + 1, abs(i) % 7 < 3 ? c : 21)
        }
      for (let j = 0; j < 9; j++)
        box(x + j, 103 + round(sin(j * 0.7)), z, 1, 5, 1, 30)
      for (let side of [-1, 1]) {
        box(x + side * 15, 68, z, 2, 6, 2, 13)
        box(x + side * 15, 74, z, 2, 3, 2, 31)
      }
    }
    for (const x of [-310, -119, 94, 293]) {
      const z = 688 + round(32 * sin(x * 0.0105))
      ferry(x, z, x < 0 ? 30 : 26)
      box(x + 27, 70, z, 10, 3, 72, 13)
      for (let j = 0; j < 5; j++)
        for (let side of [0, 9]) {
          box(x + 27 + side, 35, z + j * 16, 2, 43, 2, 13)
          box(x + 27 + side, 78, z + j * 16, 2, 2, 2, 31)
        }
    }
    // Architraves, keystones and hanging banners above the sunken road.
    for (const z of [-722, -638])
      for (let i = -302; i < 298; i += 60) {
        for (let u = 0; u < 60; u++) {
          const h = round(sqrtSafe(26 ** 2 - (u - 30) ** 2))
          box(i + u, 136 + h, z - 3, 1, 32 - h, 7, 22)
          box(i + u, 136 + h, z - 4, 1, 2, 9, 28)
          box(i + u, 168, z - 5, 1, 3, 11, 24)
          if (abs(u - 30) < 7) {
            const drop = 12 - abs(u - 30)
            box(
              i + u,
              155 - drop,
              z + 5,
              1,
              15 + drop,
              1,
              abs(u - 30) === 6 ? 28 : 29,
            )
            if (abs(u - 30) < 4)
              box(
                i + u,
                157 + abs(u - 30),
                z + 6,
                1,
                7 - abs(u - 30) * 2,
                1,
                28,
              )
          }
        }
      }
    // Tapered, faceted growths in the western icefield.
    for (let j = 1; j < 86; j++) {
      const a = j * 2.4,
        r = 32 + 220 * hash(j, 4)
      const x = round(-695 + r * cos(a)),
        z = round(-47 + r * sin(a)),
        y = top(x, z)
      const width = 6 + round(14 * hash(j, 8)),
        h = 28 + round(73 * hash(j, 12))
      for (let i = -width; i <= width; i++)
        for (let k = -width; k <= width; k++) {
          const t = (abs(i) + abs(k)) / width
          if (t > 1) continue
          const end = round(y + h * (1 - 0.46 * t) + i * 0.41)
          put(x + i, z + k, y - 32, end, j % 2 ? 43 : 34)
          put(x + i, z + k, end - 3, end, i * k < 0 ? 44 : 49)
        }
    }
    // Resonant gems. A single heart cell triggers a burst even if its base collapses.
    function crystal(x, z, scale) {
      const base = top(x, z),
        h = round(scale * 25),
        r = round(scale * 7)
      for (let i = -r - 4; i <= r + 4; i++)
        for (let j = -r - 4; j <= r + 4; j++) {
          const d = hypot(i, j)
          if (d < r + 3) {
            put(x + i, z + j, base - 38, base + 4, 24)
            put(x + i, z + j, base + 4, base + 6, 28)
            put(x + i, z + j, base + 6, base + 10, 23)
          }
          const w = (abs(i) + abs(j)) / r
          if (w <= 1) {
            const end = base + 10 + round(h * (1 - w * 0.55))
            put(x + i, z + j, base + 10, end, i * j < 0 ? 48 : 49)
            if (i === 0 || j === 0) put(x + i, z + j, end - 2, end, 44)
          }
        }
      put(x, z, base + 11, base + 12, 50)
    }
    for (const [x, z, n] of [
      [111, 52, 3],
      [-165, 20, 3],
      [-96, -675, 5],
      [-701, -39, 4],
      [561, 84, 5],
      [-121, 607, 5],
      [288, -328, 4],
      [-408, 340, 5],
    ]) {
      for (let j = 0; j < n; j++)
        crystal(x + j * 34, z + round(11 * sin(j * 1.8)), j % 2 ? 0.84 : 1.22)
    }
    // Foreground garden lights and stone lanterns along the road to the keep.
    for (let z = 106; z < 296; z += 27)
      for (const s of [-1, 1]) {
        const x = round(7 * sin(z * 0.0475)) + s * 13,
          y = top(x, z)
        box(x - 2, y - 6, z - 2, 5, 8, 5, 23)
        box(x - 1, y + 2, z - 1, 3, 6, 3, 13)
        box(x - 2, y + 8, z - 2, 5, 1, 5, 28)
        box(x - 1, y + 9, z - 1, 3, 5, 3, 31)
        box(x - 2, y + 14, z - 2, 5, 2, 5, 24)
        for (let k = 0; k < 14; k++) {
          const a = x + round(hash(z, k) * 9) * s,
            b = z + round(hash(k, z) * 21),
            h = top(a, b)
          if (h < 104) put(a, b, h, h + 2, k % 3 === 0 ? 36 : 20)
        }
      }
  }

  return frontier
}
