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
            {codeError ? <small className="err">{T(codeError)}</small> : null}
          </form>
        ) : null}

        <LanguageFields conv={conv} ui={ui} lobby />

        <button className="btn btn-primary btn-xl" type="button" disabled={joining || needsCode} onClick={start}>
          {joining ? T('Starting…') : T('Start · {lang}', { lang: one ? `${lang.native} ⇄ ${other.native}` : lang.native })}
        </button>
        {s.configError ? <p className="err">{T('Server not reachable: {error}', { error: s.configError })}</p> : null}
      </div>
    </main>
  );
}
