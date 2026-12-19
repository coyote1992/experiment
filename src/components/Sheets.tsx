import { useState } from 'react';
import type { Conversation } from '../lib/conversation';
import { useStore } from '../lib/store';
import { getLanguage, PROVIDERS, type VoiceChoice } from '../lib/languages';
import { Icon, LanguageSelect, QR, Segmented, Sheet, Toggle } from './ui';
import { langName, linkLabels, t, type Ui } from '../lib/i18n';

export function InviteSheet({ conv, ui, open, onClose }: { conv: Conversation; ui: Ui; open: boolean; onClose: () => void }) {
  const T = (en: string) => t(ui, en);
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
      await navigator.share({ title: 'Tolmács', text: T('Join my live interpreter room'), url });
    } catch {
      /* cancelled */
    }
  };
  return (
    <Sheet open={open} onClose={onClose} ui={ui} title={T('Invite your partner')}>
      <div className="invite">
        <QR text={url} size={220} />
        <p>
          {T('Room')} <b>{s.room}</b>
          {T('. Your partner scans this with the phone camera, picks their language and taps Start.')}
        </p>
        <div className="link-box">
          <code>{url}</code>
        </div>
        <div className="row center">
          <button type="button" className="btn" onClick={copy}>
            <Icon name="copy" size={18} /> {T(copied ? 'Copied' : 'Copy link')}
          </button>
          {'share' in navigator ? (
            <button type="button" className="btn btn-primary" onClick={share}>
              <Icon name="share" size={18} /> {T('Share')}
            </button>
          ) : null}
        </div>
      </div>
    </Sheet>
  );
}

