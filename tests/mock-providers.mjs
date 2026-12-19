// Local stand-ins for the three provider APIs, implementing the message shapes from their docs.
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

// ─────────────── Qwen LiveTranslate (realtime) ───────────────
export function startQwen(port, { rejectDirect = false } = {}) {
  const server = http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url.startsWith('/api/v1/tokens')) {
      note(`qwen temp token auth=${req.headers.authorization}`);
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ token: 'st-mock', expires_at: Date.now() / 1000 + 600 }));
    }
    res.writeHead(404);
    res.end();
  });
  const wss = new WebSocketServer({
    server,
    verifyClient: (info, cb) => {
      const u = new URL(info.req.url, 'http://x');
      const auth = info.req.headers.authorization;
      const key = u.searchParams.get('api_key');
      if (auth === 'Bearer mock') return cb(true);
      if (key === 'st-mock' && !rejectDirect) return cb(true);
      note(`qwen rejected handshake (api_key=${key}, auth=${auth})`);
      cb(false, 401, 'Unauthorized');
    },
  });
  wss.on('connection', (ws, req) => {
    const u = new URL(req.url, 'http://x');
    note(`qwen ws model=${u.searchParams.get('model')} via=${req.headers.authorization ? 'proxy' : 'direct'}`);
    ws.send(JSON.stringify({ type: 'session.created', session: { id: 'sess_1' } }));
    let appends = 0;
    let textOnly = false;
    let firstAudio = true;
    let item = 0;
    ws.on('message', (raw) => {
      const ev = JSON.parse(raw.toString());
      if (ev.type === 'session.update') {
        textOnly = JSON.stringify(ev.session.output_modalities) === '["text"]';
        note(`qwen session.update lang=${ev.session.translation?.language} modalities=${ev.session.output_modalities} clone=${Boolean(ev.session.enable_voice_clone)} voice=${ev.session.audio?.output?.voice ?? '-'}`);
        ws.send(JSON.stringify({ type: 'session.updated', session: ev.session }));
      } else if (ev.type === 'input_audio_buffer.append') {
        appends++;
        if (appends % 8 === 0) {
          item++;
          const src = `item_src_${item}`;
          const tr = `item_tr_${item}`;
          ws.send(JSON.stringify({ type: 'input_audio_buffer.speech_started', item_id: src, audio_start_ms: appends * 100 }));
          ws.send(JSON.stringify({ type: 'conversation.item.input_audio_transcription.delta', item_id: src, delta: 'Jó ' }));
          ws.send(JSON.stringify({ type: 'conversation.item.input_audio_transcription.delta', item_id: src, delta: 'napot' }));
          ws.send(JSON.stringify({ type: 'conversation.item.created', previous_item_id: src, item: { id: tr, role: 'assistant' } }));
          if (textOnly) {
            ws.send(JSON.stringify({ type: 'response.text.delta', item_id: tr, delta: 'Jó napot ' }));
            ws.send(JSON.stringify({ type: 'response.text.done', item_id: tr, text: 'Jó napot kívánok.' }));
          } else {
            ws.send(JSON.stringify({ type: 'response.audio_transcript.delta', item_id: tr, delta: 'Good ' }));
            let pcm = sine(4800, 24000, 520);
            if (firstAudio) {
              pcm = Buffer.concat([wavHeader(pcm.length, 24000), pcm]);
              firstAudio = false;
            }
            ws.send(JSON.stringify({ type: 'response.audio.delta', item_id: tr, delta: pcm.toString('base64') }));
            ws.send(JSON.stringify({ type: 'response.audio_transcript.done', item_id: tr, transcript: 'Good day.' }));
          }
          ws.send(JSON.stringify({ type: 'conversation.item.input_audio_transcription.completed', item_id: src, transcript: 'Jó napot.' }));
        }
      } else if (ev.type === 'session.finish') {
        note(`qwen session.finish after ${appends} appends`);
        setTimeout(() => {
          ws.send(JSON.stringify({ type: 'session.finished' }));
        }, 400);
      }
    });
  });
  return new Promise((r) => server.listen(port, () => r(server)));
}

// ─────────────── Palabra (session API + streaming WS) ───────────────
export function startPalabra(port) {
  const server = http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/session-storage/v2/sessions') {
      const body = JSON.parse((await readBody(req)) || '{}');
      note(`palabra session auth=${req.headers.authorization} intent=${body.intent} type=${body.connection_type}`);
      res.writeHead(201, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, data: { id: 'ses_mock', token: 'tok_mock', intent: 's2s', connection_type: 'ws' } }));
    }
    res.writeHead(404);
    res.end();
  });
  const wss = new WebSocketServer({ server });
  wss.on('connection', (ws, req) => {
    const u = new URL(req.url, 'http://x');
    note(`palabra ws path=${u.pathname.replace(/streaming-api\/[^/]+/, 'streaming-api/<hash>')} token=${u.searchParams.get('token')}`);
    let chunks = 0;
    let seg = 0;
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.message_type === 'set_task') {
        const t = msg.data.pipeline.translations[0];
        note(`palabra set_task src=${msg.data.pipeline.transcription.source_language} tgt=${t.target_language} model=${t.translation_model ?? 'standard'} in=${msg.data.input_stream.source.format}@${msg.data.input_stream.source.sample_rate} voice=${t.speech_generation?.voice_timbre_detection?.enabled ? 'timbre' : t.speech_generation?.voice_id}`);
        // data delivered as a JSON string, like some real server messages
        ws.send(JSON.stringify({ message_type: 'task_status', data: JSON.stringify({ command: 'set_task', event: 'started', task_status: 'running' }) }));
      } else if (msg.message_type === 'input_audio_data') {
        chunks++;
        const bytes = Buffer.from(msg.data.data, 'base64').length;
        if (chunks === 1) note(`palabra first chunk ${bytes} bytes`);
        if (chunks % 3 === 0) {
          seg++;
          const id = `tr_${seg}`;
          ws.send(JSON.stringify({ message_type: 'partial_transcription', data: { transcription: { transcription_id: id, language: 'hu', text: 'Szia' } } }));
          ws.send(JSON.stringify({ message_type: 'validated_transcription', data: { transcription: { transcription_id: id, language: 'hu', text: 'Szia, hogy vagy?' } } }));
          ws.send(JSON.stringify({ message_type: 'translated_transcription', data: { transcription: { transcription_id: id, language: 'en', text: 'Hi, how are you?' } } }));
          ws.send(JSON.stringify({ message_type: 'output_audio_data', data: { transcription_id: id, language: 'en', last_chunk: true, data: sine(7200, 24000, 300).toString('base64') } }));
        }
      } else if (msg.message_type === 'end_task') {
        note(`palabra end_task after ${chunks} chunks force=${msg.data?.force}`);
        setTimeout(() => {
          ws.send(JSON.stringify({ message_type: 'end_of_stream', data: {} }));
          ws.close(1000, 'bye');
        }, 300);
      }
    });
  });
  return new Promise((r) => server.listen(port, () => r(server)));
}
