const $=id=>document.getElementById(id),form=$('composer'),fields=form.elements
let state,active,mode='feed',timer
function notify(text){
 $('alert').textContent=text;$('alert').hidden=false
 clearTimeout(timer);timer=setTimeout(()=>$('alert').hidden=true,6000)
}
window.onunhandledrejection=e=>notify(e.reason.message)
async function api(path,data){
 const multi=data instanceof FormData
 const r=await fetch('/'+path,data?{method:'POST',headers:{'X-Redstor':'1'},body:multi?data:JSON.stringify(data)}:{})
 if(r.status===401){
  if(state){location.replace('/');throw Error('Sesión vencida')}
  $('panel').hidden=$('logout').hidden=true;$('login').hidden=false;clearInterval(poll)
  if(path==='state')return
  throw Error('Verificá la clave')
 }
 if(r.status===413)throw Error('El servidor rechazó el tamaño del archivo.')
 if(r.status===429)throw Error('Esperá un minuto antes de reintentar.')
 const result=await r.json()
 if(!r.ok)throw Error(result.error||'Esperá un minuto antes de reintentar')
 return result
}
$('login').onsubmit=async e=>{e.preventDefault();await api('login',{key:e.target.elements.key.value});location.reload()}
$('logout').onclick=async()=>{await api('logout',{});location.reload()}
for(const provider of ['youtube','mastodon'])$(provider).onclick=async()=>{location.href=(await api('connect',{provider})).url}
$('disconnect').onclick=async()=>{
 if(state.jobs.some(j=>j.account===active.id&&j.state!=='sent')){
  return notify('Antes de desconectar, resolvé los borradores, los envíos pendientes y los registros en revisión.')
 }
 if(confirm('¿Desconectar '+active.name+' y borrar su historial local? Revocá también el acceso en la red social.')){await api('disconnect',{account:active.id});location.reload()}
}
function node(tag,text){const el=document.createElement(tag);el.textContent=text;return el}
function action(box,label,fn){
 const b=node('button',label);box.append(b)
 b.onclick=async()=>{b.disabled=true;try{await fn()}finally{b.disabled=false}}
}
const names={queued:'En cola',sending:'Enviando',sent:'Aceptado',review:'Revisar',draft:'Borrador'}
const visibility={public:'Público',private:'Privado',direct:'Mensaje directo',unlisted:'Sin listar'}
const revision=$('revision'),editor=$('editor')
$('close').onclick=()=>editor.close()
function revise(j,keepDraft=false){
 const sent=j.state==='sent',yt=active.provider==='youtube',f=revision.elements
 $('heading').textContent=sent?'Editar descripción':keepDraft?'Editar borrador':'Programar envío'
 $('destination').textContent=active.name+' · '+visibility[j.visibility]
 $('newTitle').hidden=sent||!yt
 $('dateLabel').hidden=sent||keepDraft
 f.title.value=j.title;f.text.value=j.text
 const d=new Date(j.due)
 f.when.value=!sent&&!keepDraft&&j.due>Date.now()?new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16):''
 const label=()=>$('apply').textContent=sent||keepDraft?'Guardar cambios':f.when.value?'Programar':'Enviar ahora'
 f.when.oninput=label;label()
 revision.onsubmit=async event=>{
  event.preventDefault()
  const due=f.when.value?new Date(f.when.value).getTime():Date.now()
  if(f.when.value&&due<=Date.now())return window.alert('Elegí una fecha futura.')
  if(j.state==='review'&&!confirm('¿Verificaste en la red que el envío anterior no se publicó? Podrías duplicarlo.'))return
  if(!sent&&!keepDraft&&!f.when.value&&!confirm('¿Enviar ahora a '+active.name+'?'))return
  $('apply').disabled=true
  try{
   await api(sent?'edit':'schedule',{account:j.account,id:j.id,text:f.text.value,title:f.title.value,visibility:j.visibility,due,scheduled:f.when.value?'1':'0',draft:keepDraft?'1':'0',confirmed:j.state==='review'})
   editor.close();await refresh();notify('Cambios guardados')
  }catch(error){window.alert(error.message)}
  finally{$('apply').disabled=false}
 }
 editor.showModal()
}
function tab(name){
 mode=name
 for(const id of ['feed','agenda','inbox'])$(id).className=id===name?'active':''
}
function feed(agenda=false){
 tab(agenda?'agenda':'feed')
 const list=$('items');list.replaceChildren()
 const order=['review','sending','queued','draft','sent']
 const jobs=state.jobs.filter(x=>x.account===active.id).sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state)||(a.state==='queued'?a.due-b.due:b.due-a.due))
 let day
 if(agenda)list.append(node('p','Hora local · '+Intl.DateTimeFormat().resolvedOptions().timeZone))
 for(const j of jobs){
 if(agenda){
  if(j.state!=='queued')continue
  const label=new Date(j.due).toLocaleDateString('es',{dateStyle:'full'})
  if(day!==label){list.append(node('h3',label));day=label}
 }
 const box=node('section','');box.className='entry'
 const row=node('div','');row.className='row'
 row.append(node('em',names[j.state]),node('time',new Date(j.due).toLocaleString()))
 box.append(row,node('strong',j.title),node('p',j.text),node('p',visibility[j.visibility]))
 if(j.state==='review')box.append(node('p',(j.error||'Envío interrumpido')+' · Comprobá el resultado en la red antes de reintentar.'))
 if(j.state==='draft')action(box,'Editar',()=>revise(j,true))
 if(['queued','review','draft'].includes(j.state)){
  action(box,j.state==='review'?'Reintentar':j.state==='draft'?'Preparar envío':'Reprogramar',()=>revise(j))
  action(box,j.state==='queued'?'Cancelar':'Descartar',async()=>{
   if(confirm('¿Eliminar este registro y su archivo de Redstor?')){await api('cancel',{account:j.account,id:j.id});await refresh()}
  })
 }
 if(j.state==='sent'&&j.visibility!=='direct')action(box,'Editar descripción',()=>revise(j))
 list.append(box)
 }
 if(agenda&&!day)list.append(node('p','No hay envíos programados.'))
 if(!list.children.length)list.append(node('p','Acá vas a ver tus publicaciones y los próximos envíos.'))
}
$('feed').onclick=()=>feed()
$('agenda').onclick=()=>feed(true)
$('inbox').onclick=async()=>{
 const account=active.id;tab('inbox')
 const list=$('items');list.replaceChildren(node('p','Cargando…'))
 let messages
 try{messages=await api('inbox',{account})}
 catch(error){if(active?.id===account&&mode==='inbox')list.replaceChildren(node('p',error.message+' · Volvé a abrir la bandeja para reintentar.'));return}
 if(active?.id!==account||mode!=='inbox')return
 list.replaceChildren(node('p',messages.length?'Mensajes y comentarios recientes':'Sin mensajes recientes'))
 for(const m of messages){
 const box=node('section','');box.className='entry'
 box.append(node('strong',m.author),node('p',m.text),node('p',m.visibility||'Público'))
 action(box,'Responder',async()=>{
 const text=prompt('Respuesta a '+m.author+' · '+(m.visibility||'pública'))
 if(text){await api('reply',{account,id:m.id,text});notify('Respuesta enviada')}})
 list.append(box)
 }
}
function select(){
 active=state.accounts.find(a=>a.id===$('accounts').value)
 $('workspace').hidden=$('disconnect').hidden=!active
 $('notice').textContent=!active?'Conectá una cuenta para empezar.':active.provider==='demo'?'Modo de prueba · Los envíos son simulados y no salen de Redstor.':'Cuenta seleccionada · '+active.name
 if(!active)return
 form.reset()
 const yt=active.provider==='youtube'
 $('titleLabel').hidden=!yt;fields.title.required=fields.video.required=yt
 fields.visibility.replaceChildren(...(yt?[['Privado','private'],['No listado','unlisted'],['Público','public']]:[['Público','public'],['Sin listar','unlisted'],['Mensaje directo','direct']]).map(x=>new Option(...x)))
 update();feed()
}
function update(){
 $('warning').textContent=fields.visibility.value==='direct'?'Empezá con @usuario@servidor y un espacio. Todas las menciones reciben el mensaje. Sin cifrado de extremo a extremo.':''
 $('submit').textContent=fields.when.value?'Programar →':fields.visibility.value==='direct'?'Enviar mensaje →':'Publicar ahora →'
}
form.oninput=update
$('accounts').onchange=select
form.onsubmit=async e=>{
 e.preventDefault()
 const draft=e.submitter===$('draft'),when=fields.when.value
 if(!draft&&when&&new Date(when).getTime()<=Date.now())return notify('Elegí una fecha futura.')
 if(fields.video.files[0]?.size>64*1024*1024)return notify('El MP4 supera los 64 MiB.')
 if(!draft&&active.provider!=='demo'&&!confirm((when?'¿Programar para '+new Date(when).toLocaleString():'¿Enviar ahora')+' en '+active.name+' · '+visibility[fields.visibility.value]+'?'))return
 const data=new FormData(form);data.set('account',active.id);data.set('due',when?new Date(when).getTime():Date.now());data.set('draft',draft?'1':'0');data.set('scheduled',when?'1':'0')
 $('submit').disabled=$('draft').disabled=$('accounts').disabled=true
 try{await api('publish',data);form.reset();update();mode='feed';await refresh();notify(draft?'Borrador guardado':'Guardado en la cola')}
 finally{$('submit').disabled=$('draft').disabled=$('accounts').disabled=false}
}
async function refresh(){
 const next=await api('state');if(!next)return
 const changed=JSON.stringify(state?.accounts)!==JSON.stringify(next.accounts)
 state=next;$('login').hidden=true;$('panel').hidden=$('logout').hidden=false
 $('mastodon').disabled=state.memory;$('disconnect').disabled=state.memory
 $('youtube').disabled=!state.google;$('youtube').title=state.google?'':'Configurá Google en el servidor'
 if(changed){
 $('accounts').replaceChildren(...state.accounts.map(a=>new Option(a.name+' · '+a.provider,a.id)));select()
 }else if(active&&mode!=='inbox')feed(mode==='agenda')
}
const poll=setInterval(()=>{if(state?.jobs.some(j=>['queued','sending'].includes(j.state)))refresh()},4000)
if(location.search==='?oauth=cancelled'){notify('Conexión cancelada.');history.replaceState(null,'','/')}
if(location.search==='?oauth=failed'){notify('No se pudo conectar. Revisá los permisos y la configuración OAuth.');history.replaceState(null,'','/')}
refresh()
