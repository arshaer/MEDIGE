import { NextResponse } from "next/server";
import { ensureGeneticsSeed } from "@/lib/seed";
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
      sessions: { orderBy: { startedAt: "desc" }, take: 100 },
      reviews: { where: { completedAt: null }, orderBy: { dueDate: "asc" } },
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
    exam: { id: exam.id, title: exam.title, examDate: iso(exam.examDate), description: exam.description },
    units: exam.units,
    concepts: exam.concepts,
    plan: exam.planItems.map((item) => ({ ...item, date: item.date.toISOString() })),
    reviews: exam.reviews.map((review) => ({ ...review, dueDate: review.dueDate.toISOString() })),
    documents: exam.sourceDocuments,
    relations: exam.relations,
    notes: exam.notes,
    sessions: exam.sessions.map((session) => ({ ...session, startedAt: session.startedAt.toISOString(), endedAt: iso(session.endedAt), pausedAt: iso(session.pausedAt), lastResumedAt: iso(session.lastResumedAt) })),
    activeSession: active ? { id: active.id, status: active.status, seconds: active.seconds, elapsedSeconds: activeSeconds, startedAt: active.startedAt.toISOString(), pausedAt: iso(active.pausedAt), lastResumedAt: iso(active.lastResumedAt) } : null,
    progress: { completedLessons, totalLessons: lessons.length, percent: lessons.length ? Math.round((completedLessons / lessons.length) * 100) : 0, totalSeconds: exam.sessions.reduce((sum, session) => sum + session.seconds, 0) + activeSeconds, sessions: exam.sessions.length },
  });
}

function accumulatedSeconds(session: { seconds: number; status: string; lastResumedAt: Date | null }) {
  return session.seconds + (session.status === "ACTIVE" && session.lastResumedAt ? Math.max(0, Math.floor((Date.now() - session.lastResumedAt.getTime()) / 1000)) : 0);
}

export async function GET() {
  try { return await responseFor(await ensureGeneticsSeed()); }
  catch (error) { console.error("MEDIGE API GET failed", error); return NextResponse.json({ error: "Database non configurato o non raggiungibile." }, { status: 503 }); }
}

export async function POST(request: Request) {
  try {
    const examId = await ensureGeneticsSeed();
  const body = await request.json() as { type?: string; lessonId?: string; reviewId?: string; planItemId?: string; sessionId?: string; rating?: number; title?: string; noteBody?: string; sourcePage?: number; conceptId?: string; slug?: string; fileName?: string; localPath?: string; fileSize?: number; fileModifiedAt?: string; sha256?: string; storageKey?: string; storageProvider?: string };
    const now = new Date();
    if (body.type === "lesson.complete" && body.lessonId) {
      await prisma.lesson.update({ where: { id: body.lessonId }, data: { completed: true, lastViewedAt: now } });
      const openReview = await prisma.review.findFirst({ where: { examId, lessonId: body.lessonId, completedAt: null } });
      if (!openReview) { const dueDate = new Date(now); dueDate.setDate(dueDate.getDate() + 3); await prisma.review.create({ data: { examId, lessonId: body.lessonId, dueDate } }); }
    } else if (body.type === "plan.complete" && body.planItemId) {
      await prisma.planItem.update({ where: { id: body.planItemId }, data: { status: "DONE" } });
    } else if (body.type === "review.complete" && body.reviewId) {
      await prisma.review.update({ where: { id: body.reviewId }, data: { rating: Math.max(1, Math.min(5, Math.round(body.rating ?? 4))), completedAt: now } });
    } else if (body.type === "note.create" && body.title?.trim() && body.noteBody?.trim()) {
      await prisma.personalNote.create({ data: { examId, lessonId: body.lessonId, conceptId: body.conceptId, title: body.title.trim(), body: body.noteBody.trim(), sourcePage: body.sourcePage ? Math.max(1, Math.round(body.sourcePage)) : undefined } });
    } else if (body.type === "document.register" && body.slug && body.fileName && body.sha256) {
      await prisma.sourceDocument.upsert({
        where: { slug: body.slug },
        update: { title: body.fileName, fileName: body.fileName, localPath: body.localPath, fileSize: body.fileSize, fileModifiedAt: body.fileModifiedAt ? new Date(body.fileModifiedAt) : undefined, sha256: body.sha256, storageKey: body.storageKey, storageProvider: body.storageProvider, syncStatus: body.storageKey ? "SYNCED" : "DETECTED", status: body.storageKey ? "READY_FOR_PROCESSING" : "DETECTED", examId },
        create: { examId, slug: body.slug, title: body.fileName, fileName: body.fileName, localPath: body.localPath, fileSize: body.fileSize, fileModifiedAt: body.fileModifiedAt ? new Date(body.fileModifiedAt) : undefined, sha256: body.sha256, storageKey: body.storageKey, storageProvider: body.storageProvider, syncStatus: body.storageKey ? "SYNCED" : "DETECTED", status: body.storageKey ? "READY_FOR_PROCESSING" : "DETECTED", sourceType: "PDF" },
      });
    } else if (body.type === "session.start") {
      const current = await prisma.studySession.findFirst({ where: { examId, status: { in: ["ACTIVE", "PAUSED"] } }, orderBy: { startedAt: "desc" } });
      if (!current) await prisma.studySession.create({ data: { examId, startedAt: now, lastResumedAt: now, status: "ACTIVE" } });
    } else if (body.type === "session.pause" && body.sessionId) {
      const session = await prisma.studySession.findUniqueOrThrow({ where: { id: body.sessionId } });
      await prisma.studySession.update({ where: { id: session.id }, data: { seconds: accumulatedSeconds(session), status: "PAUSED", pausedAt: now, lastResumedAt: null } });
    } else if (body.type === "session.resume" && body.sessionId) {
      await prisma.studySession.update({ where: { id: body.sessionId }, data: { status: "ACTIVE", lastResumedAt: now, pausedAt: null } });
    } else if (body.type === "session.complete" && body.sessionId) {
      const session = await prisma.studySession.findUniqueOrThrow({ where: { id: body.sessionId } });
      await prisma.studySession.update({ where: { id: session.id }, data: { seconds: accumulatedSeconds(session), status: "COMPLETED", endedAt: now, lastResumedAt: null, pausedAt: null } });
    } else if (body.type === "session.create") {
      await prisma.studySession.create({ data: { examId, startedAt: now, endedAt: now, seconds: 0, status: "COMPLETED" } });
    } else return NextResponse.json({ error: "Azione non riconosciuta." }, { status: 400 });
    return responseFor(examId);
  } catch (error) { console.error("MEDIGE API POST failed", error); return NextResponse.json({ error: "Operazione non completata." }, { status: 500 }); }
}
