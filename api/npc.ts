// POST /api/npc — the AI practice partner. Writes the partner's next line (Gemini text model)
// and speaks it (Gemini TTS), returning 16 kHz PCM that the app streams into the translator
// exactly like a real partner's voice.

type Scenario = 'cafe' | 'taxi' | 'hotel' | 'chat';
interface Line {
  who: 'npc' | 'user';
  text: string;
}

const LANGS: Record<string, { name: string; city: string }> = {
  tr: { name: 'Turkish', city: 'Istanbul' },
  en: { name: 'English', city: 'London' },
  hu: { name: 'Hungarian', city: 'Budapest' },
  de: { name: 'German', city: 'Berlin' },
  es: { name: 'Spanish', city: 'Madrid' },
  fr: { name: 'French', city: 'Paris' },
  it: { name: 'Italian', city: 'Rome' },
  pt: { name: 'Portuguese', city: 'Lisbon' },
  nl: { name: 'Dutch', city: 'Amsterdam' },
  pl: { name: 'Polish', city: 'Warsaw' },
  cs: { name: 'Czech', city: 'Prague' },
  sk: { name: 'Slovak', city: 'Bratislava' },
  ro: { name: 'Romanian', city: 'Bucharest' },
  hr: { name: 'Croatian', city: 'Zagreb' },
  bg: { name: 'Bulgarian', city: 'Sofia' },
  el: { name: 'Greek', city: 'Athens' },
  uk: { name: 'Ukrainian', city: 'Kyiv' },
  ru: { name: 'Russian', city: 'Moscow' },
  sv: { name: 'Swedish', city: 'Stockholm' },
  ar: { name: 'Arabic', city: 'Dubai' },
  hi: { name: 'Hindi', city: 'Delhi' },
  ja: { name: 'Japanese', city: 'Tokyo' },
  ko: { name: 'Korean', city: 'Seoul' },
  zh: { name: 'Chinese (Mandarin)', city: 'Shanghai' },
  vi: { name: 'Vietnamese', city: 'Hanoi' },
};

const ROLES: Record<Scenario, (city: string) => string> = {
  cafe: (city) => `who works at a small, busy café in ${city}. The other person is a customer who has just sat down`,
  taxi: (city) => `a chatty taxi driver in ${city}. The other person has just got into your taxi`,
  hotel: (city) => `a receptionist at a mid-sized hotel in ${city}. The other person is a guest arriving to check in`,
  chat: (city) => `who lives in ${city}. You have just met the other person, a visitor, at a friend's dinner party and you are curious about them`,
};

// Prebuilt Gemini voices (female: Kore, male: Charon), the same ones the translator uses.
const VOICES = { female: 'Kore', male: 'Charon' };

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

function accessDenied(request: Request): Response | null {
  const code = process.env.ACCESS_CODE;
  if (!code) return null;
  if (request.headers.get('x-access-code') === code) return null;
  return json({ error: 'Access code required', code: 'access' }, 401);
}

interface Step {
  type?: string;
  content?: { type?: string; text?: string; data?: string }[];
}

