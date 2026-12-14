import type { Metadata } from 'next';
import Link from 'next/link';
import { BackLink, Page, PageTitle, Tip } from '@/components/guitar/ui';
import { LESSONS } from '@/lib/guitar/lessons';

export const metadata: Metadata = { title: 'Lead and color' };

export default function LessonsPage() {
  return (
    <Page className="pb-12">
      <BackLink href="/guitar" label="Back to today" />
      <PageTitle sub="Ways to add color as the second guitarist, without doubling the first. Each lesson is written out for whatever key you pick.">Lead and color</PageTitle>
      <nav aria-label="Lessons" className="mt-6 border-t border-gtr-rule">
        {[
          { href: '/guitar/scales', title: 'Scale maps', summary: 'The pentatonic and major scale in five positions, each around a chord shape you know.' },
          ...LESSONS.map((l) => ({ href: `/guitar/lesson?id=${l.id}`, title: l.title, summary: l.summary })),
          { href: '/guitar/looper?improv=1', title: 'Improvise over the looper', summary: 'The scale on the neck, with the current chord’s notes lit up as it changes.' },
        ].map((l) => (
          <Link key={l.href} href={l.href} className="flex min-h-[68px] items-center justify-between gap-4 border-b border-gtr-rule py-3 text-gtr-ink">
            <span>
              <span className="block text-[17px] font-bold">{l.title}</span>
              <span className="block text-sm leading-snug text-gtr-muted">{l.summary}</span>
            </span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="flex-none text-gtr-faint">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </Link>
        ))}
      </nav>
      <div className="mt-8">
        <Tip lead="The second guitar’s job.">
          Fill the space the first guitar leaves: higher, quieter, and less often. If the vocal is moving, hold still. If it
          stops, answer it.
        </Tip>
      </div>
    </Page>
  );
}
