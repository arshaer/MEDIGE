import { prisma } from "./prisma";

const geneticsUnits = [
  { slug: "fondamenti", title: "Fondamenti", description: "La grammatica molecolare che serve per leggere tutto il resto.", lessons: [["struttura-del-dna", "Struttura del DNA", 30, "DNA, cromosomi e organizzazione del genoma."], ["replicazione-del-dna", "Replicazione del DNA", 35, "Come la cellula copia il materiale genetico."]] },
  { slug: "genoma-e-variabilita", title: "Genoma e variabilità", description: "Mutazioni, riparazione e fonti della variabilità genetica.", lessons: [["mutazioni-e-riparazione", "Mutazioni e riparazione del DNA", 35, "Dal danno alla variante stabile e ai principali sistemi di riparazione."], ["ricombinazione-genetica", "Ricombinazione genetica", 30, "Crossing-over, ricombinazione e nuove combinazioni alleliche."]] },
  { slug: "trasmissione", title: "Trasmissione", description: "Le regole con cui i caratteri passano tra generazioni.", lessons: [["ereditarieta-mendeliana", "Ereditarietà mendeliana", 40, "Segregazione, assortimento indipendente e interpretazione degli alberi genealogici."]] }
] as const;

const concepts = [
  ["dna", "DNA", "La molecola che conserva l'informazione genetica.", "fondamenti"], ["cromosomi", "Cromosomi", "Il livello di organizzazione del DNA nel genoma.", "fondamenti"], ["replicazione", "Replicazione", "La copia semiconservativa del DNA prima della divisione cellulare.", "fondamenti"], ["mutazioni", "Mutazioni", "Variazioni stabili della sequenza che possono modificare la funzione.", "genoma-e-variabilita"], ["riparazione", "Riparazione del DNA", "Sistemi che riconoscono e correggono il danno genetico.", "genoma-e-variabilita"], ["ricombinazione", "Ricombinazione", "Scambio di materiale genetico che crea nuove combinazioni.", "genoma-e-variabilita"], ["ereditarieta", "Ereditarietà mendeliana", "Le regole di trasmissione dei caratteri tra generazioni.", "trasmissione"]
] as const;

function dateOnly(offset: number) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return date;
}

export async function ensureGeneticsSeed() {
  const exam = await prisma.exam.upsert({ where: { slug: "genetics" }, update: {}, create: { slug: "genetics", title: "Genetics", examDate: new Date("2026-06-18T00:00:00.000Z"), description: "Percorso personale per preparare l'esame di Genetica." } });
  for (const [unitIndex, unitData] of geneticsUnits.entries()) {
    const unit = await prisma.studyUnit.upsert({ where: { slug: unitData.slug }, update: { title: unitData.title, description: unitData.description, order: unitIndex }, create: { examId: exam.id, slug: unitData.slug, title: unitData.title, description: unitData.description, order: unitIndex } });
    for (const [lessonIndex, [slug, title, durationMinutes, summary]] of unitData.lessons.entries()) {
      await prisma.lesson.upsert({ where: { slug }, update: { title, durationMinutes, summary, order: lessonIndex, unitId: unit.id }, create: { unitId: unit.id, slug, title, durationMinutes, summary, order: lessonIndex, content: summary + " Studia questo argomento collegandolo ai concetti vicini nella roadmap." } });
    }
  }
  const units = await prisma.studyUnit.findMany({ where: { examId: exam.id } });
  for (const [index, [slug, title, description, unitSlug]] of concepts.entries()) {
    const unit = units.find((item) => item.slug === unitSlug);
    await prisma.concept.upsert({ where: { slug }, update: { title, description, order: index, unitId: unit?.id }, create: { examId: exam.id, unitId: unit?.id, slug, title, description, order: index } });
  }
  const lessons = await prisma.lesson.findMany({ where: { unit: { examId: exam.id } }, orderBy: [{ unit: { order: "asc" } }, { order: "asc" }] });
  for (const [index, lesson] of lessons.entries()) {
    await prisma.planItem.upsert({ where: { id: `${exam.id}-${lesson.id}` }, update: { title: lesson.title, estimatedMinutes: lesson.durationMinutes, lessonId: lesson.id, unitId: lesson.unitId }, create: { id: `${exam.id}-${lesson.id}`, examId: exam.id, lessonId: lesson.id, unitId: lesson.unitId, date: dateOnly(index), title: lesson.title, estimatedMinutes: lesson.durationMinutes, order: index } });
  }
  return exam.id;
}
