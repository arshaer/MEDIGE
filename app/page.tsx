"use client";

import { useContext, useEffect, useMemo, useState } from "react";
import { BookOpen, CalendarDays, Check, ChevronRight, Clock3, FileText, Fullscreen, FolderOpen, Home, LayoutGrid, Map, Menu, Pause, Play, RotateCcw, Search, Settings2, Sun, Target, TimerReset, TrendingUp, UploadCloud, X, ZoomIn, ZoomOut } from "lucide-react";

type View = "Home" | "Exam Dashboard" | "Today" | "Study Reader" | "Roadmap" | "Plan" | "Progress" | "Documents" | "Settings";
export type Lesson = { id: string; title: string; summary: string; content: string; durationMinutes: number; completed: boolean; order: number };
type Unit = { id: string; title: string; description: string | null; order: number; lessons: Lesson[] };
type PlanItem = { id: string; title: string; date: string; estimatedMinutes: number; status: string; lessonId: string | null };
type Session = { id: string; startedAt: string; endedAt: string | null; pausedAt?:string|null; seconds: number; status: string };
type Note = { id: string; title: string; body: string; sourcePage: number | null; lessonId: string | null };
type Concept = { id: string; title: string; description: string; mastery: number };
export type ApiData = {
  entries:{kind:string;key:string;at:string;payload:Record<string,unknown>}[];
  exam: { id: string; title: string; examDate: string | null; description: string | null };
  units: Unit[];
  concepts: Concept[];
  plan: PlanItem[];
  reviews: { id: string; lessonId: string | null; dueDate: string;completedAt:string|null;rating:number|null }[];
  documents: { id: string; title: string; status: string; syncStatus?: string; fileName: string | null; fileUrl?: string | null; localPath?: string | null; fileSize?: number | null; fileModifiedAt?: string | null; sha256?: string | null; storageKey?: string | null; storageProvider?: string | null; references: { lessonId: string | null; conceptId: string | null; pageStart: number | null; pageEnd: number | null; label: string | null }[] }[];
  relations: { id: string; relationType: string; fromConcept: Concept; toConcept: Concept }[];
  notes: Note[];
  sessions: Session[];
  activeSession: { id: string; status: string; elapsedSeconds: number } | null;
  progress: { completedLessons: number; totalLessons: number; percent: number; totalSeconds: number; sessions: number };
};

const nav: { label: View; icon: typeof Home }[] = [
  { label: "Home", icon: Home }, { label: "Exam Dashboard", icon: LayoutGrid }, { label: "Today", icon: Target }, { label: "Study Reader", icon: BookOpen }, { label: "Roadmap", icon: Map }, { label: "Plan", icon: CalendarDays }, { label: "Progress", icon: TrendingUp }, { label: "Documents", icon: FolderOpen }
];
const formatSeconds = (seconds: number) => `${Math.floor(seconds / 3600) ? `${Math.floor(seconds / 3600)}h ` : ""}${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}m`;
const formatDate = (value: string) => new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "short" }).format(new Date(value));

