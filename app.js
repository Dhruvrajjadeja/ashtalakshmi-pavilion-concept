import * as T from 'three';
import {OrbitControls} from './lib/OrbitControls.js';
import {CARDS, PICS, IDEA, PARTS} from './text.js?v=r03';
import {People} from './people.js?v=r03';

const $ = id => document.getElementById(id), canvas = $('c'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
const EYE = 1.62, V = (...a) => new T.Vector3(...a), clamp = T.MathUtils.clamp, smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const opt = {light: touch || (navigator.hardwareConcurrency || 8) <= 2};

// ---------- drawing: every light, shadow and glow was worked out beforehand, so a pixel costs one or two texture reads ----------
const gl = new T.WebGLRenderer({canvas, antialias: true, powerPreference: 'default'}); gl.setClearColor('#0c0a09');
const U = {uCut: {value: 99}, uEnv: {value: null}, uL: {value: 6}, uExp: {value: 1.55}, uLM: {value: null}, uArr: {value: null}, uHall: {value: 99},
  uWB: {value: new T.Matrix3().set(.985, -.02, 0., 0., 1., 0., 0., 0., 1.085)}};
const COMMON = `
uniform float uCut,uExp,uL; uniform mat3 uWB; uniform sampler2D uEnv; varying vec3 vP,vN;
vec3 env(vec3 p,vec3 r,float rough){                 // reflections from one baked panorama, corrected for where you stand
  float a=dot(r.xz,r.xz),b=dot(p.xz,r.xz),c=dot(p.xz,p.xz)-112.; float t=(-b+sqrt(max(b*b-a*c,0.)))/max(a,1e-5);
  float ty=r.y>0.?(8.6-p.y)/max(r.y,1e-4):p.y/max(-r.y,1e-4); t=min(t,max(ty,.05)); vec3 d=normalize(p+r*t-vec3(0.,1.55,5.3));
  vec3 e=textureLod(uEnv,vec2(.5+atan(d.x,-d.z)*.15915494,.5+asin(clamp(d.y,-1.,1.))*.31830989),rough*7.).rgb; return e*e*uL; }
vec3 shade(vec3 al,vec3 li,vec3 n,float spec,float rough){
  vec3 v=normalize(cameraPosition-vP); float nv=clamp(dot(n,v),0.,1.); float f=spec*(.04+.96*pow(1.-nv,5.)*(1.-rough)*(1.-rough*.6));
  return al*li*(1.-f)+(spec>.02?env(vP,reflect(-v,n),rough)*f*clamp(dot(li,vec3(.3,.59,.11))*1.7,0.,1.):vec3(0.)); }
vec4 done(vec3 c){                                  // same colour response as the still pictures (Khronos neutral)
  c=max(uWB*c*uExp,0.); float x=min(c.r,min(c.g,c.b)),o=x<.08?x-6.25*x*x:.04; c-=o; float p=max(c.r,max(c.g,c.b));
  if(p>=.76){ float n=1.-.0576/(p+.24-.76); c*=n/p; c=mix(c,vec3(n),1.-1./(.15*(p-n)+1.)); }
  c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); return vec4(c+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.,1.); }`;
const make = (v, f, u = {}, side = T.FrontSide) => new T.ShaderMaterial({uniforms: {...U, ...u}, side, vertexShader: `varying vec3 vP,vN; ${v}`, fragmentShader: COMMON + f});
const STACK_V = `attribute vec4 aM,aL; uniform float uUV,uL; varying vec2 vUv; varying vec3 vL; flat varying vec3 vM; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normal; vUv=uv*uUV; vL=aL.rgb*aL.rgb*uL; vM=aM.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const HEAD = `varying vec2 vUv; varying vec3 vL; flat varying vec3 vM; void main(){ if(vP.y>uCut) discard; vec3 n=normalize(gl_FrontFacing?vN:-vN);`;
const stackMat = uv => make(STACK_V, `uniform sampler2DArray uArr; ${HEAD} gl_FragColor=done(shade(texture(uArr,vec3(vUv,floor(vM.x*255.+.5))).rgb,vL,n,vM.y,vM.z)); }`, {uUV: {value: uv}}, T.DoubleSide);
const peopleMat = (map, hair) => make(STACK_V, `uniform sampler2D uMap; ${HEAD} vec4 t=texture2D(uMap,vUv); ${hair ? 'if(t.a<.42) discard;' : ''} gl_FragColor=done(shade(t.rgb,vL*1.08,n,.22,.55)); }`, {uUV: {value: 1}, uMap: {value: map}}, hair ? T.DoubleSide : T.FrontSide);
const plainMat = hall => make(STACK_V, `uniform float uHall; ${HEAD} ${hall ? 'if(vP.y>uHall) discard;' : ''} gl_FragColor=done(vL${hall ? '*vec3(1.25,1.22,1.18)' : '*.90'}); }`, {uUV: {value: 1}}, T.DoubleSide);
const ARCH_V = `attribute vec2 uv2; attribute vec4 aC; varying vec2 vUv,vLm; varying vec4 vC; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normal; vUv=uv; vLm=uv2; vC=aC; gl_Position=projectionMatrix*viewMatrix*w; }`;
const RING = 'float rr=length(vP.xz); if(vP.y>-.01&&rr<4.&&rr>2.05){ float q=dot(a,vec3(.3,.59,.11)); a=vec3(.155,.160,.170)*clamp(q/.062,.55,1.6); } else if(vP.y>-.01&&rr<4.05&&rr>=4.) a=vec3(.55,.54,.50);';
const archMat = (map, spec, rough, extra = '') => make(ARCH_V, `uniform sampler2D uMap,uLM; uniform vec4 uRect; uniform vec2 uS; varying vec2 vUv,vLm; varying vec4 vC; void main(){ if(vP.y>uCut) discard; vec3 l=texture2D(uLM,vLm).rgb; l=l*l*uL; ${map ? 'vec3 a=texture2D(uMap,uRect.xy+vUv*uRect.zw).rgb; float s=uS.x;' : 'vec3 a=vC.rgb; float s=vC.a;'} ${extra} gl_FragColor=done(shade(a,l,normalize(vN),s,uS.y)); }`, {uMap: {value: map}, uRect: {value: new T.Vector4(0, 0, 1, 1)}, uS: {value: new T.Vector2(spec, rough)}}, T.DoubleSide);
const glowMat = hall => make(`attribute vec3 aC; varying vec3 vL; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vL=aC; gl_Position=projectionMatrix*viewMatrix*w; }`, `varying vec3 vL; uniform float uHall; void main(){ if(vP.y>uCut${hall ? '||vP.y>uHall' : ''}) discard; gl_FragColor=done(vL); }`, {}, T.DoubleSide);
const screenMat = () => make(`varying vec2 vUv; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vUv=uv; gl_Position=projectionMatrix*viewMatrix*w; }`, `uniform sampler2D uA,uB; uniform float uF; varying vec2 vUv; void main(){ if(vP.y>uCut) discard; vec3 c=mix(texture2D(uA,vUv).rgb,texture2D(uB,vUv).rgb,uF)*1.18; gl_FragColor=vec4(mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)),1.); }`, {uA: {value: null}, uB: {value: null}, uF: {value: 0}});

const glassMat = () => { const m = make(`void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normal; gl_Position=projectionMatrix*viewMatrix*w; }`, `void main(){ if(vP.y>uCut) discard; vec3 n=normalize(gl_FrontFacing?vN:-vN),v=normalize(cameraPosition-vP); float f=.04+.66*pow(1.-clamp(dot(n,v),0.,1.),5.); vec3 e=env(vP,reflect(-v,n),.10); e*=min(1.,1.1/max(max(e.r,max(e.g,e.b)),.001)); gl_FragColor=vec4(done(e*f*.55).rgb*smoothstep(.0,.05,f)*.8,.025+f*.30); }`, {}, T.DoubleSide); Object.assign(m, {transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor}); return m; };
const scene = new T.Scene(), layer = {}; for (const n of ['Arch', 'Props', 'People', 'Ceil', 'Roof', 'Route', 'Hall', 'Glow', 'Ink']) scene.add(layer[n] = new T.Group());
function redPath(route) { const P = [], I = [], w = .045; route.forEach((p, i) => { const q = route[Math.max(0, i - 1)], r = route[Math.min(route.length - 1, i + 1)], l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1, nx = -(r[1] - q[1]) / l * w, nz = (r[0] - q[0]) / l * w; P.push(p[0] + nx, .006, p[1] + nz, p[0] - nx, .006, p[1] - nz); if (i) { const k = 2 * i; I.push(k - 2, k - 1, k, k - 1, k + 1, k); } }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I); layer.Route.add(new T.Mesh(g, new T.MeshBasicMaterial({color: '#8f1f22', side: T.DoubleSide, toneMapped: false}))); }
let ticks = 0, total = 1; const tick = () => { ticks++; const b = $('load').querySelector('b'); if (b) b.style.width = 100 * Math.min(1, ticks / total) + '%'; };
const image = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => { const f = () => { tick(); ok(i); }; i.decode ? i.decode().then(f, f) : f(); }; i.onerror = () => no(new Error('missing ' + url)); i.src = url; });      // decoded away from the drawing thread, so walking does not stutter
function texture(img, {data = false, repeat = false, mips = true} = {}) { const t = new T.Texture(img); t.colorSpace = data ? T.NoColorSpace : T.SRGBColorSpace; t.wrapS = t.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping; t.generateMipmaps = mips; t.minFilter = mips ? T.LinearMipmapLinearFilter : T.LinearFilter; t.anisotropy = data ? 1 : 8; t.needsUpdate = true; return t; }
function stack(img) { const s0 = img.width / 4, s = opt.light ? 256 : 512, n = 32, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d', {willReadFrequently: true}), d = new Uint8Array(s * s * 4 * n); g.setTransform(1, 0, 0, -1, 0, s);
  for (let i = 0; i < n; i++) { g.drawImage(img, (i % 4) * s0, (i >> 2) * s0, s0, s0, 0, 0, s, s); d.set(g.getImageData(0, 0, s, s).data, i * s * s * 4); }
  const t = new T.DataArrayTexture(d, s, s, n); t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }

const panels = [], screens = [], parts = [], late = {}; let info, npc = null, mats = null;
function unpack(buf, tex, into) {              // one file of the model; the first one also brings the layout
  const n0 = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n0))); let o = 4 + n0; if (head.layout) info = head;
  mats ??= {stack: {}, plain: plainMat(false), hall: plainMat(true), glow: glowMat(false), hallglow: glowMat(true), glass: glassMat()};
  for (const c of head.chunks) {
    const g = new T.BufferGeometry(), home = into || layer[c.g]; let mat;
    if (c.shapes) {
      const A = []; for (const [r, k] of c.shapes) { A.push(new Float32Array(buf.slice(o, o + r * k * 4))); o += r * k * 4; }
      if (c.k === 'glow') { g.setAttribute('position', new T.BufferAttribute(A[0], 3)); g.setAttribute('aC', new T.BufferAttribute(A[1], 3)); g.setIndex(new T.BufferAttribute(Uint32Array.from(A[2]), 1)); mat = c.g === 'Hall' ? mats.hallglow : mats.glow; home.add(new T.Mesh(g, mat)); continue; }
      if (c.k === 'glass') { g.setAttribute('position', new T.BufferAttribute(A[0], 3)); g.setAttribute('normal', new T.BufferAttribute(A[1], 3)); g.setIndex(new T.BufferAttribute(Uint32Array.from(A[2]), 1)); const m = new T.Mesh(g, mats.glass); m.renderOrder = 3; home.add(m); continue; }
      [['position', 3], ['normal', 3], ['uv', 2], ['uv2', 2], ['aC', 4]].forEach(([n, k], i) => A[i].length && g.setAttribute(n, new T.BufferAttribute(A[i], k))); g.setIndex(new T.BufferAttribute(Uint32Array.from(A[5]), 1));
      const S = {plyfloor: [tex.floor, 0, 1, RING], ply: [tex.ply, .45, .42], steptile: [tex.step, .45, .40], gravel: [tex.gravel, .1, .9], labels: [tex.labels, .05, .7], labels2: [tex.labels2, .2, .5], fascia: [tex.fascia, .0, .8], minis: [tex.minis, .12, .5], patt: [tex.patt, .06, .8]}[c.k], m = new T.Mesh(g);
      if (c.k === 'plain') m.material = archMat(null, 0, .45); else if (S) { m.material = archMat(...S); if (LATE.includes(c.k)) (late[c.k] ??= []).push(m.material); }
      else { const base = c.k.split('@')[0], [x, y, w, h] = tex.map.pos[base], [W, H] = tex.map.size, lit = /^(outc|x)_/.test(base), mt = archMat(tex.panels, lit ? .04 : .10, .5), r = new T.Vector4(x / W, (H - y - h) / H, w / W, h / H); mt.uniforms.uRect.value = r; m.material = mt; const q = A[1]; panels.push({name: base, mat: mt, lo: r, mid: V(...c.mid), nor: V(q[0], q[1], q[2]), far: base[0] === 'o' ? 15 : 11, hi: false}); }
      home.add(m); continue;
    }
    const b = new Uint8Array(buf, o, c.len), n = c.n; o += c.len; let p = 0;
    const u16 = (a, k, s) => { for (let i = 0, v = 0; i < n; i++) { v = v + b[p + i] + (b[p + n + i] << 8) & 65535; a[i * s + k] = v; } p += 2 * n; }, u8 = (a, k, s) => { for (let i = 0, v = 0; i < n; i++) { v = v + b[p + i] & 255; a[i * s + k] = v; } p += n; };
    const P = new Uint16Array(n * 4), N = new Int8Array(n * 4), UV = new Uint16Array(n * 2), M = new Uint8Array(n * 4), L8 = new Uint8Array(n * 4), L = new Uint16Array(n * 4);
    for (const k of [0, 1, 2]) u16(P, k, 4); { const e = new Uint8Array(n * 2); u8(e, 0, 2); u8(e, 1, 2); for (let i = 0; i < n; i++) { let x = e[2 * i] / 126 - 1, y = e[2 * i + 1] / 126 - 1; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (t >= 0 ? 1 : -1); y = (1 - Math.abs(t)) * (y >= 0 ? 1 : -1); } const l = 127 / Math.hypot(x, y, z); N[4 * i] = x * l; N[4 * i + 1] = y * l; N[4 * i + 2] = z * l; } }
    for (const k of [0, 1]) u16(UV, k, 2); for (const k of [0, 1, 2]) u8(M, k, 4); for (const k of [0, 1, 2]) u8(L8, k, 4);
    for (let i = 0; i < 4 * n; i += 4) { const y = L8[i] * 257, r = y * L8[i + 1] / 128, b = y * L8[i + 2] / 128, g = (y - .3 * r - .11 * b) / .59; L[i] = Math.min(65535, r); L[i + 1] = clamp(g, 0, 65535); L[i + 2] = Math.min(65535, b); }      // strength and colour of the light are stored apart
    const I = new (n < 65536 ? Uint16Array : Uint32Array)(c.m); for (let i = 0, h = 0; i < c.m; i++) { const d = b[p + i] | b[p + c.m + i] << 8 | b[p + 2 * c.m + i] << 16; I[i] = h - d; if (!d) h++; }
    g.setAttribute('position', new T.BufferAttribute(P, 4, true)); g.setAttribute('normal', new T.BufferAttribute(N, 4, true)); g.setAttribute('aL', new T.BufferAttribute(L, 4, true));
    if (c.k !== 'plain') { g.setAttribute('uv', new T.BufferAttribute(UV, 2, true)); g.setAttribute('aM', new T.BufferAttribute(M, 4, true)); } g.setIndex(new T.BufferAttribute(I, 1)); g.boundingSphere = new T.Sphere(V(.5, .5, .5), .8661);
    mat = c.k === 'stack' ? mats.stack[c.uv[1]] ??= stackMat(c.uv[1]) : c.g === 'Hall' ? mats.hall : mats.plain;
    const m = new T.Mesh(g, mat); m.matrixAutoUpdate = false; m.matrix.makeScale(...c.sz).setPosition(...c.lo); home.add(m); if (c.vis) parts.push({m, vis: Uint8Array.from(atob(c.vis), q => q.charCodeAt(0))});
  }
  seenFrom = -2; for (const s of head.screens || []) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(s.p.flat()), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); const m = new T.Mesh(g, screenMat()); layer.Arch.add(m); screens.push({n: s.n, m, i: 0, t: 0, list: []}); }
}
// parts that stand completely behind walls from where you are, are not drawn at all (worked out beforehand for every square metre)
let seenFrom = -2;
function cull(all) { const n = info.cells, i = Math.floor(cam.position.x + n / 2), j = Math.floor(cam.position.z + n / 2), k = all || i < 0 || j < 0 || i >= n || j >= n ? -1 : j * n + i; if (k === seenFrom) return; seenFrom = k; for (const p of parts) p.m.visible = k < 0 || !!(p.vis[k >> 3] >> (k & 7) & 1); }

// ---------- cameras ----------
const cam = new T.PerspectiveCamera(56, 1, .08, 90), planCam = new T.OrthographicCamera(-14, 14, 14, -14, 1, 80); planCam.position.set(0, 40, 0); planCam.up.set(0, 0, -1); planCam.lookAt(0, 0, 0);
const orbit = new OrbitControls(cam, canvas); orbit.enableDamping = !calm; orbit.dampingFactor = .09; orbit.minDistance = 2; orbit.maxDistance = 34; orbit.maxPolarAngle = Math.PI / 2 - .03; orbit.enabled = false;
const planCtl = new OrbitControls(planCam, canvas); planCtl.enableRotate = false; planCtl.screenSpacePanning = true; planCtl.minZoom = .6; planCtl.maxZoom = 8; planCtl.mouseButtons = {LEFT: T.MOUSE.PAN, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.PAN}; planCtl.touches = {ONE: T.TOUCH.PAN, TWO: T.TOUCH.DOLLY_PAN}; planCtl.enabled = false;
let unlocked = -9e9, mode = 'intro', free = '', yaw = 0, pitch = 0, yawT = 0, pitchT = 0, dirty = true, tipTimer; const keys = new Set(), vel = V(), stick = {x: 0, y: 0, id: null};
const on = {Ceil: 1, Roof: 1, People: 1, Route: 0, Hall: 1};

function tip(t, s = 6) { clearTimeout(tipTimer); $('tip').textContent = t; $('tip').classList.toggle('off', !t); if (t) tipTimer = setTimeout(() => $('tip').classList.add('off'), s * 1000); }
const SAY = {look: touch ? 'Drag to look around' : 'Drag to look around, or use the keys to walk', orbit: touch ? 'Drag to turn, pinch to zoom' : 'Drag to turn, scroll to zoom, right-drag to move', plan: 'Drag to move, scroll or pinch to zoom', tour: 'Drag the picture to stop and look around'};
function setMode(m) {
  mode = m; keys.clear(); vel.set(0, 0, 0); drag = null; tour.on = false; free = ''; dirty = true; if (m !== 'walk' && document.pointerLockElement) document.exitPointerLock();
  const walk = m === 'walk', ui = !['walk', 'intro'].includes(m); $('intro').hidden = m !== 'intro'; $('ui').hidden = !ui; document.body.className = `m-${m}`; canvas.tabIndex = m === 'intro' ? -1 : 0; $('menu').textContent = touch ? 'Menu' : 'Menu (Esc)'; closeCard(); $('dot').hidden = !walk || touch; $('menu').hidden = !walk; $('stick').hidden = !touch || !(walk || m === 'look');
  document.querySelectorAll('#modes button, #b-tour').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); $('resume').hidden = m !== 'look'; $('tourbar').hidden = m !== 'tour'; $('cutbar').hidden = m !== 'plan'; fold(); $('marks').hidden = m !== 'plan'; $('say').textContent = SAY[m] || '';
  orbit.enabled = m === 'orbit'; planCtl.enabled = m === 'plan'; if (m !== 'plan') { U.uCut.value = 99; layer.Ink.visible = false; } show(); if (!walk) tip('');
}
const fold = k => { if (k) closeCard(); for (const n of ['more', 'stops', 'show']) $(n).hidden = !(n === k && $(n).hidden); $('b-more').setAttribute('aria-expanded', !$('more').hidden); };
$('b-more').onclick = () => fold($('stops').hidden && $('show').hidden ? 'more' : ''); $('more').addEventListener('click', e => { if (!['b-stops', 'b-show'].includes(e.target.id)) fold(); });
$('b-stops').onclick = () => fold('stops'); $('b-show').onclick = () => fold('show');
function show() { for (const n in on) layer[n].visible = !!on[n]; if (mode === 'plan') layer.Ceil.visible = layer.Roof.visible = layer.People.visible = false; dirty = true; }

// Free look: the mouse turns the view with no button held. Esc lets go. If the browser refuses to hold the pointer, the view follows the pointer instead.
function walk(first) {
  setMode('walk'); canvas.focus({preventScroll: true}); if (touch) return tip('Drag to look, use the round pad to walk');
  const help = 'Move the mouse to look, walk with W A S D or the arrows. E for details, Esc for the menu.';
  // browsers refuse a new lock for a moment after Esc, so ask once more a little later
  const plan2 = () => { if (mode === 'walk' && !free) { free = 'hover'; hover = null; document.body.classList.remove('free'); $('dot').hidden = true; tip(help, first ? 9 : 5); if (performance.now() - unlocked < 2600) setTimeout(() => { if (mode === 'walk' && free === 'hover') try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} }, 1500); } };
  try { const p = canvas.requestPointerLock(); p?.then?.(() => tip(help, first ? 9 : 4)).catch(plan2); setTimeout(() => { if (!document.pointerLockElement) plan2(); }, 900); } catch { plan2(); }
}
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === canvas) { free = 'lock'; document.body.classList.add('free'); $('dot').hidden = false; } else if (free === 'lock') { free = ''; unlocked = performance.now(); if (mode === 'walk') setMode('look'); } });
let hover = null, drag = null, edge = [0, 0];
const turn = (dx, dy, k) => { yawT -= clamp(dx, -160, 160) * k; pitchT = clamp(pitchT - clamp(dy, -160, 160) * k, -1.3, 1.3); };
addEventListener('pointermove', e => {
  if (free === 'lock') return turn(e.movementX, e.movementY, .0021);
  if (free === 'hover' && mode === 'walk' && e.pointerType === 'mouse') { if (hover) turn(e.clientX - hover[0], e.clientY - hover[1], .0042); hover = [e.clientX, e.clientY]; const f = (p, w) => p < .07 * w ? p / (.07 * w) - 1 : p > .93 * w ? (p - .93 * w) / (.07 * w) : 0; edge = [f(e.clientX, innerWidth), f(e.clientY, innerHeight)]; return; }
  if (drag && drag.id === e.pointerId) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY; turn(-dx, -dy, touch ? .0052 : .0036); }
});
document.documentElement.addEventListener('pointerleave', () => { hover = null; });
canvas.addEventListener('pointerdown', e => {
  fold();
  if (mode === 'tour') { const c = tour.outside; setMode('look'); if (c) place(...START); }
  if ((mode === 'look' || (mode === 'walk' && touch)) && !drag) { drag = {id: e.pointerId, x: e.clientX, y: e.clientY, far: 0}; canvas.setPointerCapture(e.pointerId); }
});
const drop = e => { if (drag && drag.id === e.pointerId) drag = null; }; canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
$('resume').onclick = () => walk(); $('menu').onclick = () => setMode('look');
const MAP = {ArrowUp: 'w', ArrowDown: 's', ArrowLeft: 'l', ArrowRight: 'r', KeyW: 'w', KeyS: 's', KeyA: 'a', KeyD: 'd', ShiftLeft: 'run', ShiftRight: 'run'};
addEventListener('keydown', e => {
  if (mode === 'intro') { if (e.code === 'Enter' && document.activeElement === document.body && document.body.dataset.ready && $('pics').hidden) $('g-walk').click(); if ($('pics').hidden) return; }
  if (e.code === 'Escape') { if (document.body.classList.contains('bare')) document.body.classList.remove('bare'); if (!$('pics').hidden) return closePics(); if (!$('idea').hidden) return closeIdea(); if (['more', 'stops', 'show'].some(n => !$(n).hidden)) return fold(); if (!$('card').hidden && mode !== 'walk') return closeCard(); if (mode === 'walk' || mode === 'tour') { const c = mode === 'tour' && tour.outside; setMode('look'); if (c) place(...START); } return; }
  if (!$('pics').hidden) { if (e.code === 'ArrowRight') pic(1); if (e.code === 'ArrowLeft') pic(-1); return; }
  if (e.target.closest?.('input,select') || !$('idea').hidden || e.ctrlKey || e.metaKey) return;
  if ((mode === 'walk' || mode === 'look') && MAP[e.code]) { keys.add(MAP[e.code]); if (e.code.startsWith('Arrow')) e.preventDefault(); }
  if (e.code === 'KeyH' && mode !== 'intro') { document.body.classList.toggle('bare'); return; }
  if (e.code === 'KeyE' && ['walk', 'look', 'tour'].includes(mode)) $('card').hidden ? here && openCard(here.card) : closeCard();
});
addEventListener('keyup', e => keys.delete(MAP[e.code])); addEventListener('blur', () => keys.clear());
{ const s = $('stick'), move = e => { const r = s.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46, l = Math.max(1, Math.hypot(x, y)); stick.x = x / l; stick.y = y / l; s.firstElementChild.style.transform = `translate(${stick.x * 40}px,${stick.y * 40}px)`; }, end = () => { stick.x = stick.y = 0; stick.id = null; s.firstElementChild.style.transform = ''; };
  s.onpointerdown = e => { stick.id = e.pointerId; s.setPointerCapture(e.pointerId); move(e); }; s.onpointermove = e => { if (e.pointerId === stick.id) move(e); }; s.onpointerup = s.onpointercancel = end; }

// ---------- walking: a 26 cm circle that slides along anything solid ----------
function settle(p) {
  const r = .26;
  for (let pass = 0; pass < 3; pass++) {
    for (const [, x, z, q] of npc ? [...info.layout.round, ...npc.solids(on.People).map(c => ['', ...c])] : info.layout.round) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1e-6; if (d < q + r) { p.x = x + dx / d * (q + r); p.z = z + dz / d * (q + r); } }
    for (const [, ...g] of info.layout.poly) {
      let best = 1e9, bx, bz, inside = false;
      for (let i = 0, j = g.length - 1; i < g.length; j = i++) { const [x1, z1] = g[j], [x2, z2] = g[i], ex = x2 - x1, ez = z2 - z1, t = clamp(((p.x - x1) * ex + (p.z - z1) * ez) / (ex * ex + ez * ez || 1), 0, 1), cx = x1 + ex * t, cz = z1 + ez * t, d = Math.hypot(p.x - cx, p.z - cz); if (d < best) { best = d; bx = cx; bz = cz; } if (z1 > p.z !== z2 > p.z && p.x < ex * (p.z - z1) / ez + x1) inside = !inside; }
      if (inside || best < r) { const s = inside ? -1 : 1, d = best || 1e-6, k = (r - s * best) / d * s; p.x += (p.x - bx) * k; p.z += (p.z - bz) * k; }
    }
  }
  p.x = clamp(p.x, -15, 15); p.z = clamp(p.z, -15.5, 15.5); return p;
}
function step(dt) {
  if (keys.has('l') || keys.has('r')) yawT += (keys.has('l') - keys.has('r')) * 1.7 * dt; if (free === 'hover' && hover) { yawT -= edge[0] * 2.2 * dt; pitchT = clamp(pitchT - edge[1] * .8 * dt, -1.3, 1.3); }
  const k = 1 - Math.exp(-dt * 26); yaw += (yawT - yaw) * k; pitch += (pitchT - pitch) * k; if (Math.abs(yawT - yaw) + Math.abs(pitchT - pitch) < 1e-5) { yaw = yawT; pitch = pitchT; }
  let f = keys.has('w') - keys.has('s') - stick.y, r = keys.has('d') - keys.has('a') + stick.x; const l = Math.hypot(f, r), sp = 1.75 * (keys.has('run') ? 2 : 1); if (l > 1) { f /= l; r /= l; }
  const s = Math.sin(yaw), c = Math.cos(yaw), q = 1 - Math.exp(-dt * 9); vel.x += ((-s * f + c * r) * sp - vel.x) * q; vel.z += ((-c * f - s * r) * sp - vel.z) * q; if (vel.length() < .004) vel.set(0, 0, 0);
  if (vel.x || vel.z) for (let i = 0; i < 3; i++) { cam.position.x += vel.x * dt / 3; cam.position.z += vel.z * dt / 3; settle(cam.position); }
  cam.position.y = EYE; cam.rotation.set(pitch, yaw, 0, 'YXZ');
}
function place(x, z, tx, ty, tz) { cam.position.set(x, EYE, z); settle(cam.position); yaw = yawT = Math.atan2(cam.position.x - tx, cam.position.z - tz); pitch = pitchT = Math.atan2(ty - EYE, Math.hypot(tx - cam.position.x, tz - cam.position.z)); vel.set(0, 0, 0); dirty = true; }
const START = [0, 15.1, 0, 2.1, 0], fade = f => { $('fade').classList.add('on'); setTimeout(() => { f(); dirty = true; setTimeout(() => $('fade').classList.remove('on'), 90); }, calm ? 0 : 200); };

// ---------- places, details ----------
let POI = [], here = null;
function places() {
  const L = info.layout, dir = 0;
  const A = PARTS.views; POI = PARTS.order.map(k => { const s = L.stops.find(q => q.n === k), v = A[k]; return {n: '', name: CARDS[k].t, card: k, x: s ? s.x : k === '0' ? 0 : 0, z: s ? s.z : k === '0' ? 7.3 : 0, r: s ? 1.9 : k === '0' ? 1.4 : 2.9, at: v}; });
  POI.push({name: CARDS.gate.t, card: 'gate', x: 0, z: 10.6, r: 2.6, at: A.gate}, {name: CARDS.col.t, card: 'col', x: A.col[0], z: A.col[1], r: .7, at: A.col}, {name: CARDS.pots.t, card: 'pots', x: A.pots[0], z: A.pots[1], r: .9, at: A.pots});
  $('stops').querySelector('ol').innerHTML = POI.map((p, i) => `<li><button data-i="${i}">${p.n ? `<i>${p.n}</i>` : '<i></i>'}${p.name}</button></li>`).join('');
}
$('stops').onclick = e => { const b = e.target.closest('button'); if (b) { fold(); fade(() => { setMode('look'); place(...POI[b.dataset.i].at); }); } };
function locate() { let best = null, q = 1; if (mode === 'walk' || mode === 'look') for (const p of POI) { const d = Math.min(Math.hypot(cam.position.x - p.x, cam.position.z - p.z) / p.r, Math.hypot(cam.position.x - p.at[0], cam.position.z - p.at[1]) / .9); if (d < q) { q = d; best = p; } }
  if (mode === 'tour') best = tour.at ? POI[tour.at - 1] : null; if (best === here) return; here = best; $('where').hidden = !best; if (best) $('w-name').textContent = best.name; if (!$('card').hidden && best) openCard(best.card); }
function openCard(k) { const c = CARDS[k]; $('card').lastElementChild.innerHTML = `<h2>${c.t}</h2>${c.p.map(x => `<p>${x}</p>`).join('')}${c.li ? `<ul>${c.li.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}${c.src ? `<small>${c.src}</small>` : ''}`; $('card').hidden = false; document.body.classList.add('carded'); fold(); $('w-more').textContent = touch ? 'Close' : 'Close (E)'; }
function closeCard() { $('card').hidden = true; document.body.classList.remove('carded'); $('w-more').textContent = touch ? 'Details' : 'Details (E)'; }
$('w-more').onclick = () => $('card').hidden ? here && openCard(here.card) : closeCard(); $('card').querySelector('.x').onclick = closeCard;

