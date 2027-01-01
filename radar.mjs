import fs from 'node:fs'
import {parseArgs} from 'node:util'
const [cmd='preview',address='',kind,id,thread]=process.argv.slice(2)
const file='private.json'
if(cmd==='init') fs.copyFileSync('example.json',file,fs.constants.COPYFILE_EXCL)
const c=JSON.parse(fs.readFileSync(cmd==='demo'?'example.json':file))
const emails=JSON.parse(fs.readFileSync('emails.json'))
const date=t=>new Intl.DateTimeFormat('sv-SE',{timeZone:c.zone,dateStyle:'short'}).format(new Date(t))
const now=new Date(),today=date(now)
const hour=Number(new Intl.DateTimeFormat('en-GB',{hour:'numeric',hourCycle:'h23',timeZone:c.zone}).format(now))
const weekday=d=>![0,6].includes(new Date(d).getUTCDay())
const seen=new Set()
for(const l of c.leads){
 l.email=l.email.trim().toLowerCase()
 if(seen.has(l.email)||!/^\S+@[^@\s]+\.\w+$/.test(l.email))throw Error('Duplicate or invalid email')
 seen.add(l.email)
}
function row(l){
 const sent=l.events.filter(e=>e.kind==='sent'), last=sent.at(-1)
 const stop=l.events.find(e=>e.kind!=='sent')
 let d=new Date(last?date(last.time):today)
 if(last)d.setUTCDate(d.getUTCDate()+3)
 while(!weekday(d))d.setUTCDate(d.getUTCDate()+1)
 const due=d.toISOString().slice(0,10)
 const status=stop?.kind??(sent.length>=3?'complete':l.approved!==true?'review':due<=today?'due':'waiting')
 const body=emails[sent.length]?.replace(/\{(\w+)\}/g,(_,k)=>String(({...c,...l})[k]||'[missing]'))
 return {company:l.company,email:l.email,status,step:Math.min(sent.length+1,3),due:['due','waiting'].includes(status)?due:null,thread:last?.thread,subject:'An idea for '+l.company,body:['due','review','waiting'].includes(status)?body:undefined}
}
const rows=c.leads.map(row)
const all=c.leads.flatMap(l=>l.events)
const left=c.dailyLimit-all.filter(e=>['sent','pending'].includes(e.kind)&&date(e.time)===today).length
if(['reserve','record'].includes(cmd)){
 const lock=fs.openSync('ledger.lock','wx')
 try{
 if(JSON.stringify(JSON.parse(fs.readFileSync(file)))!==JSON.stringify(c))throw Error('Reload normalized ledger or concurrent change')
 const l=c.leads.find(x=>x.email===address)
 const r=row(l)
 if(cmd==='reserve'){
 if(!c.live||c.live!==true||hour!==c.hour||!weekday(today)||!(left>0)||r.status!=='due'||/\[|\{|@example\.|\.invalid$/i.test(r.body+r.subject+r.email))throw Error('Sending disabled, outside window, incomplete or ineligible')
 l.events.push({kind:'pending',time:now})
 }else{
 if(!id||!['sent','reply','auto','bounce','blocked','optout','hold'].includes(kind)||all.some(e=>e.id===id))throw Error('Invalid or duplicate evidence')
 if(kind==='sent'){
 if(!thread||l.events.at(-1)?.kind!=='pending'||(r.thread&&thread!==r.thread))throw Error('Check reservation and thread')
 l.events.pop()
 }
 l.events.push({kind,id,thread,time:now})
 }
 fs.writeFileSync(file+'.tmp',JSON.stringify(c,null,2))
 fs.renameSync(file+'.tmp',file)
 console.log(cmd==='reserve'?r:'Recorded')
 }finally{fs.closeSync(lock);fs.unlinkSync('ledger.lock')}
}else console.log(JSON.stringify({today,left,rows},null,2))
