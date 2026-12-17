import { createPublicKey, verify } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

// Single-owner installation. Only the public verification key is deployed.
export function authorized(req: NextRequest) {
  try {
    const proof = req.cookies.get("__Host-medige")?.value ?? "";
    const [ts, nonce, sig] = proof.split(".");
    const age = Date.now() - Number(ts);
    if (!(age >= 0 && age < 12*3600000) || !nonce || !sig) return false;
    const key = createPublicKey({key: Buffer.from(process.env.MEDIGE_OWNER_PUBLIC_KEY!, "base64"),format:"der",type:"spki"});
    return verify(null,Buffer.from(req.nextUrl.origin+"."+ts+"."+nonce),key,Buffer.from(sig,"base64url"));
  } catch { return false; }
}
export function denied() {
  return NextResponse.json({error:"Accesso richiesto"},{status:401,headers:{"Cache-Control":"private, no-store"}});
}
export function canWrite(req: NextRequest) {
  return req.headers.get("origin")===req.nextUrl.origin && authorized(req);
}