// ---------- guided tour: along the red line, a stay at every stop, then the pavilion from the hall ----------
const tour = {s: 0, on: false, end: 1, walk: 1, at: 0, outside: false}, OUTRO = 9;
function planTour() { tour.walk = (PARTS.tour.x.length - 1) * PARTS.tour.dt; tour.end = tour.walk + OUTRO; }
const curve = (a, u) => { const i = clamp(Math.floor(u), 0, a.length - 2), t = u - i, p1 = a[i], p2 = a[i + 1], p0 = a[Math.max(0, i - 1)], p3 = a[Math.min(a.length - 1, i + 2)]; return p1 + .5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0))); };
function tourAt(t) {
  const P = PARTS.tour, was = tour.outside; dirty = true; tour.outside = t >= tour.walk; tour.at = 0;
  if (tour.outside) { if (!was && tour.on) { $('fade').classList.add('on'); setTimeout(() => $('fade').classList.remove('on'), 260); } const u = (t - tour.walk) / OUTRO; cam.position.set(-7.6 + 3.6 * u, 1.66, 15.3); cam.lookAt(-.9 + .7 * u, 2.2, 8); return; }
  const u = t / P.dt; cam.position.set(curve(P.x, u), EYE, curve(P.z, u)); yaw = yawT = curve(P.yaw, u); pitch = pitchT = curve(P.pitch, u); cam.rotation.set(pitch, yaw, 0, 'YXZ'); const s = P.stops.find(q => t >= q[0] && t < q[1]); if (s) tour.at = s[2];
}
function play(v) { if (v && tour.s >= tour.end) tour.s = 0; tour.on = v; $('t-play').textContent = v ? 'Pause' : 'Play'; }
$('t-play').onclick = () => play(!tour.on); $('t-pos').oninput = e => { play(false); tour.s = e.target.value * tour.end; tourAt(Math.min(tour.s, tour.end - .01)); };