/** One call to the Interactions API; tries the given models in order while they don't exist. */
async function interact(key: string, models: string[], body: (model: string) => Record<string, unknown>): Promise<Step[]> {
  const base = process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com';
  let lastError = 'no model available';
  for (const model of models) {
    const res = await fetch(`${base}/v1beta/interactions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key, 'Api-Revision': '2026-05-20' },
      body: JSON.stringify(body(model)),
    });
    const text = await res.text();
    let data: { steps?: Step[]; error?: { message?: string } } = {};
    try {
      data = JSON.parse(text);
    } catch {
      /* not json */
    }
    if (res.ok) return data.steps ?? [];
    lastError = `${model}: ${data.error?.message || `HTTP ${res.status}`}`;
    if (res.status !== 404) break;
  }
  throw new Error(lastError);
}

function outputs(steps: Step[], type: 'text' | 'audio'): { text?: string; data?: string }[] {
  return steps.filter((s) => s.type === 'model_output').flatMap((s) => (s.content ?? []).filter((c) => c.type === type));
}

/** Raw 16-bit PCM from the TTS output (strips a WAV header if one came back). */
function pcmFrom(b64: string[]): Buffer {
  const parts = b64.map((d) => {
    const buf = Buffer.from(d, 'base64');
    if (buf.subarray(0, 4).toString('ascii') !== 'RIFF') return buf;
    const at = buf.indexOf('data', 12, 'ascii');
    return at > 0 ? buf.subarray(at + 8) : buf.subarray(44);
  });
  return Buffer.concat(parts);
}

function clean(text: string, name: string): string {
  return text
    .replace(/^\s*\*{0,2}[\p{L} ]{1,20}\*{0,2}\s*:\s*/u, (m) => (m.toLowerCase().includes(name.toLowerCase()) ? '' : m))
    .replace(/\([^)]*\)|\*[^*]*\*/g, ' ')
    .replace(/^["'“”„«»\s]+|["'“”„«»\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function POST(request: Request): Promise<Response> {
  const denied = accessDenied(request);
  if (denied) return denied;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return json({ error: 'The practice partner needs GEMINI_API_KEY in Vercel → Settings → Environment Variables.', code: 'not_configured' }, 503);

  const body = (await request.json().catch(() => ({}))) as { lang?: unknown; name?: unknown; gender?: unknown; scenario?: unknown; history?: unknown };
  const lang = typeof body.lang === 'string' && LANGS[body.lang] ? body.lang : null;
  if (!lang) return json({ error: 'This language has no practice partner yet' }, 400);
  const gender = body.gender === 'male' ? 'male' : 'female';
  const name = typeof body.name === 'string' && /^[\p{L} .'-]{1,20}$/u.test(body.name) ? body.name : 'Alex';
  const scenario: Scenario = typeof body.scenario === 'string' && body.scenario in ROLES ? (body.scenario as Scenario) : 'chat';
  const history: Line[] = (Array.isArray(body.history) ? body.history : [])
    .filter((l): l is Line => !!l && typeof l === 'object' && (l.who === 'npc' || l.who === 'user') && typeof l.text === 'string')
    .slice(-16)
    .map((l) => ({ who: l.who, text: l.text.slice(0, 600) }));

  const { name: langName, city } = LANGS[lang];
  const system = [
    `You are ${name}, a ${gender === 'female' ? 'woman' : 'man'} ${ROLES[scenario](city)}.`,
    `You speak only ${langName}. The other person does not speak ${langName}; a live interpreter app on their phone translates between you, so what you hear from them is a machine translation and may sound a little odd.`,
    `Reply with ONE short spoken line: one or two sentences, at most 25 words, in natural everyday ${langName}.`,
    'Write only the words you say: no name prefix, no quotation marks, no emojis, no stage directions, no translation.',
    'Keep the conversation going: now and then ask a simple question. If what they said makes no sense, politely ask them to say it again. Stay in your role.',
  ].join('\n');
  const transcript = history.map((l) => `${l.who === 'npc' ? name : 'Them'}: ${l.text}`).join('\n');
  const input = transcript
    ? `Conversation so far:\n${transcript}\n\nWrite ${name}'s next line.`
    : `They have just arrived. Greet them and start the conversation. Write ${name}'s first line.`;

  const textModels = [process.env.NPC_MODEL, 'gemini-helium', 'gemini-3.8-flash'].filter((m): m is string => Boolean(m));
  const ttsModels = [process.env.NPC_TTS_MODEL, 'gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'].filter((m): m is string => Boolean(m));

  let text: string;
  try {
    const steps = await interact(key, textModels, (model) => ({
      model,
      system_instruction: system,
      input,
      store: false,
      generation_config: { thinking_level: model === 'gemini-helium' ? 'minimal' : 'low', max_output_tokens: 1024 },
    }));
    text = clean(
      outputs(steps, 'text')
        .map((c) => c.text ?? '')
        .join(' '),
      name,
    );
  } catch (err) {
    return json({ error: `Could not write a reply (${(err as Error).message})` }, 502);
  }
  if (!text) return json({ error: 'The practice partner had nothing to say — try again' }, 502);

  let pcm: Buffer;
  try {
    const steps = await interact(key, ttsModels, (model) => ({
      model,
      input: [
        {
          type: 'user_input',
          content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: 'natural, relaxed, conversational' }] }],
        },
      ],
      store: false,
      response_format: { type: 'audio', mime_type: 'audio/l16', sample_rate: 16000 },
      generation_config: { speech_config: [{ voice: VOICES[gender] }] },
    }));
    pcm = pcmFrom(outputs(steps, 'audio').map((c) => c.data ?? ''));
  } catch (err) {
    return json({ error: `Could not voice the reply (${(err as Error).message})`, text }, 502);
  }
  if (pcm.length % 2) pcm = pcm.subarray(0, pcm.length - 1);
  if (pcm.length < 3200) return json({ error: 'The practice partner’s voice came back empty — try again', text }, 502);

  return json({ text, audio: pcm.toString('base64'), rate: 16000 });
}
