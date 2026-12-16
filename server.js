import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {mkdirSync,readFileSync} from 'node:fs'
import {createCipheriv,createDecipheriv,randomBytes,timingSafeEqual,createHash} from 'node:crypto'
import {authorize,connect,perform,nonce,mast} from './networks.js'
const origin=process.env.ORIGIN||'http://localhost:3000'
const secure=origin.startsWith('https://')
if(new URL(origin).origin!==origin||(!secure&&!/^http:\/\/localhost:\d+$/.test(origin)))throw Error('ORIGIN inválido')
const secret=process.env.ADMIN_KEY
const key=Buffer.from(process.env.DATA_KEY||'','hex')
if(!secret||secret.length<32||!/^[a-f0-9]{64}$/i.test(process.env.DATA_KEY||'')||secret.toLowerCase()===key.toString('hex'))throw Error('Definí ADMIN_KEY y DATA_KEY según README')
const memory=process.env.STORAGE==='memory'
if(!memory)mkdirSync('data',{recursive:true,mode:0o700})
const db=new DatabaseSync(memory?':memory:':'data/redstor.sqlite')
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,name TEXT,provider TEXT,auth TEXT);
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,account TEXT,payload TEXT,due INTEGER,state TEXT,video BLOB,remote TEXT,media TEXT,error TEXT);
CREATE INDEX IF NOT EXISTS queue ON jobs(state,due);
CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY,value TEXT);`)
const sql=q=>db.prepare(q)
function encrypt(bytes){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv)
 return Buffer.concat([iv,c.update(bytes),c.final(),c.getAuthTag()])
}
function decrypt(b){
 const d=createDecipheriv('aes-256-gcm',key,b.subarray(0,12))
 d.setAuthTag(b.subarray(-16))
 return Buffer.concat([d.update(b.subarray(12,-16)),d.final()])
}
const seal=value=>encrypt(JSON.stringify(value)).toString('base64')
const open=value=>JSON.parse(decrypt(Buffer.from(value,'base64')).toString())
// Verify the key before recovering interrupted jobs or migrating legacy videos.
const marker=sql("SELECT value FROM settings WHERE name='key-check'").get()
try{
 if(marker)check(open(marker.value)==='redstor')
 else{
  for(const row of sql('SELECT auth AS value FROM accounts WHERE auth IS NOT NULL UNION ALL SELECT payload FROM jobs').iterate())open(row.value)
  db.exec('BEGIN IMMEDIATE')
  for(const {id} of sql('SELECT id FROM jobs WHERE video IS NOT NULL').all()){
   const {video}=sql('SELECT video FROM jobs WHERE id=?').get(id)
   sql('UPDATE jobs SET video=? WHERE id=?').run(encrypt(video),id)
  }
  sql("INSERT INTO settings VALUES('key-check',?)").run(seal('redstor'))
  db.exec('COMMIT')
 }
}catch{
 if(db.isTransaction)db.exec('ROLLBACK')
 throw Error('No se pudo abrir el almacén. Comprobá DATA_KEY, el respaldo y el espacio libre.')
}
for(const row of sql("SELECT auth FROM accounts WHERE provider='mastodon'").iterate()){
 if(open(row.auth).instance!==mast)throw Error('Restaurá MASTODON_ORIGIN antes de usar las cuentas vinculadas.')
}
db.exec("UPDATE jobs SET state='review' WHERE state='sending'")
if(process.env.DEMO==='1')sql("INSERT OR IGNORE INTO accounts VALUES('demo','Estudio Aurora','demo',NULL)").run()
if(memory&&process.env.DEMO==='1')sql("INSERT OR IGNORE INTO accounts VALUES('studio','Radio Sur','demo',NULL)").run()
const account=id=>sql('SELECT * FROM accounts WHERE id=?').get(id)
function check(ok){if(!ok)throw Error('Solicitud inválida')}
async function act(a,action,p,file){
 if(a.provider==='demo')return action==='inbox'?[{id:'sample',author:'luna.example',text:'¿Cuándo sale el próximo video?'}]:{id:nonce()}
 return perform(a,open(a.auth),action,p,file,s=>check(sql('UPDATE accounts SET auth=? WHERE id=? AND auth=?').run(seal(s),a.id,a.auth).changes))
}
let busy=false
const editing=new Set()
async function tick(){
 if(busy)return
 const job=sql("SELECT * FROM jobs WHERE state='queued' AND due<=? ORDER BY due LIMIT 1").get(Date.now())
 if(!job)return
 busy=true
 if(!sql("UPDATE jobs SET state='sending' WHERE id=? AND state='queued' AND due=?").run(job.id,job.due).changes){busy=false;return}
 try{
 const result=await act(account(job.account),'publish',{...open(job.payload),key:job.id},job.video?new Blob([decrypt(job.video)],{type:'video/mp4'}):null)
 check(result.id)
 sql("UPDATE jobs SET state='sent',remote=?,media=?,video=NULL WHERE id=?").run(result.id,result.media||null,job.id)
 }catch(e){
 sql("UPDATE jobs SET state='review',error=? WHERE id=?").run(/^API HTTP \d+$/.test(e.message)?e.message:'Verificá la red antes de volver a publicar',job.id)
 }finally{busy=false}
}
setInterval(tick,2000)
const sessions=new Map(),pending=new Map()
let attempts=0
setInterval(()=>{attempts=0;for(const map of [sessions,pending])for(const [k,v] of map)if(v.until<Date.now())map.delete(k)},60000)
const hash=x=>createHash('sha256').update(x).digest()
// The encrypted payload gets a fresh IV on every edit, even for identical text.
const revision=job=>hash(JSON.stringify([job.id,job.state,job.due,job.payload])).toString('base64url')
const assets={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']}
const limit=65*1024*1024
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'")
 res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('X-Content-Type-Options','nosniff')
 const send=(data={},status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 const redirect=location=>{res.writeHead(303,{location});res.end()}
 try{
 const {pathname:path,searchParams:q}=new URL(req.url,origin)
 const get=req.method==='GET'
 if(get&&Object.hasOwn(assets,path)){
 const [file,type]=assets[path];res.setHeader('Content-Type',type+'; charset=utf-8');return res.end(readFileSync('public/'+file))}
 if(get&&path==='/health')return send({ok:true})
 const sid=req.headers.cookie?.match(/(?:^|; )redstor=([\w-]+)/)?.[1]
 const valid=sessions.get(sid)?.until>Date.now()
 if(!get)check(req.method==='POST'&&req.headers.origin===origin&&req.headers['x-redstor']==='1')
 if(!valid&&path!=='/login')return send({},401)
 if(get&&path==='/callback'){
 const state=q.get('state'),a=pending.get(state)
 check(a&&a.sid===sid&&a.until>Date.now());pending.delete(state)
 if(q.has('error')||!q.get('code'))return redirect('/?oauth=cancelled')
 let u
 try{u=await connect(a,q.get('code'))}
 catch{return redirect('/?oauth=failed')}
 check(sessions.get(sid)?.until>Date.now())
 sql('INSERT OR REPLACE INTO accounts VALUES(?,?,?,?)').run(u.id,u.name,u.provider,seal(u.secrets))
 return redirect('/')
 }
 if(get&&path==='/state'){
 const accounts=sql('SELECT id,name,provider FROM accounts').all()
 const jobs=sql('SELECT id,account,payload,due,state,error,video IS NOT NULL AS hasVideo FROM jobs ORDER BY due DESC').all().map(({payload,...j})=>({...j,revision:revision({...j,payload}),...open(payload)}))
 return send({accounts,jobs,memory,mast,google:!memory&&!!(process.env.GOOGLE_ID&&process.env.GOOGLE_SECRET)})
 }
 check(!get)
 if(path==='/login'&&++attempts>20)return send({},429)
 const size=Number(req.headers['content-length'])
 check(size>0&&size<=(path==='/publish'?limit:32768))
 const chunks=[];for await(const chunk of req)chunks.push(chunk)
 const raw=Buffer.concat(chunks)
 const data=path==='/publish'?Object.fromEntries(await new Response(raw,{headers:{'Content-Type':req.headers['content-type']}}).formData()):JSON.parse(raw)
 if(path==='/login'){
 if(typeof data.key!=='string'||!timingSafeEqual(hash(data.key),hash(secret)))return send({},401)
 sessions.delete(sid)
 const id=nonce();sessions.set(id,{until:Date.now()+43200000})
 res.setHeader('Set-Cookie','redstor='+id+'; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200'+(secure?'; Secure':''))
 return send()
 }
 check(sessions.get(sid)?.until>Date.now())
 if(path==='/logout'){
 sessions.delete(sid)
 res.setHeader('Set-Cookie','redstor=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0'+(secure?'; Secure':''))
 return send()
 }
 if(path==='/connect'){
 check(!memory&&['mastodon','youtube'].includes(data.provider))
 const state=nonce(),a=await authorize(data.provider,origin+'/callback',state)
 pending.set(state,{...a,sid,until:Date.now()+600000});return send({url:a.url})
 }
 const a=account(data.account);check(a)
 if(path==='/disconnect'){
 if(editing.has(a.id))return send({error:'Esperá a que termine la edición en curso.'},409)
 const pendingJob=sql("SELECT 1 FROM jobs WHERE account=? AND state<>'sent' LIMIT 1").get(a.id)
 if(pendingJob)return send({error:'Antes de desconectar, resolvé los borradores, los envíos pendientes y los registros en revisión.'},409)
 db.exec('BEGIN IMMEDIATE')
 try{
  sql('DELETE FROM jobs WHERE account=?').run(a.id)
  sql('DELETE FROM accounts WHERE id=?').run(a.id)
  db.exec('COMMIT')
 }catch(error){
  db.exec('ROLLBACK')
  throw error
 }
 return send()
 }
 if(path==='/inbox')return send(await act(a,'inbox'))
 let current
 if(['/cancel','/pause','/schedule','/edit','/duplicate'].includes(path)){
  current=sql('SELECT id,state,due,payload,remote,media FROM jobs WHERE id=? AND account=?').get(data.id,a.id)
  if(!current||revision(current)!==data.revision){
   return send({error:'El registro cambió o ya no existe. Revisá la última versión antes de continuar.'},409)
  }
 }
 if(path==='/duplicate'){
  check(['draft','queued','sent'].includes(current.state))
  if(current.state==='sent'&&a.provider==='youtube')return send({error:'El video enviado ya no está guardado. Adjuntalo en una publicación nueva.'},409)
  const id=nonce()
  const result=sql(`INSERT INTO jobs(id,account,payload,due,state,video)
   SELECT ?,account,?,?,'draft',video FROM jobs WHERE id=? AND account=? AND state=?`)
  .run(id,seal({...open(current.payload),batch:undefined}),Date.now(),data.id,a.id,current.state)
  check(result.changes)
  return send({id})
 }
 if(path==='/pause'){
  check(current.state==='queued')
  check(sql("UPDATE jobs SET state='draft',payload=? WHERE id=? AND account=? AND state='queued'").run(seal(open(current.payload)),data.id,a.id).changes)
  return send()
 }
 if(path==='/cancel'){
 check(sql("DELETE FROM jobs WHERE id=? AND account=? AND state IN ('queued','review','draft')").run(data.id,a.id).changes);return send()
 }
 const {text,title,visibility,id}=data
 check(typeof text==='string'&&text.trim()&&text.length<=5000)
 if(path==='/publish'||path==='/schedule'){
 const due=data.draft==='1'&&current?.state==='draft'?current.due:Number(data.due),v=data.video
 if(!(data.draft==='1'&&current?.state==='draft')){
  check(typeof data.due==='number'||(typeof data.due==='string'&&/^\d+$/.test(data.due)))
 }
 check(Number.isSafeInteger(due)&&due>=0&&due<8640000000000000&&typeof title==='string'&&title.length<=100)
 check((a.provider==='youtube'?['private','unlisted','public']:['public','unlisted','direct']).includes(visibility))
 if(visibility==='direct')check(/^@[\w.-]+(?:@[\w.-]+)?\s/.test(text))
 if(a.provider==='youtube')check(title.trim()&&(path==='/schedule'||v?.size))
 const next=data.draft==='1'?'draft':'queued'
 if(data.scheduled==='1'&&next==='queued'&&due<=Date.now())return send({error:'La fecha elegida ya pasó. Elegí una hora futura.'},400)
 if(path==='/schedule'){
  const payload=seal({title,text,visibility,batch:open(current.payload).batch})
  const previous=current
  check(previous&&['draft','queued','review'].includes(previous.state))
  if(previous.state==='review')check(data.confirmed===true)
  check(open(previous.payload).visibility===visibility)
  check(sql('UPDATE jobs SET state=?,payload=?,due=?,error=NULL WHERE id=? AND account=? AND state=?').run(next,payload,due,id,a.id,previous.state).changes)
  return send()
 }
 let video=null
 if(v?.size){check(v.type==='video/mp4'&&v.size<=64*1024*1024);video=Buffer.from(await v.arrayBuffer());check(video.toString('ascii',4,8)==='ftyp')}
 const extra=JSON.parse(data.destinations??'[]')
 check(Array.isArray(extra)&&extra.length<=4&&extra.every(id=>typeof id==='string'))
 const ids=[a.id,...extra]
 check(new Set(ids).size===ids.length)
 if(extra.length&&visibility==='direct')return send({error:'Los mensajes directos admiten una sola cuenta.'},400)
 const targets=ids.map(account)
 check(targets.every(t=>t&&(t.provider==='demo')===(a.provider==='demo')))
 if(targets.some(t=>t.provider==='youtube')&&(!video||!title.trim()))return send({error:'YouTube requiere un título y un MP4.'},400)
 if(visibility==='private')check(targets.every(t=>t.provider==='youtube'))
 const batch=extra.length?nonce():undefined
 const encrypted=video?encrypt(video):null
 const insert=sql("INSERT INTO jobs(id,account,payload,due,state,video) VALUES(?,?,?,?,?,?)")
 db.exec('BEGIN IMMEDIATE')
 try{
  for(const t of targets){
   const payload=seal({title:t.provider==='youtube'?title:'',text,visibility,batch})
   insert.run(nonce(),t.id,payload,due,next,encrypted)
  }
  db.exec('COMMIT')
 }catch(error){
  db.exec('ROLLBACK')
  throw error
 }
 return send({count:ids.length})
 }
 check(typeof id==='string'&&/^[\w-]+$/.test(id))
 if(path==='/reply'){await act(a,'reply',{text,id});return send()}
 if(path==='/edit'){
 const j=current;check(j.state==='sent')
 const payload=open(j.payload);check(payload.visibility!=='direct')
 if(editing.has(a.id))return send({error:'Ya hay una edición en curso en esta cuenta.'},409)
 editing.add(a.id)
 try{
  await act(a,'edit',{id:j.remote,media:j.media,text})
  sql('UPDATE jobs SET payload=? WHERE id=?').run(seal({...payload,text}),id)
  return send()
 }finally{editing.delete(a.id)}
 }
 send({},404)
 }catch(e){send({error:/^API HTTP \d+$/.test(e.message)?e.message:'Revisá los datos, permisos y configuración.'},400)}
}).listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1',()=>console.log('Redstor '+origin))