import {Lab,pdf,bookOf} from "./Lab";
import {Agenda,Network,Manage,Analytics,day,clock} from "./Studio";
import {Security} from "./Security";
import {Daily,HomePlan} from "./Daily";
import Workspace from "./Workspace";
export default function Page() {
 return <Workspace>{(id,options)=><ExamPage key={id} id={id} options={options}/>}</Workspace>;
}
function ExamPage({id,options}:{id:string;options:React.ReactNode}) {
  const api="/api/medige?examId="+encodeURIComponent(id);
  const [subject,setSubject]=useState("");
  const [active, setActive] = useState<View>("Home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [dark,setDark]=useState(false),[search,find]=useState(false),[query,type]=useState(""),[chapter,open]=useState(-1),[busy,lock]=useState(false);
 const [minutes,limit]=useState(25),[now,tick]=useState(Date.now());
 useEffect(()=>{setDark(localStorage.theme33==="dark");limit(Number(localStorage.pomo33)||25);const url=new URLSearchParams(location.search);const tab=url.get("view")??sessionStorage.getItem("tab/"+id);if(nav.some(n=>n.label===tab)||tab==="Settings")setActive(tab as View);const deep=url.get("lesson");if(deep)open(Number(url.get("chapter")??0));setSelectedLessonId(deep??localStorage.getItem("lesson/"+id)??undefined);setSubject(deep?"":localStorage.getItem("subject/"+id)??"")},[id]);
  const [data, setData] = useState<ApiData | null>(null);
 useEffect(()=>{if(data?.activeSession?.status!=="PAUSED")return;const t=setInterval(()=>tick(Date.now()),1000);return()=>clearInterval(t)},[data?.activeSession?.status]);
  const [error, setError] = useState("");
  const [selectedLessonId, setSelectedLessonId] = useState<string>();
  const [elapsed, setElapsed] = useState(0);

  const load = async () => {
    try {
      const response = await fetch(api, { cache: "no-store" });
      if (!response.ok) throw new Error("Database non disponibile");
      const next = await response.json() as ApiData;
      setData(next); setElapsed(next.activeSession?.elapsedSeconds ?? 0); setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Errore di caricamento"); }
  };
  useEffect(() => { void load(); }, []);
  useEffect(() => { if (!data?.activeSession || data.activeSession.status !== "ACTIVE") return; const base=data.activeSession.elapsedSeconds,anchor=Date.now();const timer = window.setInterval(() => setElapsed(base+Math.floor((Date.now()-anchor)/1000)), 1000); return () => window.clearInterval(timer); }, [data?.activeSession]);
  const allLessons = useMemo(() => data?.units.flatMap((unit) => unit.lessons) ?? [], [data]);
  const pool=subject?data?.units.find(u=>u.id===subject)?.lessons??[]:allLessons;
  const nextLesson = (active==="Study Reader"||active==="Roadmap"?pool.find(l=>bookOf(data!,l.id)?.adaptiveTopic):undefined) ?? pool.find((lesson) => !lesson.completed) ?? pool[0];
  const selectedLesson = allLessons.find((lesson) => lesson.id === selectedLessonId) ?? nextLesson;
  const select = (view: View, lessonId?: string) => { if (lessonId) {setSelectedLessonId(lessonId);setSubject(data?.units.find(u=>u.lessons.some(l=>l.id===lessonId))?.id??"");} open(-1);sessionStorage.setItem("tab/"+id,view);if(lessonId){localStorage.setItem("lesson/"+id,lessonId);localStorage.setItem("subject/"+id,data?.units.find(u=>u.lessons.some(l=>l.id===lessonId))?.id??"")}history.replaceState(null,"","/?examId="+encodeURIComponent(id)+"&view="+encodeURIComponent(view)+(lessonId?"&lesson="+encodeURIComponent(lessonId):""));setActive(view); setMenuOpen(false);window.scrollTo(0,0); };
  const action = async (payload: Record<string, unknown>) => {
    if(busy){setError("Attendi il salvataggio prima di riprovare.");return false;}lock(true);setError("");try{
    const response = await fetch(api, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    if (response.ok) { const next = await response.json() as ApiData; setData(next); setElapsed(next.activeSession?.elapsedSeconds ?? 0);if(payload.type==="exam.edit")location.reload();return true; }
    throw Error();
    }catch{setError("Salvataggio non confermato. Ricarica per verificare la sessione.");return false}finally{lock(false)}
  };
  const timerAction = () => {
    if (!data?.activeSession) return void action({ type: "session.start",lessonId:selectedLesson?.id,topic:(data&&selectedLesson&&bookOf(data,selectedLesson.id)?.chapters[Number(localStorage.getItem("reader33/"+selectedLesson.id))||0]?.[0])??selectedLesson?.title,minutes });
    if (data.activeSession.status === "ACTIVE") return void action({ type: "session.pause", sessionId: data.activeSession.id });
    return void action({ type: "session.resume", sessionId: data.activeSession.id });
  };
  const completeTimer = () => { if (data?.activeSession) void action({ type: "session.complete", sessionId: data.activeSession.id }); };

  if (!data) return <main className={`app-shell ${dark ? "theme-dark" : ""}`}><section className="content"><div className="page-wrap"><div className="large-placeholder"><div className="placeholder-orb"><BookOpen size={30}/></div><h2>{error ? "Collegamento al database richiesto" : "Caricamento MEDIGE"}</h2><p>{error ? "Controlla la configurazione del database e ricarica la pagina." : "Recupero il tuo percorso di studio persistente."}</p><button className="primary-button" onClick={() => void load()}>Riprova</button></div></div></section></main>;

  const read=(lessonId:string,n=-1)=>{select("Study Reader",lessonId);open(n);if(n>=0)history.replaceState(null,"",location.href+"&chapter="+n)};
  const props={data,action,read};
  const timer=data.activeSession;
  const target=Number(data.entries.find(e=>e.kind==="session"&&e.key===timer?.id)?.payload.minutes??minutes)*60;
  const toggle=()=>{localStorage.theme33=dark?"light":"dark";setDark(!dark)};
  const toggleTimer=()=>{tick(Date.now());timerAction()};
  const breakLeft=timer?.status==="PAUSED"?Math.max(0,Math.ceil(((Date.parse(data.sessions.find(s=>s.id===timer.id)?.pausedAt??"")||0)+300000-now)/1000)):0;
    return <><div role="status" className="notice33">{busy?"Salvataggio…":error}</div><main inert={busy} aria-busy={busy} className={`app-shell ${dark ? "theme-dark" : ""}`}>
    <aside className={`sidebar ${menuOpen ? "open" : ""}`}><div className="brand"><div className="brand-mark">M</div><div><div className="brand-name">MEDIGE</div><div className="brand-sub">studio personale</div></div><button className="close-menu" aria-label="Chiudi menu" onClick={() => setMenuOpen(false)}><X size={18}/></button></div><div className="course-switch">{options}</div><select aria-label="Materia" value={subject} style={{margin:"0 16px 12px",padding:8,borderRadius:8}} onChange={e=>{localStorage.setItem("subject/"+id,e.target.value);setSubject(e.target.value);localStorage.removeItem("lesson/"+id);setSelectedLessonId(undefined);select("Study Reader");}}><option value="">Tutte le materie</option>{data.units.map(u=><option key={u.id} value={u.id}>{u.title}</option>)}</select><nav className="nav"><div className="nav-label">SPAZIO DI STUDIO</div>{nav.map(({ label, icon: Icon }) => <button key={label} aria-current={active===label?"page":undefined} className={active === label ? "active" : ""} onClick={() => select(label)}><Icon size={18}/><span>{label}</span></button>)}</nav><div className="sidebar-bottom"><button onClick={() => select("Settings")}><Settings2 size={17}/>Impostazioni</button></div></aside>
    <section className="content"><header className="topbar"><button className="menu-button" aria-label="Menu" onClick={() => setMenuOpen(true)}><Menu size={21}/></button><div className="breadcrumb"><span>{data.exam.title}</span><ChevronRight size={14}/><strong>{active}</strong></div><div className="top-actions"><button className="icon-button" aria-label="Cerca" onClick={()=>find(!search)}><Search size={18}/></button><button className="icon-button" onClick={toggle} title="Cambia tema">{dark ? <Sun size={18}/> : <span className="theme-moon">◐</span>}</button><button className="icon-button" onClick={toggleTimer}><TimerReset size={18}/><span className="sr-only">Timer</span></button><div className="mini-avatar">M</div></div></header><div className="page-wrap studio33">
 
 {search&&<section className="pane33"><input autoFocus placeholder="Cerca nelle lezioni…" value={query} onChange={e=>type(e.target.value)}/>{allLessons.filter(l=>(l.title+l.content+JSON.stringify(bookOf(data,l.id))).toLowerCase().includes(query.toLowerCase())).map(l=><button key={l.id} onClick={()=>{find(false);read(l.id)}}>{l.title}</button>)}<button onClick={()=>find(false)}>Chiudi</button></section>}
 {timer&&<div className="line33 timer33"><b>{clock(elapsed)} / {clock(target)}</b>{elapsed>=target&&"Obiettivo raggiunto"}{timer.status==="PAUSED"&&<span>{breakLeft?"Pausa · "+clock(breakLeft):"Pausa libera"}</span>}<button disabled={busy} onClick={toggleTimer}>{timer.status==="ACTIVE"?"Pausa":"Riprendi"}</button><button disabled={busy} onClick={completeTimer}>Termina</button></div>}
 <div className="enter33" key={active}>
 <Adaptive id={id} view={active} data={data} reload={load}>
 {active==="Home"&&<><PremiumHomeView data={data} lesson={nextLesson} elapsed={elapsed} timerState={timer?.status} timerAction={toggleTimer} onOpen={select}/><div className="grid33"><section className="pane33"><h2>Sessioni recenti</h2>{data.sessions.length===0&&<p>Avvia il timer per registrare lo studio.</p>}{data.sessions.slice(0,4).map(s=><p key={s.id}>{new Date(s.startedAt).toLocaleString("it-IT")} · {clock(timer?.id===s.id?elapsed:s.seconds)} · {s.status}</p>)}</section><section className="pane33"><h2>Scadenze</h2>{data.exam.examDate&&<p>Esame · {data.exam.examDate.slice(0,10)}</p>}{data.plan.filter(p=>p.status!=="DONE").slice(0,5).map(p=><button key={p.id} onClick={()=>select("Plan")}>{p.date.slice(0,10)} · {p.title}</button>)}{!data.exam.examDate&&!data.plan.some(p=>p.status!=="DONE")&&<p>Nessuna scadenza impostata.</p>}</section></div></>}
 {active==="Study Reader"&&(selectedLesson?<Lab key={selectedLesson.id+":"+chapter+":"+bookOf(data,selectedLesson.id)?.edition} initial={chapter} lesson={selectedLesson} action={action} data={data} choose={read}/>:<p>Non ci sono lezioni per la materia scelta.</p>)}
 {active==="Roadmap"&&<Network {...props} initialLesson={selectedLesson?.id}/>}
 {active==="Progress"&&<Analytics data={data}/>}
 {active==="Exam Dashboard"&&<Manage {...props}/>}
 {(active==="Plan"||active==="Today")&&<Agenda {...props} today={active==="Today"}/>}
 </Adaptive>
 {active==="Documents"&&<><h1>Fonti · {data.exam.title}</h1>{!data.documents.length&&<p>Nessun documento importato.</p>}{data.documents.map(d=><section className="pane33" key={d.id}><h2>{d.title}</h2><p>{d.fileName} · {d.fileSize??"—"} byte · {d.status}</p><small style={{overflowWrap:"anywhere"}}>{d.sha256}</small><div className="line33">{d.storageKey?<a href={pdf(data,d.id)} target="_blank" rel="noopener">Apri PDF privato</a>:"PDF non disponibile"}{Array.from(new Set(d.references.map(r=>r.lessonId))).map(l=>l&&<button key={l} onClick={()=>read(l)}>Apri lezione</button>)}</div></section>)}<a href="/">Importa materiale</a></>}
 {active==="Settings"&&<section className="pane33"><h1>Preferenze</h1><button onClick={toggle}>{dark?"Tema chiaro":"Tema scuro"}</button><label> Obiettivo focus <select value={minutes} onChange={e=>{localStorage.pomo33=e.target.value;limit(+e.target.value)}}>{[15,25,45,50].map(n=><option key={n} value={n}>{n} min</option>)}</select></label><p>Il timer continua dopo l’obiettivo. La pausa suggerita dura cinque minuti. Riprendi manualmente.</p><Security/><a href="/">Gestisci esami e accesso</a></section>}
 </div></div></section>
  </main></>;
}

function TimerButton({ state, onClick }: { state?: string; onClick: () => void }) {
  return <button className="soft-button" onClick={onClick}>{state === "ACTIVE" ? <Pause size={15}/> : <Play size={15}/>} {state === "ACTIVE" ? "Pausa" : state === "PAUSED" ? "Riprendi" : "Avvia timer"}</button>;
}

function PremiumHomeView({ data, lesson, elapsed, timerState, timerAction, onOpen }: { data: ApiData; lesson?: Lesson; elapsed: number; timerState?: string; timerAction: () => void; onOpen: (view: View, lessonId?: string) => void }) {
  const adaptive=useContext(HomePlan);
  if(adaptive){
    lesson=data.units.flatMap(u=>u.lessons).find(l=>l.id===adaptive.next)??lesson;
    data={...data,exam:{...data.exam,examDate:adaptive.exam},progress:{...data.progress,percent:adaptive.coverage}};
  }
  const todayKey = day();
  const dueToday = adaptive?.tasks??data.plan.filter((item) => item.date.slice(0, 10) === todayKey);
  const sessions = data.sessions.filter((session) => session.status === "COMPLETED");
  
  const examDays = data.exam.examDate ? Math.max(0, Math.ceil((new Date(data.exam.examDate).getTime() - Date.now()) / 86400000)) : null;
  const bars = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(); date.setDate(date.getDate() - (6 - index));
    const key = day(date);
    return { label: new Intl.DateTimeFormat("it-IT", { weekday: "short" }).format(date).slice(0, 2), minutes: Math.round(sessions.filter((session) => session.startedAt.slice(0, 10) === key).reduce((sum, session) => sum + session.seconds, 0) / 60) };
  });
  const maxMinutes = Math.max(1, ...bars.map((bar) => bar.minutes));
  const hasStudyData = sessions.some(s=>day(new Date(s.startedAt))>=day(new Date(Date.now()-6*86400000)));
  return <div className="workspace-home">
    <div className="workspace-heading"><div><span className="eyebrow">PERSONAL STUDY WORKSPACE · {new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "long" }).format(new Date()).toUpperCase()}</span><h1>Il tuo spazio per studiare meglio<span className="period">.</span></h1><p className="lead">Un ambiente calmo per costruire il percorso, una sessione alla volta.</p></div><div className="workspace-actions"><span className="live-pill"><i/> {data.exam.title}</span><button className="capsule-button" onClick={() => onOpen("Study Reader", lesson?.id)}><Play size={14} fill="currentColor"/> Continua</button></div></div>
    <div className="home-bento">
      <section className="glass-panel exam-hero"><div className="panel-kicker">ACTIVE EXAM</div><div className="exam-hero-content"><div><h2>{data.exam.title}</h2><p>{data.exam.description}</p><button className="capsule-button dark" onClick={() => onOpen("Exam Dashboard")}>Apri percorso <ChevronRight size={14}/></button></div><div className="countdown-orb"><strong>{examDays ?? "—"}</strong><span>giorni<br/>all'esame</span></div></div><div className="hero-glow"/></section>
      <section className="glass-panel progress-orb-panel"><div className="panel-kicker">PATH PROGRESS</div><div className="progress-orb" style={{ "--progress": `${data.progress.percent * 3.6}deg` } as React.CSSProperties}><div><strong>{data.progress.percent}%</strong><span>completato</span></div></div><p>{adaptive?adaptive.published+" di "+adaptive.total+" lezioni pubblicate":data.progress.completedLessons+" di "+data.progress.totalLessons+" lezioni completate"}</p><button className="quiet-link" onClick={() => onOpen("Progress")}>Vedi andamento <ChevronRight size={13}/></button></section>
      <section className="glass-panel continue-panel"><div className="panel-kicker">CONTINUE STUDYING</div><div className="continue-row"><div className="organic-icon"><BookOpen size={20}/></div><div><h3>{lesson?.title ?? "Percorso pronto"}</h3><span>{lesson?.durationMinutes ?? 0} min · {lesson?.completed ? "completata" : "prossima lezione"}</span></div></div><div className="continue-progress" aria-label="Progresso complessivo"><span style={{ width: `${data.progress.percent}%` }}/></div><button className="capsule-button" onClick={() => onOpen("Study Reader", lesson?.id)}>Apri la lezione <ChevronRight size={14}/></button></section>
      <section className="glass-panel map-preview-panel"><div className="panel-heading compact-heading"><div><div className="panel-kicker">KNOWLEDGE MAP</div><h2>Il percorso si costruisce</h2></div><button className="icon-button" aria-label="Apri rete" onClick={() => onOpen("Roadmap")}><ChevronRight size={17}/></button></div><div className="line33">{(bookOf(data,lesson?.id)?.chapters.map(t=>t[0])??data.concepts.map(c=>c.title)).slice(0,5).map(t=><button key={t} onClick={()=>onOpen("Roadmap")}>{t}</button>)}</div><button className="quiet-link" onClick={()=>onOpen("Roadmap")}>Esplora la rete →</button></section>
      <section className="glass-panel week-panel"><div className="panel-heading compact-heading"><div><div className="panel-kicker">STUDY RHYTHM</div><h2>Ultimi sette giorni</h2></div><button className="quiet-link" onClick={() => onOpen("Progress")}>Analytics <ChevronRight size={13}/></button></div><div className="week-bars">{bars.map((bar) => <div className="week-bar" key={bar.label}><div className={bar.minutes ? "has-data" : ""} style={{ height: `${Math.max(0, bar.minutes / maxMinutes * 100)}%` }} title={`${bar.minutes} minuti`}/><span>{bar.label}</span></div>)}</div><div className="week-total"><strong>{clock(sessions.filter(s=>day(new Date(s.startedAt))>=day(new Date(Date.now()-6*86400000))).reduce((a,s)=>a+s.seconds,0))}</strong><span>{hasStudyData ? "tempo attivo registrato" : "nessun dato reale ancora"}</span></div></section>
      <section className="glass-panel today-panel"><div className="panel-heading compact-heading"><div><div className="panel-kicker">TODAY</div><h2>Il prossimo passo</h2></div><span className="soft-status">{dueToday.length} attività</span></div>{dueToday.length ? dueToday.slice(0, 2).map((item) => <button className="goal-row" key={item.id} onClick={() => adaptive&&!item.lessonId?onOpen("Today"):onOpen("Study Reader", item.lessonId ?? undefined)}><span className={item.status === "DONE" ? "goal-check done" : "goal-check"}>{item.status === "DONE" ? <Check size={12}/> : ""}</span><span>{item.title}<small>{item.estimatedMinutes} min</small></span><ChevronRight size={14}/></button>) : <div className="empty-goal"><Target size={17}/><span>Nessuna attività pianificata per oggi.<small>Il piano apparirà qui quando sarà disponibile.</small></span></div>}<button className="quiet-link" onClick={() => onOpen("Today")}>Apri il piano di oggi <ChevronRight size={13}/></button></section>
      <section className="glass-panel timer-panel"><div className="panel-kicker">FOCUS TIMER</div><div className="timer-main"><div><h2>{clock(elapsed)}</h2><span>{timerState === "ACTIVE" ? "Sessione in corso" : timerState === "PAUSED" ? "In pausa" : "Pronto per il prossimo focus"}</span></div><div className={timerState === "ACTIVE" ? "timer-orbit active" : "timer-orbit"}><Clock3 size={20}/></div></div><TimerButton state={timerState} onClick={timerAction}/></section>
      <section className="glass-panel source-panel"><div className="panel-kicker">FONTI</div><div className="source-row"><div className="organic-icon ice"><FileText size={19}/></div><div><h3>{data.documents[0]?.title ?? "Nessun PDF"}</h3><span>{!data.documents.length ? "Importa la prima fonte" : !data.documents[0]?.storageKey ? "PDF in attesa di importazione" : "Fonte del percorso"}</span></div></div><button className="quiet-link" onClick={() => onOpen("Documents")}>Apri fonti <ChevronRight size={13}/></button></section>
      <section className="glass-panel record-panel"><div className="panel-kicker">PERSONAL RECORDS</div><div className="record-value">{sessions.length}<span>sessioni salvate</span></div><div className="record-divider"/><div className="record-value">{data.reviews.filter(r=>!r.completedAt).length}<span>review aperte</span></div><button className="quiet-link" onClick={() => onOpen("Progress")}>Esplora i dati <ChevronRight size={13}/></button></section>
    </div>
  </div>;
}

function Adaptive({id,view,children,data,reload}:{id:string;view:View;children:React.ReactNode;data:ApiData;reload:()=>Promise<void>}){
 return ["Home","Today","Study Reader","Progress","Plan","Roadmap"].includes(view)?<Daily id={id} view={view} data={data} reload={reload}>{children}</Daily>:<>{children}</>
}
