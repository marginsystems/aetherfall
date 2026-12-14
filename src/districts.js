// Survey coordinates use quarter metres, with the worker carving at 8 voxels/m.
// Nothing here is a prop mesh. Every wall, sail, crop and branch can collapse.
export function settle({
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
}) {
  const { abs, round, floor, max, min, sqrt, hypot, cos, sin, PI } = Math,
    tau = 2 * PI
  const pair = [-1, 1]
  const pick = (x, z, n) => floor(hash(x, z) * n)
  const block = (x, y, z, r, h, c) =>
    box(x - r, y, z - r, 2 * r + 1, h, 2 * r + 1, c)
  function pad(x, z, rx, rz, y, c) {
    for (let a = -rx; a <= rx; a++)
      for (let b = -rz; b <= rz; b++) {
        let X = x + a,
          Z = z + b,
          H = top(X, Z)
        if (H > y) put(X, Z, y, H, 0)
        put(X, Z, min(H, y - 2), y, c)
      }
  }
  function orb(x, y, z, r, ry, c, accent) {
    for (let a = -r; a <= r; a++)
      for (let b = -r; b <= r; b++) {
        const p = 1 - (a * a + b * b) / (r * r)
        if (p < 0) continue
        const h = round(ry * sqrt(p))
        put(x + a, z + b, y - h, y + h + 1, c)
        if (accent && p > 0.2) put(x + a, z + b, y + h - 1, y + h + 1, accent)
      }
  }
  function disc(x, y, z, r, h, c, trim = c) {
    for (let a = -r; a <= r; a++)
      for (let b = -r; b <= r; b++) {
        const d = a * a + b * b
        if (d <= r * r) put(x + a, z + b, y, y + h, d > (r - 2) ** 2 ? trim : c)
      }
  }
  // Thick diagonal lines share faces even around a bend.
  function beam(x, y, z, X, Y, Z, r, c) {
    const steps = max(1, abs(X - x), abs(Z - z), abs(Y - y))
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      block(
        round(x + (X - x) * t),
        round(y + (Y - y) * t) - r,
        round(z + (Z - z) * t),
        r,
        r * 2 + 1,
        c,
      )
    }
  }
  function lamp(x, y, z, h = 16) {
    block(x, y - 4, z, 2, 7, 24)
    block(x, y + 3, z, 1, h - 2, 13)
    block(x, y + h, z, 2, 1, 28)
    block(x, y + h + 1, z, 1, 5, 31)
    block(x, y + h + 6, z, 2, 2, 24)
    put(x, z, y + h + 8, y + h + 10, 28)
  }
  function tent(x, y, z, c) {
    for (const s of pair)
      for (const t of pair) block(x + s * 12, y - 4, z + t * 8, 1, 21, 13)
    box(x - 13, y, z - 7, 27, 5, 15, 13)
    box(x - 14, y + 5, z - 8, 29, 1, 17, 41)
    for (let j = -11; j <= 11; j++) {
      const h = y + 15 + round((11 - abs(j)) * 0.48)
      for (let k = -15; k <= 15; k++) {
        const stripe = floor((k + 15) / 4) % 2
        put(
          x + k,
          z + j,
          h - (abs(j) === 11 ? 3 + (k & 1) : 0),
          h + 2,
          stripe ? 37 : c,
        )
      }
    }
    box(x - 16, y + 22, z, 33, 1, 1, 28)
    for (let i = 0; i < 5; i++) {
      const a = x + i * 5 - 10
      box(a - 2, y + 6, z, 5, 2, 6, 13)
      orb(a, y + 8, z + 3, 2, 2, [30, 20, 16, 36, 19][i])
    }
  }
  // Clustered, translucent-looking hats and branching phosphor stems.
  function cap(x, y, z, r, h, c) {
    const s = hash(x, z) < 0.5 ? 1 : -1,
      drift = round(r * 0.31) * s
    beam(x, y - 3, z, x + drift, y + h, z, max(1, round(0.16 * r)), 37)
    const a = x + drift
    for (let i = -r; i <= r; i++)
      for (let j = -r; j <= r; j++) {
        const t = hypot(i, j) / r
        if (t > 1) continue
        const edge = y + h + round((1 - t * t) * r * 0.55)
        const ang = Math.atan2(i, j)
        put(a + i, z + j, y + h - 2, edge, cos(ang * 14) > 0.36 ? 43 : 34)
        put(a + i, z + j, edge, edge + 3, t > 0.91 ? 49 : c)
        if (t < 0.84 && hash(floor((a + i) / 3), floor((z + j) / 3)) < 0.095)
          put(a + i, z + j, edge + 2, edge + 4, 37)
      }
  }
  function pine(x, y, z, h, snow) {
    const radius = round(h * 0.26)
    block(x, y - 5, z, 1, h + 6, 13)
    for (let i = -radius; i <= radius; i++)
      for (let j = -radius; j <= radius; j++) {
        const d = sqrt(i * i + j * j) + hash(x + i, z + j) * 1.65
        for (let l = 0; l < 3; l++) {
          const width = radius * (1 - l * 0.228)
          if (d > width) continue
          const p = y + round(h * (0.22 + 0.233 * l) + d * 0.15)
          const v = round(h * 0.405 * (1 - d / width)) + 2
          put(x + i, z + j, p, p + v, 14 + l)
          if (snow) put(x + i, z + j, p + v - 2, p + v + 1, 35)
        }
      }
  }
  function blossom(x, y, z, h, c) {
    block(x, y - 4, z, 2, h, 13)
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4 + x,
        r = j ? round(h * 0.29) : 0,
        dx = round(cos(a) * r),
        dz = round(sin(a) * r)
      const end = y + h - (j ? round(h * 0.19) + pick(j, x, 5) : 0)
      beam(x, y + floor(h * 0.43), z, x + dx, end, z + dz, 1, 13)
      const size = round(h * (j ? 0.256 : 0.334))
      orb(
        x + dx,
        end,
        z + dz,
        size,
        round(size * 0.72),
        c,
        c === 36 ? 37 : c === 17 ? 19 : 40,
      )
    }
  }
  // Flour mills. Stone bases, timber galleries, red copper conical caps,
  // four diagonal lattice sails with brass hubs and narrow leading edges.
  function mill(x, z, y, roof) {
    pad(x, z, 26, 26, y, 41)
    for (let a = -21; a <= 21; a++)
      for (let b = -21; b <= 21; b++) {
        const d = hypot(a, b)
        if (d > 21) continue
        if (d <= 16) {
          const h = round(min(66, 12 + (16 - d) * 12))
          put(x + a, z + b, y, y + h, 21)
          put(x + a, z + b, y, y + 9, 23)
        }
        if (d <= 20) {
          const h = round(27 * (1 - d / 20))
          put(
            x + a,
            z + b,
            y + 64,
            y + 68 + h,
            abs(a) < 1 || abs(b) < 1 ? 28 : roof,
          )
        }
      }
    disc(x, y + 32, z, 20, 3, 13, 28)
    disc(x, y + 62, z, 16, 3, 24, 28)
    for (let j = 0; j < 12; j++) {
      const a = (j * tau) / 12,
        dx = round(18 * cos(a)),
        dz = round(18 * sin(a))
      block(x + dx, y + 35, z + dz, 1, 7, 13)
      block(x + round(12 * cos(a)), y + 45, z + round(12 * sin(a)), 1, 8, 31)
    }
    for (let s of pair)
      for (let t of pair) {
        beam(
          x + s * 9,
          y + 14,
          z + t * 9,
          x + s * 14,
          y + 32,
          z + t * 14,
          1,
          13,
        )
      }
    box(x - 4, y, z + 13, 9, 15, 4, 13)
    box(x - 2, y + 60, z, 5, 6, 27, 13)
    const tilt = 0.55 + hash(x, z) * 0.53
    for (let k = 0; k < 4; k++) {
      const a = (k * PI) / 2 + tilt,
        dx = cos(a),
        dy = sin(a)
      for (let u = 1; u <= 47; u++)
        for (let v = -1; v <= (u < 10 ? 1 : 9); v++) {
          const X = x + round(u * dx - v * dy),
            Y = y + 62 + round(u * dy + v * dx)
          box(
            X,
            Y,
            z + 24,
            2,
            2,
            2,
            v <= 1 || v === 9 || u % 9 === 0 ? 13 : u > 41 ? roof : 37,
          )
        }
    }
    orb(x, y + 62, z + 26, 5, 5, 28)
    orb(x, y + 62, z + 30, 3, 3, 31)
    banner(x, y + 93, z)
  }
  function field(x, z, y, kind) {
    pad(x, z, 32, 26, y, 4)
    for (let j = -24; j <= 24; j += 6) {
      for (let a = -29; a <= 29; a += 3) {
        const h = 2 + pick(x + a, z + j, 4)
        box(x + a, y, z + j, 3, h, 3, 38)
        box(x + a, y + h, z + j, 3, 2, 3, [19, 36, 45, 20, 18][kind])
      }
    }
    for (const s of pair) {
      for (let j = -32; j <= 32; j += 8)
        block(x + j, y - 1, z + s * 26, 1, 7, 13)
      for (const h of [2, 4]) box(x - 32, y + h, z + s * 26, 65, 1, 1, 41)
    }
  }
  function village(x, z, n, style) {
    const y = round(min(141, max(82, top(x, z))))
    // Paths climb the hillside in terraces lined by cottages, stands and fences.
    for (let i = -n; i <= n; i++)
      for (const s of pair) {
        const X = x + i * 61,
          Z = z + s * 36,
          Y = y + 2 * i
        pad(X, Z, 30, 37, Y, style === 2 ? 35 : 1)
        box(X - 30, Y - 2, z - 9, 61, 2, 19, 41)
        box(X - 30, Y - 1, z + s * 8, 61, 1, 1, 23)
        if (i === 0 && s === -1) mill(X, Z - 14, Y, style === 2 ? 25 : 17)
        else if ((i + s + style + 12) % 4 === 0)
          tent(X, Y, Z, style === 2 ? 26 : 29)
        else cottage(X, Z)
        if (s > 0 && (i + n) % 2 === 0 && !(abs(x) > 990 && z < -1800))
          field(X, Z + 73, Y - 3, pick(x, i, 5))
        lamp(X - 23, Y, z + s * 11)
        if (s < 0 && i !== 0)
          blossom(X + 22, Y, Z - 20, 24, style === 2 ? 36 : 38)
      }
  }
  // Moor a ribbed dirigible to a timber gantry. The ropes are structural.
  function airship(x, z, y, c) {
    block(x, 64, z, 3, y - 62, 13)
    block(x, y - 6, z, 5, 3, 28)
    box(x - 21, y, z - 9, 43, 8, 19, 13)
    box(x - 23, y + 7, z - 10, 47, 2, 21, 28)
    for (let s of pair) {
      for (let i = -18; i <= 18; i += 9)
        box(x + i - 2, y + 2, z + s * 10, 5, 4, 1, 31)
      for (let t of pair)
        beam(
          x + s * 16,
          y + 7,
          z + t * 7,
          x + s * 29,
          y + 45,
          z + t * 15,
          1,
          13,
        )
    }
    for (let i = -54; i <= 54; i++)
      for (let j = -25; j <= 25; j++) {
        const d = 1 - (i / 54) ** 2 - (j / 25) ** 2
        if (d < 0) continue
        const h = round(26 * sqrt(d)),
          rib = abs(i) % 16 < 2
        const skin = rib ? 28 : abs(i) > 45 ? 24 : c
        put(x + i, z + j, y + 52 - h, y + 53 + h, skin)
        if (h > 2 && !rib)
          put(x + i, z + j, y + 49, y + 55, abs(i) < 22 ? 37 : 31)
      }
    for (let u = 0; u < 22; u++)
      box(x - 49 - u, y + 43 - u, z - 1, 1, 18 + 2 * u, 3, u > 18 ? 28 : c)
    for (const s of pair) block(x + s * 22, y + 10, z, 2, 6, 31)
  }
  function mountain(x, z, type) {
    // Feather the edge of the district into the old relief.
    for (let i = -210; i <= 210; i++)
      for (let j = -181; j <= 184; j++) {
        const t = min(1, max(0, (max(abs(i), abs(j) * 1.14) - 144) / 65))
        if (t >= 1) continue
        const y = round(101 + (top(x + i, z + j) - 101) * t)
        fill(
          x + i,
          z + j,
          y,
          type === 0 ? 2 : type === 1 ? 9 : type === 2 ? 3 : 1,
        )
      }
  }

  function orrery(x, z) {
    // An equatorial observatory. Concentric enamel floors, vaulted entry,
    // inclined armillary rings and a suspended star on a shaft of light.
    for (let r = 96; r > 24; r -= 12)
      disc(x, 101 + 96 - r, z, r, 12, 24, r % 24 ? 23 : 28)
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16,
        X = x + round(cos(a) * 83),
        Z = z + round(sin(a) * 83)
      const h = 36 + 19 * (i % 2)
      disc(X, 113, Z, 8, h, 21, 23)
      disc(X, 113 + h, Z, 10, 4, 24, 28)
      orb(X, 123 + h, Z, 6, 7, i % 2 ? 49 : 31)
      if (i % 4 === 0)
        tower(x + round(134 * cos(a)), 101, z + round(134 * sin(a)), 14, 83)
    }
    for (let j = 0; j < 3; j++) {
      const r = 76 - 11 * j
      for (let k = 0; k < 420; k++) {
        const a = (k * tau) / 420,
          u = r * cos(a),
          v = r * sin(a)
        const X = x + round(u * cos(j * 1.13) - v * 0.21 * sin(j * 1.13)),
          Z = z + round(u * sin(j * 1.13) + v * 0.21 * cos(j * 1.13))
        block(X, 235 + round(v) - 2, Z, 2, 5, k % 35 < 5 ? 49 : 28)
        if (k % 70 === 0) orb(X, 235 + round(v), Z, 5, 5, 31)
      }
    }
    block(x, 166, z, 3, 99, 49)
    orb(x, 235, z, 22, 22, 31)
    for (let j = 0; j < 3; j++) {
      const a = j * 1.13
      beam(
        x,
        235,
        z,
        x + round((76 - j * 11) * cos(a)),
        235,
        z + round((76 - j * 11) * sin(a)),
        1,
        28,
      )
    }
    for (let i = 0; i < 90; i++)
      box(
        x - 16,
        101,
        z + 36 + i,
        33,
        1 + floor((89 - i) * 0.72),
        1,
        i % 7 ? 21 : 28,
      )
  }
  function temple(x, z) {
    for (let k = 0; k < 9; k++) {
      const r = 106 - k * 9,
        Y = 101 + k * 12
      block(x, Y, z, r, 10, k % 3 ? 22 : 23)
      block(x, Y + 10, z, r + 2, 2, k % 2 ? 28 : 45)
      for (let j = -r + 4; j < r; j += 11) box(x + j, Y + 1, z + r, 5, 7, 2, 24)
    }
    for (let j = 0; j < 118; j++) {
      const h = 109 - round(j * 0.91)
      box(x - 15, 101, z + 23 + j, 31, h, 1, j % 6 ? 21 : 28)
      for (const s of pair) box(x + s * 15, 101, z + 23 + j, 3, h + 5, 1, 45)
    }
    for (const s of pair)
      for (const t of pair) {
        const X = x + s * 21,
          Z = z + t * 21
        block(X, 208, Z, 4, 35, 23)
        block(X, 237, Z, 6, 5, 28)
        tower(x + 120 * s, 101, z + 91 * t, 13, 94)
      }
    block(x, 242, z, 30, 7, 28)
    for (let i = 0; i < 6; i++)
      block(x, 249 + i * 5, z, 29 - 5 * i, 5, i % 2 ? 45 : 24)
    orb(x, 283, z, 7, 7, 49)
    for (const s of pair)
      for (let j = 0; j < 4; j++) {
        const X = x + s * (44 + j * 21)
        block(X, 101, z + 123, 5, 41 + j * 7, 24)
        block(X, 141 + j * 7, z + 123, 6, 3, 28)
        orb(X, 149 + j * 7, z + 123, 5, 6, 31)
      }
  }
  const B = 688
  for (let s of pair)
    for (let t of pair)
      mountain(s * B, t * B, (s > 0 ? 1 : 0) + (t > 0 ? 2 : 0))
  orrery(-B, -B)
  temple(B, -B)
  for (const s of pair) {
    for (let j = -2; j <= 2; j++)
      field(-B + j * 75, B + s * 97, 101, pick(j, s, 5))
    mill(-B + s * 104, B - 6, 101, s < 0 ? 26 : 17)
    cottage(-B + s * 45, B - 26)
    tent(-B + s * 27, 101, B + 32, s > 0 ? 17 : 45)
  }
  airship(-B, B - 108, 192, 29)
  // An enchanted grove surrounds a shrine and lantern bazaar.
  for (let i = 0; i < 32; i++) {
    const a = (tau * i) / 32,
      d = 92 + (i % 3) * 28
    const x = B + round(cos(a) * d),
      z = B + round(sin(a) * d * 0.88)
    cap(
      x,
      101,
      z,
      13 + pick(x, z, 13),
      21 + pick(z, x, 49),
      [34, 36, 27][i % 3],
    )
  }
  for (let k = 0; k < 4; k++) disc(B, 101 + k * 6, B, 66 - k * 12, 6, 24, 49)
  for (const s of pair) {
    for (let i = -1; i < 2; i++) tent(B + s * 50, 111, B + i * 32, 45)
    cap(B + s * 42, 114, B - 36, 25, 82, 36)
  }
  cap(B, 125, B, 47, 124, 34)
  for (let j = 0; j < 14; j++) {
    const a = (tau * j) / 14
    lamp(B + round(cos(a) * 28), 122, B + round(sin(a) * 28), 15)
  }
  // Inhabited belt between the river gorges. Alternate cultivated terraces,
  // shrine outposts and forest glades along each cardinal passage.
  for (const s of pair) {
    for (const t of pair) {
      village(s * 303, t * 1175, 2, t > 0 ? 0 : 1)
      village(s * 1052, t * 373, 2, s < 0 ? 2 : 1)
      village(s * 912, t * 1596, 1, 0)
      village(s * 1615, t * 836, 2, s < 0 ? 2 : 1)
      village(s * 403, t * 436, 1, 0)
      for (const [x, z] of [
        [s * 765, t * 1240],
        [s * 1480, t * 340],
        [s * 354, t * 1609],
        [s * 1213, t * 864],
      ]) {
        const y = min(160, max(85, top(x, z)))
        pad(x, z, 43, 40, y, 23)
        tower(x, y, z, 18, 60 + pick(x, z, 63))
        for (const dx of pair) {
          tent(x + dx * 30, y, z + 21, dx === s ? 26 : 29)
          lamp(x + dx * 35, y, z - 28, 20)
        }
      }
    }
    airship(s * 242, -1390, 177, s > 0 ? 45 : 29)
    airship(1525, s * 235, 159, 17)
  }
  // Lantern markets and the royal gardens under the four great keeps.
  for (let style = 0; style < 4; style++) {
    const x = style % 2 ? 1376 : -1376,
      z = style >= 2 ? 1376 : -1376
    const roof = [25, 29, 26, 45][style],
      fruit = [36, 17, 36, 38][style]
    // Pairs of lodges frame each city and make the arrival view legible.
    for (const s of pair) {
      for (const t of pair) {
        const X = x + s * 233,
          Z = z + (t > 0 ? 449 : -486)
        village(X, Z, 1, style)
      }
      for (let i = 0; i < 5; i++) {
        const X = x + s * (59 + i * 61)
        if (style !== 3) {
          tent(X, 88, z + 110, i % 2 ? roof : 29)
          if (i !== 3) lamp(X + s * 20, 88, z + 121)
        }
        if (i < 2) {
          for (let j = 0; j < 3; j++) {
            const Z = z - 282 + j * 28
            if (j === 2) continue
            tent(X, 88, Z, j ? 17 : roof)
          }
        }
      }
      // Parterres of clipped hedging, blossoms, sunken pools and bench seats.
      for (let k = 0; k < 3; k++) {
        const X = x + s * (61 + k * 42),
          Z = z + 45
        box(X - 18, 86, Z - 17, 37, 3, 35, 41)
        for (const u of pair) {
          box(X - 17, 89, Z + u * 15, 35, 5, 3, 15)
          box(X + u * 16, 89, Z - 15, 3, 5, 31, 16)
          for (let a = -13; a <= 13; a += 4)
            block(X + a, 94, Z + u * 15, 1, 2, k % 2 ? 36 : 20)
        }
        if (k === 1) {
          disc(X, 89, Z, 13, 4, 11, 28)
          disc(X, 93, Z, 5, 10, 11, 21)
          orb(X, 105, Z, 4, 4, 49)
        } else blossom(X, 89, Z, 31 + k * 6, fruit)
      }
      for (let j = 0; j < 4; j++) {
        const Z = z + 239 + j * 24
        if (j % 2 === 0) tent(x + s * 24, 88, Z, j ? roof : 29)
        else blossom(x + s * 24, 88, Z, 28, fruit)
      }
      // Watch spires flanking the canal and a mooring yard beyond the walls.
      if (style !== 3) {
        tower(x + s * 148, 88, z + 109, 11, 63)
        tower(x + s * 311, 88, z + 113, 12, 82)
      }
      if (style !== 2)
        airship(x + s * 229, z - 204, 185 + s * 19, s < 0 ? roof : 29)
    }
    // Lantern strings sag from one street post to the other.
    for (const v of [71, 209, 276, 317]) {
      if (style === 3 && v === 209) continue
      for (const s of pair) lamp(x + s * 37, 88, z + v, 33)
      for (let i = -37; i <= 37; i++) {
        const h = 115 + round((i * i) / 145)
        put(x + i, z + v, h, h + 2, 13)
        if (i % 7 === 0) {
          put(x + i, z + v, h - 5, h, 28)
          block(x + i, h - 6, z + v, 1, 4, (i + 35) % 14 ? 31 : 30)
        }
      }
    }
  }

  // Elderwood's crown is a village. Split-level galleries follow the trunk,
  // with cabins above the leaves and bridges running from branch to branch.
  for (let j = 0; j < 10; j++) {
    const a = (tau * j) / 10,
      x = round(141 * cos(a)),
      z = 1376 + round(141 * sin(a)),
      y = 184 + (j % 3) * 20
    const b = (tau * (j + 1)) / 10,
      X = round(141 * cos(b)),
      Z = 1376 + round(141 * sin(b)),
      Y = 184 + (((j + 1) % 10) % 3) * 20
    beam(round(0.55 * x), 139, 1376 + round(0.55 * (z - 1376)), x, y, z, 4, 13)
    for (let i = 0; i <= 88; i++) {
      const t = i / 88,
        h = round(y + (Y - y) * t - 8 * sin(t * PI)),
        p = round(x + t * (X - x)),
        q = round(z + t * (Z - z))
      block(p, h - 4, q, 5, 4, 41)
      if (i % 12 === 0) lamp(p + round(4 * cos(a)), h, q + round(4 * sin(a)), 7)
    }
    disc(x, y - 5, z, 29, 6, 13, 28)
    pad(x, z, 19, 16, y + 1, 41)
    cottage(x, z)
    cap(x - 17, y, z + 20, 10, 21, j % 2 ? 34 : 36)
  }
  for (let i = 0; i < 41; i++) {
    const a = (tau * i) / 41,
      h = 214 + (i % 5) * 19,
      x = round(cos(a) * 84),
      z = 1376 + round(sin(a) * 84)
    beam(x, h, z, round(112 * cos(a)), h - 4, 1376 + round(112 * sin(a)), 3, 13)
    orb(
      round(115 * cos(a)),
      h,
      1376 + round(115 * sin(a)),
      19,
      16,
      i % 4 === 0 ? 36 : 16,
      i % 4 === 0 ? 37 : 40,
    )
    const v = round(129 * cos(a)),
      w = 1376 + round(129 * sin(a))
    beam(x, h, z, v, h - 21, w, 1, 13)
    orb(v, h - 21, w, 4, 6, i % 2 ? 49 : 31)
  }
  // A tiered sanctuary in the old tree, joined by hanging lantern vines.
  for (let l = 0; l < 3; l++) {
    const y = 256 + l * 30,
      w = 30 - 6 * l,
      z = 1498
    box(-w, y, z - 24, 2 * w + 1, 27, 47, 13)
    for (let a = -w + 3; a < w; a += 8) box(a - 2, y + 4, z + 23, 5, 15, 2, 31)
    for (let a = -w - 6; a <= w + 6; a++) {
      const h = round((w + 6 - abs(a)) * 0.67)
      box(a, y + 21, z - 31, 1, h + 3, 62, 45)
      box(a, y + 22 + h, z + 29, 1, 2, 4, 28)
    }
    for (let s of pair) {
      block(s * w, y, z + 23, 2, 22, 29)
      block(s * (w + 4), y + 17, z + 23, 2, 5, 49)
    }
    box(-w - 6, y - 1, z + 21, 2 * w + 13, 3, 10, 28)
  }
  beam(0, 249, 1436, 0, 274, 1499, 9, 13)
  for (const s of pair) {
    cap(s * 94, 246, 1412, 29, 61, s < 0 ? 34 : 36)
    for (let j = 0; j < 3; j++) {
      // High-temperature smelters are tied together by glowing feeds and brass bands.
      const z = (j - 1) * 102
      for (let i = -2; i <= 2; i++) {
        const x = 1376 + i * 87,
          h = 143 + floor(96 * hash(i, j - 1))
        for (let y = h - 10; y > 113; y -= 26) disc(x, y, z, 28, 3, 24, 28)
        for (let k = -1; k <= 1; k++) {
          const X = x + k * 13,
            Z = z + s * (k ? 22 : 26)
          block(X, 107, Z, 2, h - 111, 24)
          for (let y = 113; y < h - 14; y += 26)
            block(X, y, Z + s * 2, 1, 13, 31)
        }
        if (i < 2) {
          box(x + 23, 133, z + s * 7, 42, 7, 7, 24)
          box(x + 24, 135, z + s * 7 - 1, 41, 3, 9, 46)
        }
      }
    }
    for (let j = 0; j < 4; j++) {
      const x = -1376 + s * (j * 43 + 21)
      // Glazed archways linking the front rank of the ice palace.
      for (let u = -22; u < 23; u++) {
        const h = round(143 + sqrt(max(0, 21 * 21 - u * u)))
        box(x + u, h, 152, 1, 7, 9, 43)
        box(x + u, h + 2, 161, 1, 2, 2, 49)
      }
    }
    // Stepped spectator tiers and pennants around the arena.
    for (let i = -116; i <= 116; i++) {
      const d = round(sqrt(116 * 116 - i * i))
      const z = -1376 + s * d
      for (let k = 0; k < 5; k++) {
        const h = 110 + k * 6
        box(i, 68, z + s * k * 6, 1, h - 68, 7, k % 2 ? 23 : 22)
        box(i, h, z + s * k * 6, 1, 2, 7, k % 2 ? 29 : 28)
      }
    }
    for (let j = -2; j <= 2; j++) {
      const x = j * 43,
        z = -1376 + s * (140 - j * j * 9)
      block(x, 91, z, 2, 62, 24)
      banner(x, 152, z)
    }
  }
  disc(0, 104, -1376, 64, 12, 41, 28)
  for (let j = 0; j < 8; j++) {
    const a = (tau * j) / 8,
      x = round(53 * cos(a)),
      z = -1376 + round(53 * sin(a))
    block(x, 116, z, 4, 24, 24)
    block(x, 140, z, 6, 3, 28)
    orb(x, 148, z, 5, 6, j % 2 ? 49 : 31)
  }
  disc(0, 116, -1376, 30, 3, 24, 49)
  orb(0, 126, -1376, 10, 12, 48)
  put(0, -1376, 124, 125, 50)

  // Winding pilgrims' paths with verge lights, switchbacks and stone steps.
  function earth(c) {
    return (
      c === 1 ||
      c === 2 ||
      c === 3 ||
      c === 35 ||
      c === 8 ||
      c === 9 ||
      c === 47 ||
      c === 44
    )
  }
  for (const s of pair)
    for (const t of pair) {
      for (const [a, b, X, Z] of [
        [688, 688, 1090, 1058],
        [688, 688, 275, 355],
        [688, 688, 298, 1176],
        [688, 688, 1052, 373],
        [1052, 373, 1450, 322],
        [290, 1175, 334, 1622],
        [1210, 865, 1615, 836],
        [900, 1590, 350, 1620],
      ]) {
        const n = max(abs(a - X), abs(b - Z))
        for (let j = 0; j < n; j++) {
          const u = j / n,
            dx = round((a + u * (X - a) + 17 * sin(u * 14)) * s),
            dz = round((b + u * (Z - b) + 11 * sin(u * 11)) * t)
          for (let k = -8; k <= 8; k++) {
            const x = dx + (abs(a - X) < n ? k : 0),
              z = dz + (abs(a - X) === n ? k : 0)
            if (!earth(surface(x, z))) continue
            const h = top(x, z)
            put(x, z, h - 2, h, abs(k) === 8 ? 23 : 41)
          }
          if (j % 66 === 0 && earth(surface(dx + 11, dz)))
            lamp(dx + 11, top(dx + 11, dz), dz)
        }
      }
    }
  // A grove beside a river should read differently from a lava shelf or ice ridge.
  // Jitter each planting site and skip rooftops, built streets and functional gates.
  for (let a = -L + 22; a < L - 18; a += 29)
    for (let b = -L + 23; b < L - 18; b += 29) {
      const x = a + pick(a, b, 15),
        z = b + pick(b, a, 15)
      if (
        max(abs(abs(x) - 1376), abs(abs(z) - 1376)) < 369 ||
        (abs(x) < 38 && abs(z) < 299)
      )
        continue
      const y = top(x, z),
        c = surface(x, z)
      if (
        y < 63 ||
        y > 230 ||
        (c === 35 && y > 177) ||
        (abs(x) < 25 && z < -900 && z > -1020)
      )
        continue
      const q = hash(z + 439, x),
        m = noise(x / 119, z / 104)
      if (c >= 10 && c <= 12) {
        if (q < 0.24) {
          for (let k = 0; k < 4; k++) {
            const X = x + pick(k, z, 11),
              Z = z + pick(x, k, 11)
            if (surface(X, Z) < 10 || surface(X, Z) > 12) continue
            disc(X, top(X, Z), Z, 2 + (k % 2), 1, 16)
            if (k === 1) orb(X, y + 2, Z, 1, 1, 36)
          }
        }
        continue
      }
      if (!earth(c)) continue
      if (c === 47 || c === 8 || c === 44) {
        if (q > 0.35) continue
        for (let j = 0; j < 3; j++) {
          const X = x + j * 5,
            Z = z + pick(x + j, z, 9),
            r = 3 + pick(X, Z, 4),
            h = 6 + pick(Z, X, 21)
          if (!earth(surface(X, Z))) continue
          const H = top(X, Z)
          for (let u = -r; u <= r; u++)
            for (let v = -r; v <= r; v++) {
              const d = abs(u) + abs(v)
              if (d > r) continue
              const end = H + h - round((h * 0.68 * d) / r)
              put(X + u, Z + v, H - 7, end, c === 44 ? 43 : c)
              if (c !== 8) put(X + u, Z + v, end - 2, end, c === 44 ? 49 : 46)
            }
        }
        continue
      }
      if (
        q < 0.26 * m + 0.085 &&
        earth(surface(x + 6, z)) &&
        earth(surface(x, z - 7))
      ) {
        const h = 24 + pick(x + 88, z, 31)
        if (c === 35 || m < 0.48) pine(x, y, z, h, c === 35)
        else if (m > 0.74)
          cap(x, y, z, 7 + pick(x, z, 9), h - 7, q < 0.1 ? 34 : 36)
        else
          blossom(
            x,
            y,
            z,
            round(h * 0.76),
            q < 0.067 ? 36 : q < 0.158 ? 38 : 17,
          )
      } else if (q > 0.48) {
        const flower = pick(a + 91, b, 5)
        for (let j = 0; j < 7; j++) {
          const X = x + pick(x + j, z, 13),
            Z = z + pick(z - j, x, 11)
          if (!earth(surface(X, Z))) continue
          const H = top(X, Z),
            h = 2 + pick(X, Z, 4)
          if (c === 35) {
            if (j < 2) orb(X, H, Z, h, round(h * 0.6), 43, 35)
          } else {
            put(X, Z, H, H + h, 38)
            if (j < 3) block(X, H + h, Z, 1, 1, [36, 19, 20, 37, 34][flower])
          }
        }
      }
    }
}
