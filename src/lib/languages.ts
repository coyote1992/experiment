import { langName, t, type Ui } from './i18n';

/** The translator: Gemini, or 'echo', the connection test that sends your voice untranslated. */
export type ProviderId = 'gemini' | 'echo';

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
}

// Gemini codes from the Live Translate documentation (December 2026).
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

export interface PairSupport {
  ok: boolean;
  /** Short label of the translator, shown under each sentence (only for the connection test). */
  label: string;
  /** Human-readable notes/limitations to show in the UI. */
  notes: string[];
}

export function pairSupport(provider: ProviderId, tgt: Language, ui: Ui = 'en'): PairSupport {
  if (provider === 'echo') return { ok: true, label: 'Connection test (no AI)', notes: [t(ui, 'Your own voice is sent without translation.')] };
  if (!tgt.gemini) return { ok: false, label: 'Gemini', notes: [t(ui, 'Gemini cannot translate into {lang}.', { lang: langName(tgt, ui) })] };
  return { ok: true, label: 'Gemini', notes: [] };
}

/**
 * How long the listener's phone waits before playing the translation: 0 plays Gemini's voice the
 * moment it arrives; 2000 / 4000 gather up to that much first, so its bursts join into fluent speech.
 */
export type Delay = 0 | 2000 | 4000;
export const DELAYS: Delay[] = [0, 2000, 4000];
export const DEFAULT_DELAY: Delay = 2000;
