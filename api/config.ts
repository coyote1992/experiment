// GET /api/config — tells the app which translation models (Gemini, Eleven, DeepL) are configured on the server.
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
      eleven: Boolean(process.env.ELEVENLABS_API_KEY),
      // The DeepL model also needs ELEVENLABS_API_KEY (Eleven's speech recognition and voice).
      // DEEPLY_API_KEY: the name the key was first saved under in Vercel (sensitive variables cannot be renamed)
      deepl: Boolean(process.env.DEEPL_API_KEY || process.env.DEEPLY_API_KEY),
    },
    // The AI practice partner writes and speaks its lines with Gemini.
    practice: Boolean(process.env.GEMINI_API_KEY),
    models: {
      gemini: process.env.GEMINI_MODEL || 'gemini-4-live-translate',
      eleven: process.env.ELEVEN_REALTIME_MODEL || 'eleven_realtime_v1_max',
      deepl: `${process.env.ELEVEN_STT_MODEL || 'scribe_v3_live'} → DeepL → ${process.env.ELEVEN_TTS_MODEL || 'eleven_v4_turbo'}`,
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
