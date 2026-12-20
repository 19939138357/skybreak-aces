// The flight simulation never reads the wall clock or the renderer.
export const levels=['风车群岛','琥珀海峡','暮光之巅']
export const upgrades=[
 ['双联机炮','每次齐射多一枚炮弹','✦'],
 ['磁力翼尖','扩大穿环范围，穿环修复机身','◎'],
 ['涡轮增压','翻滚冷却减半，反击伤害翻倍','↻'],
 ['重型装甲','最大耐久 +2，修复全部损伤','⬡'],
 ['雷达锁定','锁定范围扩大 80%，射速提升 25%','⌖'],
 ['高爆弹头','炮弹命中时炸伤附近的敌机','✹']
]
export const limit=(v,m)=>Math.min(m,Math.max(-m,v))
export const seedForDay=(d=new Date())=>+d.toISOString().slice(0,10).replaceAll('-','')
// Versioned, human-readable invites. Only the route, mode and target travel
// in the link. Friends compare scores locally, without a leaderboard.
export function challengeHash(seed,daily,score){
  return '#vs=1-'+(daily?'d':'n')+'-'+seed+'-'+score
}
export function readChallenge(hash){
  const m=/^#vs=1-([dn])-(0|[1-9]\d{0,9})-(0|[1-9]\d{0,6})$/.exec(hash)
  if(!m||+m[2]>0xffffffff)return null
  const seed=+m[2],daily=m[1]==='d'
  if(daily){
    if(m[2].length!==8)return null
    const date=new Date(Date.UTC(Math.floor(seed/10000),Math.floor(seed/100)%100-1,seed%100))
    if(seedForDay(date)!==seed)return null
  }
  return {seed,daily,score:+m[3]}
}
export function rng(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
// Offsets from the pilot at impact depth. The preview uses the planned
// trigger time. Actual fire still uses the original fixed simulation tick.
export const chargeTime=.55
export function volleyPattern(stage,salvo,age){
  const pattern=salvo%2===1?stage:0
  const count=pattern===2?12:3+stage*2
  const angle=pattern===1?0:age*.75
  return Array.from({length:count},(_,i)=>{
    const gap=(i-(count-1)/2)*2.3,a=i*Math.PI/6+age
    return pattern===2?[Math.cos(a)*4,Math.sin(a)*3]:
      [Math.cos(angle)*gap,Math.sin(angle)*gap]
  })
}
export class Flight {
  constructor(seed,daily,send=()=>{}) {
    this.random=rng(seed); this.daily=daily; this.send=send
    Object.assign(this,{x:0,y:0,dx:0,dy:0,stage:-1,t:0,distance:0,score:0,hp:5,maxHp:5,
      combo:0,best:0,rings:0,kills:0,powers:[],objects:[],cool:0,spin:0,safe:0,boost:0})
    this.advance()
  }
  advance(){
    this.stage++
    Object.assign(this,{state:'fly',elapsed:0,nextRing:0,nextWave:3.6,boss:null,fire:0,
      objects:[],number:0,wave:0,aim:null,cool:0,spin:0,safe:1,boost:0})
    this.send('level',this.stage)
  }
  has(i){return this.powers.includes(i)}
  pick(i){
    if(this.state!=='pick'||!this.offers.includes(i))return
    this.powers.push(i)
    if(i===3){this.maxHp+=2;this.hp=this.maxHp}
    this.hp=Math.min(this.maxHp,this.hp+1)
    this.advance()
  }
  add(type,x,y,z,extra={}) {
    const obj={type,x,y,z,age:0,...extra}
    this.objects.push(obj)
    return obj
  }
  roll(){
    if(this.state!=='fly'||this.cool>0)return false
    this.spin=.72; this.cool=this.has(2)?1.55:3.1
    this.send('roll')
    return true
  }
  hurt(){
    if(this.safe>0||this.spin>0||this.state!=='fly')return
    this.hp--;this.safe=1.65;this.combo=0;this.boost=0;this.send('hurt')
    if(this.hp<=0){this.state='lose';this.send('lose')}
  }
  reward(points,at) {
    this.combo++;this.best=Math.max(this.combo,this.best)
    const gain=Math.round(points*(1+Math.min(4,Math.floor(this.combo/5)*.5)))
    this.score+=gain;this.send('points',{...at,gain})
  }
  target(at=this){
    let best=null,metric=Infinity
    for(const o of this.objects)if(!o.dead && o.hp>0 && o.z<-.5 && o.z>-65){
      const d=range(o,at)
      if(d<(this.has(4)?6.5:3.6)+(o.big?2.25:0) && d-.045*o.z<metric){best=o;metric=d-.045*o.z}
    }
    return best
  }
  hit(o,amount){
    if(o.dead||this.state!=='fly')return
    o.hp-=amount
    this.send('hit',o)
    if(o.hp>0)return
    this.kills++;o.dead=true;this.reward(o.big?1500:150,o)
    this.send('boom',o)
    if(o.big){
      this.state='clear'
      this.endTimer=1.35;this.aim=null
      for(const p of this.objects)p.dead=true
    }
  }
  ring(){
    const n=this.number++,a=this.stage
    if(n%5===0){
      this.phase=this.random()*6.28;this.turn=this.random()>.5?1:-1
    }
    const theta=this.phase+this.turn*n%5*.62
    const x=n<2&&!a?0:Math.sin(theta)*(4.8+a*.65)
    const y=n<2&&!a?0:Math.cos(theta*1.3)*(2.15+a*.35)
    this.add('ring',x,y,-74,{special:n%5===4})
    this.nextRing+=(n%5===4?3.3:1.02)-a*.055
  }
  waveIn(){
    const c=this.wave++,a=this.stage,base=(this.random()-.5)*8,alt=(this.random()-.5)*4
    const size=2+(c%3===2?1:0)+(a>0?1:0)
    for(let i=0;i<size;i++){
      const x=limit(base+(i-(size-1)/2)*3.2,7)
      this.add('enemy',x,alt,-68-i*4,{x0:x,y0:alt,hp:2+a,phase:this.random()*6.28,
        fireAt:1.45+i*.35,speed:13+this.random()*4+a})
    }
    this.nextWave+=4.2-a*.38
  }
  volley(o){
    // Ironwing uses rotating volleys. Sunburst alternates with a horizontal
    // wall. Darkstar leaves a narrow opening in a spiralling curtain.
    const layout=o.big?volleyPattern(this.stage,o.salvo++,o.age):[[0,0]]
    o.charge=null
    const speed=(o.big?15:14)+this.stage*1.6
    const z=o.z+(o.big?4:.6)
    const duration=Math.max(.36,-z/speed)
    for(const [x,y] of layout){
      this.add('danger',o.x,o.y,z,{vx:(this.x-o.x+x)/duration,vy:(this.y-o.y+y)/duration,speed})
    }
    this.send('volley',o)
  }
  tick(dt,tx,ty){
    if(this.state==='clear'){
      this.endTimer-=dt
      if(this.endTimer<=0){
        this.objects=[]
        if(this.stage===2){this.state='win';this.send('win');return}
        const pool=upgrades.map((_,i)=>i).filter(i=>!this.has(i))
        this.offers=Array.from({length:3},()=>pool.splice(Math.floor(this.random()*pool.length),1)[0])
        this.state='pick';this.send('pick',this.offers)
      }
      return
    }
    if(this.state!=='fly')return
    this.t+=dt;this.elapsed+=dt
    const speed=24+this.stage*2
    this.distance+=dt*speed
    for(const key of ['cool','spin','safe','boost','fire'])this[key]=Math.max(0,this[key]-dt)
    this.dx=limit((limit(tx,7.6)-this.x)*12,15)
    this.dy=limit((limit(ty,3.8)-this.y)*12,11)
    this.x+=this.dx*dt; this.y+=this.dy*dt
    if(!this.boss){
      if(this.elapsed>=this.nextRing&&this.elapsed<29)this.ring()
      if(this.elapsed>=this.nextWave&&this.elapsed<28)this.waveIn()
      if(this.elapsed>=32){
        const hp=(44+this.stage*33)*(this.daily?1.13:1)
        this.boss=this.add('boss',0,0,-70,{hp:Math.ceil(hp),max:Math.ceil(hp),big:true,salvo:0,fireAt:2.5})
        this.send('boss')
      }
    }
    this.aim=this.target()
    if(this.aim&&this.fire<=0){
      const n=this.has(0)?2:1
      for(let i=0;i<n;i++)this.add('shot',this.x+(n===2?(i-.5)*2:(Math.floor(this.t*6)%2-.5)*1.6),this.y,-1,{aim:this.aim})
      this.fire=(this.boost>0?.105:.19)*(this.has(4)?.8:1)
      this.send('shot')
    }
    for(const o of this.objects){
      if(o.dead||this.state!=='fly')continue
      o.age+=dt
      if(o.type==='ring'){
        o.z+=speed*dt
        if(o.z>=0){
          o.dead=true
          if(range(o,this)<(this.has(1)?3.25:2.17)){
            this.rings++;this.cool=Math.max(0,this.cool-1)
            if(o.special||this.has(1))this.hp=Math.min(this.maxHp,this.hp+1)
            this.boost=2.1;this.reward(o.special?300:100,o);this.send('ring',o)
          }else this.combo=0
        }
      }else if(o.hp>0){
        if(o.big){
          o.z=Math.min(-23,o.z+dt*21)
          o.x=Math.sin(o.age*(.68+.14*this.stage))*6.2
          o.y=Math.sin(o.age*.99)*2.7
        }else{
          o.z+=dt*o.speed
          o.x=o.x0+Math.sin(o.age*1.6+o.phase)*1.65
          o.y=o.y0+Math.cos(o.phase+o.age*1.3)*1.45
        }
        if(o.big&&!o.charge&&o.fireAt-o.age<=chargeTime){
          o.charge=volleyPattern(this.stage,o.salvo,o.fireAt)
          this.send('charge',o)
        }
        if(o.age>=o.fireAt&&o.z<-10){
          this.volley(o);o.fireAt+=o.big?(1.65-this.stage*.24)*(o.hp<o.max*.45?.76:1):2.35
        }
        if(o.z>-.85&&o.z<.85&&range(o,this)<1.65){
          if(this.spin>0)this.hit(o,99)
          else {this.hurt();o.dead=true}
        }
      }else if(o.type==='danger'){
        o.z+=o.speed*dt;o.x+=o.vx*dt;o.y+=o.vy*dt
        const d=range(o,this)
        if(this.spin>0&&d<4.4&&Math.abs(o.z)<6){
          o.dead=true;this.reward(55,o);this.send('reflect',o)
          let aim=this.boss||this.target(o)||this.target()
          if(aim&&!aim.dead)this.add('shot',o.x,o.y,o.z,{aim,power:this.has(2)?8:4})
        }else if(d<.91&&Math.abs(o.z)<.63){o.dead=true;this.hurt()}
        else if(!o.near&&o.z>0&&d<1.85){o.near=true;this.reward(35,o);this.cool=Math.max(0,this.cool-.45)}
      }else if(o.type==='shot'){
        const a=o.aim
        if(a.dead){o.dead=true;continue}
        const ratio=Math.min(1,dt*92/Math.max(.01,o.z-a.z))
        o.z-=dt*92;o.x+=(a.x-o.x)*ratio;o.y+=(a.y-o.y)*ratio
        if(o.z<=a.z+(a.big?3:.4)){
          o.dead=true;this.hit(a,o.power||1)
          if(this.has(5))for(const b of this.objects)if(b.hp>0&&b!==a&&range(a,b)<5&&Math.abs(a.z-b.z)<8)this.hit(b,2)
        }
      }
      if(o.z>4)o.dead=true
    }
    this.objects=this.objects.filter(o=>!o.dead)
  }
}
