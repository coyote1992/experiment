import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { practiceName, type Conversation, type Scenario, type SoloSide, type Turn } from '../lib/conversation';
import { useStore } from '../lib/store';
import { getLanguage, pairSupport, PROVIDERS, type ProviderId } from '../lib/languages';
import { formatSeconds } from '../lib/util';
import { langName, linkLabels, t, uiFor, type Ui } from '../lib/i18n';
import { Icon, QR, Segmented } from './ui';
import { InviteSheet, SettingsSheet } from './Sheets';

/** Writes a 0..1 level into the CSS variable --lvl of the element, every animation frame. */
export function useLevel(read: () => number) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    let smooth = 0;
    const loop = () => {
      const v = read();
      smooth = v > smooth ? v : smooth * 0.85 + v * 0.15;
      ref.current?.style.setProperty('--lvl', smooth.toFixed(3));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [read]);
  return ref;
}

const SCENARIOS: { id: Scenario; icon: string; label: string }[] = [
  { id: 'cafe', icon: '☕', label: 'Café' },
  { id: 'taxi', icon: '🚕', label: 'Taxi' },
  { id: 'hotel', icon: '🏨', label: 'Hotel' },
  { id: 'chat', icon: '👋', label: 'Chat' },
];

function initials(name: string, fallback: string) {
  const n = name.trim();
  return (n ? n[0] : fallback).toUpperCase();
}

