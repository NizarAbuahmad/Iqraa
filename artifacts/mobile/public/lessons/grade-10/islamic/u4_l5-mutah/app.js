"use strict";
/* ---------- utils ---------- */
const T = THREE, $ = s => document.querySelector(s);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const sat = x => clamp(x, 0, 1);
const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = t => { t = sat(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const V3 = (x, y, z) => new T.Vector3(x, y, z);
const hf = n => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const JIT = (i, s) => (hf(i * 7.31 + s * 3.17) - .5) * 2;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);

/* ---------- quality ---------- */
const MOBILE = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 620;
const Q = MOBILE
  ? { dpr: 2, scale: .78, rings: 72, segs: 96, pcap: 900, bloom: 4, fxaa: false, nE: 20000, scrub: 2400 }
  : { dpr: 2, scale: 1, rings: 110, segs: 160, pcap: 2200, bloom: 5, fxaa: true, nE: 20000, scrub: 3800 };

/* ---------- renderer ---------- */
const canvas = $('#gl');
let renderer, GLOK = true;
try { renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }); } catch (e) { GLOK = false; }
const scene = new T.Scene();
const camera = new T.PerspectiveCamera(45, 1, .3, 60000);
let HDR = false;
if (GLOK) {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.dpr));
  renderer.autoClear = false;
  const gl = renderer.getContext();
  HDR = renderer.capabilities.isWebGL2 && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
}

/* ---------- shared uniforms ---------- */
const U = {
  uTime: { value: 0 }, uSunDir: { value: V3(1, .2, 0).normalize() }, uSunCol: { value: V3(1, 1, 1) },
  uSkyZen: { value: V3(.1, .1, .1) }, uSkyHor: { value: V3(.3, .3, .3) }, uAmb: { value: V3(.2, .2, .2) },
  uFogDen: { value: .0005 }, uSunGlow: { value: 1 }, uChart: { value: 0 }, uLamp: { value: 0 }, uCloud: { value: .3 }, uStars: { value: 0 },
  uLightning: { value: 0 }, uScat: { value: 0 }, uSunK: { value: 1 },
  uLPos: { value: [new T.Vector4(0, -9999, 0, 1), new T.Vector4(0, -9999, 0, 1), new T.Vector4(0, -9999, 0, 1), new T.Vector4(0, -9999, 0, 1)] },
  uLCol: { value: [V3(0, 0, 0), V3(0, 0, 0), V3(0, 0, 0), V3(0, 0, 0)] },
  uChartC: { value: V3(0, 0, 0) }
};
const mkU = extra => Object.assign({}, U, extra || {});

/* ---------- GLSL chunks ---------- */
const G_COMMON = `
uniform float uTime, uFogDen, uSunGlow, uChart, uScat, uSunK, uLamp;
uniform vec3 uSunDir, uSunCol, uSkyZen, uSkyHor, uAmb;
uniform vec4 uLPos[4]; uniform vec3 uLCol[4];
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1.,0.)),f.x), mix(hash12(i+vec2(0.,1.)),hash12(i+vec2(1.,1.)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }
float fbm2(vec2 p){ return .6*vnoise(p)+.4*vnoise(p*2.1+vec2(5.2,1.3)); }
vec3 skyBase(vec3 d){
  float h=clamp(d.y,0.,1.);
  vec3 c=mix(uSkyHor,uSkyZen,pow(h,.55));
  float sd=max(dot(d,uSunDir),0.);
  c+=uSunCol*uSunGlow*(pow(sd,5.)*.07+pow(sd,40.)*.28);
  return c;
}
vec3 ptScatter(vec3 wp){
  vec3 s=vec3(0.);
  for(int i=0;i<4;i++){ vec3 L=uLPos[i].xyz-wp; float r=uLPos[i].w; float a=1./(1.+dot(L,L)/(r*r)); s+=uLCol[i]*a*a; }
  return s;
}
vec3 ptLights(vec3 wp, vec3 n){
  vec3 s=vec3(0.);
  for(int i=0;i<4;i++){ vec3 L=uLPos[i].xyz-wp; float r=uLPos[i].w; float d2=dot(L,L); float a=1./(1.+d2/(r*r));
    s+=uLCol[i]*a*a*max(dot(n,L*inversesqrt(d2+1e-4))*.75+.25,0.); }
  return s;
}
vec3 applyFog(vec3 c, vec3 wp){
  vec3 v=wp-cameraPosition; float d=length(v);
  float f=1.-exp(-d*uFogDen);
  vec3 fc=skyBase(normalize(vec3(v.x,max(v.y,0.)*.25+d*.03,v.z)));
  fc+=ptScatter(mix(cameraPosition,wp,.65))*uScat;
  return mix(c,fc,f);
}
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;

/* ---------- the ground: a sum of slow sine hills, flat where the armies meet, a dry wadi to the north ---------- */
const TW = [[11, .0023, .0017, 1.3], [8, .0041, -.0029, 2.1], [5, -.0067, .0052, .7], [2.6, .013, .0109, 4.0], [1.5, .029, -.023, 1.0], [.8, .061, .047, 2.2]];
const f1 = n => Number.isInteger(n) ? n.toFixed(1) : String(n);
function H(x, z) {
  let h = 0; for (const w of TW) h += w[0] * Math.sin(w[1] * x + w[2] * z + w[3]);
  const d = Math.hypot(x, z);
  h *= .12 + .88 * smooth(350, 1500, d);
  const zc = -40 + 22 * Math.sin(x * .0045), t = (z - zc) / 34; h -= 7 * Math.exp(-t * t);
  h += smooth(3200, 8000, d) * (60 + 90 * (.5 + .5 * Math.sin(Math.atan2(z, x) * 4 + 1.3)));
  return h;
}
const G_TERR = `
float terrH(vec2 p){
  float h=0.;
  ${TW.map(w => `h+=${f1(w[0])}*sin(${f1(w[1])}*p.x+${f1(w[2])}*p.y+${f1(w[3])});`).join('\n  ')}
  float d=length(p);
  h*=.12+.88*smoothstep(350.,1500.,d);
  float zc=-40.+22.*sin(p.x*.0045); float t=(p.y-zc)/34.; h-=7.*exp(-t*t);
  h+=smoothstep(3200.,8000.,d)*(60.+90.*(.5+.5*sin(atan(p.y,p.x)*4.+1.3)));
  return h;
}`;

/* ---------- sky ---------- */
const sky = new T.Mesh(new T.SphereGeometry(30000, 32, 16), new T.ShaderMaterial({
  uniforms: mkU(), side: T.BackSide, depthWrite: false, depthTest: false,
  vertexShader: `varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); gl_Position=p.xyww; }`,
  fragmentShader: G_COMMON + `
    varying vec3 vDir; uniform float uCloud, uStars, uLightning;
    void main(){
      vec3 d=normalize(vDir); vec3 c;
      if(d.y<0.){ c=skyBase(normalize(vec3(d.x,.03,d.z))); }
      else {
        c=skyBase(d);
        float sd=max(dot(d,uSunDir),0.);
        c+=uSunCol*uSunGlow*(smoothstep(.99945,.9998,sd)*5.+pow(sd,700.)*1.2);
        vec2 p=d.xz/(d.y+.14);
        float n=fbm(p*1.3+vec2(uTime*.004,0.)), n2=fbm2(p*3.4-vec2(uTime*.007,3.));
        float cov=smoothstep(1.-uCloud,1.2-uCloud*.7,n*.8+n2*.3);
        vec3 cc=mix(uSkyHor*1.1,uSkyZen*.7+uAmb*.5,.45+.4*n2);
        cc+=uSunCol*uSunGlow*.22*pow(sd,3.)*(1.-n2);
        float cm=cov*smoothstep(0.,.1,d.y)*.9;
        c=mix(c,cc,cm);
        if(uStars>0.){ vec3 q=d*170.; vec3 id=floor(q); float h=hash12(id.xy+id.z*31.7); vec3 f=fract(q)-.5;
          float s=smoothstep(.16,.0,length(f))*step(.975,h);
          c+=vec3(.85,.92,1.)*s*uStars*(.55+.45*sin(uTime*1.7+h*90.))*smoothstep(.02,.25,d.y)*(1.-cm)*2.; }
      }
      gl_FragColor=vec4(c,1.);
    }`
}));
sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

/* ---------- terrain (also the parchment of the map) ---------- */
const terrain = (() => {
  const R = Q.rings, S = Q.segs, pos = new Float32Array((R + 1) * S * 3), idx = [];
  for (let i = 0; i <= R; i++) {
    const r = i === 0 ? 0 : 1.6 * (Math.exp(i / R * 9.75) - 1) + i * .9;
    for (let j = 0; j < S; j++) { const a = j / S * Math.PI * 2, o = (i * S + j) * 3; pos[o] = Math.cos(a) * r; pos[o + 1] = 0; pos[o + 2] = Math.sin(a) * r; }
  }
  for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + (j + 1) % S, c = a + S, d = b + S; idx.push(a, c, b, b, c, d); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new T.ShaderMaterial({
    uniforms: mkU({ uCenter: { value: new T.Vector2() }, uRose: { value: new T.Vector2() }, uRoseS: { value: .16 } }), side: T.DoubleSide, extensions: { derivatives: true },
    vertexShader: G_COMMON + G_TERR + `
      uniform vec2 uCenter; varying vec3 vW; varying vec3 vN;
      void main(){ vec2 p=position.xz+uCenter; float r=length(position.xz); float k=1.-uChart;
        float h=terrH(p)*k; float e=max(2.,r*.012);
        float hx=terrH(p+vec2(e,0.))*k, hz=terrH(p+vec2(0.,e))*k;
        vN=normalize(vec3(-(hx-h)/e,1.,-(hz-h)/e)); vW=vec3(p.x,h,p.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
    fragmentShader: G_COMMON + `
      varying vec3 vW; varying vec3 vN; uniform vec3 uChartC; uniform vec2 uRose; uniform float uRoseS;
      vec3 chart(vec2 p){
        float gw=max(fwidth(p.x),fwidth(p.y))+1e-3;
        float paper=fbm(p*.0035)*.6+fbm2(p*.03)*.3+vnoise(p*.5)*.1;
        vec3 col=mix(vec3(.50,.39,.24),vec3(.80,.68,.47),paper);
        col*=.8+.35*fbm(p*.0011+3.);
        vec3 ink=vec3(.20,.13,.07);
        vec2 gp=abs(fract(p/60.-.5)-.5)*60.; col=mix(col,ink,(1.-smoothstep(0.,gw*1.3,min(gp.x,gp.y)))*.13);
        vec2 r=(p-uRose)/uRoseS; float rl=length(r), a=atan(r.y,r.x)/6.2831853;
        float seg=abs(fract(a*16.-.5)-.5)/16.*6.2831853*rl;
        col=mix(col,ink,(1.-smoothstep(0.,gw*1.2,seg))*.07*smoothstep(230.,300.,rl));
        float ring=min(abs(rl-225.),abs(rl-205.)); col=mix(col,ink,(1.-smoothstep(0.,gw*1.4,ring))*.55);
        float a8=abs(fract(a*8.)-.5)*2., a4=abs(fract(a*4.)-.5)*2.;
        float star=max(step(rl,mix(60.,200.,pow(a4,6.))),step(rl,mix(45.,130.,pow(a8,6.))));
        col=mix(col,mix(ink,vec3(.45,.16,.08),step(.5,fract(a*8.+.25))),star*.62);
        vec2 c=p-uChartC.xz; float lamp=exp(-dot(c,c)/(uChartC.y*uChartC.y));
        return col*(.16+.86*lamp)*vec3(1.08,.93,.72);
      }
      void main(){
        vec3 V=cameraPosition-vW; float dist=length(V); V/=dist; vec3 n=normalize(vN);
        vec3 c=vec3(0.);
        if(uChart<.999){
          vec2 p=vW.xz;
          float n1=fbm(p*.0018), n2=fbm2(p*.02), n3=vnoise(p*.4);
          vec3 sand=mix(vec3(.60,.48,.31),vec3(.77,.65,.44),n1);
          float slope=1.-n.y;
          vec3 rock=mix(vec3(.42,.34,.25),vec3(.54,.45,.33),n2);
          c=mix(sand,rock,smoothstep(.03,.16,slope+.05*(n2-.5)));
          c*=.84+.26*n2; c*=.93+.14*n3;
          vec2 f=fract(p*.2)-.5; float sp=step(.9,hash12(floor(p*.2)))*smoothstep(.45,.15,length(f));
          c=mix(c,vec3(.32,.31,.19),sp*.6*smoothstep(1100.,200.,dist));
          c=mix(c,c*vec3(1.06,1.0,.9)+.02,smoothstep(-2.5,-6.,vW.y)*.6);
          float ndl=max(dot(n,uSunDir),0.);
          vec3 lit=uAmb*(.8+.4*n.y)+uSunCol*uSunK*ndl;
          c=c*lit+c*ptLights(vW,n);
          c=applyFog(c,vW);
        }
        if(uChart>.001) c=mix(c,chart(vW.xz),uChart);
        gl_FragColor=vec4(c,1.);
      }`
  });
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = -5; scene.add(mesh);
  return mesh;
})();

