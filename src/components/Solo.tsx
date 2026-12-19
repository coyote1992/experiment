import { useLayoutEffect, useRef, useState } from 'react';
import type { Conversation, SoloSide } from '../lib/conversation';
import { useStore } from '../lib/store';
import { pairSupport } from '../lib/languages';
import { langName, t, uiFor, type Ui } from '../lib/i18n';
import { Icon, Segmented } from './ui';
import { MicButton, providerOptionsFor, TurnCard } from './Live';
import { SettingsSheet } from './Sheets';

const SIDES: SoloSide[] = ['me', 'other'];

const intro = (ui: Ui) =>
  t(ui, 'Put the phone between you. Tap the mic, speak, then tap again: the phone says it out loud in the other language and writes it here. Then it is the other person’s turn.');

/** One phone shared by two people: a chat, a toggle for who speaks, and one mic button. */
export function Solo({ conv }: { conv: Conversation }) {
  const s = useStore(conv.store);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const ui = uiFor(s.settings.lang);
  const T = (en: string, vars?: Record<string, string>) => t(ui, en, vars);
  const langs = { me: conv.sideLanguage('me'), other: conv.sideLanguage('other') };
  const side = s.soloSide;
  const speaker = langs[side];
  const listener = langs[side === 'me' ? 'other' : 'me'];
  // Hints under the mic speak to whoever's turn it is, in their language.
  const speakerUi = uiFor(speaker.id);
  const support = pairSupport(s.provider, speaker, listener, s.settings.palabraModel, speakerUi);
  const busy = s.mic !== 'idle';
  const turns = s.turns.filter((x) => x.side);
  const intros = [...new Set([uiFor(langs.me.id), uiFor(langs.other.id)])];

  const listRef = useRef<HTMLDivElement>(null);
  const last = turns[turns.length - 1];
  const key = last ? `${last.id}:${last.source.length}:${last.translation.length}:${last.status}` : '';
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [key]);

  return (
    <div className="live solo">
      <header className="topbar">
        <div className="brand">
          <span className="logo sm" aria-hidden>
            <span />
            <span />
          </span>
        </div>
        <Segmented ariaLabel={T('Translation model')} value={s.provider} options={providerOptionsFor(conv, s.provider, T)} onChange={(v) => conv.setProvider(v)} />
        <div className="top-actions">
          <button type="button" className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label={T('Settings')}>
            <Icon name="settings" />
          </button>
        </div>
      </header>

      <section className="panel chat" aria-label={T('Conversation')}>
        <div className="panel-body" ref={listRef}>
          {turns.length === 0 ? (
            <div className="solo-intro">
              <div className="pair" aria-hidden>
                {langs.me.flag} ⇄ {langs.other.flag}
              </div>
              {intros.map((u) => (
                <p key={u}>{intro(u)}</p>
              ))}
            </div>
          ) : (
            turns.map((x) => (
              <div key={x.id} className={`bubble ${x.side}`}>
                <TurnCard turn={x} conv={conv} ui={ui} perspective="solo" />
              </div>
            ))
          )}
        </div>
      </section>

      <section className={`panel solo-controls side-${side}`}>
        <div className="who-toggle" role="radiogroup" aria-label={T('Who is speaking?')}>
          {SIDES.map((sd) => (
            <button
              key={sd}
              type="button"
              role="radio"
              aria-checked={side === sd}
              className={`who-btn ${sd} ${side === sd ? 'on' : ''}`}
              disabled={busy}
              onClick={() => conv.setSoloSide(sd)}
            >
              <span className="flag" aria-hidden>
                {langs[sd].flag}
              </span>
              {langs[sd].native}
            </button>
          ))}
        </div>
        {support.notes.length ? <p className="note">{support.notes.join(' ')}</p> : null}
        <MicButton conv={conv} ui={speakerUi} tone={side} idleLabel={t(speakerUi, 'Tap the mic and speak {lang}', { lang: langName(speaker, speakerUi) })} />
      </section>

      {s.toast ? (
        <div className={`toast ${s.toast.kind}`} role="status" onClick={() => conv.dismissToast()}>
          {s.toast.text}
        </div>
      ) : null}

      <SettingsSheet conv={conv} ui={ui} open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
