import { get } from "@vercel/blob";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorized, denied } from "@/lib/access";

export async function GET(req:NextRequest, context:{params:Promise<{id:string}>}) {
  if(!await authorized(req)) return denied();
  const {id}=await context.params;
  const examId=req.nextUrl.searchParams.get("examId");
  const missing=()=>new NextResponse(null,{status:404});
  if(!examId) return missing();
  const doc=await prisma.sourceDocument.findFirst({where:{id,examId,sourceType:"PDF"}});
  if(!doc?.storageKey || !["vercel-blob-private","vercel-blob-private-v2"].includes(doc.storageProvider??"")) return missing();
  if(doc.storageProvider==="vercel-blob-private-v2" && doc.storageKey!=="exams/"+examId+"/"+doc.sha256+".pdf") return missing();
  try {
    const range=req.headers.get("range");
    const blob=await get(doc.storageKey,{access:"private",headers:range&&/^bytes=\d+-\d*$/.test(range)?{Range:range}:undefined});
    if(!blob?.stream) return missing();
    const partial=blob.headers.get("content-range");
    return new NextResponse(blob.stream,{status:partial?206:200,headers:{"Accept-Ranges":"bytes",...(partial?{"Content-Range":partial}:{}),"Content-Type":"application/pdf","Cache-Control":"private, no-store","Content-Disposition":"inline; filename*=UTF-8''"+encodeURIComponent(doc.fileName||"document.pdf"),"X-Content-Type-Options":"nosniff","Content-Security-Policy":"frame-ancestors 'self'"}});
  } catch {return new NextResponse(null,{status:502});}
}
