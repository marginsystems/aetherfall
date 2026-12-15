import { buildBlockerGrid, isInsideBlocker } from './three-kit/bounce-light/index.ts'

export const AETHER_BOUNCE_SPAN = 192
export const AETHER_BOUNCE_PAGE_METRES = 12
export const AETHER_BOUNCE_HEIGHTS = [0.8, 3.5, 9.5, 22.0]
export const AETHER_BOUNCE_TOP_FADE = [26.0, 44.0]
export const AETHER_BOUNCE_MAX_MEMORY_BYTES = 512 * 1024
export const AETHER_BOUNCE_MAX_IRRADIANCE = 10.0

const CHUNK_GRID = 80
const CHUNK_SIZE = 12
const WORLD_HALF = 480
const GROUND_STEP = 4
const GROUND_OPEN_RADIUS = 2
const BLOCKER_CELL = 4
const BLOCKER_MIN_SUBCOLS = 14
const BLOCKER_PROTRUSION_MIN = 1.5
const BLOCKER_CLIFF_DELTA = 2.5
const OVERHEAD_MIN_GAP = 1.5
const OVERHEAD_MIN_THICK = 0.75
const DEFAULT_MAX_LIGHTS = 112
const MIN_BUCKET_RESERVE = 16

const WATER_MIN = 10
const WATER_MAX = 12

export const AETHER_EMISSIVE_SPECS = {
  31: {
    bucket: 31,
    color: [1.0, 0.56, 0.14],
    cellXZ: 7,
    cellY: 6,
    refSpan: 12,
    basePower: 34,
    minScale: 0.72,
    maxScale: 2.0,
    baseReach: 17,
    reachGain: 7.0,
    minReach: 19,
    maxReach: 32,
    weightMult: 1,
    priority: 1.0,
  },
  46: {
    bucket: 46,
    color: [1.0, 0.24, 0.04],
    cellXZ: 8,
    cellY: 6,
    refSpan: 24,
    basePower: 64,
    minScale: 0.9,
    maxScale: 2.5,
    baseReach: 22,
    reachGain: 9.0,
    minReach: 25,
    maxReach: 42,
    weightMult: 1,
    priority: 1.45,
  },
  48: {
    bucket: 48,
    color: [0.76, 0.2, 1.0],
    cellXZ: 6,
    cellY: 6,
    refSpan: 12,
    basePower: 46,
    minScale: 0.85,
    maxScale: 2.1,
    baseReach: 19,
    reachGain: 7.5,
    minReach: 21,
    maxReach: 36,
    weightMult: 1,
    priority: 1.35,
  },
  49: {
    bucket: 49,
    color: [0.12, 0.86, 1.0],
    cellXZ: 7,
    cellY: 6,
    refSpan: 14,
    basePower: 40,
    minScale: 0.8,
    maxScale: 2.05,
    baseReach: 20,
    reachGain: 7.5,
    minReach: 22,
    maxReach: 38,
    weightMult: 1,
    priority: 1.35,
  },
  50: {
    bucket: 49,
    color: [0.12, 0.86, 1.0],
    cellXZ: 7,
    cellY: 6,
    refSpan: 14,
    basePower: 40,
    minScale: 0.8,
    maxScale: 2.05,
    baseReach: 20,
    reachGain: 7.5,
    minReach: 22,
    maxReach: 38,
    weightMult: 2,
    priority: 1.35,
  },
}

const isWater = (mat) => mat >= WATER_MIN && mat <= WATER_MAX
const isEmissive = (mat) =>
  mat === 31 || mat === 46 || mat === 48 || mat === 49 || mat === 50

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

function snapDown(v, step) {
  return Math.floor(v / step + 1e-6) * step
}

function snapUp(v, step) {
  return Math.ceil(v / step - 1e-6) * step
}

