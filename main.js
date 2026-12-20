import {world} from './world.js'
import {Flight,levels,upgrades,limit,seedForDay,challengeHash,readChallenge} from './flight.js'
import {mute,sound} from './audio.js'
const $=id=>document.getElementById(id)
const text=(id,s)=>{if($(id).textContent!==s)$(id).textContent=s}
const visible=(id,v)=>{$(id).hidden=!v}
const position=(node,[x,y])=>{node.style.left=x+'px';node.style.top=y+'px'}
function save(key,value){try{localStorage.setItem('skybreak.'+key,value)}catch{}}
function read(key){try{return Number(localStorage.getItem('skybreak.'+key))||0}catch{return 0}}
let view
try{
  view=world($('sky'))
}catch(e){
  text('loading','无法启动 3D 画面，请使用支持 WebGL 2 的浏览器并打开硬件加速。')
  throw e
}
let g=null,paused=false,tx=0,ty=0,keys=new Set(),drag=null,seed,day,quiet=!!read('mute'),notice=0,damage=0
const paints=[['烈焰红',0xe93726],['海岛蓝',0x137fd5],['薄荷绿',0x00ae84],['琥珀黄',0xff9b12]]
let skin=Math.abs(Math.trunc(read('paint'))%paints.length)||0
function paint(){
  const [name,color]=paints[skin]
  view.skin(color);$('paint').querySelector('i').style.background='#'+color.toString(16).padStart(6,'0')
  $('paint').querySelector('span').textContent=name
  save('paint',skin)
}
paint()
$('paint').onclick=()=>{skin=(skin+1)%paints.length;paint()}
function volume(){
  mute(quiet);save('mute',+quiet)
  $('audio').querySelector('use').setAttribute('href',quiet?'#silent':'#sound')
  $('audio').setAttribute('aria-label',quiet?'开启声音':'静音')
}
volume()
$('audio').onclick=()=>{quiet=!quiet;volume();if(!quiet&&g&&!paused&&g.state==='fly')sound(g.boss?'boss':'start')}
function clear(){keys.clear();drag=null}
let rival=null,warning='',warningUntil=0
function overlay(open){
  visible('shade',open)
  for(const id of ['home','tools','hud'])$(id).inert=open
}
function close(){overlay(false);clear();document.activeElement.blur()}
function leaveInvitation(){
  if(readChallenge(location.hash)){
    try{history.replaceState(null,'',location.href.split('#')[0])}catch{}
  }
  rival=null
  close()
}
function menu(){
  if(g)leaveInvitation()
  else close()
  sound('pause');g=null;paused=false
  visible('home',true);visible('hud',false);visible('guide',true);visible('stop',false)
  visible('flash',false);text('best',read('best').toLocaleString())
}
function modal(label,heading,html,actions,pick=false){
  clear()
  text('label',label);text('heading',heading);$('content').innerHTML=html
  $('actions').className=pick?'pick':''
  $('actions').replaceChildren()
  for(const [s,onclick,theme] of actions){
    const btn=document.createElement('button')
    btn.className=theme||'primary';btn.innerHTML=s;btn.onclick=onclick
    $('actions').append(btn)
  }
  overlay(true);$('panel').scrollTop=0;$('actions').firstChild.focus({preventScroll:true})
}
function invitation(){
  const invite=readChallenge(location.hash)
  if(!invite||g)return
  const mode=invite.daily?'每日航线 · '+invite.seed:'普通航线'
  modal('SKYBREAK  /  VS','同航线挑战',
    mode+'<br>试试能否超过 <b class="points">'+invite.score.toLocaleString()+' 分</b>'+
    '<p>拖动或按方向键穿环，对准敌机自动开火。红弹靠近时点翻滚或按空格反击。</p>',
    [['接受挑战',()=>play(invite.daily,false,invite)],['返回机库',leaveInvitation,'dark']])
}
function play(daily=false,replay=false,invite=null){
  close()
  if(!replay){
    seed=invite?.seed??(daily?seedForDay():Math.floor(Math.random()*4294967296))
    day=daily?seed:null
    rival=invite?.score??null
  }
  tx=ty=debt=warningUntil=0;paused=false;damage=0
  visible('rival',rival!==null)
  if(rival!==null)text('rival','目标 '+rival.toLocaleString())
  visible('home',false);visible('hud',true);visible('guide',false);visible('stop',true)
  document.querySelectorAll('.float').forEach(el=>el.remove())
  g=new Flight(seed,daily,signal)
  sound('start')
}
function pause(){
  if(!g||paused||g.state!=='fly')return
  paused=true;sound('pause')
  modal('PAUSE','飞行暂停','拖动或用方向键移动，空格翻滚反击。'+(g.powers.length?'<p>装备 · '+g.powers.map(p=>upgrades[p][0]).join(' / ')+'</p>':''),
    [['继续飞行',resume],['返回机库',menu,'dark']])
}
function resume(){
  close();paused=false;sound('start');if(g?.boss)sound('boss')
}
async function copyLink(){
  const btn=$('share')
  const url=(location.protocol==='https:'?location.origin+location.pathname:'https://jianli.saiguo.kdns.fr/skybreak/')+
    challengeHash(seed,g.daily,g.score)
  try{
    await navigator.clipboard.writeText(url)
    btn.textContent='已复制，可发给朋友'
  }catch{
    if(!btn.isConnected)return
    const field=document.createElement('input')
    field.id='link';field.readOnly=true;field.value=url
    field.setAttribute('aria-label','手动复制挑战链接')
    field.onfocus=()=>field.select()
    btn.replaceWith('请手动复制挑战链接',field)
    field.focus();field.select()
  }
}
function finish(won){
  const key=g.daily?'daily.'+day:'best',best=read(key)
  const score=g.score
  save(key,Math.max(score,best));save('best',Math.max(score,read('best')))
  const gap=score-rival
  const title=rival===null?(won?'制霸云海！':'战机坠落'):
    gap>0?'挑战成功！':gap===0?'同航线平分！':'差一点！'
  const duel=rival===null?'':'<div class="duel">'+(gap===0?'再飞一次，打破平局':
    gap>0?'领先 '+gap.toLocaleString()+' 分':'相差 '+(-gap).toLocaleString()+' 分，再试一次！')+'</div>'
  const result=rival===null?(won?'VICTORY':'GAME OVER'):(won?'VS · CLEAR':'VS')
  modal((g.daily?'DAILY · '+day:'STAGE 0'+(g.stage+1))+'  /  '+result,title,
  '<b class="points">'+score.toLocaleString()+' 分</b><br>'+(score>best?'刷新纪录！':'最高分 '+best.toLocaleString())+duel+
  '<div class="stats">穿环 '+g.rings+'　击落 '+g.kills+'　最高连击 '+g.best+'</div>'+
  (won||duel?'':'<p>试试在红色炮弹接近时翻滚，把它反弹回去。</p>')+
  '<div class="shareLine"><button id="share" aria-live="polite">复制挑战链接</button></div>',
  [['再飞一次',()=>play(g.daily,true)],['返回机库',menu,'dark']])
  $('share').onclick=copyLink
}
function popup(s){text('popup',s);notice=2}
function signal(kind,o){
  switch(kind){
    case 'level':popup('0'+(o+1)+'  /  '+levels[o]);break
    case 'boss':popup(['铁翼号','烈日号','暗星号'][g.stage]+' 来袭');sound('boss');break
    case 'charge':{
      const [x,y]=o.charge[0]
      warning=o.charge.length===12?'环形弹幕，留在中心':Math.abs(x)>Math.abs(y)?'上下闪避，或翻滚反击':'左右闪避，或翻滚反击'
      warningUntil=g.t+1.35
      sound('charge',o.charge.length)
      break
    }
    case 'points':{
      const el=document.createElement('div')
      el.className='float';el.textContent='+'+o.gain
      position(el,view.project(o.x+.4,o.y+.6,o.z));$('hud').append(el)
      el.onanimationend=()=>el.remove()
      break
    }
    case 'ring':sound('ring',g.combo);view.burst(o,24,o.special?0x3ffff2:0xffc51b);break
    case 'roll':sound('roll');break
    case 'reflect':view.burst(o,18,0x3ffff2);sound('ring',6);break
    case 'hurt':damage=.26;view.shake();sound('hurt');break
    case 'hit':view.burst({...o,z:o.z+(o.big?4:1)},5,0xffbc11);break
    case 'boom':view.burst(o,o.big?220:38,0xff7612,o.big?4:1.65);sound('boom');if(o.big){view.shake();popup('空域肃清！')};break
    case 'pick':
      sound('pause');sound('upgrade')
      modal('UPGRADE  /  0'+(g.stage+1),'选择一项改装','进入下一片空域前，恢复 1 格耐久。',
        o.map(i=>['<b>'+upgrades[i][2]+'</b><span>'+upgrades[i][0]+'</span><small>'+upgrades[i][1]+'</small>',()=>{
          close();g.pick(i);sound('start');sound('upgrade')
        },'choice']),true)
      break
    case 'win':case 'lose':sound('pause');sound(kind);finish(kind==='win');break
    case 'shot':sound('shot')
  }
}
$('start').onclick=()=>play()
$('challenge').onclick=()=>modal('DAILY  /  '+seedForDay(),'每日挑战',
 '每天一条固定航线，旗舰耐久提升 13%。<br>可重复挑战，按 UTC 零点更新。<br><br>本机今日最高分　<b>'+read('daily.'+seedForDay())+'</b>',
 [['开始挑战',()=>play(true)],['返回',close,'dark']])
