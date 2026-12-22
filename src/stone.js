import * as T from 'three'
import { AETHER_BOUNCE_CUSTOM_GLSL, AETHER_BOUNCE_UNIFORMS } from './bounce.js'
import { skyLib } from './night.js'
export function stone(light, N, M = 80) {
  const BURN_SLOTS = 12,
    SPARK_SLOTS = 9,
    STAFF_SLOT = SPARK_SLOTS - 1
  const burn = Array.from({ length: BURN_SLOTS }, () => new T.Vector4()),
    burnHeat = new Float32Array(BURN_SLOTS),
    dusk = { value: 0 },
    skyDusk = { value: 0 },
    nightTime = { value: 0 }
  let ember = 0
  const depth = new T.DataTexture(light, N, N, T.RGBAFormat, T.UnsignedByteType)
  const fadeData = new Uint8Array(M * M)
  const chunkFade = new T.DataTexture(
    fadeData,
    M,
    M,
    T.RedFormat,
    T.UnsignedByteType,
  )
  chunkFade.minFilter = chunkFade.magFilter = T.LinearFilter
  chunkFade.wrapS = chunkFade.wrapT = T.ClampToEdgeWrapping
  chunkFade.needsUpdate = true
  const spark = Array.from({ length: SPARK_SLOTS }, () => new T.Vector4(0, 0, 0, 0)),
    tint = spark.map(() => new T.Color()),
    sparkPower = new Float32Array(SPARK_SLOTS),
    clock = { value: 0 }
  const hues =
    '000000 84b34b 589542 a6bd53 966149 74504b 605579 706583 766984 eeca81 1686b1 22afbf 63d5c5 583035 133e40 13514a 146854 ae3337 e25728 f2a839 ffe763 f3d9b9 dfbd99 998594 21264a 234888 3261a9 4f9fcc ffc856 97233a ef3546 ffb439 3c293c 46506a 866bb1 efefff ff8da1 ffeceb 547831 2c8a86 5fa544 c69d67 39384e 72d9fc eefcff 29976b ff4508 291936 c633ff 15efff ffffff'
      .split(' ')
      .map((s) => new T.Color('#' + s))
  const material = new T.ShaderMaterial({
    uniforms: {
      ...AETHER_BOUNCE_UNIFORMS,
      burn: { value: burn },
      burnHeat: { value: burnHeat },
      dusk,
      skyDusk,
      nightTime,
      chunkFade: { value: chunkFade },
      hues: { value: hues },
      depths: { value: depth },
      spark: { value: spark },
      sparkPower: { value: sparkPower },
      tint: { value: tint },
      clock,
    },
    vertexShader: `attribute float kind; varying vec3 w; varying float id;
 void main(){id=kind;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader:
      `varying vec3 w; varying float id;
 uniform vec3 hues[51]; uniform sampler2D depths; uniform sampler2D chunkFade;
 uniform vec4 spark[${SPARK_SLOTS}];uniform float sparkPower[${SPARK_SLOTS}];uniform vec3 tint[${SPARK_SLOTS}];
 uniform float clock,dusk,skyDusk,nightTime;uniform vec4 burn[${BURN_SLOTS}];uniform float burnHeat[${BURN_SLOTS}];` +
      skyLib +
      '\n' +
      AETHER_BOUNCE_CUSTOM_GLSL +
      `
 float grain(vec3 a){vec3 p=fract(a*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
 vec2 hm(vec2 v){vec4 h=texture2D(depths,v/${(N / 2).toFixed(1)}+.5)*255.;return h.xz+h.yw/256.;}
 void main(){
  vec3 n=normalize(cross(dFdx(w),dFdy(w)));
  vec3 q=w*8.-n*.01,cell=floor(q);
  int m=int(id+.5);
  vec3 c=hues[m];float d=distance(w,cameraPosition);
  vec3 L=normalize(vec3(1.,.94,-1.));
  vec3 a=w+n*.14;
  float sun=1.-smoothstep(.0,1.02,hm(a.xz+vec2(.23,-.23)).x-a.y-.22);
  float ao=0.;
  vec2 off=vec2(.46,0.);
  for(int j=0;j<4;j++){
    ao+=smoothstep(.05,1.8,hm(a.xz+off).y-a.y);
    ao+=.65*smoothstep(.1,5.,hm(a.xz+off*5.).y-a.y);
    off=vec2(off.y,-off.x);
  }
  float visibility=1.-ao*.09;
  vec3 sky=vec3(.102,.153,.395)*(.81+.25*n.y);
  vec3 direct=vec3(.29,.62,1.06)*(.14+.86*max(0.,dot(n,L)))*sun;
  vec3 bounce=vec3(.062,.024,.128)*max(0.,n.z+.27);
  float seed=grain(cell);vec3 block=floor(cell*.5);
  float size=length(fwidth(q));
  vec3 v=fract(q),edge=min(v,1.-v);
  float b=max(min(edge.x,edge.y),max(min(edge.y,edge.z),min(edge.x,edge.z)));
  float detail=1.-smoothstep(.32,2.3,size);
  if(m==21||m==22||m==23||m==7){
   vec3 brick=floor((cell+vec3(mod(cell.y,2.)*2.,0.,mod(cell.y,2.)*2.))/vec3(4.,1.,4.));
   c*=.84+.27*grain(brick);
  }
  if(m==25||m==26||m==45||m==17||m==29){
    c*=.67+.45*grain(floor((block+vec3(1.5*mod(block.y,2.),0.,0.))/vec3(3.,1.,3.)))+.18*mod(block.y,2.);
  }
  if(m==13||m==41){
    vec3 boards=floor(cell/vec3(2.,7.,2.));
    c*=.76+.34*grain(boards)+.18*grain(floor(cell*vec3(2.,.3,2.)));
  }
  if(m==7)c*=.8+.25*sin(cell.y*.12+.6*sin(w.x*.35)+sin(w.z*.37));
  c*=1.+(seed-.5)*mix(.06,.39,detail)+(.15*(1.-smoothstep(.015,.07,b))-.26*(1.-smoothstep(.002,.026,b)))*detail;
  if((m>=1&&m<=3)||(m>=14&&m<=16)||m==38||m==40){
    c.b+=c.g*.52;c.r*=.62;
  }
  vec3 albedo=c;
  c*=((sky+bounce)*visibility+direct)*(.72+.28*visibility);
  c*=1.-dusk*vec3(.42,.4,.25);
  c+=sampleAetherBounce(w,n,albedo)*(1.-dusk*vec3(.42,.4,.25));
  if(m==31)c=vec3(2.2,.56,.061)*(.84+seed*.42+.08*sin(clock*3.+cell.z));
  if(m==21||m==22||m==23||m==13||m==41){
    float lantern=length(vec3(abs(w.x)-3.25,w.y-25.5,mod(w.z+24.,5.5)-2.75));
    c+=vec3(.74,.31,.07)*exp(-.63*lantern)*(.87+.13*sin(clock*2.));
  }
  if(m==35)c+=vec3(.062,.078,.18);
  if(m==28)c+=vec3(.48,.18,.015);
  vec3 eye=normalize(cameraPosition-w);
  if(m>=10&&m<=12&&n.y>.9){
   float t=clock;
   float ripple=sin(w.z*6.+sin(w.x*1.7+t)+t*1.55)*sin(w.x*.87+sin(w.z*2.+t)+t*.74);
   vec3 r=reflect(-eye,normalize(vec3(.1*sin(w.z+t),1.,ripple*.27)));
   c=mix(c,vec3(.13,.34,.72),.48*pow(max(1.-max(.0,eye.y),0.),3.));
   c+=vec3(.2,.75,1.)*(pow(max(0.,dot(r,normalize(vec3(.47,.158,-1.)))),23.)+.39*smoothstep(.81,.99,ripple));
   c+=vec3(.95,.4,.062)*exp(-.55*abs(abs(w.x)-3.5))*(.42+.37*sin(5.*w.z+2.*ripple+clock));
  }
  if(m!=10&&m!=11&&m!=12){
   float charAmt=0.,emberAmt=0.;
   for(int j=0;j<${BURN_SLOTS};j++){
     if(burn[j].w<=0.)continue;float edge=abs(distance(w,burn[j].xyz)-burn[j].w);
     float ring=1.-smoothstep(.0,.92,edge);
     charAmt=max(charAmt,ring);
     emberAmt=max(emberAmt,ring*burnHeat[j]);
   }
   c=mix(c,vec3(.115,.052,.049),charAmt*.78);
   c+=vec3(1.85,.31,.028)*emberAmt*smoothstep(.58,.96,seed)*(.78+.22*sin(clock*4.3+cell.x+cell.z*.5));
  }
  for(int i=0;i<${SPARK_SLOTS};i++){
    if(sparkPower[i]<=.002||spark[i].w<=.01)continue;
    vec3 delta=spark[i].xyz-w;
    float glow=max(.0,1.-length(delta)/spark[i].w);
    c+=tint[i]*sparkPower[i]*glow*glow*(.34+max(0.,dot(n,normalize(delta+.001))))*2.1;
  }
  if(m==46||m==48){
   vec2 flow=w.xz+.13*w.y;
   float phase=clock*1.4;
   flow+=.39*vec2(sin(flow.y*1.7+phase),sin(flow.x*1.4-phase));
   float vein=abs(sin(flow.x*1.8+.42*phase)+cos(flow.y*2.2-phase*.37)+.5*sin(flow.y*3.+flow.x*4.2+phase));
   float h=exp(-vein*2.7);
   float lava=.62+.38*sin(phase+flow.y*.83+cos(flow.x*.96));
   c=(m==46?mix(vec3(.44,.012,.001),vec3(1.55,.19,.006),lava)+vec3(1.2,.54,.073)*h:
   vec3(.47,.007,1.)+vec3(.65,.39,.94)*h)*(.8+.33*seed);
  }
  if(m==49||m==50)c=vec3(.016,.68,1.42)*(.64+.32*seed+.21*sin(clock*3.+w.y*1.7));
  if(m==47)c+=vec3(.24,.026,.005)*smoothstep(.7,.96,seed);
  vec3 fog=mix(vec3(.098,.072,.286),vec3(.08,.246,.522),pow(max(0.,dot(-eye,normalize(vec3(.47,.158,-1.)))),7.));
  float haze=min(.86,1.-exp(-.000014*d*d));
  c=mix(c,fog*(1.-dusk*.68),haze);
  c+=vec3(.1,.32,.8)*pow(max(.0,dot(-eye,normalize(vec3(.47,.158,-1.)))),25.)*.23;
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  float appear=texture2D(chunkFade,(w.xz+480.)/960.).r;
  float skyMix=smoothstep(186.,258.,d);
  float dissolve=1.-appear*(1.-skyMix);
  if(dissolve>.001){
   vec3 horizon=skyColor(-eye,skyDusk,nightTime,smoothstep(.58,1.,dissolve));
   gl_FragColor.rgb=mix(gl_FragColor.rgb,horizon,dissolve);
  }
 }`,
  })
  let k = 0
  return {
    material,
    fadeData,
    uploadFade() {
      chunkFade.needsUpdate = true
    },
    scorch(p, r) {
      const idx = ember++ % BURN_SLOTS
      burn[idx].set(p.x, p.y, p.z, r)
      burnHeat[idx] = 1
    },
    heal(p, r) {
      for (let i = 0; i < BURN_SLOTS; i++) {
        const b = burn[i]
        if (Math.hypot(b.x - p.x, b.z - p.z) < r + b.w) {
          b.w = 0
          burnHeat[i] = 0
        }
      }
    },
    range(start, count) {
      depth.addUpdateRange(start, count)
    },
    upload() {
      depth.needsUpdate = true
    },
    burst(p, c, r) {
      k = (k + 1) % STAFF_SLOT
      spark[k].set(p.x, p.y + 2, p.z, r * 3.6)
      sparkPower[k] = 1.15
      tint[k].set(c)
    },
    staff(p, c) {
      spark[STAFF_SLOT].set(p.x, p.y, p.z, 5.2)
      sparkPower[STAFF_SLOT] = 1
      tint[STAFF_SLOT].set(c)
    },
    tick(dt, s, sky = s, t = clock.value + dt) {
      dusk.value = s
      skyDusk.value = sky
      nightTime.value = t
      clock.value += dt
      const radDecay = Math.exp(-0.55 * dt),
        powDecay = Math.exp(-2.35 * dt),
        coolDecay = Math.exp(-0.08 * dt)
      for (let i = 0; i < STAFF_SLOT; i++) {
        spark[i].w *= radDecay
        sparkPower[i] *= powDecay
      }
      for (let i = 0; i < BURN_SLOTS; i++) {
        if (burnHeat[i] > 0.08) burnHeat[i] = Math.max(0.08, burnHeat[i] * coolDecay)
      }
    },
    clear() {
      for (let i = 0; i < BURN_SLOTS; i++) {
        burn[i].w = 0
        burnHeat[i] = 0
      }
      for (let i = 0; i < SPARK_SLOTS; i++) {
        spark[i].w = 0
        sparkPower[i] = 0
      }
    },
  }
}
