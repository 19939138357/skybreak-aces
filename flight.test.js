import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Flight, seedForDay, levels, upgrades, challengeHash, readChallenge } from './flight.js'

const dt = 1 / 90 // Same fixed simulation step as the browser.
function step(g, frames = 1, x = 0, y = 0) {
  for (let i = 0; i < frames; i++) g.tick(dt, x, y)
}

// Short collision scenarios with no unrelated waves or rings.
function arena() {
  const g = new Flight(7, false)
  g.nextRing = g.nextWave = Infinity
  g.safe = 0
  return g
}
function danger(g, x = 0, z = -.1) {
  return g.add('danger', x, 0, z, { speed: 15, vx: 0, vy: 0 })
}
function enemy(g, x, z) {
  return g.add('enemy', x, 0, z, {
    x0: x, y0: -1.45, phase: 0, speed: 0, hp: 10, fireAt: Infinity
  })
}

test('daily route changes at UTC midnight and replays the same encounters', () => {
  const before = seedForDay(new Date('2026-12-20T07:59:59+08:00'))
  const after = seedForDay(new Date('2026-12-20T08:00:00+08:00'))
  assert.equal(before, 20261219)
  assert.equal(after, 20261220)
  function route(seed) {
    const g = new Flight(seed, true)
    step(g, 90 * 5)
    return g.objects.filter(o => o.type === 'ring' || o.type === 'enemy')
  }
  assert.deepEqual(route(after), route(after))
  assert.notDeepEqual(route(before), route(after))
})

test('challenge links preserve the route, mode and target even after UTC midnight', () => {
  for(const [seed,daily,score] of [[0,false,0],[4294967295,false,9999999],[20240229,true,90765]]){
    const invite=readChallenge(challengeHash(seed,daily,score))
    assert.deepEqual(invite,{seed,daily,score})
    const a=new Flight(seed,daily),b=new Flight(invite.seed,invite.daily)
    step(a,990,1,2);step(b,990,1,2)
    assert.deepEqual(b.objects,a.objects)
    assert.equal(b.score,a.score)
  }
})

test('invalid dates, overflow, non-numbers and unknown invite versions are ignored', () => {
  for(const hash of ['','#vs=1-d-20230229-22','#vs=1-d-20261325-1','#vs=1-d-1-0',
    '#vs=1-n-4294967296-0','#vs=1-n-12-10000000','#vs=1-n-0--1','#vs=1-d-20261220-<img>',
    '#vs=1-n-01-2','#vs=2-n-3-4','#vs=1-x-4-1','#vs=1-n-42-2.5','#vs=1-n-0-22&x=1']){
    assert.equal(readChallenge(hash),null)
  }
})

test('ring streaks multiply points up to 5x, misses break the streak, blue rings repair', () => {
  const g = arena()
  function cross(x = 0, special = false) {
    const score = g.score
    g.add('ring', x, 0, -.1, { special })
    step(g)
    return g.score - score
  }
  g.hp = 3
  g.cool = 2
  assert.equal(cross(), 100)
  assert.equal(g.hp, 3)
  assert.ok(g.cool > 0 && g.cool < 1)
  assert.ok(g.boost > 0)
  for (let i = 0; i < 3; i++) cross()
  assert.equal(cross(0, true), 450)
  assert.equal(g.hp, 4)
  for (let i = 0; i < 39; i++) cross()
  assert.equal(cross(), 500)
  assert.equal(cross(6), 0)
  assert.deepEqual([g.combo, g.best, g.rings], [0, 45, 45])
  assert.equal(cross(), 100)
  assert.equal(cross(3), 0)
  g.powers = [1]
  assert.equal(cross(3), 100)
  assert.equal(g.hp, g.maxHp)
  cross(0, true)
  assert.equal(g.hp, g.maxHp)
})

test('a close dodge rewards once, while a hit clears the streak and grants temporary immunity', () => {
  const g = arena()
  g.cool = 2
  danger(g, 1.5)
  step(g, 12)
  assert.deepEqual([g.score, g.combo, g.hp], [35, 1, 5])
  assert.ok(g.cool < 1.5)
  g.boost = 1
  danger(g)
  danger(g)
  step(g)
  assert.deepEqual([g.hp, g.combo, g.boost], [4, 0, 0])
  step(g, 150)
  danger(g)
  step(g)
  assert.equal(g.hp, 3)
})

test('roll reflects a projectile, turbo doubles damage and halves the cooldown', () => {
  for (const turbo of [false, true]) {
    const g = arena()
    if (turbo) g.powers = [2]
    g.fire = 5 // Isolate the reflected shot from automatic gunfire.
    const target = enemy(g, 0, -18)
    danger(g, 0, -3)
    assert.equal(g.roll(), true)
    assert.equal(g.cool, turbo ? 1.55 : 3.1)
    assert.equal(g.roll(), false)
    step(g, 25)
    assert.equal(g.hp, 5)
    assert.equal(g.score, 55)
    assert.equal(target.hp, turbo ? 2 : 6)
    step(g, 120)
    assert.equal(g.roll(), turbo)
  }
})

