const canvas=document.querySelector('canvas'), g=canvas.getContext('2d')
const panel=document.querySelector('section'), button=document.querySelector('button')
const story=document.querySelector('#story')
const intro=story.textContent
const mint='#65ffe5', pink='#ff477f', gold='#ffd373', white='#e7faff'
const blocks=[]
for(let y=160;y<1600;y+=450){
  for(let x=170;x<2300;x+=560) blocks.push([x,y,350,270])
}
const districts=[
  {name:'Central',exit:[1185,75],walls:[],bolts:[
    [610,525,'The conductor remembers one passenger. You.'],
    [2280,1400,'The windows showed tomorrow’s skyline.'],
    [107,1590,'Your ticket was punched thirty years from now.']
  ]},
  {name:'Freight Yard',exit:[95,970],walls:[[1080,720,210,55],[1640,1180,210,55]],bolts:[
    [1740,525,'Freight log: one time capsule.'],
    [105,80,'Inside is a map of the city before it vanished.'],
    [630,1705,'The map shows a station under the river.'],
    [2290,970,'A signal comes from the flooded platform.']
  ]},
  {name:'Floodline',exit:[2280,80],walls:[[520,280,210,55],[1080,1170,210,55],[1640,740,210,55]],bolts:[
    [625,1420,'The train is running backwards.'],
    [95,520,'You hear your own voice calling from the train.'],
    [1740,80,'The conductor hands you a second ticket.'],
    [2295,1710,'Your name is printed on both tickets.'],
    [1190,520,'The doors open for the last time.']
  ]}
]
const weapons=['Pistol','Rapid rifle','Triple shot']
const buildingCount=blocks.length
let level=0,gate,district,pickups,checkpoint,notice,noticeTime
function advance(){
  if(level===districts.length-1){
    finish(true)
    return
  }
  gameEvent('cleared')
  showRecord(true)
  checkpoint={score,gun:player.gun,boost:player.boost,maxHp:player.maxHp}
  level++
  reset()
  mode='playing'
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function blocked(x,y,r){
  return x<r||y<r||x>2400-r||y>1800-r||blocks.some(([a,b,w,h])=>
    x>a-r&&x<a+w+r&&y>b-r&&y<b+h+r)
}
let score=0
const profile=document.querySelector('#profile')
const playerName=document.querySelector('#playerName')
const record=document.querySelector('#record')
const bestScores=new Map()
function showRecord(save=false){
  const name=playerName.value
  const key='rift.best.'+name
  let best=bestScores.get(name)||0
  let persistent=true
  try{
    const previous=Number(localStorage.getItem(key))
    if(Number.isSafeInteger(previous))best=Math.max(best,previous)
    if(save&&score>best)localStorage.setItem(key,String(score))
  }catch{
    persistent=false
  }
  if(save)best=Math.max(best,score)
  bestScores.set(name,best)
  const current=mode==='ready'?'':name+' · '+score+' pts · '
  record.textContent=current+'Best '+(persistent?'on this browser':'this session')+': '+best
}
playerName.onchange=()=>showRecord()
const share=document.querySelector('#share')
const telegram=window.Telegram?.WebApp
const mobile=matchMedia('(pointer: coarse)').matches||navigator.maxTouchPoints>0||
  ['android','android_x','ios'].includes(telegram?.platform)
if(telegram?.initData){
  telegram.ready()
  telegram.expand()
  if(telegram.isVersionAtLeast('7.7'))telegram.disableVerticalSwipes()
  telegram.onEvent('deactivated',pause)
  share.onclick=event=>{
    event.preventDefault()
    telegram.openTelegramLink(share.href)
  }
}
const sessionKey=new URLSearchParams(location.hash.slice(1)).get('alerts')
if(sessionKey)history.replaceState(null,'',location.pathname+location.search)
function gameEvent(event){
  const link=location.protocol==='https:'?location.origin+location.pathname:'https://rift-neon-district.bluishpapaya6.chatgpt.site/'
  const text='Rift • '+playerName.value+' • '+score+' points • Level '+(level+1)+' of 3 • '+district.name
  share.href='https://t.me/share/url?'+new URLSearchParams({url:link,text})
  share.hidden=false
  if(!sessionKey||event==='pause')return
  fetch('/event',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({sessionKey,event,level:level+1,score}),keepalive:true
  }).catch(()=>{})
}
let boss,hazards
let player,drones,shots,seals,message,timer,mode,time=0,viewX,viewY
let cameraX,cameraY,stride,footprints,departure
let zoom=1
const heading=document.querySelector('h1')
const controls=story.nextElementSibling
let keys={},mouse={x:0,y:0,down:false}
const touch={x:0,y:0,sprint:false,fire:false}
const rewindButton=document.querySelector('#rewind')
const soundButton=document.querySelector('#sound')
let audio,soundOn=true
soundButton.onclick=()=>{
  soundOn=!soundOn
  soundButton.textContent=soundOn?'Sound on':'Sound off'
}
function effect(start,end,duration,volume=.035){
  if(!soundOn||!audio||audio.state!=='running')return
  const wave=audio.createOscillator(),gain=audio.createGain()
  const now=audio.currentTime
  wave.type='triangle'
  wave.frequency.setValueAtTime(start,now)
  wave.frequency.exponentialRampToValueAtTime(end,now+duration)
  gain.gain.setValueAtTime(volume,now)
  gain.gain.exponentialRampToValueAtTime(.0001,now+duration)
  wave.connect(gain).connect(audio.destination)
  wave.start(now)
  wave.stop(now+duration)
}
let historyFrames,echo,charges,runTime
function syncRewind(){
  rewindButton.disabled=!charges||Boolean(echo)
  rewindButton.textContent=echo?'Echo active':'Rewind ×'+charges
}
function rewind(){
  if(mode!=='playing'||!charges||echo||historyFrames.length<2)return
  const past=historyFrames[0]
  charges--
  echo={frames:historyFrames,start:runTime,index:0,point:past}
  historyFrames=[]
  player.x=cameraX=past.x
  player.y=cameraY=past.y
  player.hp=Math.max(player.hp,past.hp)
  player.immune=Math.max(player.immune,.65)
  footprints=[]
  syncRewind()
  effect(1200,55,.55,.09)
}
rewindButton.onclick=rewind
function updateMemory(dt){
  runTime+=dt
  if(!historyFrames.length||runTime-historyFrames.at(-1).t>=.03){
    historyFrames.push({x:player.x,y:player.y,hp:player.hp,t:runTime})
  }
  while(historyFrames.length>1&&historyFrames[0].t<runTime-3)historyFrames.shift()
  if(!echo)return
  const elapsed=runTime-echo.start
  if(elapsed>=3){
    echo=null
    syncRewind()
    return
  }
  const frames=echo.frames
  while(echo.index+1<frames.length&&frames[echo.index+1].t-frames[0].t<=elapsed)echo.index++
  echo.point=frames[echo.index]
}
const releasePads=[]
if(mobile){
  document.body.classList.add('mobile')
  controls.innerHTML='<b>Drag the stick</b> to move. Push to the rim to sprint.<br><b>Hold FIRE</b> to shoot. Tap <b>Rewind</b> to escape.'
  button.textContent='PLAY'
  document.querySelector('#pause').onclick=pause
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
  const stick=document.querySelector('#stick')
  const firePad=document.querySelector('#fire')
  function bindPad(element,change){
    let owner=null
    element.onpointerdown=e=>{
      if(owner!==null||mode!=='playing')return
      e.preventDefault()
      owner=e.pointerId
      element.setPointerCapture(owner)
      change(e)
    }
    element.onpointermove=e=>{if(owner===e.pointerId)change(e)}
    function release(){
      owner=null
      change(null)
    }
    releasePads.push(release)
    element.onlostpointercapture=element.onpointerup=element.onpointercancel=e=>{
      if(owner===e.pointerId)release()
    }
  }
  bindPad(stick,e=>{
    const bounds=stick.getBoundingClientRect()
    const x=e?e.clientX-bounds.left-bounds.width/2:0
    const y=e?e.clientY-bounds.top-bounds.height/2:0
    const length=Math.hypot(x,y)
    const travel=bounds.width*.32
    const ratio=Math.min(1,length/travel)
    touch.x=ratio>.14?x/length:0
    touch.y=ratio>.14?y/length:0
    touch.sprint=ratio>.85
    stick.classList.toggle('active',touch.sprint)
    stick.firstElementChild.style.transform='translate('+touch.x*ratio*travel+'px,'+touch.y*ratio*travel+'px)'
  })
  bindPad(firePad,e=>{
    touch.fire=Boolean(e)
    firePad.classList.toggle('active',touch.fire)
  })
}
function reset(){
  historyFrames=[]
  echo=null
  runTime=0
  charges=1
  syncRewind()
  score=checkpoint?.score??0
  share.hidden=true
  heading.textContent='RIFT'
  heading.style.fontSize=''
  controls.hidden=false
  story.textContent=intro
  keys={}
  player={x:1185,y:965,hp:5,sprinting:false,fire:0,immune:0,facing:-Math.PI/2}
  district=districts[level]
  blocks.length=buildingCount
  blocks.push(...district.walls)
  gate={x:district.exit[0],y:district.exit[1]}
  Object.assign(player,checkpoint||{gun:0,boost:false,maxHp:5})
  player.hp=player.maxHp
  noticeTime=0
  cameraX=player.x
  cameraY=player.y
  stride=0
  footprints=[]
  seals=district.bolts.map(([x,y,text])=>({x,y,text}))
  pickups=[]
  pickups.push({x:level===1?1460:915,y:970,kind:'Weapon'})
  boss=null
  hazards=[]
  drones=[]
  for(const y of [80,520,970,1420,1710]){
    for(const x of [310,940,1580,2100]){
      const hunter=drones.length%3===1
      const hp=(hunter?3:4)+level
      drones.push({x,y,origin:x,hp,maxHp:hp,hunter,fire:1.3,flash:0})
    }
  }
  shots=[]
  timer=0
  message=''
  mode='ready'
  showRecord()
}
reset()
function pause(){
  if(mode!=='playing')return
  releasePads.forEach(release=>release())
  mode='paused'
  gameEvent('pause')
  story.textContent=boss?'Paused. Defeat the station guard. Dodge red fire and marked zones.':seals.length?'Paused. Follow the arrow to the next bolt.':'Paused. Follow the gold arrow to board the train.'
  if(message)story.textContent+=' Last clue: '+message
  showRecord()
  panel.hidden=false
  button.textContent=mobile?'RESUME':'ENTER TO RESUME →'
  keys={}
  mouse.down=false
}
button.onclick=()=>{
  if(soundOn&&window.AudioContext){
    audio??=new AudioContext()
    audio.resume().catch(()=>{})
  }
  profile.hidden=true
  if(mode==='won'){
    level=0
    checkpoint=null
  }
  if(mode==='won'||mode==='lost')reset()
  mode='playing'
  panel.hidden=true
}
onblur=pause
onkeydown=e=>{
  if(e.target===playerName||e.target===soundButton)return
  if(e.code==='KeyE'&&!e.repeat)rewind()
  if(e.target===share&&e.code==='Enter')return
  if(e.code==='Space')e.preventDefault()
  if(e.code==='Enter')e.preventDefault()
  const restart=(mode==='won'||mode==='lost')&&e.code==='KeyR'
  const start=(mode==='ready'||mode==='paused')&&e.code==='Enter'
  if((restart||start)&&!e.repeat){
    e.preventDefault()
    button.click()
    return
  }
  keys[e.code]=true
  if(e.code==='Escape'&&!e.repeat){
    if(mode==='paused')button.click()
    else pause()
  }
}
onkeyup=e=>keys[e.code]=false
onmousemove=e=>{mouse.x=e.clientX;mouse.y=e.clientY}
canvas.onmousedown=e=>{onmousemove(e);mouse.down=e.button===0}
onmouseup=()=>mouse.down=false
function finish(won){
  releasePads.forEach(release=>release())
  mode=won?'won':'lost'
  showRecord(true)
  gameEvent(mode)
  panel.hidden=false
  mouse.down=false
  story.textContent=won?
    'The last train pulls in. Behind the glass, an older you holds up a ticket. On the back it says “This time, stay.” The doors close. The city remembers you.':
    'The patrol erased your signal. Try sprinting across its line of fire.'
  controls.hidden=true
  heading.style.fontSize='clamp(36px,6vw,95px)'
  heading.textContent=won?'MISSION COMPLETE':'SIGNAL LOST'
  button.textContent=(mobile?'':'R • ')+(won?'PLAY AGAIN':'TRY AGAIN')
}
function fire(source,angle,enemy){
  const speed=enemy?245+level*45:950
  shots.push({x:source.x,y:source.y,vx:speed*Math.cos(angle),vy:speed*Math.sin(angle),enemy,life:enemy?2.3:0.85})
}
function damage(amount){
  if(player.immune>0)return
  effect(165,35,.23,.085)
  player.hp=Math.max(0,player.hp-amount)
  player.immune=.95
}
function spawnBoss(){
  const hp=[40,68,96][level]
  boss={...gate,name:['Iron Warden','Storm Engine','The Conductor'][level],
    hp,maxHp:hp,fire:1,flash:0}
  drones.push(boss)
  player.hp=player.maxHp
  notice='Station guarded • Health restored'
  noticeTime=3
}
function attackBoss(dt){
  const range=distance(player,boss)
  if(range>620)return
  boss.fire-=dt
  const angle=Math.atan2(player.y-boss.y,player.x-boss.x)
  if(range<52)damage(1)
  if(boss.fire>0)return
  const enraged=boss.hp<=boss.maxHp/2
  const spread=level===2?12:2
  for(let i=-spread;i<=spread;i++){
    fire(boss,angle+i*(level===2?Math.PI/12:.23),true)
  }
  if(level>0||enraged){
    hazards.push({x:player.x,y:player.y,delay:.95,radius:level===2?100:75})
  }
  boss.fire=(enraged?1.08:1.58)-level*.1
}
function updateEnemies(dt){
  for(const enemy of drones){
    enemy.flash-=dt
    if(enemy===boss){
      attackBoss(dt)
      continue
    }
    const range=distance(enemy,player)
    const angle=Math.atan2(player.y-enemy.y,player.x-enemy.x)
    if(enemy.hunter){
      if(range<410){
        const step=(115+level*27)*dt
        const x=enemy.x+step*Math.cos(angle),y=enemy.y+step*Math.sin(angle)
        if(!blocked(x,enemy.y,18))enemy.x=x
        if(!blocked(enemy.x,y,18))enemy.y=y
        if(range<34)damage(1)
      }
      continue
    }
    enemy.x=enemy.origin+100*Math.sin(time*(1.1+level*.35)+enemy.origin)
    enemy.fire-=dt
    if(range<500+level*35&&enemy.fire<=0){
      fire(enemy,angle,true)
      if(level===2)fire(enemy,angle+.18,true)
      enemy.fire=1.55-level*.18
    }
  }
  hazards=hazards.filter(zone=>{
    zone.delay-=dt
    if(zone.delay>0)return true
    if(distance(player,zone)<zone.radius)damage(2)
    return false
  })
}
function clearShot(target){
  const angle=Math.atan2(target.y-player.y,target.x-player.x)
  const range=distance(player,target)
  for(let i=5;i<range;i+=8){
    if(blocked(player.x+i*Math.cos(angle),player.y+i*Math.sin(angle),2))return false
  }
  return true
}
function bossHint(){
  if(hazards.some(zone=>distance(player,zone)<zone.radius))return 'Move out of the red circle!'
  if(distance(player,boss)>=460)return 'Follow the arrow to '+boss.name
  if(!clearShot(boss))return 'Move past the wall for a clear shot'
  return mobile?'Keep moving and hold FIRE':'Keep moving and hold SPACE to fire'
}
function aim(){
  if(keys.Space||touch.fire){
    const targets=[...seals,...drones].filter(a=>distance(player,a)<460)
    targets.sort((a,b)=>distance(player,a)-distance(player,b))
    for(const target of targets){
      if(clearShot(target))return Math.atan2(target.y-player.y,target.x-player.x)
    }
  }
  if(mouse.down&&!keys.Space&&!touch.fire){
    return Math.atan2(mouse.y/zoom+viewY-player.y,mouse.x/zoom+viewX-player.x)
  }
  return player.facing
}
function update(dt){
  updateMemory(dt)
  timer-=dt
  noticeTime-=dt
  const p=player
  for(const k of ['fire','immune'])p[k]-=dt
  const dx=touch.x||Number(keys.KeyD||keys.ArrowRight||false)-Number(keys.KeyA||keys.ArrowLeft||false)
  const dy=touch.y||Number(keys.KeyS||keys.ArrowDown||false)-Number(keys.KeyW||keys.ArrowUp||false)
  if(dx||dy)p.facing=Math.atan2(dy,dx)
  p.sprinting=Boolean((touch.sprint||keys.ShiftLeft||keys.ShiftRight)&&(dx||dy))
  const sprintSpeed=p.boost ? 500 : 420
  const speed=p.sprinting ? sprintSpeed : 250
  const step=speed*dt/(Math.hypot(dx,dy)||1)
  const oldX=p.x,oldY=p.y
  if(!blocked(p.x+dx*step,p.y,15))p.x+=dx*step
  if(!blocked(p.x,p.y+dy*step,15))p.y+=dy*step
  const travel=Math.hypot(p.x-oldX,p.y-oldY)
  stride+=travel
  if(Math.floor(stride/24)!==Math.floor((stride-travel)/24)){
    footprints.push({x:p.x,y:p.y,born:time})
  }
  footprints=footprints.filter(f=>time-f.born<.48)
  const follow=1-Math.exp(-8*dt)
  cameraX+=(p.x-cameraX)*follow
  cameraY+=(p.y-cameraY)*follow
  if((mouse.down||keys.Space||touch.fire)&&p.fire<=0){
    const angle=aim()
    fire(p,angle,false)
    effect(380,72,.09)
    if(p.gun===2){
      fire(p,angle-.105,false)
      fire(p,angle+.105,false)
    }
    p.fire=[.15,.085,.115][p.gun]
  }
  updateEnemies(dt)
  shots=shots.filter(s=>{
    s.x+=s.vx*dt
    s.y+=s.vy*dt
    s.life-=dt
    if(s.life<0||blocked(s.x,s.y,2))return false
    if(s.enemy){
      if(echo&&distance(s,echo.point)<32)return false
      if(distance(s,p)>18)return true
      damage(1)
      return false
    }
    const hit=drones.find(d=>d.hp>0&&distance(s,d)<(d===boss?44:22))
    if(hit){
      hit.hp--
      if(hit.hp===0)score+=hit===boss?1000:100
      hit.flash=.06
      return false
    }
    const seal=seals.find(a=>distance(a,s)<34)
    if(!seal)return true
    const kind=['Armor','Speed','Health','Health','Health'][district.bolts.length-seals.length]
    score+=250
    charges++
    syncRewind()
    effect(470,1450,.28,.06)
    seals.splice(seals.indexOf(seal),1)
    if(!seals.length&&p.hp>0)spawnBoss()
    pickups.push({kind,pending:true})
    message=seal.text
    timer=5
    if(p.hp>0)p.hp=Math.min(p.maxHp,p.hp+1)
    return false
  })
  if(boss&&boss.hp<=0){
    effect(280,25,.8,.1)
    boss=null
    hazards=[]
    shots=shots.filter(s=>!s.enemy)
    notice='Guard defeated • Board the train'
    noticeTime=3
  }
  drones=drones.filter(d=>d.hp>0)
  pickups=pickups.filter(item=>{
    if(p.hp<=0||item.pending||distance(item,p)>48)return true
    if(item.kind==='Weapon'&&p.gun<Math.min(level+1,2)){
      p.gun++
      notice=weapons[p.gun]+' equipped'
    }else if(item.kind==='Armor'&&p.maxHp<8){
      p.maxHp++
      p.hp=p.maxHp
      notice='Armor • extra health slot'
    }else if(item.kind==='Speed'&&!p.boost){
      p.boost=true
      notice='Sprint speed increased'
    }else{
      if(p.hp===p.maxHp)return true
      p.hp=p.maxHp
      notice='Health restored'
    }
    noticeTime=2
    return false
  })
  if(p.hp<=0)finish(false)
  else if(!boss&&!seals.length&&distance(p,gate)<52){
    mode='boarding'
    departure=time
    mouse.down=false
  }
}
function rect(x,y,w,h,c){
  g.fillStyle=c
  g.fillRect(x,y,w,h)
}
function line(x,y,a,b,c,w=1){
  g.strokeStyle=c
  g.lineWidth=w
  g.beginPath()
  g.moveTo(x,y)
  g.lineTo(a,b)
  g.stroke()
}
function ring(x,y,r,c,w=2){
  g.beginPath()
  g.arc(x,y,r,0,Math.PI*2)
  g.strokeStyle=c
  g.lineWidth=w
  g.stroke()
}
function label(str,x,y,color,size=14,align='center'){
  g.textAlign=align
  g.font='bold '+size+'px monospace'
  g.fillStyle=color
  g.fillText(str,x,y)
}
function glow(c){
  g.shadowColor=c
  g.shadowBlur=c?15:0
}
function light(x,y,r,color){
  const gradient=g.createRadialGradient(x,y,0,x,y,r)
  gradient.addColorStop(0,color+'42')
  gradient.addColorStop(1,color+'00')
  rect(x-r,y-r,2*r,2*r,gradient)
}
function roof([x,y,w,h],i){
  if(x>viewX+canvas.width/zoom+150||x+w<viewX-150||y>viewY+canvas.height/zoom+150||y+h<viewY-150)return
  const type=i%4
  const color=[gold,mint,'#cb95ff','#ff8464'][type]
  g.save()
  g.translate(x,y)
  rect(10,14,w,h,'#02051594')
  const surface=g.createLinearGradient(0,0,100,205)
  surface.addColorStop(0,['#594056','#2b565e','#393766','#66414a'][type])
  surface.addColorStop(1,'#10182c')
  rect(0,0,w,h,'#080f20')
  rect(0,0,w,205,surface)
  rect(0,0,w,4,'#ffffff42')
  rect(0,0,4,205,'#ffffff22')
  rect(0,202,w,7,'#030917')
  if(type===0){
    // Hotel pool deck, with a lit rim and paired loungers.
    rect(22,20,184,138,'#cbb395')
    rect(28,26,172,126,'#0d788e')
    for(let j=0;j<38;j++){
      const offset=36+(j*37)%125+5*Math.sin(time*2+j)
      line(offset,33+j*3,offset+25,33+j*3,'#97fcff55',2)
    }
    light(110,85,89,mint)
    for(let j=0;j<6;j++){
      const left=225+j%3*34,top=24+Math.floor(j/3)*71
      rect(left+4,top+5,23,54,'#080d1a')
      rect(left,top,23,54,'#dfc4a6')
      rect(left,top+14,23,4,'#835875')
    }
  }else if(type===1){
    // Arched station skylight and descending stairs.
    const glass=g.createLinearGradient(0,16,0,115)
    glass.addColorStop(0,'#0b3547')
    glass.addColorStop(.38,'#83d4d5')
    glass.addColorStop(1,'#092035')
    rect(17,16,316,100,glass)
    for(let j=17;j<=333;j+=26)rect(j,16,5,100,'#142a3c')
    for(let j=0;j<3;j++)rect(17,34+j*33,316,2,'#173145')
    for(const left of [20,241]){
      rect(left,127,88,64,'#040c18')
      for(let j=0;j<8;j++){
        g.globalAlpha=1-j*.1
        rect(left+5,131+j*7,78,4,'#6592a5')
      }
      g.globalAlpha=1
      rect(left+41,127,5,64,color)
    }
  }else if(type===2){
    // Nova tower with stepped terraces and a rotating antenna.
    for(let j=0;j<3;j++){
      const inset=15+j*15
      rect(inset,inset,350-inset*2,180-inset*2,'#090d20')
      rect(inset,inset,350-inset*2,166-inset*2,'#35305c')
      rect(inset,164-inset,350-inset*2,3,color)
    }
    ring(175,84,51,'#151732',14)
    ring(175,84,49,color,2)
    g.save()
    g.translate(175,84)
    g.rotate(time*.65)
    line(-39,0,39,0,'#8f88bc',6)
    rect(-7,-10,14,20,white)
    glow(pink)
    rect(35,-4,8,8,pink)
    g.restore()
    for(const left of [70,230]){
      for(let j=0;j<5;j++)rect(left,58+j*12,50,7,'#151634')
    }
  }else{
    // Three market sheds with ridged roofs and produce stalls.
    for(let j=0;j<3;j++){
      const left=12+j*110
      rect(left,12,104,110,'#321d30')
      rect(left,12,49,105,'#99524c')
      rect(left+49,12,50,105,'#603244')
      for(let k=0;k<9;k++)rect(left+3,17+k*12,94,2,'#ffb89346')
      rect(left+47,12,4,105,'#ffc295')
    }
    for(let j=0;j<8;j++){
      const left=15+j*41
      rect(left,132,34,26,'#996044')
      for(let k=0;k<6;k++)rect(left+4+k%3*9,136+Math.floor(k/3)*10,7,7,[gold,'#94d684',pink][j%3])
    }
  }
  // Recessed doors and street-facing shop windows.
  for(let j=0;j<10;j++){
    const left=10+j*33
    if(j===4||j===5)continue
    rect(left,216,27,43,'#20334a')
    rect(left+2,218,23,35,(j+i)%4===0?'#111e32':color+'a5')
    rect(left+2,225,23,3,'#142135')
    rect(left+12,218,2,35,'#142135')
  }
  for(const left of [145,176]){
    rect(left,214,29,53,'#36536a')
    rect(left+3,217,23,44,'#0e1d33')
    rect(left+12,236,3,12,color)
  }
  if(type===3){
    for(let j=0;j<20;j++)rect(j*17.5,194,17.5,26,j%2?'#efcda0':'#d34f49')
  }
  rect(88,162,174,42,'#060e20')
  glow(color)
  line(89,163,261,163,color,2)
  label(['HOTEL','METRO','NOVA','MARKET'][type],175,193,color,29)
  line(136,268,214,268,color,4)
  glow()
  light(175,270,92,color)
  for(let j=0;j<11;j++){
    const offset=Math.sin(time*3+j*32+i)*9
    rect(139+offset+j*2,h+5+j*4,72-j*4,2,color+'36')
  }
  g.restore()
}
function drawEnemy(enemy){
  const chief=enemy===boss
  const accent=enemy.flash>0?white:enemy.hunter?'#ff923e':pink
  g.save()
  g.translate(enemy.x,enemy.y)
  light(0,0,chief?110:45,accent)
  g.save()
  g.rotate(Math.atan2(player.y-enemy.y,player.x-enemy.x))
  if(chief){
    g.scale(1.85,1.85)
    ring(0,0,29,accent,1.5)
    for(let i=0;i<level+3;i++){
      g.save()
      g.rotate(time*.8+i*Math.PI*2/(level+3))
      rect(25,-4,8,8,gold)
      g.restore()
    }
  }
  for(const side of [-1,1]){
    g.save()
    g.scale(1,side)
    if(enemy.hunter){
      line(-16,7,3,18,accent,5)
      line(3,18,24,9,accent,4)
    }else{
      rect(-15,8,26,13,'#672038')
      rect(-11,10,21,4,accent)
      rect(6,12,17,6,'#ab7184')
      rect(20,12,4,6,accent)
    }
    g.restore()
  }
  g.beginPath()
  g.moveTo(-18,0)
  g.lineTo(-7,-14)
  g.lineTo(13,-10)
  g.lineTo(18,0)
  g.lineTo(13,10)
  g.lineTo(-7,14)
  g.closePath()
  g.fillStyle='#251428'
  g.fill()
  g.strokeStyle=accent
  g.lineWidth=2
  g.stroke()
  glow(accent)
  line(4,-8,10,0,accent,4)
  line(10,0,4,8,accent,4)
  if(chief)ring(-5,0,6,enemy.fire<.4?white:gold,3)
  g.restore()
  if(!chief){
    rect(-18,-32,36,4,'#130c1f')
    rect(-18,-32,36*enemy.hp/enemy.maxHp,4,accent)
  }
  g.restore()
}
function mobileHud(w,h,x,y){
  const p=player
  const total=district.bolts.length
  const target=seals[0]||gate
  const short=h<470
  const top=Math.max(6,document.querySelector('#pause').offsetTop)
  const width=Math.min(420,w-85)
  const left=(w-width-52)/2
  const bar=width-24
  g.save()
  g.translate(left,top)
  rect(0,0,width,46,'#040b20ed')
  label('HP '+p.hp+'/'+p.maxHp,12,17,mint,12,'left')
  label(boss?score+' pts':'LV '+(level+1)+'   '+score+' pts',width-12,17,white,12,'right')
  for(let i=0;i<p.maxHp;i++)rect(12+i*bar/p.maxHp,26,bar/p.maxHp-3,6,i<p.hp?mint:'#354260')
  if(boss){
    label(boss.name,width/2-6,17,pink,width<280?10:12)
    rect(12,36,bar*boss.hp/boss.maxHp,5,pink)
  }
  g.restore()
  let hint=seals.length?'Bolts '+(total-seals.length)+'/'+total+' • Follow the arrow':'Board the train'
  if(boss)hint=bossHint()
  else if(seals.length&&distance(p,target)<210)hint='Hold FIRE to hit the bolt'
  if(noticeTime>0&&!boss)hint=notice
  const hintY=top+61
  const box=Math.min(w-20,Math.max(200,hint.length*7.5+24))
  rect((w-box)/2,hintY-14,box,24,'#040b20df')
  label(hint,w/2,hintY+3,gold,12)
  if(timer>0&&(!short||boss)){
    rect(5,hintY+14,w-10,26,'#040b20da')
    label(message,w/2,hintY+31,white,Math.min(12,(w-20)/message.length/0.61))
  }
  drawTrail(target,x,y)
}
function draw(){
  const w=canvas.width,h=canvas.height,p=player
  zoom=Math.max(mobile?Math.min(1,Math.max(.55,Math.min(w,h)/620)):1,w/2400,h/1800)
  const visibleWidth=w/zoom,visibleHeight=h/zoom
  const side=mobile?40/zoom:0
  const top=mobile?Math.min(h*.32,120)/zoom:0
  const bottom=mobile?Math.min(h*.38,155)/zoom:0
  viewX=Math.max(-side,Math.min(cameraX-visibleWidth/2,2400+side-visibleWidth))
  viewY=Math.max(-top,Math.min(cameraY-visibleHeight/2,1800+bottom-visibleHeight))
  const screenX=Math.round((p.x-viewX)*zoom)
  const screenY=Math.round((p.y-viewY)*zoom)
  rect(0,0,w,h,'#030717')
  g.save()
  g.scale(zoom,zoom)
  g.translate(-viewX,-viewY)
  rect(0,0,2400,1800,'#101d34')
  if(mobile){
    g.strokeStyle='#55738c'
    g.lineWidth=5
    g.strokeRect(0,0,2400,1800)
  }
  for(let x=0;x<2400;x+=50)line(x,0,x,1800,'#172641')
  for(let y=0;y<1800;y+=50)line(0,y,2400,y,'#172641')
  for(let y of [520,970,1420]){
    for(let x=0;x<2400;x+=65)rect(x,y,32,3,'#516081')
    for(let x=560;x<2300;x+=560){
      for(let j=-55;j<=55;j+=16)rect(x,y+j,92,8,'#344660')
    }
  }
  blocks.slice(0,buildingCount).forEach(roof)
  for(const [x,y,width,height] of district.walls){
    rect(x,y,width,height,'#352638')
    for(let j=0;j<width-24;j+=28)line(x+j,y+height-4,x+j+20,y+4,gold,7)
  }
  for(const item of pickups){
    if(item.pending)continue
    let name=item.kind
    if((name==='Weapon'&&p.gun>=Math.min(level+1,2))||(name==='Speed'&&p.boost))name='Health'
    const y=item.y+4*Math.sin(time*4)
    light(item.x,y,55,gold)
    ring(item.x,y,18,gold,3)
    label(name==='Health'?'+':name[0],item.x,y+6,gold,18)
    label(name,item.x,y-26,white)
  }
  const exitColor=seals.length||boss?'#8296ad':gold
  ring(gate.x,gate.y,45,exitColor)
  label(seals.length||boss?'LOCKED':'BOARD',gate.x,gate.y+5,exitColor)
  for(const a of seals){
    light(a.x,a.y,92+12*Math.sin(time*4),mint)
    glow(mint)
    ring(a.x,a.y,32+4*Math.sin(time*4),mint)
    line(a.x+8,a.y-25,a.x-10,a.y+3,mint,5)
    line(a.x-10,a.y+3,a.x+8,a.y-2,mint,5)
    line(a.x+8,a.y-2,a.x-8,a.y+25,mint,5)
    glow()
  }
  for(const zone of hazards){
    ring(zone.x,zone.y,zone.radius,pink,4)
    ring(zone.x,zone.y,zone.radius*(1-zone.delay),gold,3)
    light(zone.x,zone.y,zone.radius,pink)
  }
  if(echo){
    g.save()
    g.globalAlpha=.7
    for(let i=echo.index;i<echo.frames.length;i+=3){
      const f=echo.frames[i]
      rect(f.x-2,f.y-2,4,4,'#d0afff')
    }
    const {x,y}=echo.point
    glow('#af83ff')
    ring(x,y,31,'#ceadff',3)
    ring(x,y,13,'#f5ebff',5)
    label('ECHO',x,y-41,'#e7d5ff',12)
    g.restore()
  }
  for(const enemy of drones)drawEnemy(enemy)
  for(const s of shots){
    const c=s.enemy?pink:mint
    glow(c)
    line(s.x,s.y,s.x-s.vx*.025,s.y-s.vy*.025,c,s.enemy?8:4)
    glow()
  }
  for(const f of footprints){
    const age=(time-f.born)/.48
    g.globalAlpha=(1-age)*.45
    ring(f.x,f.y,5+age*19,mint,1)
  }
  g.globalAlpha=1
  light(p.x,p.y,80,mint)
  g.save()
  g.translate(p.x,p.y)
  g.rotate(p.facing)
  const swing=Math.sin(stride*Math.PI/24)*7
  rect(-9+swing,-10,15,7,'#050e22')
  rect(-9-swing,3,15,7,'#050e22')
  g.rotate(aim()-p.facing)
  const recoil=Math.max(0,p.fire-.05)*75
  rect(-10,-15,18,30,'#263e56')
  rect(-7,-15,14,5,white)
  rect(-7,10,14,5,white)
  rect(4-recoil,-4,28,8,'#061124')
  rect(9-recoil,-2,21,4,mint)
  glow(mint)
  ring(0,0,9,p.immune>0?gold:mint,3)
  rect(3,-6,5,12,white)
  if(recoil>2)line(31,0,31+recoil*3,0,white,5)
  g.restore()
  g.restore()
  for(let i=0;i<240;i++){
    const x=(i*293.7+time*80)%w,y=(i*137.2+time*540)%h
    line(x,y,x+3,y+15,'#b3dbff30')
  }
  if(p.immune>.6){
    g.globalAlpha=(p.immune-.6)*.6
    rect(0,0,w,h,pink)
    g.globalAlpha=1
  }
  if(mobile&&mode==='playing'){
    mobileHud(w,h,screenX,screenY)
    return
  }
  g.save()
  const nearTop=screenY<Math.min(210,h*.4)
  if(nearTop)g.translate(0,h-165)
  if(boss){
    const top=w<850?86:20
    rect(w/2-155,top,310,62,'#07091bf5')
    label(boss.name.toUpperCase(),w/2,top+24,pink,17)
    rect(w/2-137,top+37,274,10,'#452035')
    rect(w/2-137,top+37,274*boss.hp/boss.maxHp,10,pink)
  }
  rect(18,106,222,24,'#050c20ed')
  label('SCORE '+score,30,122,white,12,'left')
  label(echo?'ECHO ACTIVE':'E  REWIND ×'+charges,229,122,'#d6bbff',12,'right')
  const healthColor=p.hp<=2?pink:mint
  rect(18,18,222,60,'#050c20ed')
  rect(18,18,3,60,healthColor)
  label('HEALTH',34,43,white,13,'left')
  for(let i=0;i<p.maxHp;i++)rect(34+i*120/p.maxHp,54,120/p.maxHp-4,8,i<p.hp?healthColor:'#304158')
  label(p.sprinting?'SPRINT':'SHIFT',194,43,p.sprinting?gold:white,13)
  rect(165,54,58,8,p.sprinting?gold:'#304158')
  rect(18,78,222,28,'#050c20ed')
  label(weapons[p.gun]+(p.boost?'  •  Speed boost':''),34,96,mint,13,'left')
  const total=district.bolts.length
  rect(w-246,18,228,60,'#050c20ed')
  rect(w-21,18,3,60,seals.length?mint:gold)
  label(seals.length?'BOLTS   '+(total-seals.length)+' / '+total:boss?'DEFEAT THE BOSS':'STATION OPEN',w-132,43,white)
  for(let i=0;i<total;i++)rect(w-228+i*198/total,54,198/total-6,8,i<total-seals.length?mint:'#425372')
  rect(w-246,78,228,28,'#050c20ed')
  label('Level '+(level+1)+' / 3 • '+district.name,w-132,96,gold,13)
  g.restore()
  if(mode==='boarding'){
    const elapsed=time-departure
    rect(0,0,w,h,'#031020bf')
    const trainX=w/2-235+Math.pow(Math.max(0,elapsed-.85),2)*w
    rect(trainX,h/2-45,470,90,gold)
    for(let n=0;n<8;n++)rect(trainX+14+n*56,h/2-33,46,40,'#16233a')
    label(level===2?'ALL ABOARD  •  LAST TRAIN':'Next stop: '+districts[level+1].name,w/2,h/2+70,gold,mobile?15:20)
    if(elapsed>2.1)advance()
  }else if(mode==='playing'){
    const target=seals[0]||gate
    const nearby=distance(p,target)<155
    const danger=drones.some(d=>distance(d,p)<290)
    let action=seals.length?'Follow the arrow to the next bolt':'Follow the gold arrow to the train'
    if(boss){
      action=bossHint()
    }else if(nearby)action=seals.length?'Hold SPACE to shoot the bolt':'Move into the gold circle to board'
    else if(danger)action='Hold SPACE to shoot enemies'
    g.save()
    if(nearTop)g.translate(0,-160)
    else if(screenY>h-160)g.translate(0,245-h)
    rect(w/2-250,h-93,500,78,'#040b20f5')
    label(action,w/2,h-61,seals.length?mint:gold,18)
    label('Arrow keys move   •   Hold Space to shoot',w/2,h-34,white,14)
    if(noticeTime>0)label(notice,w/2,h-112,gold,17)
    g.restore()
    drawTrail(target,screenX,screenY)
    if(timer>0){
      const bannerY=nearTop?h-330:boss&&w<850?158:90
      rect(w/2-240,bannerY,480,42,'#040b20ee')
      label(message,w/2,bannerY+26,white)
    }
  }
}
let last=performance.now()
function frame(now){
  const dt=Math.min(.032,(now-last)/1000)
  last=now
  time+=dt
  if(canvas.width!==innerWidth||canvas.height!==innerHeight){
    canvas.width=innerWidth
    canvas.height=innerHeight
  }
  if(mode==='playing')update(dt)
  draw()
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)


