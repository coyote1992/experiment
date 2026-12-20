# Tolmács: a live interpreter for two phones

Two people open the same link on two phones and put on headphones. When one of you talks, your phone streams your voice to a live speech-to-speech translation model: **Gemini** (`gemini-4-live-translate`) or **Palabra** (Delta2), whichever you pick at the top. The other phone plays the translated voice and shows the text. Then the other person replies.

The start page asks for nothing but the essentials: one phone or two, your language, and Start. There are no names: the other person is shown by their language (for example "Turkish · Connected"). To invite someone, tap the pill at the top: they scan the QR code (or you share the link), pick their language and tap Start.

The screen is dark, like live subtitles: the newest sentence is large at the bottom and earlier ones fade upward (scroll up for the history). Your own words are amber and the other person's are teal, and a soft glow in the speaker's colour follows the voice level. A floating bar at the bottom holds the big Talk button, the language button (for example `EN/TR`) and Settings. The pill at the top shows who you are talking with and their language, or opens the invite while you are alone. Next to it is the model switch, and below that the delay switch (see below).

**Model** (the switch at the top, `Gemini · Palabra`; also Settings → Translation): changing it on one phone changes it on both, and the other phone shows a note. That way you can try the same conversation with both. Each always uses its newest model:

| Switch | Model | English, Turkish, Hungarian, Italian |
| --- | --- | --- |
| Gemini | Gemini 4 Live Translate (`gemini-4-live-translate`) | Speech, every pair |
| Palabra | **Delta2** where it is supported, otherwise Palabra's standard model | Speech, every pair. English ↔ Italian runs on Delta2. Delta2 covers only EN, DE, ES, FR, IT, NL, PT and RU, so any pair with Turkish or Hungarian uses the standard model. |

The label under each sentence shows which one translated it (for example `Palabra · Delta2` or `Palabra · Standard`). A model whose API key is missing is hidden from the switch at the top and greyed out in Settings.

