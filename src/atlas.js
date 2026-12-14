import { palette } from './palette.js'
export const sites = [
  ['Highcourt', -344, -344, 66, 118],
  ['The Arena', 0, -344, 67, 90, 0.298],
  ['Redspire', 344, -344, 82, 122],
  ['Frosthold', -344, 0, 73, 114],
  ['Moonrise', 0, 0, 53, 85],
  ['The Foundry', 344, 0, 77, 113],
  ['Starfall', -344, 344, 79, 119],
  ['Elderwood', 0, 344, 85, 97, 0.258],
  ['Sunport', 344, 344, 70, 115],
  ['Ice fields', -173, -12, 68, 53],
  ['Volcano', 169, -15, 80, 79],
  ['Lake town', 0, 172, 59, 52],
  ['Ruins', 0, -170, 59, 57, 0.326],
  ['Orrery', -172, -172, 71, 85],
  ['Sunsteps', 172, -172, 64, 79],
  ['Windmills', -172, 172, 49, 51, 0.299],
  ['Glowcap', 172, 172, 62, 53, 0.34],
]
export function atlas(world, go) {
  const dialog = document.getElementById('atlas'),
    map = document.getElementById('chart'),
    ctx = map.getContext('2d')
  const img = ctx.createImageData(480, 480)
  const colors = palette.map((v) => v.getHex())
  for (let j = 0; j < world.chart.length; j++) {
    const c = colors[world.chart[j]],
      h =
        0.72 +
        0.15 *
          (world.top((j % 480) * 2 - 479, Math.floor(j / 480) * 2 - 479) / 50)
    img.data.set(
      [(c >> 16) * h, ((c >> 8) & 255) * h, (c & 255) * h, 255],
      j * 4,
    )
  }
  ctx.putImageData(img, 0, 0)
  for (const site of sites) {
    const [name, x, z] = site,
      b = document.createElement('button')
    b.textContent = name
    b.style.left = 50 + x / 9.6 + '%'
    b.style.top = 50 + z / 9.6 + '%'
    b.onclick = () => {
      dialog.close()
      go(site)
    }
    map.parentNode.appendChild(b)
  }
  document.getElementById('back').onclick = () => dialog.close()
  return (p) => {
    const pin = document.getElementById('here')
    pin.style.left = 50 + p.x / 9.6 + '%'
    pin.style.top = 50 + p.z / 9.6 + '%'
    if (dialog.open) dialog.close()
    else dialog.showModal()
  }
}
