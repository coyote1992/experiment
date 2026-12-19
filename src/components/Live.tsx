import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Conversation, Turn } from '../lib/conversation';
import { useStore } from '../lib/store';
import { getLanguage, pairSupport, PROVIDERS, type ProviderId } from '../lib/languages';
import { formatSeconds } from '../lib/util';
import { Icon, QR, Segmented } from './ui';
import { InviteSheet, SettingsSheet } from './Sheets';

/** Writes a 0..1 level into the CSS variable --lvl of the element, every animation frame. */
function useLevel(read: () => number) {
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

function initials(name: string, fallback: string) {
  const n = name.trim();
  return (n ? n[0] : fallback).toUpperCase();
}

export function Live({ conv }: { conv: Conversation }) {
  const s = useStore(conv.store);
  const [sheet, setSheet] = useState<null | 'settings' | 'invite'>(null);
  const me = getLanguage(s.settings.lang);
  const target = conv.targetLanguage();
  const support = pairSupport(s.provider, me, target, s.settings.palabraModel);
  const partnerLang = s.partner ? getLanguage(s.partner.lang) : null;
  const myTurns = s.turns.filter((t) => t.mine);
  const partnerTurns = s.turns.filter((t) => !t.mine);
  const partnerSpeaking = s.partnerTurnLive || s.playing;

  const providerOptions = PROVIDERS.map((p) => ({
    value: p.id as ProviderId,
    label: p.name,
    dot: Boolean(s.config && !s.config.providers[p.id as 'gemini' | 'qwen' | 'palabra']),
    title: s.config && !s.config.providers[p.id as 'gemini' | 'qwen' | 'palabra'] ? `${p.model} — API key not set yet` : p.model,
  }));
  if (s.provider === 'echo') providerOptions.push({ value: 'echo', label: 'Test', dot: false, title: 'Connection test (no AI)' });

  const linkText: Record<string, string> = {
    starting: 'Starting…',
    waiting: 'Waiting for partner',
    connecting: 'Connecting…',
    connected: 'Connected',
    offline: 'Offline — retrying',
  };

  let partnerStatus = linkText[s.link];
  if (s.link === 'connected') partnerStatus = partnerSpeaking ? 'Speaking…' : 'Listening';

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
        <Segmented ariaLabel="Translation model" value={s.provider} options={providerOptions} onChange={(v) => conv.setProvider(v)} />
        <div className="top-actions">
          <button type="button" className="icon-btn" onClick={() => setSheet('invite')} aria-label="Invite partner">
            <Icon name="share" />
          </button>
          <button type="button" className="icon-btn" onClick={() => setSheet('settings')} aria-label="Settings">
            <Icon name="settings" />
          </button>
        </div>
      </header>

      <section className={`panel partner ${partnerSpeaking ? 'speaking' : ''}`} aria-label="Your partner">
        <div className="panel-head">
          <div className="avatar partner-av">{initials(s.partner?.name ?? '', partnerLang?.flag ?? '?')}</div>
          <div className="who">
            <div className="name">{s.partner?.name || 'Partner'}</div>
            <div className="sub">
              {partnerLang ? `${partnerLang.flag} ${partnerLang.native} · ${partnerStatus}` : partnerStatus}
            </div>
          </div>
          <IncomingLevel conv={conv} />
        </div>
        <TurnList turns={partnerTurns} conv={conv} perspective="partner">
          {!s.partnerOnline && partnerTurns.length === 0 ? (
            <div className="invite-inline">
              <QR text={conv.inviteUrl()} size={136} />
              <div>
                <h3>Invite your partner</h3>
                <p>Let them scan this code, or send them the link.</p>
                <button type="button" className="btn btn-sm" onClick={() => setSheet('invite')}>
                  <Icon name="share" size={18} /> Share link
                </button>
              </div>
            </div>
          ) : (
            <p className="empty">
              When {s.partner?.name || 'your partner'} talks, you hear it in {me.flag} {me.native} and read it here.
            </p>
          )}
        </TurnList>
      </section>

      <section className="panel me" aria-label="You">
        <div className="panel-head">
          <div className="avatar me-av">{initials(s.settings.name, me.flag)}</div>
          <div className="who">
            <div className="name">You{s.settings.name ? ` · ${s.settings.name}` : ''}</div>
            <button type="button" className="sub link" onClick={() => setSheet('settings')}>
              {me.flag} {me.native} → {target.flag} {target.native}
              {!s.partnerOnline ? ' (practice: you hear it yourself)' : ''}
            </button>
          </div>
          <span className="model-chip" title="Model used for your next turn">
            {support.label}
          </span>
        </div>
        <TurnList turns={myTurns} conv={conv} perspective="me">
          <p className="empty">
            {s.partnerOnline
              ? `Tap the mic and speak ${me.native}. ${s.partner?.name || 'Your partner'} hears ${target.native}.`
              : `Alone for now? Try it: tap the mic, speak, and you'll hear the ${target.name} translation yourself.`}
          </p>
        </TurnList>
        <div className="mic-area">
          {support.notes.length ? <p className="note">{support.notes.join(' ')}</p> : null}
          {s.partnerOnline && s.partner?.lang === s.settings.lang ? <p className="note warn">You both chose {me.native}. Change one language in Settings.</p> : null}
          <MicButton conv={conv} />
        </div>
      </section>

      {s.toast ? (
        <div className={`toast ${s.toast.kind}`} role="status" onClick={() => conv.dismissToast()}>
          {s.toast.text}
        </div>
      ) : null}

      <SettingsSheet conv={conv} open={sheet === 'settings'} onClose={() => setSheet(null)} />
      <InviteSheet conv={conv} open={sheet === 'invite'} onClose={() => setSheet(null)} />
    </div>
  );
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

function TurnList(props: { turns: Turn[]; conv: Conversation; perspective: 'me' | 'partner'; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = props.turns[props.turns.length - 1];
  const key = last ? `${last.id}:${last.source.length}:${last.translation.length}:${last.status}` : '';
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [key]);
  return (
    <div className="panel-body" ref={ref}>
      {props.turns.length === 0 ? props.children : props.turns.map((t) => <TurnCard key={t.id} turn={t} conv={props.conv} perspective={props.perspective} />)}
    </div>
  );
}

function TurnCard({ turn, conv, perspective }: { turn: Turn; conv: Conversation; perspective: 'me' | 'partner' }) {
  const src = getLanguage(turn.srcLang);
  const tgt = getLanguage(turn.tgtLang);
  const primary = perspective === 'partner' ? turn.translation : turn.source;
  const secondary = perspective === 'partner' ? turn.source : turn.translation;
  const live = turn.status === 'live' || turn.status === 'connecting' || turn.status === 'finishing';
  const statusText: Record<Turn['status'], string> = {
    connecting: 'connecting…',
    live: 'live',
    finishing: 'finishing…',
    done: '',
    error: 'failed',
  };
  return (
    <article className={`turn ${turn.status}`}>
      <p className={`primary ${primary ? '' : 'placeholder'}`}>
        {primary || (live ? <span className="dots" aria-label="waiting">
          <i />
          <i />
          <i />
        </span> : '—')}
      </p>
      {secondary ? (
        <p className="secondary">
          <span className="tag">{perspective === 'partner' ? `${src.flag} original` : `${tgt.flag} they hear`}</span> {secondary}
        </p>
      ) : null}
      {turn.error ? <p className="turn-error">{turn.error}</p> : null}
      <footer>
        <span className={`provider-tag p-${turn.provider}`}>{turn.label}</span>
        {statusText[turn.status] ? <span className={`status s-${turn.status}`}>{statusText[turn.status]}</span> : null}
        {turn.metrics?.firstAudioMs !== undefined ? <span title="From when you started speaking to the first translated sound">⏱ {formatSeconds(turn.metrics.firstAudioMs)}</span> : null}
        {turn.metrics?.tailMs ? <span title="From pressing stop to the last translated sound">tail {formatSeconds(turn.metrics.tailMs)}</span> : null}
        {turn.phoneVoice ? <span title="This model gave text only; the phone's voice read it out">phone voice</span> : null}
        {turn.hasAudio && conv.canReplay(turn.id) && !live ? (
          <button type="button" className="mini-btn" onClick={() => conv.replayTurn(turn.id)} aria-label="Replay translation">
            <Icon name="replay" size={16} /> replay
          </button>
        ) : null}
      </footer>
    </article>
  );
}

function MicButton({ conv }: { conv: Conversation }) {
  const s = useStore(conv.store);
  const ref = useLevel(useRef(() => (conv.mic.active ? conv.mic.level : 0)).current);
  const handsfree = s.settings.talkMode === 'handsfree';
  const partnerBusy = s.partnerTurnLive || s.playing;

  let label: string;
  if (s.micError && !conv.mic.active) label = 'Microphone blocked — tap to try again';
  else if (s.mic === 'connecting') label = 'Connecting… you can already talk';
  else if (s.mic === 'live') label = handsfree ? 'Listening… stops after a pause' : 'Listening — tap when you finish';
  else if (s.mic === 'finishing') label = 'Finishing the translation…';
  else if (handsfree) label = s.handsfreeArmed ? (partnerBusy ? 'Partner is speaking…' : 'Hands-free: just start talking') : 'Hands-free paused — tap to resume';
  else label = partnerBusy ? 'Partner is speaking — wait, then tap' : 'Tap to talk · hold for push-to-talk';

  const busy = s.mic !== 'idle';
  const cls = ['mic', s.mic, handsfree && s.handsfreeArmed && !busy ? 'armed' : '', s.micError && !conv.mic.active ? 'blocked' : ''].join(' ');

  return (
    <div className="mic-wrap" ref={ref}>
      <button
        type="button"
        className={cls}
        aria-label={busy ? 'Stop talking' : 'Start talking'}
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
