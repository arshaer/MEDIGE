"use client";
import {useEffect,useState} from "react";
import {startAuthentication,startRegistration,browserSupportsWebAuthn} from "@simplewebauthn/browser";
import {Fingerprint,KeyRound,ShieldCheck,Monitor,ArrowUpRight} from "lucide-react";
import {site} from "@/lib/auth-domain";

type Credential={id:string;label:string;created:string;used:string|null;backed:boolean};
type Device={id:string;device:string;label:string|null;created:string;expires:string};
type Panel={keys:Credential[];sessions:Device[];current:string;fresh:boolean};
const stamp=(s:string)=>new Date(s).toLocaleString("it-IT",{dateStyle:"medium",timeStyle:"short"});
async function api(action?:string,values:Record<string,unknown>={}){
 const r=await fetch("/api/passkey",action?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...values})}:{cache:"no-store"});
 if(r.status===401){location.reload();throw Error("Sessione terminata.")}
 if(!r.ok)throw Error(r.status===403?"Conferma di nuovo la tua identità.":"Verifica non riuscita. Riprova dalla pagina di accesso.");
 return r.json();
}
async function authenticate(){
 if(!browserSupportsWebAuthn())throw Error("Questo browser non supporta le passkey. Usa Safari o Chrome aggiornato.");
 const response=await startAuthentication({optionsJSON:await api("login.options")});
 await api("login.finish",{response});
}
function explain(e:unknown){
 if(e instanceof Error&&e.name==="Error"&&/^(Verifica|Questo|Conferma|Sessione|Recupero)/.test(e.message))return e.message;
 return "Operazione interrotta. Verifica la connessione e la disponibilità della passkey, poi riprova.";
}
export async function logout(){
 try{
  if(!(await fetch("/api/access",{method:"DELETE"})).ok)throw Error();
  sessionStorage.clear();location.replace("/");
 }catch{alert("Uscita non confermata. Verifica la connessione e riprova.")}
}
async function recover(file:File){
 if(file.size>4096)throw Error("Recupero non riuscito.");
 const pem=(await file.text()).replace(/-----[^-]+-----|\s/g,"");
 const key=await crypto.subtle.importKey("pkcs8",Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),"Ed25519",false,["sign"]);
 const {challenge}=await (await fetch("/api/access",{cache:"no-store"})).json();
 if(!challenge.startsWith(site+".owner-recovery."))throw Error();
 const sig=await crypto.subtle.sign("Ed25519",key,new TextEncoder().encode(challenge));
 const body=btoa(String.fromCharCode(...new Uint8Array(sig))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
 if(!(await fetch("/api/access",{method:"POST",body})).ok)throw Error("Recupero non riuscito. Controlla la chiave.");
}
function Recovery({run,busy}:{run:(task:()=>Promise<void>)=>void;busy:boolean}){
 return <details><summary><KeyRound size={16}/> Recupero protetto</summary>
 <p>Solo sul Mac del proprietario, seleziona owner.pem. Il browser firma una richiesta monouso. La chiave resta sul Mac.</p>
 <input aria-label="Chiave di recupero" type="file" accept=".pem" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)run(()=>recover(f))}}/></details>;
}
export function Login(){
 const [busy,set]=useState(false),[error,say]=useState("");
 const [dark,toggle]=useState(()=>localStorage.theme33?localStorage.theme33==="dark":matchMedia("(prefers-color-scheme: dark)").matches);
 async function run(task:()=>Promise<void>){
  set(true);say("");
  try{await task();location.reload()}catch(e){say(explain(e));set(false)}
 }
 return <div className={"gate34"+(dark?" night34":"")}>
 <button className="theme34" onClick={()=>{localStorage.theme33=dark?"light":"dark";toggle(!dark)}}>{dark?"Tema chiaro":"Tema scuro"}</button>
 <main className="login34">
 <div className="word34"><i>M</i> MEDIGE</div>
 <div className="print34"><Fingerprint size={58} strokeWidth={1.35}/></div>
 <h1>Bentornato</h1><p>Accedi al tuo spazio di studio personale.</p>
 {location.origin===site?<><button className="primary34" disabled={busy} onClick={()=>run(authenticate)}><Fingerprint size={21}/>{busy?"Verifica in corso…":"Accedi con Passkey"}</button>
 <p className="hint34">Primo accesso? Usa il recupero sul Mac, poi aggiungi una passkey in Sicurezza.</p>
 <Recovery run={run} busy={busy}/></>:<a className="primary34" href={site+location.search}>Apri MEDIGE sul dominio stabile <ArrowUpRight size={18}/></a>}
 {error&&<p role="alert">{error}</p>}
 </main><small><ShieldCheck size={16}/> Le informazioni biometriche restano sul dispositivo.</small></div>
}
export function Security(){
 const [panel,show]=useState<Panel>(),[name,label]=useState("Passkey personale"),[busy,set]=useState(false),[message,say]=useState("");
 async function refresh(){show(await api())}
 useEffect(()=>{if(location.origin===site)refresh().catch(e=>say(explain(e)))},[]);
 async function run(task:()=>Promise<unknown>,success="Modifiche salvate."){
  set(true);say("");
  try{await task();await refresh();say(success)}catch(e){say(explain(e));await refresh().catch(()=>{})}finally{set(false)}
 }
 const [stableHost,check]=useState(true);
 useEffect(()=>check(location.origin===site),[]);
 if(!stableHost)return <a href={site}>Apri Sicurezza sul dominio stabile</a>;
 return <section className="security34"><div className="head34"><ShieldCheck size={24}/><h2>Sicurezza</h2></div>
 <p>Una passkey sincronizzata può essere usata su più dispositivi. Le sessioni identificano i singoli accessi.</p>
 <div role="status">{busy?"Verifica in corso…":message}</div>
 {panel&&<fieldset disabled={busy}>
 <h3>Passkey registrate · {panel.keys.length}</h3>
 {!panel.keys.length&&<p>Per usare la stessa passkey su Mac e iPad, salvala in Password di Apple e attiva il portachiavi iCloud su entrambi. Conserva owner.pem sul Mac.</p>}
 {panel.keys.map(k=><div key={k.id} className="row34"><strong>{k.label}</strong><p>Creata il {stamp(k.created)} · {k.backed?"Backup segnalato dal gestore":"Backup non segnalato"}<br/>Ultimo utilizzo · {k.used?stamp(k.used):"mai"}</p>
 <button onClick={()=>{const name=prompt("Nome della passkey",k.label)?.trim();if(name)run(()=>api("rename",{id:k.id,name}))}}>Rinomina</button>
 <button disabled={!panel.fresh} onClick={()=>{if(confirm("Revocare questa passkey su tutti i dispositivi e chiudere le sue sessioni? "+(panel.keys.length===1?"Resterà il recupero tramite owner.pem.":"")))run(()=>api("revoke",{id:k.id}))}}>Revoca</button></div>)}
 {panel.fresh?<form onSubmit={e=>{e.preventDefault();run(async()=>{
 if(!browserSupportsWebAuthn())throw Error("Questo browser non supporta le passkey. Usa Safari o Chrome aggiornato.");
 const optionsJSON=await api("register.options");
 const response=await startRegistration({optionsJSON});
 await api("register.finish",{response,name});
 },"Passkey aggiunta. Prova l’accesso prima di chiudere questa sessione.")}}>
 <label>Nome della passkey<input value={name} onChange={e=>label(e.target.value)} required maxLength={60}/></label>
 <button className="primary34" disabled={!name.trim()}><Fingerprint size={20}/>Aggiungi passkey</button></form>:<><p>Per aggiungere o revocare passkey, conferma la tua identità. Dopo dieci minuti è richiesta una nuova verifica.</p>{panel.keys.length>0?<button onClick={()=>run(authenticate)}>Conferma con passkey</button>:<p>Usa Recupero protetto qui sotto per confermare la tua identità.</p>}</>}
 <h3>Sessioni attive</h3>
 {panel.sessions.map(s=><div className="row34" key={s.id}><strong><Monitor size={15}/> {s.device} {panel.current===s.id?"· Questa sessione":""}</strong>
 <p>{s.label??"Recupero del proprietario"} · {stamp(s.created)}<br/>Scade il {stamp(s.expires)}</p>
 {s.id===panel.current?<button onClick={logout}>Esci</button>:<button onClick={()=>run(()=>api("end",{id:s.id}))}>Termina sessione</button>}</div>)}
 {panel.sessions.length>1&&<button onClick={()=>run(()=>api("endOthers"))}>Termina le altre sessioni</button>}
 <Recovery busy={busy} run={task=>run(task,"Identità confermata.")}/>
 </fieldset>}</section>
}
