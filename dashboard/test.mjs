import {mkdtempSync,copyFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'radar-test-'))
mkdirSync(join(dir,'dashboard'))
const script=join(dir,'dashboard','bridge.mjs')
copyFileSync('bridge.mjs',script)
process.env.LEADRADAR_TEST='1'
process.env.LEADRADAR_PORT='4698'
process.env.SEND_SYNC_KEY=crypto.randomUUID()
await import('./preview.mjs')
const origin='http://127.0.0.1:4698'
async function api(path,body,method='POST'){
 const r=await fetch(origin+'/api/'+path,{method:body?method:'GET',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)})
 assert.equal(r.status,200)
 return r.json()
}
const run=mode=>promisify(execFile)(process.execPath,[script,mode])
try{
 assert.equal((await api('dashboard')).agencies.length,0)
 await api('contact',{company:'QA',name:'Test',country:'US',region:'US',email:'check@example.invalid'})
 for(const step of ['initial','follow','final'])await api('sequence-copy',{step,subject:step==='initial'?'Test':'',body:'Hi {name}'},'PUT')
 await run('prepare')
 await assert.rejects(run('prepare'))
 const f=join(dir,'private.json')
 const c=JSON.parse(readFileSync(f))
 assert.equal(c.live,false)
 assert.equal(c.leads[0].approved,false)
 c.leads[0].events=['sent','reply'].map((kind,i)=>({kind,time:new Date().toISOString(),thread:'thread000',id:'message00'+i}))
 writeFileSync(f,JSON.stringify(c))
 await run('sync')
 await run('sync')
 const d=await api('dashboard')
 assert.equal(d.agencies[0].events.length,1)
 assert.equal(d.agencies[0].replies.length,1)
 assert.equal(d.outreachQueue.length,0)
 console.log('Passed blank start, protected export, sync, duplicate sync and reply stop')
 process.exit(0)
}catch(e){console.error(e);process.exit(1)}
