'use client';

import { QuizWithIntro } from '@/components/guitar/quiz/QuizWithIntro';
import { Header, Page, Tip } from '@/components/guitar/ui';

/** Capo math, on its own. No guitar needed. */
export function CapoView() {
  return (
    <Page className="min-h-[100dvh] pb-5">
      <Header back="/tools" backLabel="Back to tools" title="Capo math" />
      <div className="mt-3 flex flex-1 flex-col">
        <QuizWithIntro
          drill="capo"
          aside={
            <Tip lead="Why this matters.">
              Most Sundays someone plays with a capo. Knowing which shapes go with which fret lets you follow their chart and match their voicing.
            </Tip>
          }
        />
      </div>
    </Page>
  );
}