/* ---------- post: bloom + tone + grain + vignette (+fxaa) ---------- */
const Post = (() => {
  if (!GLOK) return null;
  const fsScene = new T.Scene(), fsCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), null); quad.frustumCulled = false; fsScene.add(quad);
  const VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
  const mk = (fs, u, blend) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, blending: blend || T.NoBlending });
  const type = HDR ? T.HalfFloatType : T.UnsignedByteType;
  const rt = (depth, ty) => new T.WebGLRenderTarget(4, 4, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, type: ty || type, depthBuffer: !!depth, stencilBuffer: false });
  const main = rt(true), ldr = rt(false, T.UnsignedByteType), mips = [];
  for (let i = 0; i < Q.bloom; i++) mips.push(rt(false));
  const pre = mk(`varying vec2 vUv; uniform sampler2D tex; uniform vec2 px; uniform float thr;
    void main(){ vec3 c=(texture2D(tex,vUv+px*vec2(-1.,-1.)).rgb+texture2D(tex,vUv+px*vec2(1.,-1.)).rgb+texture2D(tex,vUv+px*vec2(-1.,1.)).rgb+texture2D(tex,vUv+px*vec2(1.,1.)).rgb)*.25;
      c=min(c,vec3(24.)); float b=max(c.r,max(c.g,c.b)); float w=max(b-thr,0.)/max(b,1e-4); gl_FragColor=vec4(c*w*w,1.); }`,
    { tex: { value: null }, px: { value: new T.Vector2() }, thr: { value: 1 } });
  const down = mk(`varying vec2 vUv; uniform sampler2D tex; uniform vec2 px;
    void main(){ vec3 c=texture2D(tex,vUv).rgb*4.; c+=texture2D(tex,vUv+px*vec2(-1.,-1.)).rgb+texture2D(tex,vUv+px*vec2(1.,-1.)).rgb+texture2D(tex,vUv+px*vec2(-1.,1.)).rgb+texture2D(tex,vUv+px*vec2(1.,1.)).rgb; gl_FragColor=vec4(c*.125,1.); }`,
    { tex: { value: null }, px: { value: new T.Vector2() } });
  const up = mk(`varying vec2 vUv; uniform sampler2D tex; uniform vec2 px; uniform float k;
    void main(){ vec3 c=texture2D(tex,vUv+px*vec2(-2.,0.)).rgb+texture2D(tex,vUv+px*vec2(2.,0.)).rgb+texture2D(tex,vUv+px*vec2(0.,-2.)).rgb+texture2D(tex,vUv+px*vec2(0.,2.)).rgb;
      c+=2.*(texture2D(tex,vUv+px*vec2(-1.,-1.)).rgb+texture2D(tex,vUv+px*vec2(1.,-1.)).rgb+texture2D(tex,vUv+px*vec2(-1.,1.)).rgb+texture2D(tex,vUv+px*vec2(1.,1.)).rgb);
      gl_FragColor=vec4(c/12.*k,1.); }`,
    { tex: { value: null }, px: { value: new T.Vector2() }, k: { value: 1 } }, T.AdditiveBlending);
  const FILM = `
    uniform float uGrain, uTime2, uVig, uFade, uFlash, uRain; uniform vec2 uRes;
    float h12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
    vec3 film(vec3 c, vec2 uv){
      vec2 q=(uv-.5)*vec2(min(uRes.x/uRes.y,1.),min(uRes.y/uRes.x,1.)*1.0)*2.;
      float v=smoothstep(.35,1.55,length(q)); c*=1.-uVig*v;
      float t=floor(uTime2*24.); float g=h12(gl_FragCoord.xy+t*17.13)+h12(gl_FragCoord.xy*1.37-t*7.7)-1.;
      float l=dot(c,vec3(.3,.5,.2)); c+=g*uGrain*(.35+.65*smoothstep(.0,.25,l)*(1.-.5*l));
      c=mix(c,vec3(1.,.97,.9),uFlash); c*=1.-uFade;
      return c;
    }`;
  const comp = mk(`varying vec2 vUv; uniform sampler2D tScene, tBloom; uniform float uBloom, uExp, uSat, uCon; uniform vec3 uTint; uniform float uFinal;
    ${FILM}
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){
      vec3 c=texture2D(tScene,vUv).rgb; vec3 b=texture2D(tBloom,vUv).rgb;
      c=(c+b*uBloom)*uExp*uTint;
      c=aces(c); c=pow(c,vec3(1./2.2));
      float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,uSat); c=(c-.5)*uCon+.5;
      c=max(c,0.);
      if(uFinal>.5) c=film(c,vUv);
      gl_FragColor=vec4(c,1.);
    }`, {
    tScene: { value: null }, tBloom: { value: null }, uBloom: { value: .5 }, uExp: { value: 1 }, uSat: { value: 1 }, uCon: { value: 1 }, uTint: { value: V3(1, 1, 1) }, uFinal: { value: 1 },
    uGrain: { value: .05 }, uTime2: U.uTime, uVig: { value: .5 }, uFade: { value: 1 }, uFlash: { value: 0 }, uRain: { value: 0 }, uRes: { value: new T.Vector2(1, 1) }
  });
  const fxaa = mk(`varying vec2 vUv; uniform sampler2D tex; uniform vec2 px;
    ${FILM}
    float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
    void main(){
      vec3 m=texture2D(tex,vUv).rgb;
      float nw=lum(texture2D(tex,vUv+px*vec2(-1.,-1.)).rgb), ne=lum(texture2D(tex,vUv+px*vec2(1.,-1.)).rgb), sw=lum(texture2D(tex,vUv+px*vec2(-1.,1.)).rgb), se=lum(texture2D(tex,vUv+px*vec2(1.,1.)).rgb), lm=lum(m);
      float mn=min(lm,min(min(nw,ne),min(sw,se))), mx=max(lm,max(max(nw,ne),max(sw,se)));
      vec2 d=vec2(-((nw+ne)-(sw+se)), (nw+sw)-(ne+se));
      float red=max((nw+ne+sw+se)*.03125,.0078125); float rm=1./(min(abs(d.x),abs(d.y))+red);
      d=clamp(d*rm,vec2(-8.),vec2(8.))*px;
      vec3 a=.5*(texture2D(tex,vUv+d*(1./3.-.5)).rgb+texture2D(tex,vUv+d*(2./3.-.5)).rgb);
      vec3 b=a*.5+.25*(texture2D(tex,vUv+d*-.5).rgb+texture2D(tex,vUv+d*.5).rgb);
      float lb=lum(b); vec3 c=(lb<mn||lb>mx)?a:b;
      gl_FragColor=vec4(film(c,vUv),1.);
    }`, { tex: { value: null }, px: { value: new T.Vector2() }, uGrain: comp.uniforms.uGrain, uTime2: U.uTime, uVig: comp.uniforms.uVig, uFade: comp.uniforms.uFade, uFlash: comp.uniforms.uFlash, uRain: comp.uniforms.uRain, uRes: comp.uniforms.uRes });
  let W = 4, H2 = 4, scale = Q.scale;
  function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); }
  function resize() {
    const pr = renderer.getPixelRatio(), cw = Math.max(2, Math.floor(innerWidth * pr)), ch = Math.max(2, Math.floor(innerHeight * pr));
    W = Math.max(2, Math.round(cw * scale)); H2 = Math.max(2, Math.round(ch * scale));
    main.setSize(W, H2); ldr.setSize(W, H2);
    let w = W, h = H2; for (const m of mips) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); m.setSize(w, h); }
    comp.uniforms.uRes.value.set(cw, ch);
  }
  function render() {
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
    pre.uniforms.tex.value = main.texture; pre.uniforms.px.value.set(.5 / W, .5 / H2); pass(pre, mips[0]);
    for (let i = 1; i < mips.length; i++) { down.uniforms.tex.value = mips[i - 1].texture; down.uniforms.px.value.set(.5 / mips[i - 1].width, .5 / mips[i - 1].height); pass(down, mips[i]); }
    for (let i = mips.length - 1; i > 0; i--) { up.uniforms.tex.value = mips[i].texture; up.uniforms.px.value.set(.5 / mips[i].width, .5 / mips[i].height); pass(up, mips[i - 1]); }
    comp.uniforms.tScene.value = main.texture; comp.uniforms.tBloom.value = mips[0].texture;
    if (Q.fxaa) { comp.uniforms.uFinal.value = 0; pass(comp, ldr); fxaa.uniforms.tex.value = ldr.texture; fxaa.uniforms.px.value.set(1 / W, 1 / H2); pass(fxaa, null); }
    else { comp.uniforms.uFinal.value = 1; pass(comp, null); }
  }
  return { resize, render, u: comp.uniforms, pre, get scale() { return scale; }, set scale(v) { scale = v; resize(); }, main, mips };
})();

/* ---------- point lights (slot 0 is the steady lamp, 1..3 are flashes) ---------- */
const LIGHTS = [0, 1, 2, 3].map(() => ({ life: 0, dur: 1, col: V3(0, 0, 0) }));
function setLamp(x, y, z, r, g, b, rad) { U.uLPos.value[0].set(x, y, z, rad); U.uLCol.value[0].set(r, g, b); }
let flashSlot = 1;
function flash(x, y, z, r, g, b, rad, dur) { const i = flashSlot; flashSlot = flashSlot % 3 + 1; U.uLPos.value[i].set(x, y, z, rad); LIGHTS[i].col.set(r, g, b); LIGHTS[i].life = LIGHTS[i].dur = dur; }
function tickLights(dt) { for (let i = 1; i < 4; i++) { const L = LIGHTS[i]; if (L.life > 0) { L.life -= dt; const k = Math.max(L.life / L.dur, 0); U.uLCol.value[i].copy(L.col).multiplyScalar(k * k * k); } else U.uLCol.value[i].set(0, 0, 0); } }

