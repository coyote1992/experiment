import { useState } from 'react';
import { delayLabel, type Conversation } from '../lib/conversation';
import { useStore } from '../lib/store';
import { DELAYS, getLanguage, type VoiceChoice } from '../lib/languages';
import { Icon, LangPicker, QR, Segmented, Sheet, Toggle } from './ui';
import { langName, langTitle, linkLabels, t, type Ui } from '../lib/i18n';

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

/**
 * Who speaks what. Two phones: my language (my partner picks theirs on their phone) and, while I'm
 * alone, the AI practice partner's. One phone: the two people's languages, any two of them.
 */
export function LanguageFields({ conv, ui, lobby }: { conv: Conversation; ui: Ui; lobby?: boolean }) {
  const T = (en: string, vars?: Record<string, string>) => t(ui, en, vars);
  const s = useStore(conv.store);
  const set = conv.updateSettings.bind(conv);
  const solo = s.settings.mode === 'one';
  const busy = s.mic !== 'idle';
  if (solo) {
    return (
      <div className="lang-fields">
        <div className="field">
          <span className="field-label">{T('I speak')}</span>
          <LangPicker name="lang" label={T('I speak')} ui={ui} value={s.settings.lang} onChange={(lang) => set({ lang })} />
        </div>
        <button type="button" className="swap-btn" onClick={() => conv.swapLanguages()} disabled={busy}>
          <Icon name="swap" size={18} /> {T('Swap')}
        </button>
        <div className="field">
          <span className="field-label">{T('The other person speaks')}</span>
          <LangPicker name="other-lang" tone="other" label={T('The other person speaks')} ui={ui} value={s.settings.practiceLang} onChange={(practiceLang) => set({ practiceLang })} />
        </div>
      </div>
    );
  }
  const partner = s.partnerOnline && s.partner ? s.partner : null;
  return (
    <div className="lang-fields">
      <div className="field">
        <span className="field-label">{T('I speak')}</span>
        <LangPicker name="lang" label={T('I speak')} ui={ui} value={s.settings.lang} onChange={(lang) => set({ lang })} />
        {lobby ? null : partner ? (
          <small>{T('{name} speaks {lang} and picks it on their own phone.', { name: partner.name || T('Your partner'), lang: langName(getLanguage(partner.lang), ui) })}</small>
        ) : (
          <small>{T('Your partner picks their language on their own phone.')}</small>
        )}
      </div>
      {!lobby && !partner && conv.practiceAvailable ? (
        <div className="field">
          <span className="field-label">{T('AI practice partner speaks')}</span>
          <LangPicker name="practice-lang" tone="other" label={T('AI practice partner speaks')} ui={ui} value={s.settings.practiceLang} disabled={[s.settings.lang]} onChange={(practiceLang) => set({ practiceLang })} />
        </div>
      ) : null}
    </div>
  );
}

export function LanguagesSheet({ conv, ui, open, onClose }: { conv: Conversation; ui: Ui; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} ui={ui} title={t(ui, 'Languages')}>
      <LanguageFields conv={conv} ui={ui} />
    </Sheet>
  );
}

