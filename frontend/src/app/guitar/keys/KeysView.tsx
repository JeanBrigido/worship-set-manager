'use client';

import { QuizWithIntro } from '@/components/guitar/quiz/QuizWithIntro';
import { BackLink, Page, Tip } from '@/components/guitar/ui';

/** Numbers in keys, on its own. No guitar needed. */
export function KeysView() {
  return (
    <Page className="pb-10 pt-5">
      <div className="flex items-center justify-between">
        <BackLink href="/guitar/tools" label="Back to tools" />
        <span className="text-[15px] font-bold">Numbers in keys</span>
        <span className="w-11" />
      </div>
      <div className="mt-3">
        <QuizWithIntro drill="keys" />
      </div>
      <div className="mt-8">
        <Tip lead="Why this matters.">Charts are written in numbers. Turning a called number into a chord name, in any key, is the skill under every Sunday set.</Tip>
      </div>
    </Page>
  );
}
