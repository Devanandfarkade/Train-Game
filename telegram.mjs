import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {setTimeout as wait} from 'node:timers/promises'

const token=process.env.TELEGRAM_BOT_TOKEN
const publicUrl=process.env.RIFT_PUBLIC_URL
if(!token || !publicUrl || new URL(publicUrl).protocol!=='https:'){
  throw Error('Set TELEGRAM_BOT_TOKEN and RIFT_PUBLIC_URL (the HTTPS website root).')
}
const origin=new URL(publicUrl).origin
const sessions=new Map()
const outcomes=new Map([['cleared','Level cleared'],['won','Mission complete'],['lost','Signal lost']])
const files=new Map([
  ['/', ['text/html',await readFile(new URL('index.html',import.meta.url))]],
  ['/game.js',['text/javascript',await readFile(new URL('game.js',import.meta.url))]]
])

async function telegram(method,body){
  const response=await fetch('https://api.telegram.org/bot'+token+'/'+method,{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(35000)
  })
  const data=await response.json()
  if(!data.ok)throw Error('Telegram request failed')
  return data.result
}

async function command(message){
  if(message?.chat?.type!=='private'||!message.text)return
  const chat=message.chat.id
  const action=message.text.split(/[@\s]/)[0]
  if(!['/start','/play','/alerts','/stop'].includes(action))return
  const key=randomBytes(32).toString('hex')
  const alerts=action==='/alerts'
  if(alerts||action==='/stop'){
    for(const [id,session] of sessions){
      if(session.chat===chat)sessions.delete(id)
    }
  }
  if(action==='/stop'){
    await telegram('sendMessage',{chat_id:chat,text:'Rift alerts are off.'})
    return
  }
  if(alerts)sessions.set(key,{chat,expires:Date.now()+7200000,next:0})
  const url=origin+'/'+(alerts?'#alerts='+key:'')
  const text=alerts?'Play from this button for level and run alerts for two hours. Use /stop to turn them off.':
    'Rift • Drag to move and hold FIRE to shoot. Send /alerts for a game with private progress alerts.'
  await telegram('sendMessage',{chat_id:chat,text,reply_markup:{inline_keyboard:[[{text:'Play Rift',web_app:{url}}]]}})
}

async function poll(){
  let offset=0
  while(true){
    try{
      const updates=await telegram('getUpdates',{offset,timeout:25,allowed_updates:['message']})
      for(const update of updates){
        offset=update.update_id+1
        await command(update.message)
      }
    }catch{
      console.warn('Telegram unavailable. Check the token and ensure only one bot instance is polling.')
      await wait(5000)
    }
  }
}

async function handle(req,res){
  const end=status=>res.writeHead(status).end()
  if(req.method==='GET'&&files.has(req.url)){
    const [type,content]=files.get(req.url)
    res.writeHead(200,{'content-type':type+'; charset=utf-8','cache-control':'no-cache'})
    return res.end(content)
  }
  if(req.method!=='POST'||req.url!=='/event')return end(404)
  if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return end(403)
  let body=''
  for await(const chunk of req){
    body+=chunk
    if(body.length>1024)return end(413)
  }
  const {sessionKey,event,level,score}=JSON.parse(body)
  const session=sessions.get(sessionKey)
  if(!session||session.expires<Date.now())return end(403)
  if(!outcomes.has(event)||![1,2,3].includes(level)||!Number.isSafeInteger(score)||score<0||score>12000)return end(400)
  if(session.next>Date.now())return end(429)
  session.next=Date.now()+3000
  try{
    await telegram('sendMessage',{chat_id:session.chat,text:'Rift • '+outcomes.get(event)+' • Level '+level+' • '+score+' points'})
    end(204)
  }catch{
    end(502)
  }
}
setInterval(()=>{
  for(const [key,session] of sessions)if(session.expires<Date.now())sessions.delete(key)
},60000).unref()
createServer((req,res)=>handle(req,res).catch(()=>res.writeHead(400).end())).listen(Number(process.env.PORT||3000))
poll()