export function Live({ conv }: { conv: Conversation }) {
  const s = useStore(conv.store);
  const [sheet, setSheet] = useState<null | 'settings' | 'invite'>(null);
  const me = getLanguage(s.settings.lang);
  const ui = uiFor(s.settings.lang);
  const T = (en: string, vars?: Record<string, string>) => t(ui, en, vars);
  const target = conv.targetLanguage();
  const support = pairSupport(s.provider, me, target, s.settings.palabraModel, ui);
  // The AI practice partner stands in for a real one until somebody joins.
  const practice = !s.partnerOnline ? s.practice : null;
  const partnerName = practice ? practiceName(practice.lang, ui) : s.partner?.name || '';
  const partnerLang = practice ? getLanguage(practice.lang) : s.partner ? getLanguage(s.partner.lang) : null;
  const myTurns = s.turns.filter((t) => t.mine);
  const partnerTurns = s.turns.filter((t) => !t.mine);
  const partnerSpeaking = s.partnerTurnLive || s.playing;

  const providerOptions = providerOptionsFor(conv, s.provider, T);

  const linkText = linkLabels(ui);
  let partnerStatus = linkText[s.link];
  if (s.link === 'connected') partnerStatus = partnerSpeaking ? T('Speaking…') : T('Listening');
  if (practice) partnerStatus = practice.status === 'thinking' ? T('Thinking…') : practice.status === 'speaking' || partnerSpeaking ? T('Speaking…') : T('Listening');
  const practiceLang = getLanguage(s.settings.practiceLang);

  return (
    <div className="live">
      <header className="topbar">
        <div className="brand">
          <span className="logo sm" aria-hidden>
            <span />
            <span />
          </span>
          <span className={`link-dot ${s.link}`} title={linkText[s.link]} />
        </div>
        <Segmented ariaLabel={T('Translation model')} value={s.provider} options={providerOptions} onChange={(v) => conv.setProvider(v)} />
        <div className="top-actions">
          <button type="button" className="icon-btn" onClick={() => setSheet('invite')} aria-label={T('Invite partner')}>
            <Icon name="share" />
          </button>
          <button type="button" className="icon-btn" onClick={() => setSheet('settings')} aria-label={T('Settings')}>
            <Icon name="settings" />
          </button>
        </div>
      </header>

      <section className={`panel partner ${partnerSpeaking ? 'speaking' : ''}`} aria-label={T('Your partner')}>
        <div className="panel-head">
          <div className="avatar partner-av">{practice ? partnerLang?.flag : initials(partnerName, partnerLang?.flag ?? '?')}</div>
          <div className="who">
            <div className="name">
              {partnerName || T('Partner')}
              {practice ? <span className="ai-badge">{T('AI')}</span> : null}
            </div>
            <div className="sub">
              {partnerLang ? `${partnerLang.flag} ${partnerLang.native} · ${partnerStatus}` : partnerStatus}
            </div>
          </div>
          <IncomingLevel conv={conv} />
          {practice ? (
            <button type="button" className="icon-btn sm" onClick={() => conv.stopPractice()} aria-label={T('End practice')} title={T('End practice')}>
              <Icon name="close" size={18} />
            </button>
          ) : null}
        </div>
        <TurnList turns={partnerTurns} conv={conv} ui={ui} perspective="partner">
          {practice ? (
            <p className="empty">{T('{name} is starting the conversation…', { name: partnerName })}</p>
          ) : !s.partnerOnline && partnerTurns.length === 0 ? (
            <div className="waiting">
              <div className="invite-inline">
                <QR text={conv.inviteUrl()} size={conv.practiceAvailable ? 116 : 136} />
                <div>
                  <h3>{T('Invite your partner')}</h3>
                  <p>{T('Let them scan this code, or send them the link.')}</p>
                  <button type="button" className="btn btn-sm" onClick={() => setSheet('invite')}>
                    <Icon name="share" size={18} /> {T('Share link')}
                  </button>
                </div>
              </div>
              {conv.practiceAvailable && practiceLang.id !== me.id ? (
                <div className="practice-offer">
                  <p>
                    <b>{T('Or practise first')}</b> {T('with an AI partner ({lang})', { lang: `${practiceLang.flag} ${langName(practiceLang, ui)}` })}
                  </p>
                  <div className="chips">
                    {SCENARIOS.map((sc) => (
                      <button key={sc.id} type="button" className="chip" onClick={() => conv.startPractice(sc.id)}>
                        <span className="chip-icon" aria-hidden>
                          {sc.icon}
                        </span>
                        {T(sc.label)}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="empty">
              {T('When {name} talks, you hear it in {lang} and read it here.', { name: partnerName || T('your partner'), lang: `${me.flag} ${langName(me, ui)}` })}
            </p>
          )}
        </TurnList>
      </section>

      <section className="panel me" aria-label={T('You')}>
        <div className="panel-head">
          <div className="avatar me-av">{initials(s.settings.name, me.flag)}</div>
          <div className="who">
            <div className="name">{T('You')}{s.settings.name ? ` · ${s.settings.name}` : ''}</div>
            <button type="button" className="sub link" onClick={() => setSheet('settings')}>
              {me.flag} {me.native} → {target.flag} {target.native}
              {!s.partnerOnline ? T(' (practice: you hear it yourself)') : ''}
            </button>
          </div>
          <span className="model-chip" title={T('Model used for your next turn')}>
            {T(support.label)}
          </span>
        </div>
        <TurnList turns={myTurns} conv={conv} ui={ui} perspective="me">
          <p className="empty">
            {s.partnerOnline
              ? T('Tap the mic and speak {me}. {name} hears {target}.', { me: langName(me, ui), name: partnerName || T('Your partner'), target: langName(target, ui) })
              : practice
                ? T('Listen to your {lang} partner, then tap the mic and answer in {me}. You hear your {target} translation too.', { lang: langName(target, ui), me: langName(me, ui), target: langName(target, ui) })
                : T("Alone for now? Try it: tap the mic, speak, and you'll hear the {target} translation yourself.", { target: langName(target, ui) })}
          </p>
        </TurnList>
        <div className="mic-area">
          {support.notes.length ? <p className="note">{support.notes.join(' ')}</p> : null}
          {s.partnerOnline && s.partner?.lang === s.settings.lang ? <p className="note warn">{T('You both chose {lang}. Change one language in Settings.', { lang: langName(me, ui) })}</p> : null}
          <MicButton conv={conv} ui={ui} />
        </div>
      </section>

      {s.toast ? (
        <div className={`toast ${s.toast.kind}`} role="status" onClick={() => conv.dismissToast()}>
          {s.toast.text}
        </div>
      ) : null}

      <SettingsSheet conv={conv} ui={ui} open={sheet === 'settings'} onClose={() => setSheet(null)} />
      <InviteSheet conv={conv} ui={ui} open={sheet === 'invite'} onClose={() => setSheet(null)} />
    </div>
  );
}

/**
 * The model switch. Models without an API key on the server are left out until one is added (if
 * none has a key, all are shown, flagged, so the switch isn't empty).
 */
export function providerOptionsFor(conv: Conversation, current: ProviderId, T: (en: string, vars?: Record<string, string>) => string) {
  const anyUsable = PROVIDERS.some((p) => conv.isUsable(p.id));
  const options = PROVIDERS.filter((p) => !anyUsable || conv.isUsable(p.id) || p.id === current).map((p) => ({
    value: p.id as ProviderId,
    label: p.name,
    dot: !conv.isUsable(p.id),
    title: conv.isUsable(p.id) ? p.model : T('{model} — API key not set yet', { model: p.model }),
  }));
  if (current === 'echo') options.push({ value: 'echo', label: T('Test'), dot: false, title: T('Connection test (no AI)') });
  return options;
}

function IncomingLevel({ conv }: { conv: Conversation }) {
  const ref = useLevel(useRef(() => conv.player.level()).current);
  return (
    <div className="bars" ref={ref} aria-hidden>
      <span />
      <span />
      <span />
      <span />
      <span />
    </div>
  );
}

function TurnList(props: { turns: Turn[]; conv: Conversation; ui: Ui; perspective: 'me' | 'partner'; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = props.turns[props.turns.length - 1];
  const key = last ? `${last.id}:${last.source.length}:${last.translation.length}:${last.status}` : '';
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [key]);
  return (
    <div className="panel-body" ref={ref}>
      {props.turns.length === 0 ? props.children : props.turns.map((t) => <TurnCard key={t.id} turn={t} conv={props.conv} ui={props.ui} perspective={props.perspective} />)}
    </div>
  );
}

/** `solo`: one shared phone — the translation large (for the listener), the original small below. */
export function TurnCard({ turn, conv, ui, perspective }: { turn: Turn; conv: Conversation; ui: Ui; perspective: 'me' | 'partner' | 'solo' }) {
  const T = (en: string, vars?: Record<string, string>) => t(ui, en, vars);
  const src = getLanguage(turn.srcLang);
  const tgt = getLanguage(turn.tgtLang);
  const primary = perspective === 'me' ? turn.source : turn.translation;
  const secondary = perspective === 'me' ? turn.translation : turn.source;
  const live = turn.status === 'live' || turn.status === 'connecting' || turn.status === 'finishing';
  const statusText: Record<Turn['status'], string> = {
    connecting: T('connecting…'),
    live: T('live'),
    finishing: T('finishing…'),
    done: '',
    error: T('failed'),
  };
  return (
    <article className={`turn ${turn.status}`}>
      <p className={`primary ${primary ? '' : 'placeholder'}`}>
        {perspective === 'solo' && primary ? <span className="flag-lead">{tgt.flag}</span> : null}
        {primary || (live ? <span className="dots" aria-label={T('waiting')}>
          <i />
          <i />
          <i />
        </span> : '—')}
      </p>
      {secondary ? (
        <p className="secondary">
          <span className="tag">{perspective === 'solo' ? src.flag : perspective === 'partner' ? `${src.flag} ${T('original')}` : `${tgt.flag} ${T('they hear')}`}</span> {secondary}
        </p>
      ) : null}
      {turn.error ? <p className="turn-error">{turn.error}</p> : null}
      <footer>
        <span className={`provider-tag p-${turn.provider}`}>{T(turn.label)}</span>
        {statusText[turn.status] ? <span className={`status s-${turn.status}`}>{statusText[turn.status]}</span> : null}
        {turn.metrics?.firstAudioMs !== undefined ? <span title={T('From when you started speaking to the first translated sound')}>⏱ {formatSeconds(turn.metrics.firstAudioMs)}</span> : null}
        {turn.metrics?.tailMs ? <span title={T('From pressing stop to the last translated sound')}>{T('tail {s}', { s: formatSeconds(turn.metrics.tailMs) })}</span> : null}
        {turn.phoneVoice ? <span title={T("This model gave text only; the phone's voice read it out")}>{T('phone voice')}</span> : null}
        {turn.hasAudio && conv.canReplay(turn.id) && !live ? (
          <button type="button" className="mini-btn" onClick={() => conv.replayTurn(turn.id)} aria-label={T('Replay translation')}>
            <Icon name="replay" size={16} /> {T('replay')}
          </button>
        ) : null}
      </footer>
    </article>
  );
}

/**
 * The mic button. `idleLabel` + `tone`: one shared phone — always tap to talk, coloured for whoever's
 * turn it is, with the hint in their language.
 */
export function MicButton({ conv, ui, idleLabel, tone }: { conv: Conversation; ui: Ui; idleLabel?: string; tone?: SoloSide }) {
  const T = (en: string) => t(ui, en);
  const s = useStore(conv.store);
  const ref = useLevel(useRef(() => (conv.mic.active ? conv.mic.level : 0)).current);
  const handsfree = s.settings.talkMode === 'handsfree' && !idleLabel;
  const partnerBusy = s.partnerTurnLive || s.playing || (!s.partnerOnline && s.practice?.status === 'thinking');

  let label: string;
  if (s.micError && !conv.mic.active) label = T('Microphone blocked — tap to try again');
  else if (s.mic === 'connecting') label = T('Connecting… you can already talk');
  else if (s.mic === 'live') label = T(handsfree ? 'Listening… stops after a pause' : 'Listening — tap when you finish');
  else if (s.mic === 'finishing') label = T('Finishing the translation…');
  else if (idleLabel) label = idleLabel;
  else if (handsfree) label = T(s.handsfreeArmed ? (partnerBusy ? 'Partner is speaking…' : 'Hands-free: just start talking') : 'Hands-free paused — tap to resume');
  else label = T(partnerBusy ? 'Partner is speaking — wait, then tap' : 'Tap to talk · hold for push-to-talk');

  const busy = s.mic !== 'idle';
  const blocked = Boolean(s.micError && !conv.mic.active);
  const cls = ['mic', s.mic, handsfree && s.handsfreeArmed && !busy ? 'armed' : '', blocked ? 'blocked' : '', tone && !busy && !blocked ? `tone-${tone}` : ''].join(' ');

  return (
    <div className="mic-wrap" ref={ref}>
      <button
        type="button"
        className={cls}
        aria-label={T(busy ? 'Stop talking' : 'Start talking')}
        aria-pressed={busy}
        onPointerDown={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLButtonElement).setPointerCapture?.(e.pointerId);
          conv.micDown();
        }}
        onPointerUp={() => conv.micUp()}
        onPointerCancel={() => conv.micUp()}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
            e.preventDefault();
            conv.micDown();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            conv.micUp();
          }
        }}
      >
        <span className="ring" aria-hidden />
        <Icon name={busy ? 'stop' : handsfree ? 'wave' : 'mic'} size={38} />
      </button>
      <div className="mic-label" aria-live="polite">
        {label}
      </div>
    </div>
  );
}
