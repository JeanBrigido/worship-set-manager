/** The mic's status in a top bar: three bars that move with what it hears, or "Mic off". */
export function ListeningPill({ on, level }: { on: boolean; level: number }) {
  if (!on) {
    return <span className="flex h-9 items-center rounded-full bg-gtr-soft px-3 text-[13px] font-semibold text-gtr-muted">Mic off</span>;
  }
  return (
    <span className="flex h-9 items-center gap-2 rounded-full bg-gtr-card px-3 text-[13px] font-semibold text-gtr-text">
      <span aria-hidden="true" className="flex h-3.5 items-end gap-[2px]">
        {[0.5, 1, 0.75].map((k, i) => {
          const h = Math.max(3, Math.round(14 * Math.min(1, level * k * 1.4)));
          return <span key={i} className={`w-[3px] rounded-[2px] transition-[height] duration-75 ${h > 4 ? 'bg-gtr-mint' : 'bg-gtr-rule2'}`} style={{ height: h }} />;
        })}
      </span>
      Listening
    </span>
  );
}
