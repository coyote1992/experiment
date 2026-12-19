// POST /api/gemini-token — mints a single-use ephemeral token for the Gemini Live API
// (gemini-4-live-translate), locked to one translation setup. The browser then connects
// straight to Google with it, so GEMINI_API_KEY never leaves the server.

const LANG_RE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$/;
const VOICE_RE = /^[A-Za-z]{2,24}$/;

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

export async function POST(request: Request): Promise<Response> {
  const denied = accessDenied(request);
  if (denied) return denied;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return json({ error: 'Gemini is not set up: add GEMINI_API_KEY in Vercel → Settings → Environment Variables.', code: 'not_configured' }, 503);

  const body = (await request.json().catch(() => ({}))) as { target?: unknown; voice?: unknown };
  const target = typeof body.target === 'string' ? body.target : 'en';
  if (!LANG_RE.test(target)) return json({ error: 'Bad target language' }, 400);
  const voice = typeof body.voice === 'string' && VOICE_RE.test(body.voice) ? body.voice : null;

  const model = process.env.GEMINI_MODEL || 'gemini-4-live-translate';
  const setup: Record<string, unknown> = {
    model: `models/${model}`,
    generationConfig: {
      responseModalities: ['AUDIO'],
      translationConfig: { targetLanguageCode: target, echoTargetLanguage: false },
      // No speechConfig = the model replicates each speaker's own voice.
      ...(voice ? { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } } : {}),
    },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
  };

  const now = Date.now();
  const payload = {
    uses: 1,
    expireTime: new Date(now + 30 * 60_000).toISOString(),
    newSessionExpireTime: new Date(now + 2 * 60_000).toISOString(),
    bidiGenerateContentSetup: setup,
  };

  const apiBase = process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com';
  const wsBase = process.env.GEMINI_WS_BASE || 'wss://generativelanguage.googleapis.com';
  const preferred = process.env.GEMINI_API_VERSION || 'v1beta';
  const versions = preferred === 'v1alpha' ? ['v1alpha'] : [preferred, 'v1alpha'];

  let lastError = 'Unknown error';
  for (const version of versions) {
    let res: Response;
    try {
      res = await fetch(`${apiBase}/${version}/auth_tokens`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      return json({ error: `Could not reach Google: ${(err as Error).message}` }, 502);
    }
    const text = await res.text();
    let data: { name?: string; error?: { message?: string } } = {};
    try {
      data = JSON.parse(text);
    } catch {
      /* not json */
    }
    if (res.status === 404) {
      lastError = data.error?.message || `auth_tokens not found on ${version}`;
      continue;
    }
    if (!res.ok || !data.name) {
      return json({ error: `Gemini token error (${res.status}): ${data.error?.message || text.slice(0, 300)}` }, 502);
    }
    const wsUrl = `${wsBase}/ws/google.ai.generativelanguage.${version}.GenerativeService.BidiGenerateContentConstrained?access_token=${data.name}`;
    return json({ token: data.name, wsUrl, setup, apiVersion: version, model });
  }
  return json({ error: `Gemini token error: ${lastError}` }, 502);
}
