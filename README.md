# Tolmács: a live interpreter for two phones

Two people open the same link on two phones and put on headphones. When one of you talks, your phone streams your voice to a live speech-to-speech translation model. The other phone plays the translated voice and shows the text. Then the other person replies.

The screen is dark, like live subtitles: the newest sentence is large at the bottom and earlier ones fade upward (scroll up for the history). Your own words are amber and the other person's are teal, and a soft glow in the speaker's colour follows the voice level. A floating bar at the bottom holds the big Talk button, the language button (for example `EN/TR`) and Settings. The pill at the top shows who you are talking with and their language, or opens the invite while you are alone.

**One phone** (the lobby's second tab, or Settings → Phones): both people share a single phone, for example lying on the table between you. There is one Talk button and a toggle next to it that shows who speaks now (for example `EN` / `TR`); the language pair sits at the top (`EN ⇄ TR`) and opens the language picker. Tap Talk, speak, and tap Done. The phone then says the translation out loud in the other language and writes it in the chat. After each turn the toggle switches to the other person by itself; you can also set it by hand. Details:
- The translated sound is held until the speaker taps Done, so the loudspeaker never talks over them or leaks into the mic.
- The hint above Talk is in the language of whoever's turn it is.
- If nothing was understood, the toggle stays put so the same person can try again.
- The voices follow the same speaker rule as below.
- No second phone is linked, and the mode is remembered on the phone.

The model switch at the top (**Gemini · Qwen · Palabra**) changes the model for both phones at once. That way the same conversation can be A/B tested on all three.

| Switch | Model | English, Turkish, Hungarian, Italian | Notes |
| --- | --- | --- | --- |
| Gemini | `gemini-4-live-translate` (Gemini Live API) | Speech, every pair | Preset voices Kore (female) / Charon (male), or it mirrors the speaker. |
| Qwen | `qwen3.8-livetranslate-flash-realtime` (Alibaba Model Studio) | Speech, except into Hungarian | Hungarian is a text-only target. The listener's phone reads it aloud with the phone's own voice. |
| Palabra | Palabra speech-to-speech; **Delta2** where it is supported | Speech, every pair; English ↔ Italian on Delta2 | Delta2 covers only EN, DE, ES, FR, IT, NL, PT and RU, so Turkish and Hungarian use Palabra's standard model. |

**Languages.** English, Turkish, Hungarian and Italian are one tap away; the other 21 are under "More languages…".
- Change them at any time, mid-conversation too: the language button in the bottom bar (two phones), the `EN ⇄ TR` pair at the top (one phone), Settings → Languages, or the lobby.
- On one phone you set both sides. Picking the language the other side already has swaps the two, and ⇄ swaps them on purpose.
- On two phones each person sets only their own language, and the partner's phone follows at once.
- The interface follows the language you speak: English, Türkçe, Magyar or Italiano (other languages get English). On one phone the hint above Talk is in the language of whoever's turn it is.
- A new phone starts in the browser's language if it is one of the four, otherwise English. The partner starts as Turkish (English for Turkish speakers).

**Voices** (Settings → Voices): the translated voice follows the person who is speaking, chosen by the language they speak. By default **the Turkish speaker sounds female** and **the English and Hungarian speakers sound male**; Italian and other speakers sound like themselves. The setting is shared by both phones and used by every model. The choices are Female, Male and Like the speaker (Gemini Kore/Charon, Palabra `default_high`/`default_low`, Qwen Tina/Harvey).

## How to talk

These are the only two ways to talk, on both one and two phones:

- **Tap to talk**: tap Talk, speak, then tap Done. On two phones the translation streams while you speak, so your partner hears it with a short delay. With Gemini the listener's phone first gathers about 1.5 s of translation before playing (and again whenever it runs dry), because Gemini speaks in bursts and played live they sound choppy; Palabra plays live. On one phone it plays as soon as you tap Done.
- **Hold to talk**: keep Talk pressed (longer than 0.6 s) while you talk, and let go to finish.

### Practise with an AI partner

While you are alone, the screen offers **Or practise first**: pick Café, Taxi, Hotel or Chat. An AI partner who speaks your practice language (shown at the top as "Turkish" with an AI badge; change it on that screen or in Settings → Languages) starts the conversation:
- Its lines are written by Gemini (`gemini-helium`, minimal thinking) and spoken by Gemini TTS (`gemini-3.8-flash-lite-tts`) in the voice set for speakers of its language, and that same voice carries over into its translation.
- Its voice then streams into the selected translation model in real time, exactly like a real partner's, so you hear the translation and quietly its own voice underneath.
- It hears what the interpreter made of your answer, so a bad translation confuses it just like it would a person.
- It needs only `GEMINI_API_KEY`. End it with ✕ next to the pill at the top. It stops by itself when a real partner joins.

Each model session opens only for your turn, so you pay only for the seconds you speak. Under each sentence you see the time to first sound and the tail after you stopped. Use these to compare models.

## Setup

### 1. API keys (Vercel → Project → Settings → Environment Variables)

| Variable | Where to get it |
| --- | --- |
| `GEMINI_API_KEY` | <https://aistudio.google.com/apikey>. Turn on billing for the Google Cloud project behind the key. |
| `QWEN_API_KEY` | Alibaba Cloud Model Studio (modelstudio.console.alibabacloud.com), **Singapore** region, under API Key. |
| `QWEN_REALTIME_URL` | `wss://dashscope-intl.aliyuncs.com/api-ws/v1/realtime` for an Alibaba Cloud Model Studio key (already set on the Vercel project). Delete it to use a QwenCloud key (home.qwencloud.com) instead. |
| `PALABRA_API_KEY` | <https://platform.palabra.ai>, under API keys. |
| `ACCESS_CODE` | Optional. When set, visitors need this code. The invite link and QR code carry it automatically. |
| `NPC_MODEL`, `NPC_TTS_MODEL` | Optional. Override the practice partner's text model (default `gemini-helium`) and speech model (default `gemini-3.8-flash-lite-tts`). |

After adding or changing variables, **redeploy** (Deployments → ⋯ → Redeploy). A model without a key is left out of the model switch (Settings shows it as "no key") and appears as soon as its key is added; you can run with just one or two of the three.

### 2. Credits

- **Gemini**: pay-as-you-go on the Gemini API paid tier. Practice with the AI partner also uses Gemini (a short text reply and a few seconds of speech per line, on top of the translation). The free tier works too, but Google may use free-tier data to improve its products.
- **Qwen**: Model Studio bills pay-as-you-go from your Alibaba Cloud balance. New accounts usually get a free token quota.
- **Palabra**: top up the balance or choose a plan at platform.palabra.ai. The API is limited to 10 concurrent sessions.

## Local development

```bash
npm install
cp .env.example .env   # then fill in the keys
npm run dev            # http://localhost:5173 (open on two devices on your LAN)
npm run test:e2e       # two headless phones against mock providers
```

The microphone needs HTTPS (or localhost). To test on a real phone, use the Vercel deployment.

## Architecture

- `src/`: React app built with Vite. The interface strings for Turkish, Hungarian and Italian live in `src/lib/i18n.ts`; the font is Inter Tight, bundled.
  - Audio is captured at 16 kHz with an AudioWorklet.
  - Each turn opens a session with the selected provider from the speaker's phone, using a short-lived token. The API keys never reach the browser.
- The two phones talk over WebRTC (PeerJS) and send turns, transcripts and the translated audio directly. The PeerJS cloud broker and its TURN servers handle connection setup.
- `api/`: Vercel functions.
  - `config`
  - `gemini-token` creates an ephemeral Live API token.
  - `qwen-token` creates a temporary API key.
  - `palabra-session` creates a single-use streaming session.
  - `qwen` is a WebSocket proxy, a fallback for networks or browsers where the direct Qwen connection fails.
  - `npc` writes and voices the AI practice partner's next line (Gemini Interactions API: text, then TTS as raw PCM).
