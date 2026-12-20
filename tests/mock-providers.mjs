// Local stand-ins for the Gemini, ElevenLabs (Realtime, Scribe, text to speech) and DeepL APIs, implementing the message shapes from their docs.
// Used only by tests/e2e.mjs to exercise the app's adapters without real API keys.
import http from 'node:http';
import { WebSocketServer } from 'ws';

export const log = [];
const note = (s) => log.push(`${new Date().toISOString().slice(11, 23)} ${s}`);

function sine(samples, rate, freq = 440, amp = 6000) {
  const b = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * freq * i) / rate) * amp), i * 2);
  return b;
}

function wavHeader(dataBytes, rate) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + dataBytes, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(dataBytes, 40);
  return h;
}

function readBody(req) {
  return new Promise((resolve) => {
    let d = '';
    req.on('data', (c) => (d += c));
    req.on('end', () => resolve(d));
  });
}

// ─────────────── Gemini (Live API + auth_tokens) ───────────────
export function startGemini(port) {
  let npcLines = 0;
  const server = http.createServer(async (req, res) => {
    // Interactions API: the practice partner's text model and TTS.
    if (req.method === 'POST' && req.url === '/v1beta/interactions') {
      const body = JSON.parse((await readBody(req)) || '{}');
      res.writeHead(200, { 'content-type': 'application/json' });
      if (/tts/.test(body.model)) {
        const rate = body.response_format?.sample_rate ?? 24000;
        note(`gemini tts model=${body.model} voice=${body.generation_config?.speech_config?.[0]?.voice} format=${body.response_format?.mime_type}@${rate} text="${body.input?.[0]?.content?.[0]?.text}"`);
        const pcm = sine(rate * 2, rate, 220, 7000); // 2 s of "speech"
        return res.end(JSON.stringify({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'audio', mime_type: 'audio/l16', data: pcm.toString('base64') }] }] }));
      }
      npcLines++;
      const heard = /Them: ([^\n]*)\n\nWrite/.exec(body.input ?? '')?.[1] ?? '';
      note(`gemini npc model=${body.model} thinking=${body.generation_config?.thinking_level} line=${npcLines} heard="${heard}"`);
      const text = npcLines === 1 ? 'Merhaba! Hoş geldiniz, ne alırsınız?' : 'Tabii, hemen getiriyorum.';
      return res.end(JSON.stringify({ status: 'completed', steps: [{ type: 'thought', signature: 'x' }, { type: 'model_output', content: [{ type: 'text', text }] }] }));
    }
    if (req.method === 'POST' && /\/v1beta\/auth_tokens$/.test(req.url)) {
      const body = JSON.parse((await readBody(req)) || '{}');
      note(`gemini token key=${req.headers['x-goog-api-key']} target=${body.bidiGenerateContentSetup?.generationConfig?.translationConfig?.targetLanguageCode} voice=${body.bidiGenerateContentSetup?.generationConfig?.speechConfig?.voiceConfig?.prebuiltVoiceConfig?.voiceName ?? 'mirror'}`);
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ name: 'auth_tokens/mock123' }));
    }
    res.writeHead(404);
    res.end();
  });
  const wss = new WebSocketServer({ server });
  wss.on('connection', (ws, req) => {
    note(`gemini ws ${req.url.split('?')[0].split('.').pop()} token=${new URL(req.url, 'http://x').searchParams.get('access_token')}`);
    let audioChunks = 0;
    let quiet = 0;
    let pending = false;
    const sendBin = (obj) => ws.readyState === 1 && ws.send(Buffer.from(JSON.stringify(obj))); // Gemini sends binary frames
    // Like the real model: a 250 ms chunk every 250 ms for as long as the session is open — faint
    // noise when there is nothing to say — and never a turnComplete.
    const filler = () => {
      const b = Buffer.alloc(6000 * 2);
      for (let i = 0; i < 6000; i++) b.writeInt16LE(Math.round((Math.random() - 0.5) * 100), i * 2);
      return b.toString('base64');
    };
    let fillerTimer = null;
    ws.on('close', () => clearInterval(fillerTimer));
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.setup) {
        note(`gemini setup model=${msg.setup.model}`);
        sendBin({ setupComplete: {} });
        fillerTimer = setInterval(() => sendBin({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: filler() } }] } } }), 250);
      } else if (msg.realtimeInput?.audio) {
        // Like the real model: speech moves it along; the last words come out after a pause.
        const pcm = Buffer.from(msg.realtimeInput.audio.data, 'base64');
        let loud = false;
        for (let i = 0; i < pcm.length; i += 2) if (Math.abs(pcm.readInt16LE(i)) > 64) { loud = true; break; }
        if (!loud) {
          quiet++;
          if (quiet === 5 && pending) {
            pending = false;
            note(`gemini flushed the last words after ${audioChunks} chunks + a pause`);
            sendBin({ serverContent: { outputTranscription: { text: 'world.' } } });
            sendBin({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: sine(2400, 24000, 660).toString('base64') } }] } } });
          }
          return;
        }
        quiet = 0;
        pending = true;
        audioChunks++;
        if (audioChunks % 5 === 0) {
          sendBin({ serverContent: { inputTranscription: { text: 'szia ' } } });
          sendBin({ serverContent: { outputTranscription: { text: 'hello ' } } });
          sendBin({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: sine(4800, 24000).toString('base64') } }] } } });
        }
      } else if (msg.realtimeInput?.audioStreamEnd) {
        note(`gemini audioStreamEnd after ${audioChunks} chunks`);
      }
    });
  });
  return new Promise((r) => server.listen(port, () => r(server)));
}

