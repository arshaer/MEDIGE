import { NextRequest, NextResponse } from "next/server";
import { createHash, randomUUID } from "node:crypto";
import { get, put } from "@vercel/blob";
import { canWrite, denied } from "@/lib/access";
import { prisma } from "@/lib/prisma";

export const maxDuration=60;
const hash=(bytes:ArrayBuffer)=>createHash("sha256").update(Buffer.from(bytes)).digest("hex");
type Ref={pageStart:number;pageEnd:number;label:string};
type Manifest={exam:string;slug:string;subject:string;title:string;summary:string;content:string;sha256:string;pages:number;refs:Ref[]};
const invalid=()=>NextResponse.json({error:"File o metadati non validi"},{status:400});

export async function POST(req:NextRequest){
  if(!canWrite(req)) return denied();
  const data=await req.formData();
  const file=data.get("pdf");
  if(!(file instanceof File) || file.size>4300000) return invalid();
  const bytes=await file.arrayBuffer();
  const sha256=hash(bytes);
  let m:Manifest;
  try {m=JSON.parse(String(data.get("manifest")));} catch {return invalid();}
  if(!m || m.sha256!==sha256 || Buffer.from(bytes).subarray(0,5).toString()!=="%PDF-" ||
    ![m.exam,m.slug,m.subject,m.title,m.summary,m.content].every(x=>typeof x==="string"&&x.trim()) ||
    !/^[a-z0-9-]{1,80}$/.test(m.slug) || !Number.isInteger(m.pages)||m.pages<1 ||
    !Array.isArray(m.refs)||!m.refs.length||!m.refs.every(r=>r && typeof r.label==="string" && Number.isInteger(r.pageStart)&&Number.isInteger(r.pageEnd)&&r.pageStart>=1&&r.pageEnd<=m.pages&&r.pageStart<=r.pageEnd)) return invalid();

  // Deterministic identity lets a retry recover a verified object after an ambiguous commit.
  const existing=await prisma.exam.findUnique({where:{slug:m.slug},select:{id:true,title:true}});
  if(existing && existing.title!==m.exam) return invalid();
  const examId=existing?.id ?? "exam-"+m.slug;
  const slug=m.slug+"-"+sha256;
  const storageKey="exams/"+examId+"/"+sha256+".pdf";
  const provider="vercel-blob-private-v2";
  let stage="storage read";
  try {
    let blob=await get(storageKey,{access:"private"});
    if(!blob){
      stage="storage upload";
      await put(storageKey,Buffer.from(bytes),{access:"private",contentType:"application/pdf",addRandomSuffix:false,allowOverwrite:false});
      stage="storage readback";
      blob=await get(storageKey,{access:"private"});
    }
    if(!blob?.stream || hash(await new Response(blob.stream).arrayBuffer())!==sha256) throw Error("integrity");
    stage="transaction";
    const result=await prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${m.slug}))`;
      const exam=await tx.exam.upsert({where:{slug:m.slug},create:{id:examId,title:m.exam,slug:m.slug},update:{}});
      if(exam.id!==examId || exam.title!==m.exam) throw Error("conflict");
      const prior=await tx.sourceDocument.findFirst({where:{examId,sha256},include:{references:true}});
      if(prior){
        if(prior.storageKey!==storageKey || prior.references.length!==m.refs.length || prior.storageProvider!==provider) throw Error("conflict");
        return {created:false,documentId:prior.id};
      }
      const unit=await tx.studyUnit.upsert({where:{slug:m.slug+"-"+createHash("sha256").update(m.subject).digest("hex")},create:{examId,title:m.subject,slug:m.slug+"-"+createHash("sha256").update(m.subject).digest("hex")},update:{}});
      if(unit.examId!==examId) throw Error("conflict");
      const lesson=await tx.lesson.create({data:{unitId:unit.id,title:m.title,slug,summary:m.summary,content:m.content,durationMinutes:15,order:await tx.lesson.count({where:{unitId:unit.id}})}});
      const doc=await tx.sourceDocument.create({data:{id:randomUUID(),examId,slug,title:file.name,fileName:file.name,fileSize:file.size,sha256,storageKey,storageProvider:provider,status:"READY",syncStatus:"SYNCED",pageCount:m.pages}});
      await tx.sourceReference.createMany({data:m.refs.map(({pageStart,pageEnd,label})=>({pageStart,pageEnd,label,documentId:doc.id,lessonId:lesson.id}))});
      return {created:true,documentId:doc.id};
    });
    return NextResponse.json({...result,examId,sha256});
  } catch(e) {
    // Never delete on an uncertain commit or concurrent upload. Replaying the same pair
    // resumes at this exact key, checks all bytes, and finishes the transaction.
    return NextResponse.json({error:stage+" / "+(e instanceof Error?e.name:"error"),recovery:storageKey},{status:502});
  }
}