/* ---------- particles: dust, glints, flames, smoke ---------- */
const P = (() => {
  const N = Q.pcap, g = new T.InstancedBufferGeometry(), q = new T.PlaneGeometry(1, 1);
  g.index = q.index; g.setAttribute('position', q.attributes.position);
  const A = {}, add = (n, s) => { A[n] = new T.InstancedBufferAttribute(new Float32Array(N * s), s); A[n].setUsage(T.DynamicDrawUsage); g.setAttribute(n, A[n]); };
  add('aP', 3); add('aV', 3); add('aT', 4); add('aC', 4); add('aM', 4);
  for (let i = 0; i < N; i++) A.aT.array[i * 4] = -1e6, A.aT.array[i * 4 + 1] = 1;
  g.instanceCount = N;
  const m = new T.ShaderMaterial({
    uniforms: mkU({ uWind: { value: V3(2.2, 0, .7) } }), transparent: true, depthWrite: false,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation,
    vertexShader: G_COMMON + `
      attribute vec3 aP, aV; attribute vec4 aT, aC, aM; uniform vec3 uWind;
      varying vec2 vUv; varying vec4 vC; varying vec3 vW; varying float vK, vSeed, vType;
      void main(){
        float age=uTime-aT.x, k=age/aT.y; vUv=position.xy*2.; vK=k; vC=vec4(aC.rgb,aM.w); vSeed=aM.z; vType=aC.w; vW=aP;
        if(age<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
        float dr=aM.y, tt=dr>0.?(1.-exp(-dr*age))/dr:age;
        vec3 c=aP+aV*tt+vec3(0.,-.5*aM.x*age*age,0.)+uWind*age*smoothstep(0.,2.5,age)*step(aC.w,.5);
        float s=mix(aT.z,aT.w,pow(k,.6));
        float rot=aM.z*6.283+age*((aC.w>1.5&&aC.w<2.5)?11.*(aM.z-.5):.1*(aM.z-.5));
        float cr=cos(rot), sr=sin(rot);
        vec4 mv=viewMatrix*vec4(c,1.); mv.xy+=mat2(cr,-sr,sr,cr)*position.xy*s;
        vW=c; gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: G_COMMON + `
      varying vec2 vUv; varying vec4 vC; varying vec3 vW; varying float vK, vSeed, vType;
      void main(){
        float r=length(vUv); if(r>1.) discard;
        float fin=smoothstep(0.,.07,vK), fout=1.-smoothstep(.5,1.,vK);
        if(vType<.5){
          float n=fbm2(vUv*1.5+vSeed*37.+vec2(0.,vK*1.3));
          float a=smoothstep(1.,.1,r+(n-.5)*.75)*vC.a*fin*fout;
          vec3 lit=uAmb*1.7+uSunCol*uSunK*(.3+.35*n)+ptScatter(vW)*1.5;
          vec3 col=applyFog(vC.rgb*lit*(.65+.55*n),vW);
          gl_FragColor=vec4(col*a,a);
        } else if(vType<1.5){
          float g=pow(1.-r,2.4)*(1.-vK); gl_FragColor=vec4(vC.rgb*g*vC.a,0.);
        } else {
          float n=vnoise(vUv*3.+vSeed*50.); float a=smoothstep(1.,.2,r)*n*vC.a*fout*fin;
          vec3 col=vC.rgb*(uAmb*2.4+uSunCol*uSunK*.8+ptScatter(vW)); gl_FragColor=vec4(applyFog(col,vW)*a,a);
        }
      }`
  });
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 20; scene.add(mesh);
  let head = 0, dirty = false;
  function spawn(x, y, z, vx, vy, vz, life, s0, s1, r, gr, b, type, grav, drag, alpha) {
    const i = head; head = (head + 1) % N;
    A.aP.array.set([x, y, z], i * 3); A.aV.array.set([vx, vy, vz], i * 3);
    A.aT.array.set([U.uTime.value, life, s0, s1], i * 4); A.aC.array.set([r, gr, b, type], i * 4);
    A.aM.array.set([grav || 0, drag || 0, Math.random(), alpha == null ? 1 : alpha], i * 4); dirty = true;
  }
  function flush() { if (dirty) { for (const k in A) A[k].needsUpdate = true; dirty = false; } }
  function clear() { for (let i = 0; i < N; i++) A.aT.array[i * 4] = -1e6; dirty = true; }
  return { spawn, flush, clear, mesh, wind: m.uniforms.uWind.value, N };
})();
const R1 = (a, b) => a + Math.random() * (b - a);
const FX = {
  /* a rolling bank of tan dust, close to the ground */
  cloud(x, z, size, life, alpha) { const y = H(x, z) + R1(2, 6); P.spawn(x, y, z, R1(-1.5, 1.5), R1(.4, 1.6), R1(-1.5, 1.5), life || R1(9, 15), size * .5, size, .78, .62, .42, 0, 0, .35, alpha == null ? .3 : alpha); },
  /* a bright flash of metal */
  glint(x, z, h) { const y = H(x, z) + (h || R1(2, 6)); P.spawn(x, y, z, 0, 0, 0, R1(.18, .45), 1.5, R1(3, 6), 3, 2.5, 1.4, 1, 0, 0, 1); },
  flame(x, y, z, sc) { sc = sc || 1; P.spawn(x + R1(-1, 1) * sc, y, z + R1(-1, 1) * sc, R1(-.6, .6), R1(3, 6), R1(-.6, .6), R1(.5, .9), R1(2.2, 3.6) * sc, 1, 4.5, 1.9, .5, 1, 0, 0, .8); },
  smoke(x, y, z, sc) { sc = sc || 1; P.spawn(x, y, z, R1(-.4, .4), R1(2, 3.5), R1(-.4, .4), R1(6, 11), 3 * sc, R1(14, 24) * sc, .14, .12, .1, 0, 0, .15, .35); },
  dust(x, y, z, n) { for (let i = 0; i < n; i++) P.spawn(x + R1(-.6, .6), y, z + R1(-.6, .6), R1(-.1, .1), R1(-.5, -.15), R1(-.1, .1), R1(2.5, 5), .04, R1(.18, .4), .8, .7, .55, 0, 0, .5, .14); }
};

/* ---------- mesh builder ---------- */
class MB {
  constructor() { this.p = []; this.n = []; this.u = []; this.a = []; this.e = []; this.i = []; this.part = 0; this.mast = 0; this.ext = [0, 0, 0, 0]; this.m = null; }
  col(r, g, b, em, pat) { this.ext = [r, g, b, em || 0]; this.part = pat || 0; return this; }
  v(x, y, z, nx, ny, nz, ua, ub) {
    if (this.m) { const q = MB.t.set(x, y, z).applyMatrix4(this.m); x = q.x; y = q.y; z = q.z; const r = MB.t.set(nx, ny, nz).transformDirection(this.m); nx = r.x; ny = r.y; nz = r.z; }
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(ua || 0, ub || 0); this.a.push(this.part, this.mast); this.e.push(this.ext[0], this.ext[1], this.ext[2], this.ext[3]); return this.p.length / 3 - 1;
  }
  grid(ss, ts, f, fixedN, flip) {
    if (typeof ss === 'number') ss = Array.from({ length: ss + 1 }, (_, i) => i / ss);
    if (typeof ts === 'number') ts = Array.from({ length: ts + 1 }, (_, i) => i / ts);
    const PP = ss.map(s => ts.map(t => f(s, t))), nu = ss.length, nv = ts.length, base = this.p.length / 3;
    const A = new T.Vector3(), B = new T.Vector3(), N = new T.Vector3();
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const q = PP[i][j];
      if (fixedN) N.set(fixedN[0], fixedN[1], fixedN[2]);
      else {
        const a = PP[Math.min(i + 1, nu - 1)][j], b = PP[Math.max(i - 1, 0)][j], c = PP[i][Math.min(j + 1, nv - 1)], d = PP[i][Math.max(j - 1, 0)];
        A.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]); B.set(c[0] - d[0], c[1] - d[1], c[2] - d[2]); N.crossVectors(A, B); if (flip) N.negate();
        if (N.lengthSq() < 1e-10) N.set(0, 1, 0); N.normalize();
      }
      this.v(q[0], q[1], q[2], N.x, N.y, N.z, q.length > 3 ? q[3] : ss[i], q.length > 4 ? q[4] : ts[j]);
    }
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = base + i * nv + j, b = a + nv, c = a + 1, d = b + 1; this.i.push(a, b, c, c, b, d); }
    return this;
  }
  box(cx, cy, cz, sx, sy, sz, ua) {
    const F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (const n of F) {
      const u = n[0] ? [0, 1, 0] : [1, 0, 0], w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], b = this.p.length / 3;
      for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x = cx + (n[0] + u[0] * a + w[0] * c) * sx / 2, y = cy + (n[1] + u[1] * a + w[1] * c) * sy / 2, z = cz + (n[2] + u[2] * a + w[2] * c) * sz / 2;
        this.v(x, y, z, n[0], n[1], n[2], ua == null ? x : ua, ua == null ? (n[1] ? z : y) : 0);
      }
      this.i.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    }
    return this;
  }
  cyl(a, b, r0, r1, seg, ua, caps) {
    const ax = MB.t2.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); ax.normalize();
    const u = Math.abs(ax.y) > .9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0), s = new T.Vector3().crossVectors(ax, u).normalize(), w = new T.Vector3().crossVectors(ax, s), base = this.p.length / 3;
    for (let i = 0; i <= seg; i++) {
      const th = i / seg * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th), nx = s.x * c + w.x * sn, ny = s.y * c + w.y * sn, nz = s.z * c + w.z * sn;
      this.v(a[0] + nx * r0, a[1] + ny * r0, a[2] + nz * r0, nx, ny, nz, ua || 0, 0); this.v(b[0] + nx * r1, b[1] + ny * r1, b[2] + nz * r1, nx, ny, nz, ua || 0, 1);
    }
    for (let i = 0; i < seg; i++) { const q = base + i * 2; this.i.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
    if (caps) for (const [c, r, d] of [[a, r0, -1], [b, r1, 1]]) {
      const cb = this.v(c[0], c[1], c[2], ax.x * d, ax.y * d, ax.z * d, ua || 0, 0);
      for (let i = 0; i <= seg; i++) { const th = i / seg * Math.PI * 2, cc = Math.cos(th), sn = Math.sin(th); this.v(c[0] + (s.x * cc + w.x * sn) * r, c[1] + (s.y * cc + w.y * sn) * r, c[2] + (s.z * cc + w.z * sn) * r, ax.x * d, ax.y * d, ax.z * d, ua || 0, 0); }
      for (let i = 0; i < seg; i++) this.i.push(cb, cb + 1 + i, cb + 2 + i);
    }
    return this;
  }
  tri(a, b, c, ua, ub, uc) {
    const A = MB.t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), B = MB.t2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]), N = new T.Vector3().crossVectors(A, B).normalize();
    const q = this.v(a[0], a[1], a[2], N.x, N.y, N.z, ua[0], ua[1]); this.v(b[0], b[1], b[2], N.x, N.y, N.z, ub[0], ub[1]); this.v(c[0], c[1], c[2], N.x, N.y, N.z, uc[0], uc[1]); this.i.push(q, q + 1, q + 2); return this;
  }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aUv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('aPM', new T.Float32BufferAttribute(this.a, 2)); g.setAttribute('aExt', new T.Float32BufferAttribute(this.e, 4));
    g.setIndex(this.i); return g;
  }
}
MB.t = new T.Vector3(); MB.t2 = new T.Vector3();
const TR = (x, y, z, ry, rz, rx, s) => { const m = new T.Matrix4(); m.compose(V3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, 'YZX')), V3(s || 1, s || 1, s || 1)); return m; };

/* ---------- generic lit prop material (vertex colour in aExt.rgb, emissive in aExt.a, pattern in aPM.x) ---------- */
const propMat = new T.ShaderMaterial({
  uniforms: mkU(), side: T.DoubleSide, extensions: { derivatives: true },
  vertexShader: G_COMMON + `
    attribute vec2 aUv, aPM; attribute vec4 aExt; varying vec3 vW, vN; varying vec2 vUv2; varying float vPat; varying vec4 vExt;
    void main(){ mat4 mm=modelMatrix;
      #ifdef USE_INSTANCING
      mm=mm*instanceMatrix;
      #endif
      vec4 wp=mm*vec4(position,1.); vW=wp.xyz; vN=normalize(mat3(mm)*normal); vUv2=aUv; vPat=aPM.x; vExt=aExt; gl_Position=projectionMatrix*viewMatrix*wp; }`,
  fragmentShader: G_COMMON + `
    varying vec3 vW, vN; varying vec2 vUv2; varying float vPat; varying vec4 vExt;
    void main(){
      vec3 N=normalize(vN), V=normalize(cameraPosition-vW); if(dot(N,V)<0.) N=-N;
      vec3 alb=vExt.rgb; float em=vExt.a; int pat=int(vPat+.5);
      if(pat==1){ alb*=.8+.35*vnoise(vec2(vW.x*.3+vW.z*.2,vW.y*.9)); }
      else if(pat==2){ em*=.35+.65*pow(.5+.5*sin(uTime*2.3+vW.x*9.+vW.z*7.),3.); }
      else if(pat==3){ em*=uLamp*(.85+.15*sin(uTime*11.+vW.x)); }
      vec3 lit=uAmb*(.72+.45*N.y)+uSunCol*uSunK*max(dot(N,uSunDir),0.);
      vec3 col=alb*lit+alb*ptLights(vW,N)+alb*em;
      gl_FragColor=vec4(applyFog(col,vW),1.);
    }`
});
/* ================= WORLD ================= */
const NM = MOBILE ? 75 : 150, NE = MOBILE ? 5000 : 10000, PER = MOBILE ? 40 : 20;
const gBattle = new T.Group(), gMap = new T.Group(); scene.add(gBattle, gMap);

/* ---------- formations ---------- */
function blockPts(n, cx, cz, pitch, seedBase, colsK) {
  const cols = Math.ceil(Math.sqrt(n * (colsK || 1.15))), rows = Math.ceil(n / cols), out = [];
  for (let k = 0; k < n; k++) {
    const c = k % cols, r = Math.floor(k / cols);
    out.push([cx + (c - (cols - 1) / 2) * pitch + JIT(k, seedBase) * .45, cz + (r - (rows - 1) / 2) * pitch + JIT(k, seedBase + 9) * .45]);
  }
  return out;
}
const MU = NM / 5;
/* the five Muslim units: 0 vanguard, 1 centre, 2 rear, 3 right wing, 4 left wing */
const UA = [[0, 20], [0, 56], [0, 92], [62, 56], [-62, 56]];
const UB = [[0, 92], [0, 56], [0, 20], [-62, 56], [62, 56]];
const UC = [[0, 20], [0, 56], [0, 92], [0, 128], [0, 164]];
const UNIT_AR = ['المقدمة', 'القلب', 'الساقة', 'الميمنة', 'الميسرة'];

const troops = (() => {
  const total = NM + NE, A = new Float32Array(total * 2), B = new Float32Array(total * 2), C = new Float32Array(total * 2), S = new Float32Array(total * 4);
  let o = 0;
  for (let u = 0; u < 5; u++) {
    const pa = blockPts(MU, UA[u][0], UA[u][1], 4.6, u * 3), pb = blockPts(MU, UB[u][0], UB[u][1], 4.6, u * 3), pc = blockPts(MU, UC[u][0], UC[u][1], 4.6, u * 3);
    for (let k = 0; k < MU; k++, o++) {
      A.set(pa[k], o * 2); B.set(pb[k], o * 2); C.set(pc[k], o * 2);
      S.set([0, u, hf(o * 1.7 + 4), 1.25], o * 4);
    }
  }
  /* the enemy: ten blocks in two ranks; B is the same host a hundred and sixty paces nearer */
  const per = NE / 10;
  for (let b = 0; b < 10; b++) {
    const rank = b < 5 ? 0 : 1, col = b % 5, cx = (col - 2) * 330, cz = -330 - rank * 160;
    const pa = blockPts(per, cx, cz, 6, 50 + b, 2.4), pb = blockPts(per, cx * .97, cz + 160, 6, 50 + b, 2.4);
    for (let k = 0; k < per; k++, o++) {
      A.set(pa[k], o * 2); B.set(pb[k], o * 2); C.set(pa[k], o * 2);
      S.set([1, b, hf(o * 1.3 + 9), 1.5], o * 4);
    }
  }
  const mkFig = spear => {
    const m = new MB();
    m.col(.95, .95, .95, 0, 1); m.cyl([0, 0, 0], [0, 3.3, 0], 1.0, .62, 5, 0, false); m.cyl([0, 3.3, 0], [0, 3.9, 0], .82, .7, 5, 0, true);
    m.col(.27, .23, .2, 0, 0); m.cyl([0, 3.9, 0], [0, 5.0, 0], .5, .42, 5, 0, true);
    if (spear) { m.col(.3, .21, .12, 0, 0); m.cyl([1.0, 0, 0], [1.0, 8.2, 0], .09, .07, 3, 0, false); m.col(.82, .82, .85, .05, 0); m.cyl([1.0, 8.2, 0], [1.0, 9.6, 0], .17, 0, 3, 0, false); }
    return m.build();
  };
  const fig = mkFig(true), g = new T.InstancedBufferGeometry();
  g.index = fig.index; for (const k in fig.attributes) g.setAttribute(k, fig.attributes[k]);
  g.setAttribute('aA', new T.InstancedBufferAttribute(A, 2)); g.setAttribute('aB', new T.InstancedBufferAttribute(B, 2));
  g.setAttribute('aC', new T.InstancedBufferAttribute(C, 2)); g.setAttribute('aS', new T.InstancedBufferAttribute(S, 4));
  g.instanceCount = total;
  const m = new T.ShaderMaterial({
    uniforms: mkU({ uMM: { value: 0 }, uME: { value: 0 }, uShowM: { value: 0 }, uShowE: { value: 0 }, uWalk: { value: 0 }, uShM: { value: new T.Vector2() }, uShE: { value: new T.Vector2() } }),
    vertexShader: G_COMMON + G_TERR + `
      attribute vec2 aA, aB, aC, aPM; attribute vec4 aS, aExt;
      uniform float uMM, uME, uShowM, uShowE, uWalk; uniform vec2 uShM, uShE;
      varying vec3 vW, vN; varying vec4 vExt; varying float vPat, vSide, vSeed, vUnit;
      void main(){
        float side=aS.x, unit=aS.y, seed=aS.z, sc=aS.w;
        float m=side<.5?uMM:uME; vec2 sh=side<.5?uShM:uShE; float show=side<.5?uShowM:uShowE;
        vec2 p=m<0.?mix(aA,aC,-m):mix(aA,aB,m);
        if(side<.5){ float bump=sin(3.14159*clamp(abs(m),0.,1.));
          if(unit<.5) p.x-=bump*34.; else if(unit>1.5&&unit<2.5) p.x+=bump*34.; else if(unit>2.5&&unit<3.5) p.y-=bump*26.; else if(unit>3.5) p.y+=bump*26.; }
        p+=sh; p+=vec2(sin(uTime*.7+seed*30.),cos(uTime*.6+seed*20.))*.35;
        float vis=step(seed,show);
        vec3 loc=position*sc*vis; vec3 n=normal;
        if(side>.5){ loc.xz=-loc.xz; n.xz=-n.xz; }
        loc.y+=uWalk*abs(sin(uTime*5.+seed*40.))*.7*vis;
        vec3 wp=vec3(p.x,terrH(p),p.y)+loc;
        vW=wp; vN=n; vExt=aExt; vPat=aPM.x; vSide=side; vSeed=seed; vUnit=unit;
        gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
      }`,
    fragmentShader: G_COMMON + `
      varying vec3 vW, vN; varying vec4 vExt; varying float vPat, vSide, vSeed, vUnit;
      void main(){
        vec3 N=normalize(vN); vec3 alb=vExt.rgb;
        if(vPat>.5){ float h2=fract(vSeed*91.7+vUnit*.37); vec3 t;
          if(vSide<.5){ t=mix(vec3(.97,.94,.85),vec3(.62,.76,.56),step(.8,h2)); t=mix(t,vec3(.8,.66,.46),step(.92,h2)); }
          else { t=mix(vec3(.5,.1,.09),vec3(.34,.09,.12),h2); t=mix(t,vec3(.64,.46,.2),step(.82,h2)); }
          alb*=t; }
        float ao=.55+.45*smoothstep(0.,2.5,vW.y-0.); 
        vec3 lit=uAmb*(.75+.4*N.y)+uSunCol*uSunK*max(dot(N,uSunDir),0.);
        vec3 col=alb*lit+alb*ptLights(vW,N)+alb*vExt.a;
        gl_FragColor=vec4(applyFog(col,vW),1.);
      }`
  });
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; gBattle.add(mesh);
  return { mesh, u: m.uniforms };
})();
const TU = troops.u;

/* where a Muslim unit is right now, for labels */
function unitPos(u, mm, shx, shz) {
  const a = UA[u], b = UB[u], c = UC[u];
  const x = mm < 0 ? lerp(a[0], c[0], -mm) : lerp(a[0], b[0], mm), z = mm < 0 ? lerp(a[1], c[1], -mm) : lerp(a[1], b[1], mm);
  return [x + shx, z + shz];
}

/* ---------- props ---------- */
function inst(geo, items) {
  const mesh = new T.InstancedMesh(geo, propMat, items.length), M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s = V3(1, 1, 1), p = V3();
  items.forEach((it, i) => { p.set(it[0], it[1], it[2]); q.setFromEuler(e.set(0, it[3] || 0, 0)); const k = it[4] || 1; s.set(k, k, k); M.compose(p, q, s); mesh.setMatrixAt(i, M); });
  mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = false; return mesh;
}
const gTents = new T.Group(), gVillage = new T.Group(); gBattle.add(gTents, gVillage);
const FIRES = [];
(() => {
  const tentGeo = (r, g, b, w, h) => { const m = new MB(); m.col(r, g, b, 0, 0); m.cyl([0, 0, 0], [0, h, 0], w, .12, 8, 0, true); m.col(r * .5, g * .5, b * .5, 0, 0); m.cyl([w * .55, 0, 0], [w * .55, h * .5, 0], .09, .09, 3, 0, false); return m.build(); };
  const dark = [], tan = [];
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1, x = side * (112 + hf(i * 3.1) * 80), z = 140 + hf(i * 1.9 + 2) * 170;
    (i % 3 ? dark : tan).push([x, H(x, z) - .2, z, hf(i) * 6.28, .9 + hf(i * 5) * .4]);
  }
  for (let i = 0; i < 8; i++) { const x = (hf(i * 2.3) - .5) * 80, z = 240 + hf(i * 4.1) * 80; dark.push([x, H(x, z) - .2, z, hf(i + 8) * 6.28, 1]); }
  gTents.add(inst(tentGeo(.2, .15, .11, 5, 4.2), dark), inst(tentGeo(.72, .63, .46, 4.6, 3.8), tan));
  for (let i = 0; i < 6; i++) { const x = (i % 2 ? 1 : -1) * (84 + (i >> 1) * 6), z = 150 + (i >> 1) * 52; FIRES.push([x, H(x, z), z]); }
  const logs = new MB(); logs.col(.12, .08, .05, 0, 0); logs.cyl([-1.2, .3, 0], [1.2, .6, .3], .28, .28, 4, 0, true); logs.cyl([-.3, .3, 1.2], [.4, .6, -1], .26, .26, 4, 0, true);
  gTents.add(inst(logs.build(), FIRES.map(f => [f[0], f[1], f[2], 0, 1])));
  /* houses and palms of the village */
  const house = new MB(); house.col(.8, .7, .54, 0, 1); house.box(0, 2.3, 0, 9, 4.6, 7.5); house.col(.66, .56, .42, 0, 0); house.box(0, 4.8, 0, 9.6, .5, 8.1); house.col(.16, .11, .08, 0, 0); house.box(0, 1.2, 3.8, 1.6, 2.4, .2);
  const hs = [];
  for (let i = 0; i < 28; i++) { const x = (hf(i * 2.7) - .5) * 270, z = 392 + hf(i * 3.3 + 1) * 90; hs.push([x, H(x, z) - .1, z, (hf(i * 7) - .5) * .6, .8 + hf(i * 9) * .6]); }
  const palm = new MB(); palm.col(.38, .28, .18, 0, 0); palm.cyl([0, 0, 0], [.4, 9, 0], .45, .28, 5, 0, true);
  palm.col(.16, .34, .12, 0, 0); for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283; palm.cyl([.4, 9, 0], [.4 + Math.cos(a) * 4.4, 7.4, Math.sin(a) * 4.4], .34, .05, 3, 0, false); }
  const ps = [];
  for (let i = 0; i < 22; i++) { const x = (hf(i * 5.7 + 2) - .5) * 400, z = 360 + hf(i * 6.1) * 150; ps.push([x, H(x, z), z, hf(i) * 6, .8 + hf(i * 2) * .5]); }
  gVillage.add(inst(house.build(), hs), inst(palm.build(), ps));
  /* scrub, always there */
  const sc = new MB(); sc.col(.34, .36, .2, 0, 0); for (let k = 0; k < 4; k++) { const a = k * 1.57; sc.cyl([0, 0, 0], [Math.cos(a) * 1.3, 1.5, Math.sin(a) * 1.3], .5, .02, 3, 0, false); }
  const sl = [];
  for (let i = 0; i < (MOBILE ? 260 : 520); i++) {
    const a = hf(i * 1.1) * 6.283, r = 40 + Math.pow(hf(i * 2.3 + 5), 1.4) * 1500, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 380 && z > -720 && z < 260 && hf(i * 9.1) < .75) continue;
    sl.push([x, H(x, z) - .1, z, hf(i) * 6, .7 + hf(i * 3) * 1.1]);
  }
  gBattle.add(inst(sc.build(), sl));
})();

/* ---------- banner, carriers, pillars ---------- */
const CARRY = [[-44, -90], [34, -98], [-16, -106], [22, -94], [-2, -84]];
const CARRY_AR = ['زيد بن حارثة', 'جعفر بن أبي طالب', 'عبد الله بن رواحة', 'ثابت بن أقرم', 'خالد بن الوليد'];
const banner = (() => {
  const m = new MB(); m.col(.3, .21, .12, 0, 0); m.cyl([0, 0, 0], [0, 17, 0], .2, .15, 5, 0, true);
  m.col(.84, .7, .3, .1, 0); m.cyl([0, 17, 0], [0, 18.6, 0], .3, 0, 5, 0, false);
  m.col(.97, .96, .92, .12, 9); m.grid(10, 4, (s, t) => [.25 + s * 9, 16.6 - t * 5.2, 0, s, t], [0, 0, 1]);
  const mat = propMat.clone(); mat.uniforms = propMat.uniforms;
  mat.vertexShader = propMat.vertexShader.replace('vec4 wp=mm*vec4(position,1.);', `vec3 ps=position; if(aPM.x>8.5){ float k=clamp(ps.x/9.,0.,1.); ps.z+=sin(uTime*3.4+ps.x*.9)*1.1*k; ps.y+=sin(uTime*2.2+ps.x*.7)*.35*k; }
      vec4 wp=mm*vec4(ps,1.);`);
  const mesh = new T.Mesh(m.build(), mat); mesh.frustumCulled = false; gBattle.add(mesh); mesh.visible = false; return mesh;
})();
const pillars = [0, 1, 2, 3, 4].map(i => {
  const g = new T.CylinderGeometry(2.4, 2.4, 70, 18, 1, true); g.translate(0, 35, 0);
  const mat = new T.ShaderMaterial({
    uniforms: { uA: { value: 0 }, uCol: { value: V3(.95, .75, .35) } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY=position.y/70.; vec4 wp=modelMatrix*vec4(position,1.); vV=normalize(cameraPosition-wp.xyz); vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*wp; }`,
    fragmentShader: `uniform float uA; uniform vec3 uCol; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),1.4); float a=(1.-vY)*(.15+.85*f)*uA; gl_FragColor=vec4(uCol*a*.6,a); }`
  });
  const mesh = new T.Mesh(g, mat); mesh.visible = false; mesh.renderOrder = 15; gBattle.add(mesh); return mesh;
});

