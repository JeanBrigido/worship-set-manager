import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => React.createElement('a', { href, ...rest }, children),
}));

import { SundaySetCard } from '@/components/guitar/home/SundaySetCard';
import { SessionParts } from '@/components/guitar/home/SpineToday';
import { addLoopPass, emptySundayStore } from '@/lib/guitar/sunday/record';
import { buildSunday } from '@/lib/guitar/sunday/sunday';
import { NOW, plan, ref, song } from './fixtures';

(globalThis as { React?: typeof React }).React = React;
afterEach(cleanup);

describe('Today with a set', () => {
  it('lists the set’s songs with their lines, keys with flats, opening each song or adding a missing one', () => {
    const store = addLoopPass(emptySundayStore(), { songId: 'b', section: 'Chorus', bpm: 64, clean: true, at: NOW - 1000 });
    const set = buildSunday({
      sets: [plan([ref('Song a', 'v-a', 'D', 72), ref('Song b', 'v-b', 'Bb', 72), ref('Not here', 'v-x', 'G')])],
      library: [song('a'), song('b', { key: 'Bb', capo: 3 })],
      store,
      records: {},
      now: NOW,
      lengthsFor: (s) => s.chords.map(() => s.beatsPerBar),
      hasAtom: () => true,
    })!;
    render(<SundaySetCard set={set} />);
    expect(screen.getByRole('heading', { name: 'Sunday’s set' })).toBeTruthy();
    expect(screen.getByText('0 of 3 ready')).toBeTruthy();
    expect(screen.getByText('B♭. Chorus at 64 of 72 BPM')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Song b for Sunday' }).getAttribute('href')).toBe('/sunday/song?i=1');
    expect(screen.getByRole('link', { name: 'Add Not here to your songs' }).getAttribute('href')).toBe('/songs/new?title=Not%20here');
  });
  it('the session list takes a line under its title', () => {
    render(<SessionParts parts={[{ kind: 'loop', title: 'Loop: Song a', sub: 'Verse bars 1 to 4, up to 72', minutes: 8, atoms: [], phone: false, items: 1 }]} sub="From Sunday’s songs. 8 minutes on the guitar." />);
    expect(screen.getByText('From Sunday’s songs. 8 minutes on the guitar.')).toBeTruthy();
    expect(screen.getByText('8 min', { selector: 'span.text-\\[15px\\]' })).toBeTruthy();
  });
});
