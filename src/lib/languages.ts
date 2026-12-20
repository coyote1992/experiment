import { langName, t, type Ui } from './i18n';

/** The translator: Gemini or Palabra, or 'echo', the connection test that sends your voice untranslated. */
export type ProviderId = 'gemini' | 'palabra' | 'echo';
export type ModelId = Exclude<ProviderId, 'echo'>;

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
  palabra?: { src?: string; tgt?: string };
  delta2?: { src: string; tgt: string }; // Palabra Delta2 (its newest model) supports only a few languages
}

// Codes come from each provider's documentation (December 2026).
export const LANGUAGES: Language[] = [
  { id: 'en', name: 'English', tr: 'İngilizce', hu: 'angol', it: 'inglese', native: 'English', flag: '🇬🇧', tts: 'en-US', gemini: 'en', palabra: { src: 'en', tgt: 'en-us' }, delta2: { src: 'en', tgt: 'en' } },
  { id: 'tr', name: 'Turkish', tr: 'Türkçe', hu: 'török', it: 'turco', native: 'Türkçe', flag: '🇹🇷', tts: 'tr-TR', gemini: 'tr', palabra: { src: 'tr', tgt: 'tr' } },
  { id: 'hu', name: 'Hungarian', tr: 'Macarca', hu: 'magyar', it: 'ungherese', native: 'Magyar', flag: '🇭🇺', tts: 'hu-HU', gemini: 'hu', palabra: { src: 'hu', tgt: 'hu' } },
  { id: 'de', name: 'German', tr: 'Almanca', hu: 'német', it: 'tedesco', native: 'Deutsch', flag: '🇩🇪', tts: 'de-DE', gemini: 'de', palabra: { src: 'de', tgt: 'de' }, delta2: { src: 'de', tgt: 'de' } },
  { id: 'es', name: 'Spanish', tr: 'İspanyolca', hu: 'spanyol', it: 'spagnolo', native: 'Español', flag: '🇪🇸', tts: 'es-ES', gemini: 'es', palabra: { src: 'es', tgt: 'es' }, delta2: { src: 'es', tgt: 'es' } },
  { id: 'fr', name: 'French', tr: 'Fransızca', hu: 'francia', it: 'francese', native: 'Français', flag: '🇫🇷', tts: 'fr-FR', gemini: 'fr', palabra: { src: 'fr', tgt: 'fr' }, delta2: { src: 'fr', tgt: 'fr' } },
  { id: 'it', name: 'Italian', tr: 'İtalyanca', hu: 'olasz', it: 'italiano', native: 'Italiano', flag: '🇮🇹', tts: 'it-IT', gemini: 'it', palabra: { src: 'it', tgt: 'it' }, delta2: { src: 'it', tgt: 'it' } },
  { id: 'pt', name: 'Portuguese', tr: 'Portekizce', hu: 'portugál', it: 'portoghese', native: 'Português', flag: '🇧🇷', tts: 'pt-BR', gemini: 'pt-BR', palabra: { src: 'pt', tgt: 'pt-br' }, delta2: { src: 'pt', tgt: 'pt-la' } },
  { id: 'nl', name: 'Dutch', tr: 'Felemenkçe', hu: 'holland', it: 'olandese', native: 'Nederlands', flag: '🇳🇱', tts: 'nl-NL', gemini: 'nl', palabra: { src: 'nl', tgt: 'nl' }, delta2: { src: 'nl', tgt: 'nl' } },
  { id: 'pl', name: 'Polish', tr: 'Lehçe', hu: 'lengyel', it: 'polacco', native: 'Polski', flag: '🇵🇱', tts: 'pl-PL', gemini: 'pl', palabra: { src: 'pl', tgt: 'pl' } },
  { id: 'cs', name: 'Czech', tr: 'Çekçe', hu: 'cseh', it: 'ceco', native: 'Čeština', flag: '🇨🇿', tts: 'cs-CZ', gemini: 'cs', palabra: { src: 'cs', tgt: 'cs' } },
  { id: 'sk', name: 'Slovak', tr: 'Slovakça', hu: 'szlovák', it: 'slovacco', native: 'Slovenčina', flag: '🇸🇰', tts: 'sk-SK', gemini: 'sk', palabra: { src: 'sk', tgt: 'sk' } },
  { id: 'ro', name: 'Romanian', tr: 'Rumence', hu: 'román', it: 'rumeno', native: 'Română', flag: '🇷🇴', tts: 'ro-RO', gemini: 'ro', palabra: { src: 'ro', tgt: 'ro' } },
  { id: 'hr', name: 'Croatian', tr: 'Hırvatça', hu: 'horvát', it: 'croato', native: 'Hrvatski', flag: '🇭🇷', tts: 'hr-HR', gemini: 'hr', palabra: { src: 'hr', tgt: 'hr' } },
  { id: 'bg', name: 'Bulgarian', tr: 'Bulgarca', hu: 'bolgár', it: 'bulgaro', native: 'Български', flag: '🇧🇬', tts: 'bg-BG', gemini: 'bg', palabra: { src: 'bg', tgt: 'bg' } },
  { id: 'el', name: 'Greek', tr: 'Yunanca', hu: 'görög', it: 'greco', native: 'Ελληνικά', flag: '🇬🇷', tts: 'el-GR', gemini: 'el', palabra: { src: 'el', tgt: 'el' } },
  { id: 'uk', name: 'Ukrainian', tr: 'Ukraynaca', hu: 'ukrán', it: 'ucraino', native: 'Українська', flag: '🇺🇦', tts: 'uk-UA', gemini: 'uk', palabra: { src: 'uk', tgt: 'uk' } },
  { id: 'ru', name: 'Russian', tr: 'Rusça', hu: 'orosz', it: 'russo', native: 'Русский', flag: '🇷🇺', tts: 'ru-RU', gemini: 'ru', palabra: { src: 'ru', tgt: 'ru' }, delta2: { src: 'ru', tgt: 'ru' } },
  { id: 'sv', name: 'Swedish', tr: 'İsveççe', hu: 'svéd', it: 'svedese', native: 'Svenska', flag: '🇸🇪', tts: 'sv-SE', gemini: 'sv', palabra: { src: 'sv', tgt: 'sv' } },
  { id: 'ar', name: 'Arabic', tr: 'Arapça', hu: 'arab', it: 'arabo', native: 'العربية', flag: '🇸🇦', tts: 'ar-SA', gemini: 'ar', palabra: { src: 'ar', tgt: 'ar-sa' } },
  { id: 'hi', name: 'Hindi', tr: 'Hintçe', hu: 'hindi', it: 'hindi', native: 'हिन्दी', flag: '🇮🇳', tts: 'hi-IN', gemini: 'hi', palabra: { src: 'hi', tgt: 'hi' } },
  { id: 'zh', name: 'Chinese', tr: 'Çince', hu: 'kínai', it: 'cinese', native: '中文', flag: '🇨🇳', tts: 'zh-CN', gemini: 'zh-Hans', palabra: { src: 'zh', tgt: 'zh' } },
  { id: 'ja', name: 'Japanese', tr: 'Japonca', hu: 'japán', it: 'giapponese', native: '日本語', flag: '🇯🇵', tts: 'ja-JP', gemini: 'ja', palabra: { src: 'ja', tgt: 'ja' } },
  { id: 'ko', name: 'Korean', tr: 'Korece', hu: 'koreai', it: 'coreano', native: '한국어', flag: '🇰🇷', tts: 'ko-KR', gemini: 'ko', palabra: { src: 'ko', tgt: 'ko' } },
  { id: 'vi', name: 'Vietnamese', tr: 'Vietnamca', hu: 'vietnámi', it: 'vietnamita', native: 'Tiếng Việt', flag: '🇻🇳', tts: 'vi-VN', gemini: 'vi', palabra: { src: 'vi' } },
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

/** The two models, each always on its most advanced version. */
export const PROVIDERS: { id: ModelId; name: string; model: string }[] = [
  { id: 'gemini', name: 'Gemini', model: 'Gemini 4 Live Translate' },
  { id: 'palabra', name: 'Palabra', model: 'Palabra Delta2 (standard where Delta2 lacks the language)' },
];

export interface PairSupport {
  ok: boolean;
  /** Short label of the model actually used, e.g. "Palabra · Delta2" (shown under each sentence). */
  label: string;
  /** Human-readable notes/limitations to show in the UI. */
  notes: string[];
  palabraModel?: 'delta2' | 'standard';
}

/**
 * What a model does with a language pair. Palabra always takes its newest model, Delta2, when both
 * languages are on Delta2's list (EN, DE, ES, FR, IT, NL, PT, RU), and its standard model otherwise.
 */
export function pairSupport(provider: ProviderId, src: Language, tgt: Language, ui: Ui = 'en'): PairSupport {
  const T = (en: string, l?: Language) => t(ui, en, l ? { lang: langName(l, ui) } : undefined);
  if (provider === 'echo') return { ok: true, label: 'Connection test (no AI)', notes: [T('Your own voice is sent without translation.')] };
  if (provider === 'gemini') {
    if (!tgt.gemini) return { ok: false, label: 'Gemini', notes: [T('Gemini cannot translate into {lang}.', tgt)] };
    return { ok: true, label: 'Gemini 4 Live', notes: [] };
  }
  if (src.delta2 && tgt.delta2) return { ok: true, label: 'Palabra · Delta2', notes: [], palabraModel: 'delta2' };
  if (!src.palabra?.src) return { ok: false, label: 'Palabra', notes: [T('Palabra cannot recognise {lang}.', src)] };
  if (!tgt.palabra?.tgt) return { ok: false, label: 'Palabra', notes: [T('Palabra cannot speak {lang}.', tgt)] };
  return {
    ok: true,
    label: 'Palabra · Standard',
    notes: [T("Palabra's newest model (Delta2) doesn't support {lang}, so its standard model is used.", !src.delta2 ? src : tgt)],
    palabraModel: 'standard',
  };
}

/**
 * How long the listener's phone waits before playing the translation: 0 plays it the moment it
 * arrives; 2000 / 4000 gather up to that much first, so Gemini's bursts join into fluent speech.
 * Each model keeps its own: Gemini starts smoothed, Palabra (which speaks in whole phrases) live.
 */
export type Delay = 0 | 2000 | 4000;
export const DELAYS: Delay[] = [0, 2000, 4000];
export type Delays = Record<ModelId, Delay>;
export const DEFAULT_DELAYS: Delays = { gemini: 2000, palabra: 0 };

/** Which model's delay applies (the connection test uses Gemini's). */
export function delayModel(provider: ProviderId): ModelId {
  return provider === 'palabra' ? 'palabra' : 'gemini';
}
