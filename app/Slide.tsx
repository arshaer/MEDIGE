"use client";
import {useEffect,useRef,useState} from "react";

type Draw={promise:Promise<void>;cancel():void};
type Page={getViewport(o:{scale:number}):{width:number;height:number};render(o:object):Draw;cleanup():void};
type DocumentHandle={numPages:number;getPage(n:number):Promise<Page>};
type Task={promise:Promise<DocumentHandle>;destroy():Promise<void>};
type PdfModule={GlobalWorkerOptions:{workerSrc:string};getDocument(o:object):Task};

export default function Slide({url,page,jump}:{url:string;page:number;jump:(n:number)=>void}){
 const ref=useRef<HTMLCanvasElement>(null);
 const [doc,load]=useState<DocumentHandle>(),[zoom,setZoom]=useState(1),[status,say]=useState("Apertura PDF…");
 useEffect(()=>{
  let stopped=false,task:Task|undefined;
  const src="/pdfjs/legacy.mjs";
  (async()=>{
   const pdf=await import(/* webpackIgnore: true */ src) as PdfModule;
   if(stopped)return;
   pdf.GlobalWorkerOptions.workerSrc="/pdfjs/worker.mjs";
   task=pdf.getDocument({url,withCredentials:true,disableAutoFetch:true,disableStream:true,rangeChunkSize:524288,isEvalSupported:false,enableXfa:false});
   const result=await task.promise;
   if(!stopped)load(result);
  })().catch(()=>{if(!stopped)say("Anteprima non disponibile. Apri il PDF originale.")});
  return()=>{stopped=true;void task?.destroy()};
 },[url]);
 useEffect(()=>{
  if(!doc)return;
  let stopped=false,draw:Draw|undefined;
  say("Caricamento pagina…");
  (async()=>{
   const pdfPage=await doc.getPage(page);
   const canvas=ref.current;
   if(!canvas||stopped)return;
   const box=pdfPage.getViewport({scale:1});
   const viewport=pdfPage.getViewport({scale:Math.min(2200/box.width,2600/box.height)});
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   draw=pdfPage.render({canvas,canvasContext:canvas.getContext("2d"),viewport});
   await draw.promise;
   if(!stopped){say("");pdfPage.cleanup()}
  })().catch(()=>{if(!stopped)say("Pagina non disponibile. Controlla il numero o apri il PDF.")});
  return()=>{stopped=true;draw?.cancel()};
 },[doc,page]);
 return <><div className="line33"><button aria-label="Pagina precedente" disabled={page<=1} onClick={()=>jump(page-1)}>←</button><span>{page} / {doc?.numPages??"…"}</span><button aria-label="Pagina successiva" disabled={!doc||page>=doc.numPages} onClick={()=>jump(page+1)}>→</button><button disabled={zoom<=1} onClick={()=>setZoom(zoom-.5)}>−</button>{zoom*100}%<button disabled={zoom>=4} onClick={()=>setZoom(zoom+.5)}>+</button></div>
 {status&&<p role="status">{status}</p>}<div style={{overflow:"auto",maxHeight:"62dvh",borderRadius:12}}><canvas ref={ref} aria-label={"Pagina originale "+page} style={{width:zoom*100+"%",height:"auto",display:status?"none":"block"}}/></div></>;
}
