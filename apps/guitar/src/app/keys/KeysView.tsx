'use client';

import { QuizWithIntro } from '@/components/guitar/quiz/QuizWithIntro';
import { Header, Page, Tip } from '@/components/guitar/ui';

/** Numbers in keys, on its own. No guitar needed. */
export function KeysView() {
  return (
    <Page className="min-h-[100dvh] pb-5">
      <Header back="/tools" backLabel="Back to tools" title="Numbers in keys" />
      <div className="mt-3 flex flex-1 flex-col">
        <QuizWithIntro
          drill="keys"
          aside={<Tip lead="Why this matters.">Charts are written in numbers. Turning a called number into a chord name, in any key, is the skill under every Sunday set.</Tip>}
        />
      </div>
    </Page>
  );
}
