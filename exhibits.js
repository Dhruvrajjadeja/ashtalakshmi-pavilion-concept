// Contents of the seven mandapas. Artwork comes from the sister walkthrough of the same pavilion.
import * as THREE from 'three';
const RAD=Math.PI/180,OX=.042,OZ=.033;
export const TITLES={1:['Connectivity & Infrastructure','Airports, railways, bridges and waterways, with a model of a tall rail viaduct'],2:['Energy Circle & Hydropower','A dam model in the energy circle, and the hydropower projects of the region'],3:['Textiles of the North East','Padma Doree and handloom traceability, both with live demo, and the Eri spinning mill'],4:['GI Products','Eight products that belong to one place, and those already tagged'],5:['Skill Development','NEHHDC, NERAMAC and NECBDC'],6:['State Pavilions','Tourism circuits, what each state is known for, books and ODOP products'],7:['NID Collection','Black pottery, textiles, books and the Rashtrapati Bhavan invitation']};
const ANG={1:225,2:180,3:135,4:90,5:45,6:0,7:315};

export async function build({scene,url,wake,mixE,aniso}){
  const root=new THREE.Group;scene.add(root);const ready=[];
  const at=(n,r,s,y)=>{const a=ANG[n]*RAD;return new THREE.Vector3(OX+Math.cos(a)*r-Math.sin(a)*s,y,OZ-(Math.sin(a)*r+Math.cos(a)*s))};
  const toward={centre:n=>{const a=ANG[n]*RAD;return Math.atan2(-Math.cos(a),Math.sin(a))},out:n=>toward.centre(n)+Math.PI,wall:(n,s)=>{const a=ANG[n]*RAD,k=Math.sign(s);return Math.atan2(Math.sin(a)*k,Math.cos(a)*k)}};
  const cache={},tex=n=>cache[n]??=(()=>{const t=new THREE.Texture;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=aniso;ready.push(new Promise((ok,no)=>{const i=new Image;i.onload=()=>{t.image=i;t.needsUpdate=true;ok()};i.onerror=()=>no(Error(n));i.src=url('x/'+n+'.webp')}));return t})();
  // printed panels take the mood of the room; screens keep their own light
  const panelMat=(map,lit)=>new THREE.ShaderMaterial({uniforms:{map:{value:map},mixE,rect:{value:new THREE.Vector4(0,0,1,1)}},vertexShader:'varying vec2 u;uniform vec4 rect;void main(){u=rect.xy+uv*rect.zw;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D map;uniform float mixE;varying vec2 u;void main(){vec3 c=texture2D(map,u).rgb;gl_FragColor=vec4(c*${lit?'1.12':'mix(vec3(.80,.78,.74),vec3(.72,.62,.48),mixE)'},1.);
    #include <colorspace_fragment>
    }`,side:THREE.FrontSide});
  const quad=(mat,w,h,p,ry,rx=0)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);m.position.copy(p);m.rotation.set(rx,ry,0,'YXZ');root.add(m);return m};

  // solid pieces: every box and cylinder is one instance of a single mesh
  const boxes=[],cyls=[],M=new THREE.Matrix4,Q=new THREE.Quaternion,Eu=new THREE.Euler;
  const add=(L,p,ry,sx,sy,sz,c,rx=0,rz=0)=>L.push([new THREE.Matrix4().compose(p,new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')),new THREE.Vector3(sx,sy,sz)),c]);
  const box=(n,r,s,y,lr,h,ls,c,o={})=>add(boxes,at(n,r,s,y),toward.centre(n)+(o.ry||0),ls,h,lr,c,o.rx||0,o.rz||0);
  const cyl=(n,r,s,y,d,h,c)=>add(cyls,at(n,r,s,y),0,d,h,d,c);
  const WOOD=0x8a5a30,DARK=0x3b2314,CREAM=0xf1ead8;

  const panel=(n,name,w,h,r,s,y=1.55)=>{const p=at(n,r,s,y),ry=toward.wall(n,s);quad(panelMat(tex(name)),w,h,p,ry);box(n,r,s+Math.sign(s)*.025,y,w+.06,h+.06,.04,DARK)};
  const end=(n,name,w,h,r,y,lit)=>{const q=quad(panelMat(tex(name),lit),w,h,at(n,r,0,y),toward.centre(n));box(n,r+.03,0,y,.05,h+.08,w+.08,lit?0x111111:DARK);return q};
  const shows=[],show=(mesh,names)=>shows.push([mesh,names.map(tex)]);

  // text drawn on the spot
  await Promise.allSettled([document.fonts.load('60px Marcellus'),document.fonts.load('500 40px Mukta')]);
  const paint=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=aniso;return t};
  const SER='Marcellus,Georgia,serif',SAN='Mukta,system-ui,sans-serif';
  const fitText=(g,t,x,y,max,px,fam)=>{do g.font=px+'px '+fam;while(g.measureText(t).width>max&&--px>10);g.fillText(t,x,y)};
  const board=(n,t,sub)=>paint(1280,200,(g,w,h)=>{g.fillStyle='#4a2a14';g.fillRect(0,0,w,h);g.strokeStyle='#e9bd72';g.lineWidth=4;g.strokeRect(12,12,w-24,h-24);g.fillStyle='#ffe2ae';g.textBaseline='middle';g.textAlign='center';g.font='110px '+SER;g.fillText(n,96,h/2+6);g.fillRect(170,44,3,h-88);g.textAlign='left';fitText(g,t,206,h/2+6,w-250,84,SER)});
  const facts=(title,sub,rows)=>paint(1000,1100,(g,w,h)=>{g.fillStyle='#f1eee2';g.fillRect(0,0,w,h);g.fillStyle='#7a2229';g.fillRect(0,h-44,w,44);g.fillStyle='#f1c877';for(let x=0;x<w;x+=50){g.beginPath();g.moveTo(x+25,h-38);g.lineTo(x+41,h-22);g.lineTo(x+25,h-6);g.lineTo(x+9,h-22);g.fill()}g.fillStyle='#2b2623';fitText(g,title,70,130,w-140,84,SER);g.fillStyle='#6b5d50';fitText(g,sub,70,190,w-140,40,SAN);const s=(h-300)/rows.length;rows.forEach(([a,b],i)=>{const y=250+i*s;g.fillStyle='#c9b48e';g.fillRect(70,y,w-140,2);g.fillStyle='#7a2229';fitText(g,a,70,y+s*.52,w-140,72,SER);g.fillStyle='#2b2623';fitText(g,b,70,y+s*.82,w-140,38,SAN)})});
  const drawn=(n,map,w,h,r,s,y=1.55)=>{quad(panelMat(map),w,h,at(n,r,s,y),toward.wall(n,s));box(n,r,s+Math.sign(s)*.025,y,w+.06,h+.06,.04,DARK)};
  const tag=(n,t,w,r,s,y)=>drawn(n,paint(900,120,(g,W,H)=>{g.fillStyle='#7a2229';g.fillRect(0,0,W,H);g.fillStyle='#ffe9c4';g.textAlign='center';g.textBaseline='middle';fitText(g,t,W/2,H/2+5,W-50,62,SER)}),w,w*.1333,r,s,y);

  // name board hung inside each mouth
  for(const n in TITLES){const m=panelMat(board(n,TITLES[n][0]),true);quad(m,2.16,.3375,at(n,5.34,0,2.74),toward.centre(n));quad(m,2.16,.3375,at(n,5.42,0,2.74),toward.out(n));box(n,5.38,0,2.74,.07,.37,2.2,DARK);for(const s of[-.8,.8])box(n,5.38,s,3.08,.012,.34,.012,0x222222)}

  // 1 connectivity and infrastructure
  show(end(1,'s1a',3,1.6875,12.86,1.5,true),['s1a','s1b','s1c','s1d']);
  panel(1,'s1b',2.2,1.2375,7.3,1.62);panel(1,'s1c',2.2,1.2375,9.75,1.62);panel(1,'s1d',2.2,1.2375,7.3,-1.62);
  drawn(1,facts('A region connected','North Eastern Region',[['9 to 17','airports'],['10,905 to 16,207 km','national highways'],['4.94 km','Bogibeel Bridge, 2018'],['9.15 km','Bhupen Hazarika Setu, 2017']]),1.18,1.3,9.3,-1.62);panel(1,'m8',.6,1.33,10.55,-1.62);
  {const c=9,Y=.8;box(1,c,0,.39,3.2,.78,.95,WOOD);box(1,c,0,Y,3.12,.04,.87,0x5f7f3c);box(1,c,0,Y+.022,.62,.01,.87,0x3f7fa6);
   for(let i=0;i<9;i++){const u=-1.36+i*.34,h=.42-Math.abs(u)*.1;box(1,c+u,.05,Y+h/2,.045,h,.1,0xbdb6a8)}
   const D=Y+.42;box(1,c,.05,D,3.1,.022,.15,0x8c2f22);for(const s of[-.02,.12])for(let i=0;i<20;i++){const u=-1.45+i*.153;box(1,c+u,s,D+.075,.012,.15,.012,0xb5402c);box(1,c+u+.07,s,D+.075,.012,.2,.012,0xb5402c,{rx:i%2?.75:-.75})}
   for(const s of[-.02,.12])box(1,c,s,D+.15,3,.014,.014,0xb5402c);
   for(let i=0;i<6;i++)box(1,c-.55+i*.225,.05,D+.055,.21,.075,.085,i%5?0xf4f4f1:0xe8682a);box(1,c-.1,.05,D+.062,1.3,.018,.088,0x23408e);
   box(1,c+.95,-.3,Y+.026,1.1,.006,.13,0x3b3b3e);for(let i=0;i<7;i++)box(1,c+.5+i*.15,-.3,Y+.031,.07,.004,.012,0xffffff);
   box(1,c+.95,-.3,Y+.085,.34,.045,.045,0xffffff);box(1,c+.95,-.3,Y+.085,.075,.01,.36,0xdfe6ee);box(1,c+1.1,-.3,Y+.13,.05,.07,.008,0xd2572b);
   for(let i=0;i<34;i++){const u=-1.5+(i*.618%1)*3,s=(i%2?-.38:.3)+(i*.37%1)*.1;if(Math.abs(u)<.36||(s<-.2&&u>.3))continue;cyl(1,c+u,s,Y+.07,.06+.03*(i%3),.1,i%3?0x3f6b2c:0x567f34)}
   box(1,c-.9,-.3,Y+.03,1.1,.01,.05,0x55534f)}

  // 2 energy circle and hydropower
  show((()=>{const q=quad(panelMat(tex('s2b'),true),2.3,1.294,at(2,7.95,1.62,1.55),toward.wall(2,1));box(2,7.95,1.65,1.55,2.36,1.35,.04,0x111111);return q})(),['s2b','s2a','s2c']);
  panel(2,'s2c',1.75,.984,6.75,-1.62,1.6);drawn(2,facts('Hydropower','Power from the rivers of the region',[['2,880 MW','Dibang, dam to be 278 m high'],['2,000 MW','Subansiri'],['600 MW','Kameng'],['405 MW','Ranganadi'],['105 MW','Loktak, power for seven states']]),1.18,1.3,8.45,-1.62);panel(2,'s2a',1.2,.675,9.85,-1.62,1.6);
  {const c=7.95,Y=.82;cyl(2,c,0,.4,1.3,.8,WOOD);cyl(2,c,0,Y,1.24,.04,0x6d7f45);
   for(let i=0;i<13;i++){const t=(i-6)*.1,u=.12-.55*(1-Math.cos(t*1.3));box(2,c+u,t*.72,Y+.15,.07,.26,.078,0xc9c5ba,{ry:0});if(i%2)box(2,c+u-.055,t*.72,Y+.1,.05,.1,.03,0xe9f4fa)}
   box(2,c+.33,0,Y+.17,.36,.02,.74,0x2f7fae);box(2,c-.3,0,Y+.026,.5,.01,.3,0x6fb2cf);box(2,c-.22,.33,Y+.07,.2,.1,.13,0xe6dcc4);box(2,c-.22,.33,Y+.13,.22,.02,.15,0x2d5c9a);
   for(let i=0;i<26;i++){const a=i*2.4,k=.4+.17*(i*.618%1),u=k*Math.cos(a),s=k*Math.sin(a);if(Math.abs(s)<.4)continue;cyl(2,c+u,s,Y+.08,.09,.14,i%3?0x3f6b2c:0x5c8636)}
   for(const s of[-.42,.42])box(2,c+.1,s,Y+.12,.5,.22,.1,0x6b7a43);
   for(const s of[-.5,.5]){box(2,c-.45,s*.6,Y+.16,.012,.28,.012,0x555555);box(2,c-.45,s*.6,Y+.27,.012,.012,.12,0x555555)}}
  const glow=new THREE.MeshBasicMaterial({color:0xffc56a,toneMapped:false}),cool=new THREE.MeshBasicMaterial({color:0x8fd8ff,toneMapped:false});
  {const t=(R,y,m,k)=>{const g=new THREE.Mesh(new THREE.TorusGeometry(R,k,8,64),m);g.rotation.x=Math.PI/2;g.position.copy(at(2,7.95,0,y));root.add(g)};t(.655,.8,cool,.012);t(.95,2.72,glow,.022);t(.72,2.86,cool,.014);for(let i=0;i<3;i++){const a=i*2.094;box(2,7.95+.95*Math.cos(a),.95*Math.sin(a),2.98,.008,.5,.008,0x222222)}}

  // 3 textiles
  panel(3,'padma',2.75,1.313,7.35,1.6);panel(3,'m5',.63,1.4,9.4,1.6);tag(3,'Padma Doree: live demo',1.5,7.35,1.6,2.36);
  panel(3,'m5',.63,1.4,6.2,-1.6);panel(3,'m4',.63,1.4,7.05,-1.6);panel(3,'m3',.63,1.4,7.9,-1.6);panel(3,'m2',.63,1.4,8.75,-1.6);tag(3,'Handloom traceability: live demo',1.5,6.62,-1.6,2.38);tag(3,'Eri spinning mill',1.5,8.32,-1.6,2.38);

  // 4 GI products
  end(4,'gi',3.0,1.0,10.5,1.9);
  const card=(n,i,row,r,s,y,ry,rx=-.2,h=.36)=>{const m=panelMat(tex('cards'));m.uniforms.rect.value.set(i/8,row?0:.5,.125,.5);const p=at(n,r,s,y);quad(m,h*.645,h,p,ry,rx);const b=p.clone();b.x-=Math.sin(ry)*.012;b.z-=Math.cos(ry)*.012;b.y-=.002;add(boxes,b,ry,h*.645+.03,h+.03,.014,DARK,rx)};
  for(let i=0;i<8;i++){const s=i<4?1.42:-1.42,r=6.95+(i%4)*.82;card(4,i,0,r,s,1.12,toward.wall(4,s))}

  // 5 skill development
  panel(5,'usp',3.6,1.199,8.1,1.6);tag(5,'NERAMAC: farm products',2.1,8.1,1.6,2.33);
  panel(5,'m4',.63,1.4,6.3,-1.6);panel(5,'m2',.63,1.4,7.05,-1.6);tag(5,'NEHHDC: handloom and Eri',1.5,6.67,-1.6,2.38);panel(5,'m6',.63,1.4,8.6,-1.6);panel(5,'m7',.63,1.4,9.35,-1.6);tag(5,'NECBDC: cane and bamboo',1.5,8.97,-1.6,2.38);

  // 6 state pavilions
  panel(6,'o1',2.3,.767,6.75,1.6,1.95);panel(6,'o2',2.3,.767,9.15,1.6,1.95);panel(6,'o3',2.3,.767,6.75,-1.6,1.95);panel(6,'o4',2.3,.767,9.15,-1.6,1.95);
  {const c=7.6,Y=.76,B=[0x7a2229,0xc58a2b,0x2f5d50,0x23408e,0xe8dcc0,0x8a3f6b];box(6,c,0,.37,1.6,.74,.6,WOOD);box(6,c,0,.75,1.66,.03,.66,0xcaa06a);
   for(let i=0;i<8;i++)card(6,i,1,c-.68+(i%4)*.45,i<4?.17:-.17,Y+.17,toward.wall(6,i<4?-1:1),-.28,.3);
   for(let i=0;i<9;i++)box(6,c+(i%3)*.05-.1+(i<3?-.62:i<6?0:.62),0,Y+.03+(i%3)*.032,.2,.03,.15,B[i%6],{ry:(i%3)*.12})}

  // 7 NID
  panel(7,'m7',.63,1.4,6.0,1.6);panel(7,'rb',1.13,1.311,7.05,1.6);tag(7,'Rashtrapati Bhavan invitation',1.13,7.05,1.6,2.33);
  {const s=1.6*.93,B=[0x7a2229,0x2f5d50,0xc58a2b,0x23408e,0xe8dcc0,0x3a2a24,0xa9472f];drawn(7,tex('books'),1.6,.449,8.7,1.6,2.0);box(7,8.7,s,1.42,1.6,.03,.22,WOOD);box(7,8.7,s,1.05,1.6,.03,.22,WOOD);
   for(let i=0;i<30;i++){const k=i%15,h=.2+.08*(i*.37%1);box(7,7.98+k*.1,s,(i<15?1.435:1.065)+h/2,.05+.03*(i*.618%1),h,.16,B[i%7])}}

  // four screens on the pillar
  [[90,['s1a','s1b','s1c','s1d']],[270,['s2a','s2b','s2c']],[180,['s3a','s3b','s3c']],[0,['s4a','s4b','s4c']]].forEach(([d,n])=>{const a=d*RAD,P=(r,s,y)=>[OX+Math.cos(a)*r-Math.sin(a)*s,y,OZ-(Math.sin(a)*r+Math.cos(a)*s)],g=new THREE.BufferGeometry;
    g.setAttribute('position',new THREE.Float32BufferAttribute([...P(1.462,-.59,.72),...P(1.462,.59,.72),...P(1.157,.59,1.33),...P(1.157,-.59,1.33)],3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));g.setIndex([0,1,2,0,2,3]);const m=new THREE.Mesh(g,panelMat(tex(n[0]),true));root.add(m);show(m,n)});

  // warm light strips at the foot of every vault and around the plinth, as in the renders
  const strip=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{mixE},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float mixE;varying vec2 u;void main(){float e=smoothstep(0.,.06,u.x)*smoothstep(1.,.94,u.x),v=1.-u.y;gl_FragColor=vec4(vec3(1.,.62,.24)*v*v*v*e*mixE*(.42+.16*cos(u.x*50.)),1.);}'});
  for(const n in ANG){const L={1:8,3:8,5:8,7:8,4:0}[n]??5.5;if(!L)continue;for(const s of[-2.16,2.16])quad(strip,L,1.35,at(n,5.17+L/2,s,.69),toward.wall(n,s)+Math.PI);if(L===8)quad(strip,4.2,1.7,at(n,13.23,0,.86),toward.out(n))}
  for(const[w,x,z,r]of[[23,0,11.0,0],[23,0,-11.0,Math.PI],[22,11.5,0,Math.PI/2],[22,-11.5,0,-Math.PI/2]]){const q=new THREE.Mesh(new THREE.PlaneGeometry(w,1.6),strip);q.position.set(OX+x+Math.sin(r)*.81,-.1,OZ+z+Math.cos(r)*.81);q.rotation.set(Math.PI/2,0,0);q.rotation.order='YXZ';q.rotation.y=r;q.rotation.x=-Math.PI/2;q.scale.y=-1;q.material=strip;root.add(q);const e=new THREE.Mesh(new THREE.BoxGeometry(w,.02,.02),glow);e.position.set(OX+x+Math.sin(r)*.01,-.03,OZ+z+Math.cos(r)*.01);e.rotation.y=r;root.add(e)}

  const hemi=new THREE.HemisphereLight(0xffffff,0x9c7a55,2.2),sun=new THREE.DirectionalLight(0xfff0d8,1.7);sun.position.set(3,9,4);scene.add(hemi,sun);
  const lm=new THREE.MeshLambertMaterial();for(const[L,g]of[[boxes,new THREE.BoxGeometry(1,1,1)],[cyls,new THREE.CylinderGeometry(.5,.5,1,28)]]){const m=new THREE.InstancedMesh(g,lm,L.length),c=new THREE.Color;L.forEach(([x,k],i)=>{m.setMatrixAt(i,x);m.setColorAt(i,c.set(k))});m.frustumCulled=false;root.add(m)}
  await Promise.all(ready);
  let k=0;setInterval(()=>{if(document.hidden)return;k++;for(const[m,t]of shows)m.material.uniforms.map.value=t[k%t.length];wake()},5000);
  return{light(e){hemi.intensity=2.2-.9*e;sun.intensity=1.7-.7*e;hemi.color.setRGB(1,1-.12*e,1-.32*e);glow.color.setRGB(1,.72+.05*e,.38)},roof(on){}}
}
