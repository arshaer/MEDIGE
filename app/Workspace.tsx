"use client";
import {useEffect,useState} from "react";
type Exam={id:string;title:string};
export default function Workspace({children}:{children:(id:string,options:React.ReactNode)=>React.ReactNode}){
 const [list,setList]=useState<Exam[]>([]);
 const [locked,setLocked]=useState<boolean>();
 const [id,setId]=useState("");
 const [message,setMessage]=useState("");
 async function refresh(){
   const res=await fetch("/api/medige",{cache:"no-store"});
   if(res.status===401){setLocked(true);return;}
   if(!res.ok) throw Error("Elenco non disponibile");
   const {exams}=await res.json();
   setList(exams); setLocked(false);
   const target=new URLSearchParams(location.search).get("examId");
   if(exams.some((e:Exam)=>e.id===target)) setId(target!);
 }
 useEffect(()=>{refresh().catch(e=>setMessage(e.message));},[]);
 async function login(file:File){
   try{
    const pem=(await file.text()).replace(/-----[^-]+-----|\s/g,"");
    const key=await crypto.subtle.importKey("pkcs8",Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),"Ed25519",false,["sign"]);
    const {challenge}=await (await fetch("/api/access",{cache:"no-store"})).json();
    if(!challenge.startsWith(location.origin+".")) throw Error();
    const sig=await crypto.subtle.sign("Ed25519",key,new TextEncoder().encode(challenge));
    const body=btoa(String.fromCharCode(...new Uint8Array(sig))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
    if(!(await fetch("/api/access",{method:"POST",body})).ok) throw Error();
    setMessage(""); await refresh();
   }catch{setMessage("Accesso non riuscito. Verifica la chiave e il browser.");}
 }
 async function ingest(form:HTMLFormElement){
   const data=new FormData(form);
   data.set("manifest",await (data.get("manifest") as File).text());
   setMessage("Verifica del PDF in corso…");
   const res=await fetch("/api/import",{method:"POST",body:data});
   const result=await res.json();
   if(!res.ok){setMessage(JSON.stringify(result));return;}
   setMessage((result.created?"Registrato":"Già registrato")+" · SHA-256 "+result.sha256);
   await refresh();
 }
 const exit=<button className="quiet-link" onClick={async()=>{await fetch("/api/access",{method:"DELETE"});location.assign("/")}}>Esci</button>;
 const select=<select aria-label="Esame" style={{width:"100%",color:"inherit",background:"transparent",font:"inherit"}} value={id} onChange={e=>location.assign(e.target.value?"/?examId="+encodeURIComponent(e.target.value):"/")}><option value="">Tutti gli esami</option>{list.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select>;
 if(id && !locked) return children(id,<div style={{width:"100%",minWidth:0}}>{select}{exit}</div>);
 return <main style={{maxWidth:650,margin:"10vh auto",padding:32,display:"grid",gap:22,overflowWrap:"anywhere"}}>
 <span className="eyebrow">MEDIGE · STUDIO PERSONALE</span>
 {locked===undefined?<p>Connessione…</p>:locked?<><h1>Accedi a MEDIGE</h1><p>Seleziona la chiave personale. La firma viene generata sul dispositivo.</p><input aria-label="Chiave personale" type="file" accept=".pem" onChange={e=>{const f=e.target.files?.[0];if(f)void login(f);e.target.value="";}}/></>:<>
 <h1>I tuoi esami</h1>{select}
 {list.map(e=><a key={e.id} className="primary-button" href={"/?examId="+encodeURIComponent(e.id)}>{e.title}</a>)}
 <details><summary>Importa materiale</summary><form style={{display:"grid",gap:16,paddingTop:20}} onSubmit={e=>{e.preventDefault();ingest(e.currentTarget).catch(()=>setMessage("Riprova con gli stessi file."));}}>
 <label>PDF originale <input required type="file" accept=".pdf" name="pdf"/></label>
 <label>Lezione JSON <input required type="file" accept=".json" name="manifest"/></label>
 <button className="primary-button">Verifica e registra</button></form></details>{exit}</>}
 <output>{message}</output></main>;
}
