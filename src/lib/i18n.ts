import type { Language } from './languages';

/** Interface language. It follows the language the person speaks: Turkish speakers get a Turkish UI, everyone else English. */
export type Ui = 'en' | 'tr';

export const uiFor = (lang: string | undefined | null): Ui => (lang === 'tr' ? 'tr' : 'en');

/** Language name in the interface language, e.g. "English" / "İngilizce". */
export const langName = (l: Language, ui: Ui): string => (ui === 'tr' ? l.tr : l.name);

// Keys are the English strings; {placeholders} are filled from vars. Missing entries fall back to English.
const TR: Record<string, string> = {
  // Lobby
  'Live interpreter for two phones': 'İki telefon için canlı tercüman',
  'Both of you open this page (scan the QR code on the next screen).': 'İkiniz de bu sayfayı açın (sonraki ekrandaki QR kodunu okutun).',
  'Put on headphones and pick your own language.': 'Kulaklığını tak ve kendi dilini seç.',
  'Tap the mic, speak, tap again — your partner hears you in their language.': 'Mikrofona dokun, konuş, tekrar dokun — karşındaki seni kendi dilinde duyar.',
  'Access code': 'Erişim kodu',
  'Code from the app owner': 'Uygulama sahibinden aldığın kod',
  Unlock: 'Kilidi aç',
  'That code is not right.': 'Bu kod doğru değil.',
  'This app is protected so nobody else can use its AI credits.': 'Bu uygulama korumalı, böylece başkaları yapay zekâ kredilerini harcayamaz.',
  'I speak': 'Konuştuğum dil',
  'My name (optional)': 'Adım (isteğe bağlı)',
  'e.g. Alex': 'örn. Ayşe',
  'Starting…': 'Başlatılıyor…',
  'Start · {lang}': 'Başla · {lang}',
  Room: 'Oda',
  '· the microphone is only sent to the translation model while you are talking.': '· mikrofon sesi yalnızca sen konuşurken çeviri modeline gönderilir.',
  'Server not reachable: {error}': 'Sunucuya ulaşılamıyor: {error}',
  'Other room code': 'Başka oda kodu',
  Join: 'Katıl',

  // Live screen
  'Waiting for partner': 'Karşı taraf bekleniyor',
  'Connecting…': 'Bağlanıyor…',
  Connected: 'Bağlandı',
  'Offline — retrying': 'Bağlantı yok — yeniden deneniyor',
  'Speaking…': 'Konuşuyor…',
  Listening: 'Dinliyor',
  Partner: 'Karşı taraf',
  'your partner': 'karşındaki kişi',
  'Your partner': 'Karşı taraf',
  '{model} — API key not set yet': '{model} — API anahtarı henüz eklenmedi',
  Test: 'Test',
  'Translation model': 'Çeviri modeli',
  'Invite partner': 'Karşı tarafı davet et',
  Settings: 'Ayarlar',
  'Invite your partner': 'Karşı tarafı davet et',
  'Let them scan this code, or send them the link.': 'Bu kodu okutsun ya da bağlantıyı gönder.',
  'Share link': 'Bağlantıyı paylaş',
  'When {name} talks, you hear it in {lang} and read it here.': '{name} konuştuğunda onu {lang} duyar ve burada okursun.',
  You: 'Sen',
  ' (practice: you hear it yourself)': ' (deneme: kendin duyarsın)',
  'Model used for your next turn': 'Sıradaki konuşmanda kullanılacak model',
  'Tap the mic and speak {me}. {name} hears {target}.': 'Mikrofona dokun ve {me} konuş. {name} seni {target} duyar.',
  "Alone for now? Try it: tap the mic, speak, and you'll hear the {target} translation yourself.":
    'Şimdilik yalnız mısın? Dene: mikrofona dokun, konuş; {target} çeviriyi kendin duyarsın.',
  'You both chose {lang}. Change one language in Settings.': 'İkiniz de {lang} seçtiniz. Ayarlar’dan birinin dilini değiştirin.',
  'connecting…': 'bağlanıyor…',
  live: 'canlı',
  'finishing…': 'bitiriliyor…',
  failed: 'başarısız',
  original: 'orijinal',
  'they hear': 'çeviri',
  'From when you started speaking to the first translated sound': 'Konuşmaya başlamandan ilk çevrilmiş sese kadar geçen süre',
  'From pressing stop to the last translated sound': 'Durdurmandan son çevrilmiş sese kadar geçen süre',
  'tail {s}': 'bitiş {s}',
  'phone voice': 'telefon sesi',
  "This model gave text only; the phone's voice read it out": 'Bu model yalnızca metin verdi; telefonun sesi okudu',
  replay: 'tekrar',
  'Replay translation': 'Çeviriyi tekrar çal',
  'waiting': 'bekleniyor',
  'Microphone blocked — tap to try again': 'Mikrofon engellendi — tekrar denemek için dokun',
  'Connecting… you can already talk': 'Bağlanıyor… konuşmaya başlayabilirsin',
  'Listening… stops after a pause': 'Dinliyor… bir duraklamadan sonra durur',
  'Listening — tap when you finish': 'Dinliyor — bitirince dokun',
  'Finishing the translation…': 'Çeviri tamamlanıyor…',
  'Partner is speaking…': 'Karşı taraf konuşuyor…',
  'Hands-free: just start talking': 'Eller serbest: konuşmaya başlaman yeterli',
  'Hands-free paused — tap to resume': 'Eller serbest duraklatıldı — devam için dokun',
  'Partner is speaking — wait, then tap': 'Karşı taraf konuşuyor — bekle, sonra dokun',
  'Tap to talk · hold for push-to-talk': 'Konuşmak için dokun · ya da basılı tut',
  'Stop talking': 'Konuşmayı bitir',
  'Start talking': 'Konuşmaya başla',

  // Model labels and notes (labels travel between phones in English and are translated on display)
  'Connection test (no AI)': 'Bağlantı testi (yapay zekâ yok)',
  'Qwen3.8 · text + phone voice': 'Qwen3.8 · metin + telefon sesi',
  'Palabra · Standard': 'Palabra · Standart',
  'Your own voice is sent without translation.': 'Sesin çevrilmeden gönderilir.',
  'Gemini cannot translate into {lang}.': 'Gemini {lang} diline çeviremez.',
  'Qwen cannot translate into {lang}.': 'Qwen {lang} diline çeviremez.',
  'Qwen does not list {lang} as a source language.': 'Qwen {lang} dilini kaynak dil olarak listelemiyor.',
  "Qwen outputs {lang} as text only — the listener's phone reads it aloud.": 'Qwen {lang} için yalnızca metin verir — dinleyenin telefonu sesli okur.',
  "Palabra's newest model (Delta2) doesn't support {lang}, so its standard model is used.":
    'Palabra’nın en yeni modeli (Delta2) {lang} desteklemiyor, bu yüzden standart model kullanılıyor.',
  'Palabra cannot recognise {lang}.': 'Palabra {lang} dilini tanıyamıyor.',
  'Palabra cannot speak {lang}.': 'Palabra {lang} dilinde konuşamıyor.',

  // Toasts and errors
  'Hands-free on: just start talking': 'Eller serbest açık: konuşmaya başlaman yeterli',
  'Hands-free paused': 'Eller serbest duraklatıldı',
  'This language pair is not supported by this model': 'Bu model bu dil çiftini desteklemiyor',
  "{provider} isn't set up yet — its API key is missing on the server (see Settings).": '{provider} henüz kurulmadı — sunucuda API anahtarı eksik (Ayarlar’a bak).',
  'Microphone unavailable': 'Mikrofon kullanılamıyor',
  'Turn ended automatically (maximum length reached)': 'Konuşma otomatik bitti (azami süreye ulaşıldı)',
  '{name} joined ({lang})': '{name} katıldı ({lang})',
  'Model switched to {name}': 'Model değişti: {name}',
  'connection test': 'bağlantı testi',
  '{name} sent a test sound': '{name} bir test sesi gönderdi',
  'Test sound sent to your partner': 'Test sesi karşı tarafa gönderildi',
  'Your partner is not connected yet': 'Karşı taraf henüz bağlı değil',
  'Microphone access is blocked. Allow it in the browser settings, then tap the mic.': 'Mikrofon erişimi engellendi. Tarayıcı ayarlarından izin ver, sonra mikrofona dokun.',
  'No microphone found.': 'Mikrofon bulunamadı.',
  'The microphone needs HTTPS.': 'Mikrofon için HTTPS gerekli.',
  'Microphone error: {message}': 'Mikrofon hatası: {message}',

  // Invite sheet
  'Join my live interpreter room': 'Canlı tercüman odama katıl',
  '. Your partner scans this with the phone camera, picks their language and taps Start.': '. Karşı taraf bunu telefon kamerasıyla okutur, dilini seçer ve Başla’ya dokunur.',
  Copied: 'Kopyalandı',
  'Copy link': 'Bağlantıyı kopyala',
  Share: 'Paylaş',

  // Settings sheet
  Name: 'Ad',
  'Practice language (used while you are alone)': 'Deneme dili (yalnızken kullanılır)',
  Talking: 'Konuşma',
  Mode: 'Mod',
  'Tap to talk': 'Dokun ve konuş',
  'Hands-free': 'Eller serbest',
  'Tap the mic, speak, tap again. Or hold it while you talk. Translation streams while you speak.':
    'Mikrofona dokun, konuş, tekrar dokun. Ya da konuşurken basılı tut. Çeviri sen konuşurken akar.',
  'The mic listens all the time; a turn starts when you talk and ends after a pause. Best with headphones.':
    'Mikrofon sürekli dinler; konuşunca sıran başlar, bir duraklamadan sonra biter. En iyisi kulaklıkla.',
  'Stop automatically after silence': 'Sessizlikten sonra otomatik durdur',
  Off: 'Kapalı',
  'End my turn after a pause of': 'Şu kadar duraklamadan sonra sıramı bitir',
  'Hear my own translation too': 'Kendi çevirimi de duy',
  'Normally only your partner hears it.': 'Normalde yalnızca karşı taraf duyar.',
  Models: 'Modeller',
  Voice: 'Ses',
  'Sounds like the speaker': 'Konuşana benzer ses',
  'Standard voice': 'Standart ses',
  "Gemini mirrors the speaker's voice, Qwen clones it, Palabra picks a matching high/low voice.":
    'Gemini konuşanın sesini yansıtır, Qwen klonlar, Palabra uygun kalın/ince bir ses seçer.',
  'Palabra model': 'Palabra modeli',
  'Delta2 when possible': 'Mümkünse Delta2',
  'Always standard': 'Hep standart',
  "Delta2 is Palabra's newest model but supports only EN, DE, ES, FR, IT, NL, PT, RU (not Turkish or Hungarian).":
    'Delta2, Palabra’nın en yeni modeli ama yalnızca EN, DE, ES, FR, IT, NL, PT, RU dillerini destekler (Türkçe ve Macarca yok).',
  ready: 'hazır',
  'no key': 'anahtar yok',
  'Models without a key are hidden from the model switch. To add one: Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY, QWEN_API_KEY, PALABRA_API_KEY), then redeploy.':
    'Anahtarı olmayan modeller model seçicide gösterilmez. Eklemek için: Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY, QWEN_API_KEY, PALABRA_API_KEY), sonra yeniden yayınlayın (Redeploy).',
  Connection: 'Bağlantı',
  'Phone link': 'Telefon bağlantısı',
  'Send test sound': 'Test sesi gönder',
  'Leave test mode': 'Test modundan çık',
  'Test mode (no AI)': 'Test modu (yapay zekâ yok)',
  'Test mode sends your voice untranslated to the other phone — handy to check headphones and the link without using credits.':
    'Test modu sesini çevirmeden diğer telefona gönderir — kredi harcamadan kulaklığı ve bağlantıyı denemek için.',
  Save: 'Kaydet',
  Close: 'Kapat',
  // AI practice partner
  '{name} is still talking — wait a moment': '{name} hâlâ konuşuyor — biraz bekleyin',
  'Practice partner: {message}': 'Pratik partneri: {message}',
  'Café': 'Kafe',
  Taxi: 'Taksi',
  Hotel: 'Otel',
  Chat: 'Sohbet',
  Voices: 'Sesler',
  'Thinking…': 'Düşünüyor…',
  'AI practice partner': 'Yapay zekâ pratik partneri',
  AI: 'YZ',
  '{lang} partner': '{lang} konuşan partner',
  'End practice': 'Pratiği bitir',
  '{name} is starting the conversation…': '{name} sohbeti başlatıyor…',
  'Or practise first': 'Ya da önce',
  'with an AI partner ({lang})': 'yapay zekâ partneriyle pratik yapın ({lang})',
  'Listen to your {lang} partner, then tap the mic and answer in {me}. You hear your {target} translation too.':
    'Önce {lang} konuşan partneriniz konuşur; sonra mikrofona dokunup {me} cevap verin. Kendi {target} çevirinizi de duyarsınız.',
  // Voices
  "{lang} speaker's voice": '{lang} konuşanın sesi',
  Female: 'Kadın',
  Male: 'Erkek',
  'Like the speaker': 'Konuşan gibi',
  'How each person sounds in the other language, with every model and on both phones. "Like the speaker": Gemini copies the real voice, Qwen clones it, Palabra picks a matching higher or lower voice.':
    'Her kişinin diğer dilde nasıl duyulacağı; tüm modellerde ve iki telefonda da geçerlidir. "Konuşan gibi": Gemini gerçek sesi taklit eder, Qwen klonlar, Palabra uygun ince veya kalın bir ses seçer.',
  // One phone
  Phones: 'Telefonlar',
  'Two phones': 'İki telefon',
  'One phone': 'Tek telefon',
  'Live interpreter on one phone': 'Tek telefonda canlı tercüman',
  'Put the phone between you, with the sound up.': 'Telefonu aranıza koyun, sesi açık olsun.',
  'Tap the mic, speak, tap again — the phone says it out loud in the other language and writes it down.':
    'Mikrofona dokun, konuş, tekrar dokun — telefon bunu diğer dilde sesli söyler ve yazar.',
  'Then the other person taps and answers: the phone switches sides by itself.': 'Sonra karşındaki dokunup cevap verir: telefon tarafı kendisi değiştirir.',
  'The other person speaks': 'Karşımdakinin dili',
  'The microphone is only sent to the translation model while someone is talking.': 'Mikrofon sesi yalnızca biri konuşurken çeviri modeline gönderilir.',
  'You share this phone and take turns. The translation is said out loud on this phone.': 'Bu telefonu paylaşır ve sırayla konuşursunuz. Çeviri bu telefonda sesli okunur.',
  'Each of you uses your own phone, best with earphones.': 'Her biriniz kendi telefonunu kullanır, en iyisi kulaklıkla.',
  Conversation: 'Konuşma',
  'Who is speaking?': 'Kim konuşuyor?',
  'Tap the mic and speak {lang}': 'Mikrofona dokun ve {lang} konuş',
  'Put the phone between you. Tap the mic, speak, then tap again: the phone says it out loud in the other language and writes it here. Then it is the other person’s turn.':
    'Telefonu aranıza koyun. Mikrofona dokunun, konuşun, sonra tekrar dokunun: telefon bunu diğer dilde sesli söyler ve buraya yazar. Sonra sıra karşınızdakine geçer.',
  'Still translating — one moment': 'Hâlâ çeviriyor — bir saniye',
  'Finish this turn first': 'Önce bu sırayı bitirin',
};

/** Translate an English UI string into the interface language. */
export function t(ui: Ui, en: string, vars?: Record<string, string | number>): string {
  const s = ui === 'tr' ? (TR[en] ?? en) : en;
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;
}

/** Status of the link between the two phones. */
export function linkLabels(ui: Ui): Record<string, string> {
  return {
    starting: t(ui, 'Starting…'),
    waiting: t(ui, 'Waiting for partner'),
    connecting: t(ui, 'Connecting…'),
    connected: t(ui, 'Connected'),
    offline: t(ui, 'Offline — retrying'),
  };
}
