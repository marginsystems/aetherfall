import * as T from 'three'
// Periodic, four-octave density field shared by all fire and smoke shaders.
function makeDensity() {
  const N = 96,
    data = new Uint8Array(N ** 3)
  let seed = 3884
  for (let octave = 0; octave < 4; octave++) {
    const size = 12 << octave,
      grid = Float32Array.from({ length: size ** 3 }, () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return (seed / 4294967296) * [122, 74, 38, 20][octave]
      })
    const smooth = (t) => t * t * (3 - 2 * t)
    for (let z = 0, k = 0; z < N; z++)
      for (let y = 0; y < N; y++) {
        const v = (y * size) / N,
          w = (z * size) / N,
          Y = Math.floor(v),
          Z = Math.floor(w)
        const a = (Z * size + Y) * size,
          b = (Z * size + ((Y + 1) % size)) * size,
          c = (((Z + 1) % size) * size + Y) * size,
          d = (((Z + 1) % size) * size + ((Y + 1) % size)) * size
        const f = smooth(v - Y),
          g = smooth(w - Z)
        const sample = (i) =>
          (grid[a + i] * (1 - f) + grid[b + i] * f) * (1 - g) +
          (grid[c + i] * (1 - f) + grid[d + i] * f) * g
        for (let x = 0; x < N; x++) {
          const u = (x * size) / N,
            X = Math.floor(u),
            e = smooth(u - X)
          data[k++] += Math.round(
            sample(X) * (1 - e) + sample((X + 1) % size) * e,
          )
        }
      }
  }
  const map = new T.Data3DTexture(data, N, N, N)
  map.format = T.RedFormat
  map.minFilter = map.magFilter = T.LinearFilter
  map.wrapS = map.wrapT = map.wrapR = T.RepeatWrapping
  map.needsUpdate = true
  return map
}
const density = { value: makeDensity() }
const turbulence = `
 uniform highp sampler3D density;
 float noise(vec3 p){return texture(density,p/12.).r;}
 float cloud(vec3 p){return noise(p);}
 vec3 flame(float t){
  vec3 c=mix(vec3(.112,.073,.13),vec3(.57,.076,.022),smoothstep(.08,.31,t));
  c=mix(c,vec3(1.,.26,.012),smoothstep(.28,.54,t));
  c=mix(c,vec3(1.,.77,.09),smoothstep(.51,.77,t));
  return mix(c,vec3(1.,1.,.87),smoothstep(.68,.94,t));
 }`
// A rolling volume of incandescent gas. The density field itself defines its outline.
export function plume(geometry, mode = 0) {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      density,
      seed: { value: Math.random() * 40 },
      age: { value: 0 },
      mode: { value: mode },
    },
    vertexShader: `varying vec2 q;
 void main(){q=uv*2.-1.;vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.);
 mv.xy+=position.xy*length(modelMatrix[0].xyz);
 gl_Position=projectionMatrix*mv;}`,
    fragmentShader:
      turbulence +
      `
 varying vec2 q;uniform float seed,age,mode;
 void main(){
  float radius=length(q);
  if(radius>1.)discard;
  float h=sqrt(max(.0,1.-radius*radius));
  vec3 p=vec3(q,h)*2.+vec3(.0,-age*1.8,seed+age*1.1);
  float a=cloud(p),b=cloud(p*2.25+a*2.45);
  float den=mix(a,b,.45);
  float edge=h+.91*(den-.48);
  float alpha=smoothstep(.25,.65,edge)*(1.-smoothstep(.58,1.,age));
  float hot=den*1.8+h*.45-age*1.54-.17-q.y*.14;
  float light=clamp(.15+.46*q.y+.38*q.x+den*.8,0.,1.);
  vec3 smoke=mix(vec3(.105,.084,.144),vec3(.43,.368,.381),light*light);
  smoke+=vec3(.36,.15,.045)*max(0.,.45-q.y)*(1.-age);
  vec3 c=mix(smoke,flame(hot),smoothstep(.05,.29,hot));
  if(mode==1.)c=mix(smoke*.6,vec3(.52,.62,.91),light*.6);
  if(mode==2.)c=mix(vec3(.35,.18,.15),vec3(.96,.68,.34),light);
  gl_FragColor=vec4(pow(c,vec3(2.1)),alpha*(mode==0.?.98:.62));
 }`,
  })
  return new T.Mesh(geometry, mat)
}
export function fireMesh(geometry) {
  return new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: { density, phase: { value: 0 } },
      vertexShader:
        turbulence +
        `varying vec3 q; varying float rim;
 void main(){
 q=position;vec3 p=position*(.93+.19*noise(q*4.));
 vec4 mv=modelViewMatrix*vec4(p,1.);
 rim=1.-abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz)));
 gl_Position=projectionMatrix*mv;
 }`,
      fragmentShader:
        turbulence +
        `varying vec3 q;varying float rim;uniform float phase;
 void main(){
 float fissure=abs(cloud(q*3.7+phase)-.51);
 float heat=.16+.12*noise(q*18.)+.72*pow(rim,1.35)+.92*(1.-smoothstep(.012,.063,fissure));
 gl_FragColor=vec4(pow(flame(heat),vec3(2.1)),1.);
 }`,
    }),
  )
}
export function coronas(geometry, tone, mode) {
  return new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: {
        color: { value: new T.Color(tone) },
        t: { value: 0 },
        mode: { value: mode },
      },
      vertexShader: `varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 q;uniform vec3 color;uniform float t,mode;
 void main(){
 float r=length(q),a=atan(q.y,q.x);
 if(r>1.)discard;
 float band=.78+.018*sin(a*13.+t*14.)+.009*sin(a*31.-t*8.);
 float b=abs(r-band);
 float h=exp(-b*67.)+.35*exp(-b*14.)+exp(-abs(b-.066)*185.)*.47;
 if(mode==1.){
  float arm=abs(sin(a*3.+r*11.-t*27.+sin(9.*a+r*23.)*.21));
  h=(.13+pow(1.-arm,3.)+.43*pow(1.-arm,20.))*(1.-smoothstep(.46,1.,r));
 }
 if(mode==2.){
  float rays=pow(abs(sin(14.*a+t*8.)),12.);
  h+=rays*.44*(1.-r)+exp(-abs(r-.35)*82.);
 }
 gl_FragColor=vec4(mix(color,vec3(1.),clamp(h-.65,0.,.58)),min(1.,h)*(1.-smoothstep(.48,1.,t)));
 }`,
    }),
  )
}
