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
 $('scheduleTools').hidden=name!=='agenda'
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
 let jobs=state.jobs.filter(x=>x.account===active.id&&(!status||x.state===status)&&
  (!from||localDate(new Date(x.due)).slice(0,10)>=from)&&(!until||localDate(new Date(x.due)).slice(0,10)<=until)&&
  (!query||normalize(x.title+' '+x.text).includes(query)))
  .sort((a,b)=>order.indexOf(a.state)-order.indexOf(b.state)||(a.state==='queued'?a.due-b.due:b.due-a.due))
 if(agenda){
  if(!$('calendar').hidden)jobs=drawMonth(jobs)
  $('export').disabled=!jobs.length
  $('export').onclick=()=>exportAgenda(jobs)
 }
 if(!agenda&&$('sort').value!=='state')jobs.sort((a,b)=>($('sort').value==='asc'?1:-1)*(a.due-b.due))
 let day
 const groups=new Map()
 for(const job of state.jobs){
  if(!job.batch)continue
  if(!groups.has(job.batch))groups.set(job.batch,[])
  groups.get(job.batch).push(job)
 }
 if(agenda)list.append(node('p',jobs.length+' en cola · Horarios locales'))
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
 if(j.batch){
  const siblings=groups.get(j.batch)
  const details=node('details','');details.className='batch'
  details.append(node('summary','Destinos · '+siblings.filter(s=>s.state==='sent').length+' de '+siblings.length+' aceptados'))
  for(const s of siblings){
   const target=state.accounts.find(a=>a.id===s.account)
   if(target)details.append(node('p',accountLabel(target)+' · '+names[s.state]))
  }
  box.append(details)
 }
 if(j.hasVideo)row.append(node('small','MP4'))
 if(['draft','queued','sent'].includes(j.state)&&!(active.provider==='youtube'&&j.state==='sent')){
  action(box,'Duplicar',async()=>{
   const note=j.hasVideo?'También se copiará el MP4.':j.state==='sent'?'Solo se copiará el texto.':''
   if(!confirm('¿Crear un borrador independiente sin programarlo? '+note))return
   const account=j.account
   await api('duplicate',{account,id:j.id,revision:j.revision})
   if(active?.id===account){resetRange();$('filter').value='draft';$('search').value='';$('sort').value='desc';mode='feed'}
   await refresh();notify('Copia guardada como borrador.')
  })
 }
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
let monthCursor,selectedDay=''
const dayKey=date=>localDate(date).slice(0,10)
function resetMonth(){
 $('calendar').hidden=true
 $('toggleMonth').textContent='Ver mes'
 selectedDay=''
 monthCursor=null
}
function showMonth(date,selection=''){
 monthCursor=new Date(date.getFullYear(),date.getMonth(),1,12)
 selectedDay=selection
 feed(true)
}
function drawMonth(jobs){
 const year=monthCursor.getFullYear(),month=monthCursor.getMonth()
 const prefix=dayKey(monthCursor).slice(0,7)
 const counts=new Map()
 for(const j of jobs){
  const key=dayKey(new Date(j.due))
  counts.set(key,(counts.get(key)||0)+1)
 }
 $('month').textContent=monthCursor.toLocaleDateString('es-AR',{month:'long',year:'numeric'})
 const grid=$('days')
 grid.replaceChildren(...['Lu','Ma','Mi','Ju','Vi','Sá','Do'].map(s=>node('span',s)))
 const today=dayKey(new Date())
 $('useDay').hidden=!selectedDay||selectedDay<today
 for(let i=1;i<=new Date(year,month+1,0).getDate();i++){
  const date=new Date(year,month,i,12),key=dayKey(date),count=counts.get(key)||0
  const b=node('button',i)
  if(i===1)for(let k=0;k<(date.getDay()+6)%7;k++)grid.append(node('span',''))
  b.setAttribute('aria-label',date.toLocaleDateString('es-AR',{dateStyle:'long'})+' · '+count+' en cola')
  b.setAttribute('aria-pressed',String(selectedDay===key))
  if(today===key)b.setAttribute('aria-current','date')
  if(count)b.append(node('em',count))
  b.onclick=()=>showMonth(date,selectedDay===key?'':key)
  grid.append(b)
 }
 return jobs.filter(j=>dayKey(new Date(j.due)).startsWith(selectedDay||prefix))
}
$('toggleMonth').onclick=()=>{
 if(!$('calendar').hidden){resetMonth();feed(true);return}
 $('calendar').hidden=false
 $('toggleMonth').textContent='Ver lista'
 const next=state.jobs.filter(j=>j.account===active.id&&j.state==='queued').sort((a,b)=>a.due-b.due)[0]
 showMonth($('from').value?new Date($('from').value+'T12:00'):new Date(next?.due??Date.now()))
}
for(const [id,step] of [['previous',-1],['next',1]]){
 $(id).onclick=()=>showMonth(new Date(monthCursor.getFullYear(),monthCursor.getMonth()+step,1,12))
}
$('todayButton').onclick=()=>showMonth(new Date(),dayKey(new Date()))
$('allDays').onclick=()=>showMonth(monthCursor)
$('useDay').onclick=()=>{
 const time=fields.when.value.slice(11)||'09:00'
 const target=new Date(selectedDay+'T'+time)
 if(target.getTime()<=Date.now()){
  const later=new Date(Date.now()+15*60000)
  if(dayKey(later)!==selectedDay)return notify('Elegí una hora futura desde el editor.')
  fields.when.value=localDate(later)
 }else fields.when.value=localDate(target)
 update()
 fields.when.focus()
 notify('Fecha preparada. Revisá la hora antes de programar.')
}

