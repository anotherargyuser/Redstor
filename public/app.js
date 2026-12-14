const $=id=>document.getElementById(id),form=$('composer'),fields=form.elements
let state,active,mode='feed',timer
function notify(text){
 if($('drawer').open)$('drawer').close()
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
 if(r.status===409&&data)await refresh()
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
   await api(sent?'edit':'schedule',{account:j.account,id:j.id,revision:j.revision,text:f.text.value,title:f.title.value,visibility:j.visibility,due,scheduled:f.when.value?'1':'0',draft:keepDraft?'1':'0',confirmed:j.state==='review'})
   editor.close();await refresh();notify('Cambios guardados')
  }catch(error){window.alert(error.message)}
  finally{$('apply').disabled=false}
 }
 editor.showModal()
}
function tab(name){
 mode=name
 $('filters').hidden=name==='inbox'
 $('filter').hidden=name==='agenda'
 for(const id of ['feed','agenda','inbox']){
  $(id).className=id===name?'active':''
  $(id).setAttribute('aria-pressed',String(id===name))
 }
}
function localDate(date){
 return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
function resetRange(){
 $('from').value=$('until').value=''
 $('from').max=$('until').min=''
}
function feed(agenda=false){
 tab(agenda?'agenda':'feed')
 const list=$('items');list.replaceChildren()
 const order=['review','sending','queued','draft','sent']
 const status=agenda?'queued':$('filter').value
 const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 const query=normalize($('search').value.trim())
 const from=$('from').value,until=$('until').value
 $('range').hidden=!from&&!until
 const jobs=state.jobs.filter(x=>x.account===active.id&&(!status||x.state===status)&&
  (!from||localDate(new Date(x.due)).slice(0,10)>=from)&&(!until||localDate(new Date(x.due)).slice(0,10)<=until)&&
  (!query||normalize(x.title+' '+x.text).includes(query)))
  .sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state)||(a.state==='queued'?a.due-b.due:b.due-a.due))
 if(!agenda&&$('sort').value!=='state')jobs.sort((a,b)=>($('sort').value==='asc'?1:-1)*(a.due-b.due))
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
 const badge=node('em',names[j.state]);badge.className=j.state
 row.append(badge,node('time',new Date(j.due).toLocaleString('es-AR',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})),node('span',visibility[j.visibility]))
 box.append(row,node('strong',j.title),node('p',j.text))
 if(j.state==='review')box.append(node('p',(j.error||'Envío interrumpido')+' · Comprobá el resultado en la red antes de reintentar.'))
 if(j.state==='draft')action(box,'Editar',()=>revise(j,true))
 if(j.state==='queued')action(box,'Volver a borrador',async()=>{
  await api('pause',{account:j.account,id:j.id,revision:j.revision})
  resetRange();$('filter').value='draft';$('search').value='';mode='feed'
  await refresh();notify('Envío pausado. El borrador conserva el archivo y la fecha.')
 })
 if(['queued','review','draft'].includes(j.state)){
  action(box,j.state==='review'?'Reintentar':j.state==='draft'?'Preparar envío':'Reprogramar',()=>revise(j))
  action(box,'Eliminar',async()=>{
   if(confirm('¿Eliminar definitivamente este registro y su archivo de Redstor?')){await api('cancel',{account:j.account,id:j.id,revision:j.revision});await refresh()}
  })
 }
 if(j.state==='sent'&&j.visibility!=='direct')action(box,'Editar descripción',()=>revise(j))
 list.append(box)
 }
 if(agenda&&!day)list.append(node('p','No hay envíos programados.'))
 if(!jobs.length&&(query||(!agenda&&status)))list.replaceChildren(node('p','No hay resultados. Probá otro texto o estado.'))
 if(!list.children.length)list.append(node('p','Acá vas a ver tus publicaciones y los próximos envíos.'))
}
$('search').oninput=()=>feed(mode==='agenda')
$('filter').onchange=()=>feed()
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
 resetRange()
 $('filter').value='';$('search').value=''
 active=state.accounts.find(a=>a.id===$('accounts').value)
 $('start').hidden=!!active;$('accounts').hidden=!active
 $('workspace').hidden=$('disconnect').hidden=!active
 $('notice').textContent=!active?'Conectá una cuenta para empezar.':active.provider==='demo'?'Modo demo · Los envíos son simulados.':'Publicando como '+active.name
 if(!active)return
 form.reset()
 const yt=active.provider==='youtube'
 $('titleLabel').hidden=!yt;fields.title.required=yt
 $('attach').lastChild.textContent=yt?'Adjuntar MP4 obligatorio':'Adjuntar MP4'
 fields.visibility.replaceChildren(...(yt?[['Privado','private'],['No listado','unlisted'],['Público','public']]:[['Público','public'],['Sin listar','unlisted'],['Mensaje directo','direct']]).map(x=>new Option(...x)))
 update();feed()
}
function update(){
 $('counter').textContent=fields.text.value.length+' / 5000'
 const file=fields.video.files[0]
 $('fileInfo').hidden=!file
 $('fileName').textContent=file?file.name+' · '+(file.size/1048576).toFixed(1)+' MiB':''
 $('warning').textContent=fields.visibility.value==='direct'?'Empezá con @usuario@servidor y un espacio. Todas las menciones reciben el mensaje. Sin cifrado de extremo a extremo.':''
 $('submit').textContent=fields.when.value?'Programar →':fields.visibility.value==='direct'?'Enviar mensaje →':'Publicar ahora →'
}
form.oninput=update
$('accounts').onchange=()=>{
 if(active&&(fields.text.value||fields.title.value||fields.video.files.length||fields.when.value)&&
    !confirm('Si cambiás de cuenta perderás lo que todavía no guardaste. ¿Continuar?')){
  $('accounts').value=active.id
  return
 }
 select()
}
form.onsubmit=async e=>{
 e.preventDefault()
 const draft=e.submitter===$('draft'),when=fields.when.value
 if(active.provider==='youtube'&&!fields.video.files.length)return notify('Adjuntá un video MP4 para YouTube.')
 if(draft&&$('askDraft').checked&&!confirm('¿Guardar el borrador en '+active.name+'?'))return
 if(!draft&&when&&new Date(when).getTime()<=Date.now())return notify('Elegí una fecha futura.')
 if(fields.video.files[0]?.size>64*1024*1024)return notify('El MP4 supera los 64 MiB.')
 if(!draft&&active.provider!=='demo'&&!confirm((when?'¿Programar para '+new Date(when).toLocaleString():'¿Enviar ahora')+' en '+active.name+' · '+visibility[fields.visibility.value]+'?'))return
 const data=new FormData(form);data.set('account',active.id);data.set('due',when?new Date(when).getTime():Date.now());data.set('draft',draft?'1':'0');data.set('scheduled',when?'1':'0')
 $('submit').disabled=$('draft').disabled=$('accounts').disabled=true
 try{await api('publish',data);form.reset();update();mode='feed';resetRange();$('filter').value='';$('search').value='';await refresh();notify(draft?'Borrador guardado':'Guardado en la cola')}
 finally{$('submit').disabled=$('draft').disabled=$('accounts').disabled=false}
}
let refreshId=0
async function refresh(background=false){
 const id=++refreshId
 const next=await api('state');if(!next||id!==refreshId)return
 const changed=JSON.stringify(state?.accounts)!==JSON.stringify(next.accounts)
 if(background&&!changed&&JSON.stringify(next.jobs)===JSON.stringify(state.jobs))return
 state=next;$('login').hidden=true;$('tools').hidden=$('panel').hidden=$('logout').hidden=false
 $('mastodon').disabled=state.memory;$('disconnect').disabled=state.memory
 $('youtube').disabled=!state.google;$('youtube').title=state.google?'':'Configurá Google en el servidor'
 if(changed){
 $('accounts').replaceChildren(...state.accounts.map(a=>new Option(a.name+' · '+a.provider,a.id)))
 const retained=state.accounts.find(a=>a.id===active?.id)
 if(!retained)return select()
 active=retained;$('accounts').value=active.id
 if(mode!=='inbox')feed(mode==='agenda')
 }else if(active&&mode!=='inbox')feed(mode==='agenda')
}
const poll=setInterval(()=>{if(state?.jobs.some(j=>['queued','sending'].includes(j.state)))refresh(true)},4000)
if(location.search==='?oauth=cancelled'){notify('Conexión cancelada.');history.replaceState(null,'','/')}
if(location.search==='?oauth=failed'){notify('No se pudo conectar. Revisá los permisos y la configuración OAuth.');history.replaceState(null,'','/')}
$('today').textContent=new Date().toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long'})
$('attach').onclick=()=>fields.video.click()
$('removeFile').onclick=()=>{fields.video.value='';update()}
fields.video.onchange=update
for(const id of ['compact','askDraft']){
 try{$(id).checked=localStorage.getItem('redstor.'+id)==='1'}catch{}
 $(id).onchange=()=>{
  document.body.classList.toggle('dense',$('compact').checked)
  try{localStorage.setItem('redstor.'+id,$(id).checked?'1':'0')}catch{}
 }
}
document.body.classList.toggle('dense',$('compact').checked)
$('start').onclick=$('advanced').onclick=()=>{
 const jobs=state.jobs.filter(j=>j.account===active?.id)
 $('stats').textContent=Object.entries(names).map(([key,label])=>label+' · '+jobs.filter(j=>j.state===key).length).join('   /   ')
 $('connection').textContent=active?active.name+' · '+active.provider:'Sin cuentas vinculadas'
 $('help').textContent=state.memory?'Las conexiones están desactivadas en la demo.':'Servidor Mastodon · '+state.mast+(state.google?'':' · Para habilitar YouTube, configurá GOOGLE_ID y GOOGLE_SECRET en el servidor.')
 $('zone').textContent=Intl.DateTimeFormat().resolvedOptions().timeZone
 $('storage').textContent=state.memory?'Demo en memoria. Al cerrar el servidor se pierde la sesión y su contenido.':'SQLite persistente · Textos y videos en cola cifrados.'
 for(const id of ['hour','tomorrow','clearTime'])$(id).disabled=!active
 $('drawer').showModal()
}
$('done').onclick=()=>$('drawer').close()
for(const id of ['hour','tomorrow','clearTime'])$(id).onclick=()=>{
 const d=new Date(Date.now()+3600000)
 if(id==='tomorrow'){d.setTime(Date.now());d.setDate(d.getDate()+1);d.setHours(9,0,0,0)}
 fields.when.value=id==='clearTime'?'':localDate(d)
 update();$('drawer').close();fields.when.focus()
}
function refilter(){if(active&&mode!=='inbox')feed(mode==='agenda')}
for(const id of ['sort','from','until'])$(id).onchange=()=>{
 if($('from').value&&$('until').value&&$('from').value>$('until').value){
  $(id).value=''
  window.alert('La fecha de inicio debe ser anterior o igual a la de fin.')
 }
 $('until').min=$('from').value
 $('from').max=$('until').value
 refilter()
}
$('range').onclick=$('clearFilters').onclick=()=>{
 resetRange();$('filter').value='';$('search').value='';$('sort').value='state';refilter()
}
refresh()