$('guide').onclick=()=>modal('PILOT MANUAL','飞行手册',
 '<p><b>驾驶</b>　按方向键、WASD 或拖动画面。把白色准星移向敌机，锁定后自动射击。</p>'+
 '<p><b>穿环</b>　连续穿过金环能加分和加速射击，蓝环还能修复机身。漏环或受伤会中断连击。</p>'+
 '<p><b>反击</b>　按空格或点翻滚，挡下附近的红色炮弹并反弹。穿环能缩短冷却。</p>'+
 '<p><b>通关</b>　击毁飞艇，选择改装，夺回三片空域。按 Esc 或 P 暂停。</p>',[['明白了',close]])
$('stop').onclick=pause
$('dodge').onpointerdown=e=>{e.preventDefault();if(!paused)g?.roll()}
$('dodge').onclick=e=>{if(!e.detail&&!paused)g?.roll()}
addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return
  if(e.code==='Escape'||e.code==='KeyP'){
    if(e.repeat)return
    if(!g)leaveInvitation();else if(paused)resume();else pause()
    return
  }
  if(!$('shade').hidden)return
  if(!g){
    if((e.code==='Enter'||e.code==='Space')&&e.target===document.body){e.preventDefault();play()}
    return
  }
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)g.roll()}
  else if(/^(Arrow|Key[WASD])/.test(e.code)){e.preventDefault();keys.add(e.code)}
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
const sky=$('sky')
sky.onpointerdown=e=>{
  if(!g||paused||g.state!=='fly'||drag)return
  sky.setPointerCapture(e.pointerId)
  drag={x:e.clientX,y:e.clientY,id:e.pointerId}
}
sky.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return
  tx=limit(tx+(e.clientX-drag.x)*22/Math.min(innerWidth,innerHeight*1.6),7.6)
  ty=limit(ty-(e.clientY-drag.y)*15/Math.min(innerHeight,innerWidth*1.2),3.8)
  drag.x=e.clientX;drag.y=e.clientY
}
sky.onlostpointercapture=e=>{if(e.pointerId===drag?.id)drag=null}
function hud(dt){
  text('score',String(g.score).padStart(6,'0'))
  if(rival!==null){
    const diff=g.score-rival
    $('rival').classList.toggle('ahead',diff>0)
    text('rival',diff>0?'领先 '+diff.toLocaleString():diff===0?'已追平！':'目标 '+rival.toLocaleString())
  }
  const health=g.hp+'/'+g.maxHp
  if($('hearts').dataset.hp!==health){
    $('hearts').dataset.hp=health
    $('hearts').innerHTML='<i></i>'.repeat(g.hp)+'<i class="empty"></i>'.repeat(g.maxHp-g.hp)
  }
  text('level',g.boss?['铁翼号','烈日号','暗星号'][g.stage]+'  ·  '+Math.max(0,Math.ceil(g.boss.hp/g.boss.max*100))+'%':(g.daily?'每日 · ':'')+'0'+(g.stage+1)+' / '+levels[g.stage])
  const bar=$('bar').firstChild
  bar.style.width=(g.boss?Math.max(0,g.boss.hp/g.boss.max):Math.min(1,g.elapsed/32))*100+'%'
  bar.style.background=g.boss?'#ff6241':''
  text('combo',g.combo>1?'×'+g.combo+' COMBO':'')
  visible('popup',notice>0);notice-=dt
  visible('flash',damage>0);damage-=dt
  text('bonus',g.boost>0?'火力增强  '+g.boost.toFixed(1)+'s':'')
  const hint=g.t<5?'拖动或按方向键，穿过金环':g.t<9?'对准敌机自动射击':g.t<14?'红弹靠近时，翻滚反击！':
    g.boss&&!g.boss.dead?(g.t<warningUntil?warning:g.boss.age<2?'看炮口亮光，预判弹幕':''):''
  visible('hint',!!hint);text('hint',hint)
  $('dodge').classList.toggle('busy',g.cool>0)
  $('dodge').lastChild.textContent=g.cool>0?g.cool.toFixed(1):'翻滚'
  const hoop=g.objects.find(o=>o.type==='ring')
  position($('marker'),view.project(g.x,g.y,hoop?hoop.z:-24))
  $('marker').classList.toggle('aligned',!!hoop&&Math.hypot(g.x-hoop.x,g.y-hoop.y)<(g.has(1)?3.25:2.17))
  visible('lock',g.aim&&!g.aim.dead)
  if(g.aim)position($('lock'),view.project(g.aim.x,g.aim.y,g.aim.z))
}
const down=(a,b)=>keys.has(a)||keys.has(b)
let last=performance.now(),debt=0
function animate(now){
  const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now
  if(!paused&&(!g||['fly','clear'].includes(g.state))){
    if(g){
      debt+=dt
      while(debt>=1/90){
        tx=limit(tx+(down('KeyD','ArrowRight')-down('KeyA','ArrowLeft'))*12/90,7.6)
        ty=limit(ty+(down('KeyW','ArrowUp')-down('KeyS','ArrowDown'))*9/90,3.8)
        g.tick(1/90,tx,ty);debt-=1/90
      }
    }
    if(!g||g.state==='fly'||g.state==='clear'){
      view.draw(g,dt)
      if(g)hud(dt)
    }
  }
  requestAnimationFrame(animate)
}
if(matchMedia('(pointer:coarse),(max-width:760px)').matches)$('instructions').innerHTML='<span>拖动飞行</span><span>轻点翻滚反击</span>'
menu();animate(last);visible('loading',false)
invitation()
addEventListener('hashchange',()=>{if(!g){close();invitation()}})
