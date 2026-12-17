import {NextRequest} from "next/server";
import {generateAuthenticationOptions,generateRegistrationOptions,verifyRegistrationResponse,verifyAuthenticationResponse} from "@simplewebauthn/server";
import {prisma} from "@/lib/prisma";
import {consume,denied,issue,reply,session,signIn,stable} from "@/lib/access";
import {rpID,site} from "@/lib/auth-domain";

export const runtime="nodejs";
const owner=new TextEncoder().encode("medige:personal-owner:v1");
const invalid=()=>reply({error:"Verifica non riuscita. Avvia una nuova richiesta."},400);
type Key={id:string;pub:string;counter:bigint};
const recent=(date:Date)=>Date.now()-date.getTime()<600000;
export async function GET(req:NextRequest){
 if(!stable(req))return denied();
 const current=await session(req);
 if(!current)return denied();
 const keys=await prisma.$queryRaw`SELECT id,label,created,used,backed FROM medige_passkey WHERE rp=${rpID} AND revoked IS NULL ORDER BY created`;
 const sessions=await prisma.$queryRaw`SELECT s.id,s.device,s.created,s.expires,p.label FROM medige_session s LEFT JOIN medige_passkey p ON p.id=s.credential WHERE s.expires>now() AND s.origin=${site} ORDER BY s.created DESC`;
 return reply({keys,sessions,current:current.id,fresh:recent(current.created)});
}
export async function POST(req:NextRequest){
 if(!stable(req)||req.headers.get("origin")!==site||!req.headers.get("content-type")?.startsWith("application/json"))return denied();
 try{
  const {action,response,id,name}=await req.json();
  if(action==="login.options"){
   const options=await generateAuthenticationOptions({rpID,userVerification:"required",timeout:120000});
   return issue("login",options.challenge,"",options);
  }
  if(action==="login.finish"){
   const challenge=await consume(req,"login","");
   if(!challenge||typeof response?.id!=="string"||response.response?.userHandle!==Buffer.from(owner).toString("base64url"))return invalid();
   const [key]=await prisma.$queryRaw<Key[]>`SELECT id,pub,counter FROM medige_passkey WHERE rp=${rpID} AND id=${response.id} AND revoked IS NULL`;
   if(!key)return invalid();
   const result=await verifyAuthenticationResponse({
    response,expectedChallenge:challenge,expectedOrigin:site,expectedRPID:rpID,requireUserVerification:true,
    credential:{id:key.id,publicKey:new Uint8Array(Buffer.from(key.pub,"base64url")),counter:Number(key.counter)}
   });
   if(!result.verified)return invalid();
   const info=result.authenticationInfo;
   const changed=await prisma.$executeRaw`UPDATE medige_passkey SET counter=${info.newCounter},used=now(),backed=${info.credentialBackedUp}
    WHERE rp=${rpID} AND id=${key.id} AND revoked IS NULL AND counter=${key.counter}`;
   if(!changed)return invalid();
   return signIn(req,key.id);
  }
  const current=await session(req);
  if(!current)return denied();
  if(action==="end"&&typeof id==="string"){
   await prisma.$executeRaw`UPDATE medige_session SET expires=now() WHERE id=${id}::uuid AND origin=${site} AND expires>now()`;
   return reply({ok:true});
  }
  if(action==="endOthers"){
   await prisma.$executeRaw`UPDATE medige_session SET expires=now() WHERE origin=${site} AND id<>${current.id}::uuid AND expires>now()`;
   return reply({ok:true});
  }
  const label=typeof name==="string"?name.trim().slice(0,60):"";
  if(action==="rename"&&label&&typeof id==="string"){
   const n=await prisma.$executeRaw`UPDATE medige_passkey SET label=${label} WHERE rp=${rpID} AND id=${id} AND revoked IS NULL`;
   return n?reply({ok:true}):invalid();
  }
  if(!recent(current.created))return reply({error:"Per continuare, conferma di nuovo la tua identità."},403);
  if(action==="register.options"){
   const keys=await prisma.$queryRaw<{id:string}[]>`SELECT id FROM medige_passkey WHERE rp=${rpID} AND revoked IS NULL`;
   const options=await generateRegistrationOptions({
    rpName:"MEDIGE",rpID,userID:new Uint8Array(owner),userName:"Proprietario MEDIGE",
    attestationType:"none",timeout:120000,excludeCredentials:keys,
    authenticatorSelection:{residentKey:"required",requireResidentKey:true,userVerification:"required"}
   });
   return issue("register",options.challenge,current.id,options);
  }
  if(action==="register.finish"&&label){
   const challenge=await consume(req,"register",current.id);
   if(!challenge)return invalid();
   const result=await verifyRegistrationResponse({response,expectedChallenge:challenge,expectedOrigin:site,expectedRPID:rpID,requireUserVerification:true,requireUserPresence:true});
   const info=result.registrationInfo;
   if(!result.verified||!info)return invalid();
   const k=info.credential;
   const n=await prisma.$executeRaw`INSERT INTO medige_passkey(rp,id,label,pub,counter,backed)
    SELECT ${rpID},${k.id},${label},${Buffer.from(k.publicKey).toString("base64url")},${k.counter},${info.credentialBackedUp}
    FROM medige_session WHERE id=${current.id}::uuid AND expires>now() FOR UPDATE`;
   return n?reply({ok:true}):denied();
  }
  if(action==="revoke"&&typeof id==="string"){
   await prisma.$transaction(async tx=>{
    await tx.$executeRaw`UPDATE medige_passkey SET revoked=now() WHERE rp=${rpID} AND id=${id} AND revoked IS NULL`;
    await tx.$executeRaw`UPDATE medige_session SET expires=now() WHERE origin=${site} AND credential=${id} AND expires>now()`;
   });
   return reply({ok:true});
  }
  return invalid();
 }catch{return invalid()}
}
