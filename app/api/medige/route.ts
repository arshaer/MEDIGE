import {catalog,entries,study} from "@/lib/study";
import {randomUUID} from "node:crypto";
import {authorized,canWrite,denied} from "@/lib/access";
import {NextRequest} from "next/server";
import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

const iso = (value: Date | null) => value?.toISOString() ?? null;

async function responseFor(examId: string) {
  const exam = await prisma.exam.findUniqueOrThrow({
    where: { id: examId },
    include: {
      units: { orderBy: { order: "asc" }, include: { lessons: { orderBy: { order: "asc" } } } },
      concepts: { orderBy: { order: "asc" } },
      planItems: { orderBy: [{ date: "asc" }, { order: "asc" }] },
      sessions: { orderBy: { startedAt: "desc" } },
      reviews: { orderBy: { dueDate: "asc" } },
      sourceDocuments: { include: { references: true } },
      relations: { include: { fromConcept: true, toConcept: true } },
      notes: { orderBy: { updatedAt: "desc" } },
    },
  });
  const active = await prisma.studySession.findFirst({ where: { examId, status: { in: ["ACTIVE", "PAUSED"] } }, orderBy: { startedAt: "desc" } });
  const lessons = exam.units.flatMap((unit) => unit.lessons);
  const completedLessons = lessons.filter((lesson) => lesson.completed).length;
  const activeSeconds = active ? active.seconds + (active.status === "ACTIVE" && active.lastResumedAt ? Math.max(0, Math.floor((Date.now() - active.lastResumedAt.getTime()) / 1000)) : 0) : 0;
  return NextResponse.json({
    entries:await entries(examId),
    exam: { id: exam.id, title: exam.title, examDate: iso(exam.examDate), description: exam.description },
    units: exam.units,
    concepts: exam.concepts,
    plan: exam.planItems.map((item) => ({ ...item, date: item.date.toISOString() })),
    reviews: exam.reviews.map((review) => ({ ...review, dueDate: review.dueDate.toISOString() })),
    documents: exam.sourceDocuments.map(d=>({...d,localPath:undefined,storageKey:d.storageKey?"private":null})),
    relations: exam.relations,
    notes: exam.notes,
    sessions: exam.sessions.map((session) => ({ ...session, startedAt: session.startedAt.toISOString(), endedAt: iso(session.endedAt), pausedAt: iso(session.pausedAt), lastResumedAt: iso(session.lastResumedAt) })),
    activeSession: active ? { id: active.id, status: active.status, seconds: active.seconds, elapsedSeconds: activeSeconds, startedAt: active.startedAt.toISOString(), pausedAt: iso(active.pausedAt), lastResumedAt: iso(active.lastResumedAt) } : null,
    progress: { completedLessons, totalLessons: lessons.length, percent: lessons.length ? Math.round((completedLessons / lessons.length) * 100) : 0, totalSeconds: exam.sessions.reduce((sum, session) => sum + session.seconds, 0) + activeSeconds, sessions: exam.sessions.length },
  });
}

export async function GET(req:NextRequest) {
  if(!await authorized(req)) return denied();
  try {
    const id=req.nextUrl.searchParams.get("examId");
    if(!id) return NextResponse.json({exams:await catalog()});
    return await responseFor(id);
  }
  catch (error) { console.error("MEDIGE API GET failed", error); return NextResponse.json({ error: "Database non configurato o non raggiungibile." }, { status: 503 }); }
}

export async function POST(request: NextRequest) {
  if(!await canWrite(request)) return denied();
  try {
    const examId=request.nextUrl.searchParams.get("examId");
    if(!request.headers.get("content-type")?.startsWith("application/json"))return denied();
    const body=await request.json();
    if(typeof body?.type!=="string")return denied();
    if(body.type==="exam.create"&&body.title?.trim())return NextResponse.json(await prisma.exam.create({data:{title:body.title.trim(),slug:randomUUID()}}));
    if(!examId)return denied();
    if(body.lessonId!=null && (typeof body.lessonId!=="string" || !await prisma.lesson.findFirst({where:{id:body.lessonId,unit:{examId}}}))) return denied();
    if(body.conceptId!=null && (typeof body.conceptId!=="string" || !await prisma.concept.findFirst({where:{id:body.conceptId,examId}}))) return denied();
    const now = new Date();
    if (body.type === "lesson.complete" && body.lessonId) {
      const [adaptive]=await prisma.$queryRaw<{found:boolean}[]>`SELECT EXISTS(SELECT 1 FROM "StudyEntry" WHERE "examId"=${examId} AND kind='mastery' AND key=${body.lessonId} AND payload ? 'adaptiveTopic') AS found`;
      if(adaptive.found)return NextResponse.json({error:"Usa le attività del piano adattivo."},{status:409});
      await prisma.lesson.update({ where: { id: body.lessonId, unit:{examId} }, data: { completed: true, lastViewedAt: now } });
      const openReview = await prisma.review.findFirst({ where: { examId, lessonId: body.lessonId, completedAt: null } });
      if (!openReview) { const dueDate = new Date(now); dueDate.setDate(dueDate.getDate() + 3); await prisma.review.create({ data: { examId, lessonId: body.lessonId, dueDate } }); }
    } else if (body.type === "plan.complete" && body.planItemId) {
      await prisma.planItem.update({ where: { id: body.planItemId, examId }, data: { status: "DONE" } });
    } else if (body.type === "review.complete" && body.reviewId) {
      await prisma.review.update({ where: { id: body.reviewId, examId }, data: { rating: Math.max(1, Math.min(5, Math.round(body.rating ?? 4))), completedAt: now } });
    } else if (body.type === "note.create" && body.title?.trim() && body.noteBody?.trim()) {
      await prisma.personalNote.create({ data: { examId, lessonId: body.lessonId, conceptId: body.conceptId, title: body.title.trim(), body: body.noteBody.trim(), sourcePage: body.sourcePage ? Math.max(1, Math.round(body.sourcePage)) : undefined } });
    } else if(!await study(examId,body)) return NextResponse.json({ error: "Azione non riconosciuta." }, { status: 400 });
    return responseFor(examId);
  } catch (error) { console.error("MEDIGE API POST failed", error); return NextResponse.json({ error: "Operazione non completata." }, { status: 500 }); }
}
