// GET /api/config — tells the app which translation providers are configured on the server.
// Never returns secrets; only booleans and public model names.

function accessOk(request: Request): boolean {
  const code = process.env.ACCESS_CODE;
  if (!code) return true;
  const url = new URL(request.url);
  const given = request.headers.get('x-access-code') ?? url.searchParams.get('code') ?? '';
  return given === code;
}

function parseIce(): unknown[] | null {
  const raw = process.env.ICE_SERVERS_JSON;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function GET(request: Request): Response {
  const ok = accessOk(request);
  const body = {
    access: { required: Boolean(process.env.ACCESS_CODE), ok },
    providers: {
      gemini: Boolean(process.env.GEMINI_API_KEY),
      qwen: Boolean(process.env.QWEN_API_KEY),
      palabra: Boolean(process.env.PALABRA_API_KEY || (process.env.PALABRA_CLIENT_ID && process.env.PALABRA_CLIENT_SECRET)),
    },
    // The AI practice partner writes and speaks its lines with Gemini.
    practice: Boolean(process.env.GEMINI_API_KEY),
    models: {
      gemini: process.env.GEMINI_MODEL || 'gemini-4-live-translate',
      qwen: process.env.QWEN_MODEL || 'qwen3.8-livetranslate-flash-realtime',
      palabra: 'delta2 / standard',
    },
    // Extra ICE servers only when access is granted (they may contain TURN credentials).
    iceServers: ok ? parseIce() : null,
    peer: {
      host: process.env.PEERJS_HOST || null,
      port: process.env.PEERJS_PORT ? Number(process.env.PEERJS_PORT) : null,
      path: process.env.PEERJS_PATH || null,
      key: process.env.PEERJS_KEY || null,
    },
  };
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
