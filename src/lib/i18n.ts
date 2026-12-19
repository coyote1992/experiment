import type { Language } from './languages';

/**
 * Interface language. It follows the language the person speaks: Turkish, Hungarian and Italian
 * speakers get the interface in their language, everyone else English.
 */
export type Ui = 'en' | 'tr' | 'hu' | 'it';

export const uiFor = (lang: string | undefined | null): Ui => (lang === 'tr' || lang === 'hu' || lang === 'it' ? lang : 'en');

/**
 * Language name as it reads inside a sentence of the interface language: "English", "İngilizce",
 * "angol", "inglese" (Hungarian and Italian write language names in lower case).
 */
export const langName = (l: Language, ui: Ui): string => (ui === 'en' ? l.name : l[ui]);

/** Language name standing on its own (a label or a button): "Angol", "Inglese". */
export const langTitle = (l: Language, ui: Ui): string => capitalize(langName(l, ui));

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

// Keys are the English strings; each row is [Turkish, Hungarian, Italian]. {placeholders} are filled
// from vars; {^name} capitalises the value (for a language name that starts a sentence).
// Missing entries fall back to English.
const S: Record<string, [string, string, string]> = {
  // Lobby
  'Live interpreter for two phones': ['İki telefon için canlı tercüman', 'Élő tolmács két telefonra', 'Interprete dal vivo per due telefoni'],
  'Live interpreter on one phone': ['Tek telefonda canlı tercüman', 'Élő tolmács egy telefonon', 'Interprete dal vivo su un telefono'],
  'Both of you open this page (scan the QR code on the next screen).': [
    'İkiniz de bu sayfayı açın (sonraki ekrandaki QR kodunu okutun).',
    'Mindketten nyissátok meg ezt az oldalt (a következő képernyő QR-kódjával).',
    'Aprite entrambi questa pagina (con il codice QR della schermata successiva).',
  ],
  'Put on headphones and pick your own language.': ['Kulaklığını tak ve kendi dilini seç.', 'Tedd fel a fülhallgatót, és válaszd ki a saját nyelvedet.', 'Metti gli auricolari e scegli la tua lingua.'],
  'Tap Talk, speak, tap again — your partner hears you in their language.': [
    'Konuş’a dokun, konuş, tekrar dokun — karşındaki seni kendi dilinde duyar.',
    'Koppints a Beszélj gombra, beszélj, koppints újra — a partnered a saját nyelvén hall.',
    'Tocca Parla, parla, tocca di nuovo — l’altra persona ti sente nella sua lingua.',
  ],
  'Put the phone between you, with the sound up.': ['Telefonu aranıza koyun, sesi açık olsun.', 'Tegyétek a telefont kettőtök közé, hangosra állítva.', 'Mettete il telefono tra di voi, con il volume alto.'],
  'Tap Talk, speak, tap again — the phone says it out loud in the other language and writes it down.': [
    'Konuş’a dokun, konuş, tekrar dokun — telefon bunu diğer dilde sesli söyler ve yazar.',
    'Koppints a Beszélj gombra, beszélj, koppints újra — a telefon hangosan kimondja a másik nyelven, és le is írja.',
    'Tocca Parla, parla, tocca di nuovo — il telefono lo dice ad alta voce nell’altra lingua e lo scrive.',
  ],
  'Then the other person taps and answers: the phone switches sides by itself.': [
    'Sonra karşındaki dokunup cevap verir: telefon tarafı kendisi değiştirir.',
    'Aztán a másik fél koppint és válaszol: a telefon magától vált.',
    'Poi l’altra persona tocca e risponde: il telefono cambia lato da solo.',
  ],
  'Access code': ['Erişim kodu', 'Belépőkód', 'Codice di accesso'],
  'Code from the app owner': ['Uygulama sahibinden aldığın kod', 'Az alkalmazás gazdájától kapott kód', 'Il codice del proprietario dell’app'],
  Unlock: ['Kilidi aç', 'Feloldás', 'Sblocca'],
  'That code is not right.': ['Bu kod doğru değil.', 'Ez a kód nem jó.', 'Questo codice non è corretto.'],
  'This app is protected so nobody else can use its AI credits.': [
    'Bu uygulama korumalı, böylece başkaları yapay zekâ kredilerini harcayamaz.',
    'Az alkalmazás védett, hogy más ne használhassa el az MI-krediteket.',
    'L’app è protetta, così nessun altro può usarne i crediti IA.',
  ],
  'I speak': ['Konuştuğum dil', 'Az én nyelvem', 'Io parlo'],
  'The other person speaks': ['Karşımdakinin dili', 'A másik fél nyelve', 'L’altra persona parla'],
  'AI practice partner speaks': ['Yapay zekâ partnerinin dili', 'Az MI-partner nyelve', 'Il partner IA parla'],
  'More languages': ['Diğer diller', 'További nyelvek', 'Altre lingue'],
  'More languages…': ['Diğer diller…', 'További nyelvek…', 'Altre lingue…'],
  Swap: ['Yer değiştir', 'Csere', 'Scambia'],
  'My name (optional)': ['Adım (isteğe bağlı)', 'A nevem (nem kötelező)', 'Il mio nome (facoltativo)'],
  'e.g. Alex': ['örn. Ayşe', 'pl. Gergő', 'es. Giulia'],
  'Starting…': ['Başlatılıyor…', 'Indítás…', 'Avvio…'],
  'Start · {lang}': ['Başla · {lang}', 'Indítás · {lang}', 'Inizia · {lang}'],
  Room: ['Oda', 'Szoba', 'Stanza'],
  '· the microphone is only sent to the translation model while you are talking.': [
    '· mikrofon sesi yalnızca sen konuşurken çeviri modeline gönderilir.',
    '· a mikrofon hangja csak akkor megy a fordítómodellhez, amikor beszélsz.',
    '· il microfono viene inviato al modello di traduzione solo mentre parli.',
  ],
  'The microphone is only sent to the translation model while someone is talking.': [
    'Mikrofon sesi yalnızca biri konuşurken çeviri modeline gönderilir.',
    'A mikrofon hangja csak akkor megy a fordítómodellhez, amikor valaki beszél.',
    'Il microfono viene inviato al modello di traduzione solo mentre qualcuno parla.',
  ],
  'Server not reachable: {error}': ['Sunucuya ulaşılamıyor: {error}', 'A szerver nem érhető el: {error}', 'Server non raggiungibile: {error}'],
  'Other room code': ['Başka oda kodu', 'Másik szoba kódja', 'Codice di un’altra stanza'],
  Join: ['Katıl', 'Belépés', 'Entra'],

  // Conversation screens
  'Waiting for partner': ['Karşı taraf bekleniyor', 'Partnerre vár', 'In attesa dell’altro'],
  'Connecting…': ['Bağlanıyor…', 'Kapcsolódás…', 'Connessione…'],
  Connected: ['Bağlandı', 'Kapcsolódva', 'Connesso'],
  'Offline — retrying': ['Bağlantı yok — yeniden deneniyor', 'Nincs kapcsolat — újrapróbálás', 'Offline — nuovo tentativo'],
  Partner: ['Karşı taraf', 'Partner', 'Interlocutore'],
  'your partner': ['karşındaki kişi', 'a partnered', 'l’altra persona'],
  'Your partner': ['Karşı taraf', 'A partnered', 'L’altra persona'],
  Conversation: ['Konuşma', 'Beszélgetés', 'Conversazione'],
  '{model} — API key not set yet': ['{model} — API anahtarı henüz eklenmedi', '{model} — még nincs API-kulcs', '{model} — chiave API non ancora impostata'],
  Test: ['Test', 'Teszt', 'Test'],
  'Translation model': ['Çeviri modeli', 'Fordítómodell', 'Modello di traduzione'],
  Invite: ['Davet et', 'Meghívás', 'Invita'],
  'Invite partner': ['Karşı tarafı davet et', 'Partner meghívása', 'Invita l’altra persona'],
  Settings: ['Ayarlar', 'Beállítások', 'Impostazioni'],
  Languages: ['Diller', 'Nyelvek', 'Lingue'],
  'Invite your partner': ['Karşı tarafı davet et', 'Hívd meg a partneredet', 'Invita l’altra persona'],
  'Let them scan this code, or send them the link.': ['Bu kodu okutsun ya da bağlantıyı gönder.', 'Olvassa be ezt a kódot, vagy küldd el neki a linket.', 'Falle inquadrare questo codice o mandale il link.'],
  'Share link': ['Bağlantıyı paylaş', 'Link megosztása', 'Condividi il link'],
  'When {name} talks, you hear it in {lang} and read it here.': [
    '{name} konuştuğunda onu {lang} duyar ve burada okursun.',
    'Amikor {name} beszél, {lang} nyelven hallod, és itt olvashatod.',
    'Quando {name} parla, lo senti in {lang} e lo leggi qui.',
  ],
  "Alone for now? Try it: tap Talk, speak, and you'll hear the {target} translation yourself.": [
    'Şimdilik yalnız mısın? Dene: Konuş’a dokun, konuş; {target} çeviriyi kendin duyarsın.',
    'Egyelőre egyedül vagy? Próbáld ki: koppints a Beszélj gombra, beszélj, és magad hallod a fordítást ({target}).',
    'Per ora non c’è nessuno? Prova: tocca Parla, parla e sentirai la traduzione in {target}.',
  ],
  'You both chose {lang}. One of you should pick another language.': [
    'İkiniz de {lang} seçtiniz. Biriniz başka bir dil seçmeli.',
    'Mindketten ezt választottátok: {lang}. Egyikőtök válasszon másik nyelvet.',
    'Avete scelto entrambi {lang}. Uno dei due scelga un’altra lingua.',
  ],
  You: ['Sen', 'Te', 'Tu'],
  '{lang} speaker': ['{lang} konuşan', '{^lang} beszélő', 'Chi parla {lang}'],
  'They hear ({lang}):': ['Duyduğu ({lang}):', 'Ezt hallja ({lang}):', 'Sente ({lang}):'],
  '{name} is talking — you hear it in {lang}': ['{name} konuşuyor — {lang} duyuyorsun', '{name} beszél — {lang} nyelven hallod', '{name} sta parlando — lo senti in {lang}'],
  '{name} is thinking…': ['{name} düşünüyor…', '{name} gondolkodik…', '{name} sta pensando…'],
  'connecting…': ['bağlanıyor…', 'kapcsolódás…', 'connessione…'],
  live: ['canlı', 'élő', 'live'],
  'finishing…': ['bitiriliyor…', 'befejezés…', 'in chiusura…'],
  failed: ['başarısız', 'sikertelen', 'non riuscito'],
  'From when you started speaking to the first translated sound': [
    'Konuşmaya başlamandan ilk çevrilmiş sese kadar geçen süre',
    'A beszéd kezdetétől az első lefordított hangig',
    'Dall’inizio del parlato al primo suono tradotto',
  ],
  'first sound {s}': ['ilk ses {s}', 'első hang {s}', 'primo suono {s}'],
  'From pressing stop to the last translated sound': ['Durdurmandan son çevrilmiş sese kadar geçen süre', 'A leállítástól az utolsó lefordított hangig', 'Dallo stop all’ultimo suono tradotto'],
  'tail {s}': ['bitiş {s}', 'lecsengés {s}', 'coda {s}'],
  'phone voice': ['telefon sesi', 'telefonhang', 'voce del telefono'],
  "This model gave text only; the phone's voice read it out": [
    'Bu model yalnızca metin verdi; telefonun sesi okudu',
    'Ez a modell csak szöveget adott; a telefon hangja olvasta fel',
    'Questo modello ha dato solo testo; l’ha letto la voce del telefono',
  ],
  replay: ['tekrar', 'újra', 'riascolta'],
  'Replay translation': ['Çeviriyi tekrar çal', 'Fordítás újrajátszása', 'Riascolta la traduzione'],
  waiting: ['bekleniyor', 'várakozás', 'in attesa'],

  // The Talk button and the line above it
  Talk: ['Konuş', 'Beszélj', 'Parla'],
  Done: ['Bitti', 'Kész', 'Fatto'],
  Retry: ['Tekrar dene', 'Újra', 'Riprova'],
  'Microphone blocked — tap to try again': ['Mikrofon engellendi — tekrar denemek için dokun', 'A mikrofon le van tiltva — koppints az újrapróbáláshoz', 'Microfono bloccato — tocca per riprovare'],
  'Connecting… you can already talk': ['Bağlanıyor… konuşmaya başlayabilirsin', 'Kapcsolódás… már beszélhetsz', 'Connessione… puoi già parlare'],
  'Listening — tap when you finish': ['Dinliyor — bitirince dokun', 'Figyelek — koppints, ha befejezted', 'Ti ascolto — tocca quando hai finito'],
  'Finishing the translation…': ['Çeviri tamamlanıyor…', 'A fordítás befejezése…', 'Sto completando la traduzione…'],
  'Tap to talk · hold for push-to-talk': ['Konuşmak için dokun · ya da basılı tut', 'Koppints a beszédhez · vagy tartsd nyomva', 'Tocca per parlare · o tieni premuto'],
  'Stop talking': ['Konuşmayı bitir', 'Beszéd befejezése', 'Smetti di parlare'],
  'Start talking': ['Konuşmaya başla', 'Beszéd indítása', 'Inizia a parlare'],

  // Model labels and notes (labels travel between phones in English and are translated on display)
  'Connection test (no AI)': ['Bağlantı testi (yapay zekâ yok)', 'Kapcsolatteszt (MI nélkül)', 'Test di connessione (senza IA)'],
  'Qwen3.8 · text + phone voice': ['Qwen3.8 · metin + telefon sesi', 'Qwen3.8 · szöveg + telefonhang', 'Qwen3.8 · testo + voce del telefono'],
  'Palabra · Standard': ['Palabra · Standart', 'Palabra · Standard', 'Palabra · Standard'],
  'Your own voice is sent without translation.': ['Sesin çevrilmeden gönderilir.', 'A hangod fordítás nélkül megy át.', 'La tua voce viene inviata senza traduzione.'],
  'Gemini cannot translate into {lang}.': ['Gemini {lang} diline çeviremez.', 'A Gemini nem tud {lang} nyelvre fordítani.', 'Gemini non sa tradurre in {lang}.'],
  'Qwen cannot translate into {lang}.': ['Qwen {lang} diline çeviremez.', 'A Qwen nem tud {lang} nyelvre fordítani.', 'Qwen non sa tradurre in {lang}.'],
  'Qwen does not list {lang} as a source language.': [
    'Qwen {lang} dilini kaynak dil olarak listelemiyor.',
    'A Qwen nem sorolja fel forrásnyelvként: {lang}.',
    'Qwen non elenca {lang} tra le lingue di partenza.',
  ],
  "Qwen outputs {lang} as text only — the listener's phone reads it aloud.": [
    'Qwen {lang} için yalnızca metin verir — dinleyenin telefonu sesli okur.',
    'A Qwen {lang} nyelven csak szöveget ad — a hallgató telefonja felolvassa.',
    'Qwen dà {lang} solo come testo — il telefono di chi ascolta lo legge ad alta voce.',
  ],
  "Palabra's newest model (Delta2) doesn't support {lang}, so its standard model is used.": [
    'Palabra’nın en yeni modeli (Delta2) {lang} desteklemiyor, bu yüzden standart model kullanılıyor.',
    'A Palabra legújabb modellje (Delta2) nem támogatja ezt a nyelvet ({lang}), ezért a standard modell fut.',
    'Il modello più recente di Palabra (Delta2) non supporta la lingua {lang}, quindi si usa quello standard.',
  ],
  'Palabra cannot recognise {lang}.': ['Palabra {lang} dilini tanıyamıyor.', 'A Palabra nem ismeri fel ezt a nyelvet: {lang}.', 'Palabra non riconosce questa lingua: {lang}.'],
  'Palabra cannot speak {lang}.': ['Palabra {lang} dilinde konuşamıyor.', 'A Palabra nem tud {lang} nyelven beszélni.', 'Palabra non sa parlare in {lang}.'],

  // Toasts and errors
  'This language pair is not supported by this model': ['Bu model bu dil çiftini desteklemiyor', 'Ez a modell nem támogatja ezt a nyelvpárt', 'Questo modello non supporta questa coppia di lingue'],
  "{provider} isn't set up yet — its API key is missing on the server (see Settings).": [
    '{provider} henüz kurulmadı — sunucuda API anahtarı eksik (Ayarlar’a bak).',
    '{provider}: még nincs beállítva — hiányzik az API-kulcs a szerveren (lásd Beállítások).',
    '{provider} non è ancora configurato — manca la chiave API sul server (vedi Impostazioni).',
  ],
  'Microphone unavailable': ['Mikrofon kullanılamıyor', 'A mikrofon nem érhető el', 'Microfono non disponibile'],
  'Turn ended automatically (maximum length reached)': [
    'Konuşma otomatik bitti (azami süreye ulaşıldı)',
    'A kör automatikusan véget ért (elérte a maximális hosszt)',
    'Turno terminato automaticamente (durata massima raggiunta)',
  ],
  '{name} joined ({lang})': ['{name} katıldı ({lang})', '{name} csatlakozott ({lang})', 'Connesso: {name} ({lang})'],
  'Model switched to {name}': ['Model değişti: {name}', 'Modell átváltva: {name}', 'Modello cambiato: {name}'],
  'connection test': ['bağlantı testi', 'kapcsolatteszt', 'test di connessione'],
  '{name} sent a test sound': ['{name} bir test sesi gönderdi', '{name} teszthangot küldött', '{name} ha inviato un suono di prova'],
  'Test sound sent to your partner': ['Test sesi karşı tarafa gönderildi', 'Teszthang elküldve a partnerednek', 'Suono di prova inviato all’altra persona'],
  'Your partner is not connected yet': ['Karşı taraf henüz bağlı değil', 'A partnered még nem csatlakozott', 'L’altra persona non è ancora connessa'],
  'Microphone access is blocked. Allow it in the browser settings, then tap Talk.': [
    'Mikrofon erişimi engellendi. Tarayıcı ayarlarından izin ver, sonra Konuş’a dokun.',
    'A mikrofon le van tiltva. Engedélyezd a böngésző beállításaiban, majd koppints a Beszélj gombra.',
    'L’accesso al microfono è bloccato. Consentilo nelle impostazioni del browser, poi tocca Parla.',
  ],
  'No microphone found.': ['Mikrofon bulunamadı.', 'Nem található mikrofon.', 'Nessun microfono trovato.'],
  'The microphone needs HTTPS.': ['Mikrofon için HTTPS gerekli.', 'A mikrofonhoz HTTPS kell.', 'Il microfono richiede HTTPS.'],
  'Microphone error: {message}': ['Mikrofon hatası: {message}', 'Mikrofonhiba: {message}', 'Errore del microfono: {message}'],
  'Still translating — one moment': ['Hâlâ çeviriyor — bir saniye', 'Még fordít — egy pillanat', 'Sto ancora traducendo — un attimo'],
  'Finish this turn first': ['Önce bu sırayı bitirin', 'Előbb fejezd be ezt a kört', 'Prima finisci questo turno'],

  // Invite sheet
  'Join my live interpreter room': ['Canlı tercüman odama katıl', 'Lépj be az élő tolmács szobámba', 'Entra nella mia stanza di interpretariato dal vivo'],
  '. Your partner scans this with the phone camera, picks their language and taps Start.': [
    '. Karşı taraf bunu telefon kamerasıyla okutur, dilini seçer ve Başla’ya dokunur.',
    '. A partnered beolvassa a telefonja kamerájával, kiválasztja a nyelvét, és az Indítás gombra koppint.',
    '. L’altra persona lo inquadra con la fotocamera, sceglie la sua lingua e tocca Inizia.',
  ],
  Copied: ['Kopyalandı', 'Kimásolva', 'Copiato'],
  'Copy link': ['Bağlantıyı kopyala', 'Link másolása', 'Copia il link'],
  Share: ['Paylaş', 'Megosztás', 'Condividi'],

  // Languages sheet
  'Your partner picks their language on their own phone.': [
    'Karşı taraf kendi dilini kendi telefonunda seçer.',
    'A partnered a saját telefonján választja ki a nyelvét.',
    'L’altra persona sceglie la sua lingua sul proprio telefono.',
  ],
  '{name} speaks {lang} and picks it on their own phone.': [
    '{name} {lang} konuşuyor ve dilini kendi telefonunda seçiyor.',
    '{name} nyelve: {lang} — ezt a saját telefonján állítja be.',
    '{name} parla {lang} e lo sceglie sul proprio telefono.',
  ],

  // Settings sheet
  Phones: ['Telefonlar', 'Telefonok', 'Telefoni'],
  'Two phones': ['İki telefon', 'Két telefon', 'Due telefoni'],
  'One phone': ['Tek telefon', 'Egy telefon', 'Un telefono'],
  'You share this phone and take turns. The translation is said out loud on this phone.': [
    'Bu telefonu paylaşır ve sırayla konuşursunuz. Çeviri bu telefonda sesli okunur.',
    'Ezen a telefonon osztoztok, és felváltva beszéltek. A fordítás ezen a telefonon hangzik el.',
    'Condividete questo telefono e parlate a turno. La traduzione viene detta ad alta voce su questo telefono.',
  ],
  'Each of you uses your own phone, best with earphones.': [
    'Her biriniz kendi telefonunu kullanır, en iyisi kulaklıkla.',
    'Mindenki a saját telefonját használja, legjobb fülhallgatóval.',
    'Ognuno usa il proprio telefono, meglio con gli auricolari.',
  ],
  Change: ['Değiştir', 'Módosítás', 'Cambia'],
  Name: ['Ad', 'Név', 'Nome'],
  Talking: ['Konuşma', 'Beszéd', 'Parlare'],
  'Tap Talk, speak, tap again. Or hold it while you talk. Translation streams while you speak.': [
    'Konuş’a dokun, konuş, tekrar dokun. Ya da konuşurken basılı tut. Çeviri sen konuşurken akar.',
    'Koppints a Beszélj gombra, beszélj, koppints újra. Vagy tartsd nyomva, amíg beszélsz. A fordítás már beszéd közben folyik.',
    'Tocca Parla, parla, tocca di nuovo. Oppure tienilo premuto mentre parli. La traduzione arriva mentre parli.',
  ],
  'Tap Talk, speak, tap again. Or hold it while you talk.': [
    'Konuş’a dokun, konuş, tekrar dokun. Ya da konuşurken basılı tut.',
    'Koppints a Beszélj gombra, beszélj, koppints újra. Vagy tartsd nyomva, amíg beszélsz.',
    'Tocca Parla, parla, tocca di nuovo. Oppure tienilo premuto mentre parli.',
  ],
  'Hear my own translation too': ['Kendi çevirimi de duy', 'A saját fordításomat is halljam', 'Senti anche la mia traduzione'],
  'Normally only your partner hears it.': ['Normalde yalnızca karşı taraf duyar.', 'Általában csak a partnered hallja.', 'Di solito la sente solo l’altra persona.'],
  Voices: ['Sesler', 'Hangok', 'Voci'],
  "{lang} speaker's voice": ['{lang} konuşanın sesi', '{^lang} beszélő hangja', 'Voce di chi parla {lang}'],
  Female: ['Kadın', 'Női', 'Femminile'],
  Male: ['Erkek', 'Férfi', 'Maschile'],
  'Like the speaker': ['Konuşan gibi', 'Mint a beszélő', 'Come chi parla'],
  'How each person sounds in the other language, with every model and on both phones. "Like the speaker": Gemini copies the real voice, Qwen clones it, Palabra picks a matching higher or lower voice.': [
    'Her kişinin diğer dilde nasıl duyulacağı; tüm modellerde ve iki telefonda da geçerlidir. "Konuşan gibi": Gemini gerçek sesi taklit eder, Qwen klonlar, Palabra uygun ince veya kalın bir ses seçer.',
    'Hogyan szól az egyes emberek hangja a másik nyelven, minden modellnél és mindkét telefonon. „Mint a beszélő”: a Gemini utánozza a valódi hangot, a Qwen klónozza, a Palabra hozzá illő magasabb vagy mélyebb hangot választ.',
    'Come suona ciascuno nell’altra lingua, con ogni modello e su entrambi i telefoni. «Come chi parla»: Gemini imita la voce reale, Qwen la clona, Palabra sceglie una voce più acuta o più grave adatta.',
  ],
  Models: ['Modeller', 'Modellek', 'Modelli'],
  'Palabra model': ['Palabra modeli', 'Palabra-modell', 'Modello Palabra'],
  'Delta2 when possible': ['Mümkünse Delta2', 'Delta2, ha lehet', 'Delta2 se possibile'],
  'Always standard': ['Hep standart', 'Mindig a standard', 'Sempre lo standard'],
  "Delta2 is Palabra's newest model but supports only EN, DE, ES, FR, IT, NL, PT, RU (not Turkish or Hungarian).": [
    'Delta2, Palabra’nın en yeni modeli ama yalnızca EN, DE, ES, FR, IT, NL, PT, RU dillerini destekler (Türkçe ve Macarca yok).',
    'A Delta2 a Palabra legújabb modellje, de csak ezeket a nyelveket ismeri: EN, DE, ES, FR, IT, NL, PT, RU (a törököt és a magyart nem).',
    'Delta2 è il modello più recente di Palabra, ma supporta solo EN, DE, ES, FR, IT, NL, PT, RU (non il turco né l’ungherese).',
  ],
  ready: ['hazır', 'kész', 'pronto'],
  'no key': ['anahtar yok', 'nincs kulcs', 'nessuna chiave'],
  'Models without a key are hidden from the model switch. To add one: Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY, QWEN_API_KEY, PALABRA_API_KEY), then redeploy.': [
    'Anahtarı olmayan modeller model seçicide gösterilmez. Eklemek için: Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY, QWEN_API_KEY, PALABRA_API_KEY), sonra yeniden yayınlayın (Redeploy).',
    'A kulcs nélküli modellek nem jelennek meg a modellválasztóban. Hozzáadás: Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY, QWEN_API_KEY, PALABRA_API_KEY), majd Redeploy.',
    'I modelli senza chiave non compaiono nel selettore. Per aggiungerne una: Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY, QWEN_API_KEY, PALABRA_API_KEY), poi Redeploy.',
  ],
  Connection: ['Bağlantı', 'Kapcsolat', 'Connessione'],
  'Phone link': ['Telefon bağlantısı', 'Telefonkapcsolat', 'Collegamento tra telefoni'],
  'Send test sound': ['Test sesi gönder', 'Teszthang küldése', 'Invia un suono di prova'],
  'Leave test mode': ['Test modundan çık', 'Kilépés a tesztmódból', 'Esci dalla modalità test'],
  'Test mode (no AI)': ['Test modu (yapay zekâ yok)', 'Tesztmód (MI nélkül)', 'Modalità test (senza IA)'],
  'Test mode sends your voice untranslated to the other phone — handy to check headphones and the link without using credits.': [
    'Test modu sesini çevirmeden diğer telefona gönderir — kredi harcamadan kulaklığı ve bağlantıyı denemek için.',
    'A tesztmód fordítás nélkül küldi át a hangodat a másik telefonra — így kredit nélkül kipróbálhatod a fülhallgatót és a kapcsolatot.',
    'La modalità test manda la tua voce non tradotta all’altro telefono — utile per provare auricolari e collegamento senza consumare crediti.',
  ],
  'Test mode plays your voice back untranslated — handy to check the sound without using credits.': [
    'Test modu sesini çevirmeden geri çalar — kredi harcamadan sesi denemek için.',
    'A tesztmód fordítás nélkül visszajátssza a hangodat — így kredit nélkül ellenőrizheted a hangot.',
    'La modalità test riproduce la tua voce senza tradurla — utile per provare l’audio senza consumare crediti.',
  ],
  Save: ['Kaydet', 'Mentés', 'Salva'],
  Close: ['Kapat', 'Bezárás', 'Chiudi'],

  // AI practice partner
  '{name} is still talking — wait a moment': ['{name} hâlâ konuşuyor — biraz bekleyin', '{name} még beszél — várj egy kicsit', '{name} sta ancora parlando — aspetta un momento'],
  'Practice partner: {message}': ['Pratik partneri: {message}', 'Gyakorlópartner: {message}', 'Partner di pratica: {message}'],
  'Café': ['Kafe', 'Kávézó', 'Bar'],
  Taxi: ['Taksi', 'Taxi', 'Taxi'],
  Hotel: ['Otel', 'Szálloda', 'Hotel'],
  Chat: ['Sohbet', 'Beszélgetés', 'Chiacchiere'],
  AI: ['YZ', 'MI', 'IA'],
  '{lang} partner': ['{lang} konuşan partner', '{^lang} partner', 'Partner {lang}'],
  'End practice': ['Pratiği bitir', 'Gyakorlás vége', 'Termina la pratica'],
  '{name} is starting the conversation…': ['{name} sohbeti başlatıyor…', '{name} kezdi a beszélgetést…', '{name} sta iniziando la conversazione…'],
  'Or practise first': ['Ya da önce', 'Vagy gyakorolj előbb', 'Oppure esercitati prima'],
  'with an AI partner': ['yapay zekâ partneriyle pratik yap', 'egy MI-partnerrel', 'con un partner IA'],

  // One phone
  'Who is speaking?': ['Kim konuşuyor?', 'Ki beszél?', 'Chi parla?'],
  'Tap Talk and speak {lang}': ['Konuş’a dokun ve {lang} konuş', 'Koppints a Beszélj gombra, és beszélj {lang} nyelven', 'Tocca Parla e parla in {lang}'],
  'Put the phone between you. Tap Talk, speak, then tap again: the phone says it out loud in the other language and writes it here. Then it is the other person’s turn.': [
    'Telefonu aranıza koyun. Konuş’a dokunun, konuşun, sonra tekrar dokunun: telefon bunu diğer dilde sesli söyler ve buraya yazar. Sonra sıra karşınızdakine geçer.',
    'Tegyétek a telefont kettőtök közé. Koppints a Beszélj gombra, beszélj, majd koppints újra: a telefon hangosan kimondja a másik nyelven, és ide is leírja. Utána a másik fél jön.',
    'Mettete il telefono tra di voi. Tocca Parla, parla, poi tocca di nuovo: il telefono lo dice ad alta voce nell’altra lingua e lo scrive qui. Poi tocca all’altra persona.',
  ],
};

const COLUMN: Record<Exclude<Ui, 'en'>, 0 | 1 | 2> = { tr: 0, hu: 1, it: 2 };

/** Translate an English UI string into the interface language. */
export function t(ui: Ui, en: string, vars?: Record<string, string | number>): string {
  const s = ui === 'en' ? en : (S[en]?.[COLUMN[ui]] ?? en);
  if (!vars) return s;
  return s.replace(/\{(\^?)(\w+)\}/g, (m, cap: string, k: string) => {
    if (!(k in vars)) return m;
    const v = String(vars[k]);
    return cap ? capitalize(v) : v;
  });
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