test('radar locks distant targets, twin guns fire twice and explosive rounds splash nearby enemies', () => {
  const g = arena()
  const target = enemy(g, 4.5, -5)
  const nearby = enemy(g, 6, -5)
  const far = enemy(g, -6, -5)
  assert.equal(g.target(), null)
  g.powers = [0, 4, 5]
  step(g)
  assert.equal(g.aim, target)
  assert.equal(g.objects.filter(o => o.type === 'shot').length, 2)
  assert.ok(g.fire < .19)
  step(g, 5)
  assert.deepEqual([target.hp, nearby.hp, far.hp], [8, 6, 10])
})

test('only a valid offer advances the stage, armor heals and cannot be selected twice', () => {
  const g = arena()
  g.hp = 1
  g.state = 'pick'
  g.offers = [0, 1, 3]
  g.pick(4)
  assert.equal(g.state, 'pick')
  assert.deepEqual(g.powers, [])
  g.pick(3)
  g.pick(3)
  assert.deepEqual(g.powers, [3])
  assert.deepEqual([g.stage, g.hp, g.maxHp], [1, 7, 7])
  assert.equal(g.state, 'fly')
})

test('defeat is emitted once and freezes the simulation', () => {
  const events = []
  const g = new Flight(72, false, kind => events.push(kind))
  for (let i = 0; i < 90 * 100 && g.state === 'fly'; i++) step(g)
  assert.equal(g.state, 'lose')
  assert.equal(g.hp, 0)
  const end = [g.t, g.score, g.distance]
  step(g, 90)
  assert.equal(g.roll(), false)
  assert.deepEqual([g.t, g.score, g.distance], end)
  assert.equal(events.filter(kind => kind === 'lose').length, 1)
})

for (const daily of [false, true]) {
  test((daily ? 'daily' : 'standard') + ' campaign is winnable using only steering, rolls and offered upgrades', () => {
    const events = [], bossHealth = []
    const g = new Flight(20261220, daily, kind => {
      if (['level', 'boss', 'pick', 'win', 'lose'].includes(kind)) events.push(kind)
      if (kind === 'boss') bossHealth.push(g.boss.max)
    })
    // Follow each approaching ring, then chase the flagship and parry incoming fire.
    for (let i = 0; i < 90 * 240 && !['win', 'lose'].includes(g.state); i++) {
      if (g.state === 'pick') {
        assert.equal(new Set(g.offers).size, 3)
        assert.ok(g.offers.every(k => upgrades[k] && !g.has(k)))
        const oldHp = g.hp
        const choice = [0, 2, 1, 4, 3, 5].find(k => g.offers.includes(k))
        g.pick(choice)
        assert.equal(g.hp, choice === 3 ? g.maxHp : Math.min(g.maxHp, oldHp + 1))
      }
      const target = g.boss || g.objects.find(o => o.type === 'ring') || g.aim
      if (g.objects.some(o => o.type === 'danger' && o.z > -5 && o.z < 0 &&
        Math.hypot(o.x - g.x, o.y - g.y) < 4)) g.roll()
      g.tick(dt, target?.x ?? 0, target?.y ?? 0)
    }
    assert.equal(g.state, 'win')
    assert.equal(g.stage, levels.length - 1)
    assert.equal(g.powers.length, 2)
    assert.deepEqual(bossHealth, daily ? [50, 88, 125] : [44, 77, 110])
    assert.ok(g.score > 0 && g.rings > 0 && g.kills >= 3)
    assert.equal(g.objects.length, 0)
    step(g, 90)
    assert.equal(g.roll(), false)
    assert.deepEqual(events, ['level','boss','pick','level','boss','pick','level','boss','win'])
  })
}

test('each flagship warns once per volley and its preview matches the incoming fire', () => {
  for(let stage=0;stage<3;stage++){
    const cues=[],bursts=[]
    const g=new Flight(99,false,(type,o)=>{
      if(type==='charge')cues.push({age:o.age,points:o.charge})
      if(type==='volley')bursts.push({age:o.age,x:o.x,y:o.y,z:o.z+4})
    })
    g.stage=stage;g.elapsed=32;g.safe=20
    g.nextRing=g.nextWave=Infinity
    for(let i=0;i<600&&bursts.length<2;i++){
      const count=bursts.length
      step(g)
      if(bursts.length===count)continue
      assert.equal(cues.length,bursts.length)
      const shot=bursts.at(-1),cue=cues.at(-1)
      assert.ok(shot.age-cue.age>=.53&&shot.age-cue.age<.57)
      assert.equal(g.boss.charge,null)
      const bullets=g.objects.filter(o=>o.type==='danger'&&o.age<=dt)
      assert.equal(bullets.length,cue.points.length)
      const duration=-shot.z/bullets[0].speed
      for(const [i,o] of bullets.entries()){
        const [x,y]=cue.points[i]
        assert.ok(Math.hypot(shot.x+o.vx*duration-x,shot.y+o.vy*duration-y)<.1)
      }
    }
    assert.deepEqual(cues.map(c=>c.points.length),[[3,3],[5,5],[7,12]][stage])
    if(stage===1)assert.ok(cues[1].points.every(([,y])=>y===0))
    if(stage===2)assert.ok(cues[1].points.every(([x,y])=>Math.abs(Math.hypot(x/4,y/3)-1)<1e-6))
  }
})