let trailTarget,routeStep
const remaining=new Int32Array(80*60)
const nextCell=new Int32Array(80*60)
const cellX=id=>id%80*30+15
const cellY=id=>Math.floor(id/80)*30+15
const cellAt=point=>Math.floor(point.y/30)*80+Math.floor(point.x/30)
function drawTrail(target,x,y){
  if(target!==trailTarget){
    trailTarget=target
    routeStep=0
    remaining.fill(-1)
    remaining[cellAt(target)]=0
    nextCell.fill(-1)
    const queue=[cellAt(target)]
    nextCell[queue[0]]=queue[0]
    for(let i=0;i<queue.length;i++){
      const id=queue[i]
      for(const neighbor of [id-80,id+80,id-1,id+1]){
        if(nextCell[neighbor]!==-1||Math.abs(cellX(id)-cellX(neighbor))>30)continue
        if(blocked(cellX(neighbor),cellY(neighbor),15))continue
        nextCell[neighbor]=id
        remaining[neighbor]=remaining[id]+1
        queue.push(neighbor)
      }
    }
  }
  let cell=cellAt(player)
  if(nextCell[cell]===-1){
    for(const offset of [-1,1,-80,80,-81,81,-79,79]){
      const candidate=cell+offset
      if(nextCell[candidate]>=0&&Math.abs(cellX(candidate)-player.x)<50){
        cell=candidate
        break
      }
    }
  }
  const color=seals.length?mint:gold
  for(const item of pickups){
    if(!item.pending)continue
    let location=cell
    for(let i=0;i<5&&nextCell[location]>=0;i++)location=nextCell[location]
    item.x=cellX(location)
    item.y=cellY(location)
    item.pending=false
  }
  if(distance(player,target)<(seals.length?34:52))return
  // Keep the current street whenever it is still a shortest route.
  const ahead=cell+routeStep
  if(remaining[ahead]!==remaining[cell]-1||Math.abs(cellX(ahead)-cellX(cell))>30){
    routeStep=nextCell[cell]-cell
  }
  g.save()
  g.translate(x,y)
  const direction=nextCell[cell]<0||!routeStep
    ? Math.round(Math.atan2(target.y-player.y,target.x-player.x)/(Math.PI/2))*Math.PI/2
    : Math.atan2(cellY(cell+routeStep)-cellY(cell),cellX(cell+routeStep)-cellX(cell))
  g.rotate(direction)
  g.translate(46,0)
  g.globalAlpha=.5
  g.beginPath()
  g.moveTo(8,0)
  g.lineTo(-6,-7)
  g.lineTo(-3,0)
  g.lineTo(-6,7)
  g.closePath()
  g.fillStyle=color
  g.fill()
  g.restore()
}
