'use client';

import { AccountRow } from '@/components/guitar/AccountRow';
import { GroupLabel, Header, ListCard, ListRow, Page } from '@/components/guitar/ui';
import { courseLesson } from '@/lib/guitar/course/course';
import { useCourse } from '@/lib/guitar/course/progress';
import { PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';

type Row = { id: string; href: string; title: string; note: string };

/** Song parts and Free play are always open; they aren't course tools. */
const EXTRA: Record<string, Row> = {
  parts: { id: 'parts', href: '/parts', title: 'Song parts', note: 'Your intros and fills for Sunday’s songs, practiced at the song’s tempo' },
  free: { id: 'free', href: '/free', title: 'Free play', note: 'Play over a loop and see it written down. Uses detailed listening' },
};

/** The open tools, grouped by what they're for. Ids missing from the course are skipped. */
const GROUPS: ReadonlyArray<{ title: string; ids: readonly string[] }> = [
  { title: 'Tune and time', ids: ['tuner', 'timing'] },
  { title: 'Play', ids: ['looper', 'along', 'set', 'parts', 'free'] },
  { title: 'Learn the neck', ids: ['chords', 'fretboard', 'capo', 'scales', 'lead'] },
  { title: 'Drills', ids: ['tempo', 'keys', 'ear', 'spontaneous'] },
  { title: 'Your practice', ids: ['progress'] },
];

/** A locked tool: a dashed pick on the lining, still to be earned. */
const lockedPick = (
  <svg width="24" height="26" viewBox={PICK_VIEWBOX} aria-hidden="true" className="flex-none">
    <path d={PICK_PATH} fill="#EEEAF3" stroke="#615D77" strokeWidth={8} strokeDasharray="12 9" strokeLinejoin="round" />
  </svg>
);

/** Every practice tool: the open ones, then the ones the course opens next. */
export function ToolsView() {
  const course = useCourse();
  if (!course.ready) return <Page>{null}</Page>;

  const open = new Map<string, Row>(Object.entries(EXTRA));
  for (const t of course.openTools) open.set(t.id, t);
  const placed = new Set(GROUPS.flatMap((g) => g.ids));
  const groups = GROUPS.map((g) => ({ title: g.title, rows: g.ids.flatMap((id) => open.get(id) ?? []) }));
  // A tool the groups don't know yet still shows, under Play.
  const stray = Array.from(open.values()).filter((t) => !placed.has(t.id));
  if (stray.length) groups[1]!.rows.push(...stray);

  return (
    <Page className="pb-6">
      <Header back="/" backLabel="Back to today" title="Tools" />
      <p className="mt-2 text-[15px] leading-[1.45] text-gtr-text">Everything you can practice on your own, outside the daily session.</p>

      <nav aria-label="Open tools">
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

      {course.lockedTools.length ? (
        <section aria-labelledby="later">
          <GroupLabel>
            <span id="later">Opening as you learn</span>
          </GroupLabel>
          <ListCard>
            {course.lockedTools.map((t, i) => {
              const lesson = courseLesson(t.opensWith!)!;
              return (
                <ListRow
                  key={t.id}
                  href={`/learn/lesson?id=${lesson.id}`}
                  lead={lockedPick}
                  title={t.title}
                  sub={`Opens with the lesson ${lesson.title}`}
                  last={i === course.lockedTools.length - 1}
                />
              );
            })}
          </ListCard>
        </section>
      ) : null}

      <AccountRow />
    </Page>
  );
}
