"use client";
import {useState,useRef} from "react";
import type {ApiData,Lesson} from "./page";
import {bookOf,pdf,type Act} from "./Lab";
export const day=(date=new Date())=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Rome"}).format(date);
export function shift(d:string,n:number){return new Date(+new Date(d)+n*86400000).toISOString().slice(0,10)}
export const clock=(s:number)=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,"0")).join(":");
type Props={data:ApiData;action:Act;read:(id:string,n?:number)=>void};
const lessons=(data:ApiData)=>data.units.flatMap(u=>u.lessons);
const attempts=(d:ApiData)=>d.entries.filter(e=>e.kind==="attempt");
export function Agenda({data,action,read,today=false}:Props&{today?:boolean}){
 const [date,set]=useState(day()),[edit,pick]=useState("");
 const item=data.plan.find(p=>p.id===edit);
 const tasks=data.plan.filter(p=>p.date.slice(0,10)===date);
 const due=attempts(data).filter((e,i,a)=>a.findIndex(v=>v.payload.question===e.payload.question&&v.payload.lessonId===e.payload.lessonId)===i);
 function task(p:ApiData["plan"][number]){return <div key={p.id} className="line33"><b>{p.title}</b><span>{p.date.slice(0,10)} · {p.estimatedMinutes} min</span>{p.lessonId&&<button onClick={()=>read(p.lessonId!)}>Studia</button>}<button onClick={()=>pick(p.id)}>Modifica</button>{p.status==="DONE"?<small>Completata</small>:<button onClick={()=>action({type:"plan.complete",planItemId:p.id})}>Completa</button>}</div>}
 return <><h1>{today?"Oggi":"Piano di studio"}</h1>{!today&&<div className="line33"><button onClick={()=>set(shift(date,-1))}>← Giorno</button><input type="date" value={date} onChange={e=>e.target.value&&set(e.target.value)}/><button onClick={()=>set(shift(date,1))}>Giorno →</button><button onClick={()=>set(day())}>Oggi</button></div>}
 <section className="pane33"><h2>{date} · {tasks.reduce((a,p)=>a+p.estimatedMinutes,0)} min previsti</h2>{tasks.length?tasks.map(task):<p>Nessun impegno per questa data.</p>}
 <form key={edit+date} className="line33" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget,fields=Object.fromEntries(new FormData(f));if(await action({type:"plan.save",...fields,lessonId:fields.lessonId||undefined,minutes:Number(fields.minutes),planItemId:item?.id})){pick("");if(!today)set(String(fields.date));f.reset()}}}>
 <input name="title" placeholder="Attività" required defaultValue={item?.title}/><input aria-label="Scadenza" name="date" type="date" required defaultValue={item?.date.slice(0,10)??date}/><input name="minutes" aria-label="Minuti" type="number" min="1" defaultValue={item?.estimatedMinutes??30} required style={{width:80}}/><select name="lessonId" defaultValue={item?.lessonId??""}><option value="">Studio libero</option>{lessons(data).map(l=><option key={l.id} value={l.id}>{l.title}</option>)}</select><button className="go33">{item?"Salva modifiche":"Aggiungi"}</button>{item&&<button type="button" onClick={()=>pick("")}>Annulla</button>}</form></section>
 <section className="pane33"><h2>Da recuperare</h2>{data.plan.filter(p=>p.date.slice(0,10)!==date&&p.date.slice(0,10)<day()&&p.status!=="DONE").map(task)}{!data.plan.some(p=>p.date.slice(0,10)!==date&&p.date.slice(0,10)<day()&&p.status!=="DONE")&&<p>Nessun arretrato.</p>}</section>
 <section className="pane33"><h2>Prossimi ripassi</h2>{!due.length&&!data.reviews.some(r=>!r.completedAt)&&<p>Completa una lezione o valuta una risposta per iniziare.</p>}
 {due.sort((a,b)=>String(a.payload.due).localeCompare(String(b.payload.due))).map(e=><button key={e.key} onClick={()=>read(String(e.payload.lessonId))}>{String(e.payload.due).slice(0,10)} · {String(e.payload.question)}</button>)}
 {data.reviews.filter(r=>!r.completedAt).map(r=><p key={r.id}>{r.dueDate.slice(0,10)} {r.lessonId&&<button onClick={()=>read(r.lessonId!)}>{lessons(data).find(l=>l.id===r.lessonId)?.title}</button>}</p>)}</section>
 {!today&&<details><summary>Tutte le attività ({data.plan.length})</summary>{data.plan.map(task)}</details>}</>
}
export function Manage({data,action,read}:Props){
 const archive=data.entries.find(e=>e.kind==="archive")?.payload.value===true;
 return <><h1>{data.exam.title}</h1><section className="pane33"><form className="line33" onSubmit={e=>{e.preventDefault();action({type:"exam.edit",...Object.fromEntries(new FormData(e.currentTarget))})}}><input aria-label="Esame" name="title" defaultValue={data.exam.title} required/><input name="date" aria-label="Data esame" type="date" defaultValue={data.exam.examDate?.slice(0,10)}/><button>Salva esame</button></form>
 <button onClick={async()=>{if(await action({type:"archive",value:!archive}))location.assign("/")}}>{archive?"Ripristina":"Archivia esame"}</button> <a href="/">Tutti gli esami</a></section>
 {[...data.units,undefined].map(u=><section className="pane33" key={u?.id??"add"}><form className="line33" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;if(await action({type:"unit.save",unitId:u?.id,title:new FormData(f).get("title")})&&!u)f.reset()}}><input placeholder="Nuova materia" defaultValue={u?.title} name="title" required/><button>{u?"Rinomina":"Crea materia"}</button></form>{u?.lessons.map(l=><button key={l.id} onClick={()=>read(l.id)}>{l.completed?"✓ ":""}{l.title}</button>)}{u&&!u.lessons.length&&<p>Ancora nessuna lezione.</p>}</section>)}</>
}
export function Network({data,read,initialLesson}:Props & {initialLesson?:string}){
 const [collapsed,fold]=useState(false);
 const [which,choose]=useState(initialLesson??lessons(data)[0]?.id),[index,set]=useState(0),[scale,zoom]=useState(1),[journey,toggle]=useState(false);
 const drag=useRef<{x:number;y:number}|null>(null);
 const b=bookOf(data,which);
 const nodes=b?b.chapters.map((t,i)=>({title:t[0],desc:t[4],page:t[1][0],lesson:which,index:i,score:attempts(data).find(a=>a.payload.lessonId===which&&a.payload.topic===t[0])?.payload.rating})):data.concepts.map(c=>{const r=data.documents.flatMap(d=>d.references).find(r=>r.conceptId===c.id);return {title:c.title,desc:c.description,page:r?.pageStart,lesson:r?.lessonId,index:0,score:c.mastery}});
 const edges=b?b.edges:data.relations.map(r=>[data.concepts.findIndex(c=>c.id===r.fromConcept.id),data.concepts.findIndex(c=>c.id===r.toConcept.id)]).filter(e=>e.every(i=>i>=0));
 const visible=nodes.map((_,i)=>i).filter(i=>!collapsed||index===i||edges.some(e=>e.includes(index)&&e.includes(i)));
 const xy=(i:number)=>[journey?148:125+(visible.indexOf(i)%2)*236,50+visible.indexOf(i)*94];
 const node=nodes[index],doc=data.documents.find(d=>d.storageKey&&d.references.some(r=>node?.lesson&&r.lessonId===node.lesson));
 return <><h1>Mappa della conoscenza</h1><div className="line33"><select aria-label="Argomento" value={which} onChange={e=>{choose(e.target.value);set(0)}}>{lessons(data).map(l=><option key={l.id} value={l.id}>{l.title}</option>)}</select><button aria-pressed={collapsed} onClick={()=>fold(!collapsed)}>{collapsed?"Tutti i concetti":"Solo collegati"}</button><button onClick={()=>toggle(!journey)}>{journey?"Rete":"Percorso"}</button><button onClick={()=>zoom(Math.max(.5,scale-.2))}>−</button>{Math.round(scale*100)}%<button onClick={()=>zoom(Math.min(2,scale+.2))}>+</button></div>
 {!node?<p>Non ci sono ancora concetti collegati.</p>:<div className="grid33"><div className="network33" onPointerDown={e=>{const el=e.currentTarget;if(e.pointerType==="mouse"&&!(e.target as Element).closest("button")){el.setPointerCapture(e.pointerId);drag.current={x:e.clientX+el.scrollLeft,y:e.clientY+el.scrollTop}}}} onPointerMove={e=>{if(drag.current){e.currentTarget.scrollLeft=drag.current.x-e.clientX;e.currentTarget.scrollTop=drag.current.y-e.clientY}}} onLostPointerCapture={()=>drag.current=null}>
 <div style={{position:"relative",width:500*scale,height:(visible.length*94+20)*scale}}>
 <svg width="100%" height="100%"><defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="#22a394"/></marker></defs>
 {edges.filter(([a,z])=>visible.includes(a)&&visible.includes(z)).map(([a,z],i)=>{const [x,y]=xy(a),[u,v]=xy(z);const bend=journey?240+Math.abs(z-a)*15:(x+u)/2;return <path key={i} d={`M${x*scale} ${(y+24)*scale} C${bend*scale} ${(y+48)*scale} ${bend*scale} ${(v-48)*scale} ${u*scale} ${(v-25)*scale}`} fill="none" stroke="#22a394" strokeWidth={a===index||z===index?3:1.4} markerEnd="url(#arrow)"/>})}</svg>
 {nodes.map((v,i)=>visible.includes(i)&&<button key={i} aria-pressed={i===index} style={{position:"absolute",left:xy(i)[0]*scale,top:xy(i)[1]*scale,width:210,transform:"translate(-50%,-50%) scale("+scale+")"}} onClick={()=>set(i)}>{v.title} · {v.score==null?"—":String(v.score)+(b?"/5":"%")}</button>)}</div></div>
 <section className="pane33" key={index}><small>{b?"Ultima autovalutazione · prerequisiti":"Relazioni registrate"}</small><h2>{node.title}</h2><p>{node.desc}</p>
 {edges.filter(e=>e.includes(index)).map(([a,z],i)=><button key={i} onClick={()=>set(a===index?z:a)}>{nodes[a].title} → {nodes[z].title}</button>)}
 <div className="line33">{node.lesson&&<button className="go33" onClick={()=>read(node.lesson!,node.index)}>Apri lezione</button>}{doc&&node.page&&<a target="_blank" rel="noopener" href={pdf(data,doc.id)+"#page="+node.page}>PDF · p. {node.page}</a>}</div></section></div>}</>
}
export function Analytics({data}:{data:ApiData}){
 const [from,start]=useState(shift(day(),-6)),[to,end]=useState(day()),[date,drill]=useState(""),[hour,slot]=useState(""),[topic,filter]=useState("");
 const times=data.sessions.filter(s=>s.status==="COMPLETED").map(s=>{
 const meta=data.entries.find(e=>e.kind==="session"&&e.key===s.id)?.payload;
 const u=data.units.find(u=>u.lessons.some(l=>l.id===meta?.lessonId));
 return {...s,subject:u?.title??"Senza materia",topic:String(meta?.topic??u?.lessons.find(l=>l.id===meta?.lessonId)?.title??"Studio libero"),date:day(new Date(s.startedAt)),hour:new Date(s.startedAt).toLocaleTimeString("it-IT",{hour:"2-digit",timeZone:"Europe/Rome"})}
 }).filter(s=>s.date>=from&&s.date<=to);
 const sum=(rows:typeof times)=>rows.reduce((a,s)=>a+s.seconds,0);
 const days=Array.from(new Set(times.map(s=>s.date))).sort();
 const planned=data.plan.filter(p=>p.date.slice(0,10)>=from&&p.date.slice(0,10)<=to).reduce((a,p)=>a+p.estimatedMinutes,0);
 const list=times.filter(s=>(!date||s.date===date)&&(!hour||s.hour===hour)&&(!topic||s.topic===topic||s.subject===topic));
 const reviews=data.reviews.filter(r=>r.completedAt&&day(new Date(r.completedAt))>=from&&day(new Date(r.completedAt))<=to);
 const grades=attempts(data).filter(e=>day(new Date(e.at))>=from&&day(new Date(e.at))<=to);
 function reset(){drill("");slot("");filter("")}
 const dates=Array.from({length:Math.min(366,Math.max(0,1+(Date.parse(to)-Date.parse(from))/86400000))},(_,i)=>shift(from,i));
 return <><h1>Ritmo di studio</h1><div className="line33">{[1,7,30].map(n=><button key={n} onClick={()=>{start(shift(day(),1-n));end(day());reset()}}>{n===1?"Oggi":n+" giorni"}</button>)}<input type="date" value={from} max={to} onChange={e=>{start(e.target.value);reset()}}/><input type="date" min={from} value={to} onChange={e=>{end(e.target.value);reset()}}/></div>
 <section className="hero33"><small>SESSIONI CONCLUSE · {data.exam.title}</small><h1>{clock(sum(times))}</h1><p>{planned} min pianificati · {days.length} giorni attivi · record {clock(Math.max(0,...times.map(s=>s.seconds)))}</p><p>Tempo complessivo concluso {clock(data.sessions.filter(s=>s.status==="COMPLETED").reduce((a,s)=>a+s.seconds,0))}</p></section>
 {!times.length?<section className="pane33"><h2>Ancora nessuna sessione conclusa nell’intervallo</h2><p>Al termine di una sessione vedrai qui durata, materia e distribuzione oraria.</p></section>:<>
 <section className="pane33"><h2>Calendario · {from} → {to}</h2><p>Orario di Roma. Ogni sessione è attribuita al suo inizio. La griglia mostra al massimo i primi 366 giorni.</p><div className="heat33">{dates.map(d=>{const sec=sum(times.filter(s=>s.date===d));return <button key={d} title={d+" · "+clock(sec)} style={{background:sec?"rgba(23,173,151,"+(.2+.8*sec/Math.max(1,sum(times)))+")":undefined}} aria-pressed={date===d} onClick={()=>{reset();drill(d)}}>{d.slice(-2)}</button>})}</div>
 <div className="line33">{Array.from(new Set(times.filter(s=>!date||s.date===date).map(s=>s.hour))).sort().map(h=><button key={h} aria-pressed={hour===h} onClick={()=>slot(h)}>{h}h · {clock(sum(times.filter(s=>s.hour===h&&(!date||s.date===date))))}</button>)}</div></section>
 <div className="grid33">{(["subject","topic"] as const).map(k=><section className="pane33" key={k}><h2>{k==="subject"?"Materie":"Argomenti"}</h2>{Array.from(new Set(times.map(s=>s[k]))).map(t=>{const val=sum(times.filter(s=>s[k]===t));return <button className="bar33" key={t} onClick={()=>filter(t)}>{t} · {clock(val)}<i style={{width:100*val/Math.max(1,sum(times))+"%"}}/></button>})}</section>)}</div>
 <section className="pane33"><h2>{date||"Cronologia"} · {clock(sum(list))}</h2><button onClick={reset}>Azzera filtri</button>{!list.length&&<p>Nessuna corrispondenza.</p>}{list.map(s=><details key={s.id}><summary>{s.date} · {s.topic} · {clock(s.seconds)}</summary>{s.subject} · {new Date(s.startedAt).toLocaleString("it-IT")} → {s.endedAt&&new Date(s.endedAt).toLocaleString("it-IT")}</details>)}</section></>}
 <section className="pane33"><h2>Preparazione</h2><p>{data.progress.completedLessons}/{data.progress.totalLessons} lezioni completate in totale. Nell’intervallo, {reviews.length} ripassi e {grades.length} autovalutazioni.</p>{reviews.map(r=><p key={r.id}>{r.completedAt?.slice(0,10)} · {r.rating}/5</p>)}{grades.map(e=><p key={e.key}>{String(e.payload.question)} · {String(e.payload.rating)}/5</p>)}<small>Questi dati non prevedono il voto d’esame.</small></section></>
}
