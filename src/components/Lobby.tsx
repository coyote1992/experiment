import { useState } from 'react';
import type { Conversation } from '../lib/conversation';
import { useStore } from '../lib/store';
import { getLanguage } from '../lib/languages';
import { t, uiFor } from '../lib/i18n';
import { LanguageSelect, Segmented } from './ui';

export function Lobby({ conv }: { conv: Conversation }) {
  const s = useStore(conv.store);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [joining, setJoining] = useState(false);
  const [roomInput, setRoomInput] = useState('');
  const needsCode = Boolean(s.config?.access.required && !s.config.access.ok);
  const lang = getLanguage(s.settings.lang);
  const other = getLanguage(s.settings.practiceLang);
  const one = s.settings.mode === 'one';
  const ui = uiFor(s.settings.lang);
  const T = (en: string, vars?: Record<string, string>) => t(ui, en, vars);

  const start = async () => {
    setJoining(true);
    await conv.join();
    setJoining(false);
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await conv.submitAccessCode(code);
    setCodeError(ok ? '' : 'That code is not right.');
  };

  const goRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const r = roomInput.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (r.length >= 4) location.assign(`/r/${r}`);
  };

  return (
    <main className="lobby">
      <div className="lobby-card">
        <div className="brand-lg">
          <span className="logo" aria-hidden>
            <span />
            <span />
          </span>
          <div>
            <h1>Tolmács</h1>
            <p>{T(one ? 'Live interpreter on one phone' : 'Live interpreter for two phones')}</p>
          </div>
        </div>

        <Segmented
          ariaLabel={T('Phones')}
          value={s.settings.mode}
          onChange={(mode) => conv.updateSettings({ mode })}
          options={[
            { value: 'two', label: `📱📱 ${T('Two phones')}` },
            { value: 'one', label: `📱 ${T('One phone')}` },
          ]}
        />

        {one ? (
          <ol className="steps">
            <li>{T('Put the phone between you, with the sound up.')}</li>
            <li>{T('Tap the mic, speak, tap again — the phone says it out loud in the other language and writes it down.')}</li>
            <li>{T('Then the other person taps and answers: the phone switches sides by itself.')}</li>
          </ol>
        ) : (
          <ol className="steps">
            <li>{T('Both of you open this page (scan the QR code on the next screen).')}</li>
            <li>{T('Put on headphones and pick your own language.')}</li>
            <li>{T('Tap the mic, speak, tap again — your partner hears you in their language.')}</li>
          </ol>
        )}

        {needsCode ? (
          <form className="field" onSubmit={submitCode}>
            <label htmlFor="code">{T('Access code')}</label>
            <div className="row">
              <input id="code" className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder={T('Code from the app owner')} autoComplete="off" />
              <button className="btn" type="submit">
                {T('Unlock')}
              </button>
            </div>
            {codeError ? <small className="err">{T(codeError)}</small> : <small>{T('This app is protected so nobody else can use its AI credits.')}</small>}
          </form>
        ) : null}

        <div className="field">
          <label htmlFor="lang">{T('I speak')}</label>
          <LanguageSelect id="lang" ui={ui} value={s.settings.lang} onChange={(lang) => conv.updateSettings({ lang })} />
        </div>
        {one ? (
          <div className="field">
            <label htmlFor="other-lang">{T('The other person speaks')}</label>
            <LanguageSelect id="other-lang" ui={ui} value={s.settings.practiceLang} onChange={(practiceLang) => conv.updateSettings({ practiceLang })} />
          </div>
        ) : (
          <div className="field">
            <label htmlFor="name">{T('My name (optional)')}</label>
            <input id="name" className="input" value={s.settings.name} maxLength={24} placeholder={T('e.g. Alex')} onChange={(e) => conv.updateSettings({ name: e.target.value })} />
          </div>
        )}

        <button className="btn btn-primary btn-xl" type="button" disabled={joining || needsCode} onClick={start}>
          {joining ? T('Starting…') : T('Start · {lang}', { lang: one ? `${lang.flag} ${lang.native} ⇄ ${other.flag} ${other.native}` : `${lang.flag} ${lang.native}` })}
        </button>
        {one ? (
          <p className="fine">{T('The microphone is only sent to the translation model while someone is talking.')}</p>
        ) : (
          <p className="fine">
            {T('Room')} <b>{s.room}</b> {T('· the microphone is only sent to the translation model while you are talking.')}
          </p>
        )}
        {s.configError ? <p className="err">{T('Server not reachable: {error}', { error: s.configError })}</p> : null}

        {one ? null : (
          <form className="join-other" onSubmit={goRoom}>
            <input className="input input-sm" value={roomInput} onChange={(e) => setRoomInput(e.target.value)} placeholder={T('Other room code')} aria-label={T('Other room code')} />
            <button className="btn btn-ghost btn-sm" type="submit">
              {T('Join')}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
