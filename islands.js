// Each island is a single faceted mesh. The windmill sails move independently.
import * as T from 'three';

const { sin, cos, PI } = Math;
const TAU = PI * 2;
const cream = 0xffecc8, tile = 0xe54a2d, timber = 0x674133, glass = 0x205972;
const paint = new Map();
function batch(material) {
  const xyz = [], rgb = [];
  function tri(a, b, c, color) {
    if (!paint.has(color)) paint.set(color, new T.Color(color).toArray());
    const hue = paint.get(color);
    xyz.push(...a, ...b, ...c);
    rgb.push(...hue, ...hue, ...hue);
  }
  function quad(a, b, c, d, color) {
    tri(a, b, c, color);
    tri(c, d, a, color);
  }
  function band(a, b, color) {
    a.forEach((p, i) => {
      const j = (i + 1) % a.length;
      quad(p, a[j], b[j], b[i], color);
    });
  }
  // A surface of revolution built from [height, radius, color of band below].
  function lathe(x, z, n, profile, depth = 1) {
    let last;
    for (const [y, r, color] of profile) {
      const ring = Array.from({ length: n }, (_, i) => {
        const a = TAU * (i + .5) / n;
        return [x + sin(a) * r, y, z + cos(a) * r * depth];
      });
      if (last) {
        if (r) band(last, ring, color);
        else last.forEach((v, i) => tri(v, last[(i+1)%n], ring[0], color));
      }
      last = ring;
    }
  }
  function box(x, y, z, w, h, d, color) {
    const rect = v => [[x-w/2,v,z+d/2],[x+w/2,v,z+d/2],[x+w/2,v,z-d/2],[x-w/2,v,z-d/2]];
    const base = rect(y), top = rect(y + h);
    band(base, top, color);
    quad(...top, color);
    quad(...base.reverse(), color);
  }
  function shade(x, z, r) {
    lathe(x + .18*r, z + .15*r, 8, [[.021, r], [.021, 0, 0x68a438]], .69);
  }
  function mesh() {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return new T.Mesh(geo, material);
  }
  return { tri, quad, band, lathe, box, shade, mesh };
}

function terrain(b, waterfall, rand, smaller) {
  const n = smaller ? 11 : 20;
  const profile = Array.from({length:n}, (_,i) => {
    const a = TAU * (i - .5) / n;
    const r = 7.1 + 1.2 * rand();
    return waterfall && i <= 1 ? [i ? .96 : -.96, 7.7] : [r*sin(a), r*cos(a)];
  });
  let last;
  // The coloured strata follow the same irregular rim all the way down.
  for (const [height, scale, wobble, color] of [
    [0,1,0], [-.5,1.02,.38,0x81bd33], [-1.06,1,.6,0x65953f],
    [-1.62,.98,.55,0xb69169], [-3.8,.91,1.65,0x847067],
    [-6.8,.73,2.2,0x605e65], [-10.4,.49,3.2,0x475365], [-13.4,.26,2.5,0x39465f]
  ]) {
    const layer = profile.map(([x,z]) => {
      const k = scale * (1 + (rand() - .5) * wobble * .17);
      return [x*k, height - wobble*rand(), z*k];
    });
    if (last) b.band(layer, last, color);
    else {
      layer.forEach((p,i) => {
        b.tri(p, layer[(i+1)%n], [0,0,0], rand() < .6 ? 0xa7d845 : 0xa0d349);
      });
    }
    last = layer;
  }
  last.forEach((p,i) => b.tri(last[(i+1)%n], p, [1,-18,-.4], 0x35415a));

  // Fragmented rock pillars and hanging chips interrupt the cone silhouette.
  for (let i=0; i<n/2; i++) {
    const a = .55 + rand() * (TAU - 1.1);
    const y = -1.4 - rand()*4, r = .5 + rand()*1.5, d = 7 + y*.3;
    const x = d*sin(a), z = d*cos(a);
    b.lathe(x,z,5,[[y-r*4.5,.05],[y-r*.4,r,0x655e62],[y,r*.94,0x898069],[y+.2,0,0x89bb39]]);
    if (i%3===0) b.lathe(x*1.3,z*1.3,4,[[y-9,.04],[y-8,.53,0x5d606d],[y-7.3,0,0x8f7b6c]]);
  }
  if (!waterfall) return;
  let prev;
  for (const [x,z,y,r] of [[-.4,-6,0,.1],[.15,-3,.05,.6],[-.3,1,.06,.75],
    [.4,4,.06,.74],[0,7.7,.05,.96],[0,8,-.24,.97],[0,8.24,-1.2,.95],[0,8.48,-7,.81],[0,8.69,-13,.45],[0,8.7,-16,0]]) {
    const line = [-1,-.7,-.18,.46,.82,1].map(v => [x + r*v, y, z]);
    if (prev) {
      [0xd7fff9,0x65d9ef,0x39c7e7,0x70e2f6,0xc7f7fb].forEach((c,i) => {
        b.quad(prev[i],line[i],line[i+1],prev[i+1],y===-.24 ? 0xe7fff8 : c);
      });
    }
    prev = line;
  }
}

