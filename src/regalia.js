import { nap as applyTextile } from './fibers.js'
import * as T from 'three'
const tau = Math.PI * 2
// Draw the solar emblem straight onto the mantle's UV pattern.
export function mantle(body) {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const g = c.getContext('2d')
  g.translate(512, 512)
  g.strokeStyle = g.fillStyle = '#ffdb86'
  g.lineJoin = 'round'
  function ink(points, w = 8, fill = false) {
    g.lineWidth = w
    g.beginPath()
    for (let [x, y] of points) g.lineTo(x, y)
    if (fill) g.fill()
    else g.stroke()
  }
  function star(x, y, s, col = '#fff2ab') {
    g.save()
    g.translate(x, y)
    g.scale(s, s)
    g.fillStyle = col
    ink(
      [
        [0, -1],
        [0.18, -0.18],
        [0.86, 0],
        [0.18, 0.18],
        [0, 1],
        [-0.18, 0.18],
        [-0.86, 0],
        [-0.18, -0.18],
      ],
      0,
      true,
    )
    g.restore()
  }
  function circle(x, y, r, w) {
    g.lineWidth = w
    g.beginPath()
    g.arc(x, y, r, 0, tau)
    g.stroke()
  }
  g.translate(0, -6)
  for (let dir of [-1, 1]) {
    g.save()
    g.scale(dir, 1)
    ink(
      [
        [258, -508],
        [324, -150],
        [459, 482],
      ],
      22,
    )
    ink(
      [
        [225, -508],
        [302, -95],
        [423, 463],
      ],
      5,
    )
    ink(
      [
        [0, 445],
        [172, 400],
        [301, 355],
        [444, 372],
      ],
      19,
    )
    ink(
      [
        [0, 407],
        [166, 369],
        [294, 322],
        [428, 338],
      ],
      6,
    )
    ink(
      [
        [0, 323],
        [95, 216],
        [212, 202],
        [162, 140],
        [303, -21],
      ],
      8,
    )
    for (let j = 0; j < 5; j++) star(220 + j * 26, 9 + j * 59, 12 + j * 2)
    g.restore()
  }
  circle(0, -20, 176, 9)
  circle(0, -20, 157, 3)
  for (let i = 0; i < 12; i++) {
    g.save()
    g.translate(0, -20)
    g.rotate((i * tau) / 12)
    star(0, -183, i % 3 ? 16 : 36)
    g.restore()
  }
  ink(
    [
      [0, -290],
      [108, -20],
      [0, 245],
      [-108, -20],
      [0, -290],
    ],
    11,
  )
  star(0, -20, 121)
  star(0, -20, 56, '#b5364b')
  star(0, -20, 27, '#fffdce')
  star(0, 337, 49)
  for (let j = 0; j < 90; j++)
    star(476 * Math.sin(j * 42), 482 * Math.cos(j * 11), j % 7 ? 3 : 12)
  for (let r of [211, 222]) circle(0, -20, r, 3)
  for (let j = 0; j < 24; j++) {
    let a = (j * tau) / 24
    star(217 * Math.sin(a), -20 + 217 * Math.cos(a), j % 3 ? 6 : 18)
  }
  // Double rows of visible saddle stitches and a bound edge.
  for (let side of [-1, 1]) {
    g.save()
    g.scale(side, 1)
    ink(
      [
        [500, -515],
        [500, 510],
        [0, 510],
      ],
      22,
    )
    g.setLineDash([7, 6])
    ink(
      [
        [482, -508],
        [482, 492],
        [0, 492],
      ],
      4,
    )
    ink(
      [
        [467, -508],
        [467, 476],
        [0, 476],
      ],
      2,
    )
    g.restore()
  }
  g.globalCompositeOperation = 'destination-over'
  const nap = g.createLinearGradient(0, -512, 0, 512)
  for (let [h, c] of [
    [0, '#101040'],
    [0.34, '#50279f'],
    [0.6, '#692582'],
    [0.9, '#203978'],
    [1, '#0d204a'],
  ])
    nap.addColorStop(h, c)
  g.fillStyle = nap
  g.fillRect(-512, -512, 1024, 1024)
  const fabric = new T.CanvasTexture(c)
  fabric.colorSpace = T.SRGBColorSpace
  fabric.anisotropy = 4
  body.material = body.material.clone()
  body.material.map = fabric
  body.material.color.set(0xffffff)
  const thread = { value: new T.Color() },
    beat = { value: 0 }
  applyTextile(body.material, 1.18, (s) => {
    Object.assign(s.uniforms, { thread, beat })
    s.fragmentShader =
      'uniform vec3 thread; uniform float beat;\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
     float goldStitch=smoothstep(.085,.48,diffuseColor.g);
     float selvedge=min(min(loom.x,1.-loom.x),loom.y);
     float border=1.-smoothstep(.018,.027,selvedge);
     float glint=.5+.5*sin(10.*loom.y+beat*2.+loom.x*3.);
     vec3 strand=mix(vec3(.058,.73,1.),vec3(1.,.51,.145),smoothstep(.26,.96,loom.y));
     vec3 gilding=mix(strand,vec3(.92,.51,.14),border);
     float glimmer=.38+.17*glint+beat*.16;
     // Keep the diffuse weave readable through the luminous inlay.
     diffuseColor.rgb=mix(diffuseColor.rgb,gilding*(.5+.38*grain.b),goldStitch);
     totalEmissiveRadiance+=goldStitch*((strand*glimmer+thread*beat*.23)*(1.-.77*border))*(.92+.53*ply.b);
     if(!gl_FrontFacing){
       diffuseColor.rgb*=vec3(.68,.46,.83);
       totalEmissiveRadiance*=.27;
     }
   `,
      )
  })
  return (t, c, p) => {
    thread.value.set(c)
    beat.value = 0.23 + 0.16 * Math.sin(t * 2.5) + p * 1.2
  }
}
export function makeStaff(scene, magic, hand) {
  const group = new T.Group()
  scene.add(group)
  group.add(hand)
  const gold = new T.MeshStandardMaterial({
    color: 0xffce73,
    emissive: 0x75401a,
    metalness: 0.25,
    roughness: 0.32,
  })
  const shaft = new T.MeshStandardMaterial({ color: 0x382447 })
  const bright = new T.MeshBasicMaterial({ color: 0xfff4bd })
  const gem = new T.MeshStandardMaterial({
    color: 0xffaa56,
    emissive: 0xff7524,
    emissiveIntensity: 0.68,
    flatShading: true,
  })
  function piece(geo, mat, y) {
    let b = new T.Mesh(geo, mat)
    b.position.y = y
    group.add(b)
    return b
  }
  piece(new T.CylinderGeometry(0.044, 0.023, 1.96, 12), shaft, -0.28)
  for (let y of [-1.25, -1.14, -0.57, -0.27, 0.38, 0.47, 0.61, 0.69])
    piece(new T.CylinderGeometry(0.064, 0.058, 0.046, 12), gold, y)
  piece(new T.OctahedronGeometry(0.095), gold, -1.29).scale.y = 1.8
  for (let k of [-1, 1]) {
    let curve = new T.CatmullRomCurve3(
      [
        [0, 0.38],
        [0.07, 0.63],
        [0.24, 0.83],
        [0.264, 1.045],
        [0.167, 1.22],
      ].map(([x, y]) => new T.Vector3(x * k, y, 0.01)),
    )
    piece(new T.TubeGeometry(curve, 25, 0.026, 8), gold, 0)
    piece(new T.OctahedronGeometry(0.052), bright, 1.22).position.x = 0.167 * k
  }
  const jewel = piece(new T.OctahedronGeometry(0.134), gem, 0.953)
  jewel.scale.y = 1.78
  const halo = piece(new T.TorusGeometry(0.314, 0.009, 6, 40), bright, 0.96)
  const shine = magic.glow(new T.Vector3(), 0xff9d43, 1.3)
  const meridian = piece(new T.TorusGeometry(0.349, 0.013, 8, 56), gold, 0.96)
  for (let i = 0; i < 6; i++) {
    let b = new T.Mesh(new T.OctahedronGeometry(i % 3 ? 0.026 : 0.056), bright)
    let a = (i * tau) / 6
    b.position.set(0.35 * Math.sin(a), 0.35 * Math.cos(a), 0)
    meridian.add(b)
  }
  for (let j = 0; j < 2; j++) {
    let points = Array.from(
      { length: 46 },
      (_, i) =>
        new T.Vector3(
          0.045 * Math.cos(i * 0.46 + j * Math.PI),
          -1.12 + i * 0.033,
          0.045 * Math.sin(i * 0.46 + j * Math.PI),
        ),
    )
    piece(
      new T.TubeGeometry(new T.CatmullRomCurve3(points), 74, 0.008, 5),
      gold,
      0,
    )
  }
  const prev = new T.Quaternion()
  const wrist = new T.Vector3(),
    inward = new T.Quaternion()
  let twist = 0
  let previousRig
  function updateStaff(t, grip, yaw, cast, color, power, roll, pose) {
    meridian.rotation.set(
      0.42 * Math.sin(t),
      0.48 * Math.cos(1.3 * t),
      t * 0.75,
    )
    shine.scale.setScalar(1.28 + power * 0.75)
    gem.emissiveIntensity = 0.94 + power * 0.86
    grip.getWorldPosition(group.position)
    group.rotation.set(
      -0.1 - cast * 1.1,
      yaw,
      roll - 0.24 - 0.08 * Math.sin(t * 1.7),
      'YXZ',
    )
    if (previousRig === pose.rig)
      group.quaternion.slerp(prev, Math.exp(-27 * pose.dt))
    // Project the forearm into the plane around the shaft. Pivot about
    // the wrist, so even an overhead flourish stays connected to the cuff.
    grip.parent.getWorldPosition(wrist)
    wrist
      .sub(group.position)
      .applyQuaternion(inward.copy(group.quaternion).invert())
    const angle = Math.atan2(wrist.z, Math.max(0.16, -wrist.x))
    twist = T.MathUtils.damp(twist, angle, 19, pose.dt)
    hand.rotation.y = twist
    wrist
      .set(0.098, 0, -0.009)
      .applyQuaternion(hand.quaternion)
      .applyQuaternion(group.quaternion)
    group.position.add(wrist)
    prev.copy(group.quaternion)
    previousRig = pose.rig
    jewel.rotation.y = t * 2
    halo.rotation.y = t * 1.5
    halo.rotation.x = 0.53
    gem.emissive.set(color)
    gem.color.set(color)
    shine.material.color.set(color)
    jewel.getWorldPosition(shine.position)
    return shine.position
  }
  updateStaff.group = group
  return updateStaff
}
