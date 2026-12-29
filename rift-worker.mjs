const encoder=new TextEncoder()
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
const digest=async input=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(input)))
const status=code=>new Response(null,{status:code})
const results=new Map([['cleared','Level cleared'],['won','Mission complete'],['lost','Signal lost']])

async function encryptionKey(env){
  const bytes=Uint8Array.from(env.RIFT_STORAGE_KEY.match(/../g),part=>parseInt(part,16))
  return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt'])
}

async function saveBot(request,env){
  if(await env.BUCKET.head('bot'))return status(409)
  const token=await request.text()
  if(await digest(token)!==env.BOT_FINGERPRINT)return status(403)
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await encryptionKey(env),encoder.encode(token))
  await env.BUCKET.put('bot',new Uint8Array([...iv,...new Uint8Array(data)]))
  return status(204)
}

async function getToken(env){
  const object=await env.BUCKET.get('bot')
  const bytes=new Uint8Array(await object.arrayBuffer())
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},await encryptionKey(env),bytes.slice(12))
  return new TextDecoder().decode(clear)
}

async function alert(request,env){
  if(request.headers.get('origin')!==new URL(request.url).origin)return status(403)
  const {sessionKey,event,level,score}=await request.json()
  if(!results.has(event)||![1,2,3].includes(level)||!Number.isSafeInteger(score)||score<0||score>12000)return status(400)
  if(typeof sessionKey!=='string'||!/^[a-f0-9]{64}\.[a-f0-9-]{36}$/.test(sessionKey))return status(403)
  const [id,key]=sessionKey.split('.')
  const path='alerts/'+id
  const record=await env.BUCKET.get(path)
  if(!record)return status(403)
  const session=await record.json()
  if(session.key!==key||Date.now()>session.expires)return status(403)
  if(Date.now()<session.next)return status(429)
  session.next=Date.now()+3000
  if(!await env.BUCKET.put(path,JSON.stringify(session),{onlyIf:{etagMatches:record.etag}}))return status(429)
  const token=await getToken(env)
  const response=await fetch('https://api.telegram.org/bot'+token+'/sendMessage',{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({chat_id:session.chat,text:'Rift • '+results.get(event)+' • Level '+level+' • '+score+' points'})
  })
  return status(response.ok?204:502)
}

async function telegram(request,env){
  const secret=request.headers.get('X-Telegram-Bot-Api-Secret-Token')
  if(!secret||await digest(secret)!==env.HOOK_FINGERPRINT)return status(403)
  const {message}=await request.json()
  if(message?.chat?.type!=='private'||!message.text)return status(200)
  const action=message.text.split(/[@\s]/)[0]
  const chat=message.chat.id
  const id=await digest(env.RIFT_STORAGE_KEY+':chat:'+chat)
  let url=new URL(request.url).origin+'/'
  let text='Tap Play Rift to start inside Telegram. Drag the left stick to move, push farther to sprint and hold FIRE to shoot. Send /alerts for level updates.'
  if(action==='/alerts'){
    const key=crypto.randomUUID()
    await env.BUCKET.put('alerts/'+id,JSON.stringify({chat,key,expires:Date.now()+7200000,next:0}))
    url+='#alerts='+id+'.'+key
    text='Use this private button for two hours of progress alerts. Keep the link private. Send /stop to disable alerts.'
  }
  if(action==='/stop'){
    await env.BUCKET.delete('alerts/'+id)
    return Response.json({method:'sendMessage',chat_id:chat,text:'Rift alerts are off.'})
  }
  return Response.json({method:'sendMessage',chat_id:chat,text,reply_markup:{inline_keyboard:[[{text:'Play Rift',web_app:{url}}]]}})
}

export default {
  async fetch(request,env){
    const path=new URL(request.url).pathname
    if(request.method==='GET'){
      if(path==='/'||path==='/index.html')return new Response(html,{headers:{'content-type':'text/html; charset=utf-8'}})
      if(path==='/game.js')return new Response(game,{headers:{'content-type':'text/javascript; charset=utf-8'}})
      return status(404)
    }
    if(request.method!=='POST')return status(405)
    if(Number(request.headers.get('content-length'))>16384)return status(413)
    try{
      if(path==='/telegram')return await telegram(request,env)
      if(path==='/event')return await alert(request,env)
      if(path==='/activate')return await saveBot(request,env)
    }catch{return status(500)}
    return status(404)
  }
}