function start(m) { fade(() => { setMode(m === 'walk' ? 'look' : m);
  if (m === 'orbit') { cam.position.set(-13.5, 13.5, 18.5); orbit.target.set(0, .2, .6); if (innerWidth < innerHeight) cam.position.multiplyScalar(1.45); orbit.update(); }
  if (m === 'tour') { tour.s = 0; tourAt(0); play(true); }
  if (m === 'plan') { U.uCut.value = +$('c-pos').value; planCam.zoom = 1; planCam.position.set(shift[0], 40, shift[1]); planCtl.target.set(shift[0], 0, shift[1]); planCam.updateProjectionMatrix(); planCtl.update(); ink(); }
  if (m === 'look' && last && last !== 'look' && last !== 'tour') place(...START); }); }
let last = ''; $('modes').onclick = $('b-tour').onclick = e => { const m = e.target.closest('button')?.dataset.m; if (m && m !== mode) { last = mode; start(m); } };
$('g-walk').onclick = () => { place(...START); walk(true); }; $('g-tour').onclick = () => start('tour'); $('g-pics').onclick = $('b-pics').onclick = () => openPics();
$('full').hidden = !document.fullscreenEnabled; $('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

// ---------- plan: names, what is seen first, and a filled cut ----------
let shift = [0, 0];
function marks() {                                   // drawn on their own sheet, always sharp
  const c = $('marks'), d = Math.min(devicePixelRatio, 2), W = innerWidth, H = innerHeight, g = c.getContext('2d'); if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
  const v = V(), at = (x, z) => { v.set(x, 0, z).project(planCam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }, m = at(1, 0)[0] - at(0, 0)[0], small = m < 21, fs = clamp(m * .5, 12, 17);
  g.strokeStyle = '#b3261e'; g.lineWidth = 2.5; g.setLineDash([10, 7]); g.beginPath(); info.layout.route.forEach((p, i) => i ? g.lineTo(...at(...p)) : g.moveTo(...at(...p))); g.stroke(); g.setLineDash([]); g.fillStyle = '#b3261e';
  for (let i = 14; i < info.layout.route.length - 4; i += 11) { const [p, r] = [at(...info.layout.route[i - 1]), at(...info.layout.route[i])], t = Math.atan2(r[1] - p[1], r[0] - p[0]); g.save(); g.translate(...r); g.rotate(t); g.beginPath(); g.moveTo(7, 0); g.lineTo(-5, -6); g.lineTo(-5, 6); g.fill(); g.restore(); }
  const pill = (t, x, z, bg, s = fs) => { const [a, b] = at(x, z), L = t.split('|'); g.font = `400 ${s}px 'Libre Baskerville', Georgia, serif`; const w = Math.max(...L.map(q => g.measureText(q).width)) + 14, h = L.length * s * 1.12 + 8; g.fillStyle = bg; g.beginPath(); g.roundRect(a - w / 2, b - h / 2, w, h, 6); g.fill(); g.fillStyle = '#fff'; L.forEach((q, i) => g.fillText(q, a, b + (i - (L.length - 1) / 2) * s * 1.12 + 1.5)); };
  const disc = (x, z, bg, t, r) => { const [a, b] = at(x, z); g.fillStyle = bg; g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `500 ${r * 1.1}px Cinzel, Georgia, serif`; g.fillText(t, a, b + r * .08); };
  for (const p of info.layout.stops) { const t = p.deg * Math.PI / 180, x = Math.cos(t) * 9.05, z = -Math.sin(t) * 9.05; small ? pill(PARTS.plan[p.n].split('|')[0], x, z, '#1f1b19', 11) : pill(PARTS.plan[p.n], x, z, '#1f1b19', fs * .92); }
  if (!small) { pill('Live loom', 0, 0, '#7a2229'); pill('PM walk', -3.05, .9, '#b3261e', fs * .85); }
  pill('Main entrance', small ? 1.6 : 0, small ? 13.1 : 12.3, '#1c1715');
}
const inkMat = new T.MeshBasicMaterial({color: '#2b2422', toneMapped: false, depthTest: true});
function ink() { const h = U.uCut.value; for (const m of layer.Ink.children) m.geometry.dispose(); layer.Ink.clear(); const add = q => { const s = new T.Shape(q.map(([x, z]) => new T.Vector2(x, -z))), m = new T.Mesh(new T.ShapeGeometry(s, 20), inkMat); m.rotation.x = -Math.PI / 2; m.position.y = h; layer.Ink.add(m); };
  for (const p of info.layout.poly) if ((p[0] === 'Walls' && h < 3.6) || (p[0] === 'Posts' && h < 3.05)) add(p.slice(1)); layer.Ink.visible = true; dirty = true; }
$('c-pos').oninput = e => { U.uCut.value = +e.target.value; $('c-val').textContent = (+e.target.value).toFixed(1); ink(); };

// ---------- show, pictures, idea ----------
const NAMES = {Route: 'Red PM path', People: 'People', Hall: 'Exhibition hall'};
$('show').insertAdjacentHTML('beforeend', '<h3>Layers</h3>' + Object.entries(NAMES).map(([k, n]) => `<label><input type="checkbox" data-k="${k}" ${on[k] ? 'checked' : ''}>${n}</label>`).join('') + '<label><input type="checkbox" data-k="lite">Lighter graphics</label>' + (touch ? '' : '<p>Press H to hide all controls, for a clean picture</p>'));
$('show').onchange = e => { const k = e.target.dataset.k; if (k === 'lite') { opt.lite = e.target.checked; size(); } else on[k] = +e.target.checked; show(); };
let pi = 0; const pics = $('pics'), pic = d => { pi = (pi + d + PICS.length) % PICS.length; pics.querySelector('img').src = `./pics/${PICS[pi][0]}.webp?v=r03`; pics.querySelector('img').alt = PICS[pi][1]; pics.querySelector('p').textContent = `${PICS[pi][1]} (${pi + 1} of ${PICS.length})`; new Image().src = `./pics/${PICS[(pi + 1) % PICS.length][0]}.webp?v=r03`; };
function openPics() { pics.hidden = false; pic(0); $('p-x').focus(); } function closePics() { pics.hidden = true; dirty = true; } $('p-x').onclick = closePics; pics.onclick = e => { if (e.target.dataset.d) pic(+e.target.dataset.d); };
$('idea').lastElementChild.innerHTML = IDEA; function closeIdea() { $('idea').hidden = true; dirty = true; } $('b-idea').onclick = () => { $('idea').hidden = false; $('idea').scrollTop = 0; $('idea').querySelector('.x').focus(); }; $('idea').querySelector('.x').onclick = closeIdea;

// ---------- sharper wall panels near you, films on the screens ----------
const sharpTex = new Map();
function sharpen() {
  if (mode === 'plan' || mode === 'orbit' || !ready2) return; const p = cam.position, K = opt.light || opt.lite ? 5 : 12, d = V(), want = new Set();
  for (const o of panels.map(q => ({q, d: d.subVectors(p, q.mid).length(), f: d.dot(q.nor), a: q.far})).filter(o => o.f > 0 && o.d < o.a).sort((a, b) => a.d - b.d)) { if (want.size >= K) break; want.add(o.q.name); }
  let busy = 0; for (const t of sharpTex.values()) if (!t.tex) busy++;
  for (const n of want) if (!sharpTex.has(n) && busy < 2) { busy++; const e = {tex: null}; sharpTex.set(n, e); image(`./${opt.light ? 'q' : 'p'}/${n}.webp?v=r03`).then(i => { e.tex = texture(i); gl.initTexture(e.tex); for (const q of panels) if (q.name === n) { q.mat.uniforms.uMap.value = e.tex; q.mat.uniforms.uRect.value = new T.Vector4(0, 0, 1, 1); } dirty = true; }).catch(() => sharpTex.delete(n)); }
  for (const [n, e] of sharpTex) if (e.tex && !want.has(n) && (sharpTex.size > K + 4 || !panels.some(q => q.name === n && d.subVectors(p, q.mid).length() < q.far + 3))) { for (const q of panels) if (q.name === n) { q.mat.uniforms.uMap.value = tex.panels; q.mat.uniforms.uRect.value = q.lo; } e.tex.dispose(); sharpTex.delete(n); dirty = true; } }
let filmsAsked = false; const FILMS = {1: 'abcdef', 2: 'abcd', 3: 'abc', 4: 'abcd', 5: 'abcdefgh', 7: 'abcd', 8: 'ab', 9: 'ab', 10: 'ab', 11: 'ab', 12: 'ab', 13: 'ab', 14: 'ab', 15: 'ab', 16: 'a'};
function films(now) { const near = Math.hypot(cam.position.x, cam.position.z) < 11 && mode !== 'plan' && mode !== 'orbit'; if (!near) return false; if (!filmsAsked) { filmsAsked = true; for (const s of screens) for (const [i, x] of [...FILMS[s.n]].entries()) if (i) image(`./s/${s.n}${x}.webp?v=r03`).then(im => s.list[i] = texture(im)).catch(() => {}); }
  let live = false; for (const s of screens) { const all = s.list.filter(Boolean).length, u = s.m.material.uniforms; if (all < 2) continue; const c = (now / 6000 + s.n * .23), i = Math.floor(c) % all, f = smooth((c % 1 - .86) / .14); if (s.k !== i || f !== u.uF.value) { live = true; s.k = i; u.uA.value = s.list[i]; u.uB.value = s.list[(i + 1) % all]; u.uF.value = f; } } return live && !calm; }

// ---------- frame loop: draws only when something changed, at most 60 times a second, and softens itself while moving on slow machines ----------
let npcT = 0, w0 = 0, h0 = 0, q = 1, still = 0, ema = 14, sharp = false, prev = 0, checked = 0; const seen = new T.Matrix4();
const cap = max => Math.min(devicePixelRatio, max, Math.sqrt((opt.lite ? 1.0e6 : opt.light ? 1.5e6 : 2.6e6) / (w0 * h0)) * (max > 1.5 ? 1.35 : 1));
function setRes(r) { r = Math.max(.5, r); if (Math.abs(gl.getPixelRatio() - r) > .02) gl.setPixelRatio(r); }
function size() { w0 = innerWidth; h0 = innerHeight; const a = w0 / h0, tall = a < 1; gl.setSize(w0, h0, false); cam.aspect = a; cam.fov = tall ? 77 : 56; cam.updateProjectionMatrix(); const phone = w0 <= 860, top = 62, low = 118, left = 0, s = Math.max((phone ? 13.4 : 13.2) * h0 / Math.max(160, h0 - top - low), (phone ? 13 : 15.5) * w0 / Math.max(200, w0 - left) / a); Object.assign(planCam, {left: -s * a, right: s * a, top: s, bottom: -s}); planCam.updateProjectionMatrix(); shift = [-(left / 2) / w0 * 2 * s * a, (low - top) / 2 / h0 * 2 * s]; sharp = false; dirty = true; }
addEventListener('resize', size); addEventListener('orientationchange', size);
function frame(now) {
  if (now - prev < 15.4) return; const dt = Math.min((now - prev) / 1000, .12); const gap = now - prev; prev = now; if (mode === 'intro' || !$('pics').hidden || !$('idea').hidden) return;
  if (mode === 'walk' || mode === 'look') step(dt); else if (mode === 'tour') { if (tour.on) { tour.s = Math.min(tour.end, tour.s + dt); $('t-pos').value = tour.s / tour.end; tourAt(Math.min(tour.s, tour.end - .01)); if (tour.s >= tour.end) play(false); } } else if (mode === 'orbit') orbit.update(); else planCtl.update();
  const C = mode === 'plan' ? planCam : cam; C.updateMatrixWorld(); if (now - checked > 260) { checked = now; locate(); sharpen(); } cull(mode === 'plan' || mode === 'orbit');
  const high = mode === 'plan' || cam.position.y > 4.4; if (films(now)) dirty = true; const key = C.matrixWorld.equals(seen) ? 0 : 1; if (key) seen.copy(C.matrixWorld);
  if (npc && on.People && mode !== 'plan' && (key || dirty || now - npcT > 31)) { const live = npc.update(calm ? 0 : (now - npcT) / 1000, C, mode === 'orbit' ? null : cam.position); npcT = now; if (live && !calm) dirty = true; }      // people move at 30 pictures a second when you stand still
  if (key || dirty) { layer.Ceil.visible = !!on.Ceil && !high; layer.Roof.visible = !!on.Roof && !high; layer.Hall.visible = !!on.Hall && !high; if (mode !== 'plan') U.uCut.value = 99; gl.setClearColor(high ? '#d9d4cb' : '#0c0a09'); const near = mode === 'orbit' ? clamp(cam.position.length() * .04, .08, 1) : .08; if (Math.abs(near - cam.near) > .02) { cam.near = near; cam.updateProjectionMatrix(); }
    if (key) { still = now; sharp = false; if (gap < 200) { ema += (gap - ema) * .08; if (ema > 24 && q > .55) { q *= .88; ema = 18; } else if (ema < 17.6 && q < 1) q = Math.min(1, q * 1.004); } setRes(cap(1.5) * q); } else if (!sharp && now - still > 220) { sharp = true; setRes(cap(2) * Math.max(.7, q)); }
    gl.render(scene, C); dirty = false; if (mode === 'plan') marks(); }
  else if (!sharp && now - still > 220) { sharp = true; setRes(cap(2)); gl.render(scene, C); }      // crisp picture as soon as you stand still
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); tip('The graphics stopped. Reload the page to continue.', 60); });

