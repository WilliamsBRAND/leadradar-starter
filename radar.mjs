import fs from 'node:fs'

const [cmd='preview',address='',kind,id,thread]=process.argv.slice(2)
const file='private.json'
if(cmd==='init') fs.copyFileSync('example.json',file,fs.constants.COPYFILE_EXCL)
const c=JSON.parse(fs.readFileSync(cmd==='demo'?'example.json':file))
const emails=c.templates??JSON.parse(fs.readFileSync('emails.json'))
const delays=c.delays??[3,3]
if(!Array.isArray(delays)||delays.length!==2||delays.some(n=>!Number.isInteger(n)||n<1||n>365))throw Error('Set two delays in days, each 1–365')
if(!Array.isArray(emails.steps)||emails.steps.length!==3)throw Error('Expected three emails')
function sequence(l){
 const fields={...c,...l}
 const render=text=>text.replace(/\{(\w+)\}/g,(_,k)=>Object.hasOwn(fields,k)&&typeof fields[k]==='string'&&fields[k].trim()?fields[k]:'[missing '+k+']')
 return {subject:render(emails.subject),steps:emails.steps.map(render)}
}
if(cmd==='sequence'){
 console.log(JSON.stringify(c.leads.map(l=>({email:l.email,...sequence(l)})),null,2))
 process.exit()
}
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
 if(last&&sent.length<3)d.setUTCDate(d.getUTCDate()+delays[sent.length-1])
 while(!weekday(d))d.setUTCDate(d.getUTCDate()+1)
 const due=d.toISOString().slice(0,10)
 const status=stop?.kind??(sent.length>=3?'complete':l.approved!==true?'review':due<=today?'due':'waiting')
 const {subject,steps}=sequence(l)
 const body=steps[sent.length]
 return {company:l.company,email:l.email,status,step:Math.min(sent.length+1,3),due:['due','waiting'].includes(status)?due:null,thread:last?.thread,subject,body:['due','review','waiting'].includes(status)?body:undefined}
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
 const {steps,subject}=sequence(l)
 if(!subject.trim()||/[\r\n]/.test(subject)||steps.some(t=>!t.trim())||/[[{}]|example\.(com|org|net)|Jordan Example|Example Works|Sample Studio|cut onboarding time from five days|built a dashboard to track where new users dropped off/i.test([subject,...steps].join(' ')))throw Error('Replace sample content and resolve every placeholder before reserving')
 if(r.step>1&&!r.thread)throw Error('Missing Gmail thread')
 if(c.live!==true||hour!==c.hour||!weekday(today)||!(left>0)||r.status!=='due'||/\[|\{|@example\.|\.invalid$/i.test(r.body+r.subject+r.email))throw Error('Sending disabled, outside window, incomplete or ineligible')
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
