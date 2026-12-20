import * as T from 'three'
import {islands} from './islands.js'
import {player,enemy,boss} from './planes.js'
import {rng,chargeTime} from './flight.js'
const PI=Math.PI, tau=2*PI, {sin,cos}=Math
const basic=color=>new T.MeshBasicMaterial({color})
const mesh=(g,m)=>new T.Mesh(g,m)
const ball=new T.IcosahedronGeometry(1,1)
const box=new T.BoxGeometry()
const palettes=[
 [0x1474ca,0x61d6f4,0xfff6cd,0xbbeafb,0x31b8cc,0xfff2d7,0xe1f5ff,0xabc9f8],
 [0x5460be,0xffa67c,0xffeead,0xffd5ac,0xe37f7d,0xffdec1,0xffeee1,0xc0a8ea],
 [0x151a61,0x6a6ccc,0xffc7b3,0x9b9ddc,0x314aaa,0xffcfda,0xdce1ff,0xa17cda]]
export function world(canvas) {
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(58,1,.1,410)
 const R=rng(777), hemi=new T.HemisphereLight(0xdff6ff,0xbabaf2,1.88)
 const sun=new T.DirectionalLight(0xffefce,2.05)
 sun.position.set(12,19,8)
 scene.add(sun,hemi)
 scene.fog=new T.Fog(0xbceeff,34,158)
 const colors=palettes[0].map(c=>new T.Color(c))
 const sky=mesh(new T.SphereGeometry(305,40,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,uniforms:{top:{value:colors[0]},mid:{value:colors[1]},low:{value:colors[2]}},
  vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 dir;uniform vec3 top,mid,low;
    void main(){vec3 n=normalize(dir);float y=n.y;
    vec3 col=mix(mid,top,smoothstep(.01,.53,y));col=mix(col,low,1.-smoothstep(-.17,.09,y));
    float d=distance(n,normalize(vec3(.58,.24,-1.)));
    col+=vec3(1.,.87,.56)*(.12/(.052+d*3.)+.42*exp(-d*8.)+1.5*(1.-smoothstep(.059,.061,d)));
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
    }`
 }))
 sky.renderOrder=-50;scene.add(sky)
 const sea=mesh(new T.PlaneGeometry(650,650),basic(0x29b2ce))
 sea.rotation.x=-PI/2;sea.position.y=-38;scene.add(sea)
 const stamp=new T.Object3D()
 const foam=new T.InstancedMesh(box,basic(0xaaffff),380)
 for(let i=0;i<380;i++){
   stamp.position.set(R()*210-105,-37.9,-R()*180)
   stamp.scale.set(.4+R()*9,.02,.14+R()*.45)
   stamp.updateMatrix();foam.setMatrixAt(i,stamp.matrix)
 }
 scene.add(foam)
 const cloudMat=new T.MeshLambertMaterial({flatShading:true,color:0xffffff})
 const clouds=new T.InstancedMesh(ball,cloudMat,90*6)
 for(let i=0;i<90;i++){
   const z=-(i%15)*15-3,side=i%2?1:-1
   let x=side*(21+R()*88),y=R()*30-6
   if(i<26){x=R()*130-65;y=-25+R()*7}
   if(i>65){x=R()*180-90;y=24+R()*33}
   const r=2.65+R()*6.5
   for(let j=0;j<6;j++){
     const a=j*tau/6, k=j===0?1:.33+.48*R()
     stamp.position.set(x+(j?cos(a)*r*1.32:0),y+(j?0:r*.32),z+sin(a)*r*.57)
     stamp.scale.set(r*k*1.5,r*k*.62,r*k*.88);stamp.updateMatrix()
     clouds.setMatrixAt(i*6+j,stamp.matrix)
   }
 }
 scene.add(clouds)
 const updateIslands=islands(scene)
 const stars=new T.BufferGeometry(),points=[]
 for(let i=0;i<370;i++)points.push(R()*300-150,R()*88+2,-R()*140-40)
 stars.setAttribute('position',new T.Float32BufferAttribute(points,3))
 const stardust=new T.Points(stars,new T.PointsMaterial({size:.28,color:0xfff4c9,transparent:true,fog:false}))
 scene.add(stardust)
 const flight=new T.Group()
 let hero=player()
 flight.add(hero);scene.add(flight)
 const planes=new Map(),effects=[]
 const orange=basic(0xff4b1c),gold=basic(0xffbb07),light=basic(0xfffcd2),cyan=basic(0x4dfff6)
 const ringGeo=new T.TorusGeometry(2.22,.135,8,48)
 const ringTrim=new T.TorusGeometry(2.42,.042,6,48)
 const disc=new T.RingGeometry(1.97,2.36,48)
 const amberGlow=new T.MeshBasicMaterial({color:0xffed45,transparent:true,opacity:.29,side:T.DoubleSide,depthWrite:false})
 const gemGeo=new T.OctahedronGeometry(.35)
 const redGlow=amberGlow.clone();redGlow.color.setHex(0xff3a15)
 const dangerCore=basic(0xff2914)
 function create(o,stage){
   const g=new T.Group()
   if(o.type==='ring'){
     g.add(mesh(ringGeo,o.special?cyan:gold),mesh(ringTrim,light),mesh(disc,amberGlow))
     for(let i=0;i<4;i++){
       const dot=mesh(box,light);dot.rotation.z=i*PI/2+PI/4
       dot.position.set(2.2*cos(dot.rotation.z),2.2*sin(dot.rotation.z),0)
       dot.scale.set(.49,.49,.36);g.add(dot)
     }
     const gem=mesh(gemGeo,o.special?cyan:gold);gem.scale.y=1.45;g.add(gem)
   }else if(o.type==='enemy'||o.type==='boss'){
     const model=o.big?boss(stage):enemy()
     model.rotation.y=PI;g.add(model)
   }else if(o.type==='danger'){
     const core=mesh(ball,dangerCore),glow=mesh(ball,redGlow),tip=mesh(ball,light)
     core.scale.set(.37,.37,.62);glow.scale.setScalar(.61);tip.scale.setScalar(.19);tip.position.z=.55
     g.add(core,glow,tip)
   }else {
     const beam=mesh(box,o.power?cyan:light);beam.scale.set(.12,.12,2)
     if(o.power)beam.scale.set(.28,.28,3)
     g.add(beam)
   }
   scene.add(g)
   return g
 }
 // Three pooled draws for up to twelve warning lights. Show the shape in
 // screen-aligned space in front of the flagship, independent of its bank.
 const warning=[
   new T.InstancedMesh(new T.RingGeometry(.24,.38,16),basic(0xb61d16),12),
   new T.InstancedMesh(new T.RingGeometry(.205,.305,16),basic(0xffdc54),12),
   new T.InstancedMesh(gemGeo,basic(0xfff4bd),12)
 ]
 for(const layer of warning){layer.frustumCulled=false;scene.add(layer)}
 function telegraph(ship){
   const points=ship?.charge&&!ship.dead?ship.charge:null
   for(const layer of warning)layer.visible=!!points
   if(!points)return
   const progress=1-Math.max(0,(ship.fireAt-ship.age)/chargeTime)
   const scale=.6+.42*progress+.11*sin(progress*PI*3)
   const spread=.64+.26*progress
   stamp.rotation.set(0,0,0)
   for(let i=0;i<points.length;i++){
     const [x,y]=points[i]
     stamp.position.set(ship.x+x*spread,ship.y+y*spread,ship.z+5.75)
     stamp.scale.setScalar(scale);stamp.updateMatrix()
     warning[0].setMatrixAt(i,stamp.matrix)
     stamp.position.z+=.03;stamp.updateMatrix()
     warning[1].setMatrixAt(i,stamp.matrix)
     stamp.scale.setScalar(.06+.14*progress);stamp.updateMatrix()
     warning[2].setMatrixAt(i,stamp.matrix)
   }
   for(const layer of warning){layer.count=points.length;layer.instanceMatrix.needsUpdate=true}
 }
 const particles=new T.InstancedMesh(box,basic(0xffffff),420)
 particles.frustumCulled=false;scene.add(particles)
 function burst(o,amount,color,power=1){
   for(let i=0;i<amount;i++){
     const k=(R()+.4)*power
     effects.push({x:o.x,y:o.y,z:o.z,dx:(R()-.5)*13*k,dy:(R()-.42)*12*k,dz:(R()-.28)*12*k,
       age:0,life:.29+R()*.56,size:(.07+.19*R())*power,color:new T.Color(i%3?color:0xfffbd4)})
   }
 }
 const ribbons=[]
 for(const sign of [-1,1]){
   const array=new Float32Array(32*6)
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.BufferAttribute(array,3))
   const indices=[]
   for(let i=0;i<62;i+=2)indices.push(i,i+1,i+2,i+1,i+3,i+2)
   geo.setIndex(indices)
   const mat=new T.MeshBasicMaterial({color:0xf6ffff,transparent:true,opacity:.55,depthWrite:false,side:T.DoubleSide})
   const m=mesh(geo,mat);m.frustumCulled=false;scene.add(m)
   ribbons.push({sign,array,geo,mat})
 }
 const halo=mesh(new T.SphereGeometry(2.38,28,16),new T.MeshBasicMaterial({color:0x69fff7,transparent:true,opacity:.3,wireframe:true,depthWrite:false}))
 scene.add(halo)
 const locator=new T.Vector3()
 function project(x,y,z){
   locator.set(x,y,z).project(cam)
   return [(locator.x+1)*innerWidth/2,(1-locator.y)*innerHeight/2]
 }
 function resize(){
   cam.aspect=innerWidth/innerHeight
   renderer.setPixelRatio(Math.min(1.8,devicePixelRatio,Math.sqrt(2600000/(innerWidth*innerHeight))))
   renderer.setSize(innerWidth,innerHeight,false)
 }
 resize();addEventListener('resize',resize)
 let time=0,shake=0,prev=null,bank=0,tilt=0
 function draw(game,dt){
   time+=dt
   const stage=game?.stage||0,dist=game?.distance||0,wide=cam.aspect>=1.05
   const desired=palettes[stage]
   for(let i=0;i<colors.length;i++)colors[i].lerp(new T.Color(desired[i]),1-Math.exp(-4*dt))
   scene.fog.color.copy(colors[3]);sea.material.color.copy(colors[4])
   sun.color.copy(colors[5]);hemi.color.copy(colors[6]);hemi.groundColor.copy(colors[7])
   stardust.material.opacity=stage===2?.82:0
   updateIslands(game?dist:sin(time*.19)*2,time,stage)
   clouds.position.z=dist*.21%50;foam.position.z=dist%45
   cam.fov=58
   shake=Math.max(0,shake-2*dt)
   if(game){
     const f=game
     const zoom=Math.max(1,.91/cam.aspect)
     cam.position.set(f.x*.49+(R()-.5)*shake,3+f.y*.46+(R()-.5)*shake,10.6*zoom)
     cam.rotation.set(-.12/(zoom**.5),0,-bank*.047)
     bank+=(-f.dx*.048-bank)*(1-Math.exp(-dt*8))
     tilt+=(f.dy*.029-tilt)*(1-Math.exp(-dt*9))
     flight.position.set(f.x,f.y,0);flight.scale.setScalar(.88)
     flight.rotation.set(tilt,-f.dx*.011,bank+tau*(f.spin/.72)**1.4,'YXZ')
     flight.visible=f.safe<=0||Math.floor(time*14)%3!==0||f.elapsed<1
     halo.visible=f.spin>0;halo.position.copy(flight.position);halo.rotation.y=time*4
   }else{
     cam.position.set(0,3,10);cam.rotation.set(-.11,0,0)
     flight.visible=true;halo.visible=false
     const size=wide?Math.min(1.51,cam.aspect*.86):Math.min(1.34,cam.aspect*1.7)
     flight.position.set(wide?cam.aspect*2.02:0,(wide?2.05:1.87)+sin(time*1.45)*.12,1.7)
     flight.rotation.set(.12+sin(time*.77)*.049,2.15+sin(time*.51)*.068,.25+cos(time*.86)*.066,'YXZ')
     flight.scale.setScalar(size)
   }
   cam.updateProjectionMatrix();cam.updateMatrixWorld()
   hero.userData.animate(time)
   flight.updateMatrixWorld()
   for(const r of ribbons){
     const a=r.array,v=new T.Vector3(r.sign*1.91,-.04,.22).applyMatrix4(flight.matrixWorld)
     r.mat.color.setHex(game?.boost>0?0x55fff6:0xffffff)
     r.mat.opacity=game?.boost>0?.93:.42
     for(let i=31;i>=0;i--){
       const n=i*6,w=(1-i/32)*(game?.boost>0?.094:.049)
       if(game&&game===prev&&i>0){
          a[n]=a[n-6];a[n+1]=(a[n-5]+a[n-2])/2-w;a[n+2]=a[n-4]+Math.max(.16,dt*20)
       }else{
          a[n]=v.x+(!game?i*.26:0);a[n+1]=v.y-w+(!game?i*.038+sin(i*.14+time)*i*.004:0);a[n+2]=v.z+(game?i*.33:-i*.24)
       }
       a[n+3]=a[n];a[n+4]=a[n+1]+2*w;a[n+5]=a[n+2]
     }
     r.geo.attributes.position.needsUpdate=true
   }
   prev=game
   for(const [o,g] of planes)if(!game||o.dead||!game.objects.includes(o)){
     scene.remove(g);planes.delete(o)
   }
   for(const o of game?.objects||[]){
     if(o.dead)continue
     if(!planes.has(o))planes.set(o,create(o,stage))
     const g=planes.get(o);g.position.set(o.x,o.y,o.z)
     if(o.type==='ring'){g.rotation.z=time*.76;g.children[7].rotation.y=time*3}
     if(o.type==='boss'||o.type==='enemy'){
       g.rotation.z=sin(o.age*1.6+(o.phase||0))*(o.big?.08:.3)
       g.children[0].userData.animate(time)
     }
   }
   telegraph(game?.boss)
   let count=0
   for(let i=effects.length-1;i>=0;i--){
     const p=effects[i];p.age+=dt
     if(p.age>=p.life){effects.splice(i,1);continue}
     if(count>=420)continue
     stamp.position.set(p.x+p.dx*p.age,p.y+p.dy*p.age-p.age*p.age*4,p.z+p.dz*p.age)
     stamp.rotation.set(p.age*8,i,p.age*11)
     stamp.scale.setScalar(p.size*(1-p.age/p.life));stamp.updateMatrix()
     particles.setMatrixAt(count,stamp.matrix);particles.setColorAt(count++,p.color)
   }
   particles.count=count;particles.instanceMatrix.needsUpdate=true
   if(count)particles.instanceColor.needsUpdate=true
   renderer.render(scene,cam)
 }
 return {draw,project,burst,shake:()=>{shake=.46},skin:color=>{flight.remove(hero);hero=player(color);flight.add(hero)}}
}