// ─────────────── ElevenLabs Realtime (client secrets + OpenAI-Realtime-style WS) ───────────────
// Like the real service it accepts only semantic_vad or no turn detection (manual). Manual (tap)
// sessions answer only to commit + response.create. Semantic (Auto) sessions run a simple
// voice-activity detector on the 24 kHz audio and answer by themselves after a pause whose length
// follows the eagerness.
const NAMES = { English: 'en', Turkish: 'tr', Hungarian: 'hu', Italian: 'it' };
const SAYS = { en: 'Hello, where is the station?', tr: 'Merhaba, istasyon nerede?', hu: 'Szia, hol van az állomás?', it: 'Ciao, dov’è la stazione?' };

export function startEleven(port) {
  const sessions = new Map();
  const scribeTokens = new Set();
  let n = 0;
  const server = http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/v1/convai/realtime/client_secrets') {
      const body = JSON.parse((await readBody(req)) || '{}');
      if (req.headers['xi-api-key'] !== 'mock') {
        res.writeHead(401, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ detail: { status: 'invalid_api_key', message: 'Invalid API key' } }));
      }
      const s = body.session;
      const td = s.audio.input.turn_detection;
      if (td && td.type !== 'semantic_vad') {
        res.writeHead(422, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ detail: [{ msg: `Value error, ${td.type} is not supported; use semantic_vad or null (manual)` }] }));
      }
      const ins = s.instructions;
      let langs;
      let mode;
      const tap = /said in (\w+) to another person who only understands (\w+)/.exec(ins);
      const auto = /one speaks (\w+), the other speaks (\w+)/.exec(ins);
      if (tap) (mode = 'tap'), (langs = [NAMES[tap[1]], NAMES[tap[2]]]);
      else if (auto) (mode = 'auto'), (langs = [NAMES[auto[1]], NAMES[auto[2]]]);
      const secret = `ek_mock_${++n}`;
      sessions.set(secret, { mode, langs, td, voice: s.audio.output.voice ?? 'default' });
      const turn = td ? `semantic_vad/${td.eagerness}/create=${td.create_response}` : 'manual';
      note(`eleven secret mode=${mode} noanswer=${/Never answer it/.test(ins) && /Wrong reply/.test(ins)} model=${s.model} langs=${langs?.join('>')} voice=${s.audio.output.voice ?? 'default'} hint=${s.audio.input.transcription?.language} turn=${turn} in=${s.audio.input.format.type}@${s.audio.input.format.rate} expires=${body.expires_after?.seconds}`);
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ value: secret, expires_at: Math.floor(Date.now() / 1000) + 600, session: s }));
    }
    // Speech recognition (Scribe): a single-use token for the browser.
    if (req.method === 'POST' && req.url.startsWith('/v1/single-use-token/realtime_scribe')) {
      if (req.headers['xi-api-key'] !== 'mock') {
        res.writeHead(401, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ detail: { status: 'invalid_api_key', message: 'Invalid API key' } }));
      }
      const token = `sutkn_mock_${++n}`;
      scribeTokens.add(token);
      note(`scribe token ${req.url.split('?')[1] ?? ''}`);
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ token }));
    }
    // Text to speech, streamed as raw PCM.
    const tts = /^\/v1\/text-to-speech\/([^/]+)\/stream\?(.*)$/.exec(req.url);
    if (req.method === 'POST' && tts) {
      const body = JSON.parse((await readBody(req)) || '{}');
      if (req.headers['xi-api-key'] !== 'mock') {
        res.writeHead(401, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ detail: { status: 'invalid_api_key', message: 'Invalid API key' } }));
      }
      const format = new URLSearchParams(tts[2]).get('output_format');
      note(`tts voice=${tts[1]} model=${body.model_id} lang=${body.language_code} format=${format} text="${body.text}"`);
      const pcm = sine(28800, 24000, 330); // 1.2 s
      res.writeHead(200, { 'content-type': 'audio/pcm' });
      // Chunks of odd sizes, as a network may cut them.
      const cuts = [0, 4801, 19203, 38401, pcm.length];
      cuts.slice(1).forEach((end, k) => setTimeout(() => {
        res.write(pcm.subarray(cuts[k], end));
        if (end === pcm.length) res.end();
      }, 150 + k * 60));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  const wss = new WebSocketServer({ server, handleProtocols: (protocols) => (protocols.has('realtime') ? 'realtime' : false) });
  wss.on('connection', (ws, req) => {
    if (req.url.startsWith('/v1/speech-to-text/realtime')) return scribe(ws, req, scribeTokens);
    const protos = String(req.headers['sec-websocket-protocol'] ?? '').split(',').map((x) => x.trim());
    const secret = (protos.find((p) => p.startsWith('openai-insecure-api-key.')) ?? '').slice('openai-insecure-api-key.'.length);
    const sess = sessions.get(secret);
    note(`eleven ws path=${req.url} protocol=${protos[0]} secret=${sess ? 'ok' : 'unknown'}`);
    if (!sess) return ws.close(4001, 'invalid client secret');
    sessions.delete(secret); // single use
    const send = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
    send({ type: 'session.created', session: { id: `sess_${n}` } });
    let pending = 0; // samples since the last commit
    let appends = 0;
    let item = 0;
    let turns = 0;
    let inSpeech = false;
    let quietMs = 0;
    let replying = false;
    const td = sess.td;
    const waitMs = { high: 300, medium: 600, low: 1200 }[td?.eagerness] ?? 600;
    const reply = (src, tgt, itemId) => {
      replying = true;
      const rid = `resp_${++item}`;
      send({ type: 'response.created', response: { id: rid, status: 'in_progress' } });
      const text = SAYS[tgt];
      const words = text.split(' ');
      setTimeout(() => {
        // Like the real model, the transcript carries voice tags ("[neutral]"), here split across deltas.
        for (const d of ['[neu', 'tral] ']) send({ type: 'response.output_audio_transcript.delta', response_id: rid, item_id: `out_${rid}`, delta: d });
        words.forEach((w, i) => send({ type: 'response.output_audio_transcript.delta', response_id: rid, item_id: `out_${rid}`, delta: (i ? ' ' : '') + w + (i === 0 ? ' [happy]' : '') }));
        for (let k = 0; k < 4; k++) setTimeout(() => send({ type: 'response.output_audio.delta', response_id: rid, item_id: `out_${rid}`, delta: sine(7200, 24000, 330).toString('base64') }), k * 60);
        setTimeout(() => {
          send({ type: 'response.output_audio_transcript.done', response_id: rid, transcript: `[neutral] ${text.replace(' ', ' [happy] ')}` });
          send({ type: 'response.done', response: { id: rid, status: 'completed' } });
          replying = false;
          note(`eleven reply ${src}>${tgt} for ${itemId}`);
        }, 300);
      }, 300);
    };
    const commit = (src) => {
      const id = `item_${++item}`;
      send({ type: 'input_audio_buffer.committed', item_id: id });
      send({ type: 'conversation.item.input_audio_transcription.completed', item_id: id, transcript: SAYS[src] });
      return id;
    };
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'input_audio_buffer.append') {
        const pcm = Buffer.from(msg.audio, 'base64');
        const samples = pcm.length / 2;
        if (++appends === 1) note(`eleven first append ${samples} samples`);
        pending += samples;
        if (sess.mode !== 'auto') return;
        let peak = 0;
        for (let i = 0; i < samples; i++) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i * 2)));
        const ms = (samples / 24000) * 1000;
        if (peak > 1500) {
          if (!inSpeech) send({ type: 'input_audio_buffer.speech_started', audio_start_ms: 0 });
          inSpeech = true;
          quietMs = 0;
        } else if (inSpeech) {
          quietMs += ms;
          if (quietMs >= waitMs && !replying) {
            inSpeech = false;
            send({ type: 'input_audio_buffer.speech_stopped', audio_end_ms: 0 });
            // People take turns: even turns are the first language, odd ones the second.
            const [a, b] = turns++ % 2 === 0 ? sess.langs : [sess.langs[1], sess.langs[0]];
            const id = commit(a);
            pending = 0;
            note(`eleven auto turn ${turns} heard=${a} after ${Math.round(quietMs)} ms quiet`);
            if (td?.create_response !== false) reply(a, b, id);
          }
        }
      } else if (msg.type === 'input_audio_buffer.commit') {
        if (pending === 0) {
          send({ type: 'error', error: { type: 'invalid_request_error', code: 'input_audio_buffer_commit_empty', message: 'buffer too small' } });
          return;
        }
        note(`eleven commit after ${(pending / 24000).toFixed(1)} s of audio`);
        pending = 0;
        commit(sess.langs[0]);
      } else if (msg.type === 'response.create') {
        note('eleven response.create');
        reply(sess.langs[0], sess.langs[1], `item_${item}`);
      }
    });
    ws.on('close', () => note(`eleven ws closed after ${appends} appends`));
  });
  return new Promise((r) => server.listen(port, () => r(server)));
}

