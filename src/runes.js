export const spells = [
  [
    'Meteor Strike',
    '#ff853d',
    'Call down a blazing meteor.',
    '<path d="M9 22 31 4l-6 12 17-9-12 17 10-5-14 19A12 12 0 1 1 9 22Z" fill="currentColor" opacity=".45"/><path d="M5 28 15 16 12 23 30 5 26 16 43 7 31 24 38 22 27 37"/><circle cx="16" cy="32" r="11"/><path d="M10 32q2 6 8 6M19 20l5-6M32 32l10-7"/>',
  ],
  [
    'Thunderstorm',
    '#85caff',
    'Chain lightning across the ground.',
    '<path fill="currentColor" d="M27 4 9 27h12l-4 17 22-26H26Z"/><path d="m10 10 5 5-8 3M38 39l-6-5 9-4M37 6l-3 5M6 36l5-4"/>',
  ],
  [
    'Solar Nova',
    '#ffda5b',
    'Detonate a miniature sun.',
    '<circle cx="24" cy="24" r="10"/><circle cx="24" cy="24" r="6" fill="currentColor"/>' +
      Array.from(
        { length: 12 },
        (_, i) =>
          '<path transform="rotate(' +
          i * 30 +
          ' 24 24)" d="M22 11 24 ' +
          (i % 2 ? 6 : 2) +
          ' 26 11"/>',
      ).join(''),
  ],
  [
    'Singularity',
    '#ca92ff',
    'Pull blocks into a collapsing star.',
    '<circle cx="24" cy="24" r="10" fill="#161126"/><path d="M14 24C14 6 37 6 42 21M34 24C34 42 11 42 6 27M7 19C13 4 24 4 29 5M41 29C35 44 24 44 19 43"/><ellipse cx="24" cy="24" rx="22" ry="5" transform="rotate(-27 24 24)"/>',
  ],
  [
    'Glacier',
    '#82f7ff',
    'Raise a ridge of solid ice.',
    '<path d="M15 26 19 11 26 3 31 16 26 40 18 41ZM26 5 24 17 20 38M17 39 7 32 4 19 14 24M28 38 35 19 44 14 40 29 28 43 16 43M38 24 32 35"/>',
  ],
  [
    'Worldsplitter',
    '#ff719b',
    'Bore a tunnel with a ray of light.',
    '<path d="M7 40 29 15 35 20 7 40ZM10 30l11-13M17 38l12-10M32 5l2 8 9-3-6 7 6 6-10-2M12 8v9M8 12h8"/>',
  ],
  [
    'Rewind',
    '#7df3a3',
    'Restore a patch of the valley.',
    '<path d="M8 19A17 17 0 1 1 8 31M6 10l1 11 10-3M20 33c-2-13 7-10 13-18 1 13-1 16-11 16M19 35l9-11"/>',
  ],
  [
    'Cataclysm',
    '#ff5942',
    'Rain fire across an entire district.',
    '<path d="M23 4Q29 16 13 23L15 14Q-1 34 20 42C16 33 23 32 26 24Q34 33 28 42Q48 35 36 14L34 24Q34 11 23 4Z" fill="currentColor" opacity=".85"/><path d="M10 8 7 13M39 6l3 6M4 20l-1 5M43 29l1-8"/>',
  ],
  [
    'Caldera',
    '#ff6120',
    'Erupt molten rock and leave pools of lava.',
    '<path d="M4 41 16 21h15l13 20H4Z" fill="currentColor" opacity=".32"/><path d="M3 41 16 21h15l14 20M14 23l4 8 5-9 6 13 3-11M20 16Q12 3 5 14M27 16Q34 2 43 11M23 13V4M6 19l3 2M36 17l5 3"/>',
  ],
  [
    'Tempest',
    '#49f5db',
    'Send a roaring tornado through the valley.',
    '<path d="M4 13C5 2 43 1 44 11S8 23 6 14 34 6 38 11 18 17 13 13M41 18Q35 26 10 24M36 25Q31 31 15 30M31 32 19 36 24 38 20 44"/>',
  ],
  [
    'Void Rift',
    '#fa64fa',
    'Split a deep fault across the landscape.',
    '<path d="M30 3 12 23l11-2-9 23 23-30-12 4Z" fill="currentColor" opacity=".72"/><path d="M11 9l4 6M36 31l5 4M4 31l12-4M30 29l13-6M29 39l4 4"/>',
  ],
  [
    'Skybreak',
    '#92a2ff',
    'Lift the land and slam it into a crater.',
    '<path d="M4 24 25 17 44 24 24 32ZM4 24 17 39 25 44 44 24M24 32l1 11M24 13V3m-6 6 6-6 6 6M8 19V9m32 10V9"/>',
  ],
  [
    'Prism Laser',
    '#48eeff',
    'Sweep to cut a trench. Release a charged beam to detonate the last contact.',
    '<path d="M4 37 33 12 10 43ZM15 41 38 18M5 32 27 12M35 2l1 7 8-3-5 6 5 5-8-2-3 6-1-7-7-2 7-3Z"/><ellipse cx="14" cy="33" rx="4" ry="12" transform="rotate(-45 14 33)"/>',
  ],
]
export const ultimates = [
  ['Moonfall', 'Drop a fractured moon and leave a molten rim.'],
  ['Storm Cathedral', 'Link sixteen thunderbolts into a cage.'],
  ['Helios', 'Burn a spiral across the land with solar flares.'],
  ['Binary Collapse', 'Two black holes spiral into one.'],
  ['Winter Crown', 'Shatter an ice wall into the centre.'],
  ['Heaven’s Shears', 'Slice two crossing chasms.'],
  ['Last Hour', 'Destroy a ring of land, then wind time back.'],
  ['Skyfire', 'Drive three walls of meteors forward.'],
  ['Magma Delta', 'Split the ground into six rivers of lava.'],
  ['Four Winds', 'Unleash three more roaming tornadoes.'],
  ['The Maw', 'Tear open a gate that claws at the valley.'],
  ['Earth Choir', 'Hurl ten islands into the distance.'],
  ['Spectrum', 'Split the beam into seven excavating rays.'],
]
export const shortcuts = '1234567890QEL'
export const laser = spells.length - 1
export const el = (id) => document.getElementById(id)
export function ui(select, reset, muter) {
  document.title = 'Aetherfall • Moonrise'
  let viewport = document.createElement('meta')
  viewport.name = 'viewport'
  viewport.content = 'width=device-width, initial-scale=1'
  document.head.append(viewport)
  for (let [i, [name, color, description, path]] of spells.entries()) {
    for (let detail of [false, true]) {
      const btn = document.createElement('button')
      btn.className = detail ? 'spell' : 'slot'
      btn.title = name + ' — ' + description
      btn.ariaLabel = name
      btn.style.setProperty('--c', color)
      btn.innerHTML =
        '<svg viewBox="0 0 48 48">' +
        path +
        '</svg>' +
        (detail
          ? '<span><b>' +
            shortcuts[i] +
            ' ' +
            name +
            '</b>' +
            description +
            '<small>' +
            ultimates[i][0] +
            ' · ' +
            ultimates[i][1] +
            '</small></span>'
          : '<em>' + shortcuts[i] + '</em>')
      btn.onclick = () => {
        select(i)
        if (detail) el('book').close()
        btn.blur()
      }
      el(detail ? 'list' : 'bar').append(btn)
    }
  }
  el('help').onclick = () => el('book').showModal()
  el('close').onclick = () => el('book').close()
  el('reset').onclick = reset
  el('sound').onclick = () => muter()
  if (matchMedia('(pointer:coarse)').matches)
    el('manual').textContent =
      'Hold ↑ to fly forward, + to rise or − to dive. Drag to orbit the wizard. Tap to cast or hold still for up to 15 seconds to charge, slide to aim and release. Hold the laser to widen its beam. The circular arrow restores the whole valley.'
}
export { audio } from './resonance.js'
