import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const SRC = new URL('../src/', import.meta.url)

function firstArgument(code, start) {
  let depth = 0, end = start
  for (; end < code.length; end++) {
    if (code[end] === '(') depth++
    else if (code[end] === ')' && depth-- === 0) break
    else if (code[end] === ',' && depth === 0) break
  }
  return code.slice(start, end).trim()
}

const canGoNegative = base => /^1(?:\.0?)?\s*-(?!\s*clamp\()/.test(base) && /\bdot\(|\.[xyzw]\b/.test(base)

const unclamped = code => [...code.matchAll(/(?<!\.)\bpow\(/g)]
  .filter(m => canGoNegative(firstArgument(code, m.index + m[0].length)))
  .map(m => code.slice(0, m.index).split('\n').length)

test('the check tells an unclamped pow base from a clamped one', () => {
  assert.deepEqual(unclamped('pow(1.0 - max(dot(n, v), 0.0), 3.0)'), [1])
  assert.deepEqual(unclamped('\npow(1.-abs(dot(n,v)),3.)'), [2])
  assert.deepEqual(unclamped('pow(1.-max(.0,eye.y),3.)'), [1])
  assert.deepEqual(unclamped('pow(1.-v.y,.63)'), [1])
  assert.deepEqual(unclamped('pow(max(1.0 - max(dot(n, v), 0.0), 0.0), 3.0)'), [])
  assert.deepEqual(unclamped('pow(max(1.-v.y,0.),.63)'), [])
  assert.deepEqual(unclamped('pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0)'), [])
  assert.deepEqual(unclamped('pow(1.0 - r, 1.6) * dot(n, v)'), [])
  assert.deepEqual(unclamped('Math.pow(1 - p.x, 3)'), [])
})

test('no shader raises an unclamped 1.0 - dot() or 1.0 - v.y to a power', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.js'))
  assert.ok(files.includes('atelier.js'))
  assert.deepEqual(files.flatMap(f => unclamped(readFileSync(new URL(f, SRC), 'utf8')).map(line => `${f}:${line}`)), [])
})
