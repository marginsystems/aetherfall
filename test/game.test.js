import assert from 'node:assert/strict'
import test from 'node:test'
import { Scenes } from '../browser-scene.js'
import { sites } from '../src/atlas.js'
import { geology } from '../src/geology.js'
import { firmament, skyLib } from '../src/night.js'
import { spells, ultimates } from '../src/runes.js'

test('every spell has a finale and every destination has unique coordinates', () => {
  assert.equal(spells.length, 13)
  assert.equal(ultimates.length, spells.length)
  assert.equal(sites.length, 17)
  assert.equal(new Set(sites.map(([, x, z]) => x + ',' + z)).size, sites.length)
})

test('shared sky dissolve shader and self-contained geology worker stay consistent', () => {
  assert.ok(skyLib.includes('vec3 skyColor('))
  assert.ok(firmament.includes('skyColor(normalize(d),dusk,nightTime,1.)'))
  assert.doesNotMatch(geology.toString(), /\bimport\b/)
})

test('the portable scene dispatches hits once and cleans up on close', async () => {
  let score = 0
  let releases = 0
  const input = new EventTarget()
  const app = new Scenes({
    valley({ scope, events }) {
      scope.use({ dispose() { releases++ } })
      scope.on(input, 'cast', () => events.send('destroy', 5))
      events.on('destroy', n => { score += n })
      return {}
    },
  })
  await app.open('valley')
  input.dispatchEvent(new Event('cast'))
  await app.open('valley')
  input.dispatchEvent(new Event('cast'))
  app.close()
  input.dispatchEvent(new Event('cast'))
  assert.equal(score, 10)
  assert.equal(releases, 2)
})
