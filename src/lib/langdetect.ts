/**
 * Which of two known languages a piece of text is in — enough to tell the two people apart in
 * Eleven Auto (one phone, hands-free), where the model decides the turns and we only see the words.
 * Scores letters that belong to a script or a language and its most common short words.
 * Returns 0 for the first language, 1 for the second, or null when it can't tell.
 */

const SCRIPTS: Record<string, RegExp> = {
  ar: /[\u0600-\u06ff]/g,
  hi: /[\u0900-\u097f]/g,
  zh: /[\u4e00-\u9fff]/g,
  ja: /[\u3040-\u30ff\u4e00-\u9fff]/g,
  ko: /[\uac00-\ud7af]/g,
  el: /[\u0370-\u03ff]/g,
  ru: /[\u0400-\u04ff]/g,
  uk: /[\u0400-\u04ff]/g,
  bg: /[\u0400-\u04ff]/g,
};

/** Letters typical of one language among those written in the same script. */
const LETTERS: Record<string, RegExp> = {
  tr: /[ğışİ]/g,
  hu: /[őű]/g,
  de: /[ß]/g,
  es: /[ñ¿¡]/g,
  fr: /[œêèàçâîôûë]/g,
  pt: /[ãõ]/g,
  pl: /[ąęłńśźż]/g,
  cs: /[ěřů]/g,
  sk: /[ľĺŕ]/g,
  ro: /[ășțş]/g,
  hr: /[đ]/g,
  sv: /[å]/g,
  vi: /[ơưđạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/g,
  ja: /[\u3040-\u30ff]/g,
  uk: /[іїєґ]/g,
  ru: /[ыэё]/g,
  bg: /[ъ]/g,
  it: /[àèìòù]/g,
};

const WORDS: Record<string, string[]> = {
  en: ['the', 'and', 'is', 'are', 'you', 'what', 'have', 'this', 'that', 'it', 'to', 'of', 'i', 'we', 'do', 'can', 'please', 'thank', 'yes', 'hello', 'how', 'where'],
  tr: ['bir', 've', 'bu', 'ne', 'çok', 'için', 'evet', 'hayır', 'var', 'yok', 'mı', 'mi', 'misiniz', 'nasıl', 'nerede', 'teşekkür', 'merhaba', 'lütfen', 'ben', 'sen', 'değil', 'ama'],
  hu: ['a', 'az', 'és', 'hogy', 'nem', 'igen', 'van', 'egy', 'meg', 'is', 'mit', 'hol', 'köszönöm', 'szia', 'kérem', 'ez', 'de', 'én', 'te', 'vagy', 'nagyon', 'mert'],
  it: ['il', 'la', 'che', 'e', 'non', 'di', 'un', 'una', 'per', 'sono', 'è', 'grazie', 'ciao', 'sì', 'come', 'dove', 'questo', 'anche', 'molto', 'io', 'mi', 'ti'],
  de: ['der', 'die', 'das', 'und', 'ist', 'nicht', 'ich', 'sie', 'wir', 'ein', 'eine', 'danke', 'bitte', 'ja', 'nein', 'wo', 'wie'],
  es: ['el', 'la', 'que', 'y', 'es', 'no', 'de', 'un', 'una', 'por', 'gracias', 'sí', 'hola', 'como', 'dónde', 'muy', 'yo', 'pero'],
  fr: ['le', 'la', 'les', 'et', 'est', 'pas', 'je', 'vous', 'un', 'une', 'merci', 'oui', 'non', 'bonjour', 'où', 'avec', 'très', 'mais'],
  pt: ['o', 'a', 'que', 'e', 'não', 'um', 'uma', 'obrigado', 'obrigada', 'sim', 'olá', 'você', 'muito', 'onde', 'eu', 'mas', 'com'],
  nl: ['de', 'het', 'een', 'en', 'is', 'niet', 'ik', 'je', 'wij', 'dank', 'ja', 'nee', 'waar', 'hoe', 'maar', 'heel'],
  pl: ['i', 'nie', 'to', 'jest', 'się', 'na', 'tak', 'dziękuję', 'proszę', 'gdzie', 'jak', 'ale', 'bardzo'],
  cs: ['a', 'je', 'to', 'ne', 'ano', 'na', 'se', 'děkuji', 'prosím', 'kde', 'jak', 'ale', 'velmi'],
  sk: ['a', 'je', 'to', 'nie', 'áno', 'na', 'sa', 'ďakujem', 'prosím', 'kde', 'ako', 'ale', 'veľmi'],
  ro: ['și', 'este', 'nu', 'da', 'un', 'o', 'mulțumesc', 'vă', 'rog', 'unde', 'cum', 'dar', 'foarte'],
  hr: ['i', 'je', 'to', 'ne', 'da', 'na', 'se', 'hvala', 'molim', 'gdje', 'kako', 'ali', 'jako'],
  sv: ['och', 'är', 'inte', 'jag', 'du', 'det', 'en', 'ett', 'tack', 'ja', 'nej', 'var', 'hur', 'men', 'mycket'],
  vi: ['và', 'là', 'không', 'có', 'tôi', 'bạn', 'cảm', 'ơn', 'vâng', 'ở', 'đâu', 'rất'],
};

function count(text: string, re: RegExp | undefined): number {
  return re ? (text.match(re) ?? []).length : 0;
}

function score(text: string, words: string[], lang: string): number {
  let s = count(text, SCRIPTS[lang]) * 2 + count(text, LETTERS[lang]) * 3;
  const list = WORDS[lang];
  if (list) for (const w of words) if (list.includes(w)) s += 2;
  // Text in a Latin-script language with no letters of another script.
  if (!SCRIPTS[lang] && /[a-z]/.test(text) && !/[\u0370-\u03ff\u0400-\u04ff\u0600-\u06ff\u0900-\u097f\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/.test(text)) s += 1;
  return s;
}

export function whichLanguage(text: string, a: string, b: string): 0 | 1 | null {
  const lower = text.toLowerCase();
  if (!lower.trim()) return null;
  const words = lower.split(/[^\p{L}']+/u).filter(Boolean);
  const sa = score(lower, words, a);
  const sb = score(lower, words, b);
  if (sa === sb) return null;
  return sa > sb ? 0 : 1;
}
