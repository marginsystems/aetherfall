// Standalone module executed in a dedicated worker. Only transfer typed buffers
// and small impact reports to the rendering thread.
export function geology(province, wilds, build, settle) {
  const { landscape, noise } = province(wilds(), build)
  const progress = (message) => self.postMessage({ message })
  progress('Carving the mountains')
  const Q = 8,
    L = 1920,
    N = L * 2,
    D = 48,
    M = N / D,
    H = 384
  const { min, max, round, floor, abs, sqrt } = Math
  const inside = (x, z) => x >= -L && z >= -L && x < L && z < L
  const at = (x, z) => x + L + (z + L) * N
  // A column is an immutable list of runs. Both endpoints are in cells, end exclusive.
  const run = (a, b, c) => a | (b << 10) | (c << 20),
    lo = (n) => n & 1023,
    hi = (n) => (n >> 10) & 1023,
    mat = (n) => n >>> 20
  function paint(arr, a, b, c) {
    if (a >= b) return arr
    if (!c && a === 0 && b >= hi(arr[arr.length - 1])) return empty
    const out = []
    let added = false
    for (let n of arr) {
      if (hi(n) <= a) {
        out.push(n)
        continue
      }
      if (lo(n) < a) out.push(run(lo(n), a, mat(n)))
      if (!added && c) {
        out.push(run(a, b, c))
        added = true
      }
      if (hi(n) > b) out.push(run(max(b, lo(n)), hi(n), mat(n)))
    }
    if (!added && c) out.push(run(a, b, c))
    return out
  }

  const rows = new Array(N * N),
    empty = [],
    dirty = new Set(),
    cache = new Map()
  const topCell = (x, z) => (inside(x, z) ? hi(rows[at(x, z)].at(-1)) / 2 : 0)
  // Many facades, roof slopes and streets repeat whole immutable columns.
  // Intern matching lists at construction to avoid keeping millions of copies.
  const intern = new Array(65536)
  function share(a) {
    let key = 0
    for (const n of a) key = Math.imul(key ^ n, 16777619)
    key = (key ^ (key >>> 16)) & 65535
    const old = intern[key]
    if (old && old.length === a.length) {
      let j = 0
      while (j < a.length && a[j] === old[j]) j++
      if (j === a.length) return old
    }
    intern[key] = a
    return a
  }
  const put = (x, z, a, b, c) => {
    if (inside(x, z)) {
      let i = x + L + (z + L) * N
      rows[i] = share(paint(rows[i], max(2 * a, 0), min(H, b) * 2, c))
    }
  }
  function fill(x, z, h, c) {
    let key = (c << 10) | h,
      arr = cache.get(key)
    if (!arr) {
      arr = [
        run(0, 2 * h - 16, 7),
        run(2 * h - 16, 2 * h - 4, h > 162 ? 8 : 4),
        run(2 * h - 4, 2 * h, c),
      ]
      if (h < 64) arr.push(run(2 * h, 128, h < 54 ? 10 : h < 60 ? 11 : 12))
      cache.set(key, arr)
    }
    rows[at(x, z)] = arr
  }
  rows.fill(empty)
  landscape({
    fill,
    top: topCell,
    put,
    L,
    settle,
    surface: (x, z) => (inside(x, z) ? mat(rows[at(x, z)].at(-1)) : 0),
  })

  // Search only intervals disconnected from the ground by an edit. Different levels of a bridge can belong to different components.
  function support(indices, discard, N, read) {
    const visited = new Map(),
      open = [],
      members = []
    function visit(i, a, b) {
      const arr = read(i)
      for (let j = 0; j < arr.length; j++) {
        if (lo(arr[j]) >= b) break
        if (hi(arr[j]) <= a) continue
        let k = j
        while (k && hi(arr[k - 1]) === lo(arr[k])) k--
        if (lo(arr[k]) === 0) return true
        while (j + 1 < arr.length && hi(arr[j]) === lo(arr[j + 1])) j++
        const id = i * 1024 + lo(arr[k])
        if (visited.has(id)) {
          if (visited.get(id)) return true
          continue
        }
        visited.set(id, false)
        members.push(id)
        open.push(i, lo(arr[k]), hi(arr[j]))
      }
      return false
    }
    for (let i of indices) {
      const arr = read(i)
      if (!arr.length) continue
      for (let j = 0; j < arr.length; j++) {
        let a = lo(arr[j])
        if (a === 0 || (j && hi(arr[j - 1]) === a) || visited.has(i * 1024 + a))
          continue
        members.length = open.length = 0
        visit(i, a, a + 1)
        let ok = false
        while (open.length && !ok) {
          let b = open.pop(),
            low = open.pop(),
            u = open.pop()
          ok =
            (u % N > 0 && visit(u - 1, low, b)) ||
            (u % N < N - 1 && visit(u + 1, low, b)) ||
            (u >= N && visit(u - N, low, b)) ||
            (u < N * (N - 1) && visit(u + N, low, b))
        }
        for (let id of members) {
          visited.set(id, true)
          if (ok) continue
          let u = floor(id / 1024),
            l = id % 1024,
            k = read(u).findIndex((n) => lo(n) === l)
          if (k < 0) continue
          let end = hi(read(u)[k])
          while (k + 1 < read(u).length && lo(read(u)[k + 1]) === end)
            end = hi(read(u)[++k])
          discard(u, l, end)
        }
      }
    }
  }
  intern.length = 0
  progress('Raising the citadels')
  // Clean any isolated tips before freezing the restoration map.
  support(
    rows.keys(),
    (i, a, b) => {
      rows[i] = paint(rows[i], a, b, 0)
    },
    N,
    (i) => rows[i],
  )
  // Every run uses eighth-metre heights. Four adjacent columns share a
  // footprint until an impact separates them. Allocate edit pages lazily.
  const baseWidth = N,
    fine = N * 2,
    pages = [],
    changed = new Set(),
    columnFlags = new Uint8Array((fine * fine) / 8)
  const variants = new WeakMap()
  function pristine(x, z) {
    const a = rows[(z >> 1) * N + (x >> 1)],
      r = a[a.length - 1],
      c = mat(r)
    // Half-step the cut of shingles, grass, leaf clusters and scree.
    if (!(
      c === 1 ||
      c === 2 ||
      c === 3 ||
      c === 35 ||
      c === 38 ||
      c === 40 ||
      c === 47 ||
      c === 25 ||
      c === 26 ||
      c === 17 ||
      c === 45 ||
      c === 14 ||
      c === 15 ||
      c === 16 ||
      c === 36
    ))
      return a
    const shingle = c === 17 || c === 25 || c === 26 || c === 45
    if (
      shingle
        ? (z & 1) === 0 || (x + (z >> 1)) % 6 === 0
        : (Math.imul(x >> 1, 1973) ^ Math.imul(z >> 1, 9277)) % 13 !== 0 ||
          (x + z) & 1
    )
      return a
    let b = variants.get(a)
    if (!b) {
      b = a.slice()
      b[b.length - 1] = run(lo(r), hi(r) + 1, c)
      variants.set(a, b)
    }
    return b
  }
  function row(i) {
    return (
      pages[i >>> 12]?.[i & 4095] ?? pristine(i % fine, Math.floor(i / fine))
    )
  }
  function set(i, a) {
    let p = pages[i >>> 12]
    if (!p) p = pages[i >>> 12] = new Array(4096)
    p[i & 4095] = a.length ? share(a) : empty
  }
  function restore(i) {
    const p = pages[i >>> 12]
    if (p) p[i & 4095] = undefined
  }

  // One bit per column for the support frontier of a single impact.
  // Reset uses only the IDs of affected chunks, including their shared edges.
  function enqueue(check, i) {
    const k = i >>> 3,
      mask = 1 << (i & 7)
    if (columnFlags[k] & mask) return
    columnFlags[k] |= mask
    check.push(i)
  }
  // Two 16-bit fixed-point heights, packed into one RGBA texel per column.
  // When terrain changes only rescan the affected diagonal shadow paths.
  const light = new Uint8Array(N * N * 4),
    bands = []
  const left = new Int32Array(N),
    right = new Int32Array(N)
  function lightmap() {
    left.fill(N)
    right.fill(-1)
    if (dirty.size === 0 || dirty.size > 1200) {
      left.fill(0)
      right.fill(N - 1)
    } else
      for (const id of dirty) {
        const x = (id % M) * D,
          z = floor(id / M) * D
        for (let i = z; i < z + D; i++) {
          left[i] = min(x, left[i])
          right[i] = max(x + D - 1, right[i])
        }
      }
    for (let z = 0; z < N; z++) {
      let start = N,
        end = -1
      for (let x = left[z]; x <= right[z]; x++) {
        const i = z * N + x,
          k = i * 4,
          u = k - (N - 1) * 4
        const y =
          hi(
            (
              pages[(z * 2 * fine + x * 2) >>> 12]?.[
                (z * 2 * fine + x * 2) & 4095
              ] ?? rows[i]
            ).at(-1),
          ) * 32
        const shadow = max(
          y,
          z && x < N - 1 ? light[u] * 256 + light[u + 1] - 60 : 0,
        )
        if (light[k] !== shadow >> 8 || light[k + 1] !== (shadow & 255)) {
          if (z + 1 < N && x > 0) {
            left[z + 1] = min(left[z + 1], x - 1)
            right[z + 1] = max(right[z + 1], x - 1)
          }
        } else if (light[k + 2] === y >> 8 && light[k + 3] === (y & 255))
          continue
        light[k] = shadow >> 8
        light[k + 1] = shadow & 255
        light[k + 2] = y >> 8
        light[k + 3] = y & 255
        start = min(start, x)
        end = x
      }
      if (end >= start && !(z % 2)) {
        const l = start >> 1,
          r = end >> 1
        const data = new Uint8Array((r - l + 1) * 4)
        for (let j = l; j <= r; j++) {
          const i = (z * N + j * 2) * 4,
            k = (j - l) * 4
          data[k] = light[i]
          data[k + 1] = light[i + 1]
          data[k + 2] = light[i + 2]
          data[k + 3] = light[i + 3]
        }
        bands.push({ offset: ((z * N) / 4 + l) * 4, data })
      }
    }
  }
  // Merge adjacent exposed faces into strips while preserving exact eighth-metre boundaries.

  // Preserve the exact boundary of every chunk. Distant scenery uses gentle,
  // hysteresis-stabilized detail bands with feature-preserving sampling so
  // towers, spires, flags and windmills never vanish or pop in chunks.
  const strides = new Uint8Array(M * M),
    sample = new Array((D * 2 + 2) ** 2)
  function level(id, x, z, cur = 0) {
    let u = (id % M) * 12 - (L / 4 - 6),
      v = floor(id / M) * 12 - (L / 4 - 6),
      d = Math.hypot(u - x, v - z)
    // Add hysteresis when considering a downgrade so hovering near a ring
    // boundary never flips a chunk back and forth.
    const band = (r, target) => (cur === target ? r + 12 : r)
    if (
      (d < band(47, 1) && abs(u) < 35 && v > -54 && v < 29) ||
      (d < band(48, 1) && Math.hypot(u - 53, v + 9) < 15) ||
      (d < band(48, 1) && Math.hypot(u + 55, v - 11) < 15)
    )
      return 1
    if (d < band(32, 1)) return 1
    // Keep major cities and landmarks crisp slightly further out, stepping only
    // one LOD level (3 -> 2) instead of jumping multiple strides at once.
    const landmark =
      (abs(abs(u) - 344) < 50 && abs(abs(v + 19) - 344) < 56) ||
      (abs(abs(u) - 172) < 42 && abs(abs(v) - 172) < 42) ||
      (abs(u) < 48 && abs(v) < 52)
    if (d < band(landmark ? 145 : 96, 2)) return 2
    if (d < band(168, 3)) return 3
    if (d < band(224, 4)) return 4
    return 5
  }
  // Prioritize newly entering chunks ahead of the camera, then forward LOD
  // upgrades, then behind-camera fills, and defer far downgrades so fast
  // flight never starves the visible horizon.
  const tiles = new Map()
  function stream(x, z, all, fx = 0, fz = -1, vx = 0, vz = 0) {
    const visit = [],
      evict = []
    const fLen = Math.hypot(fx, fz)
    const dirX = fLen > 1e-4 ? fx / fLen : 0,
      dirZ = fLen > 1e-4 ? fz / fLen : -1
    const vLen = Math.hypot(vx, vz)
    const leadX = dirX * 12 + (vLen > 1 ? (vx / vLen) * min(14, vLen * 0.38) : 0),
      leadZ = dirZ * 12 + (vLen > 1 ? (vz / vLen) * min(14, vLen * 0.38) : 0)
    const cx = x + leadX,
      cz = z + leadZ
    const loadR2 = 288 * 288,
      evictR2 = 306 * 306
    for (let id = 0; id < M * M; id++) {
      const u = (id % M) * 12 - 474,
        v = floor(id / M) * 12 - 474
      const dx = u - x,
        dz = v - z
      const r2 = dx * dx + dz * dz
      const lr2 = (u - cx) ** 2 + (v - cz) ** 2
      const cur = strides[id]
      if (lr2 > (cur ? evictR2 : loadR2)) {
        if (cur) {
          strides[id] = 0
          evict.push(id)
        }
        continue
      }
      let wanted = level(id, x, z, cur)
      if (wanted !== cur) {
        const dist = sqrt(r2) + 0.001
        const dot = (dx * dirX + dz * dirZ) / dist
        const inFront = dot > -0.22
        let tier
        if (!cur) tier = inFront ? 0 : 2
        else if (wanted < cur) tier = inFront ? 1 : 3
        else tier = inFront ? 4 : 5
        // Within tier 0/1 bias slightly toward center of view while staying nearest-first.
        const score = tier * 1e9 + r2 * (inFront ? 1.15 - 0.3 * max(0, dot) : 1)
        visit.push({ id, wanted, score })
      }
    }
    visit.sort((a, b) => a.score - b.score)
    const deadline = all ? Infinity : performance.now() + 10
    let built = 0
    for (let j = 0; j < visit.length; j++) {
      if (!all && built >= 12 && (built >= 44 || performance.now() >= deadline))
        break
      const { id, wanted } = visit[j]
      const first = !strides[id] || (strides[id] === 1) !== (wanted === 1)
      strides[id] = wanted
      rebuild(id, null, first)
      built++
    }
    return { evict, more: !all && built < visit.length }
  }
  function rebuild(id, slab = null, copyRows = true) {
    const full = !!slab || strides[id] === 1,
      scale = full ? 1 : 2,
      D = full ? 96 : 48,
      pitch = D + 2,
      N = 80 * D,
      L = N / 2
    const get = (x, z) => {
      const i = z * scale * fine + x * scale
      if (full) return row(i)
      return pages[i >>> 12]?.[i & 4095] ?? rows[z * baseWidth + x]
    }
    const fetch = (x, z) =>
      x < 0 || x >= N || z < 0 || z >= N
        ? empty
        : slab
          ? (slab.get(z * N + x) ?? empty)
          : get(x, z)
    const X = (id % M) * D,
      Z = floor(id / M) * D,
      pos = [],
      col = [],
      idx = []
    let stride = full ? 1 : strides[id] - 1
    if (stride <= 1) {
      for (let j = -1; j <= D; j++)
        for (let i = -1; i <= D; i++) {
          sample[(j + 1) * pitch + i + 1] = fetch(X + i, Z + j)
        }
    } else {
      // Exact outer border guarantees crack-free stitching with neighboring LODs.
      for (let j = -1; j <= D; j++) {
        sample[(j + 1) * pitch] = fetch(X - 1, Z + j)
        sample[(j + 1) * pitch + 1] = fetch(X, Z + j)
        sample[(j + 1) * pitch + D] = fetch(X + D - 1, Z + j)
        sample[(j + 1) * pitch + D + 1] = fetch(X + D, Z + j)
      }
      for (let i = 1; i < D - 1; i++) {
        sample[i + 1] = fetch(X + i, Z - 1)
        sample[pitch + i + 1] = fetch(X + i, Z)
        sample[D * pitch + i + 1] = fetch(X + i, Z + D - 1)
        sample[(D + 1) * pitch + i + 1] = fetch(X + i, Z + D)
      }
      // Inside the interior, pick one representative column per stride×stride
      // cell so shared references still cull internal faces, while preserving
      // thin protruding spires, banners, arches and windmill blades.
      const half = floor(stride / 2)
      for (let bj = 1; bj < D - 1; bj += stride) {
        const jEnd = min(D - 2, bj + stride - 1)
        const cj = min(jEnd, bj + half)
        for (let bi = 1; bi < D - 1; bi += stride) {
          const iEnd = min(D - 2, bi + stride - 1)
          const ci = min(iEnd, bi + half)
          let chosen = fetch(X + ci, Z + cj)
          let baseTop = chosen.length ? hi(chosen[chosen.length - 1]) : 0
          let bestTop = baseTop + 5
          for (let j = bj; j <= jEnd; j++)
            for (let i = bi; i <= iEnd; i++) {
              if (i === ci && j === cj) continue
              const cand = fetch(X + i, Z + j)
              const t = cand.length ? hi(cand[cand.length - 1]) : 0
              if (t > bestTop) {
                bestTop = t
                chosen = cand
              }
            }
          for (let j = bj; j <= jEnd; j++) {
            const rowOff = (j + 1) * pitch + 1
            for (let i = bi; i <= iEnd; i++) sample[rowOff + i] = chosen
          }
        }
      }
    }
    const delta = [1, -1, pitch, -pitch]
    let last = new Map(),
      flats = []
    function face(x, z, a, b, c, d) {
      let key = d < 2 ? (x - X) * 6 + d : (z - Z) * 6 + d
      key = key * 1048576 + a * 1024 + b
      let off = last.get(key),
        flat = d >= 4,
        side = d < 2
      let u = side ? z : x,
        v = side ? x : z,
        plane = v + (d === 0 || d === 2 ? 1 : 0)
      let k = side ? 2 : 0
      if (
        off >= 0 &&
        pos[off + 3 + k] === u &&
        pos[off + 1] === a &&
        pos[off + 7] === b &&
        col[off / 3] === c
      ) {
        pos[off + 3 + k]++
        pos[off + 6 + k]++
        return
      }
      let n = pos.length / 3
      last.set(key, pos.length)
      if (flat) flats.push(pos.length)
      if (flat) {
        pos.push(x, a, z, x + 1, a, z, x + 1, a, z + 1, x, a, z + 1)
        if (d === 5) flats[flats.length - 1] = -pos.length
      } else if (side)
        pos.push(plane, a, z, plane, a, z + 1, plane, b, z + 1, plane, b, z)
      else pos.push(x, a, plane, x + 1, a, plane, x + 1, b, plane, x, b, plane)
      col.push(c, c, c, c)
      if (flat) return
      if (d === 1 || d === 2) idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
      else idx.push(n, n + 2, n + 1, n, n + 3, n + 2)
    }
    for (let z = Z; z < Z + D; z++)
      for (let x = X; x < X + D; x++) {
        const i = x - X + 1 + (z - Z + 1) * pitch,
          arr = sample[i]
        for (let j = 0; j < arr.length; j++) {
          let p = arr[j],
            a = lo(p),
            b = hi(p),
            c = mat(p)
          if (!arr[j + 1] || lo(arr[j + 1]) > b) face(x, z, b, b, c, 4)
          if (a && (!j || hi(arr[j - 1]) < a)) face(x, z, a, a, c, 5)
          for (let d = 0; d < 4; d++) {
            let other = sample[i + delta[d]]
            if (other === arr) continue
            let h = a
            for (let m = 0; m < other.length && h < b; m++) {
              let q = other[m]
              if (lo(q) > h) face(x, z, h, min(b, lo(q)), c, d)
              h = max(h, hi(q))
            }
            if (h < b) face(x, z, h, b, c, d)
          }
        }
      }
    last.clear()
    for (let f of flats) {
      let down = f < 0,
        i = down ? -f - 12 : f,
        n = i / 3,
        key =
          (((pos[i] - X) * 128 + pos[i + 3] - X) * 1024 + pos[i + 1]) * 2 +
          Number(down)
      let u = last.get(key)
      if (
        u !== undefined &&
        pos[u + 8] === pos[i + 2] &&
        col[u / 3] === col[n]
      ) {
        pos[u + 8]++
        pos[u + 11]++
        continue
      }
      last.set(key, i)
      if (down) idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
      else idx.push(n, n + 2, n + 1, n, n + 3, n + 2)
    }
    // All geometry is delivered in the same 12.5 cm coordinate system.
    if (!full)
      for (let i = 0; i < pos.length; i += 3) {
        pos[i] *= 2
        pos[i + 2] *= 2
      }
    const geo = {
      pos: new Uint16Array(pos),
      kind: new Uint8Array(col),
      idx: col.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx),
    }
    if (slab) return geo
    // Tight height bounds cull whole streets below and behind the camera.
    let low = 768,
      high = 0
    for (let i = 1; i < pos.length; i += 3) {
      low = min(low, pos[i])
      high = max(high, pos[i])
    }
    const tile = { id, geo, width: D, low, high }
    // Exact vertical intervals for picking, gaps and collision. Keep the old
    // intervals when a chunk only changes detail level.
    if (copyRows || tiles.get(id)?.runs) {
      let n = D * D + 1
      for (let z = Z; z < Z + D; z++)
        for (let x = X; x < X + D; x++) n += get(x, z).length
      const runs = (tile.runs = new Uint32Array(n))
      let k = 0,
        u = D * D + 1
      const lamps = []
      for (let z = Z; z < Z + D; z++)
        for (let x = X; x < X + D; x++) {
          runs[k++] = u
          for (const a of get(x, z)) {
            runs[u++] = a
            if (
              mat(a) === 31 &&
              x % (full ? 8 : 4) === 0 &&
              z % (full ? 6 : 3) === 0 &&
              lamps.length < 72
            )
              lamps.push(
                (x - L + 0.5) / (full ? 8 : 4),
                (lo(a) + hi(a)) / 16,
                (z - L + 0.5) / (full ? 8 : 4),
              )
          }
        }
      runs[k] = u
      tile.lamps = new Float32Array(lamps)
    }
    tiles.set(id, tile)
  }
  function mark(i) {
    const N = fine,
      D = 96
    const x = i % N,
      z = floor(i / N),
      id = floor(z / D) * M + floor(x / D)
    dirty.add(id)
    if (x % D === 0 && x) dirty.add(id - 1)
    if (x % D === D - 1 && x < N - 1) dirty.add(id + 1)
    if (z % D === 0 && z) dirty.add(id - M)
    if (z % D === D - 1 && z < N - 1) dirty.add(id + M)
  }
  function flush() {
    if (!dirty.size) return
    lightmap()
    for (const id of dirty) if (strides[id]) rebuild(id)
    dirty.clear()
  }
  progress('Lighting the streets')
  lightmap()
  const chart = new Uint8Array(480 * 480)
  for (let z = 0; z < 480; z++)
    for (let x = 0; x < 480; x++) {
      chart[z * 480 + x] = mat(rows[(z * 8 + 4) * N + x * 8 + 4].at(-1))
    }
  function change(p, r, type = 'blast') {
    const N = fine,
      L = N / 2,
      H = 768,
      D = 96,
      topCell = (x, z) => hi(row(x + L + (z + L) * N).at(-1))
    const cores = []
    let ice = 0
    const slab = new Map(),
      sections = new Set()
    let count = 0,
      bits = [],
      check = [],
      cx = p.x * Q,
      cz = p.z * Q,
      cy = p.y * Q,
      R = r * Q
    function remove(i, a, b) {
      let n = 0,
        c = 0,
        from = 0,
        to = 0
      for (let m of row(i)) {
        const h = min(hi(m), b) - max(lo(m), a)
        if (h > 0) {
          if (mat(m) === 50 && !(i % 2) && !(floor(i / N) % 2))
            cores.push(
              Array(
                ((i % N) - L + 0.5) / 8,
                (lo(m) + 0.5) / 8,
                (floor(i / N) - L + 0.5) / 8,
              ),
            )
          if (mat(m) === 43 || mat(m) === 44) ice += h
          n += h
          c = mat(m)
          from = max(a, lo(m))
          to = min(b, hi(m))
        }
      }
      if (!n) return false
      count += n
      let j =
        bits.length < 320 ? bits.length : floor((Math.random() * count) / n)
      if (j < 320)
        bits[j] = [
          ((i % N) - L + 0.5) * 0.125,
          (from + Math.random() * (to - from)) * 0.125,
          (floor(i / N) - L + 0.5) * 0.125,
          c,
        ]
      set(i, paint(row(i), a, b, 0))
      mark(i)
      return true
    }
    for (let z = max(-L, floor(cz - R)); z <= min(L - 1, cz + R); z++)
      for (let x = max(-L, floor(cx - R)); x <= min(L - 1, cx + R); x++) {
        let q = R * R - (x + 0.5 - cx) ** 2 - (z + 0.5 - cz) ** 2
        if (q <= 0) continue
        let h = sqrt(q),
          i = x + L + (z + L) * N
        if (type === 'mend') {
          if (!pages[i >>> 12]?.[i & 4095]) continue
          restore(i)
          mark(i)
        } else if (type === 'ice') {
          const surface = row(i).at(-1)
          if (surface && mat(surface) === 46) {
            set(i, paint(row(i), lo(surface), hi(surface), 43))
            mark(i)
          }
          let a = topCell(x, z),
            b = min(
              H,
              round(
                cy + 10 + h * (0.33 + 1.75 * noise(x * 0.045, z * 0.045) ** 3),
              ),
            )
          if (b <= a) continue
          set(i, paint(row(i), a, b, 43))
          set(i, paint(row(i), max(a, b - 10), b, 44))
          mark(i)
          continue
        } else if (type === 'lift') {
          const base = max(0, round(cy - 36 - h * 1.12))
          const layer = row(i)
            .filter((m) => hi(m) > base)
            .map((m) => run(max(base, lo(m)), hi(m), mat(m)))
          if (!layer.length) continue
          slab.set(i, layer)
          sections.add(floor((x + L) / D) + M * floor((z + L) / D))
          remove(i, base, H)
        } else if (type === 'lava' || type === 'fault') {
          const fault = type === 'fault'
          const radius = sqrt(1 - q / (R * R))
          const rugged = noise(x * 0.0415, z * 0.0415)
          const azimuth = Math.atan2(z - cz, x - cx)
          const vein = Math.sin(azimuth * 8 + radius * 5 + 1.6 * rugged)
          const pool =
            radius < 0.57 + 0.124 * rugged || (vein > 0.76 && radius < 0.97)
          const surface = fault
            ? round(cy - 52 - h * 2.9 + 8 * rugged)
            : round(
                cy -
                  24 +
                  Math.max(0, 1 - abs(radius - 0.71) * 3.7) *
                    (16 + 14 * rugged) -
                  Math.max(0, radius - 0.72) * 102,
              )
          const floorY = max(2, min(H - 1, surface)),
            old = topCell(x, z)
          if (fault && old === 0) continue
          remove(i, floorY - 2, H)
          const base = topCell(x, z)
          if (base < floorY - 2) set(i, paint(row(i), base, floorY - 2, 47))
          set(i, paint(row(i), floorY - 2, floorY, fault ? 48 : pool ? 46 : 47))
          mark(i)
        } else if (!remove(i, max(0, round(cy - h)), min(H, round(cy + h))))
          continue
        enqueue(check, i)
        if (i % N) enqueue(check, i - 1)
        if (i % N < N - 1) enqueue(check, i + 1)
        if (i >= N) enqueue(check, i - N)
        if (i < N * N - N) enqueue(check, i + N)
      }
    support(check, remove, N, row)
    for (const i of check) columnFlags[i >>> 3] = 0
    const pieces = []
    for (const id of sections) {
      const geometry = rebuild(id, slab)
      if (geometry.idx.length) pieces.push(geometry)
    }
    return { count, bits, pieces, cores, ice }
  }

  function publish(info, results = [], map = null) {
    const transfer = []
    function take(geo) {
      transfer.push(geo.pos.buffer, geo.kind.buffer, geo.idx.buffer)
    }
    for (const t of tiles.values()) {
      take(t.geo)
      if (t.runs) transfer.push(t.runs.buffer, t.lamps.buffer)
    }
    for (const r of results) for (const geo of r.pieces) take(geo)
    self.postMessage(
      { ...info, results, tiles: [...tiles.values()], bands, map },
      transfer,
    )
    tiles.clear()
    bands.length = 0
  }
  self.onmessage = (e) => {
    const { kind, x, z, fx, fz, vx, vz, edits, epoch } = e.data
    if (kind === 'stream' || kind === 'jump' || kind === 'init') {
      publish(
        { kind, epoch, ...stream(x, z, kind !== 'stream', fx, fz, vx, vz) },
        [],
        kind === 'init' ? chart : null,
      )
      return
    }
    const results = []
    if (kind === 'reset') {
      for (const id of changed) dirty.add(id)
      changed.clear()
      intern.length = 0
      pages.length = 0
    } else for (const { p, r, type } of edits) results.push(change(p, r, type))
    if (kind !== 'reset') for (const id of dirty) changed.add(id)
    flush()
    publish({ kind, epoch }, results)
  }
}
