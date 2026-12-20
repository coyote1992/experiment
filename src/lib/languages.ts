import { langName, t, type Ui } from './i18n';

/**
 * The translator: Gemini (translates while you speak), Eleven (Eleven Realtime Max: translates each
 * turn once you tap Done), Eleven Auto (one phone, hands-free: the model itself decides when each
 * person has finished), or 'echo', the connection test that sends your voice untranslated.
 */
export type ProviderId = 'gemini' | 'eleven' | 'eleven-auto' | 'echo';
export type ModelId = Exclude<ProviderId, 'echo'>;
/** The API key a model needs on the server. */
export type KeyId = 'gemini' | 'eleven';
export function keyOf(id: ModelId): KeyId {
  return id === 'gemini' ? 'gemini' : 'eleven';
}

/**
 * How a person sounds after translation, chosen by the language they speak (so the Turkish
 * speaker keeps a female voice in English, the English speaker a male one in Turkish).
 * 'speaker' = mimic the person who is talking.
 */
export type VoiceChoice = 'female' | 'male' | 'speaker';
// Turkish speaker female, English and Hungarian speakers male (the app owner's side); Italian speakers sound like themselves.
const DEFAULT_VOICES: Record<string, VoiceChoice> = { tr: 'female', en: 'male', hu: 'male' };

export function voiceFor(voices: Record<string, VoiceChoice> | undefined, speakerLang: string): VoiceChoice {
  return voices?.[speakerLang] ?? DEFAULT_VOICES[speakerLang] ?? 'speaker';
}

export interface Language {
  id: string;
  name: string; // English name
  tr: string; // Turkish name (for the Turkish interface)
  hu: string; // Hungarian name, lower case as inside a sentence ("angol")
  it: string; // Italian name, lower case as inside a sentence ("inglese")
  native: string;
  flag: string;
  tts: string; // BCP-47 used for the phone's own speech synthesis
  gemini?: string; // Gemini 4 Live Translate targetLanguageCode
  // Eleven Realtime speaks the same 90+ languages as Eleven v4, every one of these included.
}

