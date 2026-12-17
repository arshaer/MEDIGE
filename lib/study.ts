import {prisma} from "./prisma";
import {randomUUID} from "node:crypto";
import type {Prisma} from "@prisma/client";
type DB=Prisma.TransactionClient;
export type Entry={kind:string;key:string;at:Date;payload:Record<string,unknown>};
export const entries=(id:string)=>prisma.$queryRaw<Entry[]>`SELECT kind,key,at,payload FROM "StudyEntry" WHERE "examId"=${id} ORDER BY at DESC`;
async function save(tx:DB,id:string,kind:string,key:string,data:unknown){
 await tx.$executeRaw`INSERT INTO "StudyEntry" ("examId",kind,key,payload) VALUES (${id},${kind},${key},${JSON.stringify(data)}::jsonb) ON CONFLICT ("examId",kind,key) DO UPDATE SET payload=EXCLUDED.payload,at=now()`;
}
export async function catalog(){
 const archived=await prisma.$queryRaw<{examId:string}[]>`SELECT "examId" FROM "StudyEntry" WHERE kind='archive' AND payload->>'value'='true'`;
 return (await prisma.exam.findMany({select:{id:true,title:true,slug:true},orderBy:{title:"asc"}})).map(e=>({...e,archived:archived.some(a=>a.examId===e.id)}));
}
type Input={type:string;title?:string;lessonId?:string;sessionId?:string;unitId?:string;date?:string;minutes?:number;planItemId?:string;value?:boolean;question?:string;answer?:string;rating?:number;conceptId?:string;topic?:string};
export async function study(examId:string,b:Input){
 const title=b.title?.trim(),lessonId=b.lessonId;
 if(b.type==="exam.edit"&&title)await prisma.exam.update({where:{id:examId},data:{title,examDate:b.date?new Date(b.date):null}});
 else if(b.type==="archive")await save(prisma,examId,"archive","exam",{value:b.value===true});
 else if(b.type==="unit.save"&&title){
  if(b.unitId)await prisma.studyUnit.update({where:{id:b.unitId,examId},data:{title}});
  else await prisma.studyUnit.create({data:{title,examId,slug:randomUUID()}});
 }else if(b.type==="plan.save"&&title&&b.date&&Number.isInteger(b.minutes)&&Number(b.minutes)>0){
  const values={title,date:new Date(b.date),estimatedMinutes:b.minutes,lessonId:lessonId||null};
  if(b.planItemId)await prisma.planItem.update({where:{id:b.planItemId,examId},data:values});
  else await prisma.planItem.create({data:{...values,examId}});
 }else if(b.type==="bookmark"&&lessonId&&b.topic){
  await save(prisma,examId,"bookmark",lessonId+":"+b.topic,{lessonId,topic:b.topic,value:!!b.value});
 }else if(b.type==="attempt"&&lessonId&&b.question&&b.answer?.trim()&&[1,2,3,4,5].includes(Number(b.rating))){
  const due=new Date();due.setUTCDate(due.getUTCDate()+[0,1,2,4,7,14][Number(b.rating)]);
  await save(prisma,examId,"attempt",randomUUID(),{lessonId,question:b.question,answer:b.answer,rating:Number(b.rating),topic:b.topic,due:due.toISOString()});
 }else if(b.type.startsWith("session.")){
  await prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${examId}))`;
   const now=new Date();
   const s=await tx.studySession.findFirst({where:{examId,status:{in:["ACTIVE","PAUSED"]}},orderBy:{startedAt:"desc"}});
   if(b.type==="session.start"&&!s){
    const row=await tx.studySession.create({data:{examId,startedAt:now,lastResumedAt:now,status:"ACTIVE"}});
    await save(tx,examId,"session",row.id,{lessonId,topic:b.topic,minutes:b.minutes||25,intervals:[]});return;
   }
   if(!s||s.id!==b.sessionId)throw Error("Stale session");
   if(b.type==="session.resume"&&s.status==="PAUSED"){
    await tx.studySession.update({where:{id:s.id},data:{status:"ACTIVE",lastResumedAt:now,pausedAt:null}});return;
   }
   const done=b.type==="session.complete";
   if(!done && !(b.type==="session.pause"&&s.status==="ACTIVE"))throw Error("Bad transition");
   const [meta]=await tx.$queryRaw<Entry[]>`SELECT payload FROM "StudyEntry" WHERE "examId"=${examId} AND kind='session' AND key=${s.id}`;
   const start=s.lastResumedAt;
   const intervals=Array.isArray(meta?.payload.intervals)?meta.payload.intervals:[];
   if(start)intervals.push([start,now]);
   const seconds=s.seconds+(start?Math.max(0,Math.floor((+now-+start)/1000)):0);
   await tx.studySession.update({where:{id:s.id},data:{seconds,status:done?"COMPLETED":"PAUSED",pausedAt:done?null:now,endedAt:done?now:null,lastResumedAt:null}});
   await save(tx,examId,"session",s.id,{...meta?.payload,intervals});
  });
 }else return false;
 return true;
}
