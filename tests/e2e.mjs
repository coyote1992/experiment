// End-to-end test: two "phones" (Chromium contexts) join one room, link up over WebRTC
// (PeerJS cloud signalling), and talk through Gemini (each translation delay) and Eleven Realtime (tap and Auto), all local mocks.
//   node tests/e2e.mjs [screenshotDir]
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { startGemini, startEleven, startDeepL, log } from './mock-providers.mjs';

// Playwright is pre-installed globally in the dev container; require() resolves it.
const { chromium } = createRequire(import.meta.url)('playwright');

const OUT = process.argv[2] || path.resolve('test-results');
fs.mkdirSync(OUT, { recursive: true });
const PORT = 5199;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Speech-like fake microphone: 2.4 s of modulated tone, then 2.6 s silence, looped by Chromium.
function makeFakeSpeech(file) {
  const rate = 48000;
  const secs = 5;
  const n = rate * secs;
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    let s = 0;
    if (t > 0.3 && t < 2.7) {
      const syll = 0.5 + 0.5 * Math.sin(2 * Math.PI * 4 * t);
      s = syll * (0.35 * Math.sin(2 * Math.PI * 180 * t) + 0.2 * Math.sin(2 * Math.PI * 360 * t) + 0.1 * Math.sin(2 * Math.PI * 720 * t));
    }
    data.writeInt16LE(Math.round(s * 20000), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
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
  h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data]));
}

const env = {
  ACCESS_CODE: 'letmein',
  GEMINI_API_KEY: 'mock',
  GEMINI_API_BASE: 'http://127.0.0.1:7101',
  GEMINI_WS_BASE: 'ws://127.0.0.1:7101',
  ELEVENLABS_API_KEY: 'mock',
  ELEVEN_API_BASE: 'http://127.0.0.1:7104',
  ELEVEN_WS_URL: 'ws://127.0.0.1:7104/v1/convai/realtime',
  DEEPL_API_KEY: 'mock',
  DEEPL_API_URL: 'http://127.0.0.1:7105',
};
Object.assign(process.env, env);

await startGemini(7101);
await startEleven(7104);
await startDeepL(7105);

const vite = await createServer({ server: { port: PORT, host: '127.0.0.1' }, logLevel: 'error' });
await vite.listen();

