import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({ ok: true, app: "medige", aiInApp: false, timestamp: new Date().toISOString() });
}