/* ---------- the chart: coasts, route ribbons ---------- */
const MS = 50, MKX = .88, mp = (lon, lat) => [(lon - 33) * MKX * MS, -(lat - 21) * MS];
const RED_SEA = [[32.55, 30.0], [32.65, 29.5], [32.9, 29.0], [33.1, 28.5], [33.4, 28.0], [33.65, 27.6], [33.85, 27.2], [34.15, 26.7], [34.5, 26.0], [35.0, 25.2], [35.5, 24.4], [35.8, 23.7], [35.7, 22.8], [36.2, 22.0], [36.9, 21.2], [37.4, 19.6], [40.2, 19.6], [39.5, 20.6], [39.2, 21.4], [39.1, 22.2], [38.7, 23.2], [38.1, 24.1], [37.6, 24.6], [37.2, 25.2], [36.5, 26.1], [36.2, 26.6], [35.7, 27.35], [35.25, 27.8], [34.9, 28.3], [34.85, 28.7], [34.95, 29.2], [35.0, 29.55], [34.9, 29.5], [34.75, 29.1], [34.6, 28.6], [34.4, 28.1], [34.25, 27.75], [33.95, 27.85], [33.6, 28.2], [33.4, 28.6], [33.15, 29.0], [32.95, 29.3], [32.65, 29.7]];
const MED = [[30.4, 31.2], [32.3, 31.27], [33.8, 31.13], [34.2, 31.3], [34.45, 31.5], [34.65, 31.8], [34.77, 32.07], [34.98, 32.82], [35.2, 33.27], [35.5, 33.9], [35.7, 34.5], [35.9, 35.2], [30.4, 35.2]];
const DEAD = [[35.5, 31.77], [35.58, 31.7], [35.59, 31.5], [35.52, 31.3], [35.5, 31.15], [35.45, 31.05], [35.4, 31.15], [35.37, 31.4], [35.4, 31.6]];
(() => {
  const water = new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: mkU(), extensions: { derivatives: true },
    vertexShader: `varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: G_COMMON + `uniform vec3 uChartC; varying vec3 vW; void main(){ float h=abs(fract((vW.x*.9+vW.z*.5)*.55)-.5)*2.; float l=smoothstep(.12,.0,h)*.22; vec3 c=mix(vec3(.28,.44,.5),vec3(.2,.34,.42),fbm(vW.xz*.05)); c+=l*.25; float lamp=exp(-dot(vW.xz-uChartC.xz,vW.xz-uChartC.xz)/(uChartC.y*uChartC.y)); gl_FragColor=vec4(c*(.18+.86*lamp)*vec3(1.05,.95,.8),1.); }`
  });
  const ink = new T.LineBasicMaterial({ color: 0x2a1a0c, transparent: true, opacity: .75 });
  for (const poly of [RED_SEA, MED, DEAD]) {
    const pts = poly.map(([lo, la]) => mp(lo, la)), v2 = pts.map(p => new T.Vector2(p[0], p[1])), tri = T.ShapeUtils.triangulateShape(v2, []);
    const pos = [], idx = []; pts.forEach(p => pos.push(p[0], .35, p[1])); tri.forEach(t => idx.push(t[0], t[1], t[2]));
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const mesh = new T.Mesh(g, water); mesh.frustumCulled = false; gMap.add(mesh);
    const lp = pts.map(p => V3(p[0], .5, p[1])), lg = new T.BufferGeometry().setFromPoints(lp.concat([lp[0]]));
    gMap.add(new T.Line(lg, ink));
  }
})();
function ribbon(lonlat, width, col, dash) {
  const curve = new T.CatmullRomCurve3(lonlat.map(([lo, la]) => { const p = mp(lo, la); return V3(p[0], .8, p[1]); }), false, 'catmullrom', .5);
  const N = 120, pos = [], tt = [], idx = [], pts = curve.getPoints(N); let len = 0; const ds = [0];
  for (let i = 1; i < pts.length; i++) { len += pts[i].distanceTo(pts[i - 1]); ds.push(len); }
  pts.forEach((p, i) => { const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, pts.length - 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * width / 2, nz = dx / l * width / 2;
    pos.push(p.x + nx, p.y, p.z + nz, p.x - nx, p.y, p.z - nz); tt.push(ds[i] / len, ds[i] / len); if (i < pts.length - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new T.Float32BufferAttribute(tt, 1)); g.setIndex(idx);
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide, transparent: true, depthWrite: false, uniforms: { uR: { value: 0 }, uCol: { value: col }, uLen: { value: len }, uDash: { value: dash } },
    vertexShader: `attribute float aT; varying float vT; void main(){ vT=aT; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uR, uLen, uDash; uniform vec3 uCol; varying float vT; void main(){ if(vT>uR) discard; float d=uDash>0.?step(.35,fract(vT*uLen/uDash)):1.; float a=d*smoothstep(uR,uR-.03,vT); if(a<.02) discard; gl_FragColor=vec4(uCol,.92*a); }`
  });
  const mesh = new T.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 4; gMap.add(mesh); return mat;
}
const rtMuslim = ribbon([[39.61, 24.47], [38.0, 26.5], [36.57, 28.38], [35.9, 29.6], [35.73, 30.19], [35.7, 31.09]], 2.2, V3(.1, .36, .2), 7);
const rtEnemy = ribbon([[36.5, 33.6], [36.2, 32.6], [35.85, 31.8], [35.74, 31.27], [35.71, 31.1]], 2.2, V3(.62, .12, .07), 7);
/* ================= AUDIO (all synthesised: wind, drone, drums, crowd, steel) ================= */
const AU = (() => {
  let ctx = null, master = null, muted = false, started = false, wetIn = null;
  const L = { wind: 0, drone: 0, drum: 0, crowd: 0, steel: 0 }, tgt = { wind: .2, drone: .3, drum: 0, crowd: 0, steel: 0 }, G = {};
  let noiseBuf = null, nextDrum = 0, drumN = 0;
  const nb = () => { if (noiseBuf) return noiseBuf; noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return noiseBuf; };
  const noise = () => { const s = ctx.createBufferSource(); s.buffer = nb(); s.loop = true; s.start(); return s; };
  function init() {
    if (started) return; started = true;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; return; }
    master = ctx.createGain(); master.gain.value = muted ? 0 : .8;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; master.connect(comp); comp.connect(ctx.destination);
    /* a cheap reverb: decaying noise impulse */
    const conv = ctx.createConvolver(), ir = ctx.createBuffer(2, ctx.sampleRate * 2.4, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.6); }
    conv.buffer = ir; wetIn = ctx.createGain(); wetIn.gain.value = .5; wetIn.connect(conv); conv.connect(master);
    const out = (n, g) => { const gn = ctx.createGain(); gn.gain.value = 0; n.connect(gn); gn.connect(master); gn.connect(wetIn); G[g] = gn; return gn; };
    /* wind */
    const w = noise(), wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = .7; w.connect(wf); out(wf, 'wind');
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = .11; lg.gain.value = 220; lfo.connect(lg); lg.connect(wf.frequency); lfo.start();
    /* drone: open fifths, slightly detuned */
    const dg = ctx.createGain(); dg.gain.value = 1; const df = ctx.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 520; dg.connect(df);
    [[73.4, 'sawtooth', .5], [110, 'sawtooth', .3], [146.8, 'triangle', .35], [73.9, 'sine', .6]].forEach(([f, ty, v]) => { const o = ctx.createOscillator(); o.type = ty; o.frequency.value = f; const g = ctx.createGain(); g.gain.value = v * .12; o.connect(g); g.connect(dg); o.start(); });
    out(df, 'drone');
    /* crowd: the roar of a great host */
    const c = noise(), cf = ctx.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 650; cf.Q.value = .5; c.connect(cf); const cl = ctx.createBiquadFilter(); cl.type = 'lowpass'; cl.frequency.value = 1300; cf.connect(cl); out(cl, 'crowd');
    const cl2 = ctx.createOscillator(), cg2 = ctx.createGain(); cl2.frequency.value = .3; cg2.gain.value = 180; cl2.connect(cg2); cg2.connect(cf.frequency); cl2.start();
    /* steel: continuous ring of clashing metal, filtered noise */
    const s = noise(), sf = ctx.createBiquadFilter(); sf.type = 'highpass'; sf.frequency.value = 2400; s.connect(sf); const sg = ctx.createGain(); sg.gain.value = 0; sf.connect(sg);
    const amp = ctx.createOscillator(), ag = ctx.createGain(); amp.type = 'square'; amp.frequency.value = 7.3; ag.gain.value = .5; amp.connect(ag); ag.connect(sg.gain); amp.start();
    out(sg, 'steel');
  }
  function resume() { if (ctx && ctx.state !== 'running') ctx.resume(); }
  function env(g, t0, a, d, v) { g.gain.cancelScheduledValues(t0); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + a); g.gain.exponentialRampToValueAtTime(.0001, t0 + a + d); }
  function drum(t, v, f0) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f0 || 120, t); o.frequency.exponentialRampToValueAtTime(48, t + .22);
    o.connect(g); g.connect(master); g.connect(wetIn); env(g, t, .004, .5, v); o.start(t); o.stop(t + .7);
    const n = ctx.createBufferSource(); n.buffer = nb(); const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 900; const ng = ctx.createGain(); n.connect(nf); nf.connect(ng); ng.connect(master); env(ng, t, .002, .09, v * .35); n.start(t, Math.random()); n.stop(t + .15);
  }
  function thump(v) { if (!ctx || muted) return; resume(); drum(ctx.currentTime, v || .8, 90); }
  function clash(v) {
    if (!ctx || muted) return; resume(); const t = ctx.currentTime; v = v || .5;
    const n = ctx.createBufferSource(); n.buffer = nb(); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3200 + Math.random() * 2000; f.Q.value = 1.2; const g = ctx.createGain(); n.connect(f); f.connect(g); g.connect(master); g.connect(wetIn); env(g, t, .002, .35, v * .6); n.start(t, Math.random()); n.stop(t + .5);
    [1800, 2670, 3410].forEach((fr, i) => { const o = ctx.createOscillator(), gg = ctx.createGain(); o.frequency.value = fr * (1 + Math.random() * .03); o.connect(gg); gg.connect(master); gg.connect(wetIn); env(gg, t, .002, .5 - i * .1, v * .06); o.start(t); o.stop(t + .7); });
  }
  function blip() { if (!ctx || muted) return; resume(); const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = 392; o.connect(g); g.connect(master); g.connect(wetIn); env(g, t, .01, .6, .08); o.start(t); o.stop(t + .8); }
  function tick() { if (!ctx || muted) return; resume(); const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = 880; o.connect(g); g.connect(master); env(g, t, .002, .08, .03); o.start(t); o.stop(t + .12); }
  function update(dt) {
    if (!ctx) return;
    for (const k in L) { L[k] += (tgt[k] - L[k]) * (1 - Math.exp(-dt * 1.2)); if (G[k]) G[k].gain.value = L[k] * ({ wind: .5, drone: .55, crowd: .55, steel: .09 }[k] || 1); }
    if (L.drum > .02 && ctx.state === 'running' && !muted) {
      const now = ctx.currentTime; if (nextDrum < now - .5) nextDrum = now + .05;
      while (nextDrum < now + .25) { const acc = [1, .0, .55, .0, .7, .35, 0, .5][drumN % 8]; if (acc > 0) drum(nextDrum, L.drum * .75 * acc, drumN % 8 === 0 ? 100 : 130); drumN++; nextDrum += .46; }
    }
  }
  function setMix(o) { Object.assign(tgt, { wind: .2, drone: .3, drum: 0, crowd: 0, steel: 0 }, o); }
  function setMute(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : .8, ctx.currentTime, .15); }
  return { init, resume, update, setMix, setMute, thump, clash, blip, tick, get muted() { return muted; }, get ready() { return !!ctx; } };
})();
/* ================= ENVIRONMENTS ================= */
const ENV = {
  chart: { chart: 1, sunDir: [0, 1, 0], sunCol: [0, 0, 0], zen: [.02, .02, .03], hor: [.03, .03, .04], amb: [.2, .2, .2], fog: 0, glow: 0, cloud: 0, stars: 0, exp: 1.15, bloom: .3, sat: .95, con: 1.05, vig: .75, tint: [1.04, .98, .9], scat: 0, sunK: 0, lamp: 0 },
  day: { chart: 0, sunDir: [.6, .55, .35], sunCol: [1.5, 1.28, .98], zen: [.1, .26, .64], hor: [.7, .6, .46], amb: [.3, .33, .42], fog: .00022, glow: 1, cloud: .35, stars: 0, exp: .9, bloom: .5, sat: 1.05, con: 1.04, vig: .55, tint: [1, 1, 1], scat: 0, sunK: 1, lamp: 0 },
  dawn: { chart: 0, sunDir: [.88, .17, .1], sunCol: [1.8, .9, .4], zen: [.05, .08, .22], hor: [.85, .42, .25], amb: [.24, .22, .3], fog: .0004, glow: 1.1, cloud: .45, stars: .2, exp: 1, bloom: .8, sat: 1.05, con: 1.06, vig: .6, tint: [1.02, .98, .96], scat: 0, sunK: 1, lamp: 0 },
  dusk: { chart: 0, sunDir: [-.9, .11, .15], sunCol: [2.8, 1.0, .4], zen: [.08, .07, .2], hor: [1.0, .36, .2], amb: [.27, .21, .27], fog: .0005, glow: 1.5, cloud: .4, stars: .3, exp: 1, bloom: .85, sat: 1.04, con: 1.06, vig: .62, tint: [1.03, .97, .94], scat: 0, sunK: 1, lamp: 0 },
  night: { chart: 0, sunDir: [-.3, .55, .4], sunCol: [.12, .18, .36], zen: [.006, .012, .04], hor: [.025, .035, .08], amb: [.03, .045, .09], fog: .0006, glow: .1, cloud: .2, stars: 1, exp: 1.05, bloom: 1.0, sat: .95, con: 1.08, vig: .7, tint: [.96, .98, 1.04], scat: .8, sunK: .9, lamp: 1 },
  dusty: { chart: 0, sunDir: [.6, .5, .3], sunCol: [1.5, 1.15, .75], zen: [.12, .18, .34], hor: [.6, .46, .32], amb: [.3, .29, .3], fog: .0007, glow: .8, cloud: .12, stars: 0, exp: .95, bloom: .6, sat: .92, con: 1.05, vig: .66, tint: [1.05, .97, .88], scat: 0, sunK: 1, lamp: 0 }
};
const envCur = JSON.parse(JSON.stringify(ENV.dawn)); let envTgt = ENV.dawn;
function lerpTo(cur, tgt, k) { for (const key in tgt) { const a = cur[key], b = tgt[key]; if (Array.isArray(b)) for (let i = 0; i < b.length; i++) a[i] += (b[i] - a[i]) * k; else cur[key] += (b - a) * k; } }
function applyEnv() {
  const e = envCur;
  U.uSunDir.value.set(...e.sunDir).normalize(); U.uSunCol.value.set(...e.sunCol); U.uSkyZen.value.set(...e.zen); U.uSkyHor.value.set(...e.hor); U.uAmb.value.set(...e.amb);
  U.uFogDen.value = e.fog; U.uSunGlow.value = e.glow; U.uCloud.value = e.cloud; U.uStars.value = e.stars; U.uChart.value = e.chart; U.uScat.value = e.scat; U.uSunK.value = e.sunK; U.uLamp.value = e.lamp;
  if (Post) { const u = Post.u; u.uExp.value = e.exp; u.uBloom.value = e.bloom; u.uSat.value = e.sat; u.uCon.value = e.con; u.uVig.value = e.vig; u.uTint.value.set(...e.tint); }
}

/* ================= LABELS ================= */
const labelsEl = $('#labels'), LAB = {};
function mkLabel(id, text, cls, pos) { const el = document.createElement('div'); el.className = 'wl ' + (cls || ''); el.textContent = text; labelsEl.appendChild(el); LAB[id] = { el, pos, on: false, x: 0, y: 0 }; }
const ml = (lon, lat) => { const p = mp(lon, lat); return [p[0], 0, p[1]]; };
mkLabel('madinah', 'المدينة المنورة', 'ink pt', ml(39.61, 24.47));
mkLabel('tabuk', 'تبوك', 'ink pt', ml(36.57, 28.38));
mkLabel('maan', 'معان', 'ink pt', ml(35.73, 30.19));
mkLabel('mutah', 'مؤتة', 'ink pt red big l', ml(35.70, 31.09));
mkLabel('maab', 'مآب', 'ink pt', (() => { const p = ml(35.74, 31.35); return [p[0] - 2, 0, p[2]]; })());
mkLabel('hijaz', 'الحجاز', 'ink big', ml(40.6, 26.3));
mkLabel('sham', 'بلاد الشام', 'ink big', ml(37.2, 33.3));
mkLabel('redsea', 'البحر الأحمر', 'ink water', ml(37.5, 22.7));
mkLabel('med', 'البحر المتوسط', 'ink water', ml(33.2, 33.8));
mkLabel('foe', 'الروم وحلفاؤهم', 'ink red', ml(36.7, 32.7));
mkLabel('us', 'جيش المسلمين', 'ink grn', ml(37.9, 26.2));
mkLabel('mus', 'المسلمون: نحو ٣٠٠٠ مقاتل', 'big', () => { const p = unitPos(1, wc.mm, wc.shM[0], wc.shM[1]); return [p[0], 18, p[1]]; });
mkLabel('foes', 'الروم وحلفاؤهم', 'big', () => [0, 30, -405 + wc.shE[1] + wc.me * 160]);
UNIT_AR.forEach((n, i) => mkLabel('u' + i, n, 'code', () => { const p = unitPos(i, wc.mm, wc.shM[0], wc.shM[1]); return [p[0], 16, p[1]]; }));
CARRY_AR.forEach((n, i) => mkLabel('c' + i, n, 'code', () => [CARRY[i][0], H(CARRY[i][0], CARRY[i][1]) + 16 + i * 6, CARRY[i][1]]));
mkLabel('town', 'المدينة المنورة', 'big', [0, 26, 430]);
mkLabel('mazar', 'المزار الجنوبي', 'big', [-40, 28, 430]);
mkLabel('univ', 'جامعة مؤتة', 'big', [150, 22, 390]);

/* ================= STORY ================= */
const orb = (cx, cy, cz, r, h, a0, w, f) => t => { const a = a0 + t * w; return [cx + Math.cos(a) * r, h, cz + Math.sin(a) * r, cx, cy, cz, f || 45]; };
const wc = { mm: 0, me: 0, shM: [0, 0], shE: [0, 0], showM: 0, showE: 0, walk: 0 };   /* the world, as it is now */
let WT = null;                                                                      /* the world, as it should be */
const W0 = () => ({ mm: 0, me: 0, shM: [0, 0], shE: [0, 0], showM: 1, showE: 0, walk: 0, tents: 0, village: 0, map: 0, banner: 0, legend: 0, route: [0, 0], pillars: null });
const CLASHFX = (dt, z, rate) => { FX._a = (FX._a || 0) + dt * rate; while (FX._a > 1) { FX._a--; const x = R1(-240, 240); if (Math.random() < .45) FX.cloud(x, z + R1(-30, 30), R1(28, 56), R1(8, 13), .24); else FX.glint(x, z + R1(-14, 14), R1(3, 9)); if (Math.random() < .3) AU.clash(.25); } };

const SC = [
  { time: "٨ هـ", era: "٦٢٩ م", loc: "من المدينة إلى الشام", mix: { wind: .1, drone: .7 }, env: "chart", beats: [
    { line: "من المدينة إلى أطراف الشام", small: "في جمادى الأولى من السنة الثامنة للهجرة، نحو سنة ٦٢٩ للميلاد، خرج جيش المسلمين من المدينة المنورة شمالًا، إلى أرض الأردن اليوم.",
      cam: t => [205 + Math.sin(t * .08) * 14, 1000, -80, 205, 0, -177, 40], w: { map: 1, route: [1, 0], showM: 0 }, labels: ["madinah", "tabuk", "maan", "mutah", "hijaz", "sham", "redsea", "med", "us"] },
    { line: "لماذا خرج الجيش؟", small: "كان النبي ﷺ قد بعث الحارث بن عمير الأزدي رضي الله عنه برسالة إلى حاكم بصرى. فاعترضه شرحبيل بن عمرو الغساني في أرض البلقاء وقتله، ولم يكن الرسل يُقتلون.",
      cam: t => [150 + Math.sin(t * .08) * 10, 520, -370, 130, 0, -465, 36], w: { map: 1, route: [1, 1], showM: 0 }, labels: ["mutah", "maab", "maan", "sham", "foe", "us"] },
    { line: "ثلاثة آلاف في مواجهة الروم", small: "جهّز النبي ﷺ جيشًا من ثلاثة آلاف مقاتل. وكانت هذه أول مواجهة كبرى بين المسلمين والروم البيزنطيين وحلفائهم من عرب الشام.",
      cam: t => [124 + Math.sin(t * .1) * 6, 250, -370, 121, 0, -447, 38], w: { map: 1, route: [1, 1], showM: 0 }, labels: ["maan", "mutah", "maab", "foe"] }
  ] },
  { time: "٨ هـ", era: "٦٢٩ م", loc: "الطريق إلى الشمال", env: "dawn", mix: { wind: .3, drone: .3, drum: .55 }, beats: [
    { line: "ثلاثة قادة بالترتيب", small: "وضع النبي ﷺ ترتيب القيادة قبل خروج الجيش: زيد بن حارثة أميرًا، فإن أصيب فجعفر بن أبي طالب، فإن أصيب فعبد الله بن رواحة رضي الله عنهم.",
      cam: () => { const z = wc.shM[1]; return [-130, 26, z + 80, 0, 5, z + 80, 45]; }, w: { mm: -1, walk: 1, banner: "front" }, tick(dt, t, st) { WT.shM = [0, lerp(1150, 150, ease(st / 34))]; } },
    { line: "اللواء الأبيض", small: "وعقد النبي ﷺ لواءً أبيض ودفعه إلى زيد. وسار الجيش أيامًا طويلة في الصحراء، شمالًا.",
      cam: () => { const z = wc.shM[1]; return [26, 8, z - 46, 0, 7, z + 96, 52]; }, w: { mm: -1, walk: 1, banner: "front" }, tick(dt, t, st) { WT.shM = [0, lerp(1150, 150, ease(st / 34))]; } }
  ] },
  { time: "٨ هـ", era: "جمادى الأولى", loc: "معان، جنوب الأردن", env: "night", mix: { wind: .15, drone: .6 }, beats: [
    { line: "ليلتان في معان", small: "في معان بلغ المسلمين أن هرقل نزل بمآب من أرض البلقاء، ومعه جمع كبير من الروم وحلفائهم من العرب. فأقاموا ليلتين يتشاورون في الأمر.",
      cam: orb(0, 5, 215, 125, 40, -1.1, .045, 44), w: { shM: [0, 150], tents: 1 }, tick: fires },
    { line: "إحدى الحسنيين", small: "اقترح بعضهم أن يكتبوا إلى النبي ﷺ ويطلبوا المدد. فقام عبد الله بن رواحة رضي الله عنه وذكّرهم أن المسلمين لا يقاتلون بعدد ولا بقوة، وإنما بدينهم، وأن أمامهم إحدى الحسنيين: النصر أو الشهادة. فمضى الجيش.",
      cam: t => [-30 + Math.sin(t * .1) * 4, 8, 178, -84, 6, 150, 50], w: { shM: [0, 150], tents: 1 }, tick: fires },
    { line: "أضعاف أضعافهم", small: "تذكر المصادر القديمة أن جيش الروم وحلفائهم بلغ نحو مئتي ألف، ويرى مؤرخون معاصرون أن العدد أقل من ذلك بكثير. لكنه كان أضعاف جيش المسلمين على أي حال.",
      env: "dusk", cam: t => [Math.sin(t * .1) * 20, 190, 330, 0, 0, -150, 46], mix: { wind: .3, drone: .6, crowd: .2 }, w: { showE: 1, legend: 1 } }
  ] },
  { time: "٨ هـ", era: "٦٢٩ م", loc: "مؤتة، جنوب الكرك", env: "day", mix: { wind: .3, drone: .45, crowd: .25 }, beats: [
    { line: "عند قرية مؤتة", small: "التقى الجمعان عند مؤتة، جنوب الكرك. وقف المسلمون في الجنوب، وامتد جيش الروم وحلفائهم أمامهم على الأرض المنبسطة.",
      cam: t => [Math.sin(t * .15) * 14, 44, 235, 0, 4, -290, 42], w: { showE: 1, legend: 1 }, labels: ["mus", "foes"] },
    { line: "التحم الجيشان", small: "كان القتال شديدًا. وتقدّم زيد بن حارثة باللواء بين الصفوف.", env: "dusty", mix: { crowd: .7, steel: .7, drum: .5, drone: .4 },
      cam: t => [-190 + t * 1.2, 34, -100, 0, 7, -110, 42], w: { showE: 1, me: 1, shM: [0, -110], banner: "front", legend: 1 }, tick(dt) { CLASHFX(dt, -103, 7); } }
  ] },
  { time: "٨ هـ", era: "٦٢٩ م", loc: "مؤتة", env: "dusty", mix: { crowd: .55, steel: .6, drone: .6 }, beats: [
    { line: "اللواء يمرّ من يد إلى يد", small: "حرّك الشريط وتابع اللواء.", slider: "hoist",
      cam: t => [-78 + Math.sin(t * .2) * 5, 34, -26, 0, 5, -102, 48], w: { showE: 1, me: 1, shM: [0, -110], banner: "carry" }, labels: ["c0", "c1", "c2", "c3", "c4"], tick(dt) { CLASHFX(dt, -103, 5); for (let i = 0; i < 5; i++) LAB['c' + i].on = i <= hoistStep; } },
    { line: "اتفاق المسلمين", small: "بعد استشهاد القادة الثلاثة كاد اللواء أن يسقط. فأخذه ثابت بن أقرم وقال للناس: اتفقوا على رجل منكم. فاتفقوا على خالد بن الوليد.",
      cam: orb(0, 9, -96, 62, 28, 3.5, .06, 44), w: { showE: 1, me: 1, shM: [0, -110], banner: "carry" }, labels: ["c3", "c4"], enter() { hoistTo(4, true); }, tick(dt) { CLASHFX(dt, -103, 4); } }
  ] },
  { time: "٨ هـ", era: "مؤتة، الليل", loc: "مؤتة", env: "night", mix: { wind: .2, drone: .7, crowd: .08 }, beats: [
    { line: "ليلة إعادة الترتيب", small: "عند الليل أعاد خالد الجيش إلى ترتيب جديد: جعل المقدمة ساقة والساقة مقدمة، وبدّل الميمنة بالميسرة. حرّك الشريط لترى الجيش يتحرك.", slider: "plan",
      cam: t => [Math.sin(t * .1) * 14, 165, 215, 0, 0, 52, 46], w: { showE: 1, banner: "centre" }, labels: ["u0", "u1", "u2", "u3", "u4"], tick() { WT.mm = $('#plan').value / 1000; } },
    { line: "المدد المنتظر", small: "وتذكر بعض الروايات أنه أرسل جماعة تغيب خلف الجيش، ثم تعود صباحًا بأعلام جديدة وغبار كثير، ليبدو الجيش أكبر مما هو.",
      env: "dawn", cam: t => [-90 + t * 1.5, 18, 175, 0, 8, 60, 46], w: { showE: 1, mm: 1, banner: "centre" }, tick(dt) { FX._b = (FX._b || 0) + dt * 5; while (FX._b > 1) { FX._b--; FX.cloud(R1(-150, 150), R1(170, 330), R1(30, 60), R1(10, 15), .3); } } }
  ] },
  { time: "٨ هـ", era: "صباح اليوم التالي", loc: "مؤتة", env: "dawn", mix: { wind: .3, drone: .55, crowd: .3, steel: .15 }, beats: [
    { line: "ظنّوا أن المدد قد جاء", small: "رأى الروم في الصباح وجوهًا ورايات لم يعرفوها، فظنوا أن المدد قد وصل المسلمين، وخافوا.",
      cam: t => [95 - t * 1.2, 46, -62, 0, 8, 70, 46], w: { showE: 1, me: 1, mm: 1, banner: "centre", legend: 1 }, tick(dt) { CLASHFX(dt, 40, 2); } },
    { line: "انسحاب بنظام", small: "ثم تراجع خالد بالجيش تراجعًا منظمًا، ولم يتبعه الروم. وروى خالد أن تسعة أسياف انكسرت في يده يومها.", mix: { wind: .3, drone: .6, drum: .35 },
      cam: orb(0, 8, 60, 280, 120, 2.2, .05, 46), w: { showE: 1, me: 1, mm: 1, banner: "centre", walk: 1, legend: 1 }, tick(dt, t, st) { WT.shM = [0, lerp(0, 190, ease(t / 22))]; } }
  ] },
  { time: "٨ هـ", era: "المدينة المنورة", loc: "المدينة المنورة", env: "dawn", mix: { wind: .2, drone: .5 }, beats: [
    { line: "الخبر في المدينة", small: "روى البخاري أن النبي ﷺ أخبر الناس بمقتل زيد وجعفر وابن رواحة رضي الله عنهم، قبل أن يصل الخبر من الجيش، وعيناه تدمعان.",
      cam: t => [-110 + t * 1.3, 16, 530, 0, 12, 430, 42], w: { showM: 0, village: 1 }, labels: ["town"] },
    { line: "سيف من سيوف الله", small: "ثم قال ﷺ إن الراية أخذها بعد ذلك سيف من سيوف الله، حتى فتح الله عليهم. ومنذ ذلك اليوم لُقّب خالد بسيف الله.",
      env: "day", cam: t => [90 - t * 1.1, 14, 340, 0, 20, 440, 48], w: { showM: 0, village: 1 }, labels: ["town"] }
  ] },
  { time: "اليوم", era: "", loc: "مؤتة، الأردن", env: "day", mix: { wind: .3, drone: .5 }, beats: [
    { line: "مؤتة اليوم", small: "في بلدة المزار الجنوبي قرب الكرك مقامات تُنسب إلى زيد وجعفر وابن رواحة رضي الله عنهم، يزورها الناس إلى اليوم.",
      cam: orb(0, 10, 430, 150, 58, -1.5, .05, 44), w: { showM: 0, village: 1, pillars: "shrine" }, labels: ["mazar"] },
    { line: "جامعة باسم المعركة", small: "وتحمل جامعة مؤتة، التي أُنشئت سنة ١٩٨١، اسم المعركة.",
      cam: t => [60 + t * -1, 24, 300, 120, 14, 395, 46], w: { showM: 0, village: 1, pillars: "shrine" }, labels: ["univ", "mazar"] },
    { line: "سؤال للتفكير", small: "ما الذي حفظ الجيش بعد استشهاد القادة الثلاثة؟ ولماذا كان اجتماع المسلمين على قائد واحد مهمًا؟",
      cam: orb(0, 8, 430, 260, 150, 1.3, .03, 44), w: { showM: 0, village: 1, pillars: "shrine" }, labels: [] }
  ] }
];

/* ---- the tender details of each beat ---- */
function fires(dt) {
  FX._f = (FX._f || 0) + dt * 70;
  while (FX._f > 1) { FX._f--; const f = FIRES[(Math.random() * FIRES.length) | 0]; FX.flame(f[0], f[1] + .6, f[2], 1); if (Math.random() < .08) FX.smoke(f[0], f[1] + 3, f[2], 1); }
  const f = FIRES[0]; setLamp(f[0], f[1] + 3, f[2], 1.5 + .25 * Math.sin(U.uTime.value * 17) * Math.sin(U.uTime.value * 5.3), .9 + .15 * Math.sin(U.uTime.value * 11), .4, 60);
}
const HOIST_TEXT = [
  "زيد بن حارثة رضي الله عنه: أول الأمراء. حمل اللواء حتى قُتل.",
  "جعفر بن أبي طالب رضي الله عنه: أخذ اللواء بعد زيد وقاتل حتى استشهد. وفي رواية في صحيح البخاري أن في جسده بضعًا وتسعين طعنة ورمية.",
  "عبد الله بن رواحة رضي الله عنه: أخذ اللواء بعد جعفر وتقدّم به حتى استشهد.",
  "ثابت بن أقرم رضي الله عنه: أخذ اللواء كي لا يسقط، وطلب من المسلمين أن يتفقوا على رجل منهم.",
  "خالد بن الوليد رضي الله عنه: أخذ اللواء باتفاق المسلمين، وصار قائد الجيش."
];
let hoistStep = 0;
function hoistTo(i, silent) {
  hoistStep = i; $('#hoist').value = i; $('#stepN').textContent = AR(i + 1) + " / ٥";
  setSmall(HOIST_TEXT[i]);
  if (!silent) { AU.blip(); AU.thump(.7); const c = CARRY[i]; flash(c[0], H(c[0], c[1]) + 6, c[1], 3, 2.2, 1.2, 70, .6); }
}

/* ================= RUNTIME ================= */
const $line = $('#line'), $small = $('#small'), $cue = $('#cue'), $pips = $('#pips'), $ticks = $('#ticks'), $back = $('#back'), $hint = $('#hint');
let si = 0, bi = 0, bt = 0, st = 0, started = false, revealed = false, pend = null, fade = 1, fadeT = 1, wordN = 0, curBeat = null, bannerP = V3(0, 0, 0), snapNext = true, done = false;
const cam = { c: [205, 700, -250, 205, 0, -345, 40], fov: 40 };
const pillarT = [0, 0, 0, 0, 0];
function setSmall(s) { $small.textContent = s; }

function buildTicks() { SC.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'المشهد ' + AR(i + 1)); b.addEventListener('click', e => { e.stopPropagation(); AU.tick(); go(i, 0); }); $ticks.appendChild(b); }); }
function paintTicks() { [...$ticks.children].forEach((b, i) => { b.className = i === si ? 'cur' : i < si ? 'done' : ''; }); }
function paintPips(n) { $pips.innerHTML = ''; for (let i = 0; i < n; i++) $pips.appendChild(document.createElement('i')); [...$pips.children].forEach((p, i) => p.classList.toggle('on', i <= bi)); }
const WORDS = s => s.split(' ');
function setLine(s) { $line.classList.remove('out'); $line.innerHTML = ''; WORDS(s).forEach((w, i, a) => { const sp = document.createElement('span'); sp.className = 'w'; sp.textContent = w + (i < a.length - 1 ? ' ' : ''); $line.appendChild(sp); }); wordN = 0; }

function go(s, b) { pend = [clamp(s, 0, SC.length - 1), b || 0]; if (!started) { apply(pend[0], pend[1], true); pend = null; fade = 0; return; } fadeT = 1; }
function next() {
  if (!started || pend) return; const sc = SC[si];
  if (bi < sc.beats.length - 1) go(si, bi + 1); else if (si < SC.length - 1) go(si + 1, 0); else go(0, 0);
}
function back() { if (!started || pend) return; if (bi > 0) go(si, bi - 1); else if (si > 0) go(si - 1, SC[si - 1].beats.length - 1); }

function apply(s, b, snap) {
  const prevS = si; si = s; bi = b; bt = 0; revealed = false; if (prevS !== s) st = 0;
  const sc = SC[si], bt0 = sc.beats[bi]; curBeat = bt0;
  envTgt = ENV[bt0.env || sc.env]; if (snap || prevS !== s) { /* scene changes arrive already in the right light */ lerpTo(envCur, envTgt, 1); }
  $('#time').textContent = sc.time; $('#era').textContent = sc.era; $('#loc').textContent = sc.loc;
  setLine(bt0.line); $small.className = ''; setSmall(bt0.small);
  $cue.className = ''; $cue.textContent = (si === SC.length - 1 && bi === sc.beats.length - 1) ? "المس للعودة إلى البداية" : bt0.slider ? "حرّك الشريط ثم المس للمتابعة" : "المس للمتابعة";
  AU.setMix(bt0.mix || sc.mix || {});
  WT = Object.assign(W0(), bt0.w || {}); WT.shM = (bt0.w && bt0.w.shM) ? bt0.w.shM.slice() : [0, 0]; WT.shE = [0, 0];
  if (snap || prevS !== s) { for (const k of ['mm', 'me', 'showM', 'showE', 'walk']) wc[k] = WT[k]; wc.shM = WT.shM.slice(); wc.shE = WT.shE.slice(); snapNext = true; }
  gMap.visible = !!WT.map; gBattle.visible = !WT.map;
  $('#ctl').classList.toggle('on', bt0.slider === 'plan'); $('#sigctl').classList.toggle('on', bt0.slider === 'hoist');
  if (bt0.slider === 'plan') { $('#plan').value = 0; WT.mm = 0; }
  if (bt0.slider === 'hoist') hoistTo(0, true);
  $('#legend').innerHTML = "كل رمز ≈ " + AR(PER) + " رجلًا<br>الأعداد تقريبية";
  $('#legend').classList.toggle('on', !!WT.legend);
  for (const id in LAB) LAB[id].on = (bt0.labels || []).includes(id);
  if (bt0.enter) bt0.enter();
  paintPips(sc.beats.length); paintTicks(); $back.disabled = si === 0 && bi === 0;
  if (WT.pillars === 'shrine') { const sp = [[-52, 428], [-44, 436], [-36, 428]]; pillarT.fill(0); [0, 1, 2].forEach(i => { pillars[i].position.set(sp[i][0], H(sp[i][0], sp[i][1]), sp[i][1]); pillars[i].material.uniforms.uCol.value.set(.45, .95, .6); pillarT[i] = .7; }); }
  else if (WT.banner === 'carry') { pillarT.fill(0); CARRY.forEach((c, i) => { pillars[i].position.set(c[0], H(c[0], c[1]), c[1]); pillars[i].material.uniforms.uCol.value.set(.95, .75, .35); }); }
  else pillarT.fill(0);
  if (snap || prevS !== s) { for (let i = 0; i < 5; i++) pillars[i].material.uniforms.uA.value = pillarT[i]; }
  if (!(bt0.cam instanceof Function)) { /* static pose arrays are allowed too */ }
  if (snap || prevS !== s) snapNext = true;
  $hint.className = (si === 0 && bi === 0) ? 'on' : '';
  $hint.textContent = "اسحب إلى اليمين للتقدّم";
}

/* ---------- the world, every frame ---------- */
function sm(cur, tgt, r, dt) { return cur + (tgt - cur) * (1 - Math.exp(-dt * r)); }
function updateWorld(dt) {
  if (!WT) return;
  wc.mm = sm(wc.mm, WT.mm, 2.6, dt); wc.me = sm(wc.me, WT.me, 1.1, dt); wc.showM = sm(wc.showM, WT.showM, .9, dt); wc.showE = sm(wc.showE, WT.showE, .55, dt); wc.walk = sm(wc.walk, WT.walk, 3, dt);
  wc.shM[0] = sm(wc.shM[0], WT.shM[0], 7, dt); wc.shM[1] = sm(wc.shM[1], WT.shM[1], 5, dt); wc.shE[0] = sm(wc.shE[0], WT.shE[0], 2, dt); wc.shE[1] = sm(wc.shE[1], WT.shE[1], 2, dt);
  /* hysteresis so small values do not flicker */
  const sh = x => x > .985 ? 1 : x < .015 ? 0 : x;
  TU.uMM.value = wc.mm; TU.uME.value = wc.me; TU.uShowM.value = sh(wc.showM) * 1.001; TU.uShowE.value = sh(wc.showE) * 1.001; TU.uWalk.value = wc.walk; TU.uShM.value.set(wc.shM[0], wc.shM[1]); TU.uShE.value.set(wc.shE[0], wc.shE[1]);
  gTents.visible = sm01(gTents, WT.tents); gVillage.visible = !!WT.village;
  /* banner */
  let bx = 0, bz = 0, on = true;
  if (WT.banner === 'front') { const p = unitPos(0, wc.mm, wc.shM[0], wc.shM[1]); bx = p[0]; bz = p[1] - 6; }
  else if (WT.banner === 'centre') { const p = unitPos(1, wc.mm, wc.shM[0], wc.shM[1]); bx = p[0]; bz = p[1]; }
  else if (WT.banner === 'carry') { const c = CARRY[hoistStep]; bx = c[0]; bz = c[1]; }
  else on = false;
  banner.visible = on && !WT.map;
  if (on) { const ty = H(bx, bz); if (snapNext) bannerP.set(bx, ty, bz); bannerP.x = sm(bannerP.x, bx, 4, dt); bannerP.y = sm(bannerP.y, ty, 4, dt); bannerP.z = sm(bannerP.z, bz, 4, dt); banner.position.copy(bannerP); banner.scale.setScalar(1.15); }
  /* pillars */
  if (WT.banner === 'carry') for (let i = 0; i < 5; i++) pillarT[i] = i === hoistStep ? 1 : i < hoistStep ? .3 : 0;
  for (let i = 0; i < 5; i++) { const u = pillars[i].material.uniforms; u.uA.value = sm(u.uA.value, pillarT[i], 3, dt); pillars[i].visible = u.uA.value > .01; if (WT.banner === 'carry') u.uCol.value.set(i < hoistStep ? .7 : .95, i < hoistStep ? .22 : .75, i < hoistStep ? .15 : .35); }
  /* the route on the chart */
  rtMuslim.uniforms.uR.value = sm(rtMuslim.uniforms.uR.value, WT.route[0] ? 1.02 : 0, .35, dt);
  rtEnemy.uniforms.uR.value = sm(rtEnemy.uniforms.uR.value, WT.route[1] ? 1.02 : 0, .5, dt);
  if (WT.map) { terrain.material.uniforms.uRose.value.set(...mp(41.2, 22.4)); }
  if (WT.tents) { /* the lamp is lit by fires() */ } else setLamp(0, -9999, 0, 0, 0, 0, 1);
}
function sm01(g, v) { return !!v; }

/* ---------- camera ---------- */
function camTarget(t) { const c = curBeat.cam; return c instanceof Function ? c(t) : c; }
function updateCamera(dt) {
  if (!curBeat) return; const tg = camTarget(bt), k = snapNext ? 1 : 1 - Math.exp(-dt * (curBeat.k || 1.5));
  for (let i = 0; i < 7; i++) cam.c[i] += (tg[i] - cam.c[i]) * k;
  const c = cam.c, hs = WT && WT.map ? 0 : 1, tt = U.uTime.value;
  let fv = c[6]; if (camera.aspect < 1.2) fv = 2 * Math.atan(Math.tan(fv * Math.PI / 360) * Math.min(1.55, 1.2 / camera.aspect)) * 180 / Math.PI;
  camera.position.set(c[0] + Math.sin(tt * .31) * .4 * hs, c[1] + Math.sin(tt * .23) * .3 * hs, c[2] + Math.cos(tt * .27) * .4 * hs);
  camera.lookAt(c[3], c[4], c[5]); if (Math.abs(camera.fov - fv) > .01) { camera.fov = fv; camera.updateProjectionMatrix(); }
  /* on a narrow screen, back away so the picture is not cut */
  terrain.material.uniforms.uCenter.value.set(camera.position.x, camera.position.z);
  U.uChartC.value.set(205, 560, -340);
  snapNext = false;
}
function labelsFrame() {
  const w = innerWidth, h = innerHeight, v = V3();
  for (const id in LAB) {
    const L = LAB[id], p = L.pos instanceof Function ? L.pos() : L.pos;
    let vis = L.on;
    if (vis) {
      v.set(p[0], p[1], p[2]); if (p[1] === 0 && WT && WT.map) v.y = .5; v.project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) vis = false; else { L.x = (v.x * .5 + .5) * w; L.y = (-v.y * .5 + .5) * h; L.el.style.transform = `translate(${L.x.toFixed(1)}px,${(L.y - 8).toFixed(1)}px) translate(-50%,-100%)`; }
    }
    L.el.style.opacity = vis ? 1 : 0;
  }
}

/* ---------- the clock ---------- */
let ema = 16, lowFor = 0, hiFor = 0;
function tick(dt) {
  U.uTime.value += dt; bt += dt; st += dt;
  if (pend) { fade = Math.min(fade + dt / .5, 1); if (fade >= 1) { apply(pend[0], pend[1], false); pend = null; } }
  else { fade = Math.max(fade - dt / .6, 0); }
  if (Post) Post.u.uFade.value = started || pend ? ease(fade) : Post.u.uFade.value;
  lerpTo(envCur, envTgt, 1 - Math.exp(-dt * 1.1)); applyEnv();
  updateWorld(dt); if (curBeat && curBeat.tick && !pend) curBeat.tick(dt, bt, st);
  updateCamera(dt); labelsFrame();
  tickLights(dt); P.flush(); AU.update(dt);
  /* reveal the words, then the rest */
  if (started && curBeat) {
    const ws = $line.children, want = Math.min(ws.length, Math.floor((bt - .35) / .17) + 1);
    while (wordN < want) { ws[wordN].classList.add('on'); wordN++; }
    if (wordN >= ws.length && !revealed && bt > .35 + ws.length * .17) { revealed = true; $small.classList.add('on'); }
    if (revealed && bt > .35 + ws.length * .17 + 1.2) $cue.classList.add('on');
    const words = (curBeat.small || '').split(' ').length, dur = .35 + ws.length * .17 + 2.5 + words * .38;
    if (!window.__noauto && !curBeat.slider && !pend && bt > dur + 1.5 && !(si === SC.length - 1 && bi === SC[si].beats.length - 1)) next();
    if (!window.__noauto && curBeat.slider && !pend && bt > (curBeat.slider === 'hoist' && hoistStep === 4 ? 24 : 50)) next();
  }
}
function render() { if (Post) Post.render(); }

let last = 0, running = true;
function frame(now) {
  requestAnimationFrame(frame); if (!running || window.__hold) return;
  const dt = clamp((now - last) / 1000, .001, .05); last = now;
  if (!started) preTick(dt); else tick(dt);
  /* quality scaler */
  ema += (dt * 1000 - ema) * .05;
  if (Post && !REDUCED) { if (ema > 27) { hiFor += dt; lowFor = 0; } else if (ema < 15) { lowFor += dt; hiFor = 0; } else { hiFor = lowFor = 0; }
    if (hiFor > 1.5 && Post.scale > .5) { Post.scale = Math.max(.5, Post.scale - .08); hiFor = 0; } else if (lowFor > 6 && Post.scale < Q.scale) { Post.scale = Math.min(Q.scale, Post.scale + .06); lowFor = 0; } }
  render();
}

/* ---------- title screen: the two hosts at first light ---------- */
function preTick(dt) {
  U.uTime.value += dt; envTgt = ENV.dawn; lerpTo(envCur, envTgt, 1); applyEnv();
  gMap.visible = false; gBattle.visible = true; gTents.visible = false; gVillage.visible = false; banner.visible = false; pillars.forEach(p => p.visible = false);
  wc.showM = 1; wc.showE = 1; wc.mm = 0; wc.me = 0; wc.shM = [0, 0]; wc.shE = [0, 0];
  TU.uShowM.value = 1.001; TU.uShowE.value = 1.001; TU.uMM.value = 0; TU.uME.value = 0; TU.uWalk.value = 0; TU.uShM.value.set(0, 0); TU.uShE.value.set(0, 0);
  const a = -1.9 + U.uTime.value * .02, r = 230;
  camera.position.set(Math.cos(a) * r, 30, 90 + Math.sin(a) * r * .35); camera.lookAt(0, 14, -170); if (camera.fov !== 42) { camera.fov = 42; camera.updateProjectionMatrix(); }
  terrain.material.uniforms.uCenter.value.set(camera.position.x, camera.position.z); setLamp(0, -9999, 0, 0, 0, 0, 1);
  if (Post) Post.u.uFade.value = Math.max(0, Post.u.uFade.value - dt * .6);
  tickLights(dt); P.flush();
}

/* ---------- input ---------- */
const inCtl = e => e.target.closest && e.target.closest('.ctl,#nav,#mute,#begin');
let px0 = 0, py0 = 0, pt0 = 0, pTrack = false;
addEventListener('pointerdown', e => { if (inCtl(e)) { pTrack = false; return; } pTrack = true; px0 = e.clientX; py0 = e.clientY; pt0 = performance.now(); });
addEventListener('pointerup', e => {
  if (!pTrack || !started) return; pTrack = false;
  const dx = e.clientX - px0, dy = e.clientY - py0;
  if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) { dx > 0 ? next() : back(); }
  else if (Math.hypot(dx, dy) < 14) { if (si === SC.length - 1 && bi === SC[si].beats.length - 1) go(0, 0); else next(); }
});
addEventListener('keydown', e => {
  if (!started) return;
  if (e.target && e.target.tagName === 'INPUT' && (e.key.startsWith('Arrow'))) return;
  if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowLeft' || e.key === 'PageDown') { e.preventDefault(); next(); }
  else if (e.key === 'ArrowRight' || e.key === 'Backspace' || e.key === 'PageUp') { e.preventDefault(); back(); }
});
$back.addEventListener('click', e => { e.stopPropagation(); AU.tick(); back(); });
$('#plan').addEventListener('input', e => { const v = e.target.value / 1000; $('#ctlA').classList.toggle('hot', v < .5); $('#ctlB').classList.toggle('hot', v >= .5); });
$('#hoist').addEventListener('input', e => { const i = +e.target.value; if (i !== hoistStep) hoistTo(i); });
$('#mute').addEventListener('click', e => { e.stopPropagation(); const m = !AU.muted; AU.setMute(m); $('#mute').classList.toggle('off', m); });
document.addEventListener('visibilitychange', () => { running = !document.hidden; last = performance.now(); });
addEventListener('resize', resize);
function resize() { if (!GLOK) return; renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); Post.resize(); }

/* ---------- boot ---------- */
const nextFrame = () => new Promise(r => requestAnimationFrame(r));
async function boot() {
  const bar = $('#bar'), name = $('#stepName'), pct = $('#stepPct'), btn = $('#begin');
  if (!GLOK) { name.textContent = "هذا الجهاز لا يدعم العرض ثلاثي الأبعاد"; $('#note').textContent = "جرّب متصفحًا حديثًا على حاسوب أو هاتف أحدث."; return; }
  const steps = [
    ["فحص الجهاز", () => { }],
    ["رسم الأرض والسماء", () => { resize(); applyEnv(); }],
    ["رصّ الجنود", () => { wc.showM = 1; wc.showE = 1; }],
    ["رسم الخريطة", () => { gMap.visible = true; }],
    ["تجهيز الإضاءة", () => { banner.visible = true; pillars.forEach(p => { p.visible = true; }); gTents.visible = true; gVillage.visible = true; TU.uShowM.value = 1; TU.uShowE.value = 1; envTgt = ENV.dawn; lerpTo(envCur, envTgt, 1); applyEnv(); camera.position.set(0, 60, 200); camera.lookAt(0, 0, -100); Post.render(); }],
    ["إحماء العرض", () => { Post.render(); gMap.visible = false; banner.visible = false; pillars.forEach(p => { p.visible = false; }); gTents.visible = false; gVillage.visible = false; }]
  ];
  for (let i = 0; i < steps.length; i++) {
    name.textContent = steps[i][0]; pct.textContent = AR(Math.round(i / steps.length * 100)) + "٪"; bar.style.width = (i / steps.length * 100) + "%";
    await nextFrame(); await nextFrame(); steps[i][1]();
  }
  bar.style.width = "100%"; pct.textContent = "١٠٠٪"; name.textContent = "جاهز"; btn.disabled = false; $('#note').textContent = "المس الشاشة أو اضغط المسافة للمتابعة. اسحب إلى اليمين للتقدّم وإلى اليسار للرجوع.";
  buildTicks(); last = performance.now();
  btn.addEventListener('click', () => {
    AU.init(); AU.resume(); $('#loader').classList.add('gone'); $('#hud').classList.add('on');
    started = true; fade = 1; Post.u.uFade.value = 1; apply(0, 0, true); fadeT = 1; fade = 1;
    setTimeout(() => { $hint.className = ''; }, 9000);
  });
}
requestAnimationFrame(frame);
boot();
window.__T = { go, next, back, tick, render, apply, get started() { return started; }, SC, wc, camera, cam, hoistTo, Post, TU, renderer, set hold(v) { window.__hold = v; } };
