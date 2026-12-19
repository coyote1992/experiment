import { useState } from 'react';
import type { Conversation, SoloSide } from '../lib/conversation';
import { useStore } from '../lib/store';
import { pairSupport } from '../lib/languages';
import { langName, langTitle, t, uiFor, type Ui } from '../lib/i18n';
import { Icon } from './ui';
import { Captions, Dock, ModelSwitch, Toast, useVoiceLevel } from './Live';
import { LanguagesSheet, SettingsSheet } from './Sheets';

const SIDES: SoloSide[] = ['me', 'other'];

const intro = (ui: Ui) =>
  t(ui, 'Put the phone between you. Tap Talk, speak, then tap again: the phone says it out loud in the other language and writes it here. Then it is the other person’s turn.');

/** One phone shared by two people: captions, a switch for who speaks, and one Talk button. */
export function Solo({ conv }: { conv: Conversation }) {
  const s = useStore(conv.store);
  const [sheet, setSheet] = useState<null | 'settings' | 'langs'>(null);
  const ui = uiFor(s.settings.lang);
  const T = (en: string, vars?: Record<string, string>) => t(ui, en, vars);
  const langs = { me: conv.sideLanguage('me'), other: conv.sideLanguage('other') };
  const side = s.soloSide;
  const speaker = langs[side];
  const listener = langs[side === 'me' ? 'other' : 'me'];
  // The line above the Talk button speaks to whoever's turn it is, in their language.
  const speakerUi = uiFor(speaker.id);
  const support = pairSupport(s.provider, speaker, listener, s.settings.palabraModel, speakerUi);
  const busy = s.mic !== 'idle';
  const turns = s.turns.filter((x) => x.side);
  const intros = [...new Set([uiFor(langs.me.id), uiFor(langs.other.id)])];
  const levelRef = useVoiceLevel(conv);

  return (
    <div className={`app solo glow-${side} ${busy ? 'busy' : ''}`} ref={levelRef}>
      <div className="glow" aria-hidden />
      <header className="top">
        <button type="button" className="pair-btn" onClick={() => setSheet('langs')} aria-label={`${T('Languages')}: ${langTitle(langs.me, ui)} ⇄ ${langTitle(langs.other, ui)}`}>
          <b className="me">{langs.me.id.toUpperCase()}</b>
          <Icon name="swap" size={16} />
          <b className="other">{langs.other.id.toUpperCase()}</b>
        </button>
        <ModelSwitch conv={conv} ui={ui} />
      </header>

      <Captions conv={conv} ui={ui} turns={turns} perspective="solo">
        <div className="solo-intro">
          <p className="pair-big" aria-hidden>
            <span className="me">{langs.me.native}</span>
            <span className="other">{langs.other.native}</span>
          </p>
          {intros.map((u) => (
            <p key={u} className="stage-hint sm" lang={u}>
              {intro(u)}
            </p>
          ))}
        </div>
      </Captions>

      <Dock
        conv={conv}
        ui={ui}
        hintUi={speakerUi}
        tone={side}
        notes={support.notes}
        idleLabel={t(speakerUi, 'Tap Talk and speak {lang}', { lang: langName(speaker, speakerUi) })}
        left={
          <div className="who-toggle" role="radiogroup" aria-label={T('Who is speaking?')}>
            {SIDES.map((sd) => (
              <button
                key={sd}
                type="button"
                role="radio"
                aria-checked={side === sd}
                aria-label={langs[sd].native}
                className={`who-btn ${sd} ${side === sd ? 'on' : ''}`}
                disabled={busy}
                onClick={() => conv.setSoloSide(sd)}
              >
                {langs[sd].id.toUpperCase()}
              </button>
            ))}
          </div>
        }
        right={
          <button type="button" className="round-btn" onClick={() => setSheet('settings')} aria-label={T('Settings')}>
            <Icon name="settings" />
          </button>
        }
      />

      <Toast conv={conv} />
      <SettingsSheet conv={conv} ui={ui} open={sheet === 'settings'} onClose={() => setSheet(null)} onLanguages={() => setSheet('langs')} />
      <LanguagesSheet conv={conv} ui={ui} open={sheet === 'langs'} onClose={() => setSheet(null)} />
    </div>
  );
}
