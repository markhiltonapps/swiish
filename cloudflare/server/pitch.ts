// "Polish with AI": turns a rough elevator pitch into three spoken versions, using the same
// Gemini or OpenAI key that card scanning uses.
import type { Env } from './env';
import { HttpError } from './http';
import { ocrProvider } from './ocr';
import { str } from './validate';

export interface PitchVersion {
  label: string;
  text: string;
}

export interface PitchRequest {
  draft: string;
  seconds: number;
  name: string;
  role: string;
}

/** People speak about 2.6 words a second when they are being clear. */
export const WORDS_PER_SECOND = 2.6;

export function pitchPrompt(r: PitchRequest): string {
  const words = Math.round(r.seconds * WORDS_PER_SECOND);
  return `You write spoken elevator pitches for a digital business card. When someone scans the card, the owner's own recorded voice plays this pitch.
Rewrite the draft below into 3 versions labelled "Friendly", "Professional" and "Bold".
Rules:
- First person, written to be spoken aloud, in short natural sentences.
- About ${words} words each (roughly ${r.seconds} seconds).
- No hashtags, emoji, stage directions or quotation marks around the whole text.
- Do not invent facts, numbers, awards, places, prices or client names that the draft does not contain.
- Open by greeting the listener and thanking them for scanning the card.
- End by asking them to tap Save contact.
Owner: ${r.name || 'the card owner'}${r.role ? `, ${r.role}` : ''}.
Draft: """${r.draft}"""
Return ONLY a JSON object: {"versions":[{"label":"Friendly","text":"..."},{"label":"Professional","text":"..."},{"label":"Bold","text":"..."}]}`;
}

export function parseVersions(text: string): PitchVersion[] {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
  let obj: unknown;
  try {
    obj = JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) throw new HttpError(502, 'The AI returned an unreadable answer. Try again.');
    try {
      obj = JSON.parse(match[0]);
    } catch {
      throw new HttpError(502, 'The AI returned an unreadable answer. Try again.');
    }
  }
  const list = (obj as { versions?: unknown })?.versions;
  if (!Array.isArray(list)) throw new HttpError(502, 'The AI returned an unreadable answer. Try again.');
  const out = list
    .map((v) => ({ label: str((v as PitchVersion)?.label, 40) || 'Version', text: str((v as PitchVersion)?.text, 1500) }))
    .filter((v) => v.text)
    .slice(0, 3);
  if (!out.length) throw new HttpError(502, 'The AI returned no versions. Try again.');
  return out;
}

async function geminiText(env: Env, prompt: string): Promise<string> {
  const model = env.GEMINI_MODEL || 'gemini-3.8-flash';
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY! },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.8, responseMimeType: 'application/json' },
    }),
    signal: AbortSignal.timeout(45_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  if (!res.ok) {
    console.error('Gemini error', res.status, data.error?.message);
    throw new HttpError(502, `The AI request failed (${res.status}). Try again in a moment.`);
  }
  return data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
}

async function openaiText(env: Env, prompt: string): Promise<string> {
  const model = env.OPENAI_MODEL || 'gpt-6.1-terra';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }),
    signal: AbortSignal.timeout(45_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    choices?: { message?: { content?: string } }[];
  };
  if (!res.ok) {
    console.error('OpenAI error', res.status, data.error?.message);
    throw new HttpError(502, `The AI request failed (${res.status}). Try again in a moment.`);
  }
  return data.choices?.[0]?.message?.content ?? '';
}

export async function polishPitch(env: Env, r: PitchRequest): Promise<PitchVersion[]> {
  const provider = ocrProvider(env);
  if (!provider) throw new HttpError(503, 'AI polish needs an AI key. Add OPENAI_API_KEY or GEMINI_API_KEY in Cloudflare, then redeploy.');
  const prompt = pitchPrompt(r);
  const text = provider === 'gemini' ? await geminiText(env, prompt) : await openaiText(env, prompt);
  if (!text) throw new HttpError(502, 'The AI returned nothing. Try again.');
  return parseVersions(text);
}
