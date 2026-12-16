import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {nonce,perform,mast,authorize,connect} from '../networks.js'
import {randomBytes,createHash} from 'node:crypto'
test('Acceso, agenda, envío, edición y bandeja',async t=>{
 const origin='http://localhost:39127',key=nonce()
 const child=spawn(process.execPath,['server.js'],{env:{...process.env,ADMIN_KEY:key,DATA_KEY:randomBytes(32).toString('hex'),DEMO:'1',STORAGE:'memory',PORT:'39127',HOST:'127.0.0.1',ORIGIN:origin},stdio:['ignore','pipe','inherit']})
 t.after(()=>child.kill())
 await once(child.stdout,'data')
 let cookie=''
 const call=(path,data,source=origin)=>fetch('http://127.0.0.1:39127/'+path,{headers:{cookie,origin:source,'X-Redstor':'1'},method:data?'POST':'GET',body:data instanceof FormData?data:JSON.stringify(data)})
 assert.equal((await call('state')).status,401)
 for(const asset of ['','app.js','style.css','health'])assert.equal((await call(asset)).status,200)
 assert.equal((await call('server.js')).status,401)
 assert.equal((await call('login',{key},'https://example.org')).status,400)
 const login=await call('login',{key});assert.equal(login.status,200)
 cookie=login.headers.get('set-cookie').split(';')[0]
 const jobs=async()=> (await (await call('state')).json()).jobs
 const account='demo',form=new FormData()
 assert.equal((await call('connect',{provider:'mastodon'})).status,400)
 assert.equal((await call('callback?state=fake&code=fake')).status,400)
 assert.match(login.headers.get('set-cookie'),/HttpOnly/)
 for(const [k,v] of Object.entries({account,title:'',text:'Prueba',visibility:'public',due:Date.now()+60000}))form.set(k,v)
 form.set('draft','1')
 await t.test('Varias cuentas, validación completa y borradores independientes',async()=>{
  for(const invalid of [['demo'],['studio','studio'],['studio','missing']]){
   form.set('destinations',JSON.stringify(invalid))
   assert.equal((await call('publish',form)).status,400)
   assert.deepEqual(await jobs(),[])
  }
  form.set('destinations','["studio"]')
  form.set('visibility','direct');form.set('text','@demo Hola')
  assert.equal((await call('publish',form)).status,400)
  form.set('visibility','public')
  form.set('video',new Blob(['0000ftypdemo'],{type:'video/mp4'}),'demo.mp4')
  assert.equal((await (await call('publish',form)).json()).count,2)
  const [one,two]=await jobs()
  assert.ok(one.batch&&one.batch===two.batch)
  assert.notEqual(one.account,two.account)
  assert.ok(one.hasVideo&&two.hasVideo)
  assert.equal((await call('cancel',one)).status,200)
  assert.deepEqual(await jobs(),[two])
  assert.equal((await call('cancel',two)).status,200)
  form.delete('destinations');form.delete('video');form.set('text','Prueba')
  assert.equal((await call('disconnect',{account:'studio'})).status,200)
 })
 assert.equal((await call('publish',form)).status,200)
 const [j]=await jobs();assert.equal(j.state,'draft')
 assert.equal((await call('disconnect',{account})).status,409)
 assert.deepEqual(await jobs(),[j])
 assert.equal((await call('schedule',{...j,due:1,scheduled:'1'})).status,400)
 assert.equal((await call('schedule',{...j,visibility:'direct'})).status,400)
 assert.equal((await call('schedule',{...j,text:'Programado',due:Date.now()+120000})).status,200)
 assert.equal((await jobs())[0].state,'queued')
 assert.equal((await jobs())[0].text,'Programado')
 assert.equal((await call('disconnect',{account})).status,409)
 form.delete('draft')
 const [scheduled]=await jobs()
 assert.equal((await call('cancel',j)).status,409)
 assert.equal((await call('schedule',{...scheduled,due:''})).status,400)
 assert.equal((await call('pause',scheduled)).status,200)
 const [paused]=await jobs()
 assert.equal(paused.state,'draft')
 assert.equal(paused.due,scheduled.due)
 assert.equal((await call('schedule',{...paused,draft:'1',text:'Nuevo texto',due:0})).status,200)
 const [edited]=await jobs()
 assert.equal(edited.due,scheduled.due)
 assert.notEqual(edited.revision,paused.revision)
 assert.equal((await call('schedule',paused)).status,409)
 assert.equal((await call('cancel',edited)).status,200)
 form.set('due','0');form.set('video',new Blob(['0000ftypdemo'],{type:'video/mp4'}),'demo.mp4')
 assert.equal((await call('publish',form)).status,200)
 await new Promise(r=>setTimeout(r,2400))
 const [sent]=await jobs();assert.equal(sent.state,'sent')
 assert.equal((await call('schedule',sent)).status,400)
 assert.equal((await call('edit',{...sent,text:'Nuevo'})).status,200)
 assert.equal((await call('edit',{...sent,text:'Versión obsoleta'})).status,409)
 assert.equal((await jobs())[0].text,'Nuevo')
 assert.equal((await (await call('inbox',{account})).json()).length,1)
 assert.equal((await call('reply',{account,id:'sample',text:'Hola'})).status,200)
 assert.equal((await call('disconnect',{account})).status,200)
 const afterDisconnect=await (await call('state')).json()
 assert.deepEqual(afterDisconnect.accounts,[])
 assert.deepEqual(afterDisconnect.jobs,[])
 await call('logout',{});assert.equal((await call('state')).status,401)
})
test('Mastodon registra OAuth, verifica PKCE y resuelve la identidad',async t=>{
 const callback='https://example.org/callback',state=nonce()
 let challenge
 t.mock.method(global,'fetch',async (url,opts)=>{
  assert.equal(new URL(url).origin,mast)
  if(url.endsWith('/apps')){
   assert.equal(opts.body.get('redirect_uris'),callback)
   return Response.json({client_id:'client',client_secret:'secret'})
  }
  if(url.endsWith('/token')){
   assert.equal(opts.body.get('code'),'test')
   assert.equal(createHash('sha256').update(opts.body.get('code_verifier')).digest('base64url'),challenge)
   return Response.json({access_token:'sample'})
  }
  assert.equal(opts.headers.Authorization,'Bearer sample')
  return Response.json({id:'123',acct:'aurora'})
 })
 const a=await authorize('mastodon',callback,state),url=new URL(a.url)
 assert.equal(url.searchParams.get('state'),state)
 assert.equal(url.searchParams.has('client_secret'),false)
 challenge=url.searchParams.get('code_challenge')
 const u=await connect(a,'test')
 assert.equal(u.name,'@aurora')
 assert.equal(u.secrets.instance,mast)
})
test('Mastodon conserva el video y la clave de envío',async t=>{
 const calls=[]
 t.mock.method(global,'fetch',async(url,opts)=>{
  calls.push(url)
  if(url.endsWith('/media')){
   assert.equal(opts.body.get('file').type,'video/mp4')
   return Response.json({id:'42',url:'https://example.org/sample'})
  }
  assert.equal(opts.headers['Idempotency-Key'],'job-a')
  assert.deepEqual(JSON.parse(opts.body).media_ids,['42'])
  return Response.json({id:'123'})
 })
 const result=await perform({provider:'mastodon'},{token:'test',instance:mast},'publish',{key:'job-a',text:'Demo',visibility:'unlisted'},new Blob(['0000ftypdemo'],{type:'video/mp4'}))
 assert.deepEqual(result,{id:'123',media:'42'})
 assert.equal(calls.length,2)
})
test('La cuenta de Mastodon queda vinculada a su servidor',async t=>{
 const network=t.mock.method(global,'fetch',()=>{throw Error()})
 await assert.rejects(perform({provider:'mastodon'},{instance:'https://example.invalid'},'inbox'),/Instancia/)
 assert.equal(network.mock.callCount(),0)
})
test('YouTube renueva el token antes de subir un video privado',async t=>{
 let saved
 t.mock.method(global,'fetch',async (url,opts)=>{
  if(url.endsWith('/token'))return Response.json({access_token:'renovado',expires_in:3600})
  assert.equal(opts.headers.Authorization,'Bearer renovado')
  const body=await opts.body.text()
  assert.match(body,/"privacyStatus":"private"/)
  assert.match(body,/ftypdemo/)
  return Response.json({id:'abc'})
 })
 const r=await perform({provider:'youtube'},{expires:0,refresh:'prueba'},'publish',{title:'Video',text:'Prueba',visibility:'private'},new Blob(['0000ftypdemo']),s=>saved=s.token)
 assert.equal(saved,'renovado');assert.equal(r.id,'abc')
})
test('YouTube conserva etiquetas y categoría al editar',async t=>{
 const snippet={title:'Demo',categoryId:'22',tags:['a'],description:'Antes'}
 t.mock.method(global,'fetch',async (url,opts)=>Response.json(opts.body?JSON.parse(opts.body):{items:[{snippet}]}))
 const r=await perform({provider:'youtube'},{expires:Date.now()+1e6,token:'demo'},'edit',{id:'abc',text:'Después'})
 assert.deepEqual(r.snippet,{...snippet,description:'Después'})
})
test('Mastodon mantiene la visibilidad directa en respuestas',async t=>{
 t.mock.method(global,'fetch',async (url,opts)=>Response.json(opts.body?JSON.parse(opts.body):{account:{acct:'demo'},visibility:'direct'}))
 const r=await perform({provider:'mastodon'},{token:'demo',instance:mast},'reply',{id:'42',text:'Hola'})
 assert.equal(r.visibility,'direct');assert.equal(r.status,'@demo Hola')
})