export function SettingsSheet({ conv, ui, open, onClose }: { conv: Conversation; ui: Ui; open: boolean; onClose: () => void }) {
  const T = (en: string, vars?: Record<string, string>) => t(ui, en, vars);
  const s = useStore(conv.store);
  const set = conv.updateSettings.bind(conv);
  const [code, setCode] = useState(conv.api.accessCode);
  const cfg = s.config;
  const solo = s.settings.mode === 'one';
  // The two people of this conversation, by the language they speak: me and the other side.
  const other = conv.targetLanguage();
  const voiceLangs = [getLanguage(s.settings.lang), ...(other.id !== s.settings.lang ? [other] : [])];

  return (
    <Sheet open={open} onClose={onClose} ui={ui} title={T('Settings')}>
      <section className="group">
        <h3>{T('Phones')}</h3>
        <div className="field">
          <Segmented
            ariaLabel={T('Phones')}
            value={s.settings.mode}
            onChange={(mode) => conv.setMode(mode)}
            options={[
              { value: 'two', label: `📱📱 ${T('Two phones')}` },
              { value: 'one', label: `📱 ${T('One phone')}` },
            ]}
          />
          <small>
            {solo
              ? T('You share this phone and take turns. The translation is said out loud on this phone.')
              : T('Each of you uses your own phone, best with earphones.')}
          </small>
        </div>
      </section>

      <section className="group">
        <h3>{T('You')}</h3>
        <div className="field">
          <label htmlFor="s-lang">{T('I speak')}</label>
          <LanguageSelect id="s-lang" ui={ui} value={s.settings.lang} onChange={(lang) => set({ lang })} />
        </div>
        <div className="field">
          <label htmlFor="s-name">{T('Name')}</label>
          <input id="s-name" className="input" value={s.settings.name} maxLength={24} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="s-practice">{T(solo ? 'The other person speaks' : 'Practice language (used while you are alone)')}</label>
          <LanguageSelect id="s-practice" ui={ui} value={s.settings.practiceLang} onChange={(practiceLang) => set({ practiceLang })} />
        </div>
      </section>

      <section className="group">
        <h3>{T('Talking')}</h3>
        {solo ? null : (
          <div className="field">
            <label>{T('Mode')}</label>
            <Segmented
              value={s.settings.talkMode}
              onChange={(talkMode) => set({ talkMode })}
              options={[
                { value: 'tap', label: T('Tap to talk') },
                { value: 'handsfree', label: T('Hands-free') },
              ]}
            />
            <small>
              {s.settings.talkMode === 'tap'
                ? T('Tap the mic, speak, tap again. Or hold it while you talk. Translation streams while you speak.')
                : T('The mic listens all the time; a turn starts when you talk and ends after a pause. Best with headphones.')}
            </small>
          </div>
        )}
        {s.settings.talkMode === 'tap' || solo ? (
          <div className="field">
            <label>{T('Stop automatically after silence')}</label>
            <Segmented
              size="sm"
              value={s.settings.autoStopSec}
              onChange={(autoStopSec) => set({ autoStopSec })}
              options={[
                { value: 0, label: T('Off') },
                { value: 2, label: '2 s' },
                { value: 3, label: '3 s' },
                { value: 5, label: '5 s' },
              ]}
            />
          </div>
        ) : (
          <div className="field">
            <label>{T('End my turn after a pause of')}</label>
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
        {solo ? null : <Toggle checked={s.settings.monitor} onChange={(monitor) => set({ monitor })} label={T('Hear my own translation too')} hint={T('Normally only your partner hears it.')} />}
      </section>

      <section className="group">
        <h3>{T('Voices')}</h3>
        {voiceLangs.map((l) => (
          <div className="field" key={l.id}>
            <label>{T("{lang} speaker's voice", { lang: `${l.flag} ${langName(l, ui)}` })}</label>
            <Segmented
              size="sm"
              value={conv.voiceFor(l.id)}
              onChange={(v: VoiceChoice) => conv.setVoice(l.id, v)}
              options={[
                { value: 'female', label: T('Female') },
                { value: 'male', label: T('Male') },
                { value: 'speaker', label: T('Like the speaker') },
              ]}
            />
          </div>
        ))}
        <small className="field-note">{T('How each person sounds in the other language, with every model and on both phones. "Like the speaker": Gemini copies the real voice, Qwen clones it, Palabra picks a matching higher or lower voice.')}</small>
      </section>

      <section className="group">
        <h3>{T('Models')}</h3>

        <div className="field">
          <label>{T('Palabra model')}</label>
          <Segmented
            value={s.settings.palabraModel}
            onChange={(palabraModel) => set({ palabraModel })}
            options={[
              { value: 'auto', label: T('Delta2 when possible') },
              { value: 'standard', label: T('Always standard') },
            ]}
          />
          <small>{T("Delta2 is Palabra's newest model but supports only EN, DE, ES, FR, IT, NL, PT, RU (not Turkish or Hungarian).")}</small>
        </div>
        <div className="providers">
          {PROVIDERS.map((p) => {
            const ok = cfg?.providers[p.id as 'gemini' | 'qwen' | 'palabra'];
            return (
              <div key={p.id} className="provider-row">
                <span className={`pill ${ok ? 'ok' : 'missing'}`}>{T(ok ? 'ready' : 'no key')}</span>
                <span>
                  <b>{p.name}</b> · {p.id === 'gemini' ? cfg?.models.gemini : p.id === 'qwen' ? cfg?.models.qwen : 'Delta2 / standard'}
                </span>
              </div>
            );
          })}
          {cfg && !(cfg.providers.gemini && cfg.providers.qwen && cfg.providers.palabra) ? (
            <small>
              {T('Models without a key are hidden from the model switch. To add one: Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY, QWEN_API_KEY, PALABRA_API_KEY), then redeploy.')}
            </small>
          ) : null}
        </div>
      </section>

      <section className="group">
        <h3>{T('Connection')}</h3>
        <p className="kv">
          <span>{T('Phone link')}</span>
          <b>
            {linkLabels(ui)[s.link]}
            {s.rtt !== null && s.link === 'connected' ? ` · ${s.rtt} ms` : ''}
          </b>
        </p>
        <div className="row">
          <button type="button" className="btn btn-sm" onClick={() => conv.sendChime()}>
            <Icon name="bell" size={18} /> {T('Send test sound')}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${s.provider === 'echo' ? 'btn-primary' : ''}`}
            onClick={() => conv.setProvider(s.provider === 'echo' ? 'gemini' : 'echo')}
          >
            {T(s.provider === 'echo' ? 'Leave test mode' : 'Test mode (no AI)')}
          </button>
        </div>
        <small>{T('Test mode sends your voice untranslated to the other phone — handy to check headphones and the link without using credits.')}</small>
        {cfg?.access.required ? (
          <form
            className="field"
            onSubmit={(e) => {
              e.preventDefault();
              void conv.submitAccessCode(code);
            }}
          >
            <label htmlFor="s-code">{T('Access code')}</label>
            <div className="row">
              <input id="s-code" className="input" value={code} onChange={(e) => setCode(e.target.value)} />
              <button className="btn btn-sm" type="submit">
                {T('Save')}
              </button>
            </div>
          </form>
        ) : null}
      </section>
    </Sheet>
  );
}
