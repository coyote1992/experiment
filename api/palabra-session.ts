// POST /api/palabra-session — creates a single-use Palabra streaming session on the server and
// returns only its session token + WebSocket URL to the browser (PALABRA_API_KEY stays here).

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

function randomHex(bytes: number): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

type PalabraError = { message?: string; detail?: string; reason?: string; title?: string };

function errorText(data: { errors?: PalabraError[]; detail?: string; message?: string } | null, status: number): string {
  const e = data?.errors?.[0];
  return e?.message || e?.detail || e?.reason || e?.title || data?.detail || data?.message || `HTTP ${status}`;
}

export async function POST(request: Request): Promise<Response> {
  const denied = accessDenied(request);
  if (denied) return denied;
  const apiKey = process.env.PALABRA_API_KEY;
  const clientId = process.env.PALABRA_CLIENT_ID;
  const clientSecret = process.env.PALABRA_CLIENT_SECRET;
  if (!apiKey && !(clientId && clientSecret)) {
    return json({ error: 'Palabra is not set up: add PALABRA_API_KEY in Vercel → Settings → Environment Variables.', code: 'not_configured' }, 503);
  }
  const base = process.env.PALABRA_API_URL || 'https://api.palabra.ai';
  const streamHost = process.env.PALABRA_STREAM_HOST || 'streaming.palabra.ai';
  const streamBase = process.env.PALABRA_STREAM_BASE || `wss://${streamHost}`;

  try {
    if (apiKey) {
      const res = await fetch(`${base}/session-storage/v2/sessions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          intent: 's2s',
          connection_type: 'ws',
          single_use: true,
          expires_in_seconds: 300,
          max_session_duration_seconds: 1800,
          client_reference_id: 'tolmacs',
        }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; data?: { token?: string; id?: string }; errors?: PalabraError[] } | null;
      const token = data?.data?.token;
      if (!res.ok || !token) return json({ error: `Palabra session error: ${errorText(data, res.status)}` }, 502);
      const wsUrl = `${streamBase}/streaming-api/${randomHex(12)}/v1/speech-to-speech/stream?token=${encodeURIComponent(token)}`;
      return json({ wsUrl, sessionId: data?.data?.id ?? null });
    }

    // Legacy credentials (ClientId + ClientSecret).
    const res = await fetch(`${base}/session-storage/session`, {
      method: 'POST',
      headers: { ClientId: clientId!, ClientSecret: clientSecret!, 'content-type': 'application/json' },
      body: JSON.stringify({ data: { subscriber_count: 0, publisher_can_subscribe: true } }),
    });
    const data = (await res.json().catch(() => null)) as { data?: { publisher?: string; ws_url?: string; id?: string }; errors?: PalabraError[] } | null;
    const publisher = data?.data?.publisher;
    if (!res.ok || !publisher) return json({ error: `Palabra session error: ${errorText(data, res.status)}` }, 502);
    const wsBase = data?.data?.ws_url || `${streamBase}/streaming-api/v1/speech-to-speech/stream`;
    const wsUrl = `${wsBase}${wsBase.includes('?') ? '&' : '?'}token=${encodeURIComponent(publisher)}`;
    return json({ wsUrl, sessionId: data?.data?.id ?? null });
  } catch (err) {
    return json({ error: `Could not reach Palabra: ${(err as Error).message}` }, 502);
  }
}
