# Tolmács: a live interpreter for two phones

Two people open the same link on two phones and put on headphones. When one of you talks, your phone sends your voice to a speech-to-speech translation model: **Gemini** (`gemini-4-live-translate`, translates while you speak) or **Eleven** (ElevenLabs Realtime Max, `eleven_realtime_v1_max`, translates the whole turn the moment you tap Done), whichever you pick at the top. **DeepL**, the default, is a chain of three specialists rather than one model: Eleven's speech recognition writes down what you say, DeepL translates it when you tap Done, and an Eleven voice says it. On one phone there is one more choice, **Eleven Auto**: nobody taps, and the model decides when each person has finished. The other phone plays the translated voice and shows the text. Then the other person replies.

The start page asks for nothing but the essentials: one phone or two, your language, and Start. There are no names: the other person is shown by their language (for example "Turkish · Connected"). To invite someone, tap the pill at the top: they scan the QR code (or you share the link), pick their language and tap Start.

The screen is dark, like live subtitles: the newest sentence is large at the bottom and earlier ones fade upward (scroll up for the history). Your own words are amber and the other person's are teal, and a soft glow in the speaker's colour follows the voice level. A floating bar at the bottom holds the big Talk button, the language button (for example `EN/TR`) and Settings. The pill at the top shows who you are talking with and their language, or opens the invite while you are alone. Next to it is the model switch, and below that the delay switch for Gemini (see below). On one phone the screen is kept bare: the top shows only the language pair (plus the patience switch with Eleven Auto), the middle is empty until someone talks, and the model is picked in Settings.

**Model** (on two phones the switch at the top, `Gemini · Eleven · DeepL`; on one phone Settings → Translation, `Gemini · Eleven · Eleven Auto · DeepL`): on two phones, changing it on one phone changes it on both, and the other phone shows a note. That way you can try the same conversation with each. A phone starts on **DeepL** (or, without its keys, on the first model that has them) and then remembers your choice. Each uses the most advanced model available:

| Switch | Model | How it works |
| --- | --- | --- |
| Gemini | Gemini 4 Live Translate (`gemini-4-live-translate`) | Translates while you speak, in bursts; the listener hears it after the delay chosen below. |
| Eleven | ElevenLabs Realtime Max (`eleven_realtime_v1_max`) | You tap Talk and Done. Your words go to the model as you speak, with its turn detection off, so only Done ends the turn; then it translates the whole turn at once and says it. Under each sentence: "speaks 0.7 s after the end", the time from Done to the first translated sound. |
| DeepL | Eleven Scribe v3 Live → DeepL → Eleven v4 Turbo | You tap Talk and Done. Eleven's live speech recognition (`scribe_v3_live`) writes your words down as you speak; at Done, DeepL translates the whole turn (with the last two sentences in that language as context) and Eleven v4 Turbo (`eleven_v4_turbo`) says it. DeepL only ever translates, so it cannot answer a question instead of translating it. Under each sentence: the time from Done to the first translated sound. |
| Eleven Auto | Eleven Realtime Max, hands-free (**one phone only**) | Tap Start once, then just talk and take turns. The model hears both of you, decides when someone has finished, works out which language they spoke, and says the translation in the other one. Tap Stop to end. |

All of them handle English, Turkish, Hungarian and Italian in every direction. The label under each sentence shows which one translated it. A model whose API key is missing is hidden from the switch at the top and greyed out in Settings.

**Eleven Auto settings** (the switch at the top while Eleven Auto is on, and Settings → Eleven Auto). A change reconnects at once:
- **Patience**: **Eager · Normal · Patient** (default Normal). The model judges from what was said whether the person has finished; Eager translates at the first chance, Patient lets you pause and think. This is Eleven Realtime's only turn setting (its semantic turn detection); it has no fixed-pause option.
- **Voice**: Female or Male. One voice speaks both directions in this mode.
- **Speech recognition tuned to**: either language. The model is told both languages, but its speech recognition takes one hint.
- While a translation plays (and a moment after), the model hears silence, so it never translates its own voice from the loudspeaker. It stops by itself after 3 minutes without speech, so it never runs up a bill unnoticed.

