export type ProviderId = 'gemini' | 'qwen' | 'palabra' | 'echo';

export interface Language {
  id: string;
  name: string; // English name
  native: string;
  flag: string;
  tts: string; // BCP-47 used for the phone's own speech synthesis
  gemini?: string; // Gemini 4 Live Translate targetLanguageCode
  qwen?: { code: string; audio: boolean }; // Qwen3.8 LiveTranslate: some targets are text-only
  palabra?: { src?: string; tgt?: string };
  delta2?: { src: string; tgt: string }; // Palabra Delta2 (newest model) supports only a few languages
}

// Codes come from each provider's documentation / SDK (December 2026).
export const LANGUAGES: Language[] = [
  { id: 'hu', name: 'Hungarian', native: 'Magyar', flag: '🇭🇺', tts: 'hu-HU', gemini: 'hu', qwen: { code: 'hu', audio: false }, palabra: { src: 'hu', tgt: 'hu' } },
  { id: 'en', name: 'English', native: 'English', flag: '🇬🇧', tts: 'en-US', gemini: 'en', qwen: { code: 'en', audio: true }, palabra: { src: 'en', tgt: 'en-us' }, delta2: { src: 'en', tgt: 'en' } },
  { id: 'de', name: 'German', native: 'Deutsch', flag: '🇩🇪', tts: 'de-DE', gemini: 'de', qwen: { code: 'de', audio: true }, palabra: { src: 'de', tgt: 'de' }, delta2: { src: 'de', tgt: 'de' } },
  { id: 'es', name: 'Spanish', native: 'Español', flag: '🇪🇸', tts: 'es-ES', gemini: 'es', qwen: { code: 'es', audio: true }, palabra: { src: 'es', tgt: 'es' }, delta2: { src: 'es', tgt: 'es' } },
  { id: 'fr', name: 'French', native: 'Français', flag: '🇫🇷', tts: 'fr-FR', gemini: 'fr', qwen: { code: 'fr', audio: true }, palabra: { src: 'fr', tgt: 'fr' }, delta2: { src: 'fr', tgt: 'fr' } },
  { id: 'it', name: 'Italian', native: 'Italiano', flag: '🇮🇹', tts: 'it-IT', gemini: 'it', qwen: { code: 'it', audio: true }, palabra: { src: 'it', tgt: 'it' }, delta2: { src: 'it', tgt: 'it' } },
  { id: 'pt', name: 'Portuguese', native: 'Português', flag: '🇧🇷', tts: 'pt-BR', gemini: 'pt-BR', qwen: { code: 'pt', audio: true }, palabra: { src: 'pt', tgt: 'pt-br' }, delta2: { src: 'pt', tgt: 'pt-la' } },
  { id: 'nl', name: 'Dutch', native: 'Nederlands', flag: '🇳🇱', tts: 'nl-NL', gemini: 'nl', qwen: { code: 'nl', audio: true }, palabra: { src: 'nl', tgt: 'nl' }, delta2: { src: 'nl', tgt: 'nl' } },
  { id: 'pl', name: 'Polish', native: 'Polski', flag: '🇵🇱', tts: 'pl-PL', gemini: 'pl', qwen: { code: 'pl', audio: true }, palabra: { src: 'pl', tgt: 'pl' } },
  { id: 'cs', name: 'Czech', native: 'Čeština', flag: '🇨🇿', tts: 'cs-CZ', gemini: 'cs', qwen: { code: 'cs', audio: true }, palabra: { src: 'cs', tgt: 'cs' } },
  { id: 'sk', name: 'Slovak', native: 'Slovenčina', flag: '🇸🇰', tts: 'sk-SK', gemini: 'sk', qwen: { code: 'sk', audio: false }, palabra: { src: 'sk', tgt: 'sk' } },
  { id: 'ro', name: 'Romanian', native: 'Română', flag: '🇷🇴', tts: 'ro-RO', gemini: 'ro', qwen: { code: 'ro', audio: false }, palabra: { src: 'ro', tgt: 'ro' } },
  { id: 'hr', name: 'Croatian', native: 'Hrvatski', flag: '🇭🇷', tts: 'hr-HR', gemini: 'hr', qwen: { code: 'hr', audio: false }, palabra: { src: 'hr', tgt: 'hr' } },
  { id: 'bg', name: 'Bulgarian', native: 'Български', flag: '🇧🇬', tts: 'bg-BG', gemini: 'bg', qwen: { code: 'bg', audio: false }, palabra: { src: 'bg', tgt: 'bg' } },
  { id: 'el', name: 'Greek', native: 'Ελληνικά', flag: '🇬🇷', tts: 'el-GR', gemini: 'el', qwen: { code: 'el', audio: false }, palabra: { src: 'el', tgt: 'el' } },
  { id: 'uk', name: 'Ukrainian', native: 'Українська', flag: '🇺🇦', tts: 'uk-UA', gemini: 'uk', qwen: { code: 'uk', audio: false }, palabra: { src: 'uk', tgt: 'uk' } },
  { id: 'ru', name: 'Russian', native: 'Русский', flag: '🇷🇺', tts: 'ru-RU', gemini: 'ru', qwen: { code: 'ru', audio: true }, palabra: { src: 'ru', tgt: 'ru' }, delta2: { src: 'ru', tgt: 'ru' } },
  { id: 'tr', name: 'Turkish', native: 'Türkçe', flag: '🇹🇷', tts: 'tr-TR', gemini: 'tr', qwen: { code: 'tr', audio: true }, palabra: { src: 'tr', tgt: 'tr' } },
  { id: 'sv', name: 'Swedish', native: 'Svenska', flag: '🇸🇪', tts: 'sv-SE', gemini: 'sv', qwen: { code: 'sv', audio: true }, palabra: { src: 'sv', tgt: 'sv' } },
  { id: 'ar', name: 'Arabic', native: 'العربية', flag: '🇸🇦', tts: 'ar-SA', gemini: 'ar', qwen: { code: 'ar', audio: true }, palabra: { src: 'ar', tgt: 'ar-sa' } },
  { id: 'hi', name: 'Hindi', native: 'हिन्दी', flag: '🇮🇳', tts: 'hi-IN', gemini: 'hi', qwen: { code: 'hi', audio: true }, palabra: { src: 'hi', tgt: 'hi' } },
  { id: 'zh', name: 'Chinese', native: '中文', flag: '🇨🇳', tts: 'zh-CN', gemini: 'zh-Hans', qwen: { code: 'zh', audio: true }, palabra: { src: 'zh', tgt: 'zh' } },
  { id: 'ja', name: 'Japanese', native: '日本語', flag: '🇯🇵', tts: 'ja-JP', gemini: 'ja', qwen: { code: 'ja', audio: true }, palabra: { src: 'ja', tgt: 'ja' } },
  { id: 'ko', name: 'Korean', native: '한국어', flag: '🇰🇷', tts: 'ko-KR', gemini: 'ko', qwen: { code: 'ko', audio: true }, palabra: { src: 'ko', tgt: 'ko' } },
  { id: 'vi', name: 'Vietnamese', native: 'Tiếng Việt', flag: '🇻🇳', tts: 'vi-VN', gemini: 'vi', qwen: { code: 'vi', audio: true }, palabra: { src: 'vi' } },
];

