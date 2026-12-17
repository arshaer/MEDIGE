import {NextRequest} from "next/server";
import {challengeCookie,consume,cookie,denied,digest,issue,localSignature,options,random,reply,session,signIn,stable} from "@/lib/access";
import {prisma} from "@/lib/prisma";
import {site} from "@/lib/auth-domain";

export async function GET(req:NextRequest){
 if(!stable(req)||req.headers.get("sec-fetch-site")==="cross-site")return denied();
 const challenge=site+".owner-recovery."+random();
 return issue("recover",challenge,"",{challenge});
}
export async function POST(req:NextRequest){
 if(!stable(req)||req.headers.get("origin")!==site)return denied();
 const challenge=await consume(req,"recover","");
 if(!challenge||!localSignature(challenge,await req.text()))return denied();
 return signIn(req,null);
}
export async function DELETE(req:NextRequest){
 if(req.headers.get("origin")!==req.nextUrl.origin)return denied();
 const s=await session(req);
 if(s)await prisma.$executeRaw`UPDATE medige_session SET expires=now() WHERE id=${s.id}::uuid`;
 await prisma.$executeRaw`DELETE FROM medige_challenge WHERE digest=${digest(req.cookies.get(challengeCookie)?.value??"")}`;
 const r=reply({ok:true});
 for(const name of [cookie,challengeCookie])r.cookies.set(name,"",{...options,maxAge:0});
 return r;
}
