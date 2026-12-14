import { describe, expect, it } from 'vitest';
import { RUNG, START_BPM, TEMPO_CHANGES, changeName, ladder, nextRung, pickClimb, tempoResults, weekStart, weeklyBest } from '@/lib/guitar/practice/tempo';
import { DEFAULT_REMINDER, addDays, daysPracticed, goalLine, reminderHref, reminderIcs, reminderText, weekDays, weekSummary } from '@/lib/guitar/practice/week';
import type { PracticeEntry } from '@/lib/guitar/types';

let n = 0;
function entry(kind: PracticeEntry['kind'], startedAt: Date, seconds: number, details: Record<string, unknown> = {}): PracticeEntry {
  n++;
  const at = startedAt.toISOString();
  return { id: `e${n}`, kind, startedAt: at, seconds, details, clientUpdatedAt: at, deletedAt: null, dirty: 0 };
}
const climb = (at: Date, change: string, bpm: number, clean: boolean) => entry('looper', at, 60, { tempo: { change, bpm, clean } });

// Sunday 13 Dec 2026, 8 pm local. The week runs Monday 7 to Sunday 13.
const now = new Date(2026, 11, 13, 20, 0);
const day = (d: number, h = 19) => new Date(2026, 11, d, h, 0);

describe('tempo ladder', () => {
  it('names changes by their chords', () => {
    expect(TEMPO_CHANGES.map(changeName).slice(0, 3)).toEqual(['G to C', 'G to D', 'G to Em']);
    expect(new Set(TEMPO_CHANGES.map((c) => c.id)).size).toBe(TEMPO_CHANGES.length);
  });

  it('reads climbs from tool entries and session steps', () => {
    const entries = [
      climb(day(8), 'G-C', 64, true),
      entry('session', day(9), 900, { steps: [{ kind: 'tempo', change: 'G-C', bpm: 68, clean: false }, { kind: 'looper', seconds: 300 }] }),
      climb(day(10), 'nope', 64, true),
    ];
    const r = tempoResults(entries);
    expect(r.map((x) => [x.change, x.bpm, x.clean])).toEqual([
      ['G-C', 64, true],
      ['G-C', 68, false],
    ]);
  });

  it('climbs a rung only on a clean minute', () => {
    const rows = ladder(tempoResults([climb(day(7), 'G-C', 60, true), climb(day(8), 'G-C', 64, true), climb(day(9), 'G-C', 68, false)]));
    const gc = rows.find((r) => r.change.id === 'G-C')!;
    expect(gc).toMatchObject({ best: 64, next: 64 + RUNG, first: 60, attempts: 3 });
    expect(rows.find((r) => r.change.id === 'G-D')).toMatchObject({ best: null, next: START_BPM, attempts: 0 });
    expect(nextRung(158)).toBe(160);
    expect(nextRung(160)).toBe(160);
  });

  it('picks a new change first, then the one tried longest ago', () => {
    expect(pickClimb(ladder([])).change.id).toBe('G-C');
    const rows = ladder(tempoResults([climb(day(7), 'G-C', 60, true)]));
    expect(pickClimb(rows).change.id).toBe('G-D');
    const two = ladder(tempoResults([climb(day(7), 'G-C', 60, true), climb(day(8), 'G-D', 60, true), climb(day(9), 'G-Em', 60, true)]));
    // A change never tried counts as the longest ago, so the next new one goes first.
    expect(pickClimb(two).change.id).toBe('Em-C');
    const all = ladder(tempoResults(TEMPO_CHANGES.map((c, i) => climb(day(1 + i), c.id, 60, true))));
    expect(pickClimb(all).change.id).toBe('G-C');
  });

  it('starts weeks on Monday', () => {
    expect(weekStart(now).getDate()).toBe(7);
    expect(weekStart(new Date(2026, 11, 7, 0, 0)).getDate()).toBe(7);
    expect(weekStart(new Date(2026, 11, 6, 23, 0)).getDate()).toBe(30);
  });

  it('charts the best clean tempo week by week, carrying it through quiet weeks', () => {
    const r = tempoResults([climb(new Date(2026, 10, 17), 'G-C', 60, true), climb(new Date(2026, 10, 18), 'G-C', 64, true), climb(day(8), 'G-C', 72, true), climb(day(9), 'G-C', 76, false)]);
    const points = weeklyBest(r, 'G-C', now);
    expect(points.map((p) => p.bpm)).toEqual([64, 64, 64, 72]);
    expect(points[0]!.week.getDate()).toBe(16);
    expect(weeklyBest(r, 'G-D', now)).toEqual([]);
    expect(weeklyBest(r, 'G-C', now, 2)).toHaveLength(2);
  });
});

