// A little airborne orchestra. Notes are MIDI pitches, time is AudioContext time.
let ctx, master, wind, band, timer, cursor, step, combat=false, muted=false
const hz=n=>440*2**((n-69)/12)

function activate(){
  const Audio=window.AudioContext||window.webkitAudioContext
  if(!Audio)return false
  if(!ctx){
    try{ctx=new Audio()}catch{return false}
    master=ctx.createGain()
    master.gain.value=.8
    master.connect(ctx.destination)
    wind=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
    const a=wind.getChannelData(0)
    for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
  }
  if(ctx.state!=='running')ctx.resume().catch(()=>{})
  return true
}

function envelope(node,bus,t,span,peak,attack){
  const out=ctx.createGain()
  out.gain.setValueAtTime(0,t)
  out.gain.linearRampToValueAtTime(peak,t+attack)
  out.gain.exponentialRampToValueAtTime(.0001,t+span)
  node.connect(out)
  out.connect(bus)
}
function note(t,f,len,level,type='sine',end=f,bus=master,attack=.009){
  const o=ctx.createOscillator()
  o.type=type
  o.frequency.setValueAtTime(f,t)
  if(end!==f)o.frequency.exponentialRampToValueAtTime(end,t+len)
  envelope(o,bus,t,len,level,attack)
  o.start(t)
  o.stop(t+len+.01)
}
function air(t,f,end,len,level,bus=master,attack=.004){
  const o=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
  o.buffer=wind
  filter.type='bandpass'
  filter.Q.value=.72
  filter.frequency.setValueAtTime(f,t)
  filter.frequency.exponentialRampToValueAtTime(end,t+len)
  o.connect(filter)
  envelope(filter,bus,t,len,level,attack)
  o.start(t)
  o.stop(t+len+.01)
}
function pluck(t,pitch,len,level,bus=master){
  const f=hz(pitch)
  note(t,f,len,level,'triangle',f,bus,.012)
  note(t,f*2.003,len*.48,level*.26,'sine',f*2,bus)
}

// Bass, close chord and an eight-beat melody. The second pass lifts the
// answering phrase an octave. The airship switches to a faster minor ostinato.
const sky=[
  [38,[54,57,62],[69,0,74,78,76,0,74,0]],
  [33,[52,57,61],[73,0,69,0,64,0,69,73]],
  [35,[54,59,62],[74,0,0,71,78,0,76,74]],
  [31,[55,59,62],[71,0,69,0,67,0,0,0]],
  [38,[54,57,62],[66,69,74,0,78,0,81,0]],
  [42,[57,61,66],[80,0,76,0,73,0,69,0]],
  [31,[55,59,62],[71,0,74,79,78,0,74,0]],
  [33,[52,57,61],[76,0,73,0,69,0,0,64]]
]
const iron=[
  [35,[54,59,62],[71,71,0,78,0,74,73,0]],
  [31,[55,59,62],[71,0,67,71,74,0,78,0]],
  [28,[52,55,59],[76,76,0,71,0,67,71,0]],
  [30,[54,58,61],[70,0,73,0,78,0,70,73]]
]
function beat(t,i){
  const bar=Math.floor(i/8),k=i%8,score=combat?iron:sky
  const [bass,chord,melody]=score[bar%score.length]
  if(!combat&&k%2)t+=.018
  if(k===0||k===4||combat&&k%2===0)
    note(t,146,.195,.127,'sine',39,band,.003)
  if(k===2||k===6)air(t,2450,900,.178,.087,band)
  if(k%2)air(t,8300,5400,.084,.039,band)
  if(k===0||k===4||k===7||combat)
    pluck(t,bass+([4,6].includes(k)?7:k%2?12:0),combat ? .315 : .54,.131,band)
  if(k===1||k===5||k===3&&bar%2){
    chord.forEach((p,j)=>pluck(t+j*.011,p,.24,.043,band))
  }
  if(melody[k]){
    const p=melody[k]+(!combat&&bar%16>=8&&bar%2&&melody[k]<74?12:0)
    pluck(t,p,melody[k+1] ? .345 : .659,.081,band)
    pluck(t+.182,p,.35,.014,band)
    if(combat||bar%16>=8)pluck(t,p-12,.357,.026,band)
  }
}
function schedule(){
  const now=ctx.currentTime
  if(cursor<now)cursor=now+.012
  while(cursor<now+.16){
    beat(cursor,step++)
    cursor+=combat?30/144:.25
  }
}
function stopBand(){
  clearInterval(timer)
  if(!band)return
  const old=band
  band=null
  old.gain.setTargetAtTime(0,ctx.currentTime,.018)
  setTimeout(()=>old.disconnect(),160)
}
function music(fight){
  if(band&&fight===combat)return
  stopBand()
  combat=fight
  band=ctx.createGain()
  band.gain.value=1.09
  band.connect(master)
  step=0
  cursor=ctx.currentTime+.026
  schedule()
  timer=setInterval(schedule,55)
}

export function mute(value){
  muted=value
  if(muted)stopBand()
  if(master)master.gain.setTargetAtTime(muted?0:.8,ctx.currentTime,.012)
}

const chimes=[74,76,78,81,83,86,88,90]
let lastRing=-1,lastBoom=-1,lastShot=-1
export function sound(name,n=0){
  if(name==='pause'){stopBand();return}
  if(muted)return
  if(name==='start'||name==='boss'){
    if(activate())music(name==='boss')
    return
  }
  if(!ctx)return
  const t=ctx.currentTime
  switch(name){
    case 'charge':{
      const pitch=n===12?71:n===5?66:62
      note(t,hz(pitch),.35,.064,'triangle',hz(pitch+12),master,.11)
      pluck(t+.28,pitch+7,.19,.055)
      break
    }
    case 'shot':
      if(t-lastShot<.076)return
      lastShot=t
      note(t,449,.098,.038,'triangle',98)
      air(t,2400,900,.054,.047)
      break
    case 'ring':{
      if(t-lastRing<.065)return
      lastRing=t
      const p=chimes[Math.min(7,Math.max(0,(n|0)-1))]
      pluck(t,p,.32,.123)
      pluck(t+.071,p+7,.54,.083)
      break
    }
    case 'hurt':
      air(t,3190,242,.393,.32)
      note(t,246,.394,.142,'triangle',54)
      note(t+.097,138,.353,.063,'sawtooth',46)
      break
    case 'boom':
      if(t-lastBoom<.049)return
      lastBoom=t
      air(t,1060,94,.47,.301)
      note(t,135,.39,.221,'sine',36)
      break
    case 'roll':
      air(t,250,3100,.671,.157,master,.206)
      air(t+.174,3858,217,.663,.124,master,.128)
      note(t,230,.511,.054,'sine',1107,master,.117)
      break
    case 'upgrade':
      ;[66,69,74,78].forEach((p,i)=>pluck(t+i*.076,p,.55,.099))
      break
    case 'win':
      ;[62,66,69,74,0,73,74,78,81,86].forEach((p,i)=>{
        if(p)pluck(t+i*.117,p,i<7?.48:1.3,.143)
      })
      break
    case 'lose':
      ;[69,66,62,59,54].forEach((p,i)=>pluck(t+i*.152,p,.89,.138))
      break
  }
}
