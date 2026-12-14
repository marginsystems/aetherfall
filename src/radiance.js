import * as T from 'three'
// Resolve the scene once, gather coloured highlights at three scales and
// composite in linear space. UI is drawn separately and stays sharp.
export function radiance(renderer, scope) {
  const target = (main = false) =>
    scope.use(
      new T.WebGLRenderTarget(1, 1, {
        depthBuffer: main,
        samples: main ? Math.min(renderer.capabilities.maxSamples, 4) : 0,
        colorSpace: main ? T.SRGBColorSpace : T.NoColorSpace,
      }),
    )
  const frame = target(true),
    levels = Array.from({ length: 4 }, () => target())
  const plane = scope.use(new T.PlaneGeometry(2, 2)),
    eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  function pass(uniforms, fragmentShader) {
    const mat = scope.use(
      new T.ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader:
          'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: 'varying vec2 st;' + fragmentShader,
      }),
    )
    return new T.Mesh(plane, mat)
  }
  const tex = { value: null },
    stepSize = { value: new T.Vector2() },
    isolate = { value: false }
  const blur = pass(
    { tex, stepSize, isolate },
    `
 uniform sampler2D tex;uniform vec2 stepSize;uniform bool isolate;
 vec3 tap(vec2 shift){
   vec3 c=texture2D(tex,st+stepSize*shift).rgb;
   float brightness=max(max(c.r,c.g),c.b);
   return isolate?c*smoothstep(.43,.97,brightness):c;
 }
 void main(){
   vec3 c=tap(vec2(0.))*4.;
   c+=tap(vec2(1.,1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(-1.,-1.));
   gl_FragColor=vec4(c*.125,1.);
 }`,
  )
  const paths = Array.from({ length: 4 }, () => new T.Vector4())
  const aspect = { value: 1 }
  const mix = pass(
    {
      shocks: { value: paths },
      aspect,
      base: { value: frame.texture },
      nearLight: { value: levels[1].texture },
      midLight: { value: levels[2].texture },
      mist: { value: levels[3].texture },
    },
    `
 uniform sampler2D base,nearLight,midLight,mist;uniform vec4 shocks[4];uniform float aspect;
 void main(){
  vec2 uv=st;
  vec2 scale=vec2(aspect,1.);
  vec2 disp=vec2(0.);
  for(int j=0;j<4;j++){
    vec4 shock=shocks[j];
    if(shock.w<=.001)continue;
    vec2 delta=(st-shock.xy)*scale;
    float d=length(delta),offset=(d-shock.z)/(.009+.12*shock.z);
    float band=offset*exp(-offset*offset);
    vec2 push=delta/max(.001,d)/scale*band*.035*shock.w;
    uv+=push;
    disp+=push;
  }
  vec3 c;
  float chroma=length(disp);
  if(chroma>.0004){
    vec2 shift=disp*.45;
    c=vec3(
      texture2D(base,uv+shift).r,
      texture2D(base,uv).g,
      texture2D(base,uv-shift).b
    );
  }else{
    c=texture2D(base,uv).rgb;
  }
  vec3 bloom=texture2D(nearLight,st).rgb*.39+texture2D(midLight,st).rgb*.35+texture2D(mist,st).rgb*.37;
  float gray=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(gray),c,1.085);
  c+=bloom*(1.-.86*c)*(.99-.56*smoothstep(.24,.96,gray))*vec3(1.,.93,1.07);
  gl_FragColor=vec4(max(vec3(0.),c),1.);
  #include <colorspace_fragment>
 }`,
  )
  renderer.info.autoReset = false
  const size = new T.Vector2()
  const origin = new T.Vector3()
  return (scene, camera, waves) => {
    aspect.value = camera.aspect
    for (let i = 0; i < paths.length; i++) {
      const w = waves[i],
        out = paths[i]
      out.w = 0
      if (!w) continue
      const depth = -origin.copy(w.p).applyMatrix4(camera.matrixWorldInverse).z
      if (depth < 2) continue
      origin.copy(w.p).project(camera)
      const t = w.t,
        extent = (w.r * camera.projectionMatrix.elements[5]) / depth
      out.set(
        0.5 + 0.5 * origin.x,
        0.5 + 0.5 * origin.y,
        extent * (1 - (1 - t) ** 2),
        Math.min(1, extent * 3) * (1 - t) ** 2,
      )
    }
    renderer.getDrawingBufferSize(size)
    frame.setSize(size.x, size.y)
    renderer.info.reset()
    renderer.setRenderTarget(frame)
    renderer.render(scene, camera)
    let prev = frame
    for (const level of levels) {
      level.setSize(Math.max(1, prev.width >> 1), Math.max(1, prev.height >> 1))
      tex.value = prev.texture
      isolate.value = prev === frame
      let radius = isolate.value ? 0.65 : 1.42
      stepSize.value.set(radius / prev.width, radius / prev.height)
      renderer.setRenderTarget(level)
      renderer.render(blur, eye)
      prev = level
    }
    renderer.setRenderTarget(null)
    renderer.render(mix, eye)
  }
}