describe('practice week', () => {
  it('counts a day once it has five minutes', () => {
    const entries = [entry('looper', day(7), 200), entry('ear', day(7, 21), 120), entry('looper', day(8), 240), entry('session', day(10), 900), entry('session', day(13, 8), 600)];
    const days = weekDays(entries, now);
    // Tuesday's 4 minutes don't count.
    expect(days.map((d) => d.state)).toEqual(['done', 'missed', 'missed', 'done', 'missed', 'missed', 'done']);
    expect(daysPracticed(entries, weekStart(now), addDays(weekStart(now), 7))).toBe(3);
    const wed = weekDays([], new Date(2026, 11, 9, 12));
    expect(wed.map((d) => d.state)).toEqual(['missed', 'missed', 'today', 'later', 'later', 'later', 'later']);
  });

  it('says how the goal stands', () => {
    expect(goalLine(1, 4)).toBe('3 more by Sunday');
    expect(goalLine(4, 4)).toBe('Goal met');
    expect(goalLine(5, 4)).toBe('Goal met, plus 1');
  });

  it('sums up a week: days, time, checks passed and changes that got faster', () => {
    const entries = [
      climb(new Date(2026, 10, 30), 'G-C', 64, true),
      entry('lesson', day(8), 600, { course: 'four-chords', title: 'The four chords' }),
      entry('session', day(9), 1200, { steps: [{ kind: 'tempo', change: 'G-C', bpm: 72, clean: true }] }),
      climb(day(10), 'G-D', 60, true),
      climb(day(11), 'G-D', 64, true),
    ];
    const s = weekSummary(entries, tempoResults(entries), weekStart(now));
    expect(s.days).toBe(2);
    expect(s.seconds).toBe(600 + 1200 + 60 + 60);
    expect(s.passed).toEqual(['The four chords: 1, 4, 5 and 6m']);
    expect(s.faster).toEqual([
      { name: 'G to C', from: 64, to: 72 },
      { name: 'G to D', from: 60, to: 64 },
    ]);
  });

  it('points at the slowest change when one lags behind', () => {
    const entries = [climb(day(8), 'G-C', 92, true), climb(day(9), 'D-A', 64, true)];
    expect(weekSummary(entries, tempoResults(entries), weekStart(now)).focus).toContain('D to A is your slowest change, at 64 bpm');
  });
});

describe('practice reminder', () => {
  it('describes and links the reminder', () => {
    expect(reminderText(DEFAULT_REMINDER)).toBe('7:30 pm, Monday to Saturday');
    expect(reminderText({ time: '06:05', days: [true, false, true, false, true, false, false] })).toBe('6:05 am, Monday, Wednesday and Friday');
    expect(reminderText({ time: '12:00', days: Array(7).fill(true) })).toBe('12:00 pm, every day');
    expect(reminderHref(DEFAULT_REMINDER)).toBe('/api/guitar/reminder?time=19%3A30&days=MO,TU,WE,TH,FR,SA');
  });

  it('builds a repeating calendar event with an alert', () => {
    const ics = reminderIcs('19:30', ['MO', 'WE', 'XX'], 'https://sab-worship.com/guitar');
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('DTSTART:20260105T193000');
    expect(lines).toContain('DTEND:20260105T195000');
    expect(lines).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,WE');
    expect(lines).toContain('BEGIN:VALARM');
    expect(lines.filter((l) => l.startsWith('BEGIN:')).length).toBe(lines.filter((l) => l.startsWith('END:')).length);
    // Late times stay on the same day.
    expect(reminderIcs('23:50', ['SU'], 'x').split('\r\n')).toContain('DTEND:20260105T235900');
    expect(reminderIcs('nonsense', [], 'x').split('\r\n')).toContain('DTSTART:20260105T193000');
  });
});
