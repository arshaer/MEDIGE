"use client";
import {useEffect,useState} from "react";
import type {ApiData,Lesson} from "./page";
import {Bookmark,Maximize2,Minimize2,Play,Pause,ArrowRight} from "lucide-react";
type Chapter=[string,number[],string,string,string,string,string];
type Visual=["structure"|"path"|"cycle",string,number,[string,string][]];
type Question=[number,string,string,string];
type Book={title:string;intro:string;prereq:string;chapters:Chapter[];edges:[number,number][];visuals:Visual[];questions:Question[]};
const str=(v:unknown)=>typeof v==="string";
export function bookOf(data:ApiData,id?:string){
 const x=data.entries.find(e=>e.kind==="mastery"&&e.key===id)?.payload as unknown as Book;
 if(!x||![x.title,x.intro,x.prereq].every(str)||!Array.isArray(x.chapters)||!x.chapters.length||!x.chapters.every(c=>Array.isArray(c)&&c.length===7&&c.every((a,i)=>i===1?Array.isArray(a)&&a.length&&a.every(n=>Number.isInteger(n)&&n>0):str(a))))return;
 if(!Array.isArray(x.visuals)||!x.visuals.every(v=>Array.isArray(v)&&["structure","path","cycle"].includes(v[0])&&str(v[1])&&Number.isInteger(v[2])&&Array.isArray(v[3])&&v[3].length>0&&v[3].length<=16&&v[3].every(s=>Array.isArray(s)&&s.length===2&&s.every(str))&&(v[0]!=="cycle"||v[3].length===2)&&(v[0]!=="structure"||v[3].length===5)))return;
 if(!Array.isArray(x.questions)||!x.questions.every(q=>Array.isArray(q)&&q.length===4&&Number.isInteger(q[0])&&x.chapters[q[0]]&&q.slice(1).every(str))||!Array.isArray(x.edges)||!x.edges.every(e=>Array.isArray(e)&&e.length===2&&e.every(n=>Number.isInteger(n)&&x.chapters[n])))return;
 return x;
}
export type Act=(p:Record<string,unknown>)=>Promise<boolean>;
export const pdf=(data:ApiData,id:string)=>"/api/documents/"+encodeURIComponent(id)+"/content?examId="+encodeURIComponent(data.exam.id);
function VisualBlock({v,source}:{v:Visual;source:(n:number)=>React.ReactNode}){
 const [kind,title,page,steps]=v;
 const [i,set]=useState(0),[run,play]=useState(false);
 useEffect(()=>{if(!run)return;const t=setInterval(()=>set(n=>(n+1)%steps.length),2300);return()=>clearInterval(t)},[run,steps.length]);
 const coords=[[82,82],[157,131],[262,81],[337,144],[452,91]];
 return <section className="pane33 visual33"><div className="line33"><h2>{title}</h2>{source(page)}<button onClick={()=>play(!run)}>{run?<Pause size={15}/>:<Play size={15}/>}{run?" Ferma":" Anima"}</button></div>
 {kind==="structure"&&<svg viewBox="0 0 540 210" role="img" aria-label="Sezione schematica di un lobulo con setto, cellule, calcificazioni e vaso">
 <path d="M25 92Q46 6 177 28T392 25Q533 43 515 121T331 181Q165 214 66 164Z" fill="#dbb8ea" stroke="#a182cd" strokeWidth="3"/>
 <path d="M36 64Q132 80 192 53T357 48M84 76L104 173" stroke="#fff1df" strokeWidth="16" fill="none"/>
 {[[148,95],[157,131],[202,115],[225,150],[301,93],[373,77],[389,135]].map(([x,y])=><g key={x}><path d={'M'+x+' '+y+' Q'+(x+45)+' 180 439 118'} fill="none" stroke="#91509f" strokeWidth="3"/><ellipse cx={x} cy={y} rx="24" ry="19" fill="#fff1f4"/><circle cx={x} cy={y} r="11" fill="#8851a8"/></g>)}
 <path d="M262 81L226 62M262 81L237 131M262 81L287 48M262 81L286 139" stroke="#44408a" strokeWidth="6"/><circle cx="262" cy="81" r="13" fill="#44408a"/>
 {[19,13,7].map(r=><circle key={r} cx="337" cy="144" r={r} stroke="#54385e" fill="#a39ac0" strokeWidth="3"/>)}
 <path d="M441 48Q489 73 441 158" stroke="#d65972" strokeWidth="27" fill="none"/><circle cx={coords[i][0]} cy={coords[i][1]} r="28" fill="none" stroke="#008879" strokeWidth="5" style={{transition:"all .4s"}}/></svg>}
 {kind==="cycle"&&<svg viewBox="0 0 520 161" aria-label="Due cicli luce buio con picchi al buio">{[0,1,2,3].map(n=><g key={n}><rect x={n*130} width="130" height="160" fill={n%2?"#1e2b51":"#ffe6a5"} opacity={i===n%2?1:.36}/><text x={n*130+12} y="24" fill={n%2?"white":"#182346"}>{steps[n%2][0]}</text></g>)}<path d="M0 139H130 C171 139 142 44 195 44 S218 139 260 139 H390 C429 139 405 44 455 44 S482 139 520 139" fill="none" stroke="#09bda8" strokeWidth="6"/></svg>}
 <div className="line33">{steps.map(([name],j)=><button key={j} aria-pressed={i===j} onClick={()=>{play(false);set(j)}}>{j+1} · {name} {kind==="path"&&j<steps.length-1&&<ArrowRight size={14}/>}</button>)}</div>
 <p key={i} className="enter33"><b>{steps[i][0]}</b> — {steps[i][1]}</p><small>Schema didattico qualitativo · nessun valore sperimentale</small></section>
}
function Exercise({q,action,lesson,topic,source,data}:{q:Question;action:Act;lesson:Lesson;topic:string;source:React.ReactNode;data:ApiData}){
 const [answer,set]=useState(""),[show,reveal]=useState(false);
 const history=data.entries.filter(e=>e.kind==="attempt"&&e.payload.question===q[2]&&e.payload.lessonId===lesson.id);
 return <section className="pane33"><small>{q[1]} · {topic}</small><h2>{q[2]}</h2><textarea aria-label={q[2]} value={answer} onChange={e=>set(e.target.value)} placeholder="Scrivi la risposta o la scaletta dell’orale…"/>
 <button onClick={()=>reveal(!show)}>{show?"Nascondi":"Confronta con il modello"}</button>
 {show&&<div className="enter33"><p>{q[3]}</p>{source}<p>Valuta la tua risposta da 1 (da riprendere) a 5 (autonoma). Scrivi prima la tua risposta.</p>
 <div className="line33">{[1,2,3,4,5].map(r=><button disabled={!answer.trim()} key={r} onClick={async()=>{if(await action({type:"attempt",question:q[2],answer,rating:r,lessonId:lesson.id,topic})){set("");reveal(false)}}}>{r}</button>)}</div></div>}
 {history.length>0&&<details><summary>{history.length} tentativi · ripasso {String(history[0].payload.due).slice(0,10)}</summary>{history.map(e=><p key={e.key}>{new Date(e.at).toLocaleString("it-IT")} · {String(e.payload.rating)}/5 · {String(e.payload.answer)}</p>)}</details>}</section>
}
export function Lab({data,lesson,action,choose,initial=0}:{data:ApiData;lesson:Lesson;action:Act;choose:(id:string)=>void;initial?:number}){
 const b=bookOf(data,lesson.id);
 const storage="reader33/"+lesson.id;
 const [index,go]=useState(()=>initial>=0?initial:Number(localStorage.getItem(storage))||0);
 const n=b?.chapters[index]?index:0,c=b?.chapters[n];
 const [mode,change]=useState(b?"Learn":"Originale"),[focus,zoom]=useState(false),[layout,view]=useState("Testo"),[page,jump]=useState(1);
 const [note,write]=useState("");
 const docs=data.documents.filter(d=>d.references.some(r=>r.lessonId===lesson.id));
 const doc=docs[0]??(data.documents.length===1?data.documents[0]:undefined);
 const href=doc?.storageKey?pdf(data,doc.id):null;
 const source=(p:number)=>href?<a key={p} href={href+"#page="+p} target="_blank" rel="noopener">PDF · p. {p}</a>:null;
 const topic=c?.[0]??lesson.title;
 const saved=data.entries.filter(e=>e.kind==="bookmark"&&e.payload.lessonId===lesson.id&&e.payload.value);
 function open(i:number){go(i);localStorage.setItem(storage,String(i));change("Learn");view("Testo")}
 const marked=saved.some(e=>e.payload.topic===topic);
 const review=data.reviews.find(r=>r.lessonId===lesson.id&&!r.completedAt);
 return <div className={focus?"focus33":""}>
 <div className="line33"><select aria-label="Lezione" value={lesson.id} onChange={e=>choose(e.target.value)}>{data.units.map(u=><optgroup label={u.title} key={u.id}>{u.lessons.map(l=><option key={l.id} value={l.id}>{l.title}</option>)}</optgroup>)}</select>
 <button onClick={()=>zoom(!focus)}>{focus?<Minimize2 size={16}/>:<Maximize2 size={16}/>} {focus?"Esci da focus":"Focus"}</button>
 {href&&["Testo","PDF","Affianca"].map(l=><button key={l} aria-pressed={layout===l} onClick={()=>view(l)}>{l}</button>)}</div>
 <div className={layout==="Affianca"?"split33":""}>
 {layout!=="PDF"&&<div style={{minWidth:0}}>
 <div className="line33 tabs33">{(b?["Learn","Explore","Deep Dive","Review","Active Recall","Exam Mode","Originale"]:["Originale"]).map(m=><button key={m} aria-pressed={m===mode} onClick={()=>change(m)}>{m}</button>)}</div>
 {b&&c&&mode!=="Originale"?<div key={mode} className="enter33">
 <section className="hero33"><small>MASTERY · EDIZIONE IN VALUTAZIONE</small><h1>{b.title}</h1><p>{b.intro}</p></section>
 {mode==="Learn"&&<><details><summary>Prerequisiti e obiettivi</summary><p>{b.prereq}</p></details>
 <div className="line33">{b.chapters.map(([t],i)=><button key={t} aria-pressed={n===i} onClick={()=>open(i)}>{i+1} · {t}</button>)}</div>
 <article key={n} className="pane33 enter33"><div className="line33"><small>DALLE DIAPOSITIVE</small>{c[1].map(source)}</div><h2>{c[2]}</h2><p>{c[3]}</p><h3>Ragionamento guidato</h3><p>{c[4]}</p><div className="call33"><h3>Leggi la figura</h3><p>{c[5]}</p>{href&&<button onClick={()=>{jump(c[1].at(-1)!);view("Affianca")}}>Affianca la fonte · p. {c[1].at(-1)}</button>}</div>
 <details><summary>Errore da evitare</summary><p>{c[6]}</p></details>
 <div className="line33"><button onClick={()=>action({type:"bookmark",lessonId:lesson.id,topic,value:!marked})}><Bookmark size={15}/>{marked?"Rimuovi segnalibro":"Salva segnalibro"}</button><button className="go33" onClick={()=>n+1<b.chapters.length?open(n+1):change("Active Recall")}>Continua →</button></div></article>
 {saved.map(e=><button key={e.key} onClick={()=>open(b.chapters.findIndex(t=>t[0]===e.payload.topic))}>★ {String(e.payload.topic)}</button>)}</>}
 {mode==="Explore"&&b.visuals.map(v=><VisualBlock key={v[1]} v={v} source={source}/>)}
 {mode==="Deep Dive"&&<>{b.chapters.map(t=><details key={t[0]}><summary>{t[2]}</summary><p>{t[4]}</p><p>{t[5]}</p><div className="line33">{t[1].map(source)}</div></details>)}<section className="pane33"><small>INTEGRAZIONE ESTERNA · OLTRE LE SLIDE</small><p>Alcune persone prive di visione cosciente conservano la risposta alla luce attraverso il tratto retinoipotalamico. In assenza di percezione luminosa anche non cosciente, il ritmo può scorrere senza allinearsi alla giornata esterna. È la distinzione tra percezione visiva e sincronizzazione.</p><a href="https://www.ncbi.nlm.nih.gov/books/NBK550972/" target="_blank" rel="noopener">Arendt e Aulinas · Endotext, sezione sulla cecità</a></section></>}
 {mode==="Review"&&b.chapters.map((t,i)=><section className="pane33" key={t[0]}><h3>{t[0]}</h3><p>{t[6]}</p><button onClick={()=>open(i)}>Riprendi la teoria</button> {source(t[1][0])}</section>)}
 {["Active Recall","Exam Mode"].includes(mode)&&b.questions.filter(q=>(q[1]==="Richiamo")===(mode==="Active Recall")).map(q=><Exercise key={q[2]} {...{q,data,action,lesson}} topic={b.chapters[q[0]][0]} source={b.chapters[q[0]][1].map(source)}/>)}
 </div>:<article className="pane33"><small>LEZIONE ORIGINALE</small><h1>{lesson.title}</h1><p style={{whiteSpace:"pre-line"}}>{lesson.content}</p>{docs.map(d=>d.references.filter(r=>r.lessonId===lesson.id).map((r,i)=><p key={i}>{r.label} · {d.storageKey&&<a href={pdf(data,d.id)+"#page="+r.pageStart} target="_blank" rel="noopener">{d.title} p. {r.pageStart}–{r.pageEnd}</a>}</p>))}</article>}
 <section className="pane33"><h3>Quaderno</h3><textarea value={note} onChange={e=>write(e.target.value)} placeholder="Annota un collegamento…"/><button disabled={!note.trim()} onClick={async()=>{if(await action({type:"note.create",title:topic,noteBody:note,lessonId:lesson.id}))write("")}}>Salva nota</button>
 {data.notes.filter(a=>a.lessonId===lesson.id).map(a=><p key={a.id}><b>{a.title}</b> · {a.body}</p>)}</section>
 <button disabled={lesson.completed} onClick={()=>action({type:"lesson.complete",lessonId:lesson.id})}>{lesson.completed?"Lezione completata":"Completa lezione e pianifica il ripasso"}</button>
 {review&&<details><summary>Ripasso · {review.dueDate.slice(0,10)}</summary>Valuta il ripasso svolto {[1,2,3,4,5].map(r=><button key={r} onClick={()=>action({type:"review.complete",reviewId:review.id,rating:r})}>{r}/5</button>)}</details>}</div>}
 {layout!=="Testo"&&href&&<div className="pdf33"><div className="line33">Pagina <input aria-label="Pagina" style={{width:78}} type="number" min={1} value={page} onChange={e=>jump(Math.max(1,+e.target.value))}/>{source(page)}</div><iframe title="PDF originale" src={href+"#page="+page}/></div>}</div></div>
}
