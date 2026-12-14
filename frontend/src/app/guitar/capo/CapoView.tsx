'use client';

import { QuizWithIntro } from '@/components/guitar/quiz/QuizWithIntro';
import { BackLink, Page, Tip } from '@/components/guitar/ui';

/** Capo math, on its own. No guitar needed. */
export function CapoView() {
  return (
    <Page className="pb-10 pt-5">
      <div className="flex items-center justify-between">
        <BackLink href="/guitar/tools" label="Back to tools" />
        <span className="text-[15px] font-bold">Capo math</span>
        <span className="w-11" />
      </div>
      <div className="mt-3">
        <QuizWithIntro drill="capo" />
      </div>
      <div className="mt-8">
        <Tip lead="Why this matters.">Most Sundays someone plays with a capo. Knowing which shapes go with which fret lets you follow their chart and match their voicing.</Tip>
      </div>
    </Page>
  );
}
