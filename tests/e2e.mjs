// End-to-end test: two "phones" (Chromium contexts) join one room, link up over WebRTC
// (PeerJS cloud signalling), and talk through every provider adapter against local mocks.
//   node tests/e2e.mjs [screenshotDir]
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { startGemini, startQwen, startPalabra, log } from './mock-providers.mjs';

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
  QWEN_API_KEY: 'mock',
  QWEN_REALTIME_URL: 'ws://127.0.0.1:7102/api-ws/v1/realtime',
  QWEN_TOKEN_URL: 'http://127.0.0.1:7102/api/v1/tokens',
  PALABRA_API_KEY: 'mock',
  PALABRA_API_URL: 'http://127.0.0.1:7103',
  PALABRA_STREAM_BASE: 'ws://127.0.0.1:7103',
};
Object.assign(process.env, env);

await startGemini(7101);
const qwenDirect = await startQwen(7102);
await startPalabra(7103);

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
  return { phase: s.phase, link: s.link, partnerOnline: s.partnerOnline, provider: s.provider, mic: s.mic, micError: s.micError, turns: s.turns, partner: s.partner, toast: s.toast, config: s.config, practice: s.practice, voices: s.settings.speakerVoices };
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
  check('Server reports all three providers configured', sA0.config.providers.gemini && sA0.config.providers.qwen && sA0.config.providers.palabra);
  await pickLang(A, 'Magyar');
  await A.fill('#name', 'Gergely');
  const startHu = await A.locator('button.btn-xl').innerText();
  check('Picking Magyar turns the interface Hungarian', /Indítás · Magyar/.test(startHu), startHu);
  await A.screenshot({ path: path.join(OUT, '1-lobby.png') });
  await A.click('button.btn-xl');
  await waitFor(A, (s) => s.phase === 'live' && s.link === 'waiting', 20000, 'A waiting');
  check('A is live and waiting for a partner', true);
  await A.screenshot({ path: path.join(OUT, '2-waiting-invite.png') });

  // ── Phone B without the code is blocked, then uses the invite link
  const invite = await A.evaluate(() => window.tolmacs.inviteUrl());
  check('Invite link carries room + access code', invite.includes('/r/') && invite.includes('code=letmein'), invite);
  await B.goto(invite);
  await B.waitForSelector('text=Start');
  await pickLang(B, 'English');
  await B.fill('#name', 'Anna');
  await B.click('button.btn-xl');
  await waitFor(A, (s) => s.partnerOnline, 30000, 'A sees partner');
  await waitFor(B, (s) => s.partnerOnline, 30000, 'B sees partner');
  const sA1 = await state(A);
  check('Phones linked over WebRTC', sA1.link === 'connected' && sA1.partner?.name === 'Anna', `A partner=${sA1.partner?.name} lang=${sA1.partner?.lang}`);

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

  async function runProvider(id, expectText, opts = {}) {
    await A.evaluate((id) => window.tolmacs.setProvider(id), id);
    await waitFor(B, (s) => s.provider === id, 5000, `B synced provider ${id}`);
    const before = (await state(B)).turns.length;
    await watchPlayback(B);
    await speakTurn(A, opts.ms ?? 3200);
    const stoppedAt = Date.now();
    const sB = await waitFor(B, (s) => s.turns.length > before && ['done', 'error'].includes(s.turns[s.turns.length - 1].status), 30000, `${id} turn done on B`);
    const turnB = sB.turns[sB.turns.length - 1];
    const sA = await waitFor(A, (s) => s.mic === 'idle', 15000, 'A idle');
    const finishMs = Date.now() - stoppedAt;
    const turnA = sA.turns[sA.turns.length - 1];
    if (opts.maxFinishMs) check(`${id}: turn closes soon after the speaker stops (${finishMs} ms)`, finishMs < opts.maxFinishMs, `limit ${opts.maxFinishMs} ms`);
    const ok = turnB.status === 'done' && turnB.translation.includes(expectText) && (opts.textOnly ? turnB.phoneVoice : turnB.hasAudio);
    check(
      `${id}: A speaks → B receives translation ${opts.textOnly ? '(text + phone voice)' : '+ audio'}`,
      ok,
      `B: "${turnB.translation}" / src "${turnB.source}" audio=${turnB.hasAudio} phoneVoice=${turnB.phoneVoice} label=${turnB.label} metrics=${JSON.stringify(turnA.metrics)} err=${turnB.error ?? turnA.error ?? ''}`,
    );
    return { turnA, turnB, playDelay: await readPlayback(B) };
  }

  // ── Connection test mode (no AI): audio relay only
  await runProvider('echo', 'test audio', { ms: 2000 });

  // ── Gemini (mock) — HU speaker → EN listener. The mock streams silent filler until the session
  // closes, like the real model, so the turn must end on content, not on the 12 s safety limit.
  const gem = await runProvider('gemini', 'hello', { maxFinishMs: 4500 });
  check('gemini: the last words arrive (the model hears a pause before the session ends)', gem.turnB.translation.endsWith('world.'), gem.turnB.translation);
  check('gemini: silent filler is not forwarded (1.5 s of speech in a ~6 s session)', gem.turnA.metrics?.audioSec < 2, `audioSec=${gem.turnA.metrics?.audioSec}`);
  check('gemini: the listener gathers ~1.5 s of its bursts before playing (smooth)', gem.playDelay >= 1200 && gem.playDelay <= 2200, `first sound played ${gem.playDelay} ms after it arrived`);
  await B.screenshot({ path: path.join(OUT, '3-listener-gemini.png') });
  await A.screenshot({ path: path.join(OUT, '4-speaker-gemini.png') });

  // ── Palabra (mock): hu→en is not Delta2 → standard
  const pal = await runProvider('palabra', 'Hi, how are you?');
  check('Palabra picks the standard model for Hungarian', pal.turnB.label === 'Palabra · Standard', pal.turnB.label);
  check('Palabra plays live on the listener phone (no smoothing)', pal.playDelay !== null && pal.playDelay < 500, `first sound played ${pal.playDelay} ms after it arrived`);

  // ── Qwen direct (temp key) HU→EN with audio
  await runProvider('qwen', 'Good day.');

  // ── Qwen, other direction EN→HU: text-only target, phone voice on A
  {
    await B.evaluate(() => window.tolmacs.setProvider('qwen'));
    await waitFor(A, (s) => s.provider === 'qwen', 5000, 'A synced qwen');
    const before = (await state(A)).turns.length;
    await speakTurn(B, 3200);
    const sA = await waitFor(A, (s) => s.turns.length > before && ['done', 'error'].includes(s.turns[s.turns.length - 1].status), 30000, 'qwen en→hu done on A');
    const t = sA.turns[sA.turns.length - 1];
    check('qwen EN→HU (text-only target) → A gets text read by the phone voice', t.translation.includes('Jó napot') && t.phoneVoice === true, `A: "${t.translation}" phoneVoice=${t.phoneVoice} label=${t.label}`);
  }

  // ── Qwen via the /api/qwen WebSocket proxy (direct handshake rejected)
  await new Promise((r) => qwenDirect.close(r));
  for (const c of [...(qwenDirect.connections ?? [])]) c.destroy?.();
  await startQwen(7102, { rejectDirect: true });
  await A.evaluate(() => localStorage.removeItem('tolmacs.qwenDirect'));
  await runProvider('qwen', 'Good day.');
  check('Qwen fell back to the server proxy', log.some((l) => l.includes('qwen ws') && l.includes('via=proxy')));

  // ── Push-to-talk: hold the mic while talking, let go to finish
  {
    await A.evaluate(() => window.tolmacs.setProvider('gemini'));
    await waitFor(B, (s) => s.provider === 'gemini', 5000, 'B synced');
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
  await runProvider('gemini', 'hello');
  await runProvider('qwen', 'Good day.');
  await runProvider('palabra', 'Hi, how are you?');
  {
    // Turkish → English from B
    await B.evaluate(() => window.tolmacs.setProvider('palabra'));
    await waitFor(A, (s) => s.provider === 'palabra', 5000, 'A synced palabra');
    const before = (await state(A)).turns.length;
    await speakTurn(B, 3200);
    const sA = await waitFor(A, (s) => s.turns.length > before && ['done', 'error'].includes(s.turns[s.turns.length - 1].status), 30000, 'palabra tr→en done on A');
    check('TR→EN: A receives the translation with audio', sA.turns[sA.turns.length - 1].hasAudio === true, sA.turns[sA.turns.length - 1].label);
  }
  const trLog = log.slice(logStart).join('\n');
  check('EN→TR: Gemini is asked for Turkish', /gemini token .*target=tr/.test(trLog));
  check('EN→TR: Qwen answers in Turkish speech (no phone-voice fallback)', /qwen session.update lang=tr modalities=text,audio/.test(trLog));
  check('EN→TR: Palabra uses its standard model (Delta2 has no Turkish)', /palabra set_task src=en tgt=tr model=standard/.test(trLog));
  check('TR→EN: Palabra source tr → target en-us', /palabra set_task src=tr tgt=en-us model=standard/.test(trLog));
  check('Voices: the English speaker sounds male in Turkish on Gemini (Charon)', /gemini token .*target=tr voice=Charon/.test(trLog));
  check('Voices: the English speaker sounds male in Turkish on Qwen (Harvey)', /qwen session.update lang=tr .*clone=false voice=Harvey/.test(trLog));
  check('Voices: the English speaker sounds male in Turkish on Palabra (default_low)', /palabra set_task src=en tgt=tr .*voice=default_low/.test(trLog));
  check('Voices: the Turkish speaker sounds female in English on Palabra (default_high)', /palabra set_task src=tr tgt=en-us .*voice=default_high/.test(trLog));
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
  check('Settings no longer offer hands-free or auto-stop', !/Hands-free|Stop automatically/i.test(settingsText));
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
    check("The partner's language is shown in the reader's language (Olasz)", /Anna.*Olasz/.test(pill), pill);
    const huStart = log.length;
    await runProvider('gemini', 'hello');
    await runProvider('palabra', 'Hi, how are you?');
    await B.evaluate(() => window.tolmacs.setProvider('gemini'));
    await waitFor(A, (s) => s.provider === 'gemini', 5000, 'A synced gemini');
    const before = (await state(A)).turns.length;
    await speakTurn(B, 3200);
    const sA = await waitFor(A, (s) => s.turns.length > before && ['done', 'error'].includes(s.turns[s.turns.length - 1].status), 30000, 'it→hu done on A');
    const t = sA.turns[sA.turns.length - 1];
    check('IT→HU: A receives the translation with audio', t.status === 'done' && t.srcLang === 'it' && t.tgtLang === 'hu' && t.hasAudio, `"${t.translation}"`);
    const huLog = log.slice(huStart).join('\n');
    check('HU→IT: Gemini is asked for Italian, the Hungarian speaker sounds male (Charon)', /gemini token .*target=it voice=Charon/.test(huLog));
    check('IT→HU: Gemini is asked for Hungarian, the Italian speaker sounds like themselves', /gemini token .*target=hu voice=mirror/.test(huLog));
    check('HU→IT: Palabra uses its standard model (Delta2 has no Hungarian)', /palabra set_task src=hu tgt=it model=standard/.test(huLog));
    await sleep(600);
    await B.screenshot({ path: path.join(OUT, '5b-italian-listener.png') });
    await A.screenshot({ path: path.join(OUT, '5c-hungarian-speaker.png') });

    // English → Italian: both are Delta2 languages
    await A.evaluate(() => window.tolmacs.updateSettings({ lang: 'en' }));
    await waitFor(B, (s) => s.partner?.lang === 'en', 5000, 'B sees A speaks English');
    const enStart = log.length;
    await runProvider('palabra', 'Hi, how are you?');
    check('EN→IT: Palabra uses its newest model (Delta2)', /palabra set_task src=en tgt=it model=delta2/.test(log.slice(enStart).join('\n')));
    await B.evaluate(() => window.tolmacs.updateSettings({ lang: 'tr' }));
    await waitFor(A, (s) => s.partner?.lang === 'tr', 5000, 'B back to Turkish');
  }

  // ── A model with no API key is hidden, and a remembered choice of it falls back to one that works
  {
    const ctx = await browser.newContext(phone);
    await ctx.addInitScript(() => localStorage.setItem('tolmacs.provider', JSON.stringify({ id: 'qwen', ts: Date.now() })));
    await ctx.route('**/api/config', async (route) => {
      const res = await route.fetch();
      const cfg = await res.json();
      cfg.providers.qwen = false;
      await route.fulfill({ response: res, json: cfg });
    });
    const D = await ctx.newPage();
    await D.goto(`http://127.0.0.1:${PORT}/?code=letmein`);
    await D.waitForSelector('button.btn-xl');
    await D.click('button.btn-xl');
    await D.waitForSelector('[aria-label="Translation model"]');
    const models = await D.locator('[aria-label="Translation model"] button').allInnerTexts();
    const provider = await D.evaluate(() => window.tolmacs.state.provider);
    check('Model without a key is hidden from the switch', models.length === 2 && !models.some((m) => /qwen/i.test(m)), models.join(' | '));
    check('A remembered keyless model falls back to a working one', provider === 'gemini', provider);
    await D.screenshot({ path: path.join(OUT, '9-two-models.png') });
    await ctx.close();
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
    check('Voices follow the speaker: the Turkish partner is female in English (Kore), I am male in Turkish (Charon)', /gemini token .*target=en voice=Kore/.test(pLog) && /gemini token .*target=tr voice=Charon/.test(pLog));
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

    await S.evaluate(() => window.tolmacs.setProvider('gemini'));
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

    await S.evaluate(() => window.tolmacs.setProvider('palabra'));
    const pStart = log.length;
    const r3 = await soloTurn(3200);
    check('One phone with Palabra: English → Turkish in a male voice', r3.turn.status === 'done' && r3.turn.hasAudio && /palabra set_task src=en tgt=tr .*voice=default_low/.test(log.slice(pStart).join('\n')), `"${r3.turn.translation}" label=${r3.turn.label}`);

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
    await S.evaluate(() => window.tolmacs.setProvider('gemini'));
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