export function SettingsSheet(props: { conv: Conversation; ui: Ui; open: boolean; onClose: () => void; onLanguages: () => void; onInvite?: () => void }) {
  const { conv, ui, open, onClose } = props;
  const T = (en: string, vars?: Record<string, string>) => t(ui, en, vars);
  const s = useStore(conv.store);
  const set = conv.updateSettings.bind(conv);
  const [code, setCode] = useState(conv.api.accessCode);
  const cfg = s.config;
  const solo = s.settings.mode === 'one';
  // The two people of this conversation, by the language they speak: me and the other side.
  const mine = getLanguage(s.settings.lang);
  const other = solo ? getLanguage(s.settings.practiceLang) : conv.targetLanguage();
  const voiceLangs = [mine, ...(other.id !== mine.id ? [other] : [])];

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
              { value: 'two', label: T('Two phones') },
              { value: 'one', label: T('One phone') },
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
        <h3>{T('Languages')}</h3>
        <button type="button" className="row-btn" onClick={props.onLanguages}>
          <span>
            {langTitle(mine, ui)} {solo ? '⇄' : '→'} {langTitle(other, ui)}
          </span>
          <span className="row-btn-go">{T('Change')}</span>
        </button>
      </section>

      {solo ? null : (
        <section className="group">
          <h3>{T('You')}</h3>
          <div className="field">
            <label htmlFor="s-name">{T('Name')}</label>
            <input id="s-name" className="input" value={s.settings.name} maxLength={24} onChange={(e) => set({ name: e.target.value })} />
          </div>
        </section>
      )}

      <section className="group">
        <h3>{T('Talking')}</h3>
        <small className="field-note">
          {T(solo ? 'Tap Talk, speak, tap again. Or hold it while you talk.' : 'Tap Talk, speak, tap again. Or hold it while you talk. Translation streams while you speak.')}
        </small>
        {solo ? null : <Toggle checked={s.settings.monitor} onChange={(monitor) => set({ monitor })} label={T('Hear my own translation too')} hint={T('Normally only your partner hears it.')} />}
      </section>

      <section className="group">
        <h3>{T('Voices')}</h3>
        {voiceLangs.map((l) => (
          <div className="field" key={l.id}>
            <label>{T("{lang} speaker's voice", { lang: langName(l, ui) })}</label>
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
        <small className="field-note">{T('How each person sounds in the other language, on both phones. "Like the speaker": Gemini copies the real voice.')}</small>
      </section>

      <section className="group">
        <h3>{T('Translation')}</h3>
        {solo ? (
          <small className="field-note">{T('On one phone the translation plays as soon as the speaker taps Done.')}</small>
        ) : (
          <div className="field">
            <label>{T('Translation delay')}</label>
            <Segmented size="sm" ariaLabel={T('Translation delay')} value={s.delay} options={DELAYS.map((ms) => ({ value: ms, label: delayLabel(ms, ui) }))} onChange={(ms) => conv.setDelay(ms)} />
            <small>
              {T('Live plays the translation the moment it arrives: fastest, but Gemini speaks in bursts. 2 s and 4 s wait until that much is ready (or that long has passed), so it flows in whole phrases. Gemini itself needs about 1.5 s on top. Both phones use the same setting.')}
            </small>
          </div>
        )}
        <div className="providers">
          <div className="provider-row">
            <span className={`pill ${!cfg || cfg.providers.gemini ? 'ok' : 'missing'}`}>{T(!cfg || cfg.providers.gemini ? 'ready' : 'no key')}</span>
            <span>
              <b>Gemini</b> · {cfg?.models.gemini ?? 'gemini-4-live-translate'}
            </span>
          </div>
          {cfg && !cfg.providers.gemini ? <small>{T('To add the key: Vercel → Project → Settings → Environment Variables (GEMINI_API_KEY), then redeploy.')}</small> : null}
        </div>
      </section>

      <section className="group">
        <h3>{T('Connection')}</h3>
        {solo ? null : (
          <>
            <p className="kv">
              <span>{T('Phone link')}</span>
              <b>
                {linkLabels(ui)[s.link]}
                {s.rtt !== null && s.link === 'connected' ? ` · ${s.rtt} ms` : ''}
              </b>
            </p>
            <div className="row">
              {props.onInvite ? (
                <button type="button" className="btn btn-sm" onClick={props.onInvite}>
                  <Icon name="invite" size={18} /> {T('Invite partner')}
                </button>
              ) : null}
              <button type="button" className="btn btn-sm" onClick={() => conv.sendChime()}>
                <Icon name="bell" size={18} /> {T('Send test sound')}
              </button>
            </div>
          </>
        )}
        <div className="row">
          <button type="button" className={`btn btn-sm ${s.provider === 'echo' ? 'btn-primary' : ''}`} onClick={() => conv.setTestMode(s.provider !== 'echo')}>
            {T(s.provider === 'echo' ? 'Leave test mode' : 'Test mode (no AI)')}
          </button>
        </div>
        <small>{T(solo ? 'Test mode plays your voice back untranslated — handy to check the sound without using credits.' : 'Test mode sends your voice untranslated to the other phone — handy to check headphones and the link without using credits.')}</small>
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
