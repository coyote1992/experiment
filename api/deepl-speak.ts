// POST /api/deepl-speak — the second half of the DeepL model, once the speaker has tapped Done:
// DeepL translates what Eleven's speech recognition wrote down, then Eleven v4 Turbo speaks it.
// Both happen here, in one request, so the phone waits for a single round trip; the keys
// (DEEPL_API_KEY, ELEVENLABS_API_KEY) never leave the server.
//
// DeepL is a translation engine, not an assistant: it can only ever return a translation, so it
// cannot answer a question instead of translating it.
//
// Response: one line of JSON ({ translation, detected, translateMs, model, voice }) and "\n", then
// the speech as it is generated: raw 16-bit mono PCM at 24 kHz. Errors come back as JSON.

interface Body {
  text?: string;
  from?: string;
  to?: string;
  voice?: 'female' | 'male' | 'speaker';
  context?: string;
  modelType?: string;
}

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

const CODE = /^[a-z]{2,3}(-[a-z0-9]{2,4})?$/i;
// DeepL wants a variant for some target languages (the app's Portuguese is Brazilian).
const TARGET_VARIANT: Record<string, string> = { en: 'EN-US', pt: 'PT-BR', zh: 'ZH-HANS' };
const MODEL_TYPES = ['latency_optimized', 'quality_optimized', 'prefer_quality_optimized'];

class DeepLError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

interface Translated {
  text: string;
  detected?: string;
  model?: string;
  ms: number;
}

/** Translate one turn with DeepL. A Free key (ending in ":fx") uses DeepL's Free host. */
async function translate(key: string, text: string, from: string, to: string, context: string | undefined, modelType: string): Promise<Translated> {
  const started = Date.now();
  const hosts = process.env.DEEPL_API_URL
    ? [process.env.DEEPL_API_URL]
    : key.endsWith(':fx')
      ? ['https://api-free.deepl.com', 'https://api.deepl.com']
      : ['https://api.deepl.com', 'https://api-free.deepl.com'];
  let sourceLang: string | undefined = from.split('-')[0].toUpperCase();
  const targetLang = TARGET_VARIANT[to.split('-')[0]] ?? to.toUpperCase();
  for (let i = 0; i < hosts.length; i++) {
    const payload = {
      text: [text],
      target_lang: targetLang,
      ...(sourceLang ? { source_lang: sourceLang } : {}),
      ...(context ? { context } : {}),
      model_type: modelType,
    };
    const res = await fetch(`${hosts[i]}/v2/translate`, {
      method: 'POST',
      headers: { authorization: `DeepL-Auth-Key ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => null)) as {
      translations?: { text: string; detected_source_language?: string; model_type_used?: string }[];
      message?: string;
    } | null;
    if (res.ok && data?.translations?.[0]) {
      const t = data.translations[0];
      return { text: t.text, detected: t.detected_source_language, model: t.model_type_used, ms: Date.now() - started };
    }
    const message = data?.message || `HTTP ${res.status}`;
    // A Pro key on the Free host (or the other way round) is refused: try the other host.
    if (res.status === 403 && i < hosts.length - 1) continue;
    // A source language DeepL does not list: let it detect the language instead.
    if (res.status === 400 && sourceLang && /source_lang/i.test(message)) {
      sourceLang = undefined;
      i--;
      continue;
    }
    if (res.status === 400 && /target_lang/i.test(message)) throw new DeepLError(`DeepL cannot translate into this language (${targetLang})`, 400);
    if (res.status === 403) throw new DeepLError('DeepL refused the API key (check DEEPL_API_KEY)', 502);
    if (res.status === 456) throw new DeepLError('DeepL: the character quota is used up for this billing period', 502);
    throw new DeepLError(`DeepL: ${message}`, 502);
  }
  throw new DeepLError('DeepL could not be reached', 502);
}

export async function POST(request: Request): Promise<Response> {
  const denied = accessDenied(request);
  if (denied) return denied;
  const deeplKey = process.env.DEEPL_API_KEY || process.env.DEEPLY_API_KEY; // see api/config.ts
  const elevenKey = process.env.ELEVENLABS_API_KEY;
  if (!deeplKey || !elevenKey) {
    const missing = [!deeplKey && 'DEEPL_API_KEY', !elevenKey && 'ELEVENLABS_API_KEY'].filter(Boolean).join(' and ');
    return json({ error: `The DeepL model is not set up: add ${missing} in Vercel → Settings → Environment Variables, then redeploy.`, code: 'not_configured' }, 503);
  }
  const body = (await request.json().catch(() => ({}))) as Body;
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 5000) : '';
  if (!text) return json({ error: 'Nothing to translate' }, 400);
  if (!CODE.test(body.from ?? '') || !CODE.test(body.to ?? '')) return json({ error: 'Two languages are needed' }, 400);
  const from = body.from!.toLowerCase();
  const to = body.to!.toLowerCase();
  const context = typeof body.context === 'string' && body.context.trim() ? body.context.slice(-1000) : undefined;
  const modelType = MODEL_TYPES.includes(body.modelType ?? '') ? body.modelType! : process.env.DEEPL_MODEL_TYPE || 'prefer_quality_optimized';

  let translated: Translated;
  try {
    translated = await translate(deeplKey, text, from, to, context, modelType);
  } catch (err) {
    const status = err instanceof DeepLError ? err.status : 502;
    return json({ error: err instanceof DeepLError ? err.message : `Could not reach DeepL: ${(err as Error).message}` }, status);
  }

  // Voices from the ElevenLabs library (overridable by voice ID). Eleven cannot copy the speaker's
  // own voice on the fly, so "like the speaker" uses the default voice.
  const voices = {
    female: process.env.ELEVEN_TTS_VOICE_FEMALE || 'EXAVITQu4vr4xnSDxMaL', // Sarah
    male: process.env.ELEVEN_TTS_VOICE_MALE || 'nPczCjzI2devNBz1zQrb', // Brian
  };
  const voiceId = body.voice === 'male' ? voices.male : body.voice === 'female' ? voices.female : process.env.ELEVEN_TTS_VOICE_DEFAULT || voices.female;
  const model = process.env.ELEVEN_TTS_MODEL || 'eleven_v4_turbo';
  const base = process.env.ELEVEN_API_BASE || 'https://api.elevenlabs.io';
  let tts: Response;
  try {
    tts = await fetch(`${base}/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=pcm_24000`, {
      method: 'POST',
      headers: { 'xi-api-key': elevenKey, 'content-type': 'application/json' },
      body: JSON.stringify({ text: translated.text, model_id: model, language_code: to.split('-')[0] }),
    });
  } catch (err) {
    return json({ error: `Could not reach ElevenLabs: ${(err as Error).message}`, translation: translated.text }, 502);
  }
  if (!tts.ok || !tts.body) {
    const data = (await tts.json().catch(() => null)) as { detail?: { message?: string } | string; message?: string } | null;
    const detail = typeof data?.detail === 'string' ? data.detail : data?.detail?.message || data?.message || `HTTP ${tts.status}`;
    return json({ error: `Eleven voice: ${detail}`, translation: translated.text }, 502);
  }

  const head = new TextEncoder().encode(
    JSON.stringify({ translation: translated.text, detected: translated.detected, translateMs: translated.ms, model: translated.model ?? modelType, voice: voiceId }) + '\n',
  );
  const audio = tts.body.getReader();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(head);
    },
    async pull(controller) {
      const { done, value } = await audio.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel(reason) {
      void audio.cancel(reason);
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'x-translate-ms': String(translated.ms) },
  });
}