// Codes come from each provider's documentation (December 2026).
export const LANGUAGES: Language[] = [
  { id: 'en', name: 'English', tr: 'İngilizce', hu: 'angol', it: 'inglese', native: 'English', flag: '🇬🇧', tts: 'en-US', gemini: 'en' },
  { id: 'tr', name: 'Turkish', tr: 'Türkçe', hu: 'török', it: 'turco', native: 'Türkçe', flag: '🇹🇷', tts: 'tr-TR', gemini: 'tr' },
  { id: 'hu', name: 'Hungarian', tr: 'Macarca', hu: 'magyar', it: 'ungherese', native: 'Magyar', flag: '🇭🇺', tts: 'hu-HU', gemini: 'hu' },
  { id: 'de', name: 'German', tr: 'Almanca', hu: 'német', it: 'tedesco', native: 'Deutsch', flag: '🇩🇪', tts: 'de-DE', gemini: 'de' },
  { id: 'es', name: 'Spanish', tr: 'İspanyolca', hu: 'spanyol', it: 'spagnolo', native: 'Español', flag: '🇪🇸', tts: 'es-ES', gemini: 'es' },
  { id: 'fr', name: 'French', tr: 'Fransızca', hu: 'francia', it: 'francese', native: 'Français', flag: '🇫🇷', tts: 'fr-FR', gemini: 'fr' },
  { id: 'it', name: 'Italian', tr: 'İtalyanca', hu: 'olasz', it: 'italiano', native: 'Italiano', flag: '🇮🇹', tts: 'it-IT', gemini: 'it' },
  { id: 'pt', name: 'Portuguese', tr: 'Portekizce', hu: 'portugál', it: 'portoghese', native: 'Português', flag: '🇧🇷', tts: 'pt-BR', gemini: 'pt-BR' },
  { id: 'nl', name: 'Dutch', tr: 'Felemenkçe', hu: 'holland', it: 'olandese', native: 'Nederlands', flag: '🇳🇱', tts: 'nl-NL', gemini: 'nl' },
  { id: 'pl', name: 'Polish', tr: 'Lehçe', hu: 'lengyel', it: 'polacco', native: 'Polski', flag: '🇵🇱', tts: 'pl-PL', gemini: 'pl' },
  { id: 'cs', name: 'Czech', tr: 'Çekçe', hu: 'cseh', it: 'ceco', native: 'Čeština', flag: '🇨🇿', tts: 'cs-CZ', gemini: 'cs' },
  { id: 'sk', name: 'Slovak', tr: 'Slovakça', hu: 'szlovák', it: 'slovacco', native: 'Slovenčina', flag: '🇸🇰', tts: 'sk-SK', gemini: 'sk' },
  { id: 'ro', name: 'Romanian', tr: 'Rumence', hu: 'román', it: 'rumeno', native: 'Română', flag: '🇷🇴', tts: 'ro-RO', gemini: 'ro' },
  { id: 'hr', name: 'Croatian', tr: 'Hırvatça', hu: 'horvát', it: 'croato', native: 'Hrvatski', flag: '🇭🇷', tts: 'hr-HR', gemini: 'hr' },
  { id: 'bg', name: 'Bulgarian', tr: 'Bulgarca', hu: 'bolgár', it: 'bulgaro', native: 'Български', flag: '🇧🇬', tts: 'bg-BG', gemini: 'bg' },
  { id: 'el', name: 'Greek', tr: 'Yunanca', hu: 'görög', it: 'greco', native: 'Ελληνικά', flag: '🇬🇷', tts: 'el-GR', gemini: 'el' },
  { id: 'uk', name: 'Ukrainian', tr: 'Ukraynaca', hu: 'ukrán', it: 'ucraino', native: 'Українська', flag: '🇺🇦', tts: 'uk-UA', gemini: 'uk' },
  { id: 'ru', name: 'Russian', tr: 'Rusça', hu: 'orosz', it: 'russo', native: 'Русский', flag: '🇷🇺', tts: 'ru-RU', gemini: 'ru' },
  { id: 'sv', name: 'Swedish', tr: 'İsveççe', hu: 'svéd', it: 'svedese', native: 'Svenska', flag: '🇸🇪', tts: 'sv-SE', gemini: 'sv' },
  { id: 'ar', name: 'Arabic', tr: 'Arapça', hu: 'arab', it: 'arabo', native: 'العربية', flag: '🇸🇦', tts: 'ar-SA', gemini: 'ar' },
  { id: 'hi', name: 'Hindi', tr: 'Hintçe', hu: 'hindi', it: 'hindi', native: 'हिन्दी', flag: '🇮🇳', tts: 'hi-IN', gemini: 'hi' },
  { id: 'zh', name: 'Chinese', tr: 'Çince', hu: 'kínai', it: 'cinese', native: '中文', flag: '🇨🇳', tts: 'zh-CN', gemini: 'zh-Hans' },
  { id: 'ja', name: 'Japanese', tr: 'Japonca', hu: 'japán', it: 'giapponese', native: '日本語', flag: '🇯🇵', tts: 'ja-JP', gemini: 'ja' },
  { id: 'ko', name: 'Korean', tr: 'Korece', hu: 'koreai', it: 'coreano', native: '한국어', flag: '🇰🇷', tts: 'ko-KR', gemini: 'ko' },
  { id: 'vi', name: 'Vietnamese', tr: 'Vietnamca', hu: 'vietnámi', it: 'vietnamita', native: 'Tiếng Việt', flag: '🇻🇳', tts: 'vi-VN', gemini: 'vi' },
];

export function getLanguage(id: string | undefined | null): Language {
  return LANGUAGES.find((l) => l.id === id) ?? LANGUAGES.find((l) => l.id === 'en')!;
}

/** The four languages the app is built around: one tap away everywhere; the rest are under "More languages". */
export const MAIN_LANGUAGES = ['en', 'tr', 'hu', 'it'];