function cottage(b,x,z) {
  b.shade(x,z,1.62);
  b.box(x,0,z,2.04,1.45,1.62,cream);
  for (const side of [-1,1]) {
    const eave = x + side*1.29;
    b.quad([eave,1.28,z-1],[eave,1.28,z+1],[x,2.45,z+1],[x,2.45,z-1],side>0 ? tile : 0xfa6038);
    const front = z + side*.81;
    b.tri([x-1.03,1.4,front],[x+1.03,1.4,front],[x,2.4,front],cream);
    b.box(x+side*.64,.64,z+.825,.41,.5,.09,glass);
  }
  b.box(x,.01,z+.83,.46,1.03,.06,timber);
  b.box(x+.55,1.66,z-.38,.32,.78,.33,0xc38564);
}

function lighthouse(b,x,z) {
  b.shade(x,z,1.9);
  b.lathe(x,z,12,[[0,1.43],[.42,1.36,0x456077],[.5,1.15,cream],[2.1,1.03,cream],
    [3.25,.96,tile],[4.55,.87,cream],[5.7,.8,tile],[6.35,.76,cream],[6.54,1.12,0x254263],
    [6.72,1.12,0x325475],[6.72,.64,0x406279],[7.6,.64,0xffc83c],[7.67,.92,0x644144],
    [8.42,.13,tile],[8.78,0,0xffbf32]]);
  b.box(x,0,z+1.08,.58,1.45,.14,0x274966);
  b.box(x,3.72,z+.9,.29,.54,.06,glass);
  for (let i=0; i<8; i++) {
    const a=i*TAU/8;
    b.box(x+.61*sin(a),6.67,z+.61*cos(a),.09,.98,.09,0x284563);
    b.box(x+sin(a),6.7,z+cos(a),.065,.42,.065,0x284563);
  }
  b.lathe(x,z,8,[[7.1,1.05],[7.18,1.05,0x284563]]);
}

function windmill(b,material,x,z) {
  b.shade(x,z,2.1);
  b.lathe(x,z,10,[[0,1.6],[.42,1.53,0xc0875d],[4.53,1.04,cream],[4.58,1.42,timber],[5.97,0,tile]]);
  b.box(x,0,z+1.4,.66,1.45,.27,timber);
  b.box(x,2.44,z+1.21,.38,.54,.11,glass);
  const rotor = batch(material);
  for (let i=0; i<4; i++) {
    const a = PI*i/2;
    const p = (u,v) => [cos(a)*u - sin(a)*v, sin(a)*u + cos(a)*v,0];
    for (const [u,v,left,right,c] of [[0,3.48,-.08,.08,timber],[.9,2.94,.08,.66,cream],
      [2.94,3.27,.08,.66,tile],[3.27,3.42,.08,.66,cream],[.9,3.44,.66,.72,timber]]) {
      rotor.quad(p(left,u),p(right,u),p(right,v),p(left,v),c);
    }
  }
  rotor.box(0,-.23,0,.46,.46,.48,timber);
  const blades = rotor.mesh();
  blades.position.set(x,4.38,z+1.64);
  return blades;
}

function forest(b, rand, small) {
  const spots = small
    ? [[-3,-1],[.2,1],[2.6,-3],[3.4,2],[-1,-3]]
    : [[-5,-2],[-4,-4.5],[-.6,-5.9],[.6,-4.9],[4.7,-3.4],[5.8,-1],
      [-5.6,.8],[5.8,1.87],[-1.77,4.4],[1.84,5.8],[-3.55,5.2],[5,3.53]];
  for (const [x,z] of spots) {
    const h = (z<0 ? 2.7 : 1.4) + rand()*1.8;
    b.shade(x,z,h*.32);
    b.lathe(x,z,5,[[0,.14],[h*.5,.13,timber]]);
    if (rand() < .62) {
      b.lathe(x,z,6,[[h*.21,h*.31],[h*.77,0,0x138250]]);
      b.lathe(x,z,6,[[h*.43,h*.24],[h,0,0x32a448]]);
    } else {
      b.lathe(x,z,7,[[h*.25,.05],[h*.36,h*.31,0x4e992f],[h*.72,h*.36,0x70b82f],
        [h*.89,h*.26,0x91cd29],[h,0,0xb9d83f]]);
    }
  }
}

