import { useState } from 'react';
import type { Conversation } from '../lib/conversation';
import { useStore } from '../lib/store';
import { getLanguage } from '../lib/languages';
import { t, uiFor } from '../lib/i18n';
import { Segmented } from './ui';
import { LanguageFields } from './Sheets';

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
      <div className="lobby-glow" aria-hidden />
      <div className="lobby-card">
        <header className="lobby-head">
          <h1>Tolmács</h1>
          <p>{T(one ? 'Live interpreter on one phone' : 'Live interpreter for two phones')}</p>
        </header>

        <Segmented
          ariaLabel={T('Phones')}
          value={s.settings.mode}
          onChange={(mode) => conv.updateSettings({ mode })}
          options={[
            { value: 'two', label: T('Two phones') },
            { value: 'one', label: T('One phone') },
          ]}
        />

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

        <LanguageFields conv={conv} ui={ui} lobby />

        {one ? null : (
          <div className="field">
            <label htmlFor="name">{T('My name (optional)')}</label>
            <input id="name" className="input" value={s.settings.name} maxLength={24} placeholder={T('e.g. Alex')} onChange={(e) => conv.updateSettings({ name: e.target.value })} />
          </div>
        )}

        <ol className="steps">
          {one ? (
            <>
              <li>{T('Put the phone between you, with the sound up.')}</li>
              <li>{T('Tap Talk, speak, tap again — the phone says it out loud in the other language and writes it down.')}</li>
              <li>{T('Then the other person taps and answers: the phone switches sides by itself.')}</li>
            </>
          ) : (
            <>
              <li>{T('Both of you open this page (scan the QR code on the next screen).')}</li>
              <li>{T('Put on headphones and pick your own language.')}</li>
              <li>{T('Tap Talk, speak, tap again — your partner hears you in their language.')}</li>
            </>
          )}
        </ol>

        <button className="btn btn-primary btn-xl" type="button" disabled={joining || needsCode} onClick={start}>
          {joining ? T('Starting…') : T('Start · {lang}', { lang: one ? `${lang.native} ⇄ ${other.native}` : lang.native })}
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
