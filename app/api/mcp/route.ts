import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";


export const runtime = "nodejs";

const tools = [
  { name: "medige_list_documents", description: "List synchronized MEDIGE source documents and processing status.", inputSchema: { type: "object", properties: { examId: {type:"string"},} } },
  { name: "medige_get_document", description: "Get a synchronized document's metadata and authenticated reader URL.", inputSchema: { type: "object", properties: { examId: {type:"string"}, documentId: { type: "string" } }, required: ["examId", "documentId"] } },
  { name: "medige_create_lesson", description: "Create one structured lesson in an existing MEDIGE unit.", inputSchema: { type: "object", properties: { examId: {type:"string"}, unitSlug: { type: "string" }, title: { type: "string" }, summary: { type: "string" }, content: { type: "string" }, durationMinutes: { type: "number" } }, required: ["examId", "unitSlug", "title", "summary", "content"] } },
];

function unauthorized() { return NextResponse.json({ jsonrpc: "2.0", error: { code: -32001, message: "MCP authentication required." } }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } }); }
function auth(request: Request) { const expected = process.env.MEDIGE_MCP_TOKEN; const actual = request.headers.get("authorization")?.replace(/^Bearer\s+/i, ""); return Boolean(expected && actual && actual === expected); }

export async function GET(request: Request) {
  if (!auth(request)) return unauthorized();
  return NextResponse.json({ name: "medige", protocol: "MCP", endpoint: "/api/mcp", authenticated: true });
}

export async function POST(request: Request) {
  if (!auth(request)) return unauthorized();
  const body = await request.json() as { id?: number; method?: string; params?: { name?: string; arguments?: Record<string, unknown> } };
  try {
    if (body.method === "initialize") return NextResponse.json({ jsonrpc: "2.0", id: body.id, result: { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "medige", version: "0.1.0" } } });
    if (body.method === "notifications/initialized") return new NextResponse(null, { status: 202 });
    if (body.method === "tools/list") return NextResponse.json({ jsonrpc: "2.0", id: body.id, result: { tools } });
    if (body.method !== "tools/call") return NextResponse.json({ jsonrpc: "2.0", id: body.id, error: { code: -32601, message: "Method not found." } }, { status: 404 });
    const name = body.params?.name;
    const args = body.params?.arguments || {};
    const examId=args.examId; if(typeof examId!=="string" || !examId) return NextResponse.json({error:"examId required"},{status:400});
    if (name === "medige_list_documents") {
      const documents = await prisma.sourceDocument.findMany({ where: { examId }, orderBy: { createdAt: "desc" }, select: { id: true, title: true, fileName: true, status: true, syncStatus: true, sha256: true, fileSize: true, pageCount: true, fileModifiedAt: true } });
      return NextResponse.json({ jsonrpc: "2.0", id: body.id, result: { content: [{ type: "text", text: JSON.stringify(documents) }] } });
    }
    if (name === "medige_get_document" && typeof args.documentId === "string") {
      const document = await prisma.sourceDocument.findFirst({ where: { id: args.documentId, examId }, select: { id: true, title: true, fileName: true, status: true, syncStatus: true, sha256: true, fileSize: true, pageCount: true, storageKey: true } });
      if (!document) return NextResponse.json({ jsonrpc: "2.0", id: body.id, error: { code: -32004, message: "Document not found." } }, { status: 404 });
      return NextResponse.json({ jsonrpc: "2.0", id: body.id, result: { content: [{ type: "text", text: JSON.stringify({ ...document, readerUrl: `/api/documents/${document.id}/content?examId=${encodeURIComponent(examId)}` }) }] } });
    }
    if (name === "medige_create_lesson" && typeof args.unitSlug === "string" && typeof args.title === "string" && typeof args.summary === "string" && typeof args.content === "string") {
      const unit = await prisma.studyUnit.findFirst({ where: { examId, slug: args.unitSlug } });
      if (!unit) return NextResponse.json({ jsonrpc: "2.0", id: body.id, error: { code: -32004, message: "Study unit not found." } }, { status: 404 });
      const slug = `${unit.slug}-${String(args.title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
      const lesson = await prisma.lesson.create({ data: { unitId: unit.id, slug, title: args.title, summary: args.summary, content: args.content, durationMinutes: typeof args.durationMinutes === "number" ? Math.max(1, Math.round(args.durationMinutes)) : 30, order: await prisma.lesson.count({ where: { unitId: unit.id } }) } });
      return NextResponse.json({ jsonrpc: "2.0", id: body.id, result: { content: [{ type: "text", text: JSON.stringify({ lessonId: lesson.id, title: lesson.title, status: "created" }) }] } });
    }
    return NextResponse.json({ jsonrpc: "2.0", id: body.id, error: { code: -32602, message: "Unknown tool or invalid arguments." } }, { status: 400 });
  } catch (error) { console.error("MEDIGE MCP failed", error); return NextResponse.json({ jsonrpc: "2.0", id: body.id, error: { code: -32000, message: "MEDIGE MCP operation failed." } }, { status: 500 }); }
}
