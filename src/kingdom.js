export function province(frontier, build) {
  // All dimensions in this module are quarter-metre cells.
  const { hypot, abs, max, min, round, floor, sin, cos, sqrt, PI } = Math
  function hash(x, z) {
    let n = Math.imul(x, 1911520717) ^ Math.imul(z, 146774077)
    n = Math.imul(n ^ (n >>> 16), 2246822519)
    return ((n ^ (n >>> 13)) >>> 0) / 4294967296
  }
  function noise(x, z) {
    let a = floor(x),
      b = floor(z),
      u = x - a,
      v = z - b
    u *= u * (3 - 2 * u)
    v *= v * (3 - 2 * v)
    return (
      (hash(a, b) * (1 - u) + hash(a + 1, b) * u) * (1 - v) +
      (hash(a, b + 1) * (1 - u) + hash(a + 1, b + 1) * u) * v
    )
  }
  const sat = (a) => max(0, min(1, a))
  function landscape({ put, fill, top, L, settle, surface }) {
    let seed = 921
    function rand() {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      return seed / 4294967296
    }
    function box(x, y, z, w, h, d, c) {
      for (let i = x; i < x + w; i++)
        for (let k = z; k < z + d; k++) put(i, k, y, y + h, c)
    }
    const woods = [],
      cottages = [
        [85, 150],
        [-85, 131],
        [155, 158],
        [-159, 165],
        [-172, 236],
        [197, 253],
        [-224, -73],
        [123, -170],
        [214, 79],
        [52, 224],
        [-56, 233],
      ]
    for (let z = -480; z < 480; z++)
      for (let x = -480; x < 480; x++) {
        let X = x * 0.25,
          Z = z * 0.25,
          r = abs(Z - (5 + sin(0.059 * X) * 8 + cos(X * 0.12) * 3)),
          d = hypot(X + 9, Z + 36)
        let mount = sat(max((abs(X) - 54) / 56, (-Z - 58) / 52, (Z - 80) / 47))
        let ridges = abs(noise(X / 22, Z / 25) - 0.52) * 2,
          rough = noise(X / 9, Z / 8) + 0.36 * noise(X / 3, Z / 3)
        let y =
          18 +
          noise(X / 19, Z / 19) * 6 +
          noise(X / 6, Z / 6) * 1.6 +
          mount * (9 + 38 * ridges + rough * 17)
        y += (11 - y) * sat((17 - r) / 10) * (1 - mount)
        y += (28 - y) * sat((38 - d) / 15)
        let path = abs(X - 1.8 * sin(Z * 0.19))
        if (Z >= 22 && Z <= 76) y += (21.75 - y) * sat((8 - path) / 5)
        if (abs(X) < 5 && Z >= -25 && Z <= -10) y = min(y, 23)
        let h = round(y * 4),
          grass = noise(X / 8, Z / 8) + noise(X / 1.7, Z / 1.7) * 0.23
        let c =
          h > 200 + noise(X / 5, Z / 4) * 26
            ? 35
            : h > 163
              ? 8
              : h < 69
                ? 9
                : grass < 0.48
                  ? 2
                  : grass > 0.78
                    ? 3
                    : 1
        if (Z >= 22 && Z <= 76 && path < 2.2 + 0.45 * hash(x, z)) c = 41
        fill(x, z, h, c)
        if (
          h > 70 &&
          h < 159 &&
          c <= 3 &&
          d > 30 &&
          !(path < 11 && Z > 0) &&
          !(abs(X) < 10 && Z >= -24 && Z < 23) &&
          abs(Z - 44) > 2 &&
          !(abs(X) < 40 && Z > 18 && Z < 40)
        ) {
          if (
            x % 4 === 0 &&
            z % 4 === 0 &&
            rand() < 0.016 &&
            !cottages.some(([a, b]) => hypot(a - x, b - z) < 30)
          )
            woods.push([x, z, h, round(24 + rand() * 32), rand()])
          else if (rand() < 0.018)
            put(x, z, h, h + 1, rand() < 0.8 ? 38 : rand() < 0.5 ? 20 : 36)
        }
      }
    for (let [x, z, y, h, t] of woods) {
      box(x - 1, y - 3, z - 1, 3, h, 3, 13)
      if (t < 0.7) {
        for (let i = -15; i <= 15; i++)
          for (let j = -15; j <= 15; j++) {
            let d =
              hypot(i, j) * (1 + 0.11 * sin(Math.atan2(j, i) * 7)) +
              rand() * 1.35
            for (let a = 0; a < 4; a++) {
              let base = round(h * (0.2 + 0.184 * a)),
                rad = h * (0.307 - 0.052 * a)
              if (d > rad) continue
              let l = round((1 - d / rad) * h * 0.35) + 1
              put(
                x + i,
                z + j,
                y + base,
                y + base + l,
                a === 0 ? 14 : a === 1 ? 15 : a === 2 ? 16 : 45,
              )
            }
          }
      } else {
        for (let a = 0; a < 8; a++) {
          let r = round(h * (0.122 + rand() * 0.101)),
            u = a ? round(cos(a * 2) * r * 0.9) : 0,
            w = a ? round(sin(a * 2) * r * 0.9) : 0
          let mid = y + round(h * (a ? 0.62 + rand() * 0.22 : 0.9))
          for (let i = -r; i <= r; i++)
            for (let j = -r; j <= r; j++) {
              let b = (r + rand() * 1.1) ** 2 - i * i - j * j
              if (b < 0) continue
              let l = round(sqrt(b) * 0.82)
              put(
                x + u + i,
                z + w + j,
                mid - l,
                mid + l + 1,
                t > 0.955 ? 36 : a === 0 ? 19 : a % 2 ? 18 : 17,
              )
            }
        }
      }
    }
    function banner(x, y, z) {
      box(x, y, z, 1, 23, 1, 28)
      for (let i = 1; i < 23; i++) {
        let h = 10 - (i > 14 ? round((i - 14) * 0.84) : 0),
          b = y + 10 + round(sin(i * 0.28) * 1.9)
        put(x + i, z, b, b + h, 30)
        if (i > 3 && i < 11) {
          let m = 4 - abs(i - 7)
          put(x + i, z, b + 5 - m, b + 5 + m, 28)
        }
      }
    }
    function tower(x, y, z, r, h, flag = true) {
      // Tapered spires, gold ribs, string courses and capped buttresses.
      const peak = round(2.35 * r) + 19,
        Y = y + h
      for (let i = -r - 7; i <= r + 7; i++)
        for (let j = -r - 7; j <= r + 7; j++) {
          let d = hypot(i, j),
            a = x + i,
            b = z + j
          if (d <= r) {
            put(a, b, 40, Y, 21)
          }
          if (d <= r + 2) {
            put(a, b, 42, y + 7, 23)
            for (let k = y + 11; k < Y - 8; k += 24) put(a, b, k, k + 2, 22)
          }
          if (d < r + 4) {
            put(a, b, Y - 10, Y - 8, 23)
            put(a, b, Y - 8, Y, 22)
            put(a, b, Y - 2, Y, 28)
          }
          if (d < r + 6) {
            let v = round(peak * (1 - (max(0, d - 1) / (r + 6)) ** 0.68))
            put(a, b, Y, Y + 3, 24)
            let rib = min(abs(i), abs(j), abs(abs(i) - abs(j))) < 1
            put(a, b, Y + 3, Y + 4 + v, rib ? 27 : 25)
            if (rib && v % 10 < 3) put(a, b, Y + 3 + v, Y + 5 + v, 28)
          }
        }
      for (let k = 0; k < 8; k++) {
        let u = cos((k * PI) / 4),
          v = sin((k * PI) / 4)
        let X = x + round(u * r),
          Z = z + round(v * r)
        for (let j = y + 14; j < Y - 14; j += 24) {
          for (let l = -3; l <= 3; l++) {
            let dx = round(-v * l),
              dz = round(u * l)
            for (let q = -2; q <= 1; q++) {
              let a = X + dx + round(u * q),
                b = Z + dz + round(v * q)
              put(
                a,
                b,
                j - 1,
                j + 13 - abs(l),
                abs(l) === 3 ? 23 : l === 0 ? 24 : 31,
              )
              put(a, b, j - 2, j, 28)
              put(a, b, j + 12 - abs(l), j + 14 - abs(l), 24)
            }
          }
        }
        let a = x + round((r + 2) * cos(((k + 0.5) * PI) / 4)),
          b = z + round((r + 2) * sin(((k + 0.5) * PI) / 4))
        box(a - 1, y - 4, b - 1, 3, h - 3, 3, 23)
        box(a - 2, Y - 14, b - 2, 5, 5, 5, 22)
      }
      box(x - 1, Y + peak, z - 1, 3, 8, 3, 28)
      if (flag) banner(x, Y + peak + 6, z)
    }
    // Keep and curtain wall.
    box(-87, 98, -179, 94, 76, 74, 21)
    for (let j = 0; j < 39; j++)
      box(-91, 174 + j, -182 + j, 102, 1, 80 - j * 2, j % 7 ? 25 : 27)
    for (let x = -79; x < 5; x += 15) {
      box(x, 138, -105, 8, 25, 2, 24)
      box(x + 1, 140, -103, 6, 21, 1, 31)
      box(x + 3, 140, -102, 1, 22, 1, 25)
      box(x, 152, -102, 8, 1, 1, 25)
    }
    box(-112, 76, -83, 156, 67, 12, 21)
    for (let x = -112; x < 44; x += 8) box(x, 143, -83, 5, 6, 12, 22)
    for (let x = -111; x < 44; x += 18)
      if (abs(x) > 11) box(x, 74, -72, 4, 68, 4, 23)
    for (let x = -11; x <= 11; x++) put(x, -71, 93, 129 - abs(x), 0)
    for (let x = -11; x <= 11; x++)
      for (let z = -84; z <= -68; z++)
        put(x, z, 92, 125 - round(x * x * 0.08), 0)
    for (let z = -87; z <= -70; z++)
      for (let x = -10; x < 11; x++) put(x, z, 92, 116, 0)
    for (let args of [
      [-54, 104, -170, 24, 124],
      [-98, 90, -146, 16, 98],
      [21, 92, -148, 15, 95],
      [-112, 82, -76, 15, 76],
      [48, 84, -78, 16, 84],
      [-26, 88, -76, 12, 69],
      [25, 88, -76, 12, 69],
      [207, 64, -45, 18, 97],
      [-221, 71, 43, 16, 86],
    ])
      tower(...args)
    for (let x of [-26, 25])
      for (let i = -5; i <= 5; i++) {
        let a = x + i,
          b = 116 + abs(i)
        put(a, -60, b, 144, 29)
        put(a, -59, b, 144, abs(i) === 5 ? 28 : 30)
        put(a, -58, 132 - (5 - abs(i)), 133 + (5 - abs(i)), 28)
      }
    // Viaduct, stone railing, amber lanterns.
    for (let z = -85; z < 92; z++) {
      const d = abs(((z + 85) % 44) - 22),
        h = round(sqrt(max(0, 19 * 19 - d * d)))
      for (let x = -13; x <= 13; x++) {
        put(x, z, 86, 92, abs(x) > 10 ? 23 : 22)
        if (abs(x) < 10) put(x, z, 48 + h, 86, 23)
        if (abs(x) >= 11) put(x, z, 92, 96, 21)
      }
      if ((z + 85) % 22 === 0)
        for (let a of [-13, 12]) {
          box(a - 1, 89, z, 4, 11, 4, 23)
          box(a - 1, 100, z, 4, 1, 4, 28)
          box(a, 101, z + 1, 2, 5, 2, 31)
          box(a - 1, 106, z, 4, 1, 4, 24)
        }
    }
    for (let [x, z] of cottages) cottage(x, z)
    frontier({ L: 960, put, top, fill, noise, hash, box, tower, cottage })
    build({ L, put, top, fill, noise, hash, box, tower, banner })
    settle({
      L,
      put,
      top,
      fill,
      noise,
      hash,
      box,
      tower,
      banner,
      cottage,
      surface,
    })
    function cottage(x, z) {
      let y = round(top(x, z))
      box(x - 17, y - 15, z - 13, 35, 36, 27, 21)
      for (let k of [-14, 14]) {
        for (let j of [-17, -9, 0, 9, 17])
          box(x + j, y - 3, z + k, 2, 24, 2, 13)
        for (let j of [0, 10, 19]) box(x - 17, y + j, z + k, 36, 2, 2, 13)
        for (let j of [-13, -5, 5, 13])
          for (let l of [3, 13]) box(x + j - 2, y + l, z + k, 5, 5, 2, 31)
      }
      box(x - 3, y, z + 14, 7, 10, 2, 13)
      for (let j = 0; j <= 17; j++)
        box(x - 20, y + 21 + j, z - 17 + j, 41, 1, 35 - j * 2, j % 4 ? 17 : 18)
      box(x + 11, y + 23, z - 2, 5, 19, 5, 23)
      box(x + 10, y + 42, z - 3, 7, 2, 7, 13)
      for (let i = -16; i <= 16; i++)
        for (let j of [-18, 18])
          put(x + j, z + i, y + 21, y + 38 - abs(i), i % 6 === 0 ? 13 : 21)
    }
  }

  return { landscape, noise }
}
