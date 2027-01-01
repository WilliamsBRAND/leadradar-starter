import fs from 'node:fs'
const [mode,workspace='gtm-agencies']=process.argv.slice(2)
if(!['gtm-agencies','product-marketing'].includes(workspace))throw Error('Unknown workspace')
const host='http://127.0.0.1:'+(process.env.LEADRADAR_PORT||4689)
const url=path=>host+'/api/'+path+'?workspace='+workspace
const file=new URL('../private.json',import.meta.url)
async function api(path,opts){
 const r=await fetch(url(path),{...opts,redirect:'error'})
 if(!r.ok)throw Error(path+' failed '+r.status)
 return r.json()
}
if(mode==='prepare'){
 const {agencies}=await api('dashboard')
 const {approved}=await api('sequence-copy')
 if(!agencies.length||!approved.initial?.subject||!approved.follow||!approved.final)throw Error('Add contacts and save all three emails first')
 const templates={subject:approved.initial.subject,steps:['initial','follow','final'].map(k=>approved[k].body)}
 const leads=agencies.map(({name,company,email,region,country,events,replies,deliveryEvents})=>{
 if(events.length||replies.length||deliveryEvents?.length)throw Error('New campaigns only. Preserve prior history.')
 return {name,company,email,region,country,events:[],approved:false}
 })
 fs.writeFileSync(file,JSON.stringify({workspace,zone:'Africa/Lagos',hour:workspace==='gtm-agencies'?14:12,live:false,dailyLimit:1,delays:[3,3],templates,leads},null,2),{flag:'wx'})
 console.log('Created private.json for review. Sending disabled.')
}else if(mode==='sync'){
 const c=JSON.parse(fs.readFileSync(file))
 if(c.workspace!==workspace||!process.env.SEND_SYNC_KEY)throw Error('Check workspace and SEND_SYNC_KEY')
 const push=payload=>api('send-events',{method:'POST',headers:{authorization:'Bearer '+process.env.SEND_SYNC_KEY,'content-type':'application/json'},body:JSON.stringify(payload)})
 await push({probe:true})
 for(const l of c.leads){
 let step=0
 for(const e of l.events){
 const {id,thread,kind,time}=e
 if(kind==='sent')await push({events:[{id,thread,recipient:l.email,step:++step,sentAt:time}]})
 else if(['reply','auto','optout'].includes(kind))await push({gmailReplies:[{id,thread,sender:l.email,receivedAt:time,auto:kind==='auto',outcome:kind==='optout'?'Negative':'',summary:kind==='optout'?'Opted out':'Check original thread'}]})
 else if(['bounce','blocked'].includes(kind))await push({deliveryNotices:[{id,recipient:l.email,kind:kind==='bounce'?'Bounce':'Blocked',occurredAt:time,diagnostic:'Review delivery notice'}]})
 }
 }
 console.log('Recorded evidence synced. Pending and hold stay in the ledger.')
}else throw Error('Choose prepare or sync')
