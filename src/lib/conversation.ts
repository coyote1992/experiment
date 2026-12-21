import { ApiClient, ApiError, type ServerConfig } from './api';
import { MicCapture } from './audio/capture';
import { PcmPlayer, SmoothFeed } from './audio/player';
import { DEFAULT_AUTO, DEFAULT_DELAYS, defaultPartnerLanguage, DELAYS, getLanguage, guessLanguage, keysOf, pairSupport, PROVIDERS, usesDelay, voiceFor, type AutoSettings, type Delay, type Delays, type Language, type ModelId, type ProviderId, type VoiceChoice } from './languages';
import { whichLanguage } from './langdetect';
import { langName, t, uiFor, type Ui } from './i18n';
import type { PeerMessage, TurnMetrics, Voices } from './protocol';
import { CAPTURE_RATE, FRAME_MS, FRAME_SAMPLES } from './audio/capture';
import { createSession, type TranslationSession } from './providers';
import { ElevenAuto, type AutoEvents, type AutoState } from './providers/eleven';
import { peerOptions, Room, type LinkStatus } from './room';
import { Store } from './store';
import { base64ToInt16, loadJSON, saveJSON, sleep, uid } from './util';

/** Push-to-talk: how long the mic keeps listening after the button is let go. */
const RELEASE_TAIL_MS = 350;

export type MicPhase = 'idle' | 'connecting' | 'live' | 'finishing';

export interface Turn {
  id: string;
  mine: boolean;
  provider: ProviderId;
  label: string;
  srcLang: string;
  tgtLang: string;
  source: string;
  translation: string;
  status: 'connecting' | 'live' | 'finishing' | 'done' | 'error';
  error?: string;
  startedAt: number;
  metrics?: TurnMetrics;
  hasAudio?: boolean;
  /** Part of a conversation with the AI practice partner. */
  practice?: boolean;
  /** One-phone mode: which of the two people said it (this phone's owner, or the other person). */
  side?: SoloSide;
}

/** One-phone mode: the two people sharing the phone, by their language (settings.lang / settings.practiceLang). */
export type SoloSide = 'me' | 'other';

export type Scenario = 'cafe' | 'taxi' | 'hotel' | 'chat';

/** How the AI practice partner is shown: by its language ("Turkish partner"), not by a name. */
export function practiceName(lang: string, ui: Ui): string {
  return t(ui, '{lang} partner', { lang: langName(getLanguage(lang), ui) });
}

/** The AI practice partner: a virtual person who speaks the practice language. */
export interface PracticePartner {
  lang: string;
  gender: 'female' | 'male';
  scenario: Scenario;
  status: 'thinking' | 'speaking' | 'listening';
}

export interface Settings {
  /** Two phones linked together, or one phone shared by both people, who take turns. */
  mode: 'two' | 'one';
  lang: string;
  practiceLang: string;
  /**
   * How each person sounds after translation, keyed by the language they speak ("the Turkish
   * speaker is female"); shared with the partner's phone (newest change wins).
   */
  speakerVoices: Voices;
  speakerVoicesTs: number;
  monitor: boolean;
  /** Eleven Auto (one phone, hands-free): how it decides that someone has finished, its voice. */
  auto: AutoSettings;
}

export interface Partner {
  lang: string;
  deviceId: string;
}

export interface State {
  phase: 'lobby' | 'live';
  room: string;
  config: ServerConfig | null;
  configError: string | null;
  settings: Settings;
  /** Gemini, Eleven, Eleven Auto (one phone) or the connection test; shared by both phones (newest change wins). */
  provider: ProviderId;
  providerTs: number;
  /** How long the listener's phone holds Gemini's translation before playing it; shared by both phones. */
  delays: Delays;
  delayTs: number;
  link: LinkStatus;
  rtt: number | null;
  partner: Partner | null;
  partnerOnline: boolean;
  partnerTurnLive: boolean;
  playing: boolean;
  mic: MicPhase;
  micError: string | null;
  turns: Turn[];
  toast: { id: number; text: string; kind: 'info' | 'error' } | null;
  practice: PracticePartner | null;
  /** One-phone mode: who speaks next (switches to the other person after each turn). */
  soloSide: SoloSide;
  /** Eleven Auto: off, connecting, or running (listening / hearing someone / translating). */
  auto: 'off' | 'connecting' | AutoState;
}

/** A running Eleven Auto conversation. */
interface AutoCtl {
  session: ElevenAuto;
  langs: [Language, Language];
  startedAt: number;
  unsubscribe: () => void;
  /** The model's item ids (someone's words) and reply ids → our turn ids. */
  items: Map<string, string>;
  replies: Map<string, string>;
  /** Turns the model has not started to answer yet, oldest first. */
  waiting: string[];
  /** The newest turn, and who it was (to guess the next speaker until the words tell). */
  latest: string;
  lastSide: SoloSide;
  /** When the last person stopped talking; per turn, that moment (for the "starts after" timing). */
  speechEndAt: number;
  endAt: Map<string, number>;
  firstAudio: Map<string, number>;
  /** The model hears silence until then: the loudspeaker is talking. */
  mutedUntil: number;
  idleTimer?: ReturnType<typeof setTimeout>;
}

interface ActiveTurn {
  turn: Turn;
  session: TranslationSession;
  target: Language;
  started: Promise<boolean>;
  startedAt: number;
  firstSpeechAt?: number;
  firstAudioAt?: number;
  lastAudioAt?: number;
  stopAt?: number;
  audioSamples: number;
  audioRate: number;
  stopping: boolean;
  unsubscribe: () => void;
  maxTimer?: ReturnType<typeof setTimeout>;
  textTimer?: ReturnType<typeof setTimeout>;
  /** One-phone mode: translated sound waits here until the speaker's mic is off, then plays. */
  held: (() => void)[] | null;
}

const SETTINGS_KEY = 'tolmacs.settings';
// The chosen model. Stored under a new name when DeepL became the default, so every phone starts on it once.
const PROVIDER_KEY = 'tolmacs.model';
/** The model a phone starts with (when its key is there; otherwise the first model that has one). */
const DEFAULT_MODEL: ModelId = 'deepl';
const DELAY_KEY = 'tolmacs.delays';
const DEVICE_KEY = 'tolmacs.device';
const AUDIO_SLICE = 4800; // 200 ms at 24 kHz per data-channel message

function defaultSettings(): Settings {
  const lang = guessLanguage();
  return {
    mode: 'two',
    lang,
    practiceLang: defaultPartnerLanguage(lang),
    speakerVoices: {},
    speakerVoicesTs: 0,
    monitor: false,
    auto: DEFAULT_AUTO,
  };
}

