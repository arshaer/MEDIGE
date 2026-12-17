import { get } from "@vercel/blob";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorized, denied } from "@/lib/access";

export async function GET(req:NextRequest, context:{params:Promise<{id:string}>}) {
  if(!authorized(req)) return denied();
  const {id}=await context.params;
  const examId=req.nextUrl.searchParams.get("examId");
  const missing=()=>new NextResponse(null,{status:404});
  if(!examId) return missing();
  const doc=await prisma.sourceDocument.findFirst({where:{id,examId,sourceType:"PDF"}});
  if(!doc?.storageKey || !["vercel-blob-private","vercel-blob-private-v2"].includes(doc.storageProvider??"")) return missing();
  if(doc.storageProvider==="vercel-blob-private-v2" && doc.storageKey!=="exams/"+examId+"/"+doc.sha256+".pdf") return missing();
  try {
    const blob=await get(doc.storageKey,{access:"private"});
    if(!blob?.stream) return missing();
    return new NextResponse(blob.stream,{headers:{"Content-Type":"application/pdf","Cache-Control":"private, no-store","Content-Disposition":"inline; filename*=UTF-8''"+encodeURIComponent(doc.fileName||"document.pdf"),"X-Content-Type-Options":"nosniff","Content-Security-Policy":"frame-ancestors 'self'"}});
  } catch {return new NextResponse(null,{status:502});}
}