// ---------- open: first only what the first picture needs, then the rest while the visitor reads the welcome ----------
const LATE = ['labels', 'fascia'], tex = {}; let ready2 = false;
const bytes = async f => { const s = atob((await import(`./${f}.js?v=r03`)).default), n = s.length, a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = s.charCodeAt(i); return new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); };
const pack = f => bytes(f).catch(() => new Promise(r => setTimeout(r, 900)).then(() => bytes(f)));
const rest = f => new Promise(ok => (window.requestIdleCallback || (g => setTimeout(g, 60)))(() => ok(), {timeout: 400})).then(f);
try {
  const m = opt.light ? '_m' : '', files = {floor: `floor${m}`, ply: 'ply', step: 'step', gravel: 'gravel', panels: 'panels', layers: `layers${m}`, light: `light${m}`, env: `env${m}`, ...Object.fromEntries(LATE.map(k => [k, k + '_s']))}; total = Object.keys(files).length + 7;
  const model = pack('m0').then(b => { ticks += 2; tick(); return b; });
  const got = Object.fromEntries(await Promise.all(Object.entries(files).map(async ([k, f]) => [k, await image(`./${f}.webp?v=r03`).catch(() => image(`./${f}.webp?v=r03&again`)).catch(e => { if (['light', 'layers', 'panels'].includes(k)) throw e; const c = document.createElement('canvas'); c.width = c.height = 4; return c; })]))); const rep = {floor: 1, ply: 1, step: 1, gravel: 1};
  for (const k in got) if (!['layers', 'light', 'env'].includes(k)) tex[k] = texture(got[k], {repeat: !!rep[k]}); tex.map = PARTS.panels; U.uArr.value = stack(got.layers); U.uLM.value = texture(got.light, {data: true, mips: false}); U.uEnv.value = texture(got.env, {data: true, repeat: true});
  unpack(await model, tex); tick();
  await document.fonts?.load('500 20px Cinzel').catch(() => {}); redPath(info.layout.route.filter(p => p[1] < 11)); places(); planTour(); size(); place(...START); setMode('intro'); for (const n in on) layer[n].visible = true; for (const o of [U.uLM, U.uArr, U.uEnv]) gl.initTexture(o.value); setRes(cap(1.5)); cam.rotation.set(pitch, yaw, 0, 'YXZ'); cam.updateMatrixWorld(); cull(); gl.render(scene, cam); tick();
  gl.setAnimationLoop(frame); $('load').hidden = true; document.querySelector('#intro .go').hidden = false; document.body.dataset.ready = '1'; performance.mark('first');
  if (new URLSearchParams(location.search).has('test')) window.PAV = {get npc() { return npc; }, cam, gl, scene, layer, get info() { return info; }, POI, tour, tourAt, place, settle, setMode, panels, parts, sharpTex, U, opt, on, get mode() { return mode; }, get free() { return free; }, get here() { return here; }, set dirty(v) { dirty = v; }, get q() { return q; }, get done() { return done; }, start};
  // everything else, one after the other, so the page stays quick while it arrives
  let done = false; const again = () => { dirty = true; if (mode === 'intro') { cull(); gl.render(scene, cam); } };
  (async () => {
    for (const x of await Promise.all([...Array(PARTS.parts - 1)].map((_, i) => pack(`m${i + 1}`)))) await rest(() => { unpack(x, tex); again(); });
    ready2 = true; await rest(sharpen); again();
    for (const s of screens) { s.n = +s.n; image(`./s/${s.n}a.webp?v=r03`).then(i => { s.list[0] = texture(i); s.m.material.uniforms.uA.value = s.m.material.uniforms.uB.value = s.list[0]; dirty = true; }).catch(() => {}); }
    for (const k of LATE) await image(`./${k}${m}.webp?v=r03`).then(i => rest(() => { const old = tex[k], t = tex[k] = texture(i); gl.initTexture(t); for (const q of late[k] || []) q.uniforms.uMap.value = t; old.dispose(); again(); })).catch(() => {});
    try { const [raw, a, b] = await Promise.all([pack('npc'), image(`./people${m}.webp?v=r03`), image(`./hair${m}.webp?v=r03`)]); tex.people = texture(a); tex.hair = texture(b); await rest(() => { npc = new People(raw, {make, U, tex}); npc.poly = info.layout.poly; layer.People.add(npc.group); dirty = true; }); } catch (e) { console.warn('people', e); }
    done = true; performance.mark('all');
  })().catch(e => { console.error(e); tip('Part of the pavilion did not load. Reload the page to try again.', 12); });
} catch (e) { $('load').textContent = 'The 3D view did not open. Reload the page, or try Chrome, Edge or Safari 16.4 and newer.'; console.error(e); }