// Separable 2D morphological opening (erode then dilate) strips narrow building,
// tower, tree and arch roof spikes while preserving hills, cliffs and canyons.
function morphOpening(raw, cols, rows, radius) {
  const n = cols * rows
  const tmp = new Float32Array(n)
  const eroded = new Float32Array(n)
  const out = new Float32Array(n)

  for (let r = 0; r < rows; r++) {
    const rowOff = r * cols
    for (let c = 0; c < cols; c++) {
      let m = raw[rowOff + c]
      const c0 = Math.max(0, c - radius)
      const c1 = Math.min(cols - 1, c + radius)
      for (let k = c0; k <= c1; k++) {
        const v = raw[rowOff + k]
        if (v < m) m = v
      }
      tmp[rowOff + c] = m
    }
  }
  for (let r = 0; r < rows; r++) {
    const r0 = Math.max(0, r - radius)
    const r1 = Math.min(rows - 1, r + radius)
    for (let c = 0; c < cols; c++) {
      let m = tmp[r * cols + c]
      for (let k = r0; k <= r1; k++) {
        const v = tmp[k * cols + c]
        if (v < m) m = v
      }
      eroded[r * cols + c] = m
    }
  }

  for (let r = 0; r < rows; r++) {
    const rowOff = r * cols
    for (let c = 0; c < cols; c++) {
      let m = eroded[rowOff + c]
      const c0 = Math.max(0, c - radius)
      const c1 = Math.min(cols - 1, c + radius)
      for (let k = c0; k <= c1; k++) {
        const v = eroded[rowOff + k]
        if (v > m) m = v
      }
      tmp[rowOff + c] = m
    }
  }
  for (let r = 0; r < rows; r++) {
    const r0 = Math.max(0, r - radius)
    const r1 = Math.min(rows - 1, r + radius)
    for (let c = 0; c < cols; c++) {
      let m = tmp[r * cols + c]
      for (let k = r0; k <= r1; k++) {
        const v = tmp[k * cols + c]
        if (v > m) m = v
      }
      const rawVal = raw[r * cols + c]
      out[r * cols + c] = m < rawVal ? m : rawVal
    }
  }
  return out
}

export function buildBounceGroundGrid(world, centerX, centerZ, options = {}) {
  const span = options.span ?? AETHER_BOUNCE_SPAN
  const step = options.groundStep ?? GROUND_STEP
  const half = span * 0.5
  const minX = centerX - half
  const minZ = centerZ - half
  const cols = Math.max(2, Math.round(span / step) + 1)
  const rows = Math.max(2, Math.round(span / step) + 1)
  const raw = new Float32Array(cols * rows)
  const dx = span / (cols - 1)
  const dz = span / (rows - 1)

  for (let r = 0; r < rows; r++) {
    const wz = minZ + r * dz
    const rowOff = r * cols
    for (let c = 0; c < cols; c++) {
      const wx = minX + c * dx
      const h = typeof world?.top === 'function' ? world.top(wx, wz) : 0
      raw[rowOff + c] = Number.isFinite(h) ? h : 0
    }
  }

  const radius = options.openRadius ?? GROUND_OPEN_RADIUS
  const heights = radius > 0 ? morphOpening(raw, cols, rows, radius) : raw
  return {
    minX,
    minZ,
    spanX: span,
    spanZ: span,
    cols,
    rows,
    heights,
  }
}

function sampleGround(ground, x, z) {
  const u = clamp((x - ground.minX) / ground.spanX, 0, 1)
  const v = clamp((z - ground.minZ) / ground.spanZ, 0, 1)
  const gx = u * (ground.cols - 1)
  const gz = v * (ground.rows - 1)
  const x0 = Math.min(ground.cols - 1, Math.floor(gx))
  const z0 = Math.min(ground.rows - 1, Math.floor(gz))
  const x1 = Math.min(ground.cols - 1, x0 + 1)
  const z1 = Math.min(ground.rows - 1, z0 + 1)
  const fx = gx - x0
  const fz = gz - z0
  const cols = ground.cols
  const h = ground.heights
  const h00 = h[z0 * cols + x0]
  const h10 = h[z0 * cols + x1]
  const h01 = h[z1 * cols + x0]
  const h11 = h[z1 * cols + x1]
  return (h00 * (1 - fx) + h10 * fx) * (1 - fz) + (h01 * (1 - fx) + h11 * fx) * fz
}

function columnHasSolidAt(runs, colIdx, yTick) {
  const start = runs[colIdx]
  const end = runs[colIdx + 1]
  for (let j = start; j < end; j++) {
    const v = runs[j]
    const lo = v & 1023
    if (yTick < lo) return false
    const hi = (v >> 10) & 1023
    if (yTick < hi) {
      const m = v >>> 20
      return !isWater(m) && !isEmissive(m)
    }
  }
  return false
}

