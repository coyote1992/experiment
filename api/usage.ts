// GET /api/usage — how much of the ElevenLabs and DeepL allowances has been used, read from each
// account (nothing is counted by the app itself). ?detail adds a breakdown by model, ?voices the
// account's own voices with their IDs. Behind the access code; returns no keys.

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

/** One usage metric (credits, characters, minutes…) per product or model over the last `days` days. */
async function elevenBreakdown(apiKey: string, base: string, by: string, days: number, metric = 'credits'): Promise<unknown> {
  const end = Date.now();
  const start = end - days * 86_400_000;
  const q = new URLSearchParams({ start_unix: String(start), end_unix: String(end), breakdown_type: by, aggregation_interval: 'cumulative', metric });
  const res = await fetch(`${base}/v1/usage/character-stats?${q}`, { headers: { 'xi-api-key': apiKey } });
  const data = (await res.json().catch(() => null)) as { usage?: Record<string, number[]>; detail?: unknown } | null;
  if (!res.ok || !data?.usage) return { error: `HTTP ${res.status}${data?.detail ? `: ${JSON.stringify(data.detail).slice(0, 300)}` : ''}` };
  return Object.fromEntries(Object.entries(data.usage).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0)]));
}

async function eleven(detail: boolean): Promise<Part> {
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
    const breakdown = detail
      ? Object.fromEntries(
          await Promise.all(
            ['credits', 'tts_characters', 'minutes_used', 'request_count'].map(async (metric) => [
              metric,
              await elevenBreakdown(apiKey, base, 'model', 7, metric).catch((e) => ({ error: (e as Error).message })),
            ]),
          ),
        )
      : undefined;
    // What the plan allows besides credits (voice cloning and how many own voices fit).
    const allows = Object.fromEntries(
      ['can_use_instant_voice_cloning', 'can_use_professional_voice_cloning', 'voice_slots_used', 'voice_limit', 'professional_voice_slots_used', 'professional_voice_limit', 'can_extend_voice_limit', 'status', 'billing_period'].filter((k) => k in data).map((k) => [k, data[k]]),
    );
    return {
      breakdown,
      allows,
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

/** The account's own voices (cloned, designed or added from the library), not ElevenLabs' built-in ones. */
async function elevenVoices(): Promise<unknown> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return null;
  const base = process.env.ELEVEN_API_BASE || 'https://api.elevenlabs.io';
  try {
    const res = await fetch(`${base}/v1/voices`, { headers: { 'xi-api-key': apiKey } });
    const data = (await res.json().catch(() => null)) as { voices?: { voice_id: string; name: string; category?: string }[]; detail?: unknown } | null;
    if (!res.ok || !data?.voices) return { error: `HTTP ${res.status}${data?.detail ? `: ${JSON.stringify(data.detail).slice(0, 200)}` : ''}` };
    return data.voices.filter((v) => v.category !== 'premade').map((v) => ({ name: v.name, id: v.voice_id, category: v.category }));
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
  const params = new URL(request.url).searchParams;
  const [e, d, voices] = await Promise.all([eleven(params.has('detail')), deepl(), params.has('voices') ? elevenVoices() : undefined]);
  return json({ eleven: e, deepl: d, voices });
}
