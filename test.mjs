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