**One phone** (the lobby's second tab, or Settings → Phones): both people share a single phone, for example lying on the table between you. There is one Talk button and a toggle next to it that shows who speaks now (for example `EN` / `TR`); the language pair sits at the top (`EN ⇄ TR`) and opens the language picker. Tap Talk, speak, and tap Done. The phone then says the translation out loud in the other language and writes it in the chat. After each turn the toggle switches to the other person by itself; you can also set it by hand. Details:
- The translated sound is held until the speaker taps Done, so the loudspeaker never talks over them or leaks into the mic.
- The hint above Talk is in the language of whoever's turn it is.
- If nothing was understood, the toggle stays put so the same person can try again.
- The voices follow the same speaker rule as below.
- No second phone is linked, and the mode is remembered on the phone.

**Delay** (the switch below the model, two phones, Gemini only): **Live · 2 s · 4 s**. Gemini speaks in bursts: a phrase, then a pause while they wait for more of your words. The delay decides how long the listener's phone holds the translation before playing it:
- **Live** plays it the moment it arrives. This is the fastest, but it can sound choppy.
- **2 s** and **4 s** wait until that much translation is ready, or that long has passed since the first sound, so it flows in whole phrases. If the sound runs dry mid-sentence, it gathers again the same way.
- It starts at **2 s**. Eleven and DeepL have no delay switch: it says the whole turn as soon as the speaker taps Done.
- Gemini's own delay comes on top (about 1.5 s from your first words to its first translated sound).
- Both phones use the same setting: changing it on one changes it on the other, and the other phone shows a note. It also applies to the AI practice partner and to "Hear my own translation too".
- On one phone there is no switch: the translation plays as soon as the speaker taps Done.

**Languages.** English, Turkish, Hungarian and Italian are one tap away; the other 21 are under "More languages…".
- Change them at any time, mid-conversation too: the language button in the bottom bar (two phones), the `EN ⇄ TR` pair at the top (one phone), Settings → Languages, or the lobby.
- On one phone you set both sides. Picking the language the other side already has swaps the two, and ⇄ swaps them on purpose.
- On two phones each person sets only their own language, and the partner's phone follows at once.
- The interface follows the language you speak: English, Türkçe, Magyar or Italiano (other languages get English). On one phone the hint above Talk is in the language of whoever's turn it is.
- A new phone starts in the browser's language if it is one of the four, otherwise English. The partner starts as Turkish (English for Turkish speakers).

**Voices** (Settings → Voices): the translated voice follows the person who is speaking, chosen by the language they speak. By default **the Turkish speaker sounds female** and **the English and Hungarian speakers sound male**; Italian and other speakers sound like themselves. The setting is shared by both phones and used by Gemini, Eleven and DeepL. The choices are Female (Gemini's Kore voice, Eleven's `sarah`), Male (Gemini's Charon, Eleven's `brian`) and Like the speaker (Gemini copies the real voice; Eleven uses its default voice; DeepL uses the female voice, since a voice model cannot copy you). Eleven Auto has its own single voice (see above).

## How to talk

With Gemini, Eleven and DeepL these are the only two ways to talk, on both one and two phones (Eleven Auto needs no tapping):

- **Tap to talk**: tap Talk, speak, then tap Done. With Gemini on two phones the translation streams while you speak, so your partner hears it after the model's own delay plus the delay you chose at the top. With Eleven and DeepL, and on one phone, it plays as soon as you tap Done.
- **Hold to talk**: keep Talk pressed (longer than 0.6 s) while you talk, and let go to finish.

### Practise with an AI partner

While you are alone, the screen offers **Or practise first**: pick Café, Taxi, Hotel or Chat. An AI partner who speaks your practice language (shown at the top as "Turkish" with an AI badge; change it on that screen or in Settings → Languages) starts the conversation:
- Its lines are written by Gemini (`gemini-helium`, minimal thinking) and spoken by Gemini TTS (`gemini-3.8-flash-lite-tts`) in the voice set for speakers of its language, and that same voice carries over into its translation.
- Its voice then streams into the chosen model's translation in real time, exactly like a real partner's, so you hear the translation (after the chosen delay) and quietly its own voice underneath.
- It hears what the interpreter made of your answer, so a bad translation confuses it just like it would a person.
- Its lines always need `GEMINI_API_KEY`, whichever model translates. End it with ✕ next to the pill at the top. It stops by itself when a real partner joins.

With Gemini, Eleven and DeepL a session opens only for your turn, so you pay only for the seconds you speak; Eleven Auto keeps one session open while it listens. Under each sentence you see the model and its timing: for Gemini the time to first sound (before the delay you chose) and the tail after you stopped, for Eleven and DeepL the time from the end of the turn to the first translated sound.

**Test mode** (Settings → Connection) sends your voice untranslated, to check headphones and the link without using credits. While it is on, the model switch (at the top, or on one phone in Settings) gets one more option, **Test**; tap another model there to leave it.

## Setup

### 1. API keys (Vercel → Project → Settings → Environment Variables)

| Variable | Where to get it |
| --- | --- |
| `GEMINI_API_KEY` | <https://aistudio.google.com/apikey>. Turn on billing for the Google Cloud project behind the key. |
| `ELEVENLABS_API_KEY` | <https://elevenlabs.io/app/settings/api-keys>. Realtime is being rolled out gradually; if the key works but Eleven reports that the model is not available, your account does not have it yet. |
| `ELEVEN_VOICE_FEMALE`, `ELEVEN_VOICE_MALE` | Optional. Eleven voices for Female and Male (defaults `sarah` and `brian`). |
| `ELEVEN_REALTIME_MODEL` | Optional. Default `eleven_realtime_v1_max`; `eleven_realtime_v1_mini` is the cheaper one. |
| `DEEPL_API_KEY` | <https://www.deepl.com/your-account/keys>. For the DeepL option, which also needs `ELEVENLABS_API_KEY` (speech recognition and voice). Free and Pro keys both work; the app finds the right DeepL server. |
| `DEEPL_MODEL_TYPE` | Optional. `prefer_quality_optimized` (default, DeepL's best model where it has it), `quality_optimized` or `latency_optimized` (faster). |
| `ELEVEN_STT_MODEL`, `ELEVEN_TTS_MODEL` | Optional. DeepL option's speech recognition (default `scribe_v3_live`; `scribe_v2_realtime` also works) and voice model (default `eleven_v4_turbo`). |
| `ELEVEN_TTS_VOICE_FEMALE`, `ELEVEN_TTS_VOICE_MALE`, `ELEVEN_TTS_VOICE_DEFAULT` | Optional. Eleven voice IDs for the DeepL option (defaults: Sarah `EXAVITQu4vr4xnSDxMaL`, Brian `nPczCjzI2devNBz1zQrb`; "Like the speaker" uses the female one). Any voice in the ElevenLabs account works, including your own cloned voices: `/api/usage?voices` lists the account's own voices with their IDs. |
| `DEEPL_API_URL`, `ELEVEN_STT_WS_URL` | Optional. Point at another DeepL server or speech-recognition WebSocket (used by the tests). |
| `ACCESS_CODE` | Optional. When set, visitors need this code. The invite link and QR code carry it automatically. |
| `NPC_MODEL`, `NPC_TTS_MODEL` | Optional. Override the practice partner's text model (default `gemini-helium`) and speech model (default `gemini-3.8-flash-lite-tts`). |

After adding or changing variables, **redeploy** (Deployments → ⋯ → Redeploy). Settings → Translation shows which keys are there. Qwen and Palabra are no longer used: their variables (`QWEN_*`, `PALABRA_*`) can be deleted from the Vercel project.

### 2. Credits

- **Gemini**: pay-as-you-go on the Gemini API paid tier. Practice with the AI partner also uses Gemini (a short text reply and a few seconds of speech per line, on top of the translation). The free tier works too, but Google may use free-tier data to improve its products.
- **Eleven**: Realtime is billed per connected minute plus the model's audio tokens, from your ElevenLabs plan's credits or usage billing. Eleven Auto is connected the whole time it listens (it stops after 3 minutes of silence); Eleven tap mode only during a turn.
- **DeepL**: DeepL bills per translated character (DeepL API Free has a monthly free allowance). Eleven bills the speech recognition per minute of audio and the voice per character, from your ElevenLabs plan.

## Local development

```bash
npm install
cp .env.example .env   # then fill in the keys
npm run dev            # http://localhost:5173 (open on two devices on your LAN)
npm run test:e2e       # headless phones against mock Gemini, Eleven and DeepL servers
```

The microphone needs HTTPS (or localhost). To test on a real phone, use the Vercel deployment.

## Architecture

- `src/`: React app built with Vite. The interface strings for Turkish, Hungarian and Italian live in `src/lib/i18n.ts`; the font is Inter Tight, bundled.
  - Audio is captured at 16 kHz with an AudioWorklet.
  - Each turn opens a translation session from the speaker's phone: a Gemini Live session with a short-lived token, or an Eleven Realtime WebSocket with a short-lived client secret (audio resampled to 24 kHz), or for DeepL an Eleven speech-recognition WebSocket with a single-use token (16 kHz), followed at Done by one request that translates and voices the turn. Eleven Auto keeps one Realtime session open with the model's own turn detection, and `src/lib/langdetect.ts` tells from the words which person spoke. The API keys never reach the browser.
  - The listener's phone holds Gemini's translated sound for the chosen delay (`SmoothFeed` in `src/lib/audio/player.ts`).
- The two phones talk over WebRTC (PeerJS) and send turns, transcripts and the translated audio directly. The PeerJS cloud broker and its TURN servers handle connection setup.
- `api/`: Vercel functions.
  - `config`
  - `gemini-token` creates an ephemeral Live API token.
  - `eleven-session` creates a short-lived Eleven Realtime client secret with the interpreter instructions, voice and turn detection.
  - `usage` reports the ElevenLabs and DeepL allowances used and left (`?detail` adds credits per model, `?voices` the account's own voices).
  - `scribe-token` creates a single-use Eleven speech-recognition token.
  - `deepl-speak` translates a turn with DeepL and streams it back as Eleven v4 Turbo speech (one JSON line with the translation, then raw 24 kHz PCM).
  - `npc` writes and voices the AI practice partner's next line (Gemini Interactions API: text, then TTS as raw PCM).
