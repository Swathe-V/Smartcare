import { fmtTime } from '../utils/format';

// The queue ticket. Token + position + estimated wait are the most prominent things on the page.
export default function TokenTicket({ token, position, wait, nowServing, caption, footer }) {
  return (
    <div className="ticket mx-auto w-full max-w-md px-6 pb-6 pt-7 shadow-card">
      <p className="text-center text-sm font-semibold text-white/80">Your token</p>
      <p className="text-center text-7xl font-extrabold leading-none tracking-tight sm:text-8xl">{token}</p>
      {caption && <p className="mt-3 text-center text-sm text-white/85">{caption}</p>}
      <div className="ticket-divider mb-5 mt-12" />
      <div className="grid grid-cols-3 gap-2 text-center">
        <div><p className="text-xs text-white/70">Position</p><p className="text-3xl font-extrabold">{position ?? '—'}</p></div>
        <div><p className="text-xs text-white/70">Estimated wait</p><p className="text-3xl font-extrabold">{wait != null ? <>{wait}<span className="text-base font-semibold"> min</span></> : '—'}</p></div>
        <div><p className="text-xs text-white/70">Now serving</p><p className="text-3xl font-extrabold">{nowServing || '—'}</p></div>
      </div>
      {footer && <p className="mt-4 text-center text-xs text-white/75">{footer}</p>}
    </div>
  );
}
export const timeRange = (a, b) => `${fmtTime(a)} – ${fmtTime(b)}`;
