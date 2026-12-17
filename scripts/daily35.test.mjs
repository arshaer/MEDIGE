// Run with Node 22.18+ from the repository root.
import {strict as assert} from 'node:assert'
import {engine} from '../lib/daily.ts'
const fixture=(start="2026-12-17")=>{let day=i=>new Date(Date.parse(start)+86400000*i).toISOString().slice(0,10),titles=['Le unità di misura','Conversioni e proporzioni','Controllo dei risultati'];return {exam:day(17),days:Array.from({length:17},(_,i)=>({date:day(i),kind:i===15?'simulation':i===16?'buffer':i===4?'review':'learn',minutes:100})),items:titles.map((title,i)=>({id:'c'+i,path:['Laboratorio','Misure'],title,source:"Dispensa simulata · QA",from:i*2+1,to:i*2+2,needs:i?['c'+(i-1)]:[],tasks:[{id:'t'+i,kind:['section','objective','practice'][i],goal:['Distinguere grammi e milligrammi','Convertire 2,5 g in mg','Verificare il risultato con il calcolo inverso'][i],date:day(i),minutes:100},...(i===0?[{id:'r0',kind:'review',goal:'Richiamare il fattore di conversione',date:day(4),minutes:20}]:i===2?[{id:'s0',kind:'simulation',goal:'Prova a tempo',date:day(15),minutes:80}]:[])]}))}}
const plan=fixture(),day=n=>plan.days[n].date
const base={today:day(0),plan,events:[],lessons:{c0:{status:'Published'}}}
const progress=(percent,actual=percent)=>({op:'progress',topic:'c0',task:'t0',percent,actual,at:day(0)})
const run=(n,events=[],other={})=>engine({...base,today:day(n),events,...other})
assert.equal(run(0).calendar.length,17)
assert.equal(run(0).readiness,null)
const partial=run(0,[progress(30)])
assert.equal(partial.daily,30)
assert.equal(partial.coverage,10)
assert.equal(partial.actual,30)
assert.equal(partial.calendar[0].slots[0].minutes,70)
const missed=run(2,[progress(30)])
assert.deepEqual(missed.calendar[0].slots.map(s=>[s.task.id,s.minutes,s.recovery]),[['t0',70,true],['t1',30,true]])
assert.equal(missed.unlocked(missed.jobs.find(j=>j.task.id==='t1')),false)

assert.deepEqual(missed.calendar,run(2,[progress(30)]).calendar)
const ahead=run(0,[progress(100,50)],{lessons:{...base.lessons,c1:{status:'Published'}}})
assert.equal(ahead.daily,100)
assert.equal(ahead.calendar[0].slots[0].task.id,'t1')
assert.equal(ahead.calendar[0].slots[0].minutes,50)
const failed=run(1,[progress(100),{op:'assessment',kind:'review',topic:'c0',score:30}])
assert.equal(failed.topics[0].weak,true)
assert.equal(failed.review,30)
assert.equal(failed.readiness,10)
assert.equal(failed.topics[0].state,'Reviewed')
const impossible=run(15)
assert.equal(impossible.calendar[0].slots.length,0)
assert.equal(impossible.calendar[1].slots[0].minutes,100)
assert.equal(impossible.overflow.reduce((s,j)=>s+j.minutes,0),300)
assert.equal(run(0).calendar[15].slots[0].task.kind,'simulation')
assert.equal(run(0).calendar[4].slots[0].task.kind,'review')
assert.equal(run(0).calendar[16].slots.length,0)
for(const result of [partial,missed,ahead,impossible]){
 for(const d of result.calendar)assert.ok(d.slots.reduce((s,j)=>s+j.minutes,0)<=d.minutes)
}
console.log("PASS · 17 days, partial, missed, ahead, evidence, prerequisites, reviews, simulation, overflow")
