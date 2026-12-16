import { NextResponse } from "next/server";
import { ensureGeneticsSeed } from "@/lib/seed";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

function serialize(value: Date | null) { return value?.toISOString() ?? null; }

export async function GET() {
  try {
    const examId = await ensureGeneticsSeed();
    const exam = await prisma.exam.findUniqueOrThrow({ where: { id: examId }, include: { units: { orderBy: { order: "asc" }, include: { lessons: { orderBy: { order: "asc" } } } }, concepts: { orderBy: { order: "asc" } }, planItems: { orderBy: [{ date: "asc" }, { order: "asc" }] }, sessions: { orderBy: { startedAt: "desc" }, take: 30 }, reviews: { where: { completedAt: null }, orderBy: { dueDate: "asc" } } } });
    const lessons = exam.units.flatMap((unit) => unit.lessons);
    const completedLessons = lessons.filter((lesson) => lesson.completed).length;
    return NextResponse.json({ exam: { id: exam.id, title: exam.title, examDate: serialize(exam.examDate), description: exam.description }, units: exam.units, concepts: exam.concepts, plan: exam.planItems.map((item) => ({ ...item, date: item.date.toISOString() })), reviews: exam.reviews.map((review) => ({ ...review, dueDate: review.dueDate.toISOString() })), progress: { completedLessons, totalLessons: lessons.length, percent: lessons.length ? Math.round((completedLessons / lessons.length) * 100) : 0, totalSeconds: exam.sessions.reduce((sum, session) => sum + session.seconds, 0), sessions: exam.sessions.length } });
  } catch (error) {
    console.error("MEDIGE API GET failed", error);
    return NextResponse.json({ error: "Database non configurato o non raggiungibile." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const examId = await ensureGeneticsSeed();
    const body = await request.json() as { type?: string; lessonId?: string; reviewId?: string; planItemId?: string; seconds?: number; startedAt?: string; endedAt?: string; rating?: number };
    if (body.type === "lesson.complete" && body.lessonId) {
      await prisma.lesson.update({ where: { id: body.lessonId }, data: { completed: true, lastViewedAt: new Date() } });
      const openReview = await prisma.review.findFirst({ where: { examId, lessonId: body.lessonId, completedAt: null } });
      if (!openReview) { const dueDate = new Date(); dueDate.setDate(dueDate.getDate() + 3); await prisma.review.create({ data: { examId, lessonId: body.lessonId, dueDate } }); }
    }
    else if (body.type === "plan.complete" && body.planItemId) await prisma.planItem.update({ where: { id: body.planItemId }, data: { status: "DONE" } });
    else if (body.type === "session.create") await prisma.studySession.create({ data: { examId, startedAt: new Date(body.startedAt ?? Date.now()), endedAt: new Date(body.endedAt ?? Date.now()), seconds: Math.max(0, Math.round(body.seconds ?? 0)) } });
    else if (body.type === "review.complete" && body.reviewId) await prisma.review.update({ where: { id: body.reviewId }, data: { rating: Math.max(1, Math.min(5, Math.round(body.rating ?? 4))), completedAt: new Date() } });
    else return NextResponse.json({ error: "Azione non riconosciuta." }, { status: 400 });
    return GET();
  } catch (error) {
    console.error("MEDIGE API POST failed", error);
    return NextResponse.json({ error: "Operazione non completata." }, { status: 500 });
  }
}
