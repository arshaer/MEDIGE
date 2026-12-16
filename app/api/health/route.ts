import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true, app: "medige", database: "connected", aiInApp: false, timestamp: new Date().toISOString() });
  } catch {
    return NextResponse.json({ ok: false, app: "medige", database: "unavailable", aiInApp: false }, { status: 503 });
  }
}