function deviceId(): string {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = uid();
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

export class Conversation {
  readonly api = new ApiClient();
  readonly mic = new MicCapture();
  readonly player = new PcmPlayer();
  /** The practice partner's own voice, played quietly — as if heard across the table. */
  readonly practicePlayer = new PcmPlayer(0.3);
  readonly store: Store<State>;
  private room: Room | null = null;
  private active: ActiveTurn | null = null;
  private replay = new Map<string, { rate: number; chunks: Int16Array[]; samples: number }>();
  private wakeLock: { release(): Promise<void> } | null = null;
  private toastSeq = 0;
  private toastTimer?: ReturnType<typeof setTimeout>;
  private micDownAt = 0;
  private micStartedByPress = false;
  private micStopOnUp = false;
  private practiceRun = 0;
  private practiceHistory: { who: 'npc' | 'user'; text: string }[] = [];
  private practiceSession: TranslationSession | null = null;
  /** Per turn: the translated sound, held for Gemini's delay so it plays smoothly (see SmoothFeed). */
  private smooth = new Map<string, { feed: SmoothFeed; delayed: boolean }>();
  private autoCtl: AutoCtl | null = null;
  private autoRestart?: ReturnType<typeof setTimeout>;
  /** The model to go back to when test mode is turned off. */
  private modelBeforeTest: ModelId = DEFAULT_MODEL;
  readonly deviceId = deviceId();

  constructor(room: string) {
    const savedProvider = loadJSON<{ id: string; ts: number }>(PROVIDER_KEY, { id: DEFAULT_MODEL, ts: 0 });
    const savedDelays = loadJSON<{ delays: unknown; ts: number }>(DELAY_KEY, { delays: null, ts: 0 });
    const saved = loadJSON<Partial<Settings>>(SETTINGS_KEY, {});
    const { eagerness, voice, hint } = { ...DEFAULT_AUTO, ...saved.auto };
    const settings: Settings = { ...defaultSettings(), ...saved, auto: { eagerness, voice, hint } };
    // Anything unknown starts on the default model. Eleven Auto is one-phone only.
    let provider: ProviderId = isProvider(savedProvider.id) ? savedProvider.id : DEFAULT_MODEL;
    if (provider === 'eleven-auto' && settings.mode === 'two') provider = 'eleven';
    this.store = new Store<State>({
      phase: 'lobby',
      room,
      config: null,
      configError: null,
      settings,
      provider,
      providerTs: savedProvider.ts,
      delays: readDelays(savedDelays.delays) ?? DEFAULT_DELAYS,
      delayTs: savedDelays.ts,
      link: 'starting',
      rtt: null,
      partner: null,
      partnerOnline: false,
      partnerTurnLive: false,
      playing: false,
      mic: 'idle',
      micError: null,
      turns: [],
      toast: null,
      practice: null,
      soloSide: 'me',
      auto: 'off',
    });
    setInterval(() => this.poll(), 200);
  }

  get state(): State {
    return this.store.get();
  }

  // ───────────────────────────── setup ─────────────────────────────

  /** A model can be used if the server has its key (before the config loads, assume yes); the test always. */
  isUsable(id: ProviderId): boolean {
    const cfg = this.state.config;
    return id === 'echo' || !cfg || keysOf(id).every((k) => Boolean(cfg.providers[k]));
  }

  async loadConfig(): Promise<void> {
    try {
      const config = await this.api.config();
      this.store.set({ config, configError: null });
      // A remembered model whose key has since gone (or never came) falls back to one that works.
      if (!this.isUsable(this.state.provider)) {
        const fallback = this.firstUsable();
        if (fallback) this.store.set({ provider: fallback });
      }
    } catch (err) {
      this.store.set({ configError: (err as Error).message });
    }
  }

  /** The default model if its keys are there, otherwise the first one in the switch that has them. */
  private firstUsable(): ModelId | undefined {
    if (this.isUsable(DEFAULT_MODEL)) return DEFAULT_MODEL;
    return PROVIDERS.find((p) => this.isUsable(p.id) && (!p.solo || this.solo))?.id;
  }

  async submitAccessCode(code: string): Promise<boolean> {
    this.api.setAccessCode(code);
    await this.loadConfig();
    return Boolean(this.state.config?.access.ok);
  }

  /** Called from the Start button (a user gesture: unlocks audio + asks for the mic). */
  async join(): Promise<void> {
    await this.player.unlock();
    await this.practicePlayer.unlock();
    try {
      await this.mic.start();
      this.store.set({ micError: null });
    } catch (err) {
      this.store.set({ micError: micErrorText(err, this.ui) });
    }
    this.store.set({ phase: 'live' });
    void this.keepAwake();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        void this.keepAwake();
        void this.player.resume();
        void this.mic.resume();
      }
    });
    if (!this.solo) this.startRoom();
  }

  /** Link up with the partner's phone (two-phone mode only). */
  private startRoom(): void {
    if (this.room) return;
    const cfg = this.state.config;
    this.room = new Room(this.state.room, peerOptions(cfg?.iceServers ?? null, cfg?.peer), {
      onStatus: (link) => this.store.set({ link }),
      onMessage: (m) => this.onPeer(m),
      onConnected: () => this.sendHello(),
      onDisconnected: () => this.onPartnerGone(),
      onRtt: (ms) => this.store.set({ rtt: Math.round(ms) }),
    });
    this.room.start();
  }

  // ───────────────────────────── one phone ─────────────────────────────

  /** One phone shared by both people: one mic button, a toggle for who speaks, the translation out loud. */
  get solo(): boolean {
    return this.state.settings.mode === 'one';
  }

  setMode(mode: Settings['mode']): void {
    if (mode === this.state.settings.mode) return;
    this.stopAuto();
    if (this.active) {
      this.toast(this.tr('Finish this turn first'));
      return;
    }
    this.updateSettings({ mode });
    if (mode === 'two' && this.state.provider === 'eleven-auto') this.setProvider('eleven');
    if (this.state.phase !== 'live') return;
    this.dropSmooth();
    this.player.stop();
    if (mode === 'one') {
      if (this.state.practice) this.stopPractice();
      this.room?.destroy();
      this.room = null;
      this.store.set({ partner: null, partnerOnline: false, partnerTurnLive: false, link: 'starting', rtt: null, soloSide: 'me', turns: [] });
    } else {
      this.store.set({ turns: [] });
      this.startRoom();
    }
  }

  /** The language of one of the two people sharing the phone. */
  sideLanguage(side: SoloSide): Language {
    return getLanguage(side === 'me' ? this.state.settings.lang : this.state.settings.practiceLang);
  }

  setSoloSide(side: SoloSide): void {
    if (this.active || this.autoCtl) return;
    this.store.set({ soloSide: side });
  }

  async retryMic(): Promise<void> {
    try {
      await this.mic.start();
      this.store.set({ micError: null });
    } catch (err) {
      this.store.set({ micError: micErrorText(err, this.ui) });
    }
  }

  private async keepAwake(): Promise<void> {
    try {
      const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } };
      if (!nav.wakeLock || document.visibilityState !== 'visible') return;
      await this.wakeLock?.release().catch(() => undefined);
      this.wakeLock = await nav.wakeLock.request('screen');
    } catch {
      /* not supported / denied */
    }
  }

  // ───────────────────────────── settings ─────────────────────────────

  /** Interface language, following the language this person speaks. */
  get ui(): Ui {
    return uiFor(this.state.settings.lang);
  }

  private tr(en: string, vars?: Record<string, string | number>): string {
    return t(this.ui, en, vars);
  }

  updateSettings(patch: Partial<Settings>): void {
    const prev = this.state.settings;
    const settings = { ...prev, ...patch };
    // The two sides never speak the same language: picking the other side's language swaps the two.
    if (settings.practiceLang === settings.lang) {
      if (patch.practiceLang !== undefined && patch.lang === undefined && prev.practiceLang !== settings.practiceLang) settings.lang = prev.practiceLang;
      else if (prev.lang !== settings.lang) settings.practiceLang = prev.lang;
      else settings.practiceLang = defaultPartnerLanguage(settings.lang);
    }
    this.store.set({ settings });
    saveJSON(SETTINGS_KEY, settings);
    // Eleven Auto is set up when its session starts: new languages or settings need a new session.
    if (this.autoCtl && (settings.lang !== prev.lang || settings.practiceLang !== prev.practiceLang || JSON.stringify(settings.auto) !== JSON.stringify(prev.auto))) this.restartAuto();
    if (settings.lang !== prev.lang) {
      this.room?.send({ t: 'profile', lang: settings.lang });
    }
    // A practice partner keeps its language: a new practice language (or speaking its language yourself) ends it.
    const p = this.state.practice;
    if (p && (settings.practiceLang !== prev.practiceLang || settings.lang === p.lang)) this.stopPractice();
  }

  /** One phone: the two people swap languages (whoever's turn it is keeps it). */
  swapLanguages(): void {
    const { lang, practiceLang } = this.state.settings;
    this.updateSettings({ lang: practiceLang, practiceLang: lang });
    if (!this.active) this.store.set((s) => ({ soloSide: s.soloSide === 'me' ? 'other' : 'me' }));
  }

  /** The model switch (Gemini / Eleven / Eleven Auto) or the connection test; changes it for both phones. */
  setProvider(id: ProviderId): void {
    if (id === 'eleven-auto' && !this.solo) id = 'eleven';
    if (id !== 'eleven-auto') this.stopAuto();
    if (id !== 'echo') this.modelBeforeTest = id;
    else if (this.state.provider !== 'echo') this.modelBeforeTest = this.state.provider;
    const ts = Date.now();
    this.store.set({ provider: id, providerTs: ts });
    saveJSON(PROVIDER_KEY, { id, ts });
    this.room?.send({ t: 'provider', id, ts });
  }

  /** Test mode: your voice goes through untranslated (no AI, no credits). Off: back to the model used before. */
  setTestMode(on: boolean): void {
    this.setProvider(on ? 'echo' : this.isUsable(this.modelBeforeTest) ? this.modelBeforeTest : (this.firstUsable() ?? DEFAULT_MODEL));
  }

  /** Gemini's delay (Live, 2 s or 4 s). */
  get delay(): Delay {
    return this.state.delays.gemini;
  }

  /** Live, 2 s or 4 s: how long the listener's phone holds Gemini's translation first. Shared with the partner. */
  setDelay(ms: Delay): void {
    if (!isDelay(ms)) return;
    const delays: Delays = { gemini: ms };
    const ts = Date.now();
    this.applyDelays(delays, ts);
    this.room?.send({ t: 'delay', delays, ts });
  }

  private applyDelays(delays: Delays, ts: number): void {
    this.store.set({ delays, delayTs: ts });
    saveJSON(DELAY_KEY, { delays, ts });
    // A turn that is playing right now follows the new setting too.
    for (const { feed, delayed } of this.smooth.values()) {
      if (!delayed) continue;
      feed.ms = delays.gemini;
      if (feed.ms === 0) feed.flush();
    }
  }

  /** How someone who speaks `lang` sounds after translation (female / male / like them); shared with the partner. */
  setVoice(lang: string, choice: VoiceChoice): void {
    const voices = { ...this.state.settings.speakerVoices, [lang]: choice };
    const ts = Date.now();
    this.updateSettings({ speakerVoices: voices, speakerVoicesTs: ts });
    this.room?.send({ t: 'speakerVoices', voices, ts });
  }

  /** Eleven Auto's settings (turn detection, voice, recognition hint); a running session restarts with them. */
  setAuto(patch: Partial<AutoSettings>): void {
    this.updateSettings({ auto: { ...this.state.settings.auto, ...patch } });
  }

  voiceFor(lang: string): VoiceChoice {
    return voiceFor(this.state.settings.speakerVoices, lang);
  }

  /** Language my speech is translated into: the partner's, the practice partner's, or the practice language. */
  targetLanguage(): Language {
    const s = this.state;
    if (s.partnerOnline && s.partner) return getLanguage(s.partner.lang);
    return getLanguage(s.practice?.lang ?? s.settings.practiceLang);
  }

  inviteUrl(): string {
    const code = this.api.accessCode;
    return `${location.origin}/r/${this.state.room}${code ? `?code=${encodeURIComponent(code)}` : ''}`;
  }

  // ───────────────────────────── mic button ─────────────────────────────

  /** Quick tap toggles; press-and-hold (>0.6 s) works as push-to-talk. */
  micDown(): void {
    void this.player.resume();
    if (this.state.micError && !this.mic.active) {
      void this.retryMic();
      return;
    }
    if (this.solo && this.state.provider === 'eleven-auto') {
      // Hands-free: the button starts and stops the whole conversation.
      if (this.autoCtl) this.stopAuto();
      else void this.startAuto();
      return;
    }
    if (this.active?.stopping) {
      this.toast(this.tr('Still translating — one moment'));
      return;
    }
    if (this.active) {
      this.micStopOnUp = true;
      return;
    }
    this.micDownAt = performance.now();
    this.micStartedByPress = true;
    void this.startTurn();
  }

  micUp(): void {
    if (this.autoCtl) return;
    if (this.micStopOnUp) {
      this.micStopOnUp = false;
      void this.stopTurn(RELEASE_TAIL_MS);
    } else if (this.micStartedByPress && performance.now() - this.micDownAt > 600) {
      void this.stopTurn(RELEASE_TAIL_MS);
    }
    this.micStartedByPress = false;
  }

  // ───────────────────────────── speaking turn ─────────────────────────────

  async startTurn(): Promise<void> {
    if (this.active || this.autoCtl) return;
    const s = this.state;
    const solo = this.solo;
    const side = s.soloSide;
    const practising = !solo && Boolean(s.practice && !s.partnerOnline);
    if (practising && s.practice!.status !== 'listening') {
      this.toast(this.tr('{name} is still talking — wait a moment', { name: practiceName(s.practice!.lang, this.ui) }));
      return;
    }
    const source = solo ? this.sideLanguage(side) : getLanguage(s.settings.lang);
    const target = solo ? this.sideLanguage(side === 'me' ? 'other' : 'me') : this.targetLanguage();
    const provider: ProviderId = s.provider === 'eleven-auto' ? 'eleven' : s.provider;
    const support = pairSupport(provider, source, target, this.ui);
    const providerName = modelName(provider, this.ui);
    if (!support.ok) {
      this.toast(support.notes[0] ?? this.tr('This language pair is not supported'), 'error');
      return;
    }
    if (!this.isUsable(provider)) {
      this.toast(this.tr("{provider} isn't set up yet — its API key is missing on the server (see Settings).", { provider: providerName }), 'error');
      return;
    }
    if (!this.mic.active) {
      await this.retryMic();
      if (!this.mic.active) {
        this.toast(this.state.micError ?? this.tr('Microphone unavailable'), 'error');
        return;
      }
    }

    if (solo) {
      // The other person has heard enough: stop the last translation so the mic hears only the new speaker.
      this.player.stop();
    }
    const turn: Turn = {
      id: uid(),
      mine: true,
      provider,
      label: support.label,
      srcLang: source.id,
      tgtLang: target.id,
      source: '',
      translation: '',
      status: 'connecting',
      startedAt: Date.now(),
      practice: practising,
      side: solo ? side : undefined,
    };
    this.addTurn(turn);
    this.store.set({ mic: 'connecting' });
    this.room?.send({ t: 'turn', id: turn.id, phase: 'start', provider, label: support.label, srcLang: source.id, tgtLang: target.id });

    const listenLocally = () => solo || this.state.settings.monitor || !this.state.partnerOnline;
    // On one phone the translation is said out loud once the speaker has finished (tapped stop),
    // so the loudspeaker never talks over them or leaks into the mic.
    const play = (fn: () => void) => {
      if (active.held) active.held.push(fn);
      else if (listenLocally()) fn();
    };
    let active: ActiveTurn;
    const session = createSession(
      provider,
      { source, target, support, voice: voiceFor(s.settings.speakerVoices, source.id), api: this.api, context: this.recentContext(source.id) },
      {
        onTranscript: (t) => {
          this.patchTurn(turn.id, { source: t.source, translation: t.translation });
          this.queueText(active);
        },
        onAudio: (pcm, rate) => {
          const now = performance.now();
          active.firstAudioAt ??= now;
          active.lastAudioAt = now;
          active.audioSamples += pcm.length;
          active.audioRate = rate;
          if (!turn.hasAudio) this.patchTurn(turn.id, { hasAudio: true });
          turn.hasAudio = true;
          this.remember(turn.id, pcm, rate);
          for (let i = 0; i < pcm.length; i += AUDIO_SLICE) {
            const part = pcm.slice(i, i + AUDIO_SLICE);
            this.room?.send({ t: 'audio', id: turn.id, rate, pcm: part.buffer });
          }
          play(() => this.playTranslation(turn.id, provider, pcm, rate));
        },
        onError: (message) => {
          this.patchTurn(turn.id, { error: message });
          this.toast(message, 'error');
          void this.stopTurn();
        },
        onInfo: (message) => this.toast(message),
      },
    );

    active = {
      turn,
      session,
      target,
      started: Promise.resolve(false),
      startedAt: performance.now(),
      audioSamples: 0,
      audioRate: 24000,
      stopping: false,
      unsubscribe: () => undefined,
      held: solo ? [] : null,
    };
    this.active = active;

    // Pre-roll: the moment just before the tap is included.
    for (const f of this.mic.recent(300)) session.sendAudio(f.pcm);
    active.unsubscribe = this.mic.onFrames((f) => {
      session.sendAudio(f.pcm);
      if (f.speech) active.firstSpeechAt ??= f.t;
    });

    active.started = session.start().then(
      () => {
        if (!active.stopping) {
          this.store.set({ mic: 'live' });
          this.patchTurn(turn.id, { status: 'live' });
        }
        const max = (session as { maxDurationMs?: number }).maxDurationMs ?? 15 * 60_000;
        active.maxTimer = setTimeout(() => {
          this.toast(this.tr('Turn ended automatically (maximum length reached)'));
          void this.stopTurn();
        }, max);
        return true;
      },
      (err: unknown) => {
        const message = err instanceof ApiError || err instanceof Error ? err.message : String(err);
        this.failTurn(active, `${providerName}: ${message}`);
        return false;
      },
    );
  }

  /** `tailMs`: keep feeding the microphone this long first (a tap often lands on the last syllable). */
  async stopTurn(tailMs = 0): Promise<void> {
    const a = this.active;
    if (!a || a.stopping) return;
    a.stopping = true;
    a.stopAt = performance.now();
    if (a.maxTimer) clearTimeout(a.maxTimer);
    this.store.set({ mic: 'finishing' });
    this.patchTurn(a.turn.id, { status: 'finishing' });
    if (tailMs > 0) await sleep(tailMs);
    a.unsubscribe();
    this.releaseHeld(a);
    const ok = await a.started;
    if (!ok) return; // failTurn already cleaned up
    try {
      await a.session.finish();
    } catch {
      a.session.close();
    }
    if (this.active !== a) return;
    const metrics = this.metricsOf(a);
    this.endSmooth(a.turn.id);
    this.flushText(a);
    this.patchTurn(a.turn.id, { status: 'done', metrics });
    this.room?.send({ t: 'turn', id: a.turn.id, phase: 'end', provider: a.turn.provider, label: a.turn.label, srcLang: a.turn.srcLang, tgtLang: a.turn.tgtLang, metrics });
    this.active = null;
    this.store.set({ mic: 'idle' });
    if (a.turn.side) {
      // One phone: next it's the other person's turn (unless nothing was understood — then try again).
      const done = this.state.turns.find((x) => x.id === a.turn.id);
      if ((done?.source || done?.translation || '').trim() && this.solo) this.store.set({ soloSide: a.turn.side === 'me' ? 'other' : 'me' });
    }
    if (a.turn.practice && this.state.practice && !this.state.partnerOnline) {
      // The practice partner "hears" what the interpreter made of it — just like a real person would.
      const done = this.state.turns.find((x) => x.id === a.turn.id);
      const heard = (done?.translation || done?.source || '').trim();
      if (heard) {
        this.practiceHistory.push({ who: 'user', text: heard });
        void this.practiceSpeak();
      }
    }
  }

  /** One phone: the speaker has finished, so play what was held back (and let the rest play as it comes). */
  private releaseHeld(a: ActiveTurn): void {
    const held = a.held;
    if (!held) return;
    a.held = null;
    void this.player.resume();
    for (const fn of held) fn();
  }

  private failTurn(a: ActiveTurn, message: string): void {
    a.stopping = true;
    a.unsubscribe();
    this.releaseHeld(a);
    this.endSmooth(a.turn.id);
    if (a.maxTimer) clearTimeout(a.maxTimer);
    a.session.close();
    this.patchTurn(a.turn.id, { status: 'error', error: message });
    this.room?.send({ t: 'turn', id: a.turn.id, phase: 'end', provider: a.turn.provider, label: a.turn.label, srcLang: a.turn.srcLang, tgtLang: a.turn.tgtLang, error: message });
    this.toast(message, 'error');
    if (this.active === a) this.active = null;
    this.store.set({ mic: 'idle' });
  }

  private metricsOf(a: ActiveTurn): TurnMetrics {
    const m: TurnMetrics = {};
    if (a.firstAudioAt !== undefined) m.firstAudioMs = Math.max(0, a.firstAudioAt - (a.firstSpeechAt ?? a.startedAt));
    if (a.stopAt !== undefined) m.tailMs = a.lastAudioAt && a.lastAudioAt > a.stopAt ? a.lastAudioAt - a.stopAt : 0;
    if (a.audioSamples) m.audioSec = a.audioSamples / a.audioRate;
    // Eleven answers once the turn is over: how long after Done it started to speak.
    if (a.turn.provider !== 'gemini' && a.turn.provider !== 'echo' && a.firstAudioAt !== undefined && a.stopAt !== undefined && a.firstAudioAt >= a.stopAt) m.afterStopMs = a.firstAudioAt - a.stopAt;
    return m;
  }

  private queueText(a: ActiveTurn): void {
    if (a.textTimer) return;
    a.textTimer = setTimeout(() => this.flushText(a), 120);
  }

  private flushText(a: ActiveTurn): void {
    if (a.textTimer) clearTimeout(a.textTimer);
    a.textTimer = undefined;
    const t = this.state.turns.find((x) => x.id === a.turn.id);
    if (t) this.room?.send({ t: 'text', id: t.id, source: t.source, translation: t.translation });
  }

  // ───────────────────────────── partner ─────────────────────────────

  private sendHello(): void {
    const s = this.state;
    this.room?.send({ t: 'hello', v: 1, deviceId: this.deviceId, lang: s.settings.lang, provider: s.provider, providerTs: s.providerTs, delays: s.delays, delayTs: s.delayTs, speakerVoices: s.settings.speakerVoices, speakerVoicesTs: s.settings.speakerVoicesTs });
  }

  private onPartnerGone(): void {
    this.store.set((s) => ({
      partnerOnline: false,
      partnerTurnLive: false,
      turns: s.turns.map((t) => (!t.mine && (t.status === 'live' || t.status === 'connecting' || t.status === 'finishing') ? { ...t, status: 'done' } : t)),
    }));
  }

  private onPeer(m: PeerMessage): void {
    switch (m.t) {
      case 'hello': {
        const isNew = !this.state.partner || this.state.partner.deviceId !== m.deviceId;
        this.store.set({ partner: { lang: m.lang, deviceId: m.deviceId }, partnerOnline: true });
        const provider = m.provider === 'eleven-auto' ? 'eleven' : m.provider;
        if (m.providerTs > this.state.providerTs && isProvider(provider) && this.isUsable(provider)) {
          this.store.set({ provider, providerTs: m.providerTs });
          saveJSON(PROVIDER_KEY, { id: provider, ts: m.providerTs });
        }
        const delays = readDelays(m.delays);
        if (delays && (m.delayTs ?? 0) > this.state.delayTs) this.applyDelays(delays, m.delayTs ?? 0);
        if (m.speakerVoices && (m.speakerVoicesTs ?? 0) > this.state.settings.speakerVoicesTs) this.updateSettings({ speakerVoices: m.speakerVoices, speakerVoicesTs: m.speakerVoicesTs });
        if (this.state.practice) this.stopPractice();
        if (isNew) this.toast(this.tr('Your partner joined ({lang})', { lang: langName(getLanguage(m.lang), this.ui) }));
        break;
      }
      case 'speakerVoices':
        if (m.ts > this.state.settings.speakerVoicesTs) this.updateSettings({ speakerVoices: m.voices, speakerVoicesTs: m.ts });
        break;
      case 'profile':
        this.store.set((s) => ({ partner: s.partner ? { ...s.partner, lang: m.lang } : { lang: m.lang, deviceId: '' } }));
        break;
      case 'provider': {
        const id = m.id === 'eleven-auto' ? 'eleven' : m.id;
        if (m.ts > this.state.providerTs && isProvider(id) && this.isUsable(id)) {
          this.store.set({ provider: id, providerTs: m.ts });
          saveJSON(PROVIDER_KEY, { id, ts: m.ts });
          if (id === 'echo') this.toast(this.tr('Your partner turned on test mode'));
          else this.toast(this.tr('Model switched to {name}', { name: modelName(id, this.ui) }));
        }
        break;
      }
      case 'delay': {
        const delays = readDelays(m.delays);
        if (m.ts > this.state.delayTs && delays) {
          const changed = delays.gemini !== this.state.delays.gemini;
          this.applyDelays(delays, m.ts);
          if (changed) this.toast(this.tr('Your partner set the translation delay: {value}', { value: `Gemini · ${delayLabel(delays.gemini, this.ui)}` }));
        }
        break;
      }
      case 'turn':
        if (m.phase === 'start') {
          this.player.stop();
          this.addTurn({
            id: m.id,
            mine: false,
            provider: m.provider,
            label: m.label,
            srcLang: m.srcLang,
            tgtLang: m.tgtLang,
            source: '',
            translation: '',
            status: 'live',
            startedAt: Date.now(),
          });
          this.store.set({ partnerTurnLive: true });
        } else {
          this.endSmooth(m.id);
          this.patchTurn(m.id, { status: m.error ? 'error' : 'done', error: m.error, metrics: m.metrics });
          this.store.set({ partnerTurnLive: false });
        }
        break;
      case 'text':
        this.patchTurn(m.id, { source: m.source, translation: m.translation });
        break;
      case 'audio': {
        const pcm = new Int16Array(m.pcm);
        const t = this.state.turns.find((x) => x.id === m.id);
        this.playTranslation(m.id, t?.provider, pcm, m.rate);
        this.remember(m.id, pcm, m.rate);
        if (t && !t.hasAudio) this.patchTurn(m.id, { hasAudio: true });
        break;
      }
      case 'chime':
        this.playChime();
        this.toast(this.tr('Your partner sent a test sound'));
        break;
      default:
        break;
    }
  }

  sendChime(): void {
    if (this.room?.send({ t: 'chime' })) this.toast(this.tr('Test sound sent to your partner'));
    else this.toast(this.tr('Your partner is not connected yet'), 'error');
  }

  playChime(): void {
    const rate = 24000;
    const pcm = new Int16Array(rate * 0.5);
    for (let i = 0; i < pcm.length; i++) {
      const t = i / rate;
      const f = t < 0.25 ? 660 : 880;
      const env = Math.min(1, i / 400) * Math.max(0, 1 - ((t % 0.25) / 0.25) * 0.9);
      pcm[i] = Math.sin(2 * Math.PI * f * t) * env * 9000;
    }
    this.player.enqueue(pcm, rate);
  }

  // ───────────────────────────── Eleven Auto (one phone, hands-free) ─────────────────────────────
  //
  // One Eleven Realtime session listens to both people for the whole conversation. The model itself
  // decides when someone has finished (by meaning or by a pause, as set), then says the translation
  // out loud in the other language. Nobody taps between turns. The phone's loudspeaker would leak
  // into the mic, so while a translation plays (and a moment after) the model hears silence.

  async startAuto(): Promise<void> {
    if (this.autoCtl || this.active) return;
    if (!this.isUsable('eleven-auto')) {
      this.toast(this.tr("{provider} isn't set up yet — its API key is missing on the server (see Settings).", { provider: 'Eleven' }), 'error');
      return;
    }
    if (!this.mic.active) {
      await this.retryMic();
      if (!this.mic.active) {
        this.toast(this.state.micError ?? this.tr('Microphone unavailable'), 'error');
        return;
      }
    }
    this.player.stop();
    const langs: [Language, Language] = [this.sideLanguage('me'), this.sideLanguage('other')];
    const live = () => this.autoCtl === ctl;
    const turnOf = (map: Map<string, string>, id: string) => (live() ? map.get(id) : undefined);
    const events: AutoEvents = {
      onState: (st) => {
        if (!live()) return;
        if (st === 'hearing') this.autoIdle(ctl);
        if (st === 'translating') ctl.speechEndAt = performance.now();
        this.store.set({ auto: st });
      },
      onTurn: (itemId) => {
        if (live()) this.autoTurnFor(ctl, itemId);
      },
      onHeard: (itemId, text, final) => {
        if (!live()) return;
        const id = this.autoTurnFor(ctl, itemId);
        this.patchTurn(id, { source: text });
        if (final || text.length > 15) this.autoSide(ctl, id, text, false);
      },
      onReply: (replyId) => {
        if (!live()) return;
        const id = ctl.waiting.shift() ?? this.autoNewTurn(ctl);
        ctl.replies.set(replyId, id);
      },
      onTranslation: (replyId, text) => {
        const id = turnOf(ctl.replies, replyId);
        if (!id) return;
        this.patchTurn(id, { translation: text });
        // Without the speaker's own words, tell who spoke from the translation (the other language).
        if (!this.findTurn(id)?.source) this.autoSide(ctl, id, text, true);
      },
      onAudio: (replyId, pcm, rate) => {
        const id = turnOf(ctl.replies, replyId);
        if (!id) return;
        const now = performance.now();
        if (!ctl.firstAudio.has(id)) {
          ctl.firstAudio.set(id, now);
          this.patchTurn(id, { hasAudio: true });
        }
        ctl.mutedUntil = Math.max(ctl.mutedUntil, now + 400);
        this.remember(id, pcm, rate);
        this.player.enqueue(pcm, rate);
      },
      onReplyDone: (replyId, error) => {
        const id = turnOf(ctl.replies, replyId);
        if (!id) return;
        const first = ctl.firstAudio.get(id);
        const end = ctl.endAt.get(id);
        const metrics: TurnMetrics = {};
        if (first !== undefined && end !== undefined && first >= end) metrics.afterStopMs = first - end;
        const t = this.findTurn(id);
        // Noise the model chose not to translate: no turn to show.
        if (!error && first === undefined && !(t?.source || t?.translation || '').trim()) {
          this.store.set((s) => ({ turns: s.turns.filter((x) => x.id !== id) }));
          return;
        }
        this.patchTurn(id, { status: error ? 'error' : 'done', error: error ? `Eleven: ${error}` : undefined, metrics });
      },
      onError: (message) => {
        if (live()) this.toast(message, 'error');
      },
      onClosed: (reason) => {
        if (!live()) return;
        // The session reached its time limit (or dropped): carry on with a new one; if it never really started, give up.
        const ranMs = performance.now() - ctl.startedAt;
        this.stopAuto();
        if (ranMs > 20000) void this.startAuto();
        else this.toast(this.tr('Eleven connection closed: {reason}', { reason }), 'error');
      },
    };
    const ctl: AutoCtl = {
      session: new ElevenAuto(this.api, langs, this.state.settings.auto, events),
      langs,
      startedAt: performance.now(),
      unsubscribe: () => undefined,
      items: new Map(),
      replies: new Map(),
      waiting: [],
      latest: '',
      lastSide: 'other',
      speechEndAt: 0,
      endAt: new Map(),
      firstAudio: new Map(),
      mutedUntil: 0,
    };
    this.autoCtl = ctl;
    this.store.set({ auto: 'connecting', mic: 'connecting' });
    try {
      await ctl.session.start();
    } catch (err) {
      if (!live()) return;
      this.autoCtl = null;
      this.store.set({ auto: 'off', mic: 'idle' });
      this.toast(`Eleven: ${(err as Error).message}`, 'error');
      return;
    }
    if (!live()) {
      ctl.session.close();
      return;
    }
    ctl.startedAt = performance.now();
    ctl.unsubscribe = this.mic.onFrames((f) => {
      const now = performance.now();
      if (this.player.playing) ctl.mutedUntil = Math.max(ctl.mutedUntil, now + 400);
      ctl.session.send(now < ctl.mutedUntil ? new Int16Array(f.pcm.length) : f.pcm);
    });
    this.store.set({ auto: 'listening', mic: 'live' });
    this.autoIdle(ctl);
  }

  /** Stop listening (the translation that is playing finishes). */
  stopAuto(): void {
    const ctl = this.autoCtl;
    if (!ctl) return;
    this.autoCtl = null;
    if (this.autoRestart) clearTimeout(this.autoRestart);
    ctl.unsubscribe();
    ctl.session.close();
    if (ctl.idleTimer) clearTimeout(ctl.idleTimer);
    this.store.set((s) => ({
      auto: 'off',
      mic: 'idle',
      turns: s.turns.map((t) => (t.provider === 'eleven-auto' && (t.status === 'live' || t.status === 'connecting' || t.status === 'finishing') ? { ...t, status: 'done' } : t)),
    }));
  }

  /** New languages or settings: start a fresh session with them (after a short pause for more taps). */
  private restartAuto(): void {
    if (this.autoRestart) clearTimeout(this.autoRestart);
    this.autoRestart = setTimeout(() => {
      if (!this.autoCtl) return;
      this.stopAuto();
      void this.startAuto();
    }, 400);
  }

  /** It stops by itself after 3 minutes without anyone speaking, so it never runs up a bill unnoticed. */
  private autoIdle(ctl: AutoCtl): void {
    if (ctl.idleTimer) clearTimeout(ctl.idleTimer);
    ctl.idleTimer = setTimeout(() => {
      if (this.autoCtl !== ctl) return;
      this.stopAuto();
      this.toast(this.tr('Eleven Auto stopped after 3 minutes without speech'));
    }, 180_000);
  }

  private autoTurnFor(ctl: AutoCtl, itemId: string): string {
    let id = ctl.items.get(itemId);
    if (!id) {
      id = this.autoNewTurn(ctl);
      ctl.items.set(itemId, id);
      ctl.waiting.push(id);
    }
    return id;
  }

  /** A new turn; until its words tell who spoke, guess that people take turns. */
  private autoNewTurn(ctl: AutoCtl): string {
    const side: SoloSide = ctl.lastSide === 'me' ? 'other' : 'me';
    const [src, tgt] = side === 'me' ? ctl.langs : [ctl.langs[1], ctl.langs[0]];
    const turn: Turn = {
      id: uid(),
      mine: true,
      provider: 'eleven-auto',
      label: 'Eleven Auto',
      srcLang: src.id,
      tgtLang: tgt.id,
      source: '',
      translation: '',
      status: 'live',
      startedAt: Date.now(),
      side,
    };
    this.addTurn(turn);
    ctl.endAt.set(turn.id, ctl.speechEndAt || performance.now());
    ctl.latest = turn.id;
    ctl.lastSide = side;
    this.store.set({ soloSide: side });
    return turn.id;
  }

  /** Who spoke, from their words (or from the translation, which is in the other language). */
  private autoSide(ctl: AutoCtl, id: string, text: string, isTranslation: boolean): void {
    const [a, b] = ctl.langs;
    const which = whichLanguage(text, a.id, b.id);
    if (which === null) return;
    let side: SoloSide = which === 0 ? 'me' : 'other';
    if (isTranslation) side = side === 'me' ? 'other' : 'me';
    const [src, tgt] = side === 'me' ? [a, b] : [b, a];
    if (this.findTurn(id)?.side !== side) this.patchTurn(id, { side, srcLang: src.id, tgtLang: tgt.id });
    if (ctl.latest === id) {
      ctl.lastSide = side;
      this.store.set({ soloSide: side });
    }
  }

  // ───────────────────────────── practice partner (AI) ─────────────────────────────
  //
  // A virtual partner who speaks the practice language. Its lines are written and voiced on the
  // server (Gemini), then go through the selected translation model exactly like a real partner's
  // voice would, so practising exercises the real pipeline in both directions.

  get practiceAvailable(): boolean {
    return Boolean(this.state.config?.practice);
  }

  startPractice(scenario: Scenario): void {
    if (this.state.partnerOnline || this.active) return;
    void this.player.unlock();
    void this.practicePlayer.unlock();
    const lang = getLanguage(this.state.settings.practiceLang);
    // Its own voice and its translated voice both follow the voice set for speakers of its language.
    const gender = this.voiceFor(lang.id) === 'male' ? 'male' : 'female';
    this.practiceHistory = [];
    this.store.set((s) => ({
      practice: { lang: lang.id, gender, scenario, status: 'thinking' },
      turns: s.turns.filter((t) => !t.practice),
    }));
    void this.practiceSpeak();
  }

  stopPractice(): void {
    this.practiceRun++;
    this.practiceSession?.close();
    this.practiceSession = null;
    this.practicePlayer.stop();
    if (this.state.practice) {
      this.dropSmooth();
      this.player.stop();
    }
    this.store.set((s) => ({ practice: null, partnerTurnLive: false, turns: s.turns.filter((t) => !t.practice) }));
  }

  private patchPractice(patch: Partial<PracticePartner>): void {
    this.store.set((s) => (s.practice ? { practice: { ...s.practice, ...patch } } : {}));
  }

  private async practiceSpeak(): Promise<void> {
    const p = this.state.practice;
    if (!p) return;
    const run = ++this.practiceRun;
    this.patchPractice({ status: 'thinking' });
    let line: { text: string; audio: string; rate: number };
    try {
      line = await this.api.post('/api/npc', { lang: p.lang, gender: p.gender, scenario: p.scenario, history: this.practiceHistory.slice(-16) });
    } catch (err) {
      if (run !== this.practiceRun) return;
      this.patchPractice({ status: 'listening' });
      this.toast(this.tr('Practice partner: {message}', { message: (err as Error).message }), 'error');
      return;
    }
    if (run !== this.practiceRun || !this.state.practice) return;
    this.practiceHistory.push({ who: 'npc', text: line.text });
    // Wait until my own translation has finished playing, as a person would.
    while (this.player.playing && run === this.practiceRun) await sleep(150);
    if (run !== this.practiceRun) return;
    await this.practiceTurn(run, toCaptureRate(base64ToInt16(line.audio), line.rate || CAPTURE_RATE));
  }

  /** The practice partner "speaks": its voice streams into the translator in real time. */
  private async practiceTurn(run: number, pcm: Int16Array): Promise<void> {
    const s = this.state;
    const p = s.practice!;
    const source = getLanguage(p.lang);
    const target = getLanguage(s.settings.lang);
    const provider: ProviderId = s.provider === 'eleven-auto' ? 'eleven' : s.provider;
    const providerName = modelName(provider, this.ui);
    const support = pairSupport(provider, source, target, this.ui);
    const turn: Turn = {
      id: uid(),
      mine: false,
      provider,
      label: support.label,
      srcLang: source.id,
      tgtLang: target.id,
      source: '',
      translation: '',
      status: 'connecting',
      startedAt: Date.now(),
      practice: true,
    };
    this.addTurn(turn);
    this.store.set({ partnerTurnLive: true });
    this.patchPractice({ status: 'speaking' });
    const end = (patch: Partial<Turn>) => {
      if (run !== this.practiceRun) return;
      this.practiceSession = null;
      this.endSmooth(turn.id);
      this.patchTurn(turn.id, patch);
      this.store.set({ partnerTurnLive: false });
      this.patchPractice({ status: 'listening' });
    };
    if (!support.ok || !this.isUsable(provider)) {
      this.practicePlayer.enqueue(pcm, CAPTURE_RATE);
      end({ status: 'error', error: support.notes[0] ?? this.tr("{provider} isn't set up yet — its API key is missing on the server (see Settings).", { provider: providerName }) });
      return;
    }

    const m = { start: performance.now(), first: 0, last: 0, end: 0, samples: 0, rate: 24000 };
    const session = createSession(
      provider,
      { source, target, support, voice: voiceFor(s.settings.speakerVoices, source.id), api: this.api },
      {
        onTranscript: (t) => {
          if (run === this.practiceRun) this.patchTurn(turn.id, { source: t.source, translation: t.translation });
        },
        onAudio: (out, rate) => {
          if (run !== this.practiceRun) return;
          const now = performance.now();
          if (!m.first) {
            m.first = now;
            this.patchTurn(turn.id, { hasAudio: true });
          }
          m.last = now;
          m.samples += out.length;
          m.rate = rate;
          this.remember(turn.id, out, rate);
          this.playTranslation(turn.id, provider, out, rate);
        },
        onError: (message) => {
          if (run !== this.practiceRun) return;
          this.patchTurn(turn.id, { error: message });
          this.toast(message, 'error');
        },
        onInfo: (message) => this.toast(message),
      },
    );
    this.practiceSession = session;
    let failed: string | null = null;
    const started = session.start().then(
      () => {
        if (run === this.practiceRun) this.patchTurn(turn.id, { status: 'live' });
      },
      (err: unknown) => {
        failed = err instanceof Error ? err.message : String(err);
      },
    );

    // Its own voice plays quietly while the translation streams, like hearing them across the table.
    this.practicePlayer.enqueue(pcm, CAPTURE_RATE);
    const frames: Int16Array[] = [];
    for (let i = 0; i < pcm.length; i += FRAME_SAMPLES) frames.push(pcm.slice(i, i + FRAME_SAMPLES));
    for (let i = 0; i < 6; i++) frames.push(new Int16Array(FRAME_SAMPLES)); // a short pause after the last word
    const t0 = performance.now();
    for (let i = 0; i < frames.length && run === this.practiceRun && !failed; i++) {
      session.sendAudio(frames[i]);
      const wait = t0 + (i + 1) * FRAME_MS - performance.now();
      if (wait > 0) await sleep(wait);
    }
    await started;
    if (run !== this.practiceRun) {
      session.close();
      return;
    }
    if (failed) {
      session.close();
      const message = `${providerName}: ${failed}`;
      this.toast(message, 'error');
      end({ status: 'error', error: message });
      return;
    }
    m.end = performance.now();
    this.patchTurn(turn.id, { status: 'finishing' });
    try {
      await session.finish();
    } catch {
      session.close();
    }
    const metrics: TurnMetrics = { tailMs: m.last > m.end ? m.last - m.end : 0 };
    if (m.first) metrics.firstAudioMs = m.first - m.start;
    if (m.samples) metrics.audioSec = m.samples / m.rate;
    end({ status: 'done', metrics });
  }

  // ───────────────────────────── playback ─────────────────────────────

  /**
   * Translated sound for the listener. On two phones Gemini's is held for the chosen delay (Live: not
   * at all) so its bursts play as fluent speech; Eleven's comes as one reply and plays at once. On
   * one phone it already waited for the speaker to tap Done, so it plays straight away.
   */
  private playTranslation(turnId: string, provider: ProviderId | undefined, pcm: Int16Array, rate: number): void {
    if (this.solo) {
      this.player.enqueue(pcm, rate);
      return;
    }
    let held = this.smooth.get(turnId);
    if (!held) {
      const delayed = usesDelay(provider ?? this.state.provider);
      held = { feed: new SmoothFeed(this.player, delayed ? this.state.delays.gemini : 0), delayed };
      this.smooth.set(turnId, held);
    }
    held.feed.push(pcm, rate);
  }

  /** The turn is over: play whatever is still gathered. */
  private endSmooth(turnId: string): void {
    this.smooth.get(turnId)?.feed.flush();
    this.smooth.delete(turnId);
  }

  private dropSmooth(): void {
    for (const { feed } of this.smooth.values()) feed.drop();
    this.smooth.clear();
  }

  // ───────────────────────────── replay ─────────────────────────────

  private remember(id: string, pcm: Int16Array, rate: number): void {
    let r = this.replay.get(id);
    if (!r) {
      r = { rate, chunks: [], samples: 0 };
      this.replay.set(id, r);
      while (this.replay.size > 12) this.replay.delete(this.replay.keys().next().value as string);
    }
    if (r.samples > rate * 120) return; // cap 2 min per turn
    r.chunks.push(pcm);
    r.samples += pcm.length;
  }

  canReplay(id: string): boolean {
    return this.replay.has(id);
  }

  replayTurn(id: string): void {
    const r = this.replay.get(id);
    if (!r) return;
    void this.player.resume();
    this.player.stop();
    for (const c of r.chunks) this.player.enqueue(c, r.rate);
  }

  // ───────────────────────────── helpers ─────────────────────────────

  private addTurn(turn: Turn): void {
    this.store.set((s) => ({ turns: [...s.turns.slice(-60), turn] }));
  }

  /** The last two things said, in `lang` (what was said, or its translation): helps DeepL with pronouns and tone. */
  private recentContext(lang: string): string | undefined {
    const lines: string[] = [];
    for (let i = this.state.turns.length - 1; i >= 0 && lines.length < 2; i--) {
      const t = this.state.turns[i];
      if (t.status !== 'done') continue;
      const text = t.srcLang === lang ? t.source : t.tgtLang === lang ? t.translation : '';
      if (text.trim()) lines.unshift(text.trim());
    }
    return lines.length ? lines.join('\n').slice(-1000) : undefined;
  }

  private findTurn(id: string): Turn | undefined {
    return this.state.turns.find((t) => t.id === id);
  }

  private patchTurn(id: string, patch: Partial<Turn>): void {
    this.store.set((s) => ({ turns: s.turns.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  }

  toast(text: string, kind: 'info' | 'error' = 'info'): void {
    const id = ++this.toastSeq;
    this.store.set({ toast: { id, text, kind } });
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      if (this.state.toast?.id === id) this.store.set({ toast: null });
    }, kind === 'error' ? 7000 : 3500);
  }

  dismissToast(): void {
    this.store.set({ toast: null });
  }

  private poll(): void {
    const playing = this.player.playing || this.practicePlayer.playing;
    if (playing !== this.state.playing) this.store.set({ playing });
  }
}

