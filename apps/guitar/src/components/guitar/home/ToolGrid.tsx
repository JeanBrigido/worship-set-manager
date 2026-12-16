import Link from 'next/link';
import { Icon, type IconName } from '@/components/guitar/icons';
import { TOOLS } from '@/lib/guitar/course/course';

interface ToolTile {
  href: string;
  icon: IconName;
  title: string;
  sub: string;
}

const TILES: readonly ToolTile[] = [
  { href: '/along', icon: 'play', title: 'Play', sub: 'Grooves and songs, scored' },
  { href: '/looper', icon: 'loop', title: 'Looper', sub: 'Any progression, any key' },
  { href: '/songs', icon: 'music', title: 'Songs', sub: 'Charts in numbers' },
  { href: '/ear', icon: 'ear', title: 'Ear', sub: 'Find the 1, name the numbers' },
  { href: '/tuner', icon: 'tuner', title: 'Tuner', sub: 'By mic or by ear' },
];

/** Tools pages beyond the course list: Song parts and Free play. */
const EXTRA_TOOLS = 2;

/** Six tiles for the tools used most; every tool is open. */
export function ToolGrid() {
  const shown = new Set(TILES.map((t) => t.href));
  const more = TOOLS.filter((t) => !shown.has(t.href)).length + EXTRA_TOOLS;
  const tiles = [...TILES, { href: '/tools', icon: 'grid' as const, title: 'All tools', sub: `${more} more` }];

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
