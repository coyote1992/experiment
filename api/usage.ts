// GET /api/usage — how much of the ElevenLabs and DeepL allowances has been used, read from each
// account (nothing is counted by the app itself). Behind the access code; returns no keys.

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

type Part = Record<string, unknown> | { error: string } | null;

async function eleven(): Promise<Part> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return null;
  const base = process.env.ELEVEN_API_BASE || 'https://api.elevenlabs.io';
  try {
    const res = await fetch(`${base}/v1/user/subscription`, { headers: { 'xi-api-key': apiKey } });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || !data) return { error: `HTTP ${res.status}${data?.detail ? `: ${JSON.stringify(data.detail).slice(0, 200)}` : ''}` };
    const used = Number(data.character_count);
    const limit = Number(data.character_limit);
    const reset = Number(data.next_character_count_reset_unix);
    return {
      plan: data.tier,
      used,
      limit,
      left: limit - used,
      resets: reset ? new Date(reset * 1000).toISOString() : null,
    };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

async function deepl(): Promise<Part> {
  const key = process.env.DEEPL_API_KEY || process.env.DEEPLY_API_KEY; // see api/config.ts
  if (!key) return null;
  const pro = 'https://api.deepl.com';
  const free = 'https://api-free.deepl.com';
  const hosts = process.env.DEEPL_API_URL ? [process.env.DEEPL_API_URL] : key.endsWith(':fx') ? [free, pro] : [pro, free];
  let last = '';
  for (const host of hosts) {
    try {
      const res = await fetch(`${host}/v2/usage`, { headers: { Authorization: `DeepL-Auth-Key ${key}` } });
      if (res.status === 403 && host !== hosts[hosts.length - 1]) continue;
      const data = (await res.json().catch(() => null)) as { character_count?: number; character_limit?: number } | null;
      if (!res.ok || !data) return { error: `HTTP ${res.status}` };
      const used = Number(data.character_count);
      const limit = Number(data.character_limit);
      return { plan: host === free ? 'free' : 'pro', used, limit, left: limit - used };
    } catch (err) {
      last = (err as Error).message;
    }
  }
  return { error: last || 'no answer' };
}

export async function GET(request: Request): Promise<Response> {
  const denied = accessDenied(request);
  if (denied) return denied;
  const [e, d] = await Promise.all([eleven(), deepl()]);
  return json({ eleven: e, deepl: d });
}
