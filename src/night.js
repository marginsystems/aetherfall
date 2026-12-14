import * as T from 'three'
// Shared procedural night sky evaluation used by both the sky dome and the
// distant terrain horizon dissolve, so chunks materialize seamlessly out of
// the mist, aurora and starlight with zero hard silhouette edge.
export const skyLib = `
 float skyHash(vec2 u){
   vec3 x=fract(u.xyx*.1031);x+=dot(x,x.yzx+33.33);
   return fract((x.x+x.y)*x.z);
 }
 float skyNoise(vec2 p){
   vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
   return mix(mix(skyHash(i),skyHash(i+vec2(1.,0.)),f.x),mix(skyHash(i+vec2(0.,1.)),skyHash(i+1.),f.x),f.y);
 }
 float skyStars(vec2 uv,float grid,float nightTime){
   vec2 g=uv*grid,i=floor(g);
   float seed=skyHash(i);
   vec2 delta=fract(g)-vec2(.19+.6*skyHash(i+33.),.19+.6*skyHash(i-51.));
   float r=length(delta);
   float size=.026+.036*pow(seed,18.);
   float sparkle=.76+.24*sin(nightTime*(1.+seed)+seed*374.);
   float c=(1.-smoothstep(.0,size+.025,r))*sparkle;
   if(seed>.982)c+=.62*exp(-min(abs(delta.x),abs(delta.y))*57.-r*9.);
   return c*smoothstep(.79,.953,seed);
 }
 vec3 skyColor(vec3 n,float dusk,float nightTime,float starAmount){
   float y=max(0.,n.y);
   vec3 moon=normalize(vec3(.47,.158,-1.));
   vec2 uv=vec2(atan(n.x,-n.z),asin(clamp(n.y,-1.,1.)));
   float t=nightTime*.047;
   vec3 col=mix(vec3(.42,.38,.76),vec3(.092,.16,.42),smoothstep(-.055,.165,y));
   col=mix(col,vec3(.014,.026,.124),smoothstep(.11,.54,y));
   // Blend the two sides of the longitude seam behind the portrait.
   vec2 skyUV=vec2(uv.x+6.2831853,uv.y);
   float seam=1.-smoothstep(-3.141593,-2.65,uv.x);
   float mist=skyNoise(uv*5.)*.45+skyNoise(uv*11.)*.29+skyNoise(uv*25.)*.19+skyNoise(uv*78.)*.07;
   if(seam>0.)mist=mix(mist,skyNoise(skyUV*5.)*.45+skyNoise(skyUV*11.)*.29+skyNoise(skyUV*25.)*.19+skyNoise(skyUV*78.)*.07,seam);
   col+=vec3(.18,.058,.35)*pow(mist,1.8);
   // Aurora curtains, with a bright lower edge and a feathered violet crown.
   for(int j=0;j<2;j++){
     float x=uv.x+.61*float(j);
     float w=sin(x*6.+t)*.036+sin(10.*x+t*1.5)*.022;
     float h=uv.y-.152-.083*sin(x*3.+.5+t*.6)-w-.044*float(j);
     float band=exp(-abs(h)*mix(43.,10.,smoothstep(-.02,.02,h)))*(.59+.41*skyNoise(vec2(sin(x)*61.,t+cos(x)*61.)));
     col+=mix(vec3(.004,.44,.39),vec3(.32,.051,.55),smoothstep(.0,.14,h))*band*(.46+.52*sin(3.*x+1.5+t));
   }
   if(starAmount>.001){
     col+=vec3(.83,.94,1.)*(skyStars(uv,41.,nightTime)+skyStars(uv+1.1,78.,nightTime)*.7)*starAmount;
   }
   float dist=length(n-moon);
   col+=vec3(.11,.39,.69)*exp(-dist*9.)+vec3(.35,.68,1.)*exp(-dist*26.);
   col+=vec3(.15,.39,.56)*exp(-abs(dist-.074)*460.)*.37;
   if(starAmount>.001&&dist<.052){
     vec2 q=(n.xy-moon.xy)/.046;
     float maria=skyNoise(q*3.7)*.62+skyNoise(q*12.)*.27+skyNoise(q*20.)*.11;
     vec3 disc=mix(vec3(.48,.66,.93),vec3(.985,.995,1.),smoothstep(.345,.65,maria)+smoothstep(.032,.047,dist)*.4);
     col=mix(col,disc,(1.-smoothstep(.045,.0465,dist))*starAmount);
   }
   col*=1.-dusk*vec3(.52,.44,.32);
   return pow(max(col,vec3(0.)),vec3(2.2));
 }`
export const firmament =
  `varying vec3 d;uniform float dusk,nightTime;` +
  skyLib +
  `void main(){gl_FragColor=vec4(skyColor(normalize(d),dusk,nightTime,1.),1.);}`