function isClearOfBlockers(blockerGrid, x, y, z, margin = 0.25) {
  if (isInsideBlocker(blockerGrid, x, y, z)) return false
  if (margin <= 0) return true
  return (
    !isInsideBlocker(blockerGrid, x + margin, y, z) &&
    !isInsideBlocker(blockerGrid, x - margin, y, z) &&
    !isInsideBlocker(blockerGrid, x, y, z + margin) &&
    !isInsideBlocker(blockerGrid, x, y, z - margin) &&
    !isInsideBlocker(blockerGrid, x, y + margin, z)
  )
}

function nudgeOutOfBlockers(blockerGrid, x, y, z, nx, ny, nz) {
  if (isClearOfBlockers(blockerGrid, x, y, z, 0.2)) return [x, y, z]
  const len = Math.hypot(nx, ny, nz)
  if (len > 0.05) {
    const dx = nx / len
    const dy = ny / len
    const dz = nz / len
    for (const d of [0.45, 0.9, 1.4, 2.0, 2.8, 3.6]) {
      const px = x + dx * d
      const py = y + dy * d
      const pz = z + dz * d
      if (isClearOfBlockers(blockerGrid, px, py, pz, 0.2)) return [px, py, pz]
    }
  }
  const probes = [
    [0, 1, 0],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 0, 1],
    [0, 0, -1],
  ]
  for (const d of [0.6, 1.2, 2.0, 3.0]) {
    for (const [dx, dy, dz] of probes) {
      const px = x + dx * d
      const py = y + dy * d
      const pz = z + dz * d
      if (isClearOfBlockers(blockerGrid, px, py, pz, 0.2)) return [px, py, pz]
    }
  }
  return [x, y + 0.8, z]
}

function mergeBoxes(boxes) {
  if (boxes.length <= 1) return boxes

  // Pass 1: merge abutting boxes along X.
  boxes.sort(
    (a, b) =>
      a.minZ - b.minZ ||
      a.maxZ - b.maxZ ||
      a.minY - b.minY ||
      a.maxY - b.maxY ||
      a.minX - b.minX,
  )
  const mergedX = []
  for (const box of boxes) {
    const prev = mergedX[mergedX.length - 1]
    if (
      prev &&
      prev.minZ === box.minZ &&
      prev.maxZ === box.maxZ &&
      prev.minY === box.minY &&
      prev.maxY === box.maxY &&
      Math.abs(prev.maxX - box.minX) < 1e-4
    ) {
      prev.maxX = box.maxX
    } else {
      mergedX.push({ ...box })
    }
  }

  // Pass 2: merge abutting boxes along Z.
  mergedX.sort(
    (a, b) =>
      a.minX - b.minX ||
      a.maxX - b.maxX ||
      a.minY - b.minY ||
      a.maxY - b.maxY ||
      a.minZ - b.minZ,
  )
  const merged = []
  for (const box of mergedX) {
    const prev = merged[merged.length - 1]
    if (
      prev &&
      prev.minX === box.minX &&
      prev.maxX === box.maxX &&
      prev.minY === box.minY &&
      prev.maxY === box.maxY &&
      Math.abs(prev.maxZ - box.minZ) < 1e-4
    ) {
      prev.maxZ = box.maxZ
    } else {
      merged.push(box)
    }
  }
  return merged
}

