# Tolmács: a live interpreter for two phones

Two people open the same link on two phones and put on headphones. Each one sees two halves of the screen: the partner on top, themselves below. When one of you talks, your phone streams your voice to a live speech-to-speech translation model. The other phone plays the translated voice and shows the text. Then the other person replies.

The model switch at the top (**Gemini · Qwen · Palabra**) changes the model for both phones at once. That way the same conversation can be A/B tested on all three.

| Switch | Model | English ↔ Turkish | Notes |
| --- | --- | --- | --- |
| Gemini | `gemini-4-live-translate` (Gemini Live API) | Speech both ways | "Sounds like the speaker" keeps your voice. |
| Qwen | `qwen3.8-livetranslate-flash-realtime` (Alibaba Model Studio) | Speech both ways | Hungarian is a text-only target. The listener's phone reads it aloud with the phone's own voice. |
| Palabra | Palabra speech-to-speech; **Delta2** where it is supported | Speech both ways, standard model | Delta2 covers only EN, DE, ES, FR, IT, NL, PT and RU, so Turkish and Hungarian use Palabra's standard model. |

The app is set up mainly for **English ↔ Turkish**:
- A phone set to Turkish starts in Turkish, and every other phone starts in English.
- The person who speaks Turkish gets the whole interface in Turkish.
- When you are alone, English speakers practise into Turkish and Turkish speakers into English.

You can pick any of the 25 languages in the list.

## How to talk

- **Tap to talk** (default): tap the mic, speak, then tap again. Translation streams while you speak, so your partner hears it with a short delay.
- **Hold**: keep the mic pressed while you talk (push-to-talk).
- **Hands-free** (Settings): the app notices when you start speaking and ends the turn after a pause.

Each model session opens only for your turn, so you pay only for the seconds you speak. Every card shows the time to first audio (⏱) and the tail after you stopped. Use these to compare models.

## Setup

### 1. API keys (Vercel → Project → Settings → Environment Variables)

| Variable | Where to get it |
| --- | --- |
| `GEMINI_API_KEY` | <https://aistudio.google.com/apikey>. Turn on billing for the Google Cloud project behind the key. |
| `QWEN_API_KEY` | Alibaba Cloud Model Studio (modelstudio.console.alibabacloud.com), **Singapore** region, under API Key. |
| `QWEN_REALTIME_URL` | `wss://dashscope-intl.aliyuncs.com/api-ws/v1/realtime` for an Alibaba Cloud Model Studio key (already set on the Vercel project). Delete it to use a QwenCloud key (home.qwencloud.com) instead. |
| `PALABRA_API_KEY` | <https://platform.palabra.ai>, under API keys. |
| `ACCESS_CODE` | Optional. When set, visitors need this code. The invite link and QR code carry it automatically. |

After adding or changing variables, **redeploy** (Deployments → ⋯ → Redeploy). A model without a key is left out of the model switch (Settings shows it as "no key") and appears as soon as its key is added; you can run with just one or two of the three.

### 2. Credits

- **Gemini**: pay-as-you-go on the Gemini API paid tier. The free tier works too, but Google may use free-tier data to improve its products.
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

- `src/`: React app built with Vite.
  - Audio is captured at 16 kHz with an AudioWorklet.
  - Each turn opens a session with the selected provider from the speaker's phone, using a short-lived token. The API keys never reach the browser.
- The two phones talk over WebRTC (PeerJS) and send turns, transcripts and the translated audio directly. The PeerJS cloud broker and its TURN servers handle connection setup.
- `api/`: Vercel functions.
  - `config`
  - `gemini-token` creates an ephemeral Live API token.
  - `qwen-token` creates a temporary API key.
  - `palabra-session` creates a single-use streaming session.
  - `qwen` is a WebSocket proxy, a fallback for networks or browsers where the direct Qwen connection fails.
