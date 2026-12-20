import * as T from 'three';

// Reusable painted airframes. All coordinates are local, nose first along -Z.
const PI = Math.PI, TAU = PI * 2;
const ink = 0x182337, cream = 0xfff4d9, amber = 0xffb324, nickel = 0xbad2df;
const violet = 0x393653, navy = 0x232038, steel = 0x686787, orange = 0xff6328;
const paint = new T.MeshPhongMaterial({vertexColors:true, specular:0x302832, shininess:42});
const light = new T.MeshBasicMaterial({vertexColors:true});
const glass = new T.MeshPhongMaterial({
  vertexColors:true, transparent:true, opacity:.43, depthWrite:false,
  specular:0xddeeff, shininess:78
});
const blur = new T.MeshBasicMaterial({
  vertexColors:true, transparent:true, opacity:.18, depthWrite:false, side:T.DoubleSide
});
const ball = new T.SphereGeometry(1, 18, 12);
const pebble = new T.SphereGeometry(1, 10, 7);
const block = new T.BoxGeometry();
const basis = (x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1) =>
  new T.Matrix4().compose(new T.Vector3(x,y,z),
    new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)), new T.Vector3(sx,sy,sz));

// Bake all fixed parts of a material into a single indexed mesh, including
// markings. Mirrored geometry uses reversed winding to keep backface culling.
class Batch {
  p=[]; n=[]; c=[]; i=[];
  put(geo, color, m, mat=new T.Matrix4()) {
    const t = mat.clone().multiply(m), reversed = t.determinant()<0;
    const normal = new T.Matrix3().getNormalMatrix(t);
    const {position, normal:n, color:co} = geo.attributes;
    const tint = new T.Color(color), v = new T.Vector3();
    const first = this.p.length/3;
    for (let i=0;i<position.count;i++) {
      v.fromBufferAttribute(position,i).applyMatrix4(t).toArray(this.p,this.p.length);
      v.fromBufferAttribute(n,i).applyNormalMatrix(normal).toArray(this.n,this.n.length);
      if(co) tint.fromBufferAttribute(co,i);
      tint.toArray(this.c,this.c.length);
    }
    const index = geo.index.array;
    for (let i=0;i<index.length;i+=3)
      this.i.push(first+index[i],first+index[i+(reversed?2:1)],first+index[i+(reversed?1:2)]);
  }
  egg(c,x,y,z,w,h,d,rx=0,ry=0,rz=0,m) {
    this.put(Math.max(w,h,d)<.18?pebble:ball,c,basis(x,y,z,rx,ry,rz,w,h,d),m);
  }
  box(c,x,y,z,w,h,d,rx=0,ry=0,rz=0,m) {
    this.put(block,c,basis(x,y,z,rx,ry,rz,w,h,d),m);
  }
  ring(c,x,y,z,r,t,rx=0,ry=0,rz=0,sx=1,sy=1,m) {
    this.put(new T.TorusGeometry(r,t,6,32),c,basis(x,y,z,rx,ry,rz,sx,sy),m);
  }
  geometry() {
    const g=new T.BufferGeometry();
    for(const [key,a] of [['position',this.p],['normal',this.n],['color',this.c]])
      g.setAttribute(key,new T.Float32BufferAttribute(a,3));
    g.setIndex(this.i);
    return g;
  }
}

