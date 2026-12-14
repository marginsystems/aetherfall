// Units are 25 cm. All streets, gates, roof tiles, towers and trees
// become real editable columns before the first chunk is drawn.
export function buildRealms({
  L,
  put,
  top,
  fill,
  noise,
  hash,
  box,
  tower,
  banner,
}) {
  const { abs, round, floor, max, min, hypot, sin, cos, PI, sqrt } = Math,
    tau = 2 * PI
  const B = 1376
  function grove(x, z, c, n) {
    const y = top(x, z)
    if (y <= 64) return
    box(x - 2, y - 6, z - 2, 5, n + 14, 5, 13)
    for (let a = -n; a <= n; a++)
      for (let b = -n; b <= n; b++) {
        const rr = n * n - a * a - b * b
        if (rr < 0) continue
        const h = round(sqrt(rr) * 0.81 + hash(x + a, b + z) * 3)
        put(
          x + a,
          z + b,
          y + n + 4 - h,
          y + n + 7 + h,
          c + (h > n * 0.79 ? 1 : 0),
        )
      }
  }
  const trees = []
  for (let z = -L; z < L; z += 2)
    for (let x = -L; x < L; x += 2) {
      const X = abs(x),
        Z = abs(z),
        edge = max(X, Z)
      if (edge < 960) continue
      const rim = max(0, (edge - 1780) / 140),
        n = noise(x / 135, z / 135),
        l = noise(x / 33, z / 33)
      const city = max(abs(X - B), abs(Z - B)),
        s = min(1, max(0, (city - 371) / 89))
      const river = abs(min(X, Z) - 565 - 55 * sin(edge * 0.023))
      let h = round(
        65 + 62 * n + 13 * l + rim * (69 + 88 * n) - max(0, 65 - river * 0.61),
      )
      let c = h > 173 ? 35 : h > 143 ? 8 : h < 70 ? 9 : l > 0.6 ? 2 : 1
      if (x < -960 && Z < 500) c = h > 120 ? 44 : 35
      if (x > 960 && Z < 460) c = h < 68 ? 46 : 47
      if (edge < 1038) {
        const t = (edge - 960) / 78
        const border = top(min(959, max(-960, x)), min(959, max(-960, z)))
        h = round(h * t + border * (1 - t))
        if (h > 160) c = 8
      }
      if (city < 460) {
        h = round(88 + (h - 88) * s)
        if (!s) c = x > 0 && z > 0 ? 9 : x < 0 && z > 0 ? 35 : 1
      } else if (edge < 1780 && abs(edge - B) < 20) {
        h = 90
        c = 41
      }
      if (
        edge > 1008 &&
        city > 404 &&
        river > 110 &&
        abs(edge - B) > 39 &&
        hash(x, z) > 0.99915 &&
        h > 68 &&
        h < 147
      )
        trees.push([
          x,
          z,
          x < 0 && Z < 500 ? 43 : x > 0 && Z < 460 ? 17 : n > 0.6 ? 14 : 38,
          7 + round(8 * l),
        ])
      h = max(23, min(350, h))
      for (let a = 0; a < 2; a++)
        for (let b = 0; b < 2; b++) fill(x + a, z + b, h, c)
    }
  for (const args of trees) grove(...args)
  function lantern(x, z, y) {
    box(x - 1, y - 2, z - 1, 3, 16, 3, 24)
    box(x - 2, y + 13, z - 2, 5, 2, 5, 28)
    box(x - 2, y + 15, z - 2, 5, 6, 5, 31)
    box(x - 3, y + 21, z - 3, 7, 2, 7, 24)
    put(x, z, y + 23, y + 26, 28)
  }
  function orb(x, y, z, r, c) {
    for (let u = -r; u <= r; u++)
      for (let v = -r; v <= r; v++) {
        const d = r * r - u * u - v * v
        if (d < 0) continue
        const h = round(sqrt(d))
        put(x + u, z + v, y - h, y + h + 1, c)
      }
  }
  function core(x, z, y) {
    box(x - 6, y - 5, z - 6, 13, 9, 13, 24)
    for (let i = -5; i <= 5; i++)
      for (let j = -5; j <= 5; j++) {
        const k = abs(i) + abs(j)
        if (k <= 5) put(x + i, z + j, y + 4, y + 24 - k * 3, k < 2 ? 44 : 49)
      }
    put(x, z, y + 9, y + 10, 50)
  }
  // Guild halls with recesses, attic beams, projecting eaves and lit dormers.
  function house(x, z, w, d, f, roof, wall, style) {
    const y = 88,
      h = f * 15 + 5,
      r = y + h,
      trim = style === 2 ? 27 : 13
    box(x - w, 82, z - d, 2 * w + 1, r - 82, 2 * d + 1, wall)
    for (const side of [-1, 1]) {
      const face = z + side * (d + 1),
        g = x + side * (w + 1)
      for (let j = 0; j < f; j++) {
        const a = y + j * 15
        box(x - w - 1, a, face, 2 * w + 3, 2, 1, trim)
        box(g, a, z - d, 1, 2, d * 2 + 1, trim)
        for (let k = -w + 5; k < w - 2; k += 10) {
          const light = hash(k + x, a + face) > 0.24 ? 31 : 24
          box(x + k - 3, a + 4, face, 7, 8, 1, 24)
          box(x + k - 2, a + 5, face + side, 5, 6, 1, light)
          put(x + k, face + side, a + 5, a + 11, trim)
          box(x + k - 3, a + 3, face + side, 7, 1, 1, 28)
        }
        for (let l = -d + 5; l < d - 2; l += 10)
          box(g, a + 5, z + l - 2, 1, 7, 5, hash(g, l + a) > 0.3 ? 31 : 24)
      }
      for (let k = -w; k <= w; k += 10) put(x + k, face, y, r, trim)
      box(x - 3, y, face - 1, 7, 11, 3, 24)
      box(x - 5, y + 11, face - 2, 11, 2, 5, roof)
    }
    for (let j = -d - 3; j <= d + 3; j++) {
      const peak = d + 3 - abs(j),
        u = r + peak
      box(
        x - w - 3,
        u,
        z + j,
        w * 2 + 7,
        3,
        1,
        peak % 6 === 0 ? (style === 3 ? 28 : trim) : roof,
      )
      if (abs(j) <= d)
        for (const side of [-1, 1])
          put(x + side * w, z + j, r, u, abs(j) % 6 === 0 ? trim : wall)
    }
    box(x + w - 6, r - 5, z + 6, 5, d + 14, 5, 23)
    box(x + w - 7, r + d + 9, z + 5, 7, 2, 7, trim)
    // Projecting dormers with tiny mullions and copper flashing.
    for (const side of [-1, 1]) {
      for (const offset of w > 19 ? [-9, 8] : [0]) {
        const a = x + offset,
          b = z + side * (d + 2)
        box(a - 4, r + 2, b - (side > 0 ? 8 : 0), 9, 10, 9, trim)
        box(a - 2, r + 4, b, 5, 6, 1, 31)
        put(a, b, r + 4, r + 10, trim)
        box(a - 4, r + 3, b - 1, 9, 1, 3, 28)
        for (let i = -5; i <= 5; i++) {
          const h = 5 - abs(i)
          box(a + i, r + 11, b - (side > 0 ? 11 : 1), 1, h + 2, 13, roof)
          box(a + i, r + 12 + h, b - 1, 1, 1, 3, style === 2 ? 44 : 28)
        }
      }
      // Shutters and planter boxes below the upper floor.
      for (let k = -w + 5; k < w - 2; k += 10) {
        const b = z + side * (d + 3)
        box(x + k - 3, y + 17, b - 1, 7, 2, 3, 13)
        for (let j = -2; j <= 2; j++)
          put(
            x + k + j,
            b,
            y + 19,
            y + 21 + (j & 1),
            j % 2 ? 16 : style === 1 ? 19 : 36,
          )
      }
    }
    box(x - w - 2, r + d + 6, z, 2 * w + 5, 1, 1, 28)
    if (f >= 4) box(x - 4, r + d, z - 3, 9, 7, 7, 28)
  }
  function bastion(x, z, r, h, style) {
    const roof = [25, 29, 26, 45][style],
      wall = [21, 23, 44, 22][style]
    const Y = 88 + h
    for (let i = -r - 4; i <= r + 4; i++)
      for (let j = -r - 4; j <= r + 4; j++) {
        const distance = hypot(i, j)
        if (distance > r + 4) continue
        const X = x + i,
          Z = z + j
        if (distance <= r) put(X, Z, 64, Y, wall)
        if (distance < r + 2) {
          put(X, Z, 75, 98, 7)
          for (let a = 107; a < Y - 12; a += 31)
            put(X, Z, a, a + 3, style === 2 ? 49 : 23)
        }
        put(X, Z, Y - 6, Y + 1, 24)
        put(X, Z, Y + 1, Y + 4, 28)
        const t = distance / (r + 4)
        const h = round(
          style === 3
            ? r * 1.65 * sqrt(1 - t * t)
            : r * (style === 2 ? 2.85 : 2.14) * (1 - t ** 0.67),
        )
        const rib = min(abs(i), abs(j), abs(abs(i) - abs(j))) <= 1
        put(X, Z, Y + 4, Y + 6 + h, rib ? 28 : roof)
      }
    for (let j = 0; j < 12; j++) {
      let a = (tau * j) / 12,
        xx = x + round(r * cos(a)),
        zz = z + round(r * sin(a))
      for (let n = 118; n < Y - 18; n += 31) {
        box(xx - 3, n - 2, zz - 3, 7, 17, 7, 24)
        box(xx - 2, n, zz - 2, 5, 13, 5, 31)
        box(xx - 1, n + 13, zz - 1, 3, 3, 3, 31)
        box(xx - 3, n - 3, zz - 3, 7, 2, 7, 28)
      }
    }
    const peak =
      Y + round(r * (style === 3 ? 1.65 : style === 2 ? 2.85 : 2.14)) + 5
    orb(x, peak, z, 4, 28)
    if (peak < 354) banner(x, peak, z)
  }
  function city(cx, cz, style) {
    const roof = [25, 29, 26, 45][style],
      wall = [21, 23, 44, 22][style]
    for (let axis of [0, 1])
      for (let side of [-1, 1]) {
        const b = (u, v, w, h, d, y, c) =>
          axis
            ? box(cx + v, y, cz + u, d, h, w, c)
            : box(cx + u, y, cz + v, w, h, d, c)
        const edge = side * 350
        for (let k = -350; k < 350; k++) {
          const gate = abs(k) < 18
          b(k, edge - 5, 1, gate ? 13 : 58, 11, gate ? 120 : 75, wall)
          b(k, edge - 7, 1, 4, 15, 133, 24)
          if (k % 11 >= 0 ? k % 11 < 6 : (k + 352) % 11 < 6)
            b(k, edge - 6, 1, 6, 13, 137, 23)
          if (k % 15 === 0) b(k, edge - 7, 2, 8, 15, 112, 31)
        }
        for (let u of [-350, -184, -38, 38, 184]) {
          const x = cx + (axis ? edge : u),
            z = cz + (axis ? u : edge)
          bastion(
            x,
            z,
            abs(u) === 350 ? 21 : 15,
            abs(u) === 350 ? 92 : 67,
            style,
          )
        }
      }
    // Processional road, warehouses and an arcaded canal crossed by three bridges.
    box(cx - 20, 85, cz - 350, 41, 3, 701, 41)
    for (let j = -330; j <= 330; j += 60)
      box(cx - 334, 85, cz + j - 5, 668, 3, 11, 41)
    for (let u = -340; u <= 340; u++) {
      for (let v = -19; v <= 19; v++) {
        const x = cx + u,
          z = cz + 148 + v
        put(x, z, 74, 115, 0)
        put(x, z, 72, 78, 10)
        if (abs(v) >= 17) put(x, z, 72, 91, 23)
        if (abs(u) < 18 || abs(abs(u) - 210) < 15) put(x, z, 86, 90, 41)
      }
    }
    for (let side of [-1, 1]) {
      for (let j = -321; j <= 325; j += 40) {
        if (abs(j - 148) > 28) lantern(cx + side * 19, cz + j, 88)
        if (j % 3 === 0) core(cx + side * 29, cz + j, 88)
      }
      for (let j = 0; j < 11; j++)
        for (let k = 0; k < 5; k++) {
          const x = side * (54 + k * 60),
            z = -300 + j * 60
          if ((abs(x) < 176 && z <= 67) || abs(z - 148) < 38) continue
          const q = hash(cx + x, cz + z)
          if (q < 0.1) {
            grove(cx + x, cz + z, style === 2 ? 43 : 38, 17)
            continue
          }
          const f = 2 + floor(hash(x + cx, z + 61) * 3) + (abs(x) > 199 ? 1 : 0)
          house(
            cx + x,
            cz + z,
            17 + floor(q * 6),
            14 + floor(q * 5),
            f,
            q > 0.66 ? roof : q > 0.33 ? 17 : style === 2 ? 27 : 25,
            wall,
            style,
          )
          if (q > 0.7) lantern(cx + x + 22, cz + z + 20, 88)
        }
    }
    // Raised keep, monumental staircase, stained-glass nave, flying buttresses.
    const z = cz - 112
    box(cx - 143, 79, z - 128, 287, 46, 257, 23)
    box(cx - 145, 122, z - 130, 291, 5, 261, 28)
    for (let k = 0; k < 43; k++)
      box(
        cx - 23,
        86,
        z + 130 + k,
        47,
        41 - floor(k * 0.94),
        1,
        k % 5 ? 22 : 28,
      )
    box(cx - 77, 127, z - 87, 155, 92, 162, wall)
    for (let i = -79; i <= 79; i++) {
      const y = 219 + round((79 - abs(i)) * 0.73)
      box(cx + i, 219, z - 91, 1, y - 215, 170, abs(i) % 12 === 0 ? 28 : roof)
    }
    for (let side of [-1, 1]) {
      for (let u of [21, 45, 68]) {
        const X = cx + side * u
        box(X - 7, 131, z + 74, 15, 76, 6, 24)
        for (let j = -5; j <= 5; j++)
          put(X + j, z + 80, 139, 204 - abs(j) * 2, j % 4 ? 31 : 28)
        for (let j = 0; j < 4; j++)
          box(X - 6, 141 + j * 16, z + 80, 13, 2, 2, 28)
      }
      for (let u = -88; u < 80; u += 29) {
        for (let j = 0; j < 47; j++)
          box(cx + side * (78 + j) - 2, 201 - j * 2, z + u, 5, 14, 8, 23)
      }
      for (const v of [-103, 98])
        bastion(
          cx + side * 116,
          z + v,
          25,
          132 + floor(hash(cx + v, side) * 36),
          style,
        )
      bastion(cx + side * 63, z + 60, 20, 176, style)
    }
    bastion(cx, z - 41, 31, 174, style)
    box(cx - 12, 127, z + 74, 25, 48, 5, 24)
    for (let i = -12; i <= 12; i++) put(cx + i, z + 79, 171, 193 - abs(i), 28)
    // An open circular window with a sunburst of gold tracery.
    for (let x = -16; x <= 16; x++)
      for (let y = -16; y <= 16; y++) {
        const d = hypot(x, y)
        if (d <= 16)
          put(
            cx + x,
            z + 81,
            204 + y,
            205 + y,
            d > 14 || d < 4 || abs(sin(6 * Math.atan2(y, x))) < 0.2 ? 28 : 49,
          )
      }
    // The old keep is the foundation of each city's different skyline.
    for (let side of [-1, 1]) {
      for (let j = 0; j < 5; j++) {
        const X = cx + side * (38 + 22 * j)
        box(X - 3, 87, z + 128, 7, 52, 7, 22)
        box(X - 4, 133, z + 127, 9, 4, 9, 28)
        box(X - 2, 101, z + 135, 5, 19, 1, 31)
        if (j % 2) banner(X, 137, z + 130)
      }
      for (let X of [29, 93]) {
        for (let a = 0; a < 7; a++)
          box(cx + side * X - 3, 128 + a * 14, z + 86, 7, 5, 4, 28)
      }
      for (let a = 0; a < 5; a++) {
        const X = cx + side * (42 + a * 60)
        if (style !== 3)
          grove(X, cz + 82, style === 2 ? 43 : 14, 11 + (a % 3) * 3)
        if (style < 2) {
          const Z = cz + 180
          box(X - 16, 88, Z - 7, 33, 6, 14, 13)
          for (let u of [-14, 14]) box(X + u - 1, 88, Z - 6, 3, 18, 3, 13)
          for (let u = -16; u <= 16; u++)
            box(
              X + u,
              104,
              Z - 9,
              1,
              3,
              19,
              floor((u + 16) / 5) % 2 ? 37 : style ? 17 : 26,
            )
          for (let u = -12; u <= 12; u += 6)
            orb(X + u, 95, Z + 4, 3, u % 4 ? 19 : 30)
        }
      }
      for (let j = 0; j < 6; j++) {
        const Z = cz + 77 + j * 42
        lantern(cx + side * 25, Z, 88)
        if (j > 1 && style !== 3) grove(cx + side * 29, Z + 16, 14, 10)
      }
    }
    if (style === 0) {
      // Highcourt's rose window, golden clock and two flanking bell towers.
      for (let side of [-1, 1]) {
        tower(cx + side * 40, 126, z + 106, 12, 84)
        tower(cx + side * 149, 88, z + 24, 18, 145)
        for (let j = 0; j < 4; j++)
          tower(
            cx + side * (170 + j * 47),
            88,
            cz - 274,
            14,
            122 + 23 * (j % 3),
          )
        for (let j = 0; j < 3; j++)
          lantern(cx + side * 20, cz + 19 + j * 13, 120 - j * 12)
      }
      for (let u = -59; u <= 59; u++) {
        const h = 266 - round(abs(u) * 0.76)
        box(cx + u, h, z + 81, 1, 4, 7, 28)
        if (abs(u) % 10 === 0) put(cx + u, z + 83, 215, h, 27)
      }
      for (let u = -21; u <= 21; u++)
        for (let j = -21; j <= 21; j++) {
          const r = hypot(u, j),
            a = Math.atan2(j, u)
          if (r < 21)
            box(
              cx + u,
              222 + j,
              z + 83,
              1,
              1,
              4,
              r > 19 || abs(sin(8 * a)) < 0.23 || r < 4 ? 28 : r < 14 ? 49 : 31,
            )
        }
      // A stepped fountain occupies the lower square.
      for (let r of [30, 19, 9]) {
        const h = r === 30 ? 93 : r === 19 ? 100 : 108
        for (let u = -r; u <= r; u++)
          for (let v = -r; v <= r; v++) {
            const d = hypot(u, v)
            if (d <= r) put(cx + u, cz + 94 + v, 86, h, d > r - 2 ? 28 : 11)
          }
      }
      core(cx, cz + 94, 108)
    } else if (style === 1) {
      // Five ascending red tile roofs and monumental banners.
      for (let j = 0; j < 5; j++) {
        const r = 78 - j * 10,
          Y = 157 + 35 * j
        box(cx - r, Y, z - r, r * 2, 34, r * 2, 23)
        for (let u = -r; u < r; u += 9) box(cx + u, Y + 2, z + r, 5, 17, 3, 31)
        for (let u = -r - 11; u <= r + 11; u++)
          for (let v = -r - 11; v <= r + 11; v++) {
            const d = max(abs(u), abs(v)),
              e = min(abs(u), abs(v)) / (r + 11)
            const h = Y + 19 + round(13 * (1 - d / (r + 11)) + e ** 4 * 14)
            put(cx + u, z + v, h - 3, h + 1, d > r + 7 ? 28 : 17)
          }
      }
      for (let s of [-1, 1]) {
        for (let j = 0; j < 4; j++) {
          const X = cx + s * (73 + j * 50),
            Z = cz + 54
          box(X - 3, 83, Z - 3, 7, 97, 7, 24)
          box(X - 15, 172, Z - 4, 31, 4, 9, 28)
          for (let u = -11; u <= 11; u++)
            put(
              X + u,
              Z + 5,
              111 + abs(u),
              173,
              abs(u) < 2 || abs(u) > 9 ? 28 : 29,
            )
        }
        for (let X of [-220, 220]) bastion(cx + X, cz + 63 * s, 27, 144, 1)
      }
    } else if (style === 2) {
      // Starfall's glowing ice arch and fields of crystal needles.
      for (let x = -185; x <= 185; x++) {
        const y = round(103 + sqrt(185 * 185 - x * x))
        if (abs(x) > 165) box(cx + x, 86, cz + 43, 1, y - 86, 10, 43)
        box(cx + x, y - 14, cz + 43, 1, 14, 12, 44)
        box(cx + x, y - 11, cz + 55, 1, 4, 2, 49)
        if (x % 14 === 0) box(cx + x, y - 26, cz + 46, 3, 21, 6, 49)
      }
      for (let k = 0; k < 22; k++) {
        const X = cx + (k % 2 ? 1 : -1) * (110 + round(hash(k, cx) * 196)),
          Z = cz + round(250 * hash(22, k)) - 120
        const h = 60 + round(hash(k, 63) * 150)
        for (let i = -13; i <= 13; i++)
          for (let j = -13; j <= 13; j++) {
            const d = abs(i) + abs(j)
            if (d < 14)
              put(
                X + i,
                Z + j,
                83,
                88 + h - round(d * h * 0.048),
                d < 3 ? 49 : d < 10 ? 44 : 43,
              )
          }
      }
    } else {
      // Sunport's harbour. The cargo hulls stand on keels in the tidal basin.
      for (let u = -328; u <= 328; u++)
        for (let v = 77; v < 222; v++) {
          put(cx + u, cz + v, 69, 268, 0)
          put(cx + u, cz + v, 68, 81, 11)
          if (abs(u) < 15) put(cx + u, cz + v, 80, 92, 41)
        }
      for (let s of [-1, 1])
        for (let j = 0; j < 3; j++) {
          const X = cx + s * (81 + 98 * j),
            Z = cz + 140 + round(21 * sin(j * 2))
          for (let v = -53; v <= 53; v++) {
            const r = round(17 * (1 - (v / 54) ** 2))
            box(X - r, 73, Z + v, r * 2 + 1, 18, 1, 13)
            box(X - r, 91, Z + v, r * 2 + 1, 3, 1, 28)
          }
          for (let v of [-24, 14]) {
            box(X - 1, 92, Z + v, 3, 72, 3, 13)
            for (let u = -25; u <= 25; u++) {
              const a = round(7 * cos(u * 0.06))
              box(
                X + u,
                105 + round(abs(u) / 3),
                Z + v + a,
                1,
                46 - round(abs(u) / 3),
                2,
                abs(u) < 4 || abs(u) > 22 ? 29 : 37,
              )
            }
            box(X - 26, 149, Z + v, 53, 3, 9, 13)
            banner(X, 160, Z + v)
          }
        }
      orb(cx, 255, z, 63, 28)
      orb(cx, 317, z, 9, 49)
      for (let s of [-1, 1]) bastion(cx + s * 145, cz + 244, 19, 130, 3)
    }
  }
  for (let i = 0; i < 4; i++)
    city((i % 2 ? 1 : -1) * B, (i > 1 ? 1 : -1) * B, i)
  // Aqueducts carry the four outer roads over the mountain rivers.
  for (let j of [-1, 1])
    for (let axis of [0, 1]) {
      const beam = (x, z, w, d, y, h, c) =>
        axis
          ? box(j * B + z, y, x, d, h, w, c)
          : box(x, y, j * B + z, w, h, d, c)
      for (let x = -998; x < 1000; x++) {
        const k = abs(((x + 1024) % 64) - 32)
        const a = k > 27 ? 32 : round(101 - sqrt(27 * 27 - k * k))
        beam(x, -9, 1, 19, a, 110 - a, 23)
        beam(x, -12, 1, 25, 110, 5, 41)
        for (let s of [-1, 1]) beam(x, s * 11, 1, 2, 115, x % 8 ? 4 : 7, 28)
      }
      for (let x = -960; x <= 960; x += 64)
        lantern(axis ? j * B : x, axis ? x : j * B, 115)
    }
  // Four different monuments on the cardinal roads.
  for (let k = 0; k < 128; k++) {
    const a = (tau * k) / 128,
      x = round(cos(a) * 190),
      z = -B + round(sin(a) * 152)
    for (let j = 0; j < 5; j++)
      box(x - 6, 63, z - 6 - j, 13, 50 + j * 5, 13, 22)
    if (k % 3 === 0) bastion(x, z, 11, 69, 1)
    else box(x - 7, 146, z - 7, 15, 7, 15, 28)
  }
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) {
      const x = -B + i * 85,
        z = j * 78
      bastion(x, z, 23, 175 - 22 * (abs(i) + abs(j)), 2)
      if (abs(i) + abs(j) === 2) core(x + 31, z, 105)
    }
  for (let i = -2; i <= 2; i++)
    for (let j = -1; j <= 1; j++) {
      const x = B + i * 87,
        z = j * 102,
        h = 143 + floor(96 * hash(i, j))
      for (let a = -27; a <= 27; a++)
        for (let b = -27; b <= 27; b++) {
          const r = hypot(a, b)
          if (r < 26)
            put(x + a, z + b, 54, r < 16 ? h - 3 : h, r < 16 ? 46 : 47)
          if (r < 27)
            for (let u = 104; u < h; u += 24) put(x + a, z + b, u, u + 3, 17)
        }
      core(x + 31, z + 22, 104)
    }
  for (let k = 0; k < 17; k++) {
    const x = round(sin(k * 4.1) * 122),
      z = B + round(cos(k * 4.1) * 122)
    box(x - 15, 50, z - 15, 31, 116, 31, 13)
    orb(x, 177, z, 39, k % 2 ? 38 : 14)
  }
  box(-42, 50, B - 42, 85, 166, 85, 13)
  for (let j = 0; j < 11; j++) {
    const a = j * 2.4,
      x = round(58 * cos(a)),
      z = B + round(58 * sin(a))
    box(x - 17, 156, z - 17, 35, 92, 35, 13)
    orb(x, 253 + (j % 3) * 16, z, 58, j % 2 ? 38 : 16)
  }
  orb(0, 294, B, 61, 15)
}
