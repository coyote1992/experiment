import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { delayLabel, practiceName, type Conversation, type Scenario, type SoloSide, type Turn } from '../lib/conversation';
import { useStore } from '../lib/store';
import { DELAYS, EAGERNESS, EAGERNESS_HINTS, EAGERNESS_LABELS, getLanguage, pairSupport, PROVIDERS, SILENCES, usesDelay, type Delay, type ProviderId } from '../lib/languages';
import { formatSeconds } from '../lib/util';
import { langName, langTitle, linkLabels, t, uiFor, type Ui } from '../lib/i18n';
import { Bars, Icon, QR, Segmented } from './ui';
import { InviteSheet, LanguagesSheet, SettingsSheet } from './Sheets';

/** Writes a 0..1 level into the CSS variable --lvl of the element, every animation frame. */
export function useLevel<E extends HTMLElement = HTMLDivElement>(read: () => number) {
  const ref = useRef<E>(null);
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

/** The loudest of my microphone (while I talk) and the translation playing on this phone. */
export function useVoiceLevel(conv: Conversation) {
  return useLevel(useRef(() => Math.max(conv.mic.active ? conv.mic.level : 0, conv.player.level())).current);
}

const SCENARIOS: { id: Scenario; label: string }[] = [
  { id: 'cafe', label: 'Café' },
  { id: 'taxi', label: 'Taxi' },
  { id: 'hotel', label: 'Hotel' },
  { id: 'chat', label: 'Chat' },
];

type SheetName = null | 'settings' | 'invite' | 'langs';

export function Live({ conv }: { conv: Conversation }) {
  const s = useStore(conv.store);
  const [sheet, setSheet] = useState<SheetName>(null);
  const me = getLanguage(s.settings.lang);
  const ui = uiFor(s.settings.lang);
  const T = (en: string, vars?: Record<string, string>) => t(ui, en, vars);
  const target = conv.targetLanguage();
  const support = pairSupport(s.provider, me, target, ui);
  // The AI practice partner stands in for a real one until somebody joins.
  const practice = !s.partnerOnline ? s.practice : null;
  const partnerName = practice ? practiceName(practice.lang, ui) : T('Your partner');
  const partnerLang = practice ? getLanguage(practice.lang) : s.partner ? getLanguage(s.partner.lang) : null;
  const partnerSpeaking = s.partnerTurnLive || (s.playing && !s.turns[s.turns.length - 1]?.mine);
  const speaking = s.mic !== 'idle' ? 'me' : partnerSpeaking ? 'them' : 'none';
  const levelRef = useVoiceLevel(conv);
  const practiceLang = getLanguage(s.settings.practiceLang);
  const linkText = linkLabels(ui);
  const online = s.partnerOnline || Boolean(practice);

  let pillDot: string = s.link;
  if (online) pillDot = partnerSpeaking || practice?.status === 'speaking' ? 'speaking' : 'connected';
  // The pill: the language of whoever I'm talking with and the link (the practice partner: its scene),
  // or the invite. Kept short: the top bar shares its width with the delay switch.
  const pillName = online && partnerLang ? langTitle(partnerLang, ui) : T('Invite');
  const pillSub = practice ? T(SCENARIOS.find((x) => x.id === practice.scenario)?.label ?? '') : linkText[s.link];

  // What the line above the Talk button says while I'm not talking.
  let idleLabel: string | undefined;
  if (practice?.status === 'thinking') idleLabel = T('{name} is thinking…', { name: partnerName });
  else if (partnerSpeaking && online) idleLabel = T('{name} is talking — you hear it in {lang}', { name: partnerName, lang: langName(me, ui) });

  const notes = [...support.notes];
  if (s.partnerOnline && s.partner?.lang === s.settings.lang) notes.push(T('You both chose {lang}. One of you should pick another language.', { lang: langName(me, ui) }));

  return (
    <div className={`app two glow-${speaking}`} ref={levelRef}>
      <div className="glow" aria-hidden />
      <header className="top">
        <div className="pill-wrap">
          <button type="button" className="who-pill" onClick={() => setSheet('invite')} aria-label={practice ? `${partnerName} · ${pillSub}` : online ? `${T('Partner')} · ${pillName} · ${pillSub}` : `${T('Invite partner')} — ${pillSub}`}>
            <span className={`dot ${pillDot}`} aria-hidden />
            <span className="pill-text">
              <span className="pill-name">{pillName}</span>
              <span className="pill-sub">
                {practice ? <span className="ai-badge">{T('AI')}</span> : null}
                {pillSub}
              </span>
            </span>
          </button>
          {practice ? (
            <button type="button" className="round-btn sm" onClick={() => conv.stopPractice()} aria-label={T('End practice')} title={T('End practice')}>
              <Icon name="close" size={16} />
            </button>
          ) : null}
        </div>
        <TopControls conv={conv} ui={ui} solo={false} />
      </header>

      <Captions conv={conv} ui={ui} turns={s.turns} perspective="two">
        {practice ? (
          <p className="stage-hint">{T('{name} is starting the conversation…', { name: partnerName })}</p>
        ) : !s.partnerOnline ? (
          <div className="waiting">
            <div className="invite-card">
              <QR text={conv.inviteUrl()} size={128} />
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
                  <b>{T('Or practise first')}</b> {T('with an AI partner')}
                </p>
                <div className="chips">
                  {SCENARIOS.map((sc) => (
                    <button key={sc.id} type="button" className="chip" onClick={() => conv.startPractice(sc.id)}>
                      {T(sc.label)}
                    </button>
                  ))}
                </div>
                <p className="practice-lang">
                  {T('AI practice partner speaks')}:{' '}
                  <button type="button" className="link-btn" onClick={() => setSheet('langs')}>
                    {langTitle(practiceLang, ui)}
                  </button>
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="stage-hint">{T('When your partner talks, you hear it in {lang} and read it here.', { lang: langName(me, ui) })}</p>
        )}
      </Captions>

      <Dock
        conv={conv}
        ui={ui}
        notes={notes}
        idleLabel={idleLabel}
        left={
          <button type="button" className="round-btn lang-btn" onClick={() => setSheet('langs')} aria-label={`${T('Languages')}: ${langTitle(me, ui)} → ${langTitle(target, ui)}`}>
            <b>{me.id.toUpperCase()}</b>
            <small>{target.id.toUpperCase()}</small>
          </button>
        }
        right={
          <button type="button" className="round-btn" onClick={() => setSheet('settings')} aria-label={T('Settings')}>
            <Icon name="settings" />
          </button>
        }
      />

      <Toast conv={conv} />
      <SettingsSheet conv={conv} ui={ui} open={sheet === 'settings'} onClose={() => setSheet(null)} onLanguages={() => setSheet('langs')} onInvite={() => setSheet('invite')} />
      <InviteSheet conv={conv} ui={ui} open={sheet === 'invite'} onClose={() => setSheet(null)} />
      <LanguagesSheet conv={conv} ui={ui} open={sheet === 'langs'} onClose={() => setSheet(null)} />
    </div>
  );
}

export function Toast({ conv }: { conv: Conversation }) {
  const s = useStore(conv.store);
  return s.toast ? (
    <div className={`toast ${s.toast.kind}`} role="status" onClick={() => conv.dismissToast()}>
      {s.toast.text}
    </div>
  ) : null;
}

const DELAY_HINTS: Record<Delay, string> = {
  0: 'Plays the translation the moment it arrives',
  2000: 'Waits up to 2 s so the translation flows',
  4000: 'Waits up to 4 s: smoothest',
};

/**
 * Top right: the model switch (Gemini · Eleven, and on one phone Eleven Auto), and under it the
 * setting that matters for that model: on two phones Gemini's delay (Live · 2 s · 4 s); with Eleven
 * Auto how it decides that someone has finished (Eager · Normal · Patient, or the pause length).
 * Eleven (tap) speaks as soon as you tap Done, so it has nothing to set here.
 */
export function TopControls({ conv, ui, solo }: { conv: Conversation; ui: Ui; solo: boolean }) {
  const s = useStore(conv.store);
  const T = (en: string, vars?: Record<string, string>) => t(ui, en, vars);
  const options = providerOptionsFor(conv, s.provider, T, solo);
  const auto = s.settings.auto;
  let second: ReactNode = null;
  if (!solo && usesDelay(s.provider)) {
    second = (
      <Segmented
        size="sm"
        className="delay-seg"
        ariaLabel={T('Translation delay')}
        value={s.delays.gemini}
        options={DELAYS.map((ms) => ({ value: ms, label: delayLabel(ms, ui), title: T(DELAY_HINTS[ms]) }))}
        onChange={(ms) => conv.setDelay(ms)}
      />
    );
  } else if (solo && s.provider === 'eleven-auto') {
    second =
      auto.detect === 'silence' ? (
        <Segmented
          size="sm"
          className="turn-seg"
          ariaLabel={T('Pause that ends a turn')}
          value={auto.silenceMs}
          options={SILENCES.map((ms) => ({ value: ms, label: T('{n} s', { n: String(ms / 1000) }), title: T('A pause this long ends the turn') }))}
          onChange={(ms) => conv.setAuto({ silenceMs: ms })}
        />
      ) : (
        <Segmented
          size="sm"
          className="turn-seg"
          ariaLabel={T('When a turn ends')}
          value={auto.eagerness}
          options={EAGERNESS.map((e) => ({ value: e, label: T(EAGERNESS_LABELS[e]), title: T(EAGERNESS_HINTS[e]) }))}
          onChange={(e) => conv.setAuto({ eagerness: e })}
        />
      );
  }
  return (
    <div className="top-controls">
      {options.length > 1 ? <Segmented size="sm" className="model-seg" ariaLabel={T('Translation model')} value={s.provider} options={options} onChange={(v) => conv.setProvider(v)} /> : null}
      {second}
    </div>
  );
}

/**
 * The model switch's options. A model without an API key on the server is left out until one is
 * added (if none has a key, all are shown, flagged). Eleven Auto only on one phone. While test
 * mode is on it is an extra option.
 */
export function providerOptionsFor(conv: Conversation, current: ProviderId, T: (en: string, vars?: Record<string, string>) => string, solo: boolean) {
  const offered = PROVIDERS.filter((p) => solo || !p.solo);
  const anyUsable = offered.some((p) => conv.isUsable(p.id));
  const options: { value: ProviderId; label: string; dot: boolean; title: string }[] = offered
    .filter((p) => !anyUsable || conv.isUsable(p.id) || p.id === current)
    .map((p) => ({
      value: p.id,
      label: p.name,
      dot: !conv.isUsable(p.id),
      title: conv.isUsable(p.id) ? p.model : T('{model} — API key not set yet', { model: p.model }),
    }));
  if (current === 'echo') options.push({ value: 'echo', label: T('Test'), dot: false, title: T('Connection test (no AI)') });
  return options;
}

/**
 * The conversation as live captions: the newest sentence large, earlier ones smaller above it
 * (scroll up for the history). `two`: my words and my partner's translated words; `solo`: one
 * shared phone, every turn shown as its translation.
 */
export function Captions(props: { conv: Conversation; ui: Ui; turns: Turn[]; perspective: 'two' | 'solo'; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = props.turns[props.turns.length - 1];
  const key = last ? `${last.id}:${last.source.length}:${last.translation.length}:${last.status}` : '';
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [key, props.turns.length]);
  return (
    <main className="stage" ref={ref} aria-label={t(props.ui, 'Conversation')}>
      {props.turns.length === 0 ? (
        <div className="stage-empty">{props.children}</div>
      ) : (
        <div className="caps">
          {props.turns.map((x, i) => (
            <Caption key={x.id} turn={x} conv={props.conv} ui={props.ui} perspective={props.perspective} now={i === props.turns.length - 1} />
          ))}
        </div>
      )}
    </main>
  );
}

function Caption({ turn, conv, ui, perspective, now }: { turn: Turn; conv: Conversation; ui: Ui; perspective: 'two' | 'solo'; now: boolean }) {
  const T = (en: string, vars?: Record<string, string>) => t(ui, en, vars);
  const src = getLanguage(turn.srcLang);
  const tgt = getLanguage(turn.tgtLang);
  const solo = perspective === 'solo';
  const who: SoloSide | 'them' = solo ? (turn.side ?? 'me') : turn.mine ? 'me' : 'them';
  // What this phone's reader needs most is large: the translation, except for my own words on two phones.
  const primary = !solo && turn.mine ? turn.source : turn.translation;
  const secondary = !solo && turn.mine ? turn.translation : turn.source;
  const live = turn.status === 'live' || turn.status === 'connecting' || turn.status === 'finishing';
  let label: string;
  if (solo) label = T('{lang} speaker', { lang: langName(src, ui) });
  else if (turn.mine) label = `${T('You')} · ${langTitle(src, ui)}`;
  else if (turn.practice) label = practiceName(turn.srcLang, ui);
  else label = `${T('Partner')} · ${langTitle(src, ui)}`;
  const statusText: Record<Turn['status'], string> = {
    connecting: T('connecting…'),
    live: T('live'),
    finishing: T('finishing…'),
    done: '',
    error: T('failed'),
  };
  return (
    <article className={`cap ${who} ${now ? 'now' : ''} ${turn.status}`}>
      <header className="cap-who">
        <span className="cap-name">{label}</span>
        {statusText[turn.status] ? <span className={`status s-${turn.status}`}>{statusText[turn.status]}</span> : null}
      </header>
      <p className={`cap-text ${primary ? '' : 'placeholder'}`} lang={!solo && turn.mine ? src.id : tgt.id}>
        {primary ||
          (live ? (
            <span className="dots" aria-label={T('waiting')}>
              <i />
              <i />
              <i />
            </span>
          ) : (
            '—'
          ))}
      </p>
      {secondary ? (
        <p className="cap-sub" lang={!solo && turn.mine ? tgt.id : src.id}>
          {!solo && turn.mine ? <span className="tag">{T('They hear ({lang}):', { lang: langName(tgt, ui) })}</span> : null}
          {secondary}
        </p>
      ) : null}
      {turn.error ? <p className="cap-error">{turn.error}</p> : null}
      <footer className="cap-meta">
        <span>{T(turn.label)}</span>
        {turn.metrics?.afterStopMs !== undefined ? (
          <span title={T('From the end of the turn (Done, or when the model decided you had finished) to the first translated sound')}>{T('speaks {s} after the end', { s: formatSeconds(turn.metrics.afterStopMs) })}</span>
        ) : (
          <>
            {turn.metrics?.firstAudioMs !== undefined ? <span title={T('From when you started speaking to the first translated sound')}>{T('first sound {s}', { s: formatSeconds(turn.metrics.firstAudioMs) })}</span> : null}
            {turn.metrics?.tailMs ? <span title={T('From pressing stop to the last translated sound')}>{T('tail {s}', { s: formatSeconds(turn.metrics.tailMs) })}</span> : null}
          </>
        )}
        {turn.hasAudio && conv.canReplay(turn.id) && !live ? (
          <button type="button" className="mini-btn" onClick={() => conv.replayTurn(turn.id)} aria-label={T('Replay translation')}>
            <Icon name="replay" size={14} /> {T('replay')}
          </button>
        ) : null}
      </footer>
    </article>
  );
}

/**
 * The floating control bar: a line saying what is happening, then [left] [Talk] [right].
 * `idleLabel`/`tone`: what the line says while nobody talks, and whose colour the Talk button takes.
 */
export function Dock(props: { conv: Conversation; ui: Ui; notes?: string[]; idleLabel?: string; status?: string; auto?: boolean; tone?: SoloSide; left: ReactNode; right: ReactNode; hintUi?: Ui }) {
  const { conv } = props;
  const s = useStore(conv.store);
  const T = (en: string) => t(props.hintUi ?? props.ui, en);
  let label: string;
  if (s.micError && !conv.mic.active) label = T('Microphone blocked — tap to try again');
  else if (props.status) label = props.status;
  else if (s.mic === 'connecting') label = T('Connecting… you can already talk');
  else if (s.mic === 'live') label = T('Listening — tap when you finish');
  else if (s.mic === 'finishing') label = T('Finishing the translation…');
  else label = props.idleLabel ?? T('Tap to talk · hold for push-to-talk');
  return (
    <footer className="dock">
      {props.notes?.length ? <p className="note">{props.notes.join(' ')}</p> : null}
      <p className="mic-label" aria-live="polite">
        {label}
      </p>
      <div className="bar">
        {props.left}
        <MicButton conv={conv} ui={props.hintUi ?? props.ui} tone={props.tone ?? 'me'} auto={props.auto} />
        {props.right}
      </div>
    </footer>
  );
}

/** The Talk button: tap to start and tap again to stop, or hold it while talking. */
export function MicButton({ conv, ui, tone, auto }: { conv: Conversation; ui: Ui; tone: SoloSide; auto?: boolean }) {
  const T = (en: string) => t(ui, en);
  const s = useStore(conv.store);
  const busy = s.mic !== 'idle';
  const blocked = Boolean(s.micError && !conv.mic.active);
  const cls = ['mic', s.mic, blocked ? 'blocked' : '', `tone-${tone}`, auto ? 'auto' : ''].join(' ');
  let face: ReactNode;
  if (blocked) face = (
    <>
      <Icon name="micOff" size={22} /> {T('Retry')}
    </>
  );
  else if (s.mic === 'finishing' || (auto && s.mic === 'connecting')) face = <span className="spinner" aria-hidden />;
  else if (busy) face = (
    <>
      <Bars /> {T(auto ? 'Stop' : 'Done')}
    </>
  );
  else face = (
    <>
      <Icon name="mic" size={22} /> {T(auto ? 'Start' : 'Talk')}
    </>
  );

  return (
    <button
      type="button"
      className={cls}
      aria-label={T(auto ? (busy ? 'Stop listening' : 'Start listening') : busy ? 'Stop talking' : 'Start talking')}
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
      {face}
    </button>
  );
}
