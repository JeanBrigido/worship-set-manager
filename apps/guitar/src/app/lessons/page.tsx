import type { Metadata } from 'next';
import { Header, ListCard, ListRow, Page, Tip } from '@/components/guitar/ui';
import { LESSONS } from '@/lib/guitar/lessons';

export const metadata: Metadata = { title: 'Lead and color' };

export default function LessonsPage() {
  const lessons = [
    { href: '/scales', title: 'Scale maps', summary: 'The pentatonic and major scale in five positions, each around a chord shape you know.' },
    ...LESSONS.map((l) => ({ href: `/lesson?id=${l.id}`, title: l.title, summary: l.summary })),
    { href: '/looper?improv=1', title: 'Improvise over the looper', summary: 'The scale on the neck, with the current chord’s notes lit up as it changes.' },
  ];
  return (
    <Page>
      <Header back="/" backLabel="Back to today" title="Lead and color" />
      <p className="mt-2 text-[15px] leading-[1.45] text-gtr-text">
        Ways to add color as the second guitarist, without doubling the first. Each lesson is written out for whatever key you pick.
      </p>
      <nav aria-label="Lessons" className="mt-6">
        <ListCard>
          {lessons.map((l, i) => (
            <ListRow key={l.href} href={l.href} title={l.title} sub={l.summary} last={i === lessons.length - 1} />
          ))}
        </ListCard>
      </nav>
      <Tip lead="The second guitar’s job." className="mt-6">
        Fill the space the first guitar leaves: higher, quieter, and less often. If the vocal is moving, hold still. If it stops, answer it.
      </Tip>
    </Page>
  );
}
