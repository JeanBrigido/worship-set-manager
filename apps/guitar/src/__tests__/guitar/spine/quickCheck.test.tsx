import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/guitar/audio/engine', () => ({ playSequence: vi.fn(async () => 1), stopAllSound: vi.fn() }));

import { QuickCheck } from '@/components/guitar/spine/session/QuickCheck';
import { atomById } from '@/lib/guitar/spine/atoms';
import { generate, mulberry32 } from '@/lib/guitar/spine/templates';

(globalThis as { React?: typeof React }).React = React;

afterEach(cleanup);

const capo = atomById('capo-math')!;
const q = generate(capo, 1, { rng: mulberry32(2), params: { form: 'f', key: 'Bb', shape: 'G' } });

function show(results: boolean[], at = results.length + 1) {
  const onTeach = vi.fn();
  const onNext = vi.fn();
  render(
    <QuickCheck
      atom={capo}
      question={q}
      at={at}
      of={3}
      results={results}
      part={3}
      parts={5}
      label="From Sunday’s set: Cuán grande es Él"
      guitar={false}
      onAnswer={vi.fn()}
      onNext={onNext}
      onTeach={onTeach}
      onBack={vi.fn()}
    />,
  );
  return { onTeach, onNext };
}

describe('QuickCheck', () => {
  it('shows the check, the question in a card and Teach me first', () => {
    const { onTeach } = show([true]);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Already know this?');
    expect(screen.getByText('New: Capo for any key')).toBeTruthy();
    expect(screen.getByText('Part 3 of 5')).toBeTruthy();
    expect(screen.getByText('Question 2 of 3')).toBeTruthy();
    expect(screen.getByText('From Sunday’s set: Cuán grande es Él')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Teach me first' }));
    expect(onTeach).toHaveBeenCalled();
  });

  it.each([
    ['a miss starts the lesson', false, 'Start the lesson'],
    ['a right answer moves to the next question', true, 'Next question'],
  ])('%s', (_, right, label) => {
    function Live() {
      const [results, setResults] = React.useState<boolean[]>([]);
      return (
        <QuickCheck
          atom={capo}
          question={q}
          at={1}
          of={3}
          results={results}
          part={1}
          parts={1}
          guitar={false}
          onAnswer={(r) => setResults((x) => [...x, r.correct])}
          onNext={vi.fn()}
          onTeach={vi.fn()}
          onBack={vi.fn()}
        />
      );
    }
    render(<Live />);
    const answer = q.kind === 'choice' ? q.choices.find((c) => (c.value === q.answer) === right)! : null;
    fireEvent.click(screen.getByRole('radio', { name: answer!.label }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Check`) }));
    expect(screen.getByRole('button', { name: label })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Teach me first' })).toBeNull();
  });
});
