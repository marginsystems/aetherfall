import * as T from 'three'
import { settle } from './districts.js'
import { province } from './kingdom.js'
import { wilds } from './frontier.js'
import { buildRealms } from './realms.js'
import { geology } from './geology.js'
import { stone } from './stone.js'
import { palette } from './palette.js'
const N = 3840,
  D = 48,
  M = N / D,
  H = N / 2
const geo = ({ pos, kind, idx }) => {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('kind', new T.BufferAttribute(kind, 1))
  g.setIndex(new T.BufferAttribute(idx, 1))
  return g
}
export async function valley(scene, start, progress) {
  const src =
    '(' +
    geology.toString() +
    ')(' +
    [province, wilds, buildRealms, settle]
      .map((fn) => '(' + fn.toString() + ')')
      .join(',') +
    ')'
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))
  const worker = new Worker(url)
  const light = new Uint8Array(H * H * 4),
    rock = stone(light, H, M)
  const chunks = new Map(),
    queue = new Map(),
    fading = new Map(),
    calls = []
  let revision = 0,
    epoch = 0,
    focus = start.clone(),
    focusDirX = 0,
    focusDirZ = -1,
    fadeDirty = false,
    dirty = false,
    streaming = false,
    chart,
    edits = [],
    active = 0,
    jumping = false
  let ok, fail
  const ready = new Promise((resolve, reject) => {
    ok = resolve
    fail = reject
  })
  worker.onerror = (e) => {
    const msg = e.message + ' at ' + e.lineno
    fail(new Error(msg))
    progress(msg)
  }
  function evict(id) {
    const old = chunks.get(id)
    if (old) {
      scene.remove(old.mesh)
      old.mesh.geometry.dispose()
      chunks.delete(id)
    }
    queue.delete(id)
    fading.delete(id)
    if (rock.fadeData[id] !== 0) {
      rock.fadeData[id] = 0
      fadeDirty = true
    }
  }
  function install(t, instant = false) {
    const g = geo(t.geo),
      id = t.id,
      x = (id % M) * 96 + 48,
      z = Math.floor(id / M) * 96 + 48
    g.boundingSphere = new T.Sphere(
      new T.Vector3(x, (t.low + t.high) / 2, z),
      Math.hypot(48, 48, (t.high - t.low) / 2),
    )
    let tile = chunks.get(id)
    if (tile) {
      tile.mesh.geometry.dispose()
      tile.mesh.geometry = g
      if (instant && (fading.delete(id) || rock.fadeData[id] !== 255)) {
        rock.fadeData[id] = 255
        fadeDirty = true
      }
    } else {
      const mesh = new T.Mesh(g, rock.material)
      mesh.scale.setScalar(0.125)
      mesh.position.set(-480, 0, -480)
      mesh.updateMatrix()
      mesh.matrixAutoUpdate = false
      scene.add(mesh)
      chunks.set(id, (tile = { mesh }))
      if (instant) {
        fading.delete(id)
        if (rock.fadeData[id] !== 255) {
          rock.fadeData[id] = 255
          fadeDirty = true
        }
      } else {
        fading.set(id, 0)
        rock.fadeData[id] = 0
        fadeDirty = true
      }
    }
    if (t.runs) {
      tile.width = t.width
      tile.runs = t.runs
      tile.lamps = t.lamps
    }
  }
  function commit(limit, instant = false) {
    if (!queue.size) return
    revision++
    const end = performance.now() + 2.8
    for (const [id, t] of queue) {
      queue.delete(id)
      install(t, instant)
      if (--limit <= 0 || (limit < 10000 && performance.now() > end)) break
    }
    if (instant && fadeDirty) {
      rock.uploadFade()
      fadeDirty = false
    }
  }
  function send(kind, extra = {}, callback = null) {
    calls.push(callback)
    worker.postMessage({ kind, epoch, ...extra })
  }
  worker.onmessage = ({ data: d }) => {
    if (d.message) {
      progress(d.message)
      return
    }
    const done = calls.shift()
    if (d.map) chart = d.map
    for (const id of d.evict || []) evict(id)
    for (const t of d.tiles) {
      const prev = queue.get(t.id)
      if (!t.runs && prev?.runs) {
        t.runs = prev.runs
        t.lamps = prev.lamps
      }
      queue.set(t.id, t)
    }
    if (d.bands.length) {
      for (const { offset, data } of d.bands) {
        light.set(data, offset)
        if (!d.map) rock.range(offset, data.length)
      }
      rock.upload()
    }
    if (d.kind === 'stream') {
      dirty = d.more
      streaming = false
    }
    if (d.kind === 'init' || d.kind === 'jump' || d.kind === 'reset') {
      commit(Infinity, true)
      if (fadeDirty) {
        rock.uploadFade()
        fadeDirty = false
      }
    }
    if (d.kind === 'edit') active--
    if (d.epoch === epoch) done?.(d)
  }
  send('init', { x: start.x, z: start.z, fx: 0, fz: -1, vx: 0, vz: 0 }, () =>
    ok(),
  )
  await ready
  URL.revokeObjectURL(url)
  function detail(p, forward = null, velocity = null) {
    if (streaming || jumping || active >= 2 || queue.size > 84) return
    const fx = forward ? forward.x : focusDirX,
      fz = forward ? forward.z : focusDirZ
    const turned = fx * focusDirX + fz * focusDirZ < 0.94
    if (!dirty && !turned && Math.hypot(p.x - focus.x, p.z - focus.z) < 2.5)
      return
    streaming = true
    focus.copy(p)
    focusDirX = fx
    focusDirZ = fz
    send('stream', {
      x: p.x,
      z: p.z,
      fx,
      fz,
      vx: velocity?.x ?? 0,
      vz: velocity?.z ?? 0,
    })
  }
  function change(p, r, type, apply) {
    const group = type === 'lift' ? new T.Group() : null
    edits.push({ p: { x: p.x, y: p.y, z: p.z }, r, type, apply, group })
    return group
  }
  function flush(dt = 0) {
    if (edits.length && active < 2) {
      const batch = edits.splice(0, 6)
      active++
      send(
        'edit',
        { edits: batch.map(({ p, r, type }) => ({ p, r, type })) },
        (d) => {
          d.results.forEach((res, j) => {
            const { apply, p, group } = batch[j]
            if (group && group.parent) {
              for (const data of res.pieces) {
                const m = new T.Mesh(geo(data), rock.material)
                m.position.set(-480 - p.x, -p.y, -480 - p.z)
                m.scale.setScalar(0.125)
                group.add(m)
              }
            }
            res.cores = res.cores.map((v) => new T.Vector3(...v))
            for (const bit of res.bits) bit[3] = palette[bit[3]]
            apply(res)
          })
        },
      )
    }
    commit(22)
    if (fading.size && dt > 0) {
      const step = dt / 0.42
      for (const [id, p] of fading) {
        const next = Math.min(1, p + step)
        const s = next * next * (3 - 2 * next)
        rock.fadeData[id] = Math.round(s * 255)
        if (next >= 1) fading.delete(id)
        else fading.set(id, next)
      }
      fadeDirty = true
    }
    if (fadeDirty) {
      rock.uploadFade()
      fadeDirty = false
    }
  }
  function jump(p) {
    jumping = true
    focus.copy(p)
    focusDirX = 0
    focusDirZ = -1
    return new Promise((resolve) =>
      send('jump', { x: p.x, z: p.z, fx: 0, fz: -1, vx: 0, vz: 0 }, () => {
        jumping = false
        resolve()
      }),
    )
  }
  function reset() {
    rock.clear()
    epoch++
    edits.length = 0
    return new Promise((resolve) => send('reset', {}, resolve))
  }
  function get(x, y, z) {
    x = Math.floor(x * 8) + N
    z = Math.floor(z * 8) + N
    y = Math.floor(y * 8)
    if (x < 0 || x >= N * 2 || z < 0 || z >= N * 2) return 0
    const tile = chunks.get(Math.floor(x / 96) + M * Math.floor(z / 96)),
      runs = tile?.runs
    const step = tile?.width === 96 ? 1 : 2
    const index =
      Math.floor((x % 96) / step) + Math.floor((z % 96) / step) * (96 / step)
    if (!runs) return 0
    const k = index
    for (let j = runs[k]; j < runs[k + 1]; j++) {
      const v = runs[j]
      if (y < (v & 1023)) return 0
      if (y < ((v >> 10) & 1023)) return v >>> 20
    }
    return 0
  }
  function top(x, z) {
    x = Math.floor(x * 8) + N
    z = Math.floor(z * 8) + N
    if (x < 0 || x >= N * 2 || z < 0 || z >= N * 2) return 0
    const tile = chunks.get(Math.floor(x / 96) + M * Math.floor(z / 96)),
      runs = tile?.runs
    const step = tile?.width === 96 ? 1 : 2
    const index =
      Math.floor((x % 96) / step) + Math.floor((z % 96) / step) * (96 / step)
    if (!runs) {
      const k = ((z >> 2) * H + (x >> 2)) * 4
      return (light[k + 2] * 256 + light[k + 3]) / 256
    }
    const i = index
    return runs[i] === runs[i + 1]
      ? 0
      : ((runs[runs[i + 1] - 1] >> 10) & 1023) * 0.125
  }
  function trace(pos, dir, far = 270) {
    for (let t = 0.15; t < far; t += 0.078) {
      const x = pos.x + dir.x * t,
        y = pos.y + dir.y * t,
        z = pos.z + dir.z * t
      if (y < 0 || get(x, y, z)) return new T.Vector3(x, Math.max(0, y), z)
    }
  }
  return {
    rock,
    change,
    flush,
    reset,
    detail,
    top,
    get,
    trace,
    jump,
    chart,
    chunks,
    bound: 480,
    get revision() {
      return revision
    },
    get pending() {
      return active + queue.size + edits.length
    },
    dispose: () => worker.terminate(),
  }
}
