import { get } from "@vercel/blob";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const document = await prisma.sourceDocument.findUnique({ where: { id } });
    if (!document?.storageKey || document.storageProvider !== "vercel-blob-private") return NextResponse.json({ error: "Documento non disponibile." }, { status: 404 });
    const blob = await get(document.storageKey, { access: "private" });
    if (!blob) return NextResponse.json({ error: "Documento non trovato nello storage." }, { status: 404 });
    return new NextResponse(blob.stream, { headers: { "Content-Type": blob.blob.contentType || "application/pdf", "Cache-Control": "private, no-store", "Content-Disposition": `inline; filename="${document.fileName || "document.pdf"}"` } });
  } catch (error) {
    console.error("MEDIGE private document read failed", error);
    return NextResponse.json({ error: "Lettura privata non disponibile." }, { status: 500 });
  }
}