// Keep unpublished text, account names and attachments out of calendar files.
function calendarText(jobs){
 const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'')
 const now=stamp(Date.now())
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Redstor//Agenda//ES']
 for(const job of jobs){
  lines.push('BEGIN:VEVENT','UID:'+job.id+'@redstor.local','DTSTAMP:'+now,
   'DTSTART:'+stamp(job.due),'SUMMARY:Redstor - Publicación programada','CLASS:PRIVATE','END:VEVENT')
 }
 return [...lines,'END:VCALENDAR',''].join('\r\n')
}
function exportAgenda(jobs){
 const a=node('a','')
 a.href=URL.createObjectURL(new Blob([calendarText(jobs)],{type:'text/calendar;charset=utf-8'}))
 a.download='redstor-'+dayKey(new Date())+'.ics'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 notify('Agenda exportada sin textos ni videos. Es una copia, no se sincroniza.')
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
function accountLabel(a){return a.name+' · '+a.provider}
function targets(){
 const checked=new Set(Array.from($('destinations').querySelectorAll('input:checked'),el=>el.value))
 return [active,...state.accounts.filter(a=>checked.has(a.id))]
}
function buildTargets(){
 const others=state.accounts.filter(a=>a.id!==active.id&&(a.provider==='demo')===(active.provider==='demo'))
 $('multi').hidden=!others.length
 $('multi').open=false
 $('primaryAccount').textContent='Principal · '+accountLabel(active)
 $('destinations').replaceChildren()
 for(const account of others){
  const label=node('label',accountLabel(account))
  const input=document.createElement('input')
  input.type='checkbox';input.value=account.id
  label.prepend(input);$('destinations').append(label)
 }
}
function select(){
 resetMonth()
 resetRange()
 $('filter').value='';$('search').value=''
 active=state.accounts.find(a=>a.id===$('accounts').value)
 $('start').hidden=!!active;$('accounts').hidden=!active
 $('workspace').hidden=$('disconnect').hidden=!active
 $('notice').textContent=!active?'Conectá una cuenta para empezar.':active.provider==='demo'?'Modo demo · Los envíos son simulados.':'Publicando como '+active.name
 if(!active)return
 form.reset()
 buildTargets()
 const yt=active.provider==='youtube'
 fields.visibility.replaceChildren(...(yt?[['Privado','private'],['No listado','unlisted'],['Público','public']]:[['Público','public'],['Sin listar','unlisted'],['Mensaje directo','direct']]).map(x=>new Option(...x)))
 update();feed()
}
function update(){
 const single=fields.visibility.value==='direct'
 const restricted=fields.visibility.value==='private'
 const options=$('destinations').querySelectorAll('input')
 let cleared=false
 for(const input of options){
  const account=state.accounts.find(a=>a.id===input.value)
  input.disabled=single||(restricted&&account.provider!=='youtube')
  if(input.disabled&&input.checked){input.checked=false;cleared=true}
 }
 if(cleared)notify('Se quitaron destinos incompatibles con la nueva visibilidad.')
 const chosen=targets()
 for(const input of options)if(chosen.length>=5&&!input.checked)input.disabled=true
 $('destCount').textContent=single?'Mensaje directo · solo cuenta principal':chosen.length>1?chosen.length+' destinos seleccionados':'Agregar destinos'
 const yt=chosen.some(a=>a.provider==='youtube')
 $('titleLabel').hidden=!yt;fields.title.required=yt
 $('attach').lastChild.textContent=yt?'Adjuntar MP4 obligatorio':'Adjuntar MP4'
 $('counter').textContent=fields.text.value.length+' / 5000'
 const file=fields.video.files[0]
 $('fileInfo').hidden=!file
 $('fileName').textContent=file?file.name+' · '+(file.size/1048576).toFixed(1)+' MiB':''
 $('warning').textContent=fields.visibility.value==='direct'?'Empezá con @usuario@servidor y un espacio. Todas las menciones reciben el mensaje. Sin cifrado de extremo a extremo.':''
 $('submit').textContent=fields.when.value?'Programar →':fields.visibility.value==='direct'?'Enviar mensaje →':'Publicar ahora →'
}
form.oninput=update
$('accounts').onchange=()=>{
 if(active&&(fields.text.value||fields.title.value||fields.video.files.length||fields.when.value||targets().length>1)&&
    !confirm('Si cambiás de cuenta perderás lo que todavía no guardaste. ¿Continuar?')){
  $('accounts').value=active.id
  return
 }
 select()
}
function confirmPublication(when,chosen,draft){
 const dialog=$('preview')
 const direct=fields.visibility.value==='direct'
 $('previewAccount').textContent=chosen.length===1?accountLabel(active):chosen.length+' destinos'
 $('previewTargets').replaceChildren(...(chosen.length>1?chosen.map(a=>node('li',accountLabel(a))):[]))
 $('previewDetails').textContent=visibility[fields.visibility.value]+' · '+(when?new Date(when).toLocaleString('es-AR')+' · '+Intl.DateTimeFormat().resolvedOptions().timeZone:'Envío inmediato')
 if(draft)$('previewDetails').textContent=visibility[fields.visibility.value]+' · Borradores sin envío'
 $('previewTitle').textContent=fields.title.required?fields.title.value:''
 $('previewText').textContent=fields.text.value
 $('previewVideo').textContent=$('fileName').textContent
 $('previewWarning').textContent=direct?'Todas las cuentas mencionadas recibirán el mensaje. No hay cifrado de extremo a extremo.':''
 $('confirmSend').textContent=draft?'Guardar borradores':active.provider==='demo'?'Simular envío':when?'Programar':direct?'Enviar mensaje':'Publicar ahora'
 dialog.returnValue=''
 return new Promise(resolve=>{
  dialog.onclose=()=>resolve(dialog.returnValue==='send')
  dialog.showModal()
 })
}
form.onsubmit=async e=>{
 e.preventDefault()
 const draft=e.submitter===$('draft'),when=fields.when.value
 const chosen=targets()
 if(fields.title.required&&!fields.video.files.length)return notify('Adjuntá un video MP4 para YouTube.')
 if(draft&&chosen.length===1&&$('askDraft').checked&&!confirm('¿Guardar el borrador en '+active.name+'?'))return
 if(!draft&&when&&new Date(when).getTime()<=Date.now())return notify('Elegí una fecha futura.')
 if(fields.video.files[0]?.size>64*1024*1024)return notify('El MP4 supera los 64 MiB.')
 const destination=active.id
 if((!draft||chosen.length>1)&&!await confirmPublication(when,chosen,draft))return
 if(active?.id!==destination)return notify('La cuenta cambió. Revisá el destino.')
 const data=new FormData(form);data.set('account',active.id);data.set('due',when?new Date(when).getTime():Date.now());data.set('draft',draft?'1':'0');data.set('scheduled',when?'1':'0')
 data.set('destinations',JSON.stringify(chosen.slice(1).map(a=>a.id)))
 if(!fields.title.required)data.set('title','')
 $('submit').disabled=$('draft').disabled=$('accounts').disabled=true
 try{const result=await api('publish',data);form.reset();$('multi').open=false;update();mode='feed';resetRange();$('filter').value='';$('search').value='';await refresh();notify((draft?'Borradores guardados · ':'En cola · ')+result.count)}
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
 if($('preview').open)$('preview').close('back')
 buildTargets();update()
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
