import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'radar-'))
for(const f of ['example.json','emails.json','radar.mjs'])fs.copyFileSync(f,path.join(cwd,f))
const run=(...args)=>JSON.parse(execFileSync(process.execPath,['radar.mjs',...args],{cwd,encoding:'utf8',stdio:'pipe'}))
const lead=()=>run().rows[0]
assert.equal(run('init').rows[0].status,'review')
const file=path.join(cwd,'private.json'),c=JSON.parse(fs.readFileSync(file)),l=c.leads[0]
const save=()=>fs.writeFileSync(file,JSON.stringify(c))
l.approved=true
l.events=[{kind:'sent',time:'2026-01-07T12:00:00Z',thread:'t'}]
save()
assert.equal(lead().due,'2026-01-12')
assert.equal(lead().step,2)
assert.throws(()=>run('reserve',l.email))
for(const kind of ['reply','bounce','auto','optout','blocked','pending']){
 l.events[1]={kind,time:new Date()}
 save()
 assert.equal(lead().status,kind)
 assert.equal(lead().body,undefined)
}
l.events=[l.events[0],l.events[0],l.events[0]]
save()
assert.equal(lead().status,'complete')
console.log('Passed review, scheduling, disabled sends, six stop states and completion')
l.events=[{kind:'sent',time:'2026-01-05T12:00:00Z',thread:'a'}]
save()
assert.equal(lead().due,'2026-01-08')
assert.equal(lead().thread,'a')
assert.match(lead().body,/part-time/)
l.events.push({kind:'sent',time:'2026-01-09T12:00:00Z',thread:'a'})
save()
assert.equal(lead().due,'2026-01-12')
assert.match(lead().body,/reviewing it/)
c.delays=[2,5]
save()
assert.equal(lead().due,'2026-01-14')
l.events.push({kind:'reply',time:'2026-01-10T12:00:00Z'})
save()
assert.equal(lead().due,null)
assert.equal(lead().body,undefined)
const seq=run('sequence')[0]
assert.equal(seq.steps.length,3)
assert.ok(seq.steps.every(t=>t.includes('Alex')&&!t.includes('[missing')))
delete l.sample
save()
assert.match(run('sequence')[0].steps[2],/missing sample/)
c.delays=[0,3]
save()
assert.throws(()=>run())
console.log('Passed thread, follow-up copy, late sends, custom spacing, reply after step two and validation')