function garden(b) {
  b.quad([-3.5,.04,.46],[-3.42,.04,1.23],[-1.1,.04,.7],[-1.1,.04,.02],0xedc478);
  b.quad([1.13,.04,.14],[1.13,.04,.68],[2.9,.04,-.89],[2.29,.04,-.95],0xedc478);
  for (const side of [-1,1]) {
    for (let i=0;i<13;i++) {
      const x=side*(2.65+1.74*sin(i*13.8)), z=4.6+1.52*sin(i*2.4);
      const c = [0xffb624,0xffedab,0xff7143][i%3];
      b.lathe(x,z,4,[[0,.08],[.13,.15,c],[.24,0,c]]);
    }
    for (let i=0;i<6;i++) {
      const x=side*(1+.18*sin(i*3)), y=-1-i*.83, z=8.3-y*.055;
      b.tri([x-.07,y,z],[x+.07,y,z],[x,y-.58,z+.07],0xecffff);
    }
  }
}

export function islands(scene) {
  const material = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide});
  const entries = [];
  const span = 246;
  let seed = 731;
  const rand = () => ((seed = Math.imul(1664525,seed) + 1013904223 >>> 0) / 4294967296);
  function add(x,y,z,r,type) {
    const b = batch(material);
    const village = type !== 'grove';
    const falls = village && type !== 'hamlet';
    terrain(b,falls,rand,!village);
    forest(b,rand,!village);
    let blades;
    if (village) {
      cottage(b,2.83,2.2);
      cottage(b,3.15,-1.78);
      if (type==='mill') blades = windmill(b,material,-2.74,-1.46);
      if (type==='beacon') lighthouse(b,-2.46,-1.26);
      if (type==='hamlet') cottage(b,-2.23,-1.6);
      if (falls) {
        garden(b);
        // A small timber footbridge over the stream.
        for (let i=-4;i<=4;i++) b.box(i*.31,.09,.32,.29,.13,.94,0xc68a4a);
        for (let i=-1;i<=1;i+=2) b.box(1.29*i,.14,.8,.14,.44,.14,timber);
      }
    }
    const island = b.mesh();
    if (blades) island.add(blades);
    island.rotation.y = (x>0 ? -1 : 1) * (.28 + rand()*.35);
    island.scale.setScalar(r / 8);
    scene.add(island);
    entries.push({island, x, y, z, blades, phase: rand()*TAU});
  }
  add(-20,-8,-17,8,'beacon');
  add(23,-11,-19,9,'mill');
  add(-4,-15,-28,4.3,'grove');
  add(10,-16,-4,4.7,'grove');
  add(-21,-12,-64,8,'hamlet');
  add(17,-6,-67,5.2,'grove');
  add(38,-8,-97,9,'beacon');
  add(-15,-6,-91,4.8,'grove');
  add(3,-15,-86,6.9,'hamlet');
  add(-30,-6,-122,12,'mill');
  add(16,-3,-117,4.9,'grove');
  add(-2,-13,-145,4.3,'grove');
  add(27,-7,-152,10,'hamlet');
  add(-19,-3,-171,7,'beacon');
  add(15,-2,-182,4.5,'grove');
  add(-18,-7,-210,5.7,'grove');
  add(25,-4,-224,9,'mill');
  add(-1,-16,-218,6,'grove');
  for (let i=0;i<7;i++) {
    add((i%2 ? -1 : 1)*(70+rand()*24),rand()*19-14,-i*35,8+rand()*8,'grove');
  }

  return function update(distance,t,stage=0) {
    for (const e of entries) {
      const forward = e.z + distance;
      const cycle = Math.floor((forward + span - 36) / span);
      const depth = forward - cycle * span;
      const drift = e.phase + cycle*2.39 + stage*.7;
      const offset = cycle===0 ? 0 : Math.sign(e.x)*(4 + 4*sin(drift));
      e.island.position.set(e.x+offset, e.y+.32*sin(t*.75+e.phase), depth);
      e.island.visible = depth > -175;
      if (e.blades) e.blades.rotation.z = e.phase - t*.78;
    }
  };
}
