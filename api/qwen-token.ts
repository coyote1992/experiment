// POST /api/qwen-token — creates a short-lived Qwen temporary API key so the browser can try a
// direct WebSocket to Qwen LiveTranslate. If that does not work, the app falls back to the
// /api/qwen WebSocket proxy, which adds the real key on the server.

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
  const key = process.env.QWEN_API_KEY;
  if (!key) return json({ error: 'Qwen is not set up: add QWEN_API_KEY in Vercel → Settings → Environment Variables.', code: 'not_configured' }, 503);

  const model = process.env.QWEN_MODEL || 'qwen3.8-livetranslate-flash-realtime';
  const realtimeUrl = process.env.QWEN_REALTIME_URL || 'wss://ap-southeast-1.maas.qwencloudapi.com/api-ws/v1/realtime';
  const tokenUrl =
    process.env.QWEN_TOKEN_URL ||
    realtimeUrl.replace(/^wss:/, 'https:').replace(/\/api-ws\/v1\/realtime.*$/, '/api/v1/tokens');

  try {
    const res = await fetch(`${tokenUrl}?expire_in_seconds=600`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
    });
    const data = (await res.json().catch(() => ({}))) as { token?: string; message?: string; code?: string };
    if (!res.ok || !data.token) {
      return json({ token: null, model, error: data.message || `HTTP ${res.status}` });
    }
    const sep = realtimeUrl.includes('?') ? '&' : '?';
    const wsUrl = `${realtimeUrl}${sep}model=${encodeURIComponent(model)}&api_key=${encodeURIComponent(data.token)}`;
    return json({ token: data.token, wsUrl, model });
  } catch (err) {
    return json({ token: null, model, error: (err as Error).message });
  }
}
