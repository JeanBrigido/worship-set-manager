'use client';

import { AccountRow } from '@/components/guitar/AccountRow';
import { GroupLabel, Header, ListCard, ListRow, Page } from '@/components/guitar/ui';
import { TOOLS } from '@/lib/guitar/course/course';

type Row = { id: string; href: string; title: string; note: string };

/** Song parts and Free play aren't in the course's tool list. */
const EXTRA: readonly Row[] = [
  { id: 'parts', href: '/parts', title: 'Song parts', note: 'Your intros and fills for Sunday’s songs, practiced at the song’s tempo' },
  { id: 'free', href: '/free', title: 'Free play', note: 'Play over a loop and see it written down. Uses detailed listening' },
];

/** The tools, grouped by what they're for. Ids missing from the list are skipped. */
const GROUPS: ReadonlyArray<{ title: string; ids: readonly string[] }> = [
  { title: 'Tune and time', ids: ['tuner', 'timing'] },
  { title: 'Play', ids: ['looper', 'along', 'set', 'parts', 'free'] },
  { title: 'Learn the neck', ids: ['chords', 'fretboard', 'capo', 'scales', 'lead'] },
  { title: 'Drills', ids: ['tempo', 'keys', 'ear', 'spontaneous'] },
  { title: 'Your practice', ids: ['progress'] },
];

/** Every practice tool, all open: free practice outside the daily session. */
export function ToolsView() {
  const all = new Map<string, Row>([...TOOLS, ...EXTRA].map((t) => [t.id, t]));
  const placed = new Set(GROUPS.flatMap((g) => g.ids));
  const groups = GROUPS.map((g) => ({ title: g.title, rows: g.ids.flatMap((id) => all.get(id) ?? []) }));
  // A tool the groups don't know yet still shows, under Play.
  const stray = Array.from(all.values()).filter((t) => !placed.has(t.id));
  if (stray.length) groups[1]!.rows.push(...stray);

  return (
    <Page className="pb-6">
      <Header back="/" backLabel="Back to today" title="Tools" />
      <p className="mt-2 text-[15px] leading-[1.45] text-gtr-text">Everything you can practice on your own, outside the daily session.</p>

      <nav aria-label="Tools">
        {groups
          .filter((g) => g.rows.length)
          .map((g) => (
            <section key={g.title}>
              <GroupLabel>{g.title}</GroupLabel>
              <ListCard>
                {g.rows.map((t, i) => (
                  <ListRow key={t.id} href={t.href} title={t.title} sub={t.note} last={i === g.rows.length - 1} />
                ))}
              </ListCard>
            </section>
          ))}
      </nav>

      <AccountRow />
    </Page>
  );
}
