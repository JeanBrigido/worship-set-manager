'use client';

import { AccountRow } from '@/components/guitar/AccountRow';
import Link from 'next/link';
import { BackLink, Page, PageTitle } from '@/components/guitar/ui';
import { courseLesson } from '@/lib/guitar/course/course';
import { useCourse } from '@/lib/guitar/course/progress';

const chevron = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className="flex-none text-gtr-faint">
    <path d="M9 5l7 7-7 7" />
  </svg>
);

/** Every practice tool: the open ones, then the ones the course opens next. */
export function ToolsView() {
  const course = useCourse();
  if (!course.ready) return <Page>{null}</Page>;

  return (
    <Page className="pb-12">
      <BackLink href="/" label="Back to today" />
      <PageTitle sub="Everything you can practice on your own, outside the daily session.">Tools</PageTitle>

      <nav aria-label="Open tools" className="mt-6 border-t border-gtr-rule">
        {course.openTools.map((t) => (
          <Link key={t.id} href={t.href} className="flex min-h-[64px] items-center justify-between gap-4 border-b border-gtr-rule py-2.5 text-gtr-ink">
            <span>
              <span className="block text-[17px] font-bold">{t.title}</span>
              <span className="block text-sm text-gtr-muted">{t.note}</span>
            </span>
            {chevron}
          </Link>
        ))}
        <Link href="/parts" className="flex min-h-[64px] items-center justify-between gap-4 border-b border-gtr-rule py-2.5 text-gtr-ink">
          <span>
            <span className="block text-[17px] font-bold">Song parts</span>
            <span className="block text-sm text-gtr-muted">Your intros and fills for Sunday’s songs, practiced at the song’s tempo.</span>
          </span>
          {chevron}
        </Link>
        <Link href="/free" className="flex min-h-[64px] items-center justify-between gap-4 border-b border-gtr-rule py-2.5 text-gtr-ink">
          <span>
            <span className="block text-[17px] font-bold">Free play</span>
            <span className="block text-sm text-gtr-muted">Play over a loop and see it written down. Uses detailed listening.</span>
          </span>
          {chevron}
        </Link>
      </nav>

      {course.lockedTools.length ? (
        <section aria-labelledby="later" className="mt-10">
          <h2 id="later" className="text-[15px] font-bold text-gtr-muted">
            Opening as you learn
          </h2>
          <ul className="mt-1 border-t border-gtr-rule">
            {course.lockedTools.map((t) => {
              const lesson = courseLesson(t.opensWith!)!;
              return (
                <li key={t.id} className="border-b border-gtr-rule py-3">
                  <span className="block text-[17px] font-bold text-gtr-muted">{t.title}</span>
                  <Link href={`/learn/lesson?id=${lesson.id}`} className="block text-sm font-semibold text-gtr-ink">
                    Opens with the lesson {lesson.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <AccountRow />
    </Page>
  );
}