export function extractBounceScene(world, centerX, centerZ, options = {}) {
  const span = options.span ?? AETHER_BOUNCE_SPAN
  const half = span * 0.5
  const minX = centerX - half
  const maxX = centerX + half
  const minZ = centerZ - half
  const maxZ = centerZ + half
  const pageMetres = options.pageMetres ?? AETHER_BOUNCE_PAGE_METRES
  const maxMemoryBytes = options.maxMemoryBytes ?? AETHER_BOUNCE_MAX_MEMORY_BYTES
  const maxLights = options.maxLights ?? DEFAULT_MAX_LIGHTS
  const cellSize = options.blockerCell ?? BLOCKER_CELL

  const ground = buildBounceGroundGrid(world, centerX, centerZ, {
    span,
    groundStep: options.groundStep ?? GROUND_STEP,
    openRadius: options.openRadius ?? GROUND_OPEN_RADIUS,
  })

  // Coarse blocker cell grid aligned to cellSize world boundaries.
  const bOriginX = Math.floor(minX / cellSize) * cellSize
  const bOriginZ = Math.floor(minZ / cellSize) * cellSize
  const bCols = Math.ceil((maxX - bOriginX) / cellSize)
  const bRows = Math.ceil((maxZ - bOriginZ) / cellSize)
  const bCount = bCols * bRows

  const cellGround = new Float32Array(bCount)
  const cellMinNeighborGround = new Float32Array(bCount)
  for (let bz = 0; bz < bRows; bz++) {
    const wz = bOriginZ + (bz + 0.5) * cellSize
    for (let bx = 0; bx < bCols; bx++) {
      const wx = bOriginX + (bx + 0.5) * cellSize
      cellGround[bz * bCols + bx] = sampleGround(ground, wx, wz)
    }
  }
  for (let bz = 0; bz < bRows; bz++) {
    for (let bx = 0; bx < bCols; bx++) {
      const idx = bz * bCols + bx
      let m = cellGround[idx]
      if (bx > 0 && cellGround[idx - 1] < m) m = cellGround[idx - 1]
      if (bx + 1 < bCols && cellGround[idx + 1] < m) m = cellGround[idx + 1]
      if (bz > 0 && cellGround[idx - bCols] < m) m = cellGround[idx - bCols]
      if (bz + 1 < bRows && cellGround[idx + bCols] < m) m = cellGround[idx + bCols]
      cellMinNeighborGround[idx] = m
    }
  }

  // Grounded blocker accumulators per coarse cell.
  const gCount = new Uint16Array(bCount)
  const gMinX = new Float32Array(bCount).fill(Infinity)
  const gMaxX = new Float32Array(bCount).fill(-Infinity)
  const gMinZ = new Float32Array(bCount).fill(Infinity)
  const gMaxZ = new Float32Array(bCount).fill(-Infinity)
  const gMaxY = new Float32Array(bCount).fill(-Infinity)

  // Overhead (arch/bridge/viaduct) blocker accumulators per coarse cell.
  const oCount = new Uint16Array(bCount)
  const oMinX = new Float32Array(bCount).fill(Infinity)
  const oMaxX = new Float32Array(bCount).fill(-Infinity)
  const oMinZ = new Float32Array(bCount).fill(Infinity)
  const oMaxZ = new Float32Array(bCount).fill(-Infinity)
  const oMinY = new Float32Array(bCount).fill(Infinity)
  const oMaxY = new Float32Array(bCount).fill(-Infinity)

  // Spatially clustered emissive accumulators.
  const clusters = new Map()

  const chunks = world?.chunks
  if (chunks && typeof chunks.get === 'function') {
    const cx0 = Math.max(0, Math.floor((minX + WORLD_HALF) / CHUNK_SIZE))
    const cx1 = Math.min(
      CHUNK_GRID - 1,
      Math.floor((maxX - 1e-6 + WORLD_HALF) / CHUNK_SIZE),
    )
    const cz0 = Math.max(0, Math.floor((minZ + WORLD_HALF) / CHUNK_SIZE))
    const cz1 = Math.min(
      CHUNK_GRID - 1,
      Math.floor((maxZ - 1e-6 + WORLD_HALF) / CHUNK_SIZE),
    )

    for (let cz = cz0; cz <= cz1; cz++) {
      const tileMinZ = cz * CHUNK_SIZE - WORLD_HALF
      for (let cx = cx0; cx <= cx1; cx++) {
        const tile = chunks.get(cx + cz * CHUNK_GRID)
        const runs = tile?.runs
        if (!runs || !tile.width) continue
        const width = tile.width
        const step = width === 96 ? 2 : 1
        const subSize = (CHUNK_SIZE / width) * step // 0.25 m
        const tileMinX = cx * CHUNK_SIZE - WORLD_HALF

        for (let lz = 0; lz < width; lz += step) {
          const colMinZ = tileMinZ + (lz / step) * subSize
          const colMaxZ = colMinZ + subSize
          const wz = colMinZ + subSize * 0.5
          if (wz < minZ || wz >= maxZ) continue
          const bz = Math.floor((wz - bOriginZ) / cellSize)
          if (bz < 0 || bz >= bRows) continue
          const zRowOff = lz * width

          for (let lx = 0; lx < width; lx += step) {
            const colMinX = tileMinX + (lx / step) * subSize
            const colMaxX = colMinX + subSize
            const wx = colMinX + subSize * 0.5
            if (wx < minX || wx >= maxX) continue
            const bx = Math.floor((wx - bOriginX) / cellSize)
            if (bx < 0 || bx >= bCols) continue

            const colIdx = zRowOff + lx
            const rStart = runs[colIdx]
            const rEnd = runs[colIdx + 1]
            if (rStart === rEnd) continue

            const bIdx = bz * bCols + bx
            const localGround = cellGround[bIdx]
            const neighborGround = cellMinNeighborGround[bIdx]

            let curSolidLo = -1
            let curSolidHi = -1

            const flushSolidInterval = (sLo, sHi) => {
              if (sLo <= localGround + OVERHEAD_MIN_GAP) {
                const protrudes =
                  sHi > localGround + BLOCKER_PROTRUSION_MIN ||
                  sHi > neighborGround + BLOCKER_CLIFF_DELTA
                if (protrudes) {
                  gCount[bIdx]++
                  if (colMinX < gMinX[bIdx]) gMinX[bIdx] = colMinX
                  if (colMaxX > gMaxX[bIdx]) gMaxX[bIdx] = colMaxX
                  if (colMinZ < gMinZ[bIdx]) gMinZ[bIdx] = colMinZ
                  if (colMaxZ > gMaxZ[bIdx]) gMaxZ[bIdx] = colMaxZ
                  if (sHi > gMaxY[bIdx]) gMaxY[bIdx] = sHi
                }
              } else if (sHi - sLo >= OVERHEAD_MIN_THICK) {
                oCount[bIdx]++
                if (colMinX < oMinX[bIdx]) oMinX[bIdx] = colMinX
                if (colMaxX > oMaxX[bIdx]) oMaxX[bIdx] = colMaxX
                if (colMinZ < oMinZ[bIdx]) oMinZ[bIdx] = colMinZ
                if (colMaxZ > oMaxZ[bIdx]) oMaxZ[bIdx] = colMaxZ
                if (sLo < oMinY[bIdx]) oMinY[bIdx] = sLo
                if (sHi > oMaxY[bIdx]) oMaxY[bIdx] = sHi
              }
            }

            for (let j = rStart; j < rEnd; j++) {
              const v = runs[j]
              const loTick = v & 1023
              const hiTick = (v >> 10) & 1023
              const mat = v >>> 20
              if (hiTick <= loTick || isWater(mat)) continue

              const loY = loTick * 0.125
              const hiY = hiTick * 0.125

              if (isEmissive(mat)) {
                const spec = AETHER_EMISSIVE_SPECS[mat]
                const midTick = (loTick + hiTick) >> 1
                let airX = 0
                let airY = 0
                let airZ = 0
                let exposed = mat === 50

                if (lx + step < width) {
                  if (!columnHasSolidAt(runs, colIdx + step, midTick)) {
                    airX += 1
                    exposed = true
                  }
                } else {
                  exposed = true
                }
                if (lx - step >= 0) {
                  if (!columnHasSolidAt(runs, colIdx - step, midTick)) {
                    airX -= 1
                    exposed = true
                  }
                } else {
                  exposed = true
                }
                if (lz + step < width) {
                  if (!columnHasSolidAt(runs, colIdx + step * width, midTick)) {
                    airZ += 1
                    exposed = true
                  }
                } else {
                  exposed = true
                }
                if (lz - step >= 0) {
                  if (!columnHasSolidAt(runs, colIdx - step * width, midTick)) {
                    airZ -= 1
                    exposed = true
                  }
                } else {
                  exposed = true
                }

                const openAbove =
                  j + 1 >= rEnd || (runs[j + 1] & 1023) > hiTick
                const openBelow =
                  j > rStart && ((runs[j - 1] >> 10) & 1023) < loTick
                if (openAbove) {
                  airY += 1
                  exposed = true
                }
                if (openBelow) {
                  airY -= 1
                  exposed = true
                }

                if (exposed) {
                  const midY = (loY + hiY) * 0.5
                  const spanH = Math.max(0.25, hiY - loY) * spec.weightMult
                  // Keep opposite wall facades for mat 31 windows in distinct clusters.
                  let sector = 0
                  if (mat === 31 && !openAbove && (airX !== 0 || airZ !== 0)) {
                    if (Math.abs(airX) >= Math.abs(airZ)) {
                      sector = airX > 0 ? 1 : 2
                    } else {
                      sector = airZ > 0 ? 3 : 4
                    }
                  }
                  const gx = Math.floor(wx / spec.cellXZ)
                  const gy = Math.floor(midY / spec.cellY)
                  const gz = Math.floor(wz / spec.cellXZ)
                  const key = `${spec.bucket}:${sector}:${gx}:${gy}:${gz}`
                  let entry = clusters.get(key)
                  if (!entry) {
                    entry = {
                      bucket: spec.bucket,
                      spec,
                      sector,
                      sumX: 0,
                      sumY: 0,
                      sumZ: 0,
                      sumW: 0,
                      maxHiY: hiY,
                      airX: 0,
                      airY: 0,
                      airZ: 0,
                      cols: 0,
                    }
                    clusters.set(key, entry)
                  }
                  entry.sumX += wx * spanH
                  entry.sumY += midY * spanH
                  entry.sumZ += wz * spanH
                  entry.sumW += spanH
                  if (hiY > entry.maxHiY) entry.maxHiY = hiY
                  entry.airX += airX * spanH
                  entry.airY += airY * spanH
                  entry.airZ += airZ * spanH
                  entry.cols += 1
                }
                continue
              }

              // Accumulate contiguous solid structural spans (skipping water & emissives).
              if (curSolidHi < 0) {
                curSolidLo = loY
                curSolidHi = hiY
              } else if (loY <= curSolidHi + 0.25) {
                if (hiY > curSolidHi) curSolidHi = hiY
              } else {
                flushSolidInterval(curSolidLo, curSolidHi)
                curSolidLo = loY
                curSolidHi = hiY
              }
            }
            if (curSolidHi >= 0) flushSolidInterval(curSolidLo, curSolidHi)
          }
        }
      }
    }
  }

  // Emit abutting zero-gap blocker boxes from coarse cells, then greedily merge.
  const rawBlockers = []
  for (let bz = 0; bz < bRows; bz++) {
    for (let bx = 0; bx < bCols; bx++) {
      const idx = bz * bCols + bx
      if (gCount[idx] >= BLOCKER_MIN_SUBCOLS) {
        const minY = snapDown(
          Math.min(cellGround[idx], cellMinNeighborGround[idx]),
          2,
        )
        const maxY = snapUp(gMaxY[idx], 2)
        const bx0 = snapDown(gMinX[idx], 0.5)
        const bx1 = snapUp(gMaxX[idx], 0.5)
        const bz0 = snapDown(gMinZ[idx], 0.5)
        const bz1 = snapUp(gMaxZ[idx], 0.5)
        if (maxY > minY + 0.5 && bx1 > bx0 && bz1 > bz0) {
          rawBlockers.push({
            minX: bx0,
            maxX: bx1,
            minY,
            maxY,
            minZ: bz0,
            maxZ: bz1,
          })
        }
      }
      if (oCount[idx] >= BLOCKER_MIN_SUBCOLS) {
        const minY = snapDown(oMinY[idx], 2)
        const maxY = snapUp(oMaxY[idx], 2)
        const bx0 = snapDown(oMinX[idx], 0.5)
        const bx1 = snapUp(oMaxX[idx], 0.5)
        const bz0 = snapDown(oMinZ[idx], 0.5)
        const bz1 = snapUp(oMaxZ[idx], 0.5)
        if (maxY > minY + 0.5 && bx1 > bx0 && bz1 > bz0) {
          rawBlockers.push({
            minX: bx0,
            maxX: bx1,
            minY,
            maxY,
            minZ: bz0,
            maxZ: bz1,
          })
        }
      }
    }
  }
  const blockers = mergeBoxes(rawBlockers)
  const blockerGrid = buildBlockerGrid(blockers)

  // Build clustered point emitters, nudged cleanly outside coarse blockers.
  const candidates = []
  for (const entry of clusters.values()) {
    if (entry.sumW <= 0) continue
    const spec = entry.spec
    const scale = clamp(
      Math.pow(entry.sumW / spec.refSpan, 0.32),
      spec.minScale,
      spec.maxScale,
    )
    const power = spec.basePower * scale
    const reach = clamp(
      spec.baseReach + spec.reachGain * scale,
      spec.minReach,
      spec.maxReach,
    )
    let px = entry.sumX / entry.sumW
    let py = entry.sumY / entry.sumW
    let pz = entry.sumZ / entry.sumW

    const ax = entry.airX
    const ay = entry.airY
    const az = entry.airZ
    const aHoriz = Math.hypot(ax, az)
    const aLen = Math.hypot(ax, ay, az)

    // Elevate open-top molten lava slightly above pool surface so rays clear the bank.
    if (entry.bucket === 46 && ay > 0 && ay >= aHoriz * 0.5) {
      py = Math.max(py, entry.maxHiY + 0.55)
    }

    let facing
    if (entry.bucket === 31 && entry.sector !== 0 && aHoriz > 1e-4) {
      const fnx = ax / aHoriz
      const fnz = az / aHoriz
      px += fnx * 0.55
      pz += fnz * 0.55
      facing = {
        normal: [fnx, 0, fnz],
        frontBias: 0.28,
        backCutoff: -0.25,
      }
    } else if (aLen > 1e-4 && entry.bucket !== 46) {
      px += (ax / aLen) * 0.35
      py += (ay / aLen) * 0.25
      pz += (az / aLen) * 0.35
    }

    const [nx, ny, nz] = nudgeOutOfBlockers(blockerGrid, px, py, pz, ax, ay, az)
    const dist = Math.hypot(nx - centerX, nz - centerZ)
    const score = (power * (spec.priority ?? 1)) / (1 + dist / 52)
    const light = {
      kind: 'point',
      position: [nx, ny, nz],
      color: spec.color,
      power,
      reach,
      ...(facing ? { facing } : {}),
    }
    candidates.push({ light, score, bucket: entry.bucket })
  }

  let lights
  if (candidates.length <= maxLights) {
    candidates.sort((a, b) => b.score - a.score)
    lights = candidates.map((c) => c.light)
  } else {
    // Guarantee top emitters from every present emissive bucket, then fill
    // remaining budget strictly by highest score near the realm center.
    const byBucket = new Map()
    for (const c of candidates) {
      let arr = byBucket.get(c.bucket)
      if (!arr) byBucket.set(c.bucket, (arr = []))
      arr.push(c)
    }
    const perBucketCap = Math.min(
      MIN_BUCKET_RESERVE,
      Math.floor(maxLights / Math.max(1, byBucket.size)),
    )
    const picked = []
    const overflow = []
    for (const arr of byBucket.values()) {
      arr.sort((a, b) => b.score - a.score)
      for (let i = 0; i < arr.length; i++) {
        if (i < perBucketCap) picked.push(arr[i].light)
        else overflow.push(arr[i])
      }
    }
    overflow.sort((a, b) => b.score - a.score)
    for (let i = 0; i < overflow.length && picked.length < maxLights; i++) {
      picked.push(overflow[i].light)
    }
    lights = picked
  }

  return {
    lights,
    blockers,
    settings: {
      bounds: { minX, maxX, minZ, maxZ },
      ground,
      pageMetres,
      heights: AETHER_BOUNCE_HEIGHTS,
      topFade: AETHER_BOUNCE_TOP_FADE,
      maxMemoryBytes,
      maxIrradiance: AETHER_BOUNCE_MAX_IRRADIANCE,
      softening: 2.5,
      sliceMs: 6,
      includeAutoBounce: true,
      autoBounce: {
        floorOutsets: [3.0, 7.5],
        floorAlbedo: 0.38,
        wallAlbedo: 0.44,
        bounceReach: 26,
        softening: 2.5,
      },
    },
  }
}
