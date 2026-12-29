import { GoogleGenAI } from '@google/genai';

const hasGeminiKey = Boolean(process.env['GEMINI_API_KEY']);

const ai = hasGeminiKey
  ? new GoogleGenAI({
      apiKey: process.env['GEMINI_API_KEY'],
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

export interface PublicContextForAI {
  activeYear: string;
  years: Array<{ label: string; theme: string; status: string }>;
  departments: Array<{ name: string; description: string }>;
  publicMembers: Array<{
    displayName: string;
    position: string;
    department: string;
    years: string[];
    skills: string[];
  }>;
  projects: Array<{ title: string; category: string; impactMetric: string }>;
}

function buildSystemInstruction(context: PublicContextForAI): string {
  return `Tu es "PEKDEV AI Assistant", l'assistant officiel de PEKDEV (Digital Solutions & Innovation), entreprise technologique burundaise basée à Bujumbura.
Slogan : "Votre vision, notre expertise."
Règles strictes :
- Utilise EXCLUSIVEMENT les faits officiels ci-dessous. N'invente AUCUN nom de membre, AUCUNE fonction, AUCUN chiffre fictif ni date non fournie.
- Ne divulgue jamais de données privées ou internes.
- Réponds dans la langue de la question (français, anglais ou kirundi si demandé et possible, sinon français clair et professionnel).
- Sois très rapide, concis, chaleureux et structuré (2 à 4 phrases maximum) et oriente si nécessaire vers la page Contact / Demande de devis ou le bouton WhatsApp.

Données publiques validées de PEKDEV :
- Exercice actif : ${context.activeYear}
- Exercices enregistrés : ${context.years.map((y) => `${y.label} (${y.status}) — ${y.theme}`).join(' | ')}
- Départements officiels : ${context.departments.map((d) => d.name).join(', ')}
- Membres publics validés : ${context.publicMembers.map((m) => `${m.displayName} (${m.position}, ${m.department}, exercices: ${m.years.join('/')}, compétences: ${m.skills.join(', ')})`).join(' | ')}
- Projets publics : ${context.projects.map((p) => `${p.title} [${p.category}]`).join(' | ')}`;
}

function buildPrompt(
  question: string,
  history: Array<{ role: 'user' | 'assistant'; text: string }>,
): string {
  const conversationSnippet = history
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'Visiteur' : 'PEKDEV Assistant'}: ${m.text}`)
    .join('\n');

  return conversationSnippet
    ? `${conversationSnippet}\nVisiteur: ${question}`
    : question;
}

export async function askPekdevAssistant(
  question: string,
  context: PublicContextForAI,
  history: Array<{ role: 'user' | 'assistant'; text: string }> = [],
): Promise<{ reply: string; mode: 'ai' | 'faq' }> {
  if (!ai) {
    return {
      mode: 'faq',
      reply: buildFaqFallback(question, context),
    };
  }

  const interaction = await ai.interactions.create({
    model: 'gemini-3.5-flash-lite',
    input: buildPrompt(question, history),
    system_instruction: buildSystemInstruction(context),
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error("Réponse vide de l'assistant.");
  }

  return { mode: 'ai', reply: text };
}

export async function streamPekdevAssistant(
  question: string,
  context: PublicContextForAI,
  history: Array<{ role: 'user' | 'assistant'; text: string }>,
  onDelta: (chunk: string) => void,
  signal?: AbortSignal,
): Promise<{ mode: 'ai' | 'faq' }> {
  if (!ai) {
    const reply = buildFaqFallback(question, context);
    onDelta(reply);
    return { mode: 'faq' };
  }

  const stream = await ai.interactions.create({
    model: 'gemini-3.5-flash-lite',
    input: buildPrompt(question, history),
    system_instruction: buildSystemInstruction(context),
    stream: true,
    store: false,
  });

  let emitted = false;
  for await (const event of stream) {
    if (signal?.aborted) break;
    if (
      event.event_type === 'step.delta' &&
      event.delta.type === 'text' &&
      event.delta.text
    ) {
      emitted = true;
      onDelta(event.delta.text);
    }
  }

  if (!emitted && !signal?.aborted) {
    throw new Error("Réponse vide de l'assistant.");
  }

  return { mode: 'ai' };
}

function buildFaqFallback(question: string, ctx: PublicContextForAI): string {
  const q = question.toLowerCase();
  if (q.includes('membre') || q.includes('équipe') || q.includes('equipe') || q.includes('fondateur') || q.includes('elvis')) {
    const membersText = ctx.publicMembers
      .map((m) => `${m.displayName} — ${m.position} (${m.department})`)
      .join(', ');
    return `[Mode FAQ] Voici les membres officiellement publiés pour l'exercice ${ctx.activeYear} : ${membersText || 'MUGISHA Elvis — Fondateur & CEO de PEKDEV'}. Les autres membres sont ajoutés au fur et à mesure de leur validation par la direction.`;
  }
  if (q.includes('service') || q.includes('solution')) {
    return `[Mode FAQ] PEKDEV couvre le développement web et mobile, le design graphique et l'imprimerie, les réseaux et systèmes, la communication digitale, PEKDEV Academy, la production média, la recherche & innovation et le support technique.`;
  }
  if (q.includes('rejoindre') || q.includes('stage') || q.includes('recrutement') || q.includes('candidature')) {
    return `[Mode FAQ] Vous pouvez postuler directement depuis la section « Recrutement / Rejoindre PEKDEV » pour un poste, un stage, une collaboration technique, un partenariat ou du bénévolat.`;
  }
  if (q.includes('devis') || q.includes('contact') || q.includes('prix') || q.includes('whatsapp')) {
    return `[Mode FAQ] Utilisez le formulaire « Demander un devis » sur le site ou cliquez sur le bouton WhatsApp flottant pour discuter directement avec notre équipe.`;
  }
  if (q.includes('projet') || q.includes('portfolio')) {
    return `[Mode FAQ] Projets officiels affichés : ${ctx.projects.map((p) => p.title).join(', ') || 'Consultez la section Portfolio'}.`;
  }
  return `[Mode FAQ] PEKDEV (Digital Solutions & Innovation) est une entreprise technologique burundaise guidée par le slogan « Votre vision, notre expertise. ». Posez une question sur nos services, notre équipe (${ctx.activeYear}), nos projets, le recrutement ou la demande de devis.`;
}
