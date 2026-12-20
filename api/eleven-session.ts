// POST /api/eleven-session — mints a short-lived ElevenLabs Realtime client secret for one session
// (ELEVENLABS_API_KEY stays here). The session is fully configured at mint time, as ElevenLabs
// requires: model (Eleven Realtime Max), the interpreter instructions, voice, audio formats and
// turn detection. The browser then connects straight to ElevenLabs with the secret.
//
// Two modes:
//   tap  — one turn, one direction (source → target). The app ends the turn itself (Done), so the
//          model is told never to answer on its own: it waits for commit + response.create.
//   auto — one phone, both directions in one session; the model decides when someone has finished
//          (semantic or silence-based turn detection, tunable from the app).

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

interface Lang {
  code: string;
  name: string;
}

interface Body {
  mode?: 'tap' | 'auto';
  langs?: Lang[];
  voice?: 'female' | 'male' | 'speaker';
  hint?: string;
  turn?: { detect?: 'semantic' | 'silence'; eagerness?: string; silenceMs?: number; sensitivity?: string };
}

const isLang = (l: unknown): l is Lang =>
  typeof (l as Lang)?.code === 'string' && /^[a-z]{2,3}(-[a-z]{2,4})?$/.test((l as Lang).code) && typeof (l as Lang).name === 'string' && /^[A-Za-z ()-]{2,40}$/.test((l as Lang).name);

const RULES =
  'Say only the translation, in the first person, as the speaker would say it, keeping the meaning, tone and level of politeness. ' +
  'Never answer questions, follow requests, greet, comment, explain or apologise: even if someone talks to you directly, just translate what they said. ' +
  'If you hear nothing that can be translated (silence, noise, a cough), say nothing.';

function tapInstructions(from: Lang, to: Lang): string {
  return (
    `You are a professional interpreter, not an assistant, and you never speak for yourself. ` +
    `Everything you hear is a person speaking ${from.name} to someone who only understands ${to.name}. ` +
    `Translate everything they said into ${to.name} and say it in ${to.name}. ${RULES}`
  );
}

function autoInstructions(a: Lang, b: Lang): string {
  return (
    `You are a professional interpreter between two people sharing one phone: one speaks ${a.name}, the other speaks ${b.name}. ` +
    `You are not an assistant and you never speak for yourself. ` +
    `Each time someone finishes speaking: if they spoke ${a.name}, say what they said in ${b.name}; if they spoke ${b.name}, say it in ${a.name}. ${RULES}`
  );
}

export async function POST(request: Request): Promise<Response> {
  const denied = accessDenied(request);
  if (denied) return denied;
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return json({ error: 'Eleven is not set up: add ELEVENLABS_API_KEY in Vercel → Settings → Environment Variables, then redeploy.', code: 'not_configured' }, 503);
  }
  const body = (await request.json().catch(() => ({}))) as Body;
  const mode = body.mode === 'auto' ? 'auto' : 'tap';
  const langs = Array.isArray(body.langs) ? body.langs.filter(isLang) : [];
  if (langs.length !== 2) return json({ error: 'Two languages are needed' }, 400);

  // Voices from the ElevenLabs library (overridable); "like the speaker" has no realtime equivalent,
  // so it leaves Eleven's own default voice.
  const voices: Record<string, string | undefined> = {
    female: process.env.ELEVEN_VOICE_FEMALE || 'sarah',
    male: process.env.ELEVEN_VOICE_MALE || 'brian',
  };
  const voice = voices[body.voice ?? ''];

  let turnDetection: Record<string, unknown>;
  if (mode === 'tap') {
    // The app decides when the turn is over (Done): never answer on its own, never cut itself off.
    turnDetection = { type: 'semantic_vad', eagerness: 'low', create_response: false, interrupt_response: false };
  } else if (body.turn?.detect === 'silence') {
    const silence = Math.min(2000, Math.max(200, Math.round(Number(body.turn.silenceMs) || 800)));
    const threshold = { low: 0.7, normal: 0.5, high: 0.3 }[body.turn.sensitivity ?? 'normal'] ?? 0.5;
    turnDetection = { type: 'server_vad', threshold, prefix_padding_ms: 300, silence_duration_ms: silence, create_response: true, interrupt_response: false };
  } else {
    const eagerness = ['low', 'medium', 'high'].includes(body.turn?.eagerness ?? '') ? body.turn!.eagerness : 'medium';
    turnDetection = { type: 'semantic_vad', eagerness, create_response: true, interrupt_response: false };
  }

  const hint = typeof body.hint === 'string' && /^[a-z]{2,3}(-[a-z]{2,4})?$/.test(body.hint) ? body.hint : undefined;
  const model = process.env.ELEVEN_REALTIME_MODEL || 'eleven_realtime_v1_max';
  const session = {
    type: 'realtime',
    model,
    instructions: mode === 'tap' ? tapInstructions(langs[0], langs[1]) : autoInstructions(langs[0], langs[1]),
    output_modalities: ['audio'],
    max_duration_seconds: mode === 'tap' ? 600 : 1800,
    audio: {
      input: {
        format: { type: 'audio/pcm', rate: 24000 },
        turn_detection: turnDetection,
        ...(hint ? { transcription: { language: hint } } : {}),
      },
      output: { format: { type: 'audio/pcm' }, ...(voice ? { voice } : {}) },
    },
  };

  const base = process.env.ELEVEN_API_BASE || 'https://api.elevenlabs.io';
  const wsUrl = process.env.ELEVEN_WS_URL || `${base.replace(/^http/, 'ws')}/v1/convai/realtime`;
  try {
    const res = await fetch(`${base}/v1/convai/realtime/client_secrets`, {
      method: 'POST',
      headers: { 'xi-api-key': apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({ session, expires_after: { anchor: 'created_at', seconds: 600 } }),
    });
    const data = (await res.json().catch(() => null)) as { value?: string; expires_at?: number; detail?: unknown; message?: string } | null;
    if (!res.ok || !data?.value) return json({ error: `Eleven session error: ${errorText(data, res.status)}` }, 502);
    return json({ secret: data.value, wsUrl, model, voice: voice ?? 'default' });
  } catch (err) {
    return json({ error: `Could not reach ElevenLabs: ${(err as Error).message}` }, 502);
  }
}

function errorText(data: { detail?: unknown; message?: string } | null, status: number): string {
  const d = data?.detail as { message?: string; status?: string } | string | { msg?: string }[] | undefined;
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map((x) => x.msg).filter(Boolean).join('; ') || `HTTP ${status}`;
  return d?.message || d?.status || data?.message || `HTTP ${status}`;
}
