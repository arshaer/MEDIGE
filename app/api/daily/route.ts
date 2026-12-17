import {NextRequest} from "next/server"
import {authorized,canWrite,denied,reply} from "@/lib/access"
import {prisma} from "@/lib/prisma"
import type {Course} from "@/lib/daily"

export async function GET(req:NextRequest){
 if(!await authorized(req))return denied()
 const id=req.nextUrl.searchParams.get("examId")
 const [row]=await prisma.$queryRaw<{data:Course|null}[]>`SELECT daily35.read(${id}::text) AS data`
 const course=row.data
 if(!course?.plan)return reply(null)
 for(const [key,value] of Object.entries(course.lessons)){
  if(value.status!=="Published")course.lessons[key]={status:value.status,text:"",steps:[]}
 }
 return reply(course)
}
export async function POST(req:NextRequest){
 if(!await canWrite(req))return denied()
 try{
  const {examId,rev,key,topic,task,percent,actual}=await req.json()
  if(typeof examId!=="string"||typeof topic!=="string"||typeof task!=="string"||typeof key!=="string"||!Number.isInteger(rev)||!Number.isInteger(percent)||!Number.isInteger(actual))return reply({error:"Dati non validi"},400)
  const command=JSON.stringify({op:"progress",topic,task,percent,actual})
  await prisma.$queryRaw`SELECT daily35.apply(${examId},${"student:"+key},${rev}::int,${command}::jsonb)`
  return reply({ok:true})
 }catch{return reply({error:"Controlla il piano aggiornato e i prerequisiti."},409)}
}
