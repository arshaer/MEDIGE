import {createHash,createPublicKey,randomBytes,randomUUID,verify} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {prisma} from "./prisma";
import {site,rpID} from "./auth-domain";

export const cookie="__Host-medige";
export const challengeCookie="__Host-medige-nonce";
export const options={httpOnly:true,secure:true,sameSite:"strict" as const,path:"/"};
export const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
export const random=()=>randomBytes(32).toString("base64url");
export const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
export const denied=()=>reply({error:"Accesso richiesto"},401);
export function stable(req:NextRequest){
 return (process.env.VERCEL_ENV!=="production"||rpID==="medige.vercel.app") && req.headers.get("host")===rpID && req.nextUrl.origin===site;
}
export function localSignature(message:string,sig:string){
 try{
   if(!/^[\w-]{86}$/.test(sig))return false;
   const key=createPublicKey({key:Buffer.from(process.env.MEDIGE_OWNER_PUBLIC_KEY!,"base64"),format:"der",type:"spki"});
   return verify(null,Buffer.from(message),key,Buffer.from(sig,"base64url"));
 }catch{return false}
}
type Session={id:string;credential:string|null;created:Date;expires:Date};
export function device(req:NextRequest){
 const ua=req.headers.get("user-agent")??"";
 const os=/iPad/.test(ua)?"iPad":/iPhone/.test(ua)?"iPhone":/Macintosh/.test(ua)?"Mac o iPad":/Windows/.test(ua)?"Windows":/Android/.test(ua)?"Android":"Altro";
 return os+" · "+(/Edg/.test(ua)?"Edge":/CriOS|Chrome/.test(ua)?"Chrome":/Safari/.test(ua)?"Safari":/Firefox/.test(ua)?"Firefox":"Browser");
}
export async function session(req:NextRequest){
 const value=req.cookies.get(cookie)?.value;
 if(!value)return null;
 const origin=req.nextUrl.origin,hash=digest(value);
 // Import only a still-valid pre-migration owner proof. Expired session rows
 // remain tombstones until the original proof can no longer be replayed.
 if(value.includes(".")){
   const [ts,nonce,sig,...extra]=value.split(".");
   const age=Date.now()-Number(ts);
   if(extra.length||!/^[0-9]{13}$/.test(ts)||!/^[\w-]{43}$/.test(nonce)||!(age>=0&&age<43200000)||!localSignature(origin+"."+ts+"."+nonce,sig))return null;
   await prisma.$executeRaw`INSERT INTO medige_session(id,digest,origin,device,created,expires) VALUES
    (${randomUUID()}::uuid,${hash},${origin},${device(req)},${new Date(Number(ts))},${new Date(Number(ts)+43200000)}) ON CONFLICT(digest) DO NOTHING`;
 }else if(!/^[\w-]{43}$/.test(value))return null;
 const [s]=await prisma.$queryRaw<Session[]>`SELECT s.id,s.credential,s.created,s.expires FROM medige_session s
 LEFT JOIN medige_passkey p ON p.id=s.credential WHERE s.digest=${hash} AND s.origin=${origin} AND s.expires>now()
 AND (s.credential IS NULL OR (p.rp=${rpID} AND p.id IS NOT NULL AND p.revoked IS NULL))`;
 return s??null;
}
export async function authorized(req:NextRequest){return !!(await session(req))}
export async function canWrite(req:NextRequest){return req.headers.get("origin")===req.nextUrl.origin && await authorized(req)}
export async function signIn(req:NextRequest,credential:string|null){
 const token=random(),hash=digest(token),old=digest(req.cookies.get(cookie)?.value??"");
 const seconds=credential?30*86400:43200;
 await prisma.$transaction(async tx=>{
  if(credential){
   const ok=await tx.$queryRaw<unknown[]>`SELECT id FROM medige_passkey WHERE rp=${rpID} AND id=${credential} AND revoked IS NULL FOR UPDATE`;
   if(!ok.length)throw Error("Revoked");
  }
  await tx.$executeRaw`UPDATE medige_session SET expires=now() WHERE digest=${old} AND expires>now()`;
  await tx.$executeRaw`DELETE FROM medige_session WHERE expires<now()-interval '1 day'`;
  await tx.$executeRaw`INSERT INTO medige_session(id,digest,origin,credential,device,expires) VALUES
   (${randomUUID()}::uuid,${hash},${req.nextUrl.origin},${credential},${device(req)},${new Date(Date.now()+seconds*1000)})`;
 });
 const r=reply({ok:true});
 r.cookies.set(cookie,token,{...options,maxAge:seconds});
 r.cookies.set(challengeCookie,"",{...options,maxAge:0});
 return r;
}
export async function issue(flow:string,challenge:string,binding:string,body:unknown){
 const nonce=random();
 await prisma.$executeRaw`DELETE FROM medige_challenge WHERE expires<=now()`;
 await prisma.$executeRaw`INSERT INTO medige_challenge(digest,challenge,origin,flow,binding,expires) VALUES
 (${digest(nonce)},${challenge},${site},${flow},${binding},now()+interval '3 minutes')`;
 const res=reply(body);
 res.cookies.set(challengeCookie,nonce,{...options,maxAge:180});
 return res;
}
export async function consume(req:NextRequest,flow:string,binding:string){
 const key=digest(req.cookies.get(challengeCookie)?.value??"");
 const [row]=await prisma.$queryRaw<{challenge:string}[]>`DELETE FROM medige_challenge
 WHERE digest=${key} AND flow=${flow} AND origin=${site} AND binding=${binding} AND expires>now() RETURNING challenge`;
 return row?.challenge;
}