// ElevenLabs realtime speech recognition (Scribe): writes down what it hears; with
// commit_strategy=manual it sends the final text of the turn when the app commits.
function scribe(ws, req, tokens) {
  const q = new URL(req.url, 'http://x').searchParams;
  const ok = tokens.delete(q.get('token'));
  note(`scribe ws model=${q.get('model_id')} format=${q.get('audio_format')} commit=${q.get('commit_strategy')} lang=${q.get('language_code')} token=${ok ? 'ok' : 'unknown'}`);
  if (!ok) return ws.close(4001, 'invalid token');
  const lang = q.get('language_code');
  const send = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
  send({ message_type: 'session_started', session_id: 'scribe_mock', config: { sample_rate: 16000, audio_format: q.get('audio_format'), model_id: q.get('model_id') } });
  let samples = 0;
  let total = 0;
  let partials = 0;
  ws.on('message', (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.message_type !== 'input_audio_chunk') return;
    const n = Buffer.from(m.audio_base_64 || '', 'base64').length / 2;
    samples += n;
    total += n;
    if (n && total === n) note(`scribe first chunk ${n} samples @${m.sample_rate}`);
    // A word or two while the person is still talking.
    const words = (SAYS[lang] ?? '').split(' ');
    const shown = Math.min(words.length - 1, Math.floor(samples / 16000));
    if (shown > partials) {
      partials = shown;
      send({ message_type: 'partial_transcript', text: words.slice(0, shown).join(' ') });
    }
    if (m.commit) {
      note(`scribe commit after ${(samples / 16000).toFixed(1)} s of audio`);
      send({ message_type: 'committed_transcript', text: samples ? SAYS[lang] ?? '' : '' });
      samples = 0;
      partials = 0;
    }
  });
  ws.on('close', () => note(`scribe ws closed after ${(total / 16000).toFixed(1)} s`));
}

// DeepL (POST /v2/translate): translates the canned sentences between the four main languages.
export function startDeepL(port) {
  const server = http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/v2/translate') {
      const body = JSON.parse((await readBody(req)) || '{}');
      if (req.headers.authorization !== 'DeepL-Auth-Key mock') {
        res.writeHead(403, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ message: 'Authorization failure, check auth_key' }));
      }
      const text = body.text?.[0] ?? '';
      note(`deepl src=${body.source_lang} tgt=${body.target_lang} model_type=${body.model_type} context=${body.context ? 'yes' : 'no'} text="${text}"`);
      const to = String(body.target_lang).split('-')[0].toLowerCase();
      const from = Object.keys(SAYS).find((k) => SAYS[k] === text);
      const out = from && SAYS[to] ? SAYS[to] : `(${body.target_lang}) ${text}`;
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ translations: [{ detected_source_language: (from ?? 'en').toUpperCase(), text: out, model_type_used: 'quality_optimized' }] }));
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise((r) => server.listen(port, () => r(server)));
}