/** First-visit language: a Turkish, Hungarian or Italian phone starts in that language, any other in English. */
export function guessLanguage(): string {
  const nav = (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || 'en';
  const code = nav.toLowerCase().split('-')[0];
  return MAIN_LANGUAGES.includes(code) ? code : 'en';
}

/** The usual other side of the conversation for a speaker of `lang`. */
export function defaultPartnerLanguage(lang: string): string {
  return lang === 'tr' ? 'en' : 'tr';
}

/** The models in the switch, each on its most advanced version. `solo`: offered on one phone only. */
export const PROVIDERS: { id: ModelId; name: string; model: string; solo?: boolean }[] = [
  { id: 'gemini', name: 'Gemini', model: 'Gemini 4 Live Translate' },
  { id: 'eleven', name: 'Eleven', model: 'Eleven Realtime Max · tap Talk and Done' },
  { id: 'eleven-auto', name: 'Eleven Auto', model: 'Eleven Realtime Max · decides the turns itself', solo: true },
];

export interface PairSupport {
  ok: boolean;
  /** Short label of the model, shown under each sentence. */
  label: string;
  /** Human-readable notes/limitations to show in the UI. */
  notes: string[];
}

/** What a model does with a language pair. */
export function pairSupport(provider: ProviderId, _src: Language, tgt: Language, ui: Ui = 'en'): PairSupport {
  const T = (en: string, l?: Language) => t(ui, en, l ? { lang: langName(l, ui) } : undefined);
  if (provider === 'echo') return { ok: true, label: 'Connection test (no AI)', notes: [T('Your own voice is sent without translation.')] };
  if (provider === 'gemini') {
    if (!tgt.gemini) return { ok: false, label: 'Gemini', notes: [T('Gemini cannot translate into {lang}.', tgt)] };
    return { ok: true, label: 'Gemini 4 Live', notes: [] };
  }
  return { ok: true, label: provider === 'eleven-auto' ? 'Eleven Auto' : 'Eleven Realtime Max', notes: [] };
}

/**
 * How long the listener's phone waits before playing Gemini's translation: 0 plays it the moment it
 * arrives; 2000 / 4000 gather up to that much first, so Gemini's bursts join into fluent speech.
 * Eleven speaks each turn in one go once it is over, so it always plays at once.
 */
export type Delay = 0 | 2000 | 4000;
export const DELAYS: Delay[] = [0, 2000, 4000];
export type Delays = { gemini: Delay };
export const DEFAULT_DELAYS: Delays = { gemini: 2000 };

/** Whether the delay switch applies (Gemini, and the connection test, which streams the same way). */
export function usesDelay(provider: ProviderId): boolean {
  return provider === 'gemini' || provider === 'echo';
}

/**
 * Eleven Auto (one phone): how the model decides that someone has finished speaking. These go to
 * Eleven Realtime as its turn-detection settings when the session starts.
 */
export type Eagerness = 'high' | 'medium' | 'low';
export const EAGERNESS: Eagerness[] = ['high', 'medium', 'low'];
/** English keys for the interface (translated with t()). */
export const EAGERNESS_LABELS: Record<Eagerness, string> = { high: 'Eager', medium: 'Normal', low: 'Patient' };
export const EAGERNESS_HINTS: Record<Eagerness, string> = {
  high: 'Translates at the first pause: fastest, but may cut in',
  medium: 'Waits for a natural end of the sentence',
  low: 'Lets you pause and think before it translates',
};
export type SilenceMs = 300 | 500 | 800 | 1200;
export const SILENCES: SilenceMs[] = [300, 500, 800, 1200];
export type Sensitivity = 'low' | 'normal' | 'high';
export const SENSITIVITIES: Sensitivity[] = ['low', 'normal', 'high'];
export interface AutoSettings {
  /** 'semantic': it judges from what is said whether the person has finished; 'silence': a fixed pause. */
  detect: 'semantic' | 'silence';
  /** Semantic: Eager answers at the first chance, Patient lets people pause and think. */
  eagerness: Eagerness;
  /** Silence: how long a pause ends the turn. */
  silenceMs: SilenceMs;
  /** Silence: how loud a sound must be to count as speech (low = only clear, close speech). */
  sensitivity: Sensitivity;
  /** One session speaks both directions, so it has one voice. */
  voice: 'female' | 'male';
  /** Which person's language the speech recognition is tuned to (Eleven takes one language hint). */
  hint: 'me' | 'other';
}
export const DEFAULT_AUTO: AutoSettings = { detect: 'semantic', eagerness: 'medium', silenceMs: 800, sensitivity: 'normal', voice: 'female', hint: 'me' };

/** Language code for Eleven's speech-recognition hint ("en", "es", "pt-br", …). */
export function elevenCode(lang: Language): string {
  return lang.id === 'pt' ? 'pt-br' : lang.id;
}
