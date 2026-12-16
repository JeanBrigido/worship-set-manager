/** The mic's status in a top bar: three bars that move with what it hears, or "Mic off". */
export function ListeningPill({ on, level }: { on: boolean; level: number }) {
  if (!on) {
    return (
      <span role="status" className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-gtr-card px-3 text-[13px] font-semibold text-gtr-muted">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        Mic off
      </span>
    );
  }
  return (
    <span role="status" className="flex h-9 items-center gap-2 whitespace-nowrap rounded-full bg-gtr-card px-3 text-[13px] font-semibold text-gtr-text">
      <span aria-hidden="true" className="flex h-3.5 items-end gap-[2px]">
        {[0.5, 1, 0.75].map((k, i) => {
          const h = Math.max(3, Math.round(14 * Math.min(1, level * k * 1.4)));
          return <span key={i} className={`w-[3px] rounded-[2px] transition-[height] duration-75 ${h > 4 ? 'bg-gtr-mint' : 'bg-gtr-rule'}`} style={{ height: h }} />;
        })}
      </span>
      Listening
    </span>
  );
}
