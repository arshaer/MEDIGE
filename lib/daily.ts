export type Day={date:string;kind:"learn"|"review"|"simulation"|"buffer";minutes:number}
export type Task={id:string;goal:string;date:string;minutes:number;kind:"section"|"practice"|"objective"|"review"|"simulation"}
export type Topic={id:string;title:string;path:string[];needs:string[];source:string;doc?:string;from:number;to:number;tasks:Task[]}
export type Plan={exam:string;days:Day[];items:Topic[]}
type Event={op:string;topic:string;task:string;at:string;percent:number;actual:number;score:number;kind:string;question:string;answer:string;active:boolean;reason:string}
export type Course={rev:number;today:string;plan:Plan;proposal?:Plan;proposalId?:string;events:Event[];lessons:Record<string,{status:string;text:string;steps:string[];readerId?:string;version?:number;book?:{chapters:[string,number[]][]}}>}
export const core=(t:Task)=>t.kind!=="review"&&t.kind!=="simulation"
export function engine(c:Course){
 const {today,plan,events}=c
 const progress=new Map<string,number>(),before=new Map<string,number>()
 let actual=0
 for(const e of events)if(e.op==="progress"){
  progress.set(e.task,+e.percent)
  if(e.at<today)before.set(e.task,+e.percent)
  if(e.at===today)actual+=Number(e.actual)
 }
 const jobs=plan.items.flatMap(topic=>topic.tasks.map(task=>({topic,task})))
 type Job=typeof jobs[number]
 type Slot=Job & {minutes:number;recovery:boolean}
 const byTopic=new Map(plan.items.map(i=>[i.id,i.tasks.filter(core)]))
 const done=(t:Task)=>progress.get(t.id)??0
 const ready=(j:Job,get:(t:Task)=>boolean)=>j.topic.needs.every(id=>byTopic.get(id)!.every(get))&&(core(j.task)||byTopic.get(j.topic.id)!.every(get))
 const unlocked=(j:Job)=>ready(j,t=>done(t)===100)&&(core(j.task)||j.task.date<=today)&&(j.task.kind!=="simulation"||plan.days.some(d=>d.date===today&&d.kind==="simulation"))
 const cost=(t:Task,p:number)=>Math.ceil(Number(t.minutes)*(100-p)/100)
 function allocate(base:Map<string,number>,actualToday:number){
  const remaining=new Map(jobs.map(({task:t})=>[t.id,cost(t,base.get(t.id)??0)]))
  const calendar=plan.days.filter(d=>d.date>=today&&d.date<plan.exam).map(day=>{
   let capacity=Math.max(0,+day.minutes-(day.date===today?actualToday:0))
   const slots:Slot[]=[]
   const priority=(t:Task)=>t.kind==="review"?0:t.date<day.date?1:2
   const candidates=jobs.filter(({task:t,topic})=>remaining.get(t.id)!>0&&
    (day.kind==="simulation"?t.kind==="simulation"&&t.date<=day.date:
     t.kind!=="simulation"&&(t.kind==="review"?t.date<=day.date:day.kind!=="review"&&(t.date<=day.date||day.kind==="learn"&&day.date===today&&jobs.some(j=>j.task.date<=day.date&&base.get(j.task.id)===100)&&c.lessons[topic.id]?.status==="Published"))))
   candidates.sort((a,b)=>priority(a.task)-priority(b.task)||a.task.date.localeCompare(b.task.date))
   while(capacity>0){
    const j=candidates.find(j=>remaining.get(j.task.id)!>0&&ready(j,t=>remaining.get(t.id)===0))
    if(!j)break
    const left=remaining.get(j.task.id)!,minutes=Math.min(capacity,left)
    slots.push({...j,minutes,recovery:j.task.date<day.date})
    remaining.set(j.task.id,left-minutes)
    capacity-=minutes
   }
   return {...day,slots,capacity}
  })
  const overflow=jobs.flatMap(j=>remaining.get(j.task.id)?[{...j,minutes:remaining.get(j.task.id)!}]:[])
  return {calendar,overflow}
 }
 // Freeze the day's denominator at its opening state. Reflow only the remaining workload.
 const opening=allocate(before,0).calendar.find(d=>d.date===today)?.slots??[]
 const {calendar,overflow}=allocate(progress,actual)
 const planned=opening.reduce((s,j)=>s+j.minutes,0)
 const earned=opening.reduce((s,{task:t,minutes})=>s+Math.min(minutes,done(t)===100?minutes:+t.minutes*(done(t)-(before.get(t.id)??0))/100),0)
 const ratio=(n:number,d:number)=>d?Math.min(n>=d?100:99,Math.round(100*n/d)):null
 const learning=jobs.filter(j=>core(j.task))
 const weight=learning.reduce((s,j)=>s+Number(j.task.minutes),0)
 const coverage=ratio(learning.reduce((s,j)=>s+Number(j.task.minutes)*done(j.task),0),100*weight)
 const tests=events.filter(e=>e.op==="assessment")
 const reviews=tests.filter(e=>e.kind==="review")
 const topics=plan.items.map(topic=>{
  const scores=tests.filter(e=>e.topic===topic.id)
  const score=scores.length?Number(scores.at(-1)!.score):null
  const flag=events.filter(e=>e.topic===topic.id&&(e.op==="weak"||e.op==="assessment")).at(-1)
  const weak=flag?.op==="weak"?flag.active:score!==null&&score<60
  const learned=topic.tasks.filter(core).every(t=>done(t)===100)
  const reviewed=topic.tasks.some(t=>t.kind==="review"&&done(t)===100)||scores.some(e=>e.kind==="review")
  const state=!learned?(topic.tasks.some(t=>done(t)>0)?"Studying":"Not started"):!weak&&score!==null&&score>=85?"Mastered":reviewed?"Reviewed":"Studied"
  const minutes=topic.tasks.filter(core).reduce((s,t)=>s+Number(t.minutes),0)
  return {topic,state,weak,score,minutes}
 })
 const assessed=topics.filter(x=>x.score!==null)
 const readiness=assessed.length?ratio(assessed.reduce((s,x)=>s+x.minutes*x.score!,0),weight*100):null
 return {jobs,opening,calendar,overflow,actual,planned,daily:ratio(earned,planned),coverage,topics,unlocked,done,readiness,assessed:assessed.length,
 review:ratio(reviews.reduce((s,e)=>s+Number(e.score),0),reviews.length*100)}
}
