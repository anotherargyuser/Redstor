import {randomBytes,createHash} from 'node:crypto'
export const nonce=()=>randomBytes(32).toString('base64url')
export const google='https://oauth2.googleapis.com/token'
export const mast=new URL(process.env.MASTODON_ORIGIN||'https://mastodon.social').origin
if(!mast.startsWith('https://')) throw Error('Se requiere HTTPS')
const api='https://www.googleapis.com/youtube/v3/'
const form=o=>new URLSearchParams(o)
const json=o=>({headers:{'content-type':'application/json'},body:JSON.stringify(o)})
export async function request(url,opts={},token){
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(180000),...opts,
 headers:{...opts.headers,...(token?{Authorization:'Bearer '+token}:{})}})
 if(!r.ok)throw Error('API HTTP '+r.status)
 return r.status===204?{}:r.json()
}
export async function authorize(provider,callback,state){
 const yt=provider==='youtube'
 const scope=yt?'https://www.googleapis.com/auth/youtube.force-ssl':'read:accounts read:statuses read:notifications write:statuses write:media'
 let client_id=process.env.GOOGLE_ID,client_secret=process.env.GOOGLE_SECRET
 if(!yt)({client_id,client_secret}=await request(mast+'/api/v1/apps',{method:'POST',body:form({client_name:'Redstor',redirect_uris:callback,scopes:scope})}))
 if(!client_id||!client_secret)throw Error('Faltan credenciales')
 const verifier=nonce()
 const url=(yt?'https://accounts.google.com/o/oauth2/v2/auth':mast+'/oauth/authorize')+'?'+form({
 client_id,scope,state,redirect_uri:callback,response_type:'code',code_challenge_method:'S256',
 code_challenge:createHash('sha256').update(verifier).digest('base64url'),...(yt?{access_type:'offline',prompt:'consent'}:{})})
 return {url,provider,client_id,client_secret,callback,verifier}
}
export async function connect(a,code){
 const yt=a.provider==='youtube'
 const t=await request(yt?google:mast+'/oauth/token',{method:'POST',body:form({client_id:a.client_id,client_secret:a.client_secret,code,code_verifier:a.verifier,redirect_uri:a.callback,grant_type:'authorization_code'})})
 if(!t.access_token||yt&&!t.refresh_token)throw Error('Acceso incompleto')
 const profile=await request(yt?api+'channels?part=snippet&mine=true':mast+'/api/v1/accounts/verify_credentials',{},t.access_token)
 const user=yt?profile.items[0]:profile
 return {id:a.provider+'-'+user.id,name:yt?user.snippet.title:'@'+user.acct,provider:a.provider,
 secrets:{instance:yt?null:mast,token:t.access_token,refresh:t.refresh_token,expires:Date.now()+t.expires_in*1000,client_id:a.client_id,client_secret:a.client_secret}}
}
export async function perform(account,s,action,p={},file,save){
 const yt=account.provider==='youtube'
 if(!yt&&s.instance!==mast)throw Error('Instancia incorrecta')
 if(yt&&!(s.expires>Date.now()+60000)){
 const t=await request(google,{method:'POST',body:form({client_id:s.client_id,client_secret:s.client_secret,refresh_token:s.refresh,grant_type:'refresh_token'})})
 if(!t.access_token)throw Error()
 s.token=t.access_token;s.expires=Date.now()+t.expires_in*1000;save(s)
 }
 const call=(path,opts)=>request((yt?api:mast+'/api/')+path,opts,s.token)
 const post=o=>({method:'POST',...json(o)})
 const id=encodeURIComponent(p.id||'')
 if(action==='inbox'){
 if(yt)return (await call('commentThreads?part=snippet&textFormat=plainText&allThreadsRelatedToChannelId='+account.id.slice(8))).items.map(x=>{
 const c=x.snippet.topLevelComment
 return {id:c.id,author:c.snippet.authorDisplayName,text:c.snippet.textDisplay}})
 return (await call('v1/notifications?types[]=mention')).filter(n=>n.status).map(n=>({id:n.status.id,author:n.account.acct,text:n.status.content.replace(/<[^>]*>/g,' '),visibility:n.status.visibility}))
 }
 if(action==='reply'){
 if(yt)return call('comments?part=snippet',post({snippet:{parentId:p.id,textOriginal:p.text}}))
 const original=await call('v1/statuses/'+id)
 return call('v1/statuses',post({status:'@'+original.account.acct+' '+p.text,in_reply_to_id:p.id,visibility:original.visibility}))
 }
 if(action==='edit'){
 if(!yt)return call('v1/statuses/'+id,{method:'PUT',...json({status:p.text,media_ids:p.media?[p.media]:[]})})
 const {snippet}= (await call('videos?part=snippet&id='+id)).items[0]
 const {title,categoryId,tags,defaultLanguage,defaultAudioLanguage}=snippet
 return call('videos?part=snippet',{method:'PUT',...json({id:p.id,snippet:{title,categoryId,tags,defaultLanguage,defaultAudioLanguage,description:p.text}})})
 }
 if(action!=='publish')throw Error()
 if(yt){
 const boundary=nonce()
 const meta={snippet:{title:p.title,description:p.text},status:{privacyStatus:p.visibility}}
 const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: video/mp4\r\n\r\n',file,'\r\n--'+boundary+'--\r\n'])
 return request('https://www.googleapis.com/upload/youtube/v3/videos?part=snippet,status&uploadType=multipart',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body},s.token)
 }
 let media
 if(file){
 const body=new FormData();body.append('file',file,'video.mp4')
 let m=await call('v2/media',{method:'POST',body})
 for(let i=0;!m.url&&i<60;i++){
 await new Promise(r=>setTimeout(r,3000))
 m=await call('v1/media/'+m.id)
 }
 if(!m.url)throw Error()
 media=m.id
 }
 const result=await call('v1/statuses',{...post({status:p.text,visibility:p.visibility,media_ids:media?[media]:[]}),headers:{'Content-Type':'application/json','Idempotency-Key':p.key}})
 return {id:result.id,media}
}
