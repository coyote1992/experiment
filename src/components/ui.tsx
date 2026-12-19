import { useEffect, useRef, useState, type ReactNode } from 'react';
import QRCode from 'qrcode';
import { getLanguage, LANGUAGES, MAIN_LANGUAGES } from '../lib/languages';
import { langTitle, t, type Ui } from '../lib/i18n';

export function Segmented<T extends string | number>(props: {
  value: T;
  options: { value: T; label: ReactNode; disabled?: boolean; dot?: boolean; title?: string }[];
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div className={`seg seg-${props.size ?? 'md'} ${props.className ?? ''}`} role="radiogroup" aria-label={props.ariaLabel}>
      {props.options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === props.value}
          className={o.value === props.value ? 'on' : ''}
          disabled={o.disabled}
          title={o.title}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
          {o.dot ? <span className="seg-dot" aria-hidden /> : null}
        </button>
      ))}
    </div>
  );
}

export function Toggle(props: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <label className="toggle-row">
      <span className="toggle-text">
        <span>{props.label}</span>
        {props.hint ? <small>{props.hint}</small> : null}
      </span>
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      <span className="toggle" aria-hidden />
    </label>
  );
}

/**
 * Language choice: the four main languages as one-tap buttons, every other language in a list below.
 * Picking the other side's language swaps the two (see Conversation.updateSettings). `tone`: whose colour it takes.
 */
export function LangPicker(props: { label: string; value: string; onChange: (v: string) => void; ui: Ui; disabled?: string[]; name: string; tone?: 'me' | 'other' }) {
  const T = (en: string) => t(props.ui, en);
  const main = MAIN_LANGUAGES.map((id) => getLanguage(id));
  const others = LANGUAGES.filter((l) => !MAIN_LANGUAGES.includes(l.id));
  const isMain = MAIN_LANGUAGES.includes(props.value);
  return (
    <div className={`lang-pick tone-${props.tone ?? 'me'}`}>
      <div className="lang-grid" role="radiogroup" aria-label={props.label}>
        {main.map((l) => {
          const local = langTitle(l, props.ui);
          return (
            <button
              key={l.id}
              type="button"
              role="radio"
              aria-checked={props.value === l.id}
              className={`lang-chip ${props.value === l.id ? 'on' : ''}`}
              disabled={props.disabled?.includes(l.id)}
              onClick={() => props.onChange(l.id)}
            >
              <b>{l.native}</b>
              <small>{local !== l.native ? local : l.id.toUpperCase()}</small>
            </button>
          );
        })}
      </div>
      <select
        className={`select lang-more ${isMain ? '' : 'on'}`}
        id={props.name}
        aria-label={`${props.label}: ${T('More languages')}`}
        value={isMain ? '' : props.value}
        onChange={(e) => e.target.value && props.onChange(e.target.value)}
      >
        <option value="">{T('More languages…')}</option>
        {others.map((l) => (
          <option key={l.id} value={l.id} disabled={props.disabled?.includes(l.id)}>
            {l.native} {l.native !== langTitle(l, props.ui) ? `· ${langTitle(l, props.ui)}` : ''}
          </option>
        ))}
      </select>
    </div>
  );
}

export function QR({ text, size = 200 }: { text: string; size?: number }) {
  const [src, setSrc] = useState<string>('');
  useEffect(() => {
    QRCode.toDataURL(text, { margin: 1, width: size * 2, color: { dark: '#0d0e12', light: '#ffffff' } })
      .then(setSrc)
      .catch(() => setSrc(''));
  }, [text, size]);
  return src ? <img className="qr" src={src} width={size} height={size} alt="QR code of the invite link" /> : <div className="qr" style={{ width: size, height: size }} />;
}

export function Sheet(props: { open: boolean; onClose: () => void; title: string; children: ReactNode; ui?: Ui }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!props.open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && props.onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [props.open, props.onClose]);
  if (!props.open) return null;
  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={props.title} tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{props.title}</h2>
          <button type="button" className="round-btn" onClick={props.onClose} aria-label={t(props.ui ?? 'en', 'Close')}>
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="sheet-body">{props.children}</div>
      </div>
    </div>
  );
}

// Line icons, drawn with the current text colour.
const ICONS: Record<string, ReactNode> = {
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </>
  ),
  micOff: (
    <>
      <path d="M15 10V6a3 3 0 0 0-5.6-1.5M9 9v2a3 3 0 0 0 4.7 2.5" />
      <path d="M5 11a7 7 0 0 0 11.2 5.6M19 11a7 7 0 0 1-.7 3M12 18v3M4 4l16 16" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </>
  ),
  share: (
    <>
      <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  replay: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4l2-2Z" />
      <path d="M10 21a2 2 0 0 0 4 0" />
    </>
  ),
  swap: <path d="M7 7h13l-4-4M17 17H4l4 4" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9s1.3-6.4 3.8-9Z" />
    </>
  ),
  invite: (
    <>
      <circle cx="10" cy="8" r="4" />
      <path d="M3 20a7 7 0 0 1 14 0M19 8v6M16 11h6" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
};

export function Icon({ name, size = 22 }: { name: keyof typeof ICONS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {ICONS[name] ?? null}
    </svg>
  );
}

/** Five bars that follow the --lvl (0..1) CSS variable of an ancestor. */
export function Bars({ className = '' }: { className?: string }) {
  return (
    <span className={`bars ${className}`} aria-hidden>
      <i />
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
