import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createCipheriv,randomBytes} from 'node:crypto'
import {spawn,spawnSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {once} from 'node:events'

test('Migración 0.1, reinicio y rechazo de clave equivocada', {timeout:15000}, async t=>{
 const cwd=mkdtempSync(join(tmpdir(),'redstor-test-'))
 const path=join(cwd,'data','redstor.sqlite')
 mkdirSync(join(cwd,'data'))
 let db,child
 t.after(async()=>{
  if(child&&child.exitCode===null&&!child.killed){child.kill();await once(child,'exit')}
  if(db?.isOpen)db.close()
  rmSync(cwd,{recursive:true,force:true,maxRetries:3})
 })
 const key=randomBytes(32),iv=randomBytes(12)
 const cipher=createCipheriv('aes-256-gcm',key,iv)
 const payload=Buffer.concat([iv,cipher.update('{"text":"Prueba","visibility":"public","title":""}'),cipher.final(),cipher.getAuthTag()]).toString('base64')
 const sample=Buffer.from('0000ftypdemo-prueba-unica')
 db=new DatabaseSync(path)
 db.exec('CREATE TABLE jobs(id TEXT PRIMARY KEY,account TEXT,payload TEXT,due INTEGER,state TEXT,video BLOB,remote TEXT,media TEXT,error TEXT)')
 db.prepare("INSERT INTO jobs VALUES('a','demo',?,0,'sending',?,NULL,NULL,NULL)").run(payload,sample)
 db.close()
 const env={...process.env,PORT:'39128',HOST:'127.0.0.1',ORIGIN:'http://localhost:39128',ADMIN_KEY:randomBytes(32).toString('hex'),DATA_KEY:key.toString('hex'),STORAGE:'disk',DEMO:'1'}
 const args=[resolve('server.js')]
 const wrong=()=>{
  const result=spawnSync(process.execPath,args,{cwd,env:{...env,DATA_KEY:randomBytes(32).toString('hex')},timeout:4000})
  assert.equal(result.status,1);assert.match(result.stderr.toString(),/DATA_KEY/)
 }
 wrong()
 db=new DatabaseSync(path)
 assert.equal(db.prepare('SELECT state FROM jobs').get().state,'sending')
 db.close()
 const start=async()=>{
  child=spawn(process.execPath,args,{cwd,env,stdio:['ignore','pipe','inherit']})
  await once(child.stdout,'data')
 }
 const stop=async()=>{const done=once(child,'exit');child.kill();await done}
 await start();await stop()
 wrong()
 db=new DatabaseSync(path)
 const job=db.prepare('SELECT state,video FROM jobs').get()
 assert.equal(job.state,'review')
 assert.equal(Buffer.from(job.video).includes(sample),false)
 db.close()
 await start()
 let cookie=''
 const post=(path,data)=>fetch('http://127.0.0.1:39128/'+path,{method:'POST',headers:{origin:env.ORIGIN,'x-redstor':'1',cookie},body:JSON.stringify(data)})
 cookie=(await post('login',{key:env.ADMIN_KEY})).headers.get('set-cookie').split(';')[0]
 const state=async()=> (await (await fetch('http://127.0.0.1:39128/state',{headers:{cookie}})).json()).jobs[0]
 const data={...await state(),text:'Reintento',due:0}
 assert.equal((await post('disconnect',{account:'demo'})).status,409)
 assert.equal((await post('schedule',data)).status,400)
 assert.equal((await post('schedule',{...data,confirmed:true,due:Date.now()+60000})).status,200)
 assert.equal((await post('pause',await state())).status,200)
 const paused=await state()
 assert.equal(paused.state,'draft')
 assert.equal(paused.hasVideo,1)
 const copy=await post('duplicate',paused)
 assert.equal(copy.status,200)
 const copyId=(await copy.json()).id
 const duplicate=(await (await fetch('http://127.0.0.1:39128/state',{headers:{cookie}})).json()).jobs.find(j=>j.id===copyId)
 assert.equal(duplicate.state,'draft')
 assert.equal(duplicate.hasVideo,1)
 assert.equal(duplicate.text,paused.text)
 assert.notEqual(duplicate.revision,paused.revision)
 assert.equal((await post('cancel',duplicate)).status,200)
 db=new DatabaseSync(path,{readOnly:true})
 assert.deepEqual(db.prepare('SELECT video FROM jobs').get().video,job.video)
 db.close()
 assert.equal((await post('schedule',{...paused,due:0})).status,200)
 await new Promise(r=>setTimeout(r,2400))
 await stop()
 db=new DatabaseSync(path)
 const result=db.prepare('SELECT state,video FROM jobs').get()
 assert.equal(result.state,'sent')
 assert.equal(result.video,null)
})