export function getLanguage(id: string | undefined | null): Language {
  return LANGUAGES.find((l) => l.id === id) ?? LANGUAGES[1];
}

export function guessLanguage(): string {
  const nav = (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || 'en';
  const base = nav.toLowerCase().split('-')[0];
  return LANGUAGES.some((l) => l.id === base) ? base : 'en';
}

export const PROVIDERS: { id: ProviderId; name: string; model: string }[] = [
  { id: 'gemini', name: 'Gemini', model: 'Gemini 4 Live Translate' },
  { id: 'qwen', name: 'Qwen', model: 'Qwen3.8 LiveTranslate' },
  { id: 'palabra', name: 'Palabra', model: 'Palabra Delta2 / Standard' },
];

export type PalabraModelPref = 'auto' | 'standard';

export interface PairSupport {
  ok: boolean;
  /** Short label of the model actually used, e.g. "Palabra · Delta2". */
  label: string;
  /** Human-readable notes/limitations to show in the UI. */
  notes: string[];
  /** Qwen gives text only for this target: the listener's phone reads it aloud. */
  ttsFallback: boolean;
  palabraModel?: 'delta2' | 'standard';
}

export function pairSupport(provider: ProviderId, src: Language, tgt: Language, palabraPref: PalabraModelPref = 'auto'): PairSupport {
  if (provider === 'echo') {
    return { ok: true, label: 'Connection test (no AI)', notes: ['Your own voice is sent without translation.'], ttsFallback: false };
  }
  if (provider === 'gemini') {
    if (!tgt.gemini) return { ok: false, label: 'Gemini', notes: [`Gemini cannot translate into ${tgt.name}.`], ttsFallback: false };
    return { ok: true, label: 'Gemini 4 Live', notes: [], ttsFallback: false };
  }
  if (provider === 'qwen') {
    if (!tgt.qwen) return { ok: false, label: 'Qwen', notes: [`Qwen cannot translate into ${tgt.name}.`], ttsFallback: false };
    const notes: string[] = [];
    if (!src.qwen) notes.push(`Qwen does not list ${src.name} as a source language.`);
    const tts = !tgt.qwen.audio;
    if (tts) notes.push(`Qwen outputs ${tgt.name} as text only — the listener's phone reads it aloud.`);
    return { ok: true, label: tts ? 'Qwen3.8 · text + phone voice' : 'Qwen3.8 Live', notes, ttsFallback: tts };
  }
  // palabra
  const canDelta2 = Boolean(src.delta2 && tgt.delta2);
  if (palabraPref === 'auto' && canDelta2) {
    return { ok: true, label: 'Palabra · Delta2', notes: [], ttsFallback: false, palabraModel: 'delta2' };
  }
  if (!src.palabra?.src) return { ok: false, label: 'Palabra', notes: [`Palabra cannot recognise ${src.name}.`], ttsFallback: false };
  if (!tgt.palabra?.tgt) return { ok: false, label: 'Palabra', notes: [`Palabra cannot speak ${tgt.name}.`], ttsFallback: false };
  const notes: string[] = [];
  if (palabraPref === 'auto' && !canDelta2) {
    const missing = !src.delta2 ? src : tgt;
    notes.push(`Palabra's newest model (Delta2) doesn't support ${missing.name}, so its standard model is used.`);
  }
  return { ok: true, label: 'Palabra · Standard', notes, ttsFallback: false, palabraModel: 'standard' };
}
