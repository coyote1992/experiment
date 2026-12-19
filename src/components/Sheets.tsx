import { useState } from 'react';
import type { Conversation } from '../lib/conversation';
import { useStore } from '../lib/store';
import { PROVIDERS } from '../lib/languages';
import { Icon, LanguageSelect, QR, Segmented, Sheet, Toggle } from './ui';

export function InviteSheet({ conv, open, onClose }: { conv: Conversation; open: boolean; onClose: () => void }) {
  const s = useStore(conv.store);
  const [copied, setCopied] = useState(false);
  const url = conv.inviteUrl();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: 'Tolmács', text: 'Join my live interpreter room', url });
    } catch {
      /* cancelled */
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Invite your partner">
      <div className="invite">
        <QR text={url} size={220} />
        <p>
          Room <b>{s.room}</b>. Your partner scans this with the phone camera, picks their language and taps Start.
        </p>
        <div className="link-box">
          <code>{url}</code>
        </div>
        <div className="row center">
          <button type="button" className="btn" onClick={copy}>
            <Icon name="copy" size={18} /> {copied ? 'Copied' : 'Copy link'}
          </button>
          {'share' in navigator ? (
            <button type="button" className="btn btn-primary" onClick={share}>
              <Icon name="share" size={18} /> Share
            </button>
          ) : null}
        </div>
      </div>
    </Sheet>
  );
}

export function SettingsSheet({ conv, open, onClose }: { conv: Conversation; open: boolean; onClose: () => void }) {
  const s = useStore(conv.store);
  const set = conv.updateSettings.bind(conv);
  const [code, setCode] = useState(conv.api.accessCode);
  const cfg = s.config;

  return (
    <Sheet open={open} onClose={onClose} title="Settings">
      <section className="group">
        <h3>You</h3>
        <div className="field">
          <label htmlFor="s-lang">I speak</label>
          <LanguageSelect id="s-lang" value={s.settings.lang} onChange={(lang) => set({ lang })} />
        </div>
        <div className="field">
          <label htmlFor="s-name">Name</label>
          <input id="s-name" className="input" value={s.settings.name} maxLength={24} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="s-practice">Practice language (used while you are alone)</label>
          <LanguageSelect id="s-practice" value={s.settings.practiceLang} onChange={(practiceLang) => set({ practiceLang })} />
        </div>
      </section>

      <section className="group">
        <h3>Talking</h3>
        <div className="field">
          <label>Mode</label>
          <Segmented
            value={s.settings.talkMode}
            onChange={(talkMode) => set({ talkMode })}
            options={[
              { value: 'tap', label: 'Tap to talk' },
              { value: 'handsfree', label: 'Hands-free' },
            ]}
          />
          <small>
            {s.settings.talkMode === 'tap'
              ? 'Tap the mic, speak, tap again. Or hold it while you talk. Translation streams while you speak.'
              : 'The mic listens all the time; a turn starts when you talk and ends after a pause. Best with headphones.'}
          </small>
        </div>
        {s.settings.talkMode === 'tap' ? (
          <div className="field">
            <label>Stop automatically after silence</label>
            <Segmented
              size="sm"
              value={s.settings.autoStopSec}
              onChange={(autoStopSec) => set({ autoStopSec })}
              options={[
                { value: 0, label: 'Off' },
                { value: 2, label: '2 s' },
                { value: 3, label: '3 s' },
                { value: 5, label: '5 s' },
              ]}
            />
          </div>
        ) : (
          <div className="field">
            <label>End my turn after a pause of</label>
            <Segmented
              size="sm"
              value={s.settings.handsfreeSilenceSec}
              onChange={(handsfreeSilenceSec) => set({ handsfreeSilenceSec })}
              options={[
                { value: 1.2, label: '1.2 s' },
                { value: 1.8, label: '1.8 s' },
                { value: 2.5, label: '2.5 s' },
                { value: 3.5, label: '3.5 s' },
              ]}
            />
          </div>
        )}
        <Toggle checked={s.settings.monitor} onChange={(monitor) => set({ monitor })} label="Hear my own translation too" hint="Normally only your partner hears it." />
      </section>

      <section className="group">
        <h3>Models</h3>
        <div className="field">
          <label>Voice</label>
          <Segmented
            value={s.settings.voiceMode}
            onChange={(voiceMode) => set({ voiceMode })}
            options={[
              { value: 'clone', label: 'Sounds like the speaker' },
              { value: 'standard', label: 'Standard voice' },
            ]}
          />
          <small>Gemini mirrors the speaker's voice, Qwen clones it, Palabra picks a matching high/low voice.</small>
        </div>
        <div className="field">
          <label>Palabra model</label>
          <Segmented
            value={s.settings.palabraModel}
            onChange={(palabraModel) => set({ palabraModel })}
            options={[
              { value: 'auto', label: 'Delta2 when possible' },
              { value: 'standard', label: 'Always standard' },
            ]}
          />
          <small>Delta2 is Palabra's newest model but supports only EN, DE, ES, FR, IT, NL, PT, RU.</small>
        </div>
        <div className="providers">
          {PROVIDERS.map((p) => {
            const ok = cfg?.providers[p.id as 'gemini' | 'qwen' | 'palabra'];
            return (
              <div key={p.id} className="provider-row">
                <span className={`pill ${ok ? 'ok' : 'missing'}`}>{ok ? 'ready' : 'no key'}</span>
                <span>
                  <b>{p.name}</b> · {p.id === 'gemini' ? cfg?.models.gemini : p.id === 'qwen' ? cfg?.models.qwen : 'Delta2 / standard'}
                </span>
              </div>
            );
          })}
          {cfg && !(cfg.providers.gemini && cfg.providers.qwen && cfg.providers.palabra) ? (
            <small>
              Add the missing API keys in Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY, QWEN_API_KEY, PALABRA_API_KEY), then redeploy.
            </small>
          ) : null}
        </div>
      </section>

      <section className="group">
        <h3>Connection</h3>
        <p className="kv">
          <span>Phone link</span>
          <b>
            {s.link}
            {s.rtt !== null && s.link === 'connected' ? ` · ${s.rtt} ms` : ''}
          </b>
        </p>
        <div className="row">
          <button type="button" className="btn btn-sm" onClick={() => conv.sendChime()}>
            <Icon name="bell" size={18} /> Send test sound
          </button>
          <button
            type="button"
            className={`btn btn-sm ${s.provider === 'echo' ? 'btn-primary' : ''}`}
            onClick={() => conv.setProvider(s.provider === 'echo' ? 'gemini' : 'echo')}
          >
            {s.provider === 'echo' ? 'Leave test mode' : 'Test mode (no AI)'}
          </button>
        </div>
        <small>Test mode sends your voice untranslated to the other phone — handy to check headphones and the link without using credits.</small>
        {cfg?.access.required ? (
          <form
            className="field"
            onSubmit={(e) => {
              e.preventDefault();
              void conv.submitAccessCode(code);
            }}
          >
            <label htmlFor="s-code">Access code</label>
            <div className="row">
              <input id="s-code" className="input" value={code} onChange={(e) => setCode(e.target.value)} />
              <button className="btn btn-sm" type="submit">
                Save
              </button>
            </div>
          </form>
        ) : null}
      </section>
    </Sheet>
  );
}
