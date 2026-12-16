// Run from the repository root with a local Chromium executable as argument.
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'

const chrome=process.argv[2]
if(!chrome)throw Error('Indicate the path to Chrome or Chromium.')
const dir=mkdtempSync(join(tmpdir(),'redstor-ui-'))
const html=readFileSync('public/index.html','utf8')
const fixture=`
window.onerror=(message,source,line)=>{document.body.dataset.failure=message+' at '+line}
const example={
 memory:true,google:false,
 accounts:[{id:'demo',name:'Estudio Aurora',provider:'demo'},{id:'studio',name:'Radio Sur',provider:'demo'}],
 jobs:[
  {id:'a',account:'demo',title:'',text:'Tres ideas para fotografiar la ciudad al atardecer. Hoy a las 19 h, detrás de cámara.',state:'queued',visibility:'public',due:Date.UTC(2030,4,18,19)},
  {id:'b',account:'demo',title:'',text:'¿Qué tema te gustaría ver en el próximo tutorial de edición?',state:'draft',visibility:'unlisted',due:Date.UTC(2030,4,17,15)},
  {id:'c',account:'demo',title:'',text:'Ya está disponible la guía de iluminación natural.',state:'sent',visibility:'public',due:Date.UTC(2030,4,16,11)}
 ]
}
window.fetch=async path=>{
 if(path!=='/state')throw Error('Unexpected request')
 return {status:200,ok:true,json:async()=>structuredClone(example)}
}
window.addEventListener('load',()=>{
 const el=id=>document.getElementById(id)
 const count=()=>document.querySelectorAll('.entry').length
 let stage=0
 const check=value=>{stage++;if(!value)throw Error('UI check '+stage+' failed, count '+count()+' width '+document.documentElement.scrollWidth+'/'+innerWidth)}
 check(count()===3)
 el('search').value='EDICION'
 el('search').dispatchEvent(new Event('input'))
 check(count()===1&&el('items').innerText.includes('tutorial'))
 el('search').value=''
 el('filter').value='queued'
 el('filter').dispatchEvent(new Event('change'))
 check(count()===1&&el('items').innerText.includes('Volver a borrador'))
 el('agenda').click()
 check(count()===1&&el('filter').hidden)
 el('toggleMonth').click()
 check(el('days').querySelectorAll('button').length===31&&count()===1)
 el('days').querySelector('button em').click()
 check(count()===1)
 if(!el('useDay').hidden){
  el('useDay').click()
  check(el('composer').elements.when.value.startsWith('2030-05'))
  el('alert').hidden=true
 }
 el('next').click()
 check(count()===0&&el('export').disabled)
 el('previous').click()
 check(count()===1&&!el('export').disabled)
 const calendar=calendarText([example.jobs[0]])
 check(calendar.includes('DTSTART:20300518T190000Z')&&!calendar.includes('fotografiar')&&!calendar.includes('Aurora'))
 el('toggleMonth').click()
 el('filter').value=''
 el('feed').click()
 check(count()===3&&document.documentElement.scrollWidth<=innerWidth)
 el('composer').elements.text.value='Este viernes abrimos el estudio. Compartí tus fotos con #EstudioAurora'
 el('composer').dispatchEvent(new Event('input'))
 el('multi').open=true
 const other=el('destinations').querySelector('input')
 other.click()
 check(el('destCount').textContent.includes('2 destinos'))
 el('submit').click()
 check(el('previewTargets').children.length===2)
 check(el('preview').open&&el('previewText').textContent.includes('viernes'))
 el('preview').close('back')
 const audience=el('composer').elements.visibility
 audience.value='direct';audience.dispatchEvent(new Event('input',{bubbles:true}))
 check(!other.checked&&other.disabled)
 audience.value='public';audience.dispatchEvent(new Event('input',{bubbles:true}))
 check(!other.disabled&&!other.checked)
 el('multi').open=false;el('alert').hidden=true
 el('advanced').click()
 check(el('drawer').open&&el('stats').innerText.includes('Borrador'))
 el('tomorrow').click()
 check(el('composer').elements.when.value.endsWith('09:00'))
 el('advanced').click()
 el('until').value='2020-01-01'
 el('until').dispatchEvent(new Event('change'))
 check(count()===0)
 el('clearFilters').click()
 check(!el('from').max&&!el('until').min)
 el('compact').click()
 check(document.body.classList.contains('dense'))
 el('compact').click()
 el('clearTime').click()
 el('composer').elements.when.blur()
 check(count()===3&&!el('drawer').open)
 if(location.hash==='#month'){el('agenda').click();el('toggleMonth').click()}
 document.body.dataset.check='passed'
})`
try{
 const page=html.replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+readFileSync('public/style.css','utf8')+'</style>')
  .replace('<script defer src="/app.js"></script>','')
  .replace('</body>',()=>'<script>'+fixture+'</script><script>'+readFileSync('public/app.js','utf8')+'</script></body>')
 const file=join(dir,'ui.html')
 writeFileSync(file,page)
 for(const size of ['500,900','900,850','1280,850','1280,1160']){
  const month=size==='1280,1160'
  const capture=size.startsWith('1280')&&process.argv.includes('--capture')
  if(capture)mkdirSync('docs',{recursive:true})
  const args=['--headless','--disable-background-networking','--disable-sync','--no-first-run','--no-default-browser-check',
   '--user-data-dir='+join(dir,'profile'),'--window-size='+size,'--force-device-scale-factor=1','--dump-dom',
   ...(capture?['--screenshot='+resolve(month?'docs/agenda.png':'docs/panel.png')]:[]),pathToFileURL(file).href+(month?'#month':'')]
  const result=spawnSync(chrome,args,{encoding:'utf8',timeout:30000,windowsHide:true})
  if(result.error)throw result.error
  if(result.status!==0||!result.stdout.includes('data-check="passed"'))throw Error('UI failed at '+size+' '+result.stdout.match(/<body[^>]*>/)?.[0]+' '+result.status)
  console.log('Panel OK '+size)
 }
}finally{
 rmSync(dir,{recursive:true,force:true,maxRetries:6,retryDelay:250})
}
