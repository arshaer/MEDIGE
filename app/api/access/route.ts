import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { authorized, denied } from "@/lib/access";
const options = {httpOnly:true,secure:true,sameSite:"strict" as const,path:"/"};
export function GET(req:NextRequest) {
  const challenge = Date.now()+"."+randomBytes(32).toString("base64url");
  const res=NextResponse.json({challenge:req.nextUrl.origin+"."+challenge},{headers:{"Cache-Control":"no-store"}});
  res.cookies.set("__Host-challenge",challenge,{...options,maxAge:120});
  return res;
}
export async function POST(req:NextRequest) {
  if(req.headers.get("origin")!==req.nextUrl.origin) return denied();
  const challenge=req.cookies.get("__Host-challenge")?.value;
  const signature=await req.text();
  if(!challenge || !/^[\w-]{86}$/.test(signature)) return denied();
  const proof=challenge+"."+signature;
  req.cookies.set("__Host-medige",proof);
  if(!authorized(req)) return denied();
  const res=NextResponse.json({ok:true});
  res.cookies.set("__Host-medige",proof,{...options,maxAge:43200});
  res.cookies.set("__Host-challenge","",{...options,maxAge:0});
  return res;
}
export function DELETE(){
  const res=NextResponse.json({ok:true});
  res.cookies.set("__Host-medige","",{...options,maxAge:0});
  return res;
}