**One phone** (the lobby's second tab, or Settings → Phones): both people share a single phone, for example lying on the table between you. There is one Talk button and a toggle next to it that shows who speaks now (for example `EN` / `TR`); the language pair sits at the top (`EN ⇄ TR`) and opens the language picker. Tap Talk, speak, and tap Done. The phone then says the translation out loud in the other language and writes it in the chat. After each turn the toggle switches to the other person by itself; you can also set it by hand. Details:
- The translated sound is held until the speaker taps Done, so the loudspeaker never talks over them or leaks into the mic.
- The hint above Talk is in the language of whoever's turn it is.
- If nothing was understood, the toggle stays put so the same person can try again.
- The voices follow the same speaker rule as below.
- No second phone is linked, and the mode is remembered on the phone.

**Delay** (the switch below the model, two phones): **Live · 2 s · 4 s**. The models speak in bursts: a phrase, then a pause while they wait for more of your words. The delay decides how long the listener's phone holds the translation before playing it:
- **Live** plays it the moment it arrives. This is the fastest, but it can sound choppy.
- **2 s** and **4 s** wait until that much translation is ready, or that long has passed since the first sound, so it flows in whole phrases. If the sound runs dry mid-sentence, it gathers again the same way.
- Each model remembers its own delay: **Gemini starts at 2 s, Palabra at Live**. Switching the model switches the delay with it.
- The model's own delay comes on top (with Gemini about 1.5 s from your first words to its first translated sound).
- Both phones use the same setting: changing it on one changes it on the other, and the other phone shows a note. It also applies to the AI practice partner and to "Hear my own translation too".
- On one phone there is no switch: the translation plays as soon as the speaker taps Done.

**Languages.** English, Turkish, Hungarian and Italian are one tap away; the other 21 are under "More languages…".
- Change them at any time, mid-conversation too: the language button in the bottom bar (two phones), the `EN ⇄ TR` pair at the top (one phone), Settings → Languages, or the lobby.
- On one phone you set both sides. Picking the language the other side already has swaps the two, and ⇄ swaps them on purpose.
- On two phones each person sets only their own language, and the partner's phone follows at once.
- The interface follows the language you speak: English, Türkçe, Magyar or Italiano (other languages get English). On one phone the hint above Talk is in the language of whoever's turn it is.
- A new phone starts in the browser's language if it is one of the four, otherwise English. The partner starts as Turkish (English for Turkish speakers).

**Voices** (Settings → Voices): the translated voice follows the person who is speaking, chosen by the language they speak. By default **the Turkish speaker sounds female** and **the English and Hungarian speakers sound male**; Italian and other speakers sound like themselves. The setting is shared by both phones and used by both models. The choices are Female (Gemini's Kore voice, Palabra's `default_high`), Male (Gemini's Charon, Palabra's `default_low`) and Like the speaker (Gemini copies the real voice; Palabra picks a matching higher or lower voice).

## How to talk

These are the only two ways to talk, on both one and two phones:

- **Tap to talk**: tap Talk, speak, then tap Done. On two phones the translation streams while you speak, so your partner hears it after the model's own delay plus the delay you chose at the top. On one phone it plays as soon as you tap Done.
- **Hold to talk**: keep Talk pressed (longer than 0.6 s) while you talk, and let go to finish.

### Practise with an AI partner

While you are alone, the screen offers **Or practise first**: pick Café, Taxi, Hotel or Chat. An AI partner who speaks your practice language (shown at the top as "Turkish" with an AI badge; change it on that screen or in Settings → Languages) starts the conversation:
- Its lines are written by Gemini (`gemini-helium`, minimal thinking) and spoken by Gemini TTS (`gemini-3.8-flash-lite-tts`) in the voice set for speakers of its language, and that same voice carries over into its translation.
- Its voice then streams into the chosen model's translation in real time, exactly like a real partner's, so you hear the translation (after the chosen delay) and quietly its own voice underneath.
- It hears what the interpreter made of your answer, so a bad translation confuses it just like it would a person.
- Its lines always need `GEMINI_API_KEY`, whichever model translates. End it with ✕ next to the pill at the top. It stops by itself when a real partner joins.

A translation session opens only for your turn, so you pay only for the seconds you speak. Under each sentence you see the model, the time to first sound (the model's own delay, before the delay you chose) and the tail after you stopped.

**Test mode** (Settings → Connection) sends your voice untranslated, to check headphones and the link without using credits. While it is on, the model switch at the top gets a third option, **Test**; tap Gemini or Palabra there to leave it.

## Setup

### 1. API keys (Vercel → Project → Settings → Environment Variables)

| Variable | Where to get it |
| --- | --- |
| `GEMINI_API_KEY` | <https://aistudio.google.com/apikey>. Turn on billing for the Google Cloud project behind the key. |
| `PALABRA_API_KEY` | <https://platform.palabra.ai>, under API keys. (Already set on the Vercel project.) |
| `ACCESS_CODE` | Optional. When set, visitors need this code. The invite link and QR code carry it automatically. |
| `NPC_MODEL`, `NPC_TTS_MODEL` | Optional. Override the practice partner's text model (default `gemini-helium`) and speech model (default `gemini-3.8-flash-lite-tts`). |

After adding or changing variables, **redeploy** (Deployments → ⋯ → Redeploy). Settings → Translation shows which keys are there. Qwen is no longer used: its variables (`QWEN_*`) can be deleted from the Vercel project.

### 2. Credits

- **Gemini**: pay-as-you-go on the Gemini API paid tier. Practice with the AI partner also uses Gemini (a short text reply and a few seconds of speech per line, on top of the translation). The free tier works too, but Google may use free-tier data to improve its products.
- **Palabra**: top up the balance or choose a plan at platform.palabra.ai. The API is limited to 10 concurrent sessions.

## Local development

```bash
npm install
cp .env.example .env   # then fill in the keys
npm run dev            # http://localhost:5173 (open on two devices on your LAN)
npm run test:e2e       # two headless phones against mock Gemini and Palabra servers
```

The microphone needs HTTPS (or localhost). To test on a real phone, use the Vercel deployment.

## Architecture

- `src/`: React app built with Vite. The interface strings for Turkish, Hungarian and Italian live in `src/lib/i18n.ts`; the font is Inter Tight, bundled.
  - Audio is captured at 16 kHz with an AudioWorklet.
  - Each turn opens a translation session from the speaker's phone: a Gemini Live session with a short-lived token, or a single-use Palabra streaming session. The API keys never reach the browser.
  - The listener's phone holds the translated sound for the delay chosen for that model (`SmoothFeed` in `src/lib/audio/player.ts`).
- The two phones talk over WebRTC (PeerJS) and send turns, transcripts and the translated audio directly. The PeerJS cloud broker and its TURN servers handle connection setup.
- `api/`: Vercel functions.
  - `config`
  - `gemini-token` creates an ephemeral Live API token.
  - `palabra-session` creates a single-use Palabra streaming session.
  - `npc` writes and voices the AI practice partner's next line (Gemini Interactions API: text, then TTS as raw PCM).
