import {NextRequest,NextResponse} from "next/server";
import {issueSignedToken,head,BlobNotFoundError} from "@vercel/blob";
import {handleUploadPresigned} from "@vercel/blob/client";
import {canWrite,denied} from "@/lib/access";
import {prisma} from "@/lib/prisma";
export async function POST(request:NextRequest){
 if(!await canWrite(request))return denied();
 const body=await request.json();
 const {slug,sha256}=JSON.parse(body.payload?.clientPayload??"{}");
 if(typeof slug!=="string"||typeof sha256!=="string"||!/^[a-z0-9-]{1,80}$/.test(slug)||!/^[a-f0-9]{64}$/.test(sha256))return denied();
 const exam=await prisma.exam.findUnique({where:{slug},select:{id:true}});
 const pathname="exams/"+(exam?.id??"exam-"+slug)+"/"+sha256+".pdf";
 if(body.type==="prepare"){
  const exists=await head(pathname).then(()=>true).catch(e=>{if(e instanceof BlobNotFoundError||e.message==="Vercel Blob: The requested blob does not exist")return false;throw e});
  return NextResponse.json({pathname,exists});
 }
 if(body.type!=="blob.generate-presigned-url"||body.payload.pathname!==pathname)return denied();
 return NextResponse.json(await handleUploadPresigned({request,body,getSignedToken:async()=>({
 token:await issueSignedToken({pathname,operations:["put"],maximumSizeInBytes:200*1024*1024,allowedContentTypes:["application/pdf"],validUntil:Date.now()+3600000}),
 urlOptions:{addRandomSuffix:false,allowOverwrite:false,access:"private"}
 })}));
}