// Each station describes the offset, two radii, vertical displacement and
// the paint of the following segment. The ring boundaries give a stamped-metal finish.
function hull(stations,wing=false,n=24) {
  const g=new T.BufferGeometry(), p=[], ix=[], c=[];
  for(let i=0;i<stations.length-1;i++) {
    const tint=new T.Color(stations[i][4]);
    for(let s=i;s<=i+1;s++){
      const [along,a,b,y]=stations[s];
      for(let j=0;j<n;j++){
        const cos=Math.cos(j*TAU/n), sin=Math.sin(j*TAU/n);
        if(wing) p.push(along,y+b*cos,a*sin);
        else p.push(a*cos,y+b*sin,along);
        tint.toArray(c,c.length);
        if(s!==i) continue;
        const k=2*i*n+j,l=2*i*n+(j+1)%n;
        ix.push(k,l,k+n,l,l+n,k+n);
      }
    }
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

function star(b,r,x,y,z) {
  const path=new T.Shape();
  for(let i=0;i<10;i++){
    const a=i*PI/5, radius=i%2 ? .45*r : r;
    const px=radius*Math.sin(a),py=radius*Math.cos(a);
    if(i===0) path.moveTo(px,py);
    else path.lineTo(px,py);
  }
  path.closePath();
  b.put(new T.ShapeGeometry(path),cream,basis(x,y,z,-PI/2));
}

const models=new Map();
function build(id, design) {
  if(!models.has(id)){
    const layers=[new Batch(),new Batch(),new Batch(),new Batch()], rotors=[];
    const rotor=(x,y,z,r,tip=amber,rate=1) => {
      const b=new Batch();
      for(let j=0;j<3;j++){
        const m=basis(0,0,0,0,0,j*TAU/3);
        b.egg(ink,0,r*.53,0,.088*r,.475*r,.032,0,.25,-.08,m);
        b.egg(tip,r*.027,r*.909,0,.056*r,.094*r,.035,0,.25,-.08,m);
      }
      layers[3].put(new T.CircleGeometry(r,48),nickel,basis(x,y,z+.012));
      rotors.push({g:b.geometry(),x,y,z,rate});
    };
    design(...layers.slice(0,3),rotor);
    const fixed=layers.map((b,i)=>[b.p.length ? b.geometry() : null,[paint,light,glass,blur][i]]);
    models.set(id,{fixed,rotors});
  }
  const {fixed,rotors}=models.get(id), group=new T.Group();
  for(const [g,m] of fixed) if(g) group.add(new T.Mesh(g,m));
  const moving=rotors.map(({g,x,y,z})=>{
    const part=new T.Mesh(g,paint);
    part.position.set(x,y,z);
    group.add(part);
    return part;
  });
  group.userData.animate=t=>{
    for(let i=0;i<moving.length;i++) moving[i].rotation.z=t*36*rotors[i].rate+i*.72;
  };
  return group;
}

export function player(color=0xe93726) {
  return build('ace'+color,(b,l,g,rotor)=>{
    // A short radial engine and a tapered, fabric-covered tail.
    b.put(hull([
      [-1.364,0,0,0,ink],[-1.36,.37,.37,0,amber],[-1.30,.43,.43,0,amber],
      [-1.08,.45,.45,0,ink],[-1.045,.449,.449,0,cream],[-.97,.45,.45,0,color],
      [-.57,.467,.464,0,color],[-.05,.432,.425,0,color],[.45,.346,.36,.018,cream],
      [.64,.296,.312,.038,color],[.72,.276,.29,.048,cream],[.795,.256,.272,.057,color],
      [1.39,.11,.13,.102,color],[1.57,.08,.095,.11,color],[1.66,0,0,.11]
    ],false,36),cream,basis());
    b.ring(amber,0,0,-1.352,.367,.024);
    b.ring(nickel,0,0,-1.371,.208,.014);
    for(let j=0;j<12;j++){
      const a=j*TAU/12;
      b.box(0x4d5463,0,.28,0,.055,.12,.027,0,0,0,basis(0,0,-1.37,0,0,a));
    }
    rotor(0,0,-1.428,.845);
    b.egg(amber,0,0,-1.44,.19,.19,.254);
    b.ring(cream,0,0,-1.502,.18,.012);
    b.egg(nickel,0,0,-1.686,.046,.046,.03);
    const wing=hull([
      [.04,.516,.104,0,color],[1.22,.43,.08,.053,cream],[1.314,.421,.078,.057,color],
      [1.42,.41,.077,.063,cream],[1.72,.365,.066,.083,color],[1.85,.32,.06,.096,color],
      [1.98,.212,.043,.126,color],[2.02,0,0,.14]
    ],true,20);
    const stabilizer=hull([
      [0,.28,.046,0,color],[.42,.25,.038,.006,cream],[.54,.23,.034,.01,color],
      [.704,.171,.029,.025,color],[.765,0,0,.034]
    ],true,16);
    for(const s of [-1,1]){
      const m=basis(0,0,0,0,0,0,s);
      b.put(wing,color,basis(0,-.098,-.396,0,-.056),m);
      b.put(stabilizer,color,basis(0,.119,1.27,0,-.138),m);
      // Recessed ailerons, circular insignia and wingtip navigation lights.
      b.box(0x942632,1.34,.012,-.036,.85,.009,.013,0,.07,.031,m);
      b.egg(cream,.923,.044,-.345,.244,.019,.244,0,0,.025,m);
      b.egg(ink,.923,.054,-.345,.208,.017,.208,0,0,.025,m);
      star(b,.184,s*.923,.072,-.345);
      l.egg(s>0?0x61fff0:0xffbf8b,1.978,.025,-.3,.043,.04,.074,0,0,0,m);
      b.egg(ink,.394,-.199,-.865,.079,.064,.16,-.18,.31,0,m);
      b.egg(nickel,.434,-.172,-.764,.062,.055,.072,-.18,.31,0,m);

    }
    b.put(hull([[0,.337,.079,0,color],[.29,.239,.061,0,color],[.425,.192,.05,0,cream],
      [.511,.156,.042,0,color],[.606,.114,.028,0,color],[.642,0,0,0]],true,18),
      color,basis(0,.146,1.286,.32,0,PI/2));

    // Deep blue coaming and a bubble windscreen around a goggled pilot.
    b.egg(ink,0,.367,-.007,.334,.12,.431);
    b.ring(0x713226,0,.409,-.007,.324,.023,PI/2,0,0,1,1.25);
    b.egg(0x633729,0,.491,.191,.232,.202,.139);
    b.egg(0xeba355,0,.599,.006,.207,.22,.21);
    b.egg(0xffd599,0,.562,-.073,.186,.157,.159);
    b.egg(amber,0,.686,.026,.226,.179,.221);
    b.egg(cream,0,.691,.028,.05,.183,.227);
    b.ring(0x57332b,0,.649,.008,.213,.027,PI/2);
    for(const s of [-1,1]){
      b.egg(0x55312b,s*.207,.594,.016,.058,.092,.093);
      b.egg(nickel,s*.249,.594,.016,.024,.062,.065);
      b.egg(ink,s*.091,.628,-.161,.109,.089,.065,0,-s*.275);
      b.egg(0x226487,s*.092,.632,-.177,.091,.067,.058,0,-s*.275);
      l.egg(cream,s*.091-.018,.657,-.23,.036,.011,.008,0,-s*.275,.32);
    }
    b.egg(0xb9562a,0,.54,-.225,.035,.022,.02);
    g.egg(0x248fb9,0,.481,-.052,.356,.454,.405);
    b.ring(ink,0,.479,-.006,.355,.012,0,0,0,1,1.27);
    g.egg(0xc9fbff,-.231,.734,-.23,.024,.018,.134,.66,.62,.04);
  });
}

export function enemy() {
  return build('dart',(b,l,g,rotor)=>{
    b.put(hull([[-1.44,0,0,0,orange],[-1.02,.22,.22,0,ink],[-.92,.247,.252,0,violet],
      [-.39,.353,.336,.013,violet],[.41,.304,.312,.038,orange],[.51,.287,.293,.04,navy],
      [.92,.216,.23,.06,steel],[.96,0,0,.06]],false,16),ink,basis());
    b.egg(navy,0,.229,-.144,.27,.248,.583);
    b.egg(0x76405a,0,.26,-.139,.227,.225,.451);
    const wing=hull([[.036,.621,.086,0,violet],[.99,.365,.055,.02,orange],
      [1.146,.32,.05,.032,navy],[1.693,.196,.03,.09,orange],[1.79,0,0,.103]],true,10);
    for(const s of [-1,1]){
      const m=basis(0,0,0,0,0,0,s);
      b.put(wing,navy,basis(0,-.055,-.264,0,-.468),m);
      b.egg(navy,.602,-.086,.041,.153,.162,.765,0,0,0,m);
      b.ring(orange,.602,-.075,-.546,.107,.035,0,0,0,1,1,m);
      l.egg(amber,.602,-.076,-.635,.075,.075,.112,0,0,0,m);
      b.put(hull([[0,.391,.049,0,navy],[.33,.228,.032,0,orange],[.454,.107,.023,0,orange],
        [.465,0,0,0]],true,8),ink,basis(.3,.074,.614,.62,0,1.103),m);
      l.egg(0xff7b26,.163,.163,-.843,.145,.041,.046,0,-.67,.382,m);
    }
    rotor(0,.055,.99,.48,orange,-1.33);
    l.egg(orange,0,.055,1,.111,.111,.138);
  });
}

export function boss(stage=0) {
  if(stage===1)return sunbarge();
  if(stage===2)return nightfall();
  return build('leviathan',(b,l,g,rotor)=>{
    b.put(hull([
      [-4.76,0,0,.19,navy],[-4.615,.79,.741,.19,navy],[-4.154,1.448,1.325,.19,violet],
      [-3.583,1.776,1.604,.19,orange],[-3.47,1.822,1.645,.19,steel],
      [-3.316,1.88,1.711,.19,violet],[-2.01,2.15,1.965,.19,navy],
      [-1.874,2.162,1.976,.19,violet],[.312,2.109,1.936,.19,steel],
      [.445,2.09,1.919,.19,navy],[.708,2.04,1.885,.19,orange],
      [1.276,1.91,1.754,.19,violet],[3.281,1.136,1.072,.19,steel],
      [3.462,1.04,.969,.19,navy],[4.63,.377,.375,.19,orange],[4.935,0,0,.19]
    ],false,28),navy,basis());
    // Armoured observation tower beneath the envelope.
    b.egg(navy,0,-1.535,-.361,1.17,.743,2.797);
    b.egg(steel,0,-1.918,-1.417,.969,.462,1.725);
    b.box(navy,0,-2.171,-1.4,1.375,.447,1.942);
    b.ring(steel,0,.19,-4.768,.548,.1);
    b.ring(orange,0,.19,-4.802,.393,.053);
    l.egg(0xff4826,0,.19,-4.78,.333,.333,.123);
    l.egg(0xffca62,0,.19,-4.897,.169,.169,.028);
    const wing=hull([[.43,1.481,.274,0,navy],[3.267,.956,.184,.037,violet],
      [4.866,.568,.139,.128,orange],[5.191,.511,.126,.176,navy],
      [5.942,.396,.084,.319,orange],[6,.012,.008,.341]],true,12);
    const fin=hull([[0,1.02,.158,0,violet],[1.47,.633,.096,0,orange],
      [1.79,.496,.065,0,navy],[2.283,.322,.03,0,navy],[2.326,0,0,0]],true,12);
    const pod=hull([[-2.429,0,0,0,navy],[-2.426,.643,.643,0,orange],[-2.18,.706,.706,0,violet],
      [-1.34,.778,.778,0,steel],[-1.195,.785,.785,0,navy],[.464,.627,.627,0,orange],
      [.693,.541,.541,0,violet],[1.62,.217,.217,0,steel],[1.721,0,0,0]],false,16);
    for(const s of [-1,1]){
      const m=basis(0,0,0,0,0,0,s);
      b.put(wing,ink,basis(0,-.525,-.617,0,-.259),m);
      b.put(fin,ink,basis(.531,.217,3.097,.453,0,.867),m);
      b.put(fin,ink,basis(.416,-.053,3.022,.341,0,-.357),m);
      b.put(pod,ink,basis(3.405,-.361,.379),m);
      b.ring(steel,3.405,-.361,-2.053,.635,.064,0,0,0,1,1,m);
      b.ring(orange,3.405,-.361,-2.075,1.30,.053,0,0,0,1,1,m);
      for(let i=0;i<4;i++){
        const a=i*PI/2+.79;
        b.box(steel,3.405+.9*Math.cos(a),-.361+.9*Math.sin(a),-2.068,.833,.088,.087,0,0,a,m);
      }
      rotor(s*3.405,-.361,-2.207,1.226,orange,s*.712);
      b.egg(orange,3.405,-.361,-2.301,.312,.312,.489,0,0,0,m);
      b.egg(navy,5.703,.09,1.375,.164,.614,.964,.662,0,0,m);
      l.egg(orange,5.702,.694,1.578,.097,.11,.164,0,0,0,m);
      // Raised frontal visor with hot slits and paired cannon pods.
      b.egg(ink,.961,.921,-4.353,.848,.319,.195,.293,-.596,.395,m);
      l.egg(orange,.969,.887,-4.493,.696,.145,.135,.293,-.596,.395,m);
      l.egg(0xffc05d,.914,.868,-4.632,.344,.088,.065,.293,-.596,.395,m);
      for(let j=0;j<6;j++) {
        const z=-2.526+j*.502;
        l.box(0xffae41,.802,-1.973,z,.068,.166,.278,0,0,0,m);
      }
      for(let j=0;j<2;j++) {
        const x=.921+j*.499;
        b.egg(navy,x,-1.164,-2.607,.378,.405,.991,0,0,0,m);
        b.box(steel,x,-1.179,-3.452,.246,.251,.879,0,0,0,m);
        b.ring(navy,x,-1.179,-3.909,.157,.079,0,0,0,1,1,m);
        l.egg(orange,x,-1.179,-3.931,.104,.104,.025,0,0,0,m);
      }
      b.box(steel,1.942,.676,-.811,.213,.319,3.483,0,.019,.23,m);
      for(let j=0;j<5;j++)
        l.box(amber,2.066,.673,-1.827+j*.521,.05,.138,.288,0,.019,.23,m);
    }
    rotor(0,.19,4.882,1.196,orange,-.683);
  });
}

// Sunbarge. A broad double wing, two turbine ducts and a brass sunburst
// make a horizontal shape, matching the second flagship's wall of fire.
function sunbarge(){
  return build('sunbarge',(b,l,g,rotor)=>{
    const coal=0x351f35, red=0xb93223, hot=0xff7225, brass=0xf6ae39, glow=0xffef85;
    const body=hull([
      [-4.6,0,0,0,brass],[-4.53,.8,.75,0,coal],[-4.24,1.08,1,0,red],
      [-3.7,1.52,1.35,0,brass],[-3.51,1.62,1.43,0,red],
      [-1.27,1.96,1.65,0,coal],[.31,1.97,1.68,0,brass],
      [.6,1.84,1.62,0,red],[3.25,.85,.8,0,coal],[4.8,0,0,0]
    ],false,16);
    b.put(body,red,basis());
    const upper=hull([[.05,2,.31,0,red],[2.56,1.36,.23,.34,brass],
      [2.89,1.3,.21,.38,coal],[4.5,.96,.145,.71,red],
      [6.23,.64,.12,1.12,cream],[6.6,.52,.091,1.31,hot],[7.55,0,0,2.08]],true,12);
    const lower=hull([[0,1.54,.28,0,coal],[2.1,1.24,.216,-.09,red],[4.15,.81,.17,-.28,brass],
      [4.41,.78,.15,-.3,coal],[5.56,.63,.115,-.75,red],[6.67,0,0,-1.56]],true,12);
    // An armoured cabin, bright ports, and a polished engine in front.
    b.egg(coal,0,-1.33,-.3,1.14,.82,2.67);
    b.box(brass,0,-1.93,-.72,1.56,.18,2.22);
    b.ring(brass,0,0,-4.45,1.08,.146);
    b.ring(coal,0,0,-4.61,.82,.22);
    b.ring(hot,0,0,-4.82,.59,.095);
    l.egg(glow,0,0,-4.6,.49,.49,.34);
    for(let i=0;i<12;i++){
      const a=TAU*i/12;
      b.box(i%2?brass:hot,0,1.56,0,.22,i%2?.74:1.22,.28,0,0,-.07,basis(0,0,-3.8,0,0,a));
    }
    for(const s of [-1,1]){
      const m=basis(0,0,0,0,0,0,s);
      b.put(upper,red,basis(0,.22,-.45,0,-.23),m);
      b.put(lower,coal,basis(0,-.43,.48,0,-.35),m);
      b.box(brass,5.25,.13,1.46,.19,2.95,.26,0,0,-.32,m);
      b.egg(red,3.66,.13,-.57,1.05,1.05,2.34,0,0,0,m);
      b.ring(coal,3.66,.13,-2.55,1.26,.3,0,0,0,1,1,m);
      b.ring(brass,3.66,.13,-2.74,1.36,.16,0,0,0,1,1,m);
      l.ring(glow,3.66,.13,-2.89,1.05,.053,0,0,0,1,1,m);
      rotor(3.66*s,.13,-3.06,1.02,brass,s*.87);
      b.egg(hot,3.66,.13,-3.09,.28,.28,.41,0,0,0,m);
      b.box(red,1.03,.12,2.37,.29,3.33,1.32,.21,0,-.4,m);
      for(let j=0;j<4;j++)l.box(glow,1.06,-1.58,-1.8+j*.62,.08,.21,.32,0,0,0,m);
      for(let j=0;j<2;j++){
        const x=2.06+3.5*j;
        b.egg(coal,x,-.32,-.35,.47,.57,1.46,0,0,0,m);
        b.ring(brass,x,-.32,-1.72,.4,.108,0,0,0,1,1,m);
        l.egg(hot,x,-.32,-1.79,.28,.28,.18,0,0,0,m);
      }
    }
  });
}

// Nightfall. The violet vanes enclose an empty annulus so the player can
// see through the ship. Each vane marks one emitter in the circular salvo.
function nightfall(){
  return build('nightfall',(b,l,g,rotor)=>{
    const shell=0x201c45, slate=0x49347f, purple=0x924dce, edge=0xd78eff, plasma=0x78ffff;
    b.put(hull([[-4.5,0,0,0,slate],[-4.36,.78,.78,0,shell],[-3.28,1.37,1.37,0,purple],
      [-3.05,1.55,1.55,0,shell],[-1.26,1.82,1.82,0,slate],[.6,1.72,1.72,0,shell],
      [2.6,.96,.96,0,purple],[3.08,.73,.73,0,shell],[4.76,0,0,0]],false,12),shell,basis());
    b.ring(slate,0,0,.2,3.33,.39);
    b.ring(shell,0,0,-.04,3.26,.31);
    l.ring(edge,0,0,-.38,3.24,.067);
    b.ring(slate,0,0,-4.37,1.1,.16);
    l.ring(plasma,0,0,-4.53,.93,.06);
    b.egg(shell,0,0,-4.47,.88,.88,.57);
    l.egg(0xe149f4,0,0,-5,.53,.53,.28);
    l.egg(0xffefef,0,0,-5.22,.16,.41,.14);
    const blade=hull([[1.29,1.56,.34,0,shell],[2.15,1.12,.22,.17,purple],
      [2.44,.88,.18,.2,slate],[3.35,.81,.15,.08,shell],[3.8,.66,.13,-.01,purple],
      [4.53,0,0,-.42]],true,8);
    for(let j=0;j<12;j++){
      const a=TAU*j/12,m=basis(0,0,0,0,0,a);
      if(j%2===0)b.put(blade,slate,basis(0,0,.21,0,-.075,.02),m);
      b.egg(slate,3.26,0,-.79,.4,.4,1.37,0,0,0,m);
      b.ring(shell,3.26,0,-2.07,.29,.113,0,0,0,1,1,m);
      l.egg(j%2?plasma:edge,3.26,0,-2.13,.18,.18,.21,0,0,0,m);
    }
    for(const s of [-1,1]){
      const m=basis(0,0,0,0,0,0,s);
      b.put(blade,slate,basis(.5,0,.94,0,-.16,0,1.32,.94,.83),m);
      b.egg(shell,5.32,0,-.12,.84,.89,1.88,0,0,0,m);
      b.ring(purple,5.32,0,-1.73,.95,.17,0,0,0,1,1,m);
      l.ring(plasma,5.32,0,-1.94,.77,.05,0,0,0,1,1,m);
      rotor(5.32*s,0,-2.08,.76,edge,s*.95);
      b.egg(slate,5.32,0,-2.11,.26,.26,.39,0,0,0,m);
    }
  });
}
