import { prisma } from "./prisma";

const units = [
  { slug: "unita-01", title: "Unità 1 — da importare", description: "Struttura da ricevere da ChatGPT e dal PDF originale.", count: 2 },
  { slug: "unita-02", title: "Unità 2 — da importare", description: "Struttura pronta per lezioni e concetti collegati.", count: 2 },
  { slug: "unita-03", title: "Unità 3 — da importare", description: "Struttura pronta per il piano di studio.", count: 1 },
] as const;

function dateOnly(offset: number) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return date;
}

export async function ensureGeneticsSeed() {
  const exam = await prisma.exam.upsert({
    where: { slug: "genetics" },
    update: { title: "Genetics", description: "Esame pronto a ricevere struttura, lezioni e riferimenti dal PDF originale." },
    create: { slug: "genetics", title: "Genetics", examDate: new Date("2026-06-18T00:00:00.000Z"), description: "Esame pronto a ricevere struttura, lezioni e riferimenti dal PDF originale." },
  });

  const legacyUnits = await prisma.studyUnit.findMany({ where: { examId: exam.id, slug: { in: ["fondamenti", "genoma-e-variabilita", "trasmissione"] } } });
  const legacyLessons = await prisma.lesson.findMany({ where: { unitId: { in: legacyUnits.map((unit) => unit.id) } } });
  if (legacyLessons.length) {
    await prisma.planItem.deleteMany({ where: { lessonId: { in: legacyLessons.map((lesson) => lesson.id) } } });
    await prisma.review.deleteMany({ where: { lessonId: { in: legacyLessons.map((lesson) => lesson.id) } } });
    await prisma.lesson.deleteMany({ where: { id: { in: legacyLessons.map((lesson) => lesson.id) } } });
  }
  if (legacyUnits.length) await prisma.studyUnit.deleteMany({ where: { id: { in: legacyUnits.map((unit) => unit.id) } } });
  await prisma.concept.deleteMany({ where: { examId: exam.id, slug: { in: ["dna", "cromosomi", "replicazione", "mutazioni", "riparazione", "ricombinazione", "ereditarieta"] } } });
  await prisma.planItem.deleteMany({ where: { examId: exam.id, lessonId: null } });

  for (const [unitIndex, unitData] of units.entries()) {
    const unit = await prisma.studyUnit.upsert({
      where: { slug: unitData.slug },
      update: { title: unitData.title, description: unitData.description, order: unitIndex, examId: exam.id },
      create: { examId: exam.id, slug: unitData.slug, title: unitData.title, description: unitData.description, order: unitIndex },
    });
    for (let lessonIndex = 0; lessonIndex < unitData.count; lessonIndex += 1) {
      const slug = `${unitData.slug}-lezione-${lessonIndex + 1}`;
      const title = `Lezione ${lessonIndex + 1} — contenuto da importare`;
      const placeholder = "Contenuto non ancora importato. Verrà collegato al PDF e ai materiali preparati da ChatGPT.";
      await prisma.lesson.upsert({
        where: { slug },
        update: { title, durationMinutes: 30, summary: placeholder, content: placeholder, order: lessonIndex, unitId: unit.id },
        create: { unitId: unit.id, slug, title, durationMinutes: 30, summary: placeholder, content: placeholder, order: lessonIndex },
      });
    }
  }

  const savedUnits = await prisma.studyUnit.findMany({ where: { examId: exam.id }, orderBy: { order: "asc" } });
  for (let index = 0; index < 7; index += 1) {
    const unit = savedUnits[index % savedUnits.length];
    const slug = `concept-${String(index + 1).padStart(2, "0")}`;
    await prisma.concept.upsert({
      where: { slug },
      update: { title: `Concetto ${index + 1} — da importare`, description: "Definizione e collegamenti da ricevere con la struttura del corso.", order: index, unitId: unit.id, examId: exam.id },
      create: { examId: exam.id, unitId: unit.id, slug, title: `Concetto ${index + 1} — da importare`, description: "Definizione e collegamenti da ricevere con la struttura del corso.", order: index },
    });
  }

  await prisma.sourceDocument.upsert({
    where: { slug: "genetics-pdf" },
    update: { title: "PDF Genetica — da importare", status: "PENDING_IMPORT", examId: exam.id },
    create: { examId: exam.id, slug: "genetics-pdf", title: "PDF Genetica — da importare", sourceType: "PDF", status: "PENDING_IMPORT" },
  });

  const lessons = await prisma.lesson.findMany({ where: { unit: { examId: exam.id } }, orderBy: [{ unit: { order: "asc" } }, { order: "asc" }] });
  for (const [index, lesson] of lessons.entries()) {
    await prisma.planItem.upsert({
      where: { id: `${exam.id}-${lesson.id}` },
      update: { title: lesson.title, estimatedMinutes: lesson.durationMinutes, lessonId: lesson.id, unitId: lesson.unitId },
      create: { id: `${exam.id}-${lesson.id}`, examId: exam.id, lessonId: lesson.id, unitId: lesson.unitId, date: dateOnly(index), title: lesson.title, estimatedMinutes: lesson.durationMinutes, order: index },
    });
  }
  return exam.id;
}
