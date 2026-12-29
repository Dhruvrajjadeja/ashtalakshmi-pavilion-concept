import * as THREE from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
import {build,TITLES} from './exhibits.js?v=3';
import {MeshoptDecoder} from './vendor/meshopt_decoder.module.js';

// World: metres, y up, origin at the centre of the court. Plan north (model +y) is -z; the gate faces +z.
const $=i=>document.getElementById(i),stage=$('stage'),cv=$('gl'),url=n=>(self.PAVILION_ASSETS||{})[n]||n+'?v=3';
const CX=21.7,CY=13.7,EYE=1.6,MODEL_BYTES=/*BYTES*/7852568/*END*/;
const touch=matchMedia('(pointer:coarse)').matches;if(touch)document.body.classList.add('touch');
const say=t=>{$('hint').textContent=t;$('hint').hidden=!t};

const U={mixE:{value:.7},cut:{value:99},day:{value:null},eve:{value:null}};
// All light is baked: albedo x (day or evening lightmap). Nothing is lit at run time.
function material(d,map){
  const m=new THREE.ShaderMaterial({
    uniforms:{mixE:U.mixE,cut:U.cut,tDay:U.day,tEve:U.eve,map:{value:map}},side:THREE.DoubleSide,transparent:!!d.glass,depthWrite:!d.glass,
    defines:{...(d.lm?{LM:1}:{}),...(map?{TEX:1}:{}),...(d.glass?{GLASS:1}:{})},
    vertexShader:`attribute vec4 c;varying vec4 vC;varying vec3 vN,vW;
    #ifdef LM
    attribute vec2 l;varying vec2 vL;
    #else
    attribute vec3 day,eve;varying vec3 vD,vE;
    #endif
    #ifdef TEX
    varying vec2 vUv;
    #endif
    void main(){vC=vec4(pow(c.rgb,vec3(2.2)),c.a);vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;
    #ifdef LM
    vL=l;
    #else
    vD=day*day*2.5;vE=eve*eve*2.5;
    #endif
    #ifdef TEX
    vUv=uv;
    #endif
    gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`uniform float mixE,cut;varying vec4 vC;varying vec3 vN,vW;
    #ifdef LM
    uniform sampler2D tDay,tEve;varying vec2 vL;
    #else
    varying vec3 vD,vE;
    #endif
    #ifdef TEX
    uniform sampler2D map;varying vec2 vUv;
    #endif
    void main(){if(vW.y>cut&&length(vW.xz)>2.4)discard;vec3 a=vC.rgb;
    #ifdef TEX
    a*=texture2D(map,vUv).rgb;
    #endif
    #ifdef LM
    vec3 d=texture2D(tDay,vL).rgb,e=texture2D(tEve,vL).rgb;d*=d*2.5;e*=e*2.5;
    #else
    vec3 d=vD,e=vE;
    #endif
    vec3 L=mix(d,e*1.25,mixE);float f=pow(1.-abs(dot(normalize(vN),normalize(cameraPosition-vW))),5.);
    vec3 col=a*L+L*f*.10;float al=1.;
    #ifdef GLASS
    al=vC.a;
    #else
    col+=a*vec3(1.,.78,.5)*vC.a*(.25+3.2*mixE);
    #endif
    gl_FragColor=vec4(col,al);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }`});
  return m}

async function bytes(n,total,on){const r=await fetch(url(n));if(!r.ok)throw Error(n+' '+r.status);if(!r.body||!on)return new Uint8Array(await r.arrayBuffer());
  const rd=r.body.getReader(),p=[];let s=0;for(;;){const{done,value}=await rd.read();if(done)break;p.push(value);s+=value.length;on(Math.min(1,s/total))}
  const o=new Uint8Array(s);let k=0;for(const x of p){o.set(x,k);k+=x.length}return o}
const image=n=>new Promise((ok,no)=>{const i=new Image;i.onload=()=>ok(i);i.onerror=()=>no(Error(n));i.src=url(n)});

async function start(){
  const ren=new THREE.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
  ren.toneMapping=THREE.AgXToneMapping;ren.toneMappingExposure=1.25;
  const small=touch||ren.capabilities.maxTextureSize<4096,sfx=small?'-s':'',aniso=Math.min(8,ren.capabilities.getMaxAnisotropy());
  let got=0;const step=()=>$('bar').style.width=(got*100)+'%';
  const[buf,dayI,eveI,walkI]=await Promise.all([bytes('model.bin',MODEL_BYTES,f=>{got=f*.8;step()}),image(`light-day${sfx}.webp`),image(`light-eve${sfx}.webp`),image('walk.png'),MeshoptDecoder.ready]);
  got=.9;step();
  const T=(im,o={})=>{const t=new THREE.Texture(im);t.anisotropy=aniso;Object.assign(t,o);t.needsUpdate=true;return t};
  U.day.value=T(dayI);U.eve.value=T(eveI);
  const jl=new DataView(buf.buffer).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(buf.subarray(4,4+jl))),B=4+jl;
  const ids=[...new Set(head.draws.map(d=>d.tex).filter(t=>t>=0))],maps={};
  await Promise.all(ids.map(async i=>maps[i]=T(await image(`t${i}.webp`),{wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping,colorSpace:THREE.SRGBColorSpace})));

  const scene=new THREE.Scene,cam=new THREE.PerspectiveCamera(45,1,.08,160),root=new THREE.Group;root.rotation.x=-Math.PI/2;scene.add(root);
  const dec=(x,mode)=>{const o=new Uint8Array(x[2]*x[3]);MeshoptDecoder.decodeGltfBuffer(o,x[2],x[3],buf.subarray(B+x[0],B+x[0]+x[1]),mode);return o};
  for(const d of head.draws){
    const g=new THREE.BufferGeometry,A=d.a,at=(k,C,n,norm,name)=>{const o=dec(A[k],'ATTRIBUTES'),ar=new C(o.buffer),s=A[k][3]/C.BYTES_PER_ELEMENT;g.setAttribute(name||k,new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(ar,s),n,0,norm))};
    at('p',Uint16Array,3,true,'position');at('n',Int8Array,3,true,'normal');at('c',Uint8Array,4,true);
    if(A.uv)at('uv',Float32Array,2,false);if(A.l)at('l',Uint16Array,2,true);if(A.day){at('day',Uint8Array,3,true);at('eve',Uint8Array,3,true)}
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(dec(A.i,'TRIANGLES').buffer),1));g.computeBoundingSphere();
    const m=new THREE.Mesh(g,material(d,maps[d.tex]));m.scale.setScalar(24);m.position.set(10-CX,2-CY,-.2);if(d.glass)m.renderOrder=2;root.add(m)}

  // hall floor around the plot, fading into the backdrop
  const bgD=new THREE.Color(0xe6dcd2),bgE=new THREE.Color(0x120d0b),bg=new THREE.Color;scene.background=bg;
  const gm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{mixE:U.mixE},vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform float mixE;varying vec2 p;void main(){vec2 q=max(abs(p)-vec2(11.5,11.),0.);float d=length(q),r=smoothstep(34.,12.,length(p));vec3 c=mix(vec3(.70,.64,.59),vec3(.085,.058,.04),min(1.,mixE*1.3));gl_FragColor=vec4(mix(c*.62,c,smoothstep(0.,1.4,d)),r);
    #include <colorspace_fragment>
    }`});
  gm.toneMapped=false;const ground=new THREE.Mesh(new THREE.CircleGeometry(36,64),gm);ground.position.z=-.11;ground.renderOrder=-1;root.add(ground);
  // soft halos on the modelled lanterns and pendants
  const hc=document.createElement('canvas');hc.width=hc.height=64;{const x=hc.getContext('2d'),r=x.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,205,130,.75)');r.addColorStop(.35,'rgba(255,170,85,.22)');r.addColorStop(1,'rgba(255,150,60,0)');x.fillStyle=r;x.fillRect(0,0,64,64)}
  const hm=new THREE.SpriteMaterial({map:new THREE.CanvasTexture(hc),blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}),halos=new THREE.Group;scene.add(halos);
  for(const[x,y,z,s]of[[17.41,3.65,2.82,1.3],[18.38,5.09,3.37,1.3],[19.43,5.9,3.48,1.3],[24.06,5.9,3.48,1.3],[25.11,5.09,3.37,1.3],[26.07,3.65,2.82,1.3],[26.47,18.4,2.4,1],[27.6,19.53,2.47,1],[28.73,20.66,2.4,1]]){const h=new THREE.Sprite(hm);h.position.set(x-CX,z,CY-y);h.scale.setScalar(s);halos.add(h)}

  const ex=await build({scene,url,wake:()=>wake(),mixE:U.mixE,aniso});
  // walking: 5 cm grid, already shrunk by a visitor's shoulder width
  const K=head.walk,wc=document.createElement('canvas');wc.width=K.w;wc.height=K.h;const wx=wc.getContext('2d',{willReadFrequently:true});wx.drawImage(walkI,0,0);const wd=wx.getImageData(0,0,K.w,K.h).data;
  const cell=(x,z)=>{const i=Math.floor((x+CX-K.x0)/K.cs),j=Math.floor((CY-z-K.y0)/K.cs);return i>=0&&j>=0&&i<K.w&&j<K.h?(j*K.w+i)*4:-1};
  const free=(x,z)=>{const c=cell(x,z);return c>=0&&wd[c]>127};
  const nearest=(x,z)=>{for(let r=0;r<4;r+=.1)for(let a=0;a<6.28;a+=.35){const p=[x+r*Math.cos(a),z+r*Math.sin(a)];if(free(...p))return p}return[0,4]};

  const orbit=new OrbitControls(cam,cv);orbit.maxPolarAngle=1.52;orbit.minDistance=2.5;orbit.maxDistance=48;orbit.enableDamping=true;orbit.dampingFactor=.09;orbit.screenSpacePanning=false;
  let walk=false,yaw=0,pitch=0,pos=new THREE.Vector3(0,EYE,14),goal=null,tween=null,dirty=2,last=0,bob=0;const keys={},joy={x:0,y:0};
  function wake(){dirty=2};orbit.addEventListener('change',wake);

  // resolution follows the frame rate: sharp when still, lighter while moving on slow machines
  const top=Math.min(devicePixelRatio||1,2);let q=top,slow=0,fast=0,full=true;
  const size=()=>{const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;ren.setPixelRatio(full?top:q);ren.setSize(w,h,false);cam.aspect=w/h;cam.fov=walk?(w<h?78:62):(w<h?58:42);cam.updateProjectionMatrix();wake()};
  const ro=new ResizeObserver(size);ro.observe(stage);

  const ease=k=>k*k*(3-2*k),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  function fly(p,t,done){tween={p0:cam.position.clone(),q0:cam.quaternion.clone(),p1:p,q1:new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(p,t,cam.up)),t0:performance.now(),d:calm?1:1100,done};wake()}
  const press=(id,on)=>$(id).setAttribute('aria-pressed',on);
  function setMode(w){walk=w;orbit.enabled=!w;goal=null;document.body.classList.toggle('walk',w);press('m-walk',w);press('m-orbit',!w);if(w&&U.cut.value<9)roof(false);size();
    say(w?(touch?'Stick to walk, drag to look around, tap the floor to go there':'W A S D or arrow keys to walk, drag to look, click the floor to go there'):'');clearTimeout(say.t);if(w)say.t=setTimeout(()=>say(''),9000)}
  function overview(p,t){setMode(false);const T=new THREE.Vector3(...t);orbit.enabled=false;fly(new THREE.Vector3(...p),T,()=>{orbit.target.copy(T);orbit.enabled=!walk;orbit.update()})}
  const far=()=>stage.clientWidth<stage.clientHeight?1.45:1,aerial=()=>overview([-13*far(),16*far(),22*far()],[-.6,0,1.6]);
  function stand(x,z,tx,tz){const c=nearest(x,z);if(!walk)setMode(true);goal=null;pos.set(c[0],EYE,c[1]);const p=pos.clone(),t=new THREE.Vector3(tx,EYE-.12,tz);yaw=Math.atan2(-(tx-p.x),-(tz-p.z));pitch=-.03;fly(p,t)}
  const HALLS=[['Gate',270,13.6,4],['Court',null],['1 Connectivity',225,0,0,1],['2 Hydropower',180,0,0,2],['3 Textiles',135,0,0,3],['4 GI products',90,0,0,4],['5 Skills',45,0,0,5],['6 States',0,0,0,6],['7 NID',315,0,0,7]];
  const go=h=>{if(h[1]==null)return stand(-2.9,3.4,2.2,-4);const a=h[1]*Math.PI/180,r=h[2]||5.1,e=h[3]||12;stand(Math.cos(a)*r,-Math.sin(a)*r,Math.cos(a)*e,-Math.sin(a)*e)};
  for(const h of HALLS){const b=document.createElement('button');b.textContent=h[0];b.id='h-'+h[0].toLowerCase().replaceAll(' ','-');b.onclick=()=>{go(h);if(h[4]){say(TITLES[h[4]][0]+'. '+TITLES[h[4]][1]);clearTimeout(say.t);say.t=setTimeout(()=>say(''),8000)}};$('halls').append(b)}
  $('m-walk').onclick=()=>{if(!walk)go(HALLS[0]);cv.focus({preventScroll:true})};$('m-orbit').onclick=aerial;
  function roof(on){U.cut.value=on?2.25:99;press('m-roof',on);halos.visible=!on;wake()}
  $('m-roof').onclick=()=>{const on=U.cut.value>9;if(on&&walk)aerial();roof(on)};
  const light=()=>{const e=+$('time').value;U.mixE.value=e;bg.lerpColors(bgD,bgE,Math.min(1,e*1.3));ex.light(e);hm.opacity=e*e;document.body.classList.toggle('night',e>.55);wake()};$('time').oninput=light;light();

  // input
  const typing=()=>document.activeElement&&document.activeElement.id==='time';
  addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||typing())return;const k=e.key.toLowerCase();if(!walk&&'wasd'.includes(k)&&k.length===1)go(HALLS[0]);if(walk&&/^(w|a|s|d|q|e|shift|arrow.+)$/.test(k)){keys[k]=1;goal=null;wake();if(k!=='shift')e.preventDefault()}});
  addEventListener('keyup',e=>{delete keys[e.key.toLowerCase()]});addEventListener('blur',()=>{for(const k in keys)delete keys[k]});
  let dr=null;const ray=new THREE.Raycaster,floor=new THREE.Plane(new THREE.Vector3(0,1,0),0),hit=new THREE.Vector3;
  cv.addEventListener('pointerdown',e=>{if(!walk||dr)return;dr={id:e.pointerId,x:e.clientX,y:e.clientY,m:0};cv.setPointerCapture(e.pointerId)});
  cv.addEventListener('pointermove',e=>{if(!dr||e.pointerId!==dr.id||tween)return;const x=e.clientX-dr.x,y=e.clientY-dr.y,s=(touch?.0052:.0036);dr.m+=Math.abs(x)+Math.abs(y);dr.x=e.clientX;dr.y=e.clientY;yaw+=x*s;pitch=Math.max(-1.2,Math.min(1.2,pitch+y*s));wake()});
  const up=e=>{if(!dr||e.pointerId!==dr.id)return;const tap=dr.m<6&&e.type==='pointerup';dr=null;if(!tap||!walk||tween)return;const r=cv.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),cam);if(ray.ray.intersectPlane(floor,hit)&&hit.distanceTo(cam.position)<14){goal={x:hit.x,z:hit.z,stuck:0};wake()}};
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  {const s=$('stick'),n=s.firstElementChild;let id=null;const mv=e=>{if(e.pointerId!==id)return;const r=s.getBoundingClientRect();let x=(e.clientX-r.left)/r.width*2-1,y=(e.clientY-r.top)/r.height*2-1;const l=Math.max(1,Math.hypot(x,y));joy.x=x/l;joy.y=y/l;n.style.transform=`translate(${joy.x*34}px,${joy.y*34}px)`;goal=null;wake()};
   s.onpointerdown=e=>{id=e.pointerId;s.setPointerCapture(id);mv(e)};s.onpointermove=mv;s.onpointerup=s.onpointercancel=()=>{id=null;joy.x=joy.y=0;n.style.transform=''}}

  // plan
  const mp=$('map'),mx=mp.getContext('2d'),plan=document.createElement('canvas');plan.width=K.w;plan.height=K.h;{const x=plan.getContext('2d'),im=x.createImageData(K.w,K.h);for(let j=0;j<K.h;j++)for(let i=0;i<K.w;i++){const s=(j*K.w+i)*4,o=((K.h-1-j)*K.w+i)*4;im.data.set(wd[s+1]>127?[255,244,232,255]:[0,0,0,0],o)}x.putImageData(im,0,0)}
  const S=mp.width/24,mapXY=(x,z)=>[mp.width/2+x*S,mp.height/2+z*S];
  function drawMap(){mx.clearRect(0,0,mp.width,mp.height);const w=K.w*K.cs*S,[x0,y0]=mapXY(K.x0-CX,CY-(K.y0+K.h*K.cs));mx.drawImage(plan,x0,y0,w,w);const p=cam.position,d=new THREE.Vector3;cam.getWorldDirection(d);const l=11.4/Math.max(11.4,Math.abs(p.x),Math.abs(p.z)),[x,y]=mapXY(p.x*l,p.z*l),a=Math.atan2(d.z,d.x);
    mx.fillStyle='#f6b13c55';mx.beginPath();mx.moveTo(x,y);mx.arc(x,y,62,a-.5,a+.5);mx.fill();mx.fillStyle='#f6b13c';mx.beginPath();mx.arc(x,y,10,0,7);mx.fill()}
  mp.onclick=e=>{const r=mp.getBoundingClientRect(),x=((e.clientX-r.left)/r.width-.5)*24,z=((e.clientY-r.top)/r.height-.5)*24,l=Math.hypot(x,z)||1;l>4.5?stand(x,z,x+x/l*4,z+z/l*4):stand(x,z,0,0)};

  const f=new THREE.Vector3;
  function move(dt){let mxv=joy.x+(keys.d?1:0)-(keys.a?1:0),mz=-joy.y+((keys.w||keys.arrowup)?1:0)-((keys.s||keys.arrowdown)?1:0);const turn=((keys.arrowleft||keys.q)?1:0)-((keys.arrowright||keys.e)?1:0);yaw+=turn*1.7*dt;let vx,vz,sp=(keys.shift?3.4:1.9)*dt;
    if(goal){const x=goal.x-pos.x,z=goal.z-pos.z,l=Math.hypot(x,z);if(l<.12||goal.stuck>12){goal=null;return true}sp=Math.min(l,2.3*dt);vx=x/l*sp;vz=z/l*sp}
    else{const l=Math.hypot(mxv,mz);if(!l)return!!turn;const k=sp/Math.max(1,l),s=Math.sin(yaw),c=Math.cos(yaw);vx=(mxv*c-mz*s)*k;vz=(-mxv*s-mz*c)*k}
    const ox=pos.x,oz=pos.z,n=Math.ceil(Math.hypot(vx,vz)/.04)||1;for(let i=0;i<n;i++){const a=pos.x+vx/n,b=pos.z+vz/n;if(free(a,b)){pos.x=a;pos.z=b}else if(free(a,pos.z))pos.x=a;else if(free(pos.x,b))pos.z=b;else break}
    const g=Math.hypot(pos.x-ox,pos.z-oz);if(goal&&g<sp*.25)goal.stuck++;bob+=g;pos.y=EYE+(calm?0:Math.sin(bob*4.4)*.012);return true}
  function frame(now){requestAnimationFrame(frame);const raw=now-last,dt=Math.min(.05,raw/1000);last=now;let mv=false;
    if(tween){const k=Math.min(1,(now-tween.t0)/tween.d),e=ease(k);cam.position.lerpVectors(tween.p0,tween.p1,e);cam.quaternion.slerpQuaternions(tween.q0,tween.q1,e);mv=true;if(k>=1){const d=tween.done;tween=null;if(d)d()}}
    else if(walk){mv=move(dt);if(mv||dirty){cam.position.copy(pos);f.set(0,0,0);cam.quaternion.setFromEuler(new THREE.Euler(pitch,yaw,0,'YXZ'))}}
    else orbit.update();
    if(mv)dirty=2;
    if(dirty>0){if(raw<200){if(raw>30){if(++slow>14&&q>.7){q=Math.max(.7,q*.82);slow=0;full=false;size()}fast=0}else if(raw<18){slow=0;if(++fast>240&&q<top){q=Math.min(top,q*1.12);fast=0;if(!full)size()}}}
      if(full&&q<top&&(mv||dr)){full=false;size()}
      ren.render(scene,cam);drawMap();dirty--;idle=now}
    else if(!full&&now-idle>250){full=true;size()}}
  let idle=0;
  cam.position.set(-13*far(),16*far(),22*far());orbit.target.set(-.6,0,1.6);orbit.update();size();
  ren.compile(scene,cam);got=1;step();requestAnimationFrame(t=>{last=t;frame(t);$('load').remove();say('Drag to turn, scroll to zoom. Press Walk to go inside.');say.t=setTimeout(()=>say(''),7000)});
  self.pavilion={view:(p,t)=>{walk=false;tween=null;orbit.minDistance=.1;cam.position.set(...p);orbit.target.set(...t);orbit.update();wake()},go:i=>go(HALLS[i]),pos,info:ren.info,set:(x,z)=>{pos.x=x;pos.z=z;wake()},free};
}
start().catch(e=>{console.error(e);$('msg').textContent='The 3D view could not start. Try a browser with WebGL 2 turned on.';$('bar').parentElement.remove()});
