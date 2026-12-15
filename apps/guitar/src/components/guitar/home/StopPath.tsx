import { Icon } from '@/components/guitar/icons';
import { Pick } from '@/components/guitar/Pick';
import type { Stop } from '@/lib/guitar/course/stops';
import { isLevelCheck } from '@/lib/guitar/course/stops';

/**
 * A level's stops in a row: cleared ones filled amber with a check, the
 * current one ringed and breathing, later ones dashed. The level check at the
 * end is a pick outline: clearing it earns the level's pick.
 */
export function StopPath({ stops, size = 20, dark = false }: { stops: Stop[]; size?: number; dark?: boolean }) {
  const later = dark ? 'border-white/45' : 'border-gtr-faint';
  const track = dark ? 'bg-white/20' : 'bg-gtr-rule';
  const cleared = stops.filter((s) => s.state === 'cleared').length;
  return (
    <ol className="flex items-center gap-1" aria-label={`${cleared} of ${stops.length} stops cleared`}>
      {stops.map((s, i) => {
        const last = i === stops.length - 1;
        const boss = last && isLevelCheck(s.lesson.id) && s.state !== 'cleared';
        return (
          <li key={s.lesson.id} className={`flex items-center gap-1 ${last ? '' : 'flex-1'}`}>
            <span className="sr-only">
              {s.lesson.title}: {s.state === 'cleared' ? 'cleared' : s.state === 'current' ? 'you are here' : 'later'}
            </span>
            {boss ? (
              <span className="flex items-center justify-center" style={{ width: size + 8 }}>
                <Pick size={size + 4} fill="none" dashed stroke={dark ? 'rgba(255,255,255,.6)' : undefined} />
              </span>
            ) : s.state === 'cleared' ? (
              <span className="flex flex-none items-center justify-center rounded-full bg-gtr-amber text-gtr-ink" style={{ width: size, height: size }}>
                <Icon name="check" size={Math.round(size * 0.65)} stroke={3.4} />
              </span>
            ) : s.state === 'current' ? (
              <span className="gtr-stop-ring flex-none rounded-full bg-gtr-card" style={{ width: size, height: size }} />
            ) : (
              <span className={`flex-none rounded-full border-2 border-dashed ${later}`} style={{ width: size, height: size }} />
            )}
            {last ? null : <span aria-hidden="true" className={`h-[3px] flex-1 rounded-sm ${s.state === 'cleared' ? 'bg-gtr-amber' : track}`} />}
          </li>
        );
      })}
    </ol>
  );
}
