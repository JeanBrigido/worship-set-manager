import Link from 'next/link';
import { Icon, type IconName } from '@/components/guitar/icons';
import type { CourseState } from '@/lib/guitar/course/progress';

interface ToolTile {
  href: string;
  icon: IconName;
  title: string;
  sub: string;
}

/** Six tiles for the tools used most. Ear training waits for its lesson; the tempo ladder stands in until then. */
export function ToolGrid({ course }: { course: CourseState }) {
  const earOpen = course.openTools.some((t) => t.id === 'ear');
  const tiles: ToolTile[] = [
    { href: '/along', icon: 'play', title: 'Play along', sub: 'Songs with the band, heard' },
    { href: '/looper', icon: 'loop', title: 'Looper', sub: 'Any progression, any key' },
    { href: '/songs', icon: 'music', title: 'Songs', sub: 'Charts in numbers' },
    earOpen
      ? { href: '/ear', icon: 'ear', title: 'Ear', sub: 'Find the 1, name the numbers' }
      : { href: '/tempo', icon: 'ladder', title: 'Tempo', sub: 'Climb a change' },
    { href: '/tuner', icon: 'tuner', title: 'Tuner', sub: 'By mic or by ear' },
  ];
  const shown = new Set(['along', 'looper', 'tuner', earOpen ? 'ear' : 'tempo']);
  const more = course.openTools.filter((t) => !shown.has(t.id)).length;
  tiles.push({ href: '/tools', icon: 'grid', title: 'All tools', sub: course.ready ? `${more} more` : ' ' });

  return (
    <nav aria-label="Tools" className="mt-3 grid grid-cols-3 gap-2">
      {tiles.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className="gtr-press flex min-h-[96px] flex-col gap-2 rounded-[18px] bg-gtr-card px-3 py-3.5 text-gtr-ink no-underline hover:text-gtr-ink"
        >
          <Icon name={t.icon} size={24} />
          <span>
            <span className="block text-[14px] font-extrabold leading-tight">{t.title}</span>
            <span className="mt-0.5 block text-[12px] leading-[1.3] text-gtr-muted">{t.sub}</span>
          </span>
        </Link>
      ))}
    </nav>
  );
}
