"use client"
import {createContext,useEffect,useState,useMemo,useCallback,useRef} from "react"
import {engine,type Course,type Topic,type Task} from "@/lib/daily"
import "./daily.css"
import type {ApiData} from "./page"
export const HomePlan=createContext<{coverage:number;exam:string;tasks:ApiData["plan"];next?:string;published:number;total:number}|null>(null)
const days={learn:"Studio",review:"Ripasso",buffer:"Margine di recupero",simulation:"Simulazione protetta"}
const statuses:Record<string,string>={Planned:"Pianificata",Draft:"Bozza",Verified:"Verificata",Published:"Pubblicata","Not started":"Da iniziare",Studying:"In corso",Studied:"Studiato",Reviewed:"Ripassato",Mastered:"Consolidato"}
const date=(v:string)=>new Date(v+"T12:00:00Z").toLocaleDateString("it-IT",{day:"numeric",month:"short",timeZone:"Europe/Rome"})
export function Daily({id,view,children,data,reload}:{id:string;view:string;children:React.ReactNode;data:ApiData;reload:()=>Promise<void>}){
 const [course,set]=useState<Course|null>(),[error,warn]=useState(""),[busy,lock]=useState(false)
 const seq=useRef(0)
 const snapshot=useRef({data,reload})
 snapshot.current={data,reload}
 const refresh=useCallback(async()=>{
  const n=++seq.current
  try{
   const r=await fetch("/api/daily?examId="+encodeURIComponent(id),{cache:"no-store"})
   if(r.status===401){location.reload();return}
   if(!r.ok)throw Error()
   const next=await r.json()
   if(seq.current===n){
    set(next);warn("")
    if(next&&Object.values((next as Course).lessons).some(l=>l.readerId&&snapshot.current.data.entries.find(e=>e.kind==="mastery"&&e.key===l.readerId)?.payload.edition!==l.version))await snapshot.current.reload()
   }
  }catch{warn("Aggiornamento non disponibile. Riprova.")}
 },[id])
 useEffect(()=>{
  void refresh()
  const poll=()=>{if(!document.hidden)void refresh()}
  const timer=setInterval(poll,30000)
  window.addEventListener("focus",poll)
  return ()=>{clearInterval(timer);window.removeEventListener("focus",poll)}
 },[refresh])
 useEffect(()=>{
  if(!course||!location.hash.startsWith("#topic-"))return
  const el=document.getElementById(location.hash.slice(1))
  if(el instanceof HTMLDetailsElement){el.open=true;el.scrollIntoView({block:"start"})}
 },[!!course,view])
 const m=useMemo(()=>course?engine(course):null,[course])
 if(course===undefined&&!error)return <p role="status">Apertura sezione…</p>
 if(!course||!m)return <>{error&&<button onClick={refresh}>{error}</button>}{children}</>
 const {plan,today,lessons,events,rev}=course
 const current=m.calendar.find(d=>d.date===today)
 const list=[...m.opening,...(current?.slots??[])].filter((j,i,a)=>i===a.findIndex(x=>x.task.id===j.task.id))
 const published=plan.items.filter(i=>lessons[i.id]?.status==="Published").length
 const status=(i:Topic)=>statuses[lessons[i.id]?.status??"Planned"]
 const reader=(i:Topic,chapter=0,page?:number)=>"/?"+new URLSearchParams({examId:id,view:"Study Reader",lesson:lessons[i.id].readerId!,chapter:String(chapter),...(page?{page:String(page)}:{})})
 const source=(i:Topic)=>{
  const label=i.source+" · pp. "+i.from+"–"+i.to
  return i.doc?<a target="_blank" rel="noopener noreferrer" href={"/api/documents/"+encodeURIComponent(i.doc)+"/content?examId="+encodeURIComponent(id)+"#page="+i.from}>{label}</a>:<span>{label}</span>
 }
 async function save(form:HTMLFormElement,i:Topic,t:Task){
  lock(true)
  const fields=new FormData(form)
  try{
   const r=await fetch("/api/daily",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({examId:id,rev,key:crypto.randomUUID(),topic:i.id,task:t.id,percent:Number(fields.get("percent")),actual:Number(fields.get("actual"))})})
   await refresh()
   if(!r.ok)warn("Salvataggio rifiutato. Controlla il piano e i prerequisiti.")
   else form.reset()
  }catch{warn("Salvataggio incerto. Aggiorna prima di riprovare.")}finally{lock(false)}
 }
 const link=(section:string,i:Topic)=>"/?"+new URLSearchParams({examId:id,view:section})+"#topic-"+i.id
 function activity(i:Topic,t:Task,minutes?:number,recovery=false){
  const done=m!.done(t),open=m!.unlocked({topic:i,task:t})
  const ready=lessons[i.id]?.status==="Published"
  return <article key={t.id} className="work35">
   <small>{recovery?"Recupero · ":""}{i.title} · {minutes??t.minutes} min · {status(i)}</small>
   <h3>{t.goal}</h3>{source(i)}{lessons[i.id]?.readerId&&<div className="line33"><a href={reader(i)}>Apri Mastery Reader</a>{view==="Today"&&<a href={link("Plan",i)}>Vai al programma</a>}</div>}
   <div className="bar35"><progress value={done} max={100}/><b>{done}%</b></div>
   {done<100&&(!ready?<p>In preparazione</p>:!open?<p>In attesa dei prerequisiti o della data prevista</p>:
   <form key={done} onSubmit={e=>{e.preventDefault();void save(e.currentTarget,i,t)}}>
    <label>Totale raggiunto %<input type="number" min={done+1} max="100" defaultValue={Math.min(100,done+Math.ceil((minutes??t.minutes)*100/t.minutes))} required name="percent"/></label>
    <label>Nuovi minuti effettivi<input type="number" min="0" max="1440" name="actual" required/></label>
    <button disabled={busy}>Registra</button>
   </form>)}
  </article>
 }
 const backlog=m.overflow.reduce((s,j)=>s+j.minutes,0)
 const reviews=m.jobs.filter(j=>j.task.kind==="review"&&m.done(j.task)<100).sort((a,b)=>a.task.date.localeCompare(b.task.date))
 const metrics=[["Piano di oggi",m.daily],["Copertura",m.coverage],["Ripassi valutati",m.review],["Preparazione",m.readiness]] as const
 const alert=error&&<button role="alert" onClick={refresh}>{error}</button>
 const heading=(title:string)=><div className="bar35"><h1>{title}</h1><button onClick={refresh}>Aggiorna · v{rev}</button></div>
 const extra=<details className="pane33"><summary>Attività manuali e ripassi</summary>{children}</details>
 if(view==="Home"){
  const tasks=list.map(({task,topic,minutes})=>({id:task.id,title:task.goal,date:today,estimatedMinutes:minutes,status:m.done(task)===100?"DONE":"OPEN",lessonId:lessons[topic.id]?.readerId??null}))
  const next=tasks.find(t=>t.status!=="DONE"&&t.lessonId)?.lessonId??plan.items.map(i=>lessons[i.id]?.readerId).find(Boolean)
  return <HomePlan.Provider value={{coverage:m.coverage??0,exam:plan.exam,tasks,next,published,total:plan.items.length}}>{alert}{children}</HomePlan.Provider>
 }
 if(view==="Roadmap")return <>{alert}{children}</>
 if(view==="Today")return <div className="daily35">{alert}
  <section className="pane33">{heading("Oggi · "+date(today))}
   <p>{current?days[current.kind]:"Giorno libero"} · {m.actual} min effettivi · {m.planned} min previsti · {current?.minutes??0} min disponibili</p>
   {m.daily!==null&&<div className="bar35"><progress aria-label="Piano di oggi" value={m.daily} max={100}/><b>{m.daily}%</b></div>}
   {backlog>0&&<a className="risk35" href={"/?examId="+encodeURIComponent(id)+"&view=Plan"}>Rivedi il piano · {backlog} min senza spazio</a>}
  </section>
  <section className="pane33"><h2>Obiettivi di oggi</h2>
 {list.length?<><p>Da {list[0].topic.title} a {list[list.length-1].topic.title}</p>{list.map(j=>activity(j.topic,j.task,j.minutes,j.recovery))}</>:<p>Nessuna attività prevista oggi.</p>}
 <h3>Prossimi ripassi</h3>{!reviews.length&&<p>Nessun ripasso in sospeso.</p>}{reviews.map(j=><p key={j.task.id}>{date(j.task.date)} · {j.task.goal} · {j.task.minutes} min</p>)}</section>
  {extra}</div>
 const syllabus=<section className="pane33"><h2>{view==="Study Reader"?"Indice delle lezioni":view==="Progress"?"Padronanza per argomento":"Programma del corso"}</h2>
 {m.topics.map(({topic:i,state,score,weak})=>{
  const l=lessons[i.id]
  if(view==="Progress")return <article key={i.id} className="work35"><a href={link("Plan",i)}>{i.title}</a><b>{statuses[state]} · {score===null?"Senza prova":score+"%"} {weak&&"· Da rinforzare"}</b>{i.tasks.map(t=><div key={t.id} className="bar35"><span>{t.goal}</span><b>{m.done(t)}%</b></div>)}</article>
  return <details id={"topic-"+i.id} key={i.id} open={view==="Study Reader"&&l?.status==="Published"&&!l.readerId}>
   <summary><small>{i.path.join(" / ")}</small><h3>{i.title}</h3>{status(i)} · {statuses[state]} · {score===null?"Senza prova":score+"%"} {weak&&"· Da rinforzare"}</summary>
   {source(i)}{i.needs.length>0&&<p>Prima completa {i.needs.map(k=>plan.items.find(x=>x.id===k)?.title).join(", ")}</p>}
   {l?.status==="Published"&&<>{l.readerId&&l.book?<><p><a href={reader(i)}>Apri Mastery Reader · edizione {l.version}</a></p>{l.book.chapters.map(([title,pages],idx)=><div className="line33" key={idx}><a href={reader(i,idx)}>{idx+1} · {title}</a>{i.doc&&pages.map(p=><a key={p} href={reader(i,idx,p)}>p. {p}</a>)}</div>)}</>:<p className="copy35">{l.text}</p>}
   {l.steps.length>0&&<ol className="flow35">{l.steps.map((s,n)=><li key={n}>{s}</li>)}</ol>}
   {events.filter(e=>e.op==="faq"&&e.topic===i.id).map((e,n)=><div key={n}><b>{e.question}</b><p>{e.answer}</p></div>)}</>}
   {view==="Plan"&&i.tasks.map(t=>activity(i,t))}
  </details>
 })}</section>
 if(view==="Study Reader")return <>{alert}{data.units.some(u=>u.lessons.length>0)&&children}<div className="daily35">{syllabus}</div></>
 if(view==="Progress")return <div className="daily35">{alert}<section className="pane33">{heading("Progressi del corso")}
 <div className="stats35">{metrics.map(([name,value])=><div key={name}><small>{name}</small><strong>{value===null?"—":value+"%"}</strong>{value!==null&&<progress value={value} max={100}/>}</div>)}</div>
 <p>{m.actual} min effettivi · {m.planned} min previsti oggi · {m.assessed}/{plan.items.length} argomenti valutati</p>
 <small>La preparazione pesa le ultime prove per durata. Gli argomenti senza prova non danno punti. — indica dati insufficienti.</small>

 </section>{syllabus}<div><p>Sessioni registrate con il timer</p>{children}</div></div>
 return <div className="daily35">{alert}<section className="pane33">{heading("Piano di studio")}
 <p>Esame {plan.exam} · {published} pubblicate · {plan.items.length-published} in preparazione</p>
 {backlog>0&&<div className="risk35" role="alert"><b>Piano non sostenibile · {backlog} min senza spazio prima dell’esame</b>{m.overflow.map(j=><p key={j.task.id}>{j.task.goal} · {j.minutes} min</p>)}Rivedi capacità, date e vincoli con il professore.</div>}
 {course.proposal&&<details><summary>Revisione proposta · {course.proposalId}</summary>Esame {course.proposal.exam}{course.proposal.days.map(d=><p key={d.date}>{date(d.date)} · {days[d.kind]} · {d.minutes} min</p>)}</details>}

 </section>
 <section className="pane33"><h2>Calendario residuo</h2>{m.calendar.map(d=><details key={d.date}><summary>{date(d.date)} · {days[d.kind]} · {d.capacity} min liberi su {d.minutes}</summary>{d.slots.map(j=><p key={j.task.id}>{j.recovery?"Recupero · ":""}{j.task.goal} · {j.minutes} min</p>)}</details>)}</section>

 {syllabus}{extra}</div>
}