function isDelay(ms: unknown): ms is Delay {
  return DELAYS.includes(ms as Delay);
}

function isProvider(id: unknown): id is ProviderId {
  return id === 'gemini' || id === 'eleven' || id === 'eleven-auto' || id === 'deepl' || id === 'echo';
}

/** A delays object from storage or the other phone, if it is a valid one. */
function readDelays(x: unknown): Delays | null {
  const d = x as Partial<Delays> | null;
  return d && isDelay(d.gemini) ? { gemini: d.gemini } : null;
}

/** "Gemini", "Eleven", "Eleven Auto", or the connection test in the reader's language. */
export function modelName(provider: ProviderId, ui: Ui): string {
  return PROVIDERS.find((p) => p.id === provider)?.name ?? t(ui, 'Connection test (no AI)');
}

/** "Live", "2 s", "4 s" in the reader's language. */
export function delayLabel(ms: Delay, ui: Ui): string {
  return ms === 0 ? t(ui, 'Live') : t(ui, '{n} s', { n: ms / 1000 });
}

/** Linear resampling to the 16 kHz the translators take. */
function toCaptureRate(pcm: Int16Array, rate: number): Int16Array {
  if (rate === CAPTURE_RATE) return pcm;
  const ratio = rate / CAPTURE_RATE;
  const out = new Int16Array(Math.floor(pcm.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const x = i * ratio;
    const j = Math.floor(x);
    const f = x - j;
    out[i] = Math.round(pcm[j] * (1 - f) + (pcm[Math.min(j + 1, pcm.length - 1)] ?? 0) * f);
  }
  return out;
}

function micErrorText(err: unknown, ui: Ui): string {
  const name = (err as { name?: string })?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return t(ui, 'Microphone access is blocked. Allow it in the browser settings, then tap Talk.');
  if (name === 'NotFoundError') return t(ui, 'No microphone found.');
  if (!window.isSecureContext) return t(ui, 'The microphone needs HTTPS.');
  return t(ui, 'Microphone error: {message}', { message: (err as Error)?.message ?? String(err) });
}