// Collect light sources from actual windows, so shattering a tower also extinguishes its lights.
export function lights(scene, world) {
  const pos = [],
    size = []
  const add = (x, y, z, s) => {
    pos.push(x, y, z)
    size.push(s)
  }
  // Stream the surviving windows with their local mesh.
  const fixed = 7200
  for (let i = 0; i < fixed; i++) add(0, 0, 0, 0)
  for (let i = 0; i < 1630; i++) {
    let x = Math.sin(i * 231) * (i < 750 ? 91 : 219),
      z = Math.cos(i * 77) * (i < 750 ? 86 : 221)
    add(x, world.top(x, z) + 1 + (i % 45) * 0.29, z, -0.4)
  }
  // Ambient nocturnal aether motes that wrap seamlessly around the wizard in
  // every city and province, fading softly near the wrap boundary.
  const roam = 520
  for (let i = 0; i < roam; i++) {
    const u = ((Math.sin(i * 127.1 + 3.1) * 43758.5453) % 1 + 1) % 1
    const v = ((Math.sin(i * 269.5 + 7.7) * 43758.5453) % 1 + 1) % 1
    const w = ((Math.sin(i * 419.2 + 1.9) * 43758.5453) % 1 + 1) % 1
    add((u - 0.5) * 160, (w - 0.5) * 44, (v - 0.5) * 160, -1.35)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  const attr = new T.Float32BufferAttribute(size, 1)
  g.setAttribute('radius', attr)
  const clock = { value: 0 },
    scale = { value: 800 },
    anchor = { value: new T.Vector3() }
  const mat = new T.ShaderMaterial({
    uniforms: { clock, scale, anchor },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
 uniform float clock,scale;uniform vec3 anchor;attribute float radius;varying float shine,kind,moteTint;
 void main(){
  vec3 p=position;
  float phase=position.x*23.+position.y+position.z;
  bool roaming=radius<-1.;
  kind=step(0.,radius);
  moteTint=roaming?fract(sin(phase)*43758.5453):0.;
  float edgeFade=1.;
  if(roaming){
   vec3 rel=vec3(
    mod(position.x-anchor.x+80.,160.)-80.,
    mod(position.y-anchor.y+22.,44.)-22.,
    mod(position.z-anchor.z+80.,160.)-80.
   );
   p=anchor+rel+vec3(.9*sin(phase+clock*.75),1.1*cos(clock*.58+phase),.9*sin(clock*.47+phase*.37));
   float hd=length(rel.xz);
   edgeFade=(1.-smoothstep(48.,78.,hd))*(1.-smoothstep(14.,21.5,abs(rel.y)));
  }else if(kind==0.){
   p+=vec3(.68*sin(phase+clock),cos(clock*.74+phase),sin(clock*.41+phase*.1));
  }
  vec4 mv=modelViewMatrix*vec4(p,1.);
  float dist=length(p-cameraPosition);
  float distFade=kind>.5?(1.-smoothstep(140.,232.,dist)):(1.-smoothstep(168.,246.,dist));
  shine=radius==0.?0.:mix(.63+.37*sin(clock*1.63+phase),.9+.1*sin(phase+clock*3.5),kind)*distFade*edgeFade;
  mv.z+=kind*.85;
  gl_Position=projectionMatrix*mv;
  float rSize=roaming?.44:abs(radius);
  gl_PointSize=clamp(rSize*scale/max(1.,-mv.z),2.,155.);
 }`,
    fragmentShader: `
 varying float shine,kind,moteTint;
 void main(){
  if(shine<=.002)discard;
  vec2 uv=(gl_PointCoord-.5)*2.;float r=length(uv);
  float h=pow(max(0.,1.-r),3.);
  vec3 ambient=mix(vec3(.45,1.,.84),vec3(.78,.64,1.),smoothstep(.55,.95,moteTint));
  vec3 c=mix(ambient,vec3(1.,.261,.027),kind);
  gl_FragColor=vec4(c,h*shine*mix(1.45,.25,kind));
 }`,
  })
  const points = new T.Points(g, mat)
  points.frustumCulled = false
  scene.add(points)
  let revision = -1,
    refresh = -1,
    px = 1e6,
    pz = 1e6
  const places = g.attributes.position
  const candidates = []
  return (time, player) => {
    clock.value = time
    scale.value = innerHeight
    anchor.value.copy(player)
    if (
      time - refresh < 0.12 ||
      (revision === world.revision &&
        Math.abs(px - player.x) + Math.abs(pz - player.z) < 4)
    )
      return
    refresh = time
    px = player.x
    pz = player.z
    revision = world.revision
    candidates.length = 0
    for (const tile of world.chunks.values()) {
      const lamps = tile.lamps
      if (!lamps?.length) continue
      const d2 = (lamps[0] - px) ** 2 + (lamps[2] - pz) ** 2
      if (d2 > 256 * 256) continue
      candidates.push({ lamps, d2 })
    }
    candidates.sort((a, b) => a.d2 - b.d2)
    let n = 0
    for (const { lamps } of candidates) {
      for (let j = 0; j < lamps.length && n < fixed; j += 3) {
        places.setXYZ(n, lamps[j], lamps[j + 1], lamps[j + 2])
        attr.array[n++] = 4.35
      }
      if (n >= fixed) break
    }
    attr.array.fill(0, n, fixed)
    places.needsUpdate = attr.needsUpdate = true
  }
}
