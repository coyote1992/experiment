// POST /api/scribe-token — a single-use token for ElevenLabs' realtime speech recognition (Scribe),
// so the browser can stream the microphone straight to ElevenLabs without seeing ELEVENLABS_API_KEY.
// Used by the DeepL model: Scribe writes down what was said, DeepL translates it, Eleven speaks it.
// The token expires after 15 minutes and is consumed when the WebSocket opens.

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

function errorText(data: { detail?: unknown; message?: string } | null, status: number): string {
  const d = data?.detail as { message?: string; status?: string } | string | { msg?: string }[] | undefined;
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map((x) => x.msg).filter(Boolean).join('; ') || `HTTP ${status}`;
  return d?.message || d?.status || data?.message || `HTTP ${status}`;
}

export async function POST(request: Request): Promise<Response> {
  const denied = accessDenied(request);
  if (denied) return denied;
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return json({ error: 'Eleven is not set up: add ELEVENLABS_API_KEY in Vercel → Settings → Environment Variables, then redeploy.', code: 'not_configured' }, 503);
  }
  const base = process.env.ELEVEN_API_BASE || 'https://api.elevenlabs.io';
  const wsUrl = process.env.ELEVEN_STT_WS_URL || `${base.replace(/^http/, 'ws')}/v1/speech-to-text/realtime`;
  const model = process.env.ELEVEN_STT_MODEL || 'scribe_v3_live';
  try {
    // A turn never lasts longer than the app allows (9 minutes); the session closes after 10.
    const res = await fetch(`${base}/v1/single-use-token/realtime_scribe?max_session_duration_seconds=600`, {
      method: 'POST',
      headers: { 'xi-api-key': apiKey },
    });
    const data = (await res.json().catch(() => null)) as { token?: string; detail?: unknown; message?: string } | null;
    if (!res.ok || !data?.token) return json({ error: `Eleven speech recognition: ${errorText(data, res.status)}` }, 502);
    return json({ token: data.token, wsUrl, model });
  } catch (err) {
    return json({ error: `Could not reach ElevenLabs: ${(err as Error).message}` }, 502);
  }
}
