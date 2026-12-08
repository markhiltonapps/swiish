import type { ContactInfo } from '../shared/types';
import type { Env } from './env';
import { HttpError } from './http';
import { sanitizeContact } from './validate';

const FIELDS = ['name', 'title', 'company', 'phone', 'email', 'website', 'address', 'notes'] as const;

const PROMPT = `You are an expert at reading photos of paper business cards.
Extract the contact details of the person on the card and return ONLY a JSON object with exactly these string keys:
name, title, company, phone, email, website, address, notes.
Rules:
- Use "" for anything not present. Never invent data.
- name: the person's full name (not the company).
- phone: the main phone number (prefer mobile), formatted as printed; include the country code if shown.
- website: the company or personal website.
- address: the full postal address on one or more lines.
- notes: everything else useful — additional phone/fax numbers with labels, social handles, tagline, certifications.
- If the image is not a business card, return all fields as "" and explain briefly in notes.`;

export function ocrProvider(env: Env): 'gemini' | 'openai' | null {
  const wanted = env.OCR_PROVIDER?.toLowerCase();
  if (wanted === 'openai' && env.OPENAI_API_KEY) return 'openai';
  if (wanted === 'gemini' && env.GEMINI_API_KEY) return 'gemini';
  if (env.GEMINI_API_KEY) return 'gemini';
  if (env.OPENAI_API_KEY) return 'openai';
  return null;
}

export function parseDataUrl(dataUrl: string): { mime: string; base64: string } {
  const m = /^data:(image\/(?:jpeg|png|webp|heic|heif));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new HttpError(400, 'Image must be a JPEG, PNG, WebP or HEIC data URL');
  return { mime: m[1], base64: m[2] };
}

function parseModelJson(text: string): ContactInfo {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) throw new HttpError(502, 'The OCR model returned an unreadable response');
    obj = JSON.parse(match[0]);
  }
  return sanitizeContact(obj, { strict: false });
}

async function withGemini(env: Env, mime: string, base64: string): Promise<ContactInfo> {
  const model = env.GEMINI_MODEL || 'gemini-3.8-flash';
  const properties = Object.fromEntries(FIELDS.map((f) => [f, { type: 'STRING' }]));
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY! },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ inline_data: { mime_type: mime, data: base64 } }, { text: PROMPT }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: { type: 'OBJECT', properties, required: [...FIELDS] },
      },
    }),
    signal: AbortSignal.timeout(45_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  if (!res.ok) {
    console.error('Gemini error', res.status, data.error?.message);
    throw new HttpError(502, `Gemini request failed (${res.status}): ${data.error?.message ?? 'unknown error'}`);
  }
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text) throw new HttpError(502, 'Gemini returned no text for this image');
  return parseModelJson(text);
}

async function withOpenAI(env: Env, mime: string, base64: string): Promise<ContactInfo> {
  const model = env.OPENAI_MODEL || 'gpt-6.1-terra';
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: PROMPT },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Extract the contact details from this business card as JSON.' },
            { type: 'image_url', image_url: { url: `data:${mime};base64,${base64}`, detail: 'high' } },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(45_000),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    choices?: { message?: { content?: string } }[];
  };
  if (!res.ok) {
    console.error('OpenAI error', res.status, data.error?.message);
    throw new HttpError(502, `OpenAI request failed (${res.status}): ${data.error?.message ?? 'unknown error'}`);
  }
  const text = data.choices?.[0]?.message?.content ?? '';
  if (!text) throw new HttpError(502, 'OpenAI returned no text for this image');
  return parseModelJson(text);
}

export async function extractContact(env: Env, dataUrl: string): Promise<ContactInfo> {
  const provider = ocrProvider(env);
  if (!provider) throw new HttpError(503, 'Card scanning has no AI key yet. Add OPENAI_API_KEY or GEMINI_API_KEY in Cloudflare, then redeploy.');
  const { mime, base64 } = parseDataUrl(dataUrl);
  return provider === 'gemini' ? withGemini(env, mime, base64) : withOpenAI(env, mime, base64);
}
