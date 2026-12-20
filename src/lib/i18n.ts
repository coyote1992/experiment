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
  'Access code': ['Erişim kodu', 'Belépőkód', 'Codice di accesso'],
  'Code from the app owner': ['Uygulama sahibinden aldığın kod', 'Az alkalmazás gazdájától kapott kód', 'Il codice del proprietario dell’app'],
  Unlock: ['Kilidi aç', 'Feloldás', 'Sblocca'],
  'That code is not right.': ['Bu kod doğru değil.', 'Ez a kód nem jó.', 'Questo codice non è corretto.'],
  'I speak': ['Konuştuğum dil', 'Az én nyelvem', 'Io parlo'],
  'The other person speaks': ['Karşımdakinin dili', 'A másik fél nyelve', 'L’altra persona parla'],
  'AI practice partner speaks': ['Yapay zekâ partnerinin dili', 'Az MI-partner nyelve', 'Il partner IA parla'],
  'More languages': ['Diğer diller', 'További nyelvek', 'Altre lingue'],
  'More languages…': ['Diğer diller…', 'További nyelvek…', 'Altre lingue…'],
  Swap: ['Yer değiştir', 'Csere', 'Scambia'],
  'Starting…': ['Başlatılıyor…', 'Indítás…', 'Avvio…'],
  'Start · {lang}': ['Başla · {lang}', 'Indítás · {lang}', 'Inizia · {lang}'],
  'Server not reachable: {error}': ['Sunucuya ulaşılamıyor: {error}', 'A szerver nem érhető el: {error}', 'Server non raggiungibile: {error}'],

  // Conversation screens
  'Waiting for partner': ['Karşı taraf bekleniyor', 'Partnerre vár', 'In attesa dell’altro'],
  'Connecting…': ['Bağlanıyor…', 'Kapcsolódás…', 'Connessione…'],
  Connected: ['Bağlandı', 'Kapcsolódva', 'Connesso'],
  'Offline — retrying': ['Bağlantı yok — yeniden deneniyor', 'Nincs kapcsolat — újrapróbálás', 'Offline — nuovo tentativo'],
  Partner: ['Karşı taraf', 'Partner', 'Interlocutore'],
  'Your partner': ['Karşı taraf', 'A partnered', 'L’altra persona'],
  Conversation: ['Konuşma', 'Beszélgetés', 'Conversazione'],
  Test: ['Test', 'Teszt', 'Test'],
  Invite: ['Davet et', 'Meghívás', 'Invita'],
  'Invite partner': ['Karşı tarafı davet et', 'Partner meghívása', 'Invita l’altra persona'],
  Settings: ['Ayarlar', 'Beállítások', 'Impostazioni'],
  Languages: ['Diller', 'Nyelvek', 'Lingue'],
  'Invite your partner': ['Karşı tarafı davet et', 'Hívd meg a partneredet', 'Invita l’altra persona'],
  'Let them scan this code, or send them the link.': ['Bu kodu okutsun ya da bağlantıyı gönder.', 'Olvassa be ezt a kódot, vagy küldd el neki a linket.', 'Falle inquadrare questo codice o mandale il link.'],
  'Share link': ['Bağlantıyı paylaş', 'Link megosztása', 'Condividi il link'],
  'When your partner talks, you hear it in {lang} and read it here.': [
    'Karşı taraf konuştuğunda onu {lang} duyar ve burada okursun.',
    'Amikor a partnered beszél, {lang} nyelven hallod, és itt olvashatod.',
    'Quando l’altra persona parla, lo senti in {lang} e lo leggi qui.',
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

  // Translator labels and notes (labels travel between phones in English and are translated on display)
  'Connection test (no AI)': ['Bağlantı testi (yapay zekâ yok)', 'Kapcsolatteszt (MI nélkül)', 'Test di connessione (senza IA)'],
  'Your own voice is sent without translation.': ['Sesin çevrilmeden gönderilir.', 'A hangod fordítás nélkül megy át.', 'La tua voce viene inviata senza traduzione.'],
  'Gemini cannot translate into {lang}.': ['Gemini {lang} diline çeviremez.', 'A Gemini nem tud {lang} nyelvre fordítani.', 'Gemini non sa tradurre in {lang}.'],

  // Translation delay (two phones)
  Live: ['Canlı', 'Élő', 'Diretta'],
  '{n} s': ['{n} sn', '{n} mp', '{n} s'],
  Translation: ['Çeviri', 'Fordítás', 'Traduzione'],
  'Translation delay': ['Çeviri gecikmesi', 'Fordítás késleltetése', 'Ritardo della traduzione'],
  'Plays the translation the moment it arrives': ['Çeviriyi geldiği anda çalar', 'A fordítást azonnal lejátssza, ahogy megérkezik', 'Riproduce la traduzione appena arriva'],
  'Waits up to 2 s so the translation flows': ['Çeviri akıcı olsun diye en fazla 2 sn bekler', 'Legfeljebb 2 mp-et vár, hogy folyamatos legyen a fordítás', 'Aspetta fino a 2 s perché la traduzione scorra'],
  'Waits up to 4 s: smoothest': ['En fazla 4 sn bekler: en akıcısı', 'Legfeljebb 4 mp-et vár: a legfolyamatosabb', 'Aspetta fino a 4 s: la più fluida'],
  'On one phone the translation plays as soon as the speaker taps Done.': [
    'Tek telefonda çeviri, konuşan Bitti’ye dokunur dokunmaz çalar.',
    'Egy telefonon a fordítás akkor szól, amikor a beszélő a Kész gombra koppint.',
    'Con un solo telefono la traduzione parte appena chi parla tocca Fatto.',
  ],
  'Your partner set the translation delay: {value}': ['Karşı taraf çeviri gecikmesini ayarladı: {value}', 'A partnered beállította a fordítás késleltetését: {value}', 'L’altra persona ha impostato il ritardo della traduzione: {value}'],
  'Your partner turned on test mode': ['Karşı taraf test modunu açtı', 'A partnered bekapcsolta a tesztmódot', 'L’altra persona ha attivato la modalità test'],
  'This language pair is not supported': ['Bu dil çifti desteklenmiyor', 'Ez a nyelvpár nem támogatott', 'Questa coppia di lingue non è supportata'],

  'Translation model': ['Çeviri modeli', 'Fordítómodell', 'Modello di traduzione'],
  '{model} — API key not set yet': ['{model} — API anahtarı henüz eklenmedi', '{model} — még nincs API-kulcs', '{model} — chiave API non ancora impostata'],
  'Model switched to {name}': ['Model değişti: {name}', 'Modell átváltva: {name}', 'Modello cambiato: {name}'],
  "{provider} isn't set up yet — its API key is missing on the server (see Settings).": [
    '{provider} henüz kurulmadı — sunucuda API anahtarı eksik (Ayarlar’a bak).',
    '{provider}: még nincs beállítva — hiányzik az API-kulcs a szerveren (lásd Beállítások).',
    '{provider} non è ancora configurato — manca la chiave API sul server (vedi Impostazioni).',
  ],
  'Translation delay · {model}': ['Çeviri gecikmesi · {model}', 'Fordítás késleltetése · {model}', 'Ritardo della traduzione · {model}'],

  // Toasts and errors
  'Microphone unavailable': ['Mikrofon kullanılamıyor', 'A mikrofon nem érhető el', 'Microfono non disponibile'],
  'Turn ended automatically (maximum length reached)': [
    'Konuşma otomatik bitti (azami süreye ulaşıldı)',
    'A kör automatikusan véget ért (elérte a maximális hosszt)',
    'Turno terminato automaticamente (durata massima raggiunta)',
  ],
  'Your partner joined ({lang})': ['Karşı taraf katıldı ({lang})', 'A partnered csatlakozott ({lang})', 'L’altra persona si è collegata ({lang})'],
  'Your partner sent a test sound': ['Karşı taraf bir test sesi gönderdi', 'A partnered teszthangot küldött', 'L’altra persona ha inviato un suono di prova'],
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
  'Your partner scans this with the phone camera, picks their language and taps Start.': [
    'Karşı taraf bunu telefon kamerasıyla okutur, dilini seçer ve Başla’ya dokunur.',
    'A partnered beolvassa a telefonja kamerájával, kiválasztja a nyelvét, és az Indítás gombra koppint.',
    'L’altra persona lo inquadra con la fotocamera, sceglie la sua lingua e tocca Inizia.',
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
  'Your partner speaks {lang} and picks it on their own phone.': [
    'Karşı taraf {lang} konuşuyor ve dilini kendi telefonunda seçiyor.',
    'A partnered nyelve: {lang} — ezt a saját telefonján állítja be.',
    'L’altra persona parla {lang} e lo sceglie sul proprio telefono.',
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
  ready: ['hazır', 'kész', 'pronto'],
  'no key': ['anahtar yok', 'nincs kulcs', 'nessuna chiave'],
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
  // Eleven (Realtime Max) and Eleven Auto
  'Changes apply at once (it reconnects). It stops by itself after 3 minutes without speech.': ['Değişiklikler hemen geçerli olur (yeniden bağlanır). 3 dakika kimse konuşmazsa kendiliğinden durur.', 'A változások azonnal érvénybe lépnek (újracsatlakozik). Ha 3 percig senki sem beszél, magától leáll.', 'Le modifiche valgono subito (si riconnette). Si ferma da solo dopo 3 minuti senza parlato.'],
  'Eleven Auto': ['Eleven Auto', 'Eleven Auto', 'Eleven Auto'],
  'Eleven Auto stopped after 3 minutes without speech': ['Eleven Auto, 3 dakika konuşma olmadığı için durdu', 'Az Eleven Auto leállt, mert 3 percig senki sem beszélt', 'Eleven Auto si è fermato dopo 3 minuti senza parlato'],
  'Eleven Auto works out who is speaking': ['Kimin konuştuğunu Eleven Auto kendisi anlar', 'Az Eleven Auto magától rájön, ki beszél', 'Eleven Auto capisce da solo chi sta parlando'],
  'Eleven connection closed: {reason}': ['Eleven bağlantısı kapandı: {reason}', 'Az Eleven-kapcsolat megszakadt: {reason}', 'Connessione con Eleven chiusa: {reason}'],
  'Eleven takes one language hint per conversation. Try the other one if it often mishears that side.': ['Eleven konuşma başına tek bir dil ipucu alır. Öbür tarafı sık sık yanlış duyuyorsa diğerini dene.', 'Az Eleven beszélgetésenként egy nyelvi támpontot kap. Ha a másik felet gyakran félrehallja, próbáld a másikat.', 'Eleven accetta un solo suggerimento di lingua per conversazione. Se capisce spesso male l’altra parte, prova l’altra lingua.'],
  'From the end of the turn (Done, or when the model decided you had finished) to the first translated sound': ['Sıranın bitişinden (Bitti’ye dokunduğunda ya da model bitirdiğine karar verdiğinde) ilk çevrilmiş sese kadar', 'A megszólalás végétől (Kész, vagy amikor a modell úgy döntött, hogy befejezted) az első lefordított hangig', 'Dalla fine del turno (Fatto, o quando il modello ha deciso che avevi finito) al primo suono tradotto'],
  'Hearing {lang}…': ['{^lang} konuşma duyuluyor…', '{^lang} beszédet hallok…', 'Sento parlare {lang}…'],
  'How each person sounds in the other language, with every model and on both phones. "Like the speaker": Gemini copies the real voice; Eleven, which can\'t, uses its default voice.': ['Her kişinin diğer dilde nasıl duyulacağı; tüm modellerde ve iki telefonda da geçerlidir. "Konuşan gibi": Gemini gerçek sesi taklit eder; bunu yapamayan Eleven kendi varsayılan sesini kullanır.', 'Hogyan szól az egyes emberek hangja a másik nyelven, minden modellnél és mindkét telefonon. „Mint a beszélő”: a Gemini utánozza a valódi hangot; az Eleven ezt nem tudja, ezért a saját alaphangját használja.', 'Come suona ciascuno nell’altra lingua, con tutti i modelli e su entrambi i telefoni. «Come chi parla»: Gemini imita la voce reale; Eleven, che non può farlo, usa la sua voce predefinita.'],
  'Listening — just talk': ['Dinliyor — konuşmanız yeterli', 'Figyel — csak beszéljetek', 'In ascolto — parlate pure'],
  'Live plays the translation the moment it arrives: fastest, but Gemini speaks in bursts. 2 s and 4 s wait until that much is ready (or that long has passed), so it flows in whole phrases. Gemini itself needs about 1.5 s on top. Both phones use the same. Eleven speaks each turn in one go, so it plays at once.': ['Canlı, çeviriyi geldiği anda çalar: en hızlısı, ama Gemini parça parça konuşur. 2 sn ve 4 sn, o kadar çeviri hazır olana (ya da o kadar süre geçene) kadar bekler; böylece cümleler akıcı gelir. Gemini’nin kendisi buna ek olarak yaklaşık 1,5 sn ister. İki telefon da aynısını kullanır. Eleven her sırayı tek seferde söyler, bu yüzden hemen çalar.', 'Az Élő azonnal lejátssza a fordítást, ahogy megérkezik: ez a leggyorsabb, de a Gemini szakaszosan beszél. A 2 mp és a 4 mp megvárja, amíg ennyi fordítás összegyűlik (vagy ennyi idő eltelik), így egész mondatrészek szólnak folyamatosan. Ehhez jön még a Gemini saját, kb. 1,5 mp-es késése. Mindkét telefon ugyanazt használja. Az Eleven minden megszólalást egyben mond el, ezért azonnal szól.', 'Diretta riproduce la traduzione appena arriva: è la più rapida, ma Gemini parla a scatti. 2 s e 4 s aspettano finché ce n’è abbastanza (o finché è passato quel tempo), così scorre a frasi intere. Gemini di suo aggiunge circa 1,5 s. Entrambi i telefoni usano lo stesso. Eleven dice ogni turno tutto insieme, quindi parte subito.'],
  'One voice speaks both directions in this mode.': ['Bu modda iki yönü de tek bir ses konuşur.', 'Ebben a módban egy hang beszél mindkét irányban.', 'In questa modalità una sola voce parla in entrambe le direzioni.'],
  'Patience': ['Sabır', 'Türelem', 'Pazienza'],
  'The model judges from what was said whether the person has finished.': ['Model, söylenenden kişinin sözünü bitirip bitirmediğini anlar.', 'A modell abból ítéli meg, amit mondtak, hogy befejezte-e az illető.', 'Il modello capisce da ciò che è stato detto se la persona ha finito.'],
  'Put the phone between you and tap Start. Then just talk, one at a time: when one of you finishes, the phone says it in the other language. Nobody needs to tap.': ['Telefonu aranıza koyun ve Başlat’a dokunun. Sonra sırayla konuşun: biriniz bitirince telefon bunu diğer dilde söyler. Kimsenin dokunmasına gerek yok.', 'Tegyétek a telefont közétek, és koppintsatok az Indításra. Utána csak beszéljetek felváltva: amikor valaki befejezi, a telefon kimondja a másik nyelven. Senkinek sem kell koppintania.', 'Mettete il telefono tra voi e toccate Avvia. Poi parlate a turno: quando uno di voi finisce, il telefono lo dice nell’altra lingua. Nessuno deve toccare nulla.'],
  'Speaking the translation…': ['Çeviri söyleniyor…', 'Mondja a fordítást…', 'Sta dicendo la traduzione…'],
  'Speech recognition tuned to': ['Konuşma tanımanın ayarlı olduğu dil', 'A beszédfelismerés erre a nyelvre hangolva', 'Riconoscimento vocale tarato su'],
  'Tap Start, then just talk': ['Başlat’a dokunun, sonra konuşun', 'Koppints az Indításra, aztán csak beszéljetek', 'Tocca Avvia, poi parlate'],
  'To add a key: Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY, ELEVENLABS_API_KEY, DEEPL_API_KEY), then redeploy. DeepL also needs the ElevenLabs key.': ['Anahtar eklemek için: Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY, ELEVENLABS_API_KEY, DEEPL_API_KEY), sonra yeniden yayınlayın (Redeploy). DeepL için ElevenLabs anahtarı da gerekir.', 'Kulcs hozzáadása: Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY, ELEVENLABS_API_KEY, DEEPL_API_KEY), majd Redeploy. A DeepL-hez az ElevenLabs-kulcs is kell.', 'Per aggiungere una chiave: Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY, ELEVENLABS_API_KEY, DEEPL_API_KEY), poi Redeploy. DeepL richiede anche la chiave ElevenLabs.'],
  'Translating…': ['Çevriliyor…', 'Fordítás…', 'Traduzione…'],
  'Voice': ['Ses', 'Hang', 'Voce'],
  'speaks {s} after the end': ['bitişten {s} sonra konuşur', '{s} múlva szólal meg', 'parla {s} dopo la fine'],
  'Eager': ['Hızlı', 'Gyors', 'Rapido'],
  'Normal': ['Normal', 'Normál', 'Normale'],
  'Patient': ['Sabırlı', 'Türelmes', 'Paziente'],
  'Translates at the first pause: fastest, but may cut in': ['İlk duraklamada çevirir: en hızlısı, ama araya girebilir', 'Az első szünetnél fordít: a leggyorsabb, de közbevághat', 'Traduce alla prima pausa: il più veloce, ma può interrompere'],
  'Waits for a natural end of the sentence': ['Cümlenin doğal sonunu bekler', 'Megvárja a mondat természetes végét', 'Aspetta la fine naturale della frase'],
  'Lets you pause and think before it translates': ['Çevirmeden önce durup düşünmene izin verir', 'Hagy szünetet tartani és gondolkodni, mielőtt fordít', 'Ti lascia fare pause e pensare prima di tradurre'],
  'Start': ['Başlat', 'Indítás', 'Avvia'],
  'Stop': ['Durdur', 'Leállítás', 'Ferma'],
  'Start listening': ['Dinlemeye başla', 'Figyelés indítása', 'Avvia l’ascolto'],
  'Stop listening': ['Dinlemeyi durdur', 'Figyelés leállítása', 'Ferma l’ascolto'],
  'Gemini (Gemini 4 Live Translate) translates while you speak. Eleven (Eleven Realtime Max) waits for Done, then says the whole turn at once. Eleven Auto needs no tapping: it decides itself when each of you has finished. DeepL: Eleven writes down what you say, DeepL translates it when you tap Done (it only ever translates), and an Eleven voice says it.': ['Gemini (Gemini 4 Live Translate) sen konuşurken çevirir. Eleven (Eleven Realtime Max) Bitti’yi bekler, sonra tüm sırayı bir kerede söyler. Eleven Auto’da dokunmaya gerek yok: her birinizin ne zaman bitirdiğine kendisi karar verir. DeepL: Eleven söylediklerini yazıya döker, Bitti’ye dokununca DeepL çevirir (yalnızca çeviri yapar) ve bir Eleven sesi okur.', 'A Gemini (Gemini 4 Live Translate) beszéd közben fordít. Az Eleven (Eleven Realtime Max) megvárja a Készt, aztán egyben mondja el az egészet. Az Eleven Autónál nem kell koppintani: maga dönti el, mikor fejezte be valaki. DeepL: az Eleven leírja, amit mondasz, a Kész után a DeepL lefordítja (mindig csak fordít), és egy Eleven-hang mondja el.', 'Gemini (Gemini 4 Live Translate) traduce mentre parli. Eleven (Eleven Realtime Max) aspetta Fatto, poi dice tutto il turno in una volta. Con Eleven Auto non serve toccare: decide da solo quando ognuno di voi ha finito. DeepL: Eleven trascrive ciò che dici, quando tocchi Fatto DeepL lo traduce (sa solo tradurre) e una voce Eleven lo legge.'],
  'Gemini (Gemini 4 Live Translate) translates while you speak. Eleven (Eleven Realtime Max) waits for Done, then says the whole turn at once. DeepL: Eleven writes down what you say, DeepL translates it when you tap Done (it only ever translates), and an Eleven voice says it.': ['Gemini (Gemini 4 Live Translate) sen konuşurken çevirir. Eleven (Eleven Realtime Max) Bitti’yi bekler, sonra tüm sırayı bir kerede söyler. DeepL: Eleven söylediklerini yazıya döker, Bitti’ye dokununca DeepL çevirir (yalnızca çeviri yapar) ve bir Eleven sesi okur.', 'A Gemini (Gemini 4 Live Translate) beszéd közben fordít. Az Eleven (Eleven Realtime Max) megvárja a Készt, aztán egyben mondja el az egészet. DeepL: az Eleven leírja, amit mondasz, a Kész után a DeepL lefordítja (mindig csak fordít), és egy Eleven-hang mondja el.', 'Gemini (Gemini 4 Live Translate) traduce mentre parli. Eleven (Eleven Realtime Max) aspetta Fatto, poi dice tutto il turno in una volta. DeepL: Eleven trascrive ciò che dici, quando tocchi Fatto DeepL lo traduce (sa solo tradurre) e una voce Eleven lo legge.'],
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