const wav = path.join(OUT, 'fake-speech.wav');
makeFakeSpeech(wav);
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch({
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${wav}`,
    '--autoplay-policy=no-user-gesture-required',
    '--disable-features=WebRtcHideLocalIpsWithMdns',
  ],
  proxy: proxy ? { server: proxy, bypass: '127.0.0.1,localhost' } : undefined,
});

const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ['microphone'] };
const ctxA = await browser.newContext(phone);
const ctxB = await browser.newContext(phone);
const A = await ctxA.newPage();
const B = await ctxB.newPage();
for (const [name, p] of [['A', A], ['B', B]]) {
  p.on('pageerror', (e) => console.log(`[${name} pageerror]`, e.message));
  p.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(`[${name} ${m.type()}]`, m.text().slice(0, 200));
  });
}

// Pick a language in a language picker: the group'th picker on the page (0 = "I speak"), by native name.
async function pickLang(p, native, group = 0) {
  await p.locator('.lang-grid').nth(group).locator('[role=radio]', { hasText: native }).click();
}

const state = (p) => p.evaluate(() => {
  const s = window.tolmacs.state;
  return { phase: s.phase, link: s.link, partnerOnline: s.partnerOnline, provider: s.provider, delays: s.delays, delay: s.delays.gemini, auto: s.auto, autoSettings: s.settings.auto, mic: s.mic, micError: s.micError, turns: s.turns, partner: s.partner, toast: s.toast, config: s.config, practice: s.practice, voices: s.settings.speakerVoices };
});
async function waitFor(p, fn, timeout = 20000, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const s = await state(p);
    if (fn(s)) return s;
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

try {
  // ── Phone A opens the bare site with the access code → gets a fresh room
  await A.goto(`http://127.0.0.1:${PORT}/?code=letmein`);
  await A.waitForSelector('text=Start');
  const roomUrl = A.url();
  check('A gets a room URL and the access code is removed from it', /\/r\/[a-z0-9]{6}$/.test(roomUrl), roomUrl);
  await waitFor(A, (s) => s.config?.access.ok, 5000, 'config');
  const sA0 = await state(A);
  check('A new phone starts on DeepL', sA0.provider === 'deepl', sA0.provider);
  check('Server reports Gemini, Eleven and DeepL configured', sA0.config.providers.gemini && sA0.config.providers.eleven && sA0.config.providers.deepl && Object.keys(sA0.config.providers).join() === 'gemini,eleven,deepl', JSON.stringify(sA0.config.providers));
  check('The delay is a Gemini setting and starts at 2 s', sA0.delays.gemini === 2000 && Object.keys(sA0.delays).join() === 'gemini', JSON.stringify(sA0.delays));
  await pickLang(A, 'Magyar');
  const lobbyText = await A.locator('.lobby-card').innerText();
  const room = roomUrl.split('/').pop();
  check('The start page is just phones, language and Start: no name, no room code, no other-room box', (await A.locator('.lobby input').count()) === 0 && !lobbyText.includes(room), lobbyText.replace(/\n/g, ' | '));
  const startHu = await A.locator('button.btn-xl').innerText();
  check('Picking Magyar turns the interface Hungarian', /Indítás · Magyar/.test(startHu), startHu);
  await A.screenshot({ path: path.join(OUT, '1-lobby.png') });
  await A.click('button.btn-xl');
  await waitFor(A, (s) => s.phase === 'live' && s.link === 'waiting', 20000, 'A waiting');
  check('A is live and waiting for a partner', true);
  await A.screenshot({ path: path.join(OUT, '2-waiting-invite.png') });
  await A.locator('.who-pill').click();
  await A.waitForSelector('.sheet .invite');
  await sleep(300);
  const inviteText = await A.locator('.sheet').innerText();
  check('The invite shows the QR code and buttons, not the room code or the raw link', (await A.locator('.sheet img.qr').count()) === 1 && !inviteText.includes(room) && !inviteText.includes('http'), inviteText.replace(/\n/g, ' | '));
  await A.screenshot({ path: path.join(OUT, '2b-invite.png') });
  await A.keyboard.press('Escape');

  // ── Phone B without the code is blocked, then uses the invite link
  const invite = await A.evaluate(() => window.tolmacs.inviteUrl());
  check('Invite link carries room + access code', invite.includes('/r/') && invite.includes('code=letmein'), invite);
  await B.goto(invite);
  await B.waitForSelector('text=Start');
  await pickLang(B, 'English');
  await B.click('button.btn-xl');
  await waitFor(A, (s) => s.partnerOnline, 30000, 'A sees partner');
  await waitFor(B, (s) => s.partnerOnline, 30000, 'B sees partner');
  const sA1 = await state(A);
  check('Phones linked over WebRTC', sA1.link === 'connected' && sA1.partner?.lang === 'en', `A partner lang=${sA1.partner?.lang}`);
  const pillA = (await A.locator('.who-pill').innerText()).replace(/\n/g, ' ');
  check('No names: the partner is shown by their language (Angol · Kapcsolódva)', /^Angol Kapcsolódva$/.test(pillA), pillA);

  async function speakTurn(speaker, ms) {
    const box = await speaker.locator('button.mic').boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await speaker.mouse.move(x, y);
    await speaker.mouse.down();
    await speaker.mouse.up(); // quick tap = toggle on
    await sleep(ms);
    await speaker.mouse.down();
    await speaker.mouse.up(); // tap again = stop
  }

  // On the listener's phone: ms from the first translated sound arriving to the first sound playing.
  const watchPlayback = (p) => p.evaluate(() => {
    const c = window.tolmacs;
    const n = c.state.turns.length;
    const w = (window.__pb = { audioAt: null, playAt: null });
    const id = setInterval(() => {
      const t = c.state.turns[c.state.turns.length - 1];
      const now = performance.now();
      if (w.audioAt === null && c.state.turns.length > n && t.hasAudio) w.audioAt = now;
      if (w.playAt === null && w.audioAt !== null && c.player.playing) w.playAt = now;
      if (w.playAt !== null) clearInterval(id);
    }, 25);
    setTimeout(() => clearInterval(id), 30000);
  });
  const readPlayback = (p) => p.evaluate(() => (window.__pb.audioAt !== null && window.__pb.playAt !== null ? Math.round(window.__pb.playAt - window.__pb.audioAt) : null));

  // A speaks; B (the listener) gets the translation. `provider` / `delay`: set first on A, they must reach B too.
  async function runTurn(expectText, opts = {}) {
    if (opts.provider !== undefined) {
      await A.evaluate((id) => window.tolmacs.setProvider(id), opts.provider);
      await waitFor(B, (s) => s.provider === opts.provider, 5000, `B synced model ${opts.provider}`);
    }
    if (opts.delay !== undefined) {
      await A.evaluate((ms) => window.tolmacs.setDelay(ms), opts.delay);
      await waitFor(B, (s) => s.delay === opts.delay, 5000, `B synced delay ${opts.delay}`);
    }
    const before = (await state(B)).turns.length;
    await watchPlayback(B);
    await speakTurn(A, opts.ms ?? 3200);
    const stoppedAt = Date.now();
    const sB = await waitFor(B, (s) => s.turns.length > before && ['done', 'error'].includes(s.turns[s.turns.length - 1].status), 30000, 'turn done on B');
    const turnB = sB.turns[sB.turns.length - 1];
    const sA = await waitFor(A, (s) => s.mic === 'idle', 15000, 'A idle');
    const finishMs = Date.now() - stoppedAt;
    const turnA = sA.turns[sA.turns.length - 1];
    const name = opts.name ?? turnB.provider;
    if (opts.maxFinishMs) check(`${name}: turn closes soon after the speaker stops (${finishMs} ms)`, finishMs < opts.maxFinishMs, `limit ${opts.maxFinishMs} ms`);
    check(
      `${name}: A speaks → B receives the translation + audio`,
      turnB.status === 'done' && turnB.translation.includes(expectText) && turnB.hasAudio,
      `B: "${turnB.translation}" / src "${turnB.source}" audio=${turnB.hasAudio} metrics=${JSON.stringify(turnA.metrics)} err=${turnB.error ?? turnA.error ?? ''}`,
    );
    return { turnA, turnB, playDelay: await readPlayback(B) };
  }

  // ── Connection test mode (no AI): audio relay only; the model switch shows it and leaves it
  {
    await A.evaluate(() => window.tolmacs.setTestMode(true));
    await waitFor(B, (s) => s.provider === 'echo', 5000, 'B synced test mode');
    const models = await A.locator('.top .model-seg button').allInnerTexts();
    await runTurn('test audio', { ms: 2000, name: 'test mode' });
    await A.locator('.top .model-seg button', { hasText: 'Gemini' }).click();
    await waitFor(B, (s) => s.provider === 'gemini', 5000, 'B leaves test mode');
    check('While test mode is on the model switch shows Test; picking Gemini leaves it on both phones', models.join('|') === 'Gemini|Eleven|DeepL|Teszt' && (await state(A)).provider === 'gemini', models.join(' | '));
  }

  // ── Gemini (mock) — HU speaker → EN listener. The mock streams silent filler until the session
  // closes, like the real model, so the turn must end on content, not on the 12 s safety limit.
  const gem = await runTurn('hello', { maxFinishMs: 4500, name: 'gemini' });
  check('gemini: the last words arrive (the model hears a pause before the session ends)', gem.turnB.translation.endsWith('world.'), gem.turnB.translation);
  check('gemini: silent filler is not forwarded (1.5 s of speech in a ~6 s session)', gem.turnA.metrics?.audioSec < 2, `audioSec=${gem.turnA.metrics?.audioSec}`);
  check('Delay 2 s (default): the listener holds the translation up to 2 s before playing', gem.playDelay >= 1700 && gem.playDelay <= 2500, `first sound played ${gem.playDelay} ms after it arrived`);
  await B.screenshot({ path: path.join(OUT, '3-listener-gemini.png') });
  await A.screenshot({ path: path.join(OUT, '4-speaker-gemini.png') });

  // ── The delay switch at the top: B picks Live, A follows and is told
  {
    const seg = B.locator('.top .delay-seg');
    const labels = await seg.locator('button').allInnerTexts();
    const models = await B.locator('.top .model-seg button').allInnerTexts();
    check('Two phones: the top bar has the model switch (Gemini · Eleven · DeepL, no Eleven Auto) and under it the delay switch (Live · 2 s · 4 s)', models.join('|') === 'Gemini|Eleven|DeepL' && labels.join('|') === 'Live|2 s|4 s', `${models.join(' | ')} / ${labels.join(' | ')}`);
    const labelsHu = await A.locator('.top .delay-seg button').allInnerTexts();
    check('The delay switch speaks Hungarian on the Hungarian phone (Élő · 2 mp · 4 mp)', labelsHu.join('|') === 'Élő|2 mp|4 mp', labelsHu.join(' | '));
    await seg.locator('button', { hasText: 'Live' }).click();
    const sA = await waitFor(A, (s) => s.delay === 0, 5000, 'A follows Live');
    check("Changing the delay on one phone changes it on the other, with a note", /^A partnered .*: Gemini · Élő$/.test(sA.toast?.text ?? ''), sA.toast?.text);
    const live = await runTurn('hello', { name: 'gemini live' });
    check('Delay Live: the listener plays the translation as soon as it arrives', live.playDelay !== null && live.playDelay < 500, `first sound played ${live.playDelay} ms after it arrived`);
    await A.locator('.top .delay-seg button', { hasText: '4 mp' }).click();
    await waitFor(B, (s) => s.delay === 4000, 5000, 'B follows 4 s');
    const slow = await runTurn('hello', { ms: 6500, name: 'gemini 4 s' });
    check('Delay 4 s: the listener holds the translation up to 4 s before playing', slow.playDelay >= 3600 && slow.playDelay <= 4600, `first sound played ${slow.playDelay} ms after it arrived`);
    await B.screenshot({ path: path.join(OUT, '3b-listener-delay-4s.png') });
    await A.evaluate(() => window.tolmacs.setDelay(2000));
    await waitFor(B, (s) => s.delay === 2000, 5000, 'B back to 2 s');
  }

  // ── Eleven Realtime Max (mock), switched from the top bar: tap Talk, tap Done, then it translates at once
  {
    await B.locator('.top .model-seg button', { hasText: /^Eleven$/ }).click();
    const sA = await waitFor(A, (s) => s.provider === 'eleven', 5000, 'A follows Eleven');
    check('Switching the model on one phone switches the other, with a note', /Eleven/.test(sA.toast?.text ?? ''), sA.toast?.text);
    check('Eleven has no delay switch (it speaks as soon as the speaker taps Done)', (await A.locator('.top .delay-seg').count()) === 0 && (await B.locator('.top .delay-seg').count()) === 0);
    const eStart = log.length;
    const el = await runTurn('Hello, where is the station?', { name: 'eleven', maxFinishMs: 4000 });
    const eLog = log.slice(eStart).join('\n');
    check('Eleven: voice tags such as [neutral] are left out of the captions on both phones', el.turnB.translation === 'Hello, where is the station?' && el.turnA.translation === 'Hello, where is the station?', `A "${el.turnA.translation}" / B "${el.turnB.translation}"`);
    check('Eleven: the turn is labelled Eleven Realtime Max on both phones', el.turnB.label === 'Eleven Realtime Max' && el.turnA.label === 'Eleven Realtime Max', `${el.turnA.label} / ${el.turnB.label}`);
    check('Eleven: the listener plays it as soon as it arrives', el.playDelay !== null && el.playDelay < 500, `first sound played ${el.playDelay} ms after it arrived`);
    check('Eleven: the time from Done to the first translated sound is measured', typeof el.turnA.metrics?.afterStopMs === 'number' && el.turnA.metrics.afterStopMs < 2500, JSON.stringify(el.turnA.metrics));
    check(
      'Eleven: a one-time key for Realtime Max, Hungarian → English, male voice (brian), manual turns (only Done ends the turn), told never to answer',
      /eleven secret mode=tap noanswer=true model=eleven_realtime_v1_max langs=hu>en voice=brian hint=hu turn=manual in=audio\/pcm@24000/.test(eLog),
      eLog.match(/eleven secret.*/)?.[0],
    );
    check('Eleven: the browser connects with the key as a WebSocket subprotocol', /eleven ws path=\/v1\/convai\/realtime protocol=realtime secret=ok/.test(eLog));
    check('Eleven: the microphone is sent at 24 kHz (2400 samples per 100 ms)', /eleven first append 2400 samples/.test(eLog), eLog.match(/eleven first append.*/)?.[0]);
    check('Eleven: Done sends the audio and asks for the translation straight away', /eleven commit after [\d.]+ s of audio[\s\S]*eleven response\.create/.test(eLog), eLog.match(/eleven commit.*/)?.[0]);
    await A.screenshot({ path: path.join(OUT, '4b-speaker-eleven.png') });
    await B.screenshot({ path: path.join(OUT, '4c-listener-eleven.png') });
    await A.evaluate(() => window.tolmacs.setProvider('gemini'));
    const sB = await waitFor(B, (s) => s.provider === 'gemini', 5000, 'B back to Gemini');
    check("Back on Gemini its delay is still 2 s", sB.delays.gemini === 2000 && (await B.locator('.top .delay-seg').count()) === 1, JSON.stringify(sB.delays));
  }

  // ── DeepL (mocks): Eleven's speech recognition writes it down, DeepL translates at Done, an Eleven voice says it
  {
    await B.locator('.top .model-seg button', { hasText: 'DeepL' }).click();
    await waitFor(A, (s) => s.provider === 'deepl', 5000, 'A follows DeepL');
    check('DeepL has no delay switch either (it says the turn once it is over)', (await A.locator('.top .delay-seg').count()) === 0);
    const dStart = log.length;
    const dl = await runTurn('Hello, where is the station?', { name: 'deepl', maxFinishMs: 4000 });
    const dLog = log.slice(dStart).join('\n');
    check('DeepL: the turn is labelled DeepL · Eleven v4', dl.turnB.label === 'DeepL · Eleven v4', dl.turnB.label);
    check("DeepL: the speaker's words are written down by Eleven (Hungarian)", dl.turnA.source === 'Szia, hol van az állomás?' && dl.turnB.source === 'Szia, hol van az állomás?', `"${dl.turnA.source}"`);
    check('DeepL: the browser gets a one-time speech-recognition token and streams 16 kHz audio to Scribe v3 Live, Hungarian, ending the turn itself', /scribe token max_session_duration_seconds=600/.test(dLog) && /scribe ws model=scribe_v3_live format=pcm_16000 commit=manual lang=hu token=ok/.test(dLog) && /scribe first chunk 1600 samples @16000/.test(dLog), dLog.match(/scribe ws.*/)?.[0]);
    check('DeepL: Done commits the turn, then DeepL translates Hungarian → English (US), with the conversation so far as context', /scribe commit after [\d.]+ s of audio[\s\S]*deepl src=HU tgt=EN-US model_type=prefer_quality_optimized context=yes text="Szia, hol van az állomás\?"/.test(dLog), dLog.match(/deepl src.*/)?.[0]);
    check('DeepL: Eleven v4 Turbo says it in English in a male voice (Brian), as 24 kHz PCM', /tts voice=nPczCjzI2devNBz1zQrb model=eleven_v4_turbo lang=en format=pcm_24000 text="Hello, where is the station\?"/.test(dLog), dLog.match(/tts voice.*/)?.[0]);
    check('DeepL: the listener hears all of it at once (1.2 s, odd-sized chunks put back together)', dl.turnB.hasAudio && Math.abs((dl.turnA.metrics?.audioSec ?? 0) - 1.2) < 0.05 && dl.playDelay !== null && dl.playDelay < 500, `audioSec=${dl.turnA.metrics?.audioSec} playDelay=${dl.playDelay}`);
    check('DeepL: the time from Done to the first translated sound is measured', typeof dl.turnA.metrics?.afterStopMs === 'number', JSON.stringify(dl.turnA.metrics));
    await A.screenshot({ path: path.join(OUT, '4d-speaker-deepl.png') });
    await A.evaluate(() => window.tolmacs.setProvider('gemini'));
    await waitFor(B, (s) => s.provider === 'gemini', 5000, 'B back to Gemini');
  }

  // ── Push-to-talk: hold the mic while talking, let go to finish
  {
    const before = (await state(B)).turns.length;
    const box = await A.locator('button.mic').boundingBox();
    await A.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await A.mouse.down();
    await sleep(3200);
    await A.mouse.up();
    const sB = await waitFor(B, (s) => s.turns.length > before && s.turns[s.turns.length - 1].status === 'done', 30000, 'push-to-talk turn');
    check('Hold to talk: the turn ends when the button is let go', Boolean(sB.turns[sB.turns.length - 1].translation), sB.turns[sB.turns.length - 1].translation);
  }

  // ── English ↔ Turkish (the main pair): A speaks English, B speaks Turkish and gets a Turkish interface
  {
    const C = await (await browser.newContext({ ...phone, locale: 'tr-TR' })).newPage();
    await C.goto(invite);
    await C.waitForSelector('text=Başla');
    const lang = await C.evaluate(() => window.tolmacs.state.settings.lang);
    check('A Turkish phone opens the invite in Turkish', lang === 'tr', `lang=${lang}`);
    await C.screenshot({ path: path.join(OUT, '0-lobby-turkish.png') });
    await C.context().close();
  }
  await A.evaluate(() => window.tolmacs.updateSettings({ lang: 'en' }));
  await B.evaluate(() => window.tolmacs.updateSettings({ lang: 'tr' }));
  await waitFor(A, (s) => s.partner?.lang === 'tr', 5000, 'A sees B speaks Turkish');
  await waitFor(B, (s) => s.partner?.lang === 'en', 5000, 'B sees A speaks English');
  const micTr = await B.locator('.mic-label').innerText();
  check('Turkish speaker gets a Turkish interface', micTr.includes('Konuşmak için dokun'), micTr);
  const logStart = log.length;
  async function fromB(label) {
    const before = (await state(A)).turns.length;
    await speakTurn(B, 3200);
    const sA = await waitFor(A, (s) => s.turns.length > before && ['done', 'error'].includes(s.turns[s.turns.length - 1].status), 30000, `${label} done on A`);
    const t = sA.turns[sA.turns.length - 1];
    check(`${label}: A receives the translation with audio`, t.status === 'done' && t.hasAudio === true, `"${t.translation}" ${t.label}`);
    return t;
  }
  await runTurn('hello', { name: 'EN→TR gemini' });
  await fromB('TR→EN gemini');
  await runTurn('Merhaba, istasyon nerede?', { name: 'EN→TR eleven', provider: 'eleven' });
  await fromB('TR→EN eleven');
  await runTurn('Merhaba, istasyon nerede?', { name: 'EN→TR deepl', provider: 'deepl' });
  await fromB('TR→EN deepl');
  await A.evaluate(() => window.tolmacs.setProvider('gemini'));
  await waitFor(B, (s) => s.provider === 'gemini', 5000, 'B back to Gemini');
  const trLog = log.slice(logStart).join('\n');
  check('EN→TR: Gemini is asked for Turkish, the English speaker sounds male (Charon)', /gemini token .*target=tr voice=Charon/.test(trLog));
  check('TR→EN: Gemini is asked for English, the Turkish speaker sounds female (Kore)', /gemini token .*target=en voice=Kore/.test(trLog));
  check('EN→TR: Eleven translates English into Turkish in a male voice (brian)', /eleven secret mode=tap .*langs=en>tr voice=brian hint=en /.test(trLog));
  check('TR→EN: Eleven translates Turkish into English in a female voice (sarah)', /eleven secret mode=tap .*langs=tr>en voice=sarah hint=tr /.test(trLog));
  check('EN→TR with DeepL: English → Turkish, said by the male voice (Brian) in Turkish', /deepl src=EN tgt=TR /.test(trLog) && /tts voice=nPczCjzI2devNBz1zQrb model=eleven_v4_turbo lang=tr /.test(trLog));
  check('TR→EN with DeepL: Turkish → English (US), said by the female voice (Sarah) in English', /deepl src=TR tgt=EN-US /.test(trLog) && /tts voice=EXAVITQu4vr4xnSDxMaL model=eleven_v4_turbo lang=en /.test(trLog));
  {
    // A voice change on one phone reaches the other
    await A.evaluate(() => window.tolmacs.setVoice('tr', 'male'));
    const sB = await waitFor(B, (s) => s.voices?.tr === 'male', 5000, 'B gets the voice change');
    check('A voice change syncs to the partner phone', sB.voices.tr === 'male');
    await B.evaluate(() => window.tolmacs.setVoice('tr', 'female'));
    await waitFor(A, (s) => s.voices?.tr === 'female', 5000, 'A gets the voice change back');
  }

  await sleep(800);
  await B.screenshot({ path: path.join(OUT, '5-listener-history.png') });
  await A.screenshot({ path: path.join(OUT, '6-speaker-history.png') });
  await A.locator('button[aria-label="Settings"]').click();
  await sleep(400);
  await A.screenshot({ path: path.join(OUT, '7-settings.png') });
  const settingsText = await A.locator('.sheet').innerText();
  check('Settings ask for no name and no access code', (await A.locator('.sheet input:not([type=checkbox])').count()) === 0, settingsText.match(/Name|Access code/)?.[0] ?? '');
  check('Settings no longer offer hands-free or auto-stop', !/Hands-free|Stop automatically/i.test(settingsText));
  check('Settings: Gemini, Eleven Realtime Max and DeepL (speech recognition → DeepL → voice), no Palabra; the delay is for Gemini', /Gemini/.test(settingsText) && /Eleven Realtime Max/.test(settingsText) && /scribe_v3_live → DeepL → eleven_v4_turbo/.test(settingsText) && /DeepL translates it when you tap Done/.test(settingsText) && !/Palabra|Qwen/.test(settingsText) && /Translation delay · Gemini/.test(settingsText), settingsText.match(/Translation delay[^\n]*/)?.[0]);
  check('Two phones: no Eleven Auto settings (it is one-phone only)', !/Patience|Speech recognition tuned to/.test(settingsText));
  await A.keyboard.press('Escape');

  // ── Hungarian ↔ Italian: B switches language from the conversation screen (language button)
  {
    await A.evaluate(() => window.tolmacs.updateSettings({ lang: 'hu' }));
    await B.locator('.lang-btn').click();
    await B.locator('.sheet .lang-grid').first().locator('[role=radio]', { hasText: 'Italiano' }).click();
    await B.keyboard.press('Escape');
    await waitFor(A, (s) => s.partner?.lang === 'it', 5000, 'A sees B speaks Italian');
    await waitFor(B, (s) => s.partner?.lang === 'hu', 5000, 'B sees A speaks Hungarian');
    const micIt = await B.locator('.mic-label').innerText();
    check('An Italian speaker gets an Italian interface', /Tocca per parlare/.test(micIt), micIt);
    const micHu = await A.locator('.mic-label').innerText();
    check('A Hungarian speaker gets a Hungarian interface', /Koppints a beszédhez/.test(micHu), micHu);
    const pill = (await A.locator('.who-pill').innerText()).replace(/\n/g, ' ');
    check("The partner's language is shown in the reader's language (Olasz)", /^Olasz/.test(pill), pill);
    const huStart = log.length;
    await runTurn('hello', { name: 'HU→IT gemini' });
    await runTurn('Ciao, dov’è la stazione?', { name: 'HU→IT eleven', provider: 'eleven' });
    await A.evaluate(() => window.tolmacs.setProvider('gemini'));
    await waitFor(B, (s) => s.provider === 'gemini', 5000, 'B back to Gemini');
    const before = (await state(A)).turns.length;
    await speakTurn(B, 3200);
    const sA = await waitFor(A, (s) => s.turns.length > before && ['done', 'error'].includes(s.turns[s.turns.length - 1].status), 30000, 'it→hu done on A');
    const t = sA.turns[sA.turns.length - 1];
    check('IT→HU: A receives the translation with audio', t.status === 'done' && t.srcLang === 'it' && t.tgtLang === 'hu' && t.hasAudio, `"${t.translation}"`);
    const huLog = log.slice(huStart).join('\n');
    check('HU→IT: Gemini is asked for Italian, the Hungarian speaker sounds male (Charon)', /gemini token .*target=it voice=Charon/.test(huLog));
    check('IT→HU: Gemini is asked for Hungarian, the Italian speaker sounds like themselves', /gemini token .*target=hu voice=mirror/.test(huLog));
    check('HU→IT: Eleven translates Hungarian into Italian in a male voice (brian)', /eleven secret mode=tap .*langs=hu>it voice=brian hint=hu /.test(huLog));
    await sleep(600);
    await B.screenshot({ path: path.join(OUT, '5b-italian-listener.png') });
    await A.screenshot({ path: path.join(OUT, '5c-hungarian-speaker.png') });

    await A.evaluate(() => window.tolmacs.updateSettings({ lang: 'en' }));
    await waitFor(B, (s) => s.partner?.lang === 'en', 5000, 'B sees A speaks English');
    await B.evaluate(() => window.tolmacs.updateSettings({ lang: 'tr' }));
    await waitFor(A, (s) => s.partner?.lang === 'tr', 5000, 'B back to Turkish');
  }

  // ── A model with no API key is hidden, and a remembered choice of it (or of the old Qwen / Palabra) falls back to one that works
  {
    const ctx = await browser.newContext(phone);
    await ctx.addInitScript(() => localStorage.setItem('tolmacs.model', JSON.stringify({ id: 'eleven', ts: Date.now() })));
    await ctx.route('**/api/config', async (route) => {
      const res = await route.fetch();
      const cfg = await res.json();
      cfg.providers.eleven = false;
      await route.fulfill({ response: res, json: cfg });
    });
    const D = await ctx.newPage();
    await D.goto(`http://127.0.0.1:${PORT}/?code=letmein`);
    await D.waitForSelector('button.btn-xl');
    await D.click('button.btn-xl');
    await D.waitForSelector('.top .delay-seg');
    const provider = await D.evaluate(() => window.tolmacs.state.provider);
    check('A remembered model without a key falls back to Gemini, and the switch hides it', provider === 'gemini' && (await D.locator('.top .model-seg').count()) === 0, provider);
    await D.screenshot({ path: path.join(OUT, '9-one-model.png') });
    await ctx.close();
    {
      const ctx3 = await browser.newContext(phone);
      await ctx3.addInitScript(() => localStorage.setItem('tolmacs.model', JSON.stringify({ id: 'deepl', ts: Date.now() })));
      await ctx3.route('**/api/config', async (route) => {
        const res = await route.fetch();
        const cfg = await res.json();
        cfg.providers.deepl = false;
        await route.fulfill({ response: res, json: cfg });
      });
      const F = await ctx3.newPage();
      await F.goto(`http://127.0.0.1:${PORT}/?code=letmein`);
      await F.waitForSelector('button.btn-xl');
      await F.click('button.btn-xl');
      await F.waitForSelector('.top .model-seg');
      const models = await F.locator('.top .model-seg button').allInnerTexts();
      const provider = await F.evaluate(() => window.tolmacs.state.provider);
      check('Without DEEPL_API_KEY a remembered DeepL choice falls back, and the switch leaves DeepL out', provider === 'gemini' && models.join('|') === 'Gemini|Eleven', `${provider} / ${models.join(' | ')}`);
      await ctx3.close();
    }
    for (const [key, old, what] of [['tolmacs.model', 'qwen', 'A remembered Qwen choice (no longer offered)'], ['tolmacs.model', 'palabra', 'A remembered Palabra choice (no longer offered)'], ['tolmacs.provider', 'gemini', 'A Gemini choice remembered before DeepL became the default']]) {
      const ctx2 = await browser.newContext(phone);
      await ctx2.addInitScript(([k, id]) => localStorage.setItem(k, JSON.stringify({ id, ts: Date.now() })), [key, old]);
      const E = await ctx2.newPage();
      await E.goto(`http://127.0.0.1:${PORT}/?code=letmein`);
      await E.waitForSelector('button.btn-xl');
      check(`${what} starts on DeepL now`, (await E.evaluate(() => window.tolmacs.state.provider)) === 'deepl');
      await ctx2.close();
    }
  }

  // ── AI practice partner: alone on a phone (English), a Turkish-speaking partner in a café
  {
    const ctx = await browser.newContext({ ...phone, locale: 'en-US' });
    const P = await ctx.newPage();
    P.on('pageerror', (e) => console.log('[P pageerror]', e.message));
    await P.goto(`http://127.0.0.1:${PORT}/?code=letmein`);
    await P.waitForSelector('button.btn-xl');
    await P.click('button.btn-xl');
    await P.waitForSelector('.practice-offer');
    await sleep(300);
    await P.screenshot({ path: path.join(OUT, '10-practice-offer.png') });
    const logStart = log.length;
    await P.locator('.chip', { hasText: 'Café' }).click();
    const s1 = await waitFor(P, (s) => s.practice && s.turns.some((t) => !t.mine && t.status === 'done'), 30000, 'practice partner greets');
    const greet = s1.turns.find((t) => !t.mine);
    const header = await P.locator('.who-pill').innerText();
    check('Practice partner (Turkish, female) greets first, translated to English with audio', s1.practice.lang === 'tr' && s1.practice.gender === 'female' && greet.hasAudio && Boolean(greet.translation), `"${greet.translation}" src "${greet.source}" audio=${greet.hasAudio} metrics=${JSON.stringify(greet.metrics)}`);
    check('Practice partner is shown by language, not by a name', /^Turkish/.test(header) && /AI/.test(header) && !/Elif/.test(header), header.replace(/\n/g, ' '));
    await waitFor(P, (s) => s.practice?.status === 'listening' && !s.playing, 15000, 'practice partner listening');
    await speakTurn(P, 3000);
    const s2 = await waitFor(P, (s) => s.turns.filter((t) => !t.mine && t.status === 'done').length >= 2, 40000, 'practice partner answers');
    const mine = s2.turns.find((t) => t.mine);
    check('My answer is translated into Turkish and I hear it', mine.status === 'done' && mine.hasAudio && Boolean(mine.translation), `"${mine.translation}" audio=${mine.hasAudio}`);
    const pLog = log.slice(logStart).join('\n');
    check('Practice partner hears my translated words', /gemini npc .*line=2 heard="[^"]+"/.test(pLog), (pLog.match(/gemini npc .*line=2.*/) ?? [''])[0]);
    check('Practice partner speaks Turkish with a female voice (Kore)', /gemini tts .*voice=Kore format=audio\/l16@24000/.test(pLog));
    check('Practice partner uses the fast model with minimal thinking', /gemini npc model=gemini-helium thinking=minimal/.test(pLog));
    check('Practice runs through DeepL (the default): the partner is written down in Turkish and translated into English', /scribe ws .*lang=tr /.test(pLog) && /deepl src=TR tgt=EN-US /.test(pLog) && /deepl src=EN tgt=TR /.test(pLog));
    check('Voices follow the speaker: the Turkish partner is female in English (Sarah), I am male in Turkish (Brian)', /tts voice=EXAVITQu4vr4xnSDxMaL .*lang=en /.test(pLog) && /tts voice=nPczCjzI2devNBz1zQrb .*lang=tr /.test(pLog));
    await sleep(600);
    await P.screenshot({ path: path.join(OUT, '11-practice.png') });
    await P.locator('button[aria-label="End practice"]').click();
    const s3 = await state(P);
    check('Ending practice clears it and shows the invite again', !s3.practice && s3.turns.length === 0 && (await P.locator('.invite-card').count()) === 1);
    await ctx.close();
  }

  // ── One phone: two people share this phone and take turns (English ↔ Turkish)
  {
    const ctx = await browser.newContext({ ...phone, locale: 'en-US' });
    const S = await ctx.newPage();
    S.on('pageerror', (e) => console.log('[S pageerror]', e.message));
    await S.goto(`http://127.0.0.1:${PORT}/?code=letmein`);
    await S.waitForSelector('button.btn-xl');
    await S.locator('[aria-label="Phones"] button', { hasText: 'One phone' }).click();
    await pickLang(S, 'English', 0);
    await pickLang(S, 'Türkçe', 1);
    await sleep(200);
    await S.screenshot({ path: path.join(OUT, '12-one-phone-lobby.png') });
    await S.click('button.btn-xl');
    await S.waitForSelector('.who-toggle');
    const solo = () => S.evaluate(() => {
      const c = window.tolmacs;
      const t = c.state.turns[c.state.turns.length - 1];
      return { side: c.state.soloSide, mic: c.state.mic, playing: c.player.playing, turn: t, turns: c.state.turns, room: c.room, link: c.state.link, label: document.querySelector('.mic-label')?.textContent ?? '' };
    });
    const s0 = await solo();
    check('One phone: no link to another phone is started', s0.room === null, `link=${s0.link}`);
    check('One phone starts on DeepL', (await S.evaluate(() => window.tolmacs.state.provider)) === 'deepl');
    {
      const topText = await S.locator('.top').innerText();
      const middle = (await S.locator('.stage').innerText()).trim();
      check('One phone: the top bar holds only the language pair (the model is picked in Settings), and the middle is empty', (await S.locator('.top .model-seg').count()) === 0 && (await S.locator('.top .pair-btn').count()) === 1 && middle === '', `top="${topText.replace(/\n/g, ' ')}" middle="${middle.slice(0, 80)}"`);
      await S.screenshot({ path: path.join(OUT, '12b-one-phone-empty.png') });
    }
    // One phone: the model is picked in Settings → Translation.
    async function soloModel(name) {
      await S.locator('button[aria-label="Settings"]').click();
      await S.locator('.sheet [aria-label="Translation model"] button', { hasText: name }).click();
      await S.keyboard.press('Escape');
      await S.waitForSelector('.sheet', { state: 'detached' });
    }
    // The first turns check Gemini's streaming (sound arrives while you talk and is held back).
    await soloModel('Gemini');
    check('One phone: the English side speaks first, hint in English', s0.side === 'me' && /speak English/.test(s0.label), s0.label);

    // A turn on the shared phone: tap, speak, tap. Translated sound must wait until the mic is off.
    async function soloTurn(ms) {
      const n = (await solo()).turns.length;
      const box = await S.locator('button.mic').boundingBox();
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await S.mouse.click(x, y);
      let audioWhileTalking = false;
      let playedWhileTalking = false;
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        const r = await solo();
        if (r.mic === 'live' && r.turn?.hasAudio) {
          audioWhileTalking = true;
          if (r.playing) playedWhileTalking = true;
        }
        await sleep(120);
      }
      await S.mouse.click(x, y);
      let playedAfter = false;
      const t1 = Date.now();
      while (Date.now() - t1 < 4000 && !playedAfter) {
        playedAfter = (await solo()).playing;
        await sleep(100);
      }
      const t2 = Date.now();
      let r = await solo();
      while (Date.now() - t2 < 20000 && !(r.turns.length > n && r.mic === 'idle' && ['done', 'error'].includes(r.turn.status))) {
        await sleep(200);
        r = await solo();
      }
      return { ...r, audioWhileTalking, playedWhileTalking, playedAfter };
    }

    check('One phone: no delay switch (the translation plays when the speaker taps Done)', (await S.locator('.delay-seg').count()) === 0);
    const logStart = log.length;
    const r1 = await soloTurn(3200);
    check('One phone: English → Turkish, translated and written in the chat', r1.turn.status === 'done' && r1.turn.side === 'me' && r1.turn.srcLang === 'en' && r1.turn.tgtLang === 'tr' && Boolean(r1.turn.translation) && r1.turn.hasAudio, `"${r1.turn.translation}" src "${r1.turn.source}"`);
    check('One phone: the translation is held while the speaker talks, then said out loud', r1.audioWhileTalking && !r1.playedWhileTalking && r1.playedAfter, `audioWhileTalking=${r1.audioWhileTalking} playedWhileTalking=${r1.playedWhileTalking} playedAfter=${r1.playedAfter}`);
    check('One phone: after the English turn it switches to the Turkish side (hint in Turkish)', r1.side === 'other' && /Türkçe konuş/.test(r1.label), `side=${r1.side} label=${r1.label}`);
    await sleep(500);
    await S.screenshot({ path: path.join(OUT, '13-one-phone.png') });

    const r2 = await soloTurn(3200);
    check('One phone: Turkish → English, then back to the English side', r2.turn.status === 'done' && r2.turn.side === 'other' && r2.turn.srcLang === 'tr' && r2.turn.tgtLang === 'en' && r2.turn.hasAudio && r2.side === 'me', `"${r2.turn.translation}" side=${r2.side}`);
    const sLog = log.slice(logStart).join('\n');
    check('One phone: the English speaker sounds male in Turkish (Charon), the Turkish speaker female in English (Kore)', /gemini token .*target=tr voice=Charon/.test(sLog) && /gemini token .*target=en voice=Kore/.test(sLog));

    {
      await S.locator('button[aria-label="Settings"]').click();
      const seg = S.locator('.sheet [aria-label="Translation model"]');
      const soloModels = await seg.locator('button').allInnerTexts();
      const box = await seg.boundingBox();
      const heads = (await S.locator('.sheet h3').allInnerTexts()).map((h) => h.toLowerCase());
      check('One phone: Settings offers Gemini · Eleven · Eleven Auto · DeepL, on one line, right after the languages', soloModels.join('|') === 'Gemini|Eleven|Eleven Auto|DeepL' && box.height < 50 && box.x + box.width <= 390 && heads.indexOf('translation') === heads.indexOf('languages') + 1, `${soloModels.join(' | ')} h=${Math.round(box.height)} / ${heads.join(', ')}`);
      await S.screenshot({ path: path.join(OUT, '15b-one-phone-settings-model.png') });
      await S.keyboard.press('Escape');
    }
    await soloModel(/^Eleven$/);
    const pStart = log.length;
    const r3 = await soloTurn(3200);
    check(
      'One phone with Eleven (tap): English → Turkish in a male voice, said after Done',
      r3.turn.status === 'done' && r3.turn.hasAudio && r3.turn.translation === 'Merhaba, istasyon nerede?' && r3.playedAfter && /eleven secret mode=tap .*langs=en>tr voice=brian/.test(log.slice(pStart).join('\n')),
      `"${r3.turn.translation}" label=${r3.turn.label} metrics=${JSON.stringify(r3.turn.metrics)}`,
    );
    await sleep(400);
    await S.screenshot({ path: path.join(OUT, '13b-one-phone-eleven.png') });

    await soloModel('DeepL');
    const dsStart = log.length;
    const r5 = await soloTurn(3200);
    const dsLog = log.slice(dsStart).join('\n');
    check(
      'One phone with DeepL (the toggle has flipped to the Turkish speaker): Turkish → English, said after Done in the female voice',
      r5.turn.status === 'done' && r5.turn.hasAudio && r5.turn.source === 'Merhaba, istasyon nerede?' && r5.turn.translation === 'Hello, where is the station?' && r5.playedAfter && !r5.playedWhileTalking && /scribe ws .*lang=tr /.test(dsLog) && /deepl src=TR tgt=EN-US /.test(dsLog) && /tts voice=EXAVITQu4vr4xnSDxMaL .*lang=en /.test(dsLog),
      `"${r5.turn.translation}" label=${r5.turn.label} metrics=${JSON.stringify(r5.turn.metrics)}`,
    );
    await sleep(400);
    await S.screenshot({ path: path.join(OUT, '13c-one-phone-deepl.png') });

    // ── Eleven Auto: tap Start once, then just talk; the model decides when each person has finished
    {
      await S.locator('.who-btn.me').click();
      await soloModel('Eleven Auto');
      await S.waitForSelector('.top .turn-seg');
      const patience = await S.locator('.top .turn-seg button').allInnerTexts();
      check('Eleven Auto: at the top, its patience (Eager · Normal · Patient), Normal picked', patience.join('|') === 'Eager|Normal|Patient' && (await S.locator('.top .turn-seg button[aria-checked="true"]').innerText()) === 'Normal', patience.join(' | '));
      const idle = await S.locator('.mic-label').innerText();
      check('Eleven Auto: the button says Start, then just talk', /Tap Start, then just talk/.test(idle), idle);
      await S.screenshot({ path: path.join(OUT, '17-eleven-auto-idle.png') });
      const aStart = log.length;
      const n0 = (await state(S)).turns.length;
      await S.locator('button.mic').click();
      await waitFor(S, (s) => ['listening', 'hearing', 'translating'].includes(s.auto), 10000, 'Eleven Auto listening');
      check('Eleven Auto: the person picker is locked (the model works out who speaks)', await S.locator('.who-btn.me').isDisabled());
      const autoDone = (s) => s.turns.slice(n0).filter((t) => t.provider === 'eleven-auto' && t.status === 'done');
      const sa = await waitFor(S, (s) => autoDone(s).length >= 2, 30000, 'two Eleven Auto turns');
      await S.screenshot({ path: path.join(OUT, '18-eleven-auto-running.png') });
      const [t1, t2] = autoDone(sa);
      const aLog = log.slice(aStart).join('\n');
      check('Eleven Auto: one session for both people (English ⇄ Turkish), female voice, hands-free (the model answers by itself)', /eleven secret mode=auto noanswer=true .*langs=en>tr voice=sarah hint=en turn=semantic_vad\/medium\/create=true/.test(aLog), aLog.match(/eleven secret.*/)?.[0]);
      check('Eleven Auto: nobody taps — the first person (English) is translated into Turkish', t1.side === 'me' && t1.srcLang === 'en' && t1.tgtLang === 'tr' && t1.source === 'Hello, where is the station?' && t1.translation === 'Merhaba, istasyon nerede?' && t1.hasAudio, JSON.stringify({ side: t1.side, src: t1.source, tr: t1.translation }));
      check('Eleven Auto: the reply in Turkish is recognised as the other person and translated into English', t2.side === 'other' && t2.srcLang === 'tr' && t2.tgtLang === 'en' && t2.translation === 'Hello, where is the station?' && t2.hasAudio, JSON.stringify({ side: t2.side, src: t2.source, tr: t2.translation }));
      check('Eleven Auto: the wait after the speaker stops is measured', typeof t1.metrics?.afterStopMs === 'number', JSON.stringify(t1.metrics));
      check('Eleven Auto: on Normal the model waits for a short pause (~0.6 s) before it translates', /eleven auto turn 1 heard=en after (\d+) ms quiet/.test(aLog) && Number(aLog.match(/eleven auto turn 1 heard=en after (\d+) ms/)[1]) >= 600, aLog.match(/eleven auto turn 1.*/)?.[0]);

      // Patient: the session restarts at once with the new setting
      const pStart2 = log.length;
      await S.locator('.top .turn-seg button', { hasText: 'Patient' }).click();
      const t0 = Date.now();
      while (Date.now() - t0 < 8000 && !/eleven secret mode=auto .*semantic_vad\/low\/create=true/.test(log.slice(pStart2).join('\n'))) await sleep(200);
      const sp = await waitFor(S, (s) => ['listening', 'hearing', 'translating'].includes(s.auto), 10000, 'Eleven Auto listening again');
      check('Eleven Auto: picking Patient reconnects with the patient setting', sp.autoSettings.eagerness === 'low' && /eleven secret mode=auto .*semantic_vad\/low\/create=true/.test(log.slice(pStart2).join('\n')), log.slice(pStart2).join('\n').match(/eleven secret.*/)?.[0]);
      const t3 = Date.now();
      while (Date.now() - t3 < 15000 && !/eleven auto turn 1 heard/.test(log.slice(pStart2).join('\n'))) await sleep(200);
      const waited = Number(log.slice(pStart2).join('\n').match(/eleven auto turn 1 heard=en after (\d+) ms/)?.[1] ?? 0);
      check('Eleven Auto: on Patient it waits longer (~1.2 s) before it decides the turn is over', waited >= 1200, `${waited} ms`);

      // Settings → Eleven Auto
      await S.locator('button[aria-label="Settings"]').click();
      await sleep(400);
      const autoText = await S.locator('.sheet').innerText();
      check('One phone settings: Eleven Auto has its own group (patience, voice, recognition), no pause setting (Eleven has none)', /Patience/.test(autoText) && /Eager/.test(autoText) && /Patient/.test(autoText) && /Speech recognition tuned to/.test(autoText) && !/By a pause|Pause that ends/.test(autoText), autoText.match(/Patience[\s\S]{0,200}/)?.[0]?.replace(/\n/g, ' | '));
      await S.locator('.sheet .auto-group').scrollIntoViewIfNeeded();
      await S.screenshot({ path: path.join(OUT, '19-eleven-auto-settings.png') });
      const pStart3 = log.length;
      await S.locator('.sheet .auto-group button', { hasText: 'Eager' }).click();
      await S.keyboard.press('Escape');
      const t4 = Date.now();
      while (Date.now() - t4 < 8000 && !/eleven secret mode=auto .*semantic_vad\/high/.test(log.slice(pStart3).join('\n'))) await sleep(200);
      const eagerOn = await S.locator('.top .turn-seg button[aria-checked="true"]').innerText();
      check('Eleven Auto: Eager in Settings reconnects eagerly, and the top switch follows', eagerOn === 'Eager' && /eleven secret mode=auto .*turn=semantic_vad\/high\/create=true/.test(log.slice(pStart3).join('\n')), `${eagerOn} / ${log.slice(pStart3).join('\n').match(/eleven secret.*/)?.[0]}`);
      await S.evaluate(() => window.tolmacs.setAuto({ eagerness: 'medium' }));

      // Stop
      await sleep(800);
      await waitFor(S, (s) => s.autoSettings.eagerness === 'medium' && ['listening', 'hearing', 'translating'].includes(s.auto), 10000, 'Eleven Auto back on Normal');
      await sleep(500);
      const closedBefore = log.filter((l) => /eleven ws closed/.test(l)).length;
      await S.locator('button.mic').click();
      const so = await waitFor(S, (s) => s.auto === 'off' && s.mic === 'idle', 5000, 'Eleven Auto stopped');
      await sleep(300);
      check('Eleven Auto: Stop ends the session (the button says Start again)', so.auto === 'off' && log.filter((l) => /eleven ws closed/.test(l)).length > closedBefore && /Tap Start/.test(await S.locator('.mic-label').innerText()));
      await soloModel('Gemini');
      check('Back on Gemini the person picker works again', !(await S.locator('.who-btn.me').isDisabled()));
    }

    await S.locator('.who-btn.me').click();
    check('One phone: the toggle can be set by hand', (await solo()).side === 'me');
    await sleep(1500);
    await S.screenshot({ path: path.join(OUT, '14-one-phone-history.png') });

    // Any two languages, picked and swapped from the screen
    await S.locator('.pair-btn').click();
    await pickLang(S, 'Magyar', 0);
    await pickLang(S, 'Italiano', 1);
    let st = await S.evaluate(() => window.tolmacs.state.settings);
    check('One phone: any two languages can be picked (Magyar ⇄ Italiano)', st.lang === 'hu' && st.practiceLang === 'it', `${st.lang} ⇄ ${st.practiceLang}`);
    await pickLang(S, 'Italiano', 0);
    st = await S.evaluate(() => window.tolmacs.state.settings);
    check("Picking the other side's language swaps the two", st.lang === 'it' && st.practiceLang === 'hu', `${st.lang} ⇄ ${st.practiceLang}`);
    await S.locator('.swap-btn').click();
    st = await S.evaluate(() => window.tolmacs.state.settings);
    check('The Swap button swaps them back', st.lang === 'hu' && st.practiceLang === 'it', `${st.lang} ⇄ ${st.practiceLang}`);
    await sleep(200);
    await S.screenshot({ path: path.join(OUT, '15-one-phone-languages.png') });
    await S.keyboard.press('Escape');
    await S.locator('.who-btn.me').click();
    const huHint = (await solo()).label;
    check('One phone: the Hungarian side gets its hint in Hungarian', /beszélj magyar nyelven/.test(huHint), huHint);
    const gStart = log.length;
    const r4 = await soloTurn(3200);
    check('One phone: Hungarian → Italian, then the Italian side (hint in Italian)', r4.turn.status === 'done' && r4.turn.srcLang === 'hu' && r4.turn.tgtLang === 'it' && r4.turn.hasAudio && r4.side === 'other' && /parla in italiano/.test(r4.label), `"${r4.turn.translation}" label=${r4.label}`);
    check('One phone: the Hungarian speaker sounds male in Italian (Charon)', /gemini token .*target=it voice=Charon/.test(log.slice(gStart).join('\n')));
    await sleep(800);
    await S.screenshot({ path: path.join(OUT, '16-one-phone-hu-it.png') });

    await S.evaluate(() => window.tolmacs.setMode('two'));
    await S.waitForSelector('.who-pill');
    const back = await S.evaluate(() => ({ room: Boolean(window.tolmacs.room), mode: window.tolmacs.state.settings.mode }));
    check('Switching back to two phones starts the link again', back.room && back.mode === 'two');
    await ctx.close();
  }

  // ── Wide screen layout
  await A.setViewportSize({ width: 1200, height: 800 });
  await sleep(300);
  await A.screenshot({ path: path.join(OUT, '8-desktop.png') });
} catch (err) {
  check('Unexpected error', false, err.stack || String(err));
  await A.screenshot({ path: path.join(OUT, 'fail-A.png') }).catch(() => {});
  await B.screenshot({ path: path.join(OUT, 'fail-B.png') }).catch(() => {});
} finally {
  console.log('\n--- mock provider log ---\n' + log.join('\n'));
  await browser.close();
  await vite.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
