// End-to-end test: two "phones" (Chromium contexts) join one room, link up over WebRTC
// (PeerJS cloud signalling), and talk through Gemini and Palabra (local mocks) with each translation delay.
//   node tests/e2e.mjs [screenshotDir]
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { startGemini, startPalabra, log } from './mock-providers.mjs';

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
  PALABRA_API_KEY: 'mock',
  PALABRA_API_URL: 'http://127.0.0.1:7103',
  PALABRA_STREAM_BASE: 'ws://127.0.0.1:7103',
};
Object.assign(process.env, env);

await startGemini(7101);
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
  return { phase: s.phase, link: s.link, partnerOnline: s.partnerOnline, provider: s.provider, delays: s.delays, delay: s.delays[s.provider === 'palabra' ? 'palabra' : 'gemini'], mic: s.mic, micError: s.micError, turns: s.turns, partner: s.partner, toast: s.toast, config: s.config, practice: s.practice, voices: s.settings.speakerVoices };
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
  check('Server reports Gemini and Palabra configured', sA0.config.providers.gemini && sA0.config.providers.palabra && Object.keys(sA0.config.providers).join() === 'gemini,palabra', JSON.stringify(sA0.config.providers));
  check('Delays start at 2 s for Gemini and Live for Palabra', sA0.delays.gemini === 2000 && sA0.delays.palabra === 0, JSON.stringify(sA0.delays));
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
    check('While test mode is on the model switch shows Test; picking Gemini leaves it on both phones', models.join('|') === 'Gemini|Palabra|Teszt' && (await state(A)).provider === 'gemini', models.join(' | '));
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
    check('The top bar has the model switch (Gemini · Palabra) and under it the delay switch (Live · 2 s · 4 s)', models.join('|') === 'Gemini|Palabra' && labels.join('|') === 'Live|2 s|4 s', `${models.join(' | ')} / ${labels.join(' | ')}`);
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

  // ── Palabra (mock), switched from the top bar: hu→en is not a Delta2 pair → standard; its own delay (Live)
  {
    await B.locator('.top .model-seg button', { hasText: 'Palabra' }).click();
    const sA = await waitFor(A, (s) => s.provider === 'palabra', 5000, 'A follows Palabra');
    check('Switching the model on one phone switches the other, with a note', /Palabra/.test(sA.toast?.text ?? ''), sA.toast?.text);
    const onA = await A.locator('.top .delay-seg button[aria-checked="true"]').innerText();
    check("Each model keeps its own delay: Palabra's starts at Live", onA === 'Élő' && sA.delays.gemini === 2000, `Palabra: ${onA}, Gemini: ${sA.delays.gemini}`);
    const pal = await runTurn('Hi, how are you?', { name: 'palabra' });
    check('Palabra uses its standard model for Hungarian (Delta2 has none)', pal.turnB.label === 'Palabra · Standard', pal.turnB.label);
    check('Palabra on Live plays as soon as it arrives', pal.playDelay !== null && pal.playDelay < 500, `first sound played ${pal.playDelay} ms after it arrived`);
    const pal2 = await runTurn('Hi, how are you?', { name: 'palabra 2 s', delay: 2000 });
    check('Palabra on 2 s holds the translation up to 2 s', pal2.playDelay >= 1700 && pal2.playDelay <= 2500, `first sound played ${pal2.playDelay} ms after it arrived`);
    await A.evaluate(() => window.tolmacs.setDelay(0));
    await A.screenshot({ path: path.join(OUT, '4b-speaker-palabra.png') });
    await A.evaluate(() => window.tolmacs.setProvider('gemini'));
    await waitFor(B, (s) => s.provider === 'gemini' && s.delays.palabra === 0, 5000, 'B back to Gemini');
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
  await runTurn('Hi, how are you?', { name: 'EN→TR palabra', provider: 'palabra' });
  await fromB('TR→EN palabra');
  await A.evaluate(() => window.tolmacs.setProvider('gemini'));
  await waitFor(B, (s) => s.provider === 'gemini', 5000, 'B back to Gemini');
  const trLog = log.slice(logStart).join('\n');
  check('EN→TR: Gemini is asked for Turkish, the English speaker sounds male (Charon)', /gemini token .*target=tr voice=Charon/.test(trLog));
  check('TR→EN: Gemini is asked for English, the Turkish speaker sounds female (Kore)', /gemini token .*target=en voice=Kore/.test(trLog));
  check('EN→TR: Palabra uses its standard model (Delta2 has no Turkish), male voice (default_low)', /palabra set_task src=en tgt=tr model=standard .*voice=default_low/.test(trLog));
  check('TR→EN: Palabra source tr → target en-us, female voice (default_high)', /palabra set_task src=tr tgt=en-us model=standard .*voice=default_high/.test(trLog));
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
  check('Settings: Gemini and Palabra (newest models), the delay per model explained', /Gemini/.test(settingsText) && /Palabra/.test(settingsText) && /Delta2/.test(settingsText) && !/Qwen/.test(settingsText) && /Translation delay · Gemini/.test(settingsText), settingsText.match(/Translation delay[^\n]*/)?.[0]);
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
    await runTurn('Hi, how are you?', { name: 'HU→IT palabra', provider: 'palabra' });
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
    check('HU→IT: Palabra uses its standard model (Delta2 has no Hungarian)', /palabra set_task src=hu tgt=it model=standard/.test(huLog));
    await sleep(600);
    await B.screenshot({ path: path.join(OUT, '5b-italian-listener.png') });
    await A.screenshot({ path: path.join(OUT, '5c-hungarian-speaker.png') });

    // English → Italian: both are Delta2 languages, so Palabra uses its newest model
    await A.evaluate(() => window.tolmacs.updateSettings({ lang: 'en' }));
    await waitFor(B, (s) => s.partner?.lang === 'en', 5000, 'B sees A speaks English');
    const enStart = log.length;
    const d2 = await runTurn('Hi, how are you?', { name: 'EN→IT palabra', provider: 'palabra' });
    check('EN→IT: Palabra uses its newest model (Delta2)', /palabra set_task src=en tgt=it model=delta2/.test(log.slice(enStart).join('\n')) && d2.turnB.label === 'Palabra · Delta2', d2.turnB.label);
    await A.evaluate(() => window.tolmacs.setProvider('gemini'));
    await waitFor(B, (s) => s.provider === 'gemini', 5000, 'B back to Gemini');
    await B.evaluate(() => window.tolmacs.updateSettings({ lang: 'tr' }));
    await waitFor(A, (s) => s.partner?.lang === 'tr', 5000, 'B back to Turkish');
  }

  // ── A model with no API key is hidden, and a remembered choice of it (or of the old Qwen) falls back to one that works
  {
    const ctx = await browser.newContext(phone);
    await ctx.addInitScript(() => localStorage.setItem('tolmacs.provider', JSON.stringify({ id: 'palabra', ts: Date.now() })));
    await ctx.route('**/api/config', async (route) => {
      const res = await route.fetch();
      const cfg = await res.json();
      cfg.providers.palabra = false;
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
    const ctx2 = await browser.newContext(phone);
    await ctx2.addInitScript(() => localStorage.setItem('tolmacs.provider', JSON.stringify({ id: 'qwen', ts: Date.now() })));
    const E = await ctx2.newPage();
    await E.goto(`http://127.0.0.1:${PORT}/?code=letmein`);
    await E.waitForSelector('button.btn-xl');
    check('A remembered Qwen choice becomes Gemini', (await E.evaluate(() => window.tolmacs.state.provider)) === 'gemini');
    await ctx2.close();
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

    check('One phone: the model switch but no delay switch (the translation plays when the speaker taps Done)', (await S.locator('.delay-seg').count()) === 0 && (await S.locator('.top .model-seg').count()) === 1);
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

    await S.locator('.top .model-seg button', { hasText: 'Palabra' }).click();
    const pStart = log.length;
    const r3 = await soloTurn(3200);
    check('One phone with Palabra: English → Turkish in a male voice', r3.turn.status === 'done' && r3.turn.hasAudio && /palabra set_task src=en tgt=tr .*voice=default_low/.test(log.slice(pStart).join('\n')), `"${r3.turn.translation}" label=${r3.turn.label}`);
    await S.locator('.top .model-seg button', { hasText: 'Gemini' }).click();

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
