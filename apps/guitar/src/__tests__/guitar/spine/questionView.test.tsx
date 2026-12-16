import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/guitar/audio/earSounds', () => ({ playFind1: vi.fn(async () => 1), playChordRound: vi.fn(async () => 1) }));
vi.mock('@/lib/guitar/audio/engine', () => ({
  playSequence: vi.fn(async () => 1),
  stopAllSound: vi.fn(),
  LoopPlayer: class {
    playing = false;
    onSchedule = null;
    update() {}
    async start() {}
    stop() {}
  },
}));

import { MissView } from '@/components/guitar/spine/question/MissView';
import { QuestionHeader } from '@/components/guitar/spine/question/QuestionHeader';
import { type AnswerResult, QuestionView, sentenceCase } from '@/components/guitar/spine/question/QuestionView';
import { ATOMS, atomById } from '@/lib/guitar/spine/atoms';
import { generate, hasTemplates, mulberry32 } from '@/lib/guitar/spine/templates';
import type { Question, Rung } from '@/lib/guitar/spine/types';

// The app compiles JSX with Next; vitest here uses the classic transform, so React must be in scope everywhere.
(globalThis as { React?: typeof React }).React = React;

afterEach(cleanup);

/** Every template family, on every rung it lists, renders without throwing (no guitar, so no mic). */
function sample(): Question[] {
  const out: Question[] = [];
  for (const atom of ATOMS) {
    if (!hasTemplates(atom.id)) continue;
    for (const rung of atom.rungs) out.push(generate(atom, rung as Rung, { rng: mulberry32(7) }));
  }
  return out;
}

describe('QuestionView', () => {
  it('renders every kind of question the templates make', () => {
    const qs = sample();
    expect(qs.length).toBeGreaterThan(50);
    for (const q of qs) {
      render(<QuestionView question={q} onAnswer={() => {}} guitar={false} />);
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(sentenceCase(q.prompt));
      cleanup();
    }
  });

  it('answers a choice question once, on Check', () => {
    const atom = atomById('numbers-g-d')!;
    let q: Question | null = null;
    for (let seed = 1; seed < 200 && !q; seed++) {
      const x = generate(atom, 1, { rng: mulberry32(seed) });
      if (x.kind === 'choice') q = x;
    }
    expect(q).not.toBeNull();
    const choice = q as Extract<Question, { kind: 'choice' }>;
    const got: AnswerResult[] = [];
    render(<QuestionView question={choice} onAnswer={(r) => got.push(r)} guitar={false} />);
    const check = screen.getByRole('button', { name: /check/i });
    expect((check as HTMLButtonElement).disabled).toBe(true);
    const right = choice.choices.find((c) => c.value === choice.answer)!;
    fireEvent.click(screen.getAllByRole('radio').find((el) => el.getAttribute('aria-label') === right.label || el.textContent === right.label)!);
    fireEvent.click(screen.getByRole('button', { name: /check/i }));
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ correct: true, picked: choice.answer });
  });

  it('answers a wheel question with the picked label', () => {
    const atom = atomById('numbers-g-d')!;
    const q = generate(atom, 2, { rng: mulberry32(3) });
    expect(q.kind).toBe('wheel');
    const got: AnswerResult[] = [];
    const onNext = vi.fn();
    render(<QuestionView question={q} onAnswer={(r) => got.push(r)} guitar={false} onNext={onNext} />);
    const w = q as Extract<Question, { kind: 'wheel' }>;
    const radios = screen.getAllByRole('radio');
    fireEvent.click(radios[w.answer.pc]!);
    if (w.quality && w.answer.quality === 'min') fireEvent.click(screen.getByRole('button', { name: 'Minor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(got).toHaveLength(1);
    expect(got[0]!.correct).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onNext).toHaveBeenCalled();
  });

  it('draws the marked string for "Name this open string" and "Which string is this?", without the string letters', () => {
    const atom = atomById('string-names')!;
    let seen = 0;
    for (const rung of [1, 2] as Rung[]) {
      for (let seed = 1; seed <= 12; seed++) {
        const q = generate(atom, rung, { rng: mulberry32(seed) });
        if (!q.show?.length) continue;
        expect(q.hideNames, q.id).toBe(true);
        seen++;
        const { container } = render(<QuestionView question={q} onAnswer={() => {}} guitar={false} />);
        const neck = container.querySelector('svg[role="group"]');
        expect(neck, q.id).toBeTruthy();
        expect(neck!.getAttribute('aria-label')).not.toMatch(/\bE\b|\bA\b|\bD\b|\bG\b|\bB\b/);
        expect(Array.from(neck!.querySelectorAll('text')).map((t) => t.textContent)).not.toContain('E');
        cleanup();
      }
    }
    expect(seen).toBeGreaterThan(10);
  });

  it('draws the neck for every question that points at a spot', () => {
    for (const atom of ATOMS.filter((a) => hasTemplates(a.id))) {
      for (const rung of atom.rungs) {
        const q = generate(atom, rung, { rng: mulberry32(3) });
        if (!q.show?.length || (q.kind !== 'choice' && q.kind !== 'wheel')) continue;
        const { container } = render(<QuestionView question={q} onAnswer={() => {}} guitar={false} />);
        expect(container.querySelector('svg[role="group"]'), q.id).toBeTruthy();
        cleanup();
      }
    }
  });

  it('mounts the mic and loop checks on a guitar day without opening anything', () => {
    for (const q of sample().filter((x) => x.kind === 'play' || x.kind === 'song')) {
      render(<QuestionView question={q} onAnswer={() => {}} guitar />);
      expect(screen.getAllByRole('button', { name: /skip/i }).length).toBeGreaterThan(0);
      cleanup();
    }
  });

  it('skips a play question on a no-guitar day', () => {
    const q = sample().find((x) => x.kind === 'play')!;
    const got: AnswerResult[] = [];
    render(<QuestionView question={q} onAnswer={(r) => got.push(r)} guitar={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(got[0]).toMatchObject({ correct: false, ms: 0, picked: 'skipped' });
  });
});

describe('MissView and the header', () => {
  it('renders a miss with the walk strip, trick and next list', () => {
    const atom = atomById('numbers-g-d')!;
    const q = generate(atom, 2, { rng: mulberry32(3) });
    const onContinue = vi.fn();
    render(
      <MissView
        question={q}
        result={{ correct: false, ms: 2000, picked: 'B', pickedLabel: 'B' }}
        next={[{ label: 'Next: the same question with choices', sub: 'One step easier', state: 'practicing' }]}
        note="Mixing these up is common."
        onContinue={onContinue}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Not quite' })).toBeTruthy();
    expect(screen.getByText('You picked B.')).toBeTruthy();
    expect(screen.getByText(atom.trick)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try an easier one' }));
    expect(onContinue).toHaveBeenCalled();
  });

  it('shows the part, time left and progress', () => {
    const onClose = vi.fn();
    render(<QuestionHeader partLabel="Mixed practice, 7 of 18" minutesLeft={12} progress={6 / 18} onClose={onClose} rung={1} heading="Hi" />);
    expect(screen.getByText('12 min left')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('33');
    expect(screen.getByRole('img', { name: 'Step 1 of 7: recognize' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Stop practice' }));
    expect(onClose).toHaveBeenCalled();
  });
});
