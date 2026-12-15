import { describe, expect, it } from 'vitest';
import { checkSummary, courseLesson, levelLessons } from '@/lib/guitar/course/course';
import { clearLine, easedCheck, lastRunSpot } from '@/lib/guitar/course/stops';
import { boxNotes, buildRun, gradedCount, rootFret, runNeed, runWindow } from '@/lib/guitar/scaleRuns';
import { type NoteResult, gradeRun, inTime, noteText, slipSpot, spotText } from '@/lib/listen/runGrade';

const frets = (run: { string: number; fret: number }[]) => run.map((n) => `${n.string}:${n.fret}`);

describe('scale runs', () => {
  it('finds the 1 on the low E', () => {
    expect(rootFret('G')).toBe(3);
    expect(rootFret('D')).toBe(10);
    expect(rootFret('A')).toBe(5);
    expect(rootFret('E')).toBe(12);
    expect(rootFret('F')).toBe(1);
  });

  it('draws box 1 in G at frets 2 to 5, with the right numbers', () => {
    const box = boxNotes('G');
    expect(frets(box)).toEqual(['0:3', '0:5', '1:2', '1:5', '2:2', '2:5', '3:2', '3:4', '4:3', '4:5', '5:3', '5:5']);
    expect(box.map((n) => n.degree)).toEqual([1, 2, 3, 5, 6, 1, 2, 3, 5, 6, 1, 2]);
    expect(frets(boxNotes('G', 2))).toEqual(['0:5', '0:7', '1:5', '1:7', '2:5', '2:7', '3:4', '3:7', '4:5', '4:8', '5:5', '5:7']);
  });

  it('plays the box up and down: 23 notes, clears at 21', () => {
    const run = buildRun({ key: 'G', shape: 'box' });
    expect(run).toHaveLength(23);
    expect(run[0]).toMatchObject({ string: 0, fret: 3, degree: 1 });
    expect(run[22]).toMatchObject({ string: 0, fret: 3, degree: 1 });
    expect(runNeed([run])).toBe(21);
    expect(runWindow(run)).toEqual([1, 6]);
  });

  it('moves the same shape to D at fret 10', () => {
    const run = buildRun({ key: 'D', shape: 'box' });
    expect(run[0]).toMatchObject({ string: 0, fret: 10, degree: 1 });
    expect(new Set(run.map((n) => n.degree))).toEqual(new Set([1, 2, 3, 5, 6]));
  });

  it('starts and ends the 6m run on the 6, landing on the next downbeat', () => {
    const run = buildRun({ key: 'G', shape: 'six' });
    expect(run).toHaveLength(17);
    expect(run[0]).toMatchObject({ string: 2, fret: 2, degree: 6 });
    expect(run[16]).toMatchObject({ string: 2, fret: 2, degree: 6 });
    // Note 17 falls on beat 1 of bar 5: the 6m again.
    expect(16 % 4).toBe(0);
  });

  it('connects two boxes with one slide the app doesn’t grade', () => {
    const run = buildRun({ key: 'G', shape: 'two' });
    const slides = run.filter((n) => n.slide);
    expect(slides).toEqual([expect.objectContaining({ string: 3, fret: 7 })]);
    expect(run[run.indexOf(slides[0]!) - 1]).toMatchObject({ string: 3, fret: 4 });
    expect(gradedCount(run)).toBe(24);
    expect(run.at(-1)).toMatchObject({ string: 0, fret: 3, degree: 1 });
  });

  it('cuts a segment for the fix round', () => {
    expect(buildRun({ key: 'G', shape: 'box', segment: [6, 10] })).toHaveLength(5);
  });
});

describe('grading a run', () => {
  const run = buildRun({ key: 'G', shape: 'box' }).slice(0, 4);
  const beat = 60 / 70;
  const due = run.map((_, i) => 10 + i * beat);
  const pick = (i: number, offMs: number, midi = run[i]!.midi) => ({ midi, hz: 0, cents: 0, time: due[i]! + offMs / 1000 });

  it('marks in time, late, wrong and missed', () => {
    const res = gradeRun({ notes: run, due, beatLen: beat, latency: 0, heard: [pick(0, 20), pick(1, 150), pick(2, -10, run[2]!.midi + 1)] });
    expect(res.map((r) => r.mark)).toEqual(['ok', 'late', 'wrong', 'missed']);
    expect(res[2]!.heardMidi).toBe(run[2]!.midi + 1);
    expect(inTime(res)).toBe(1);
  });

  it('allows for the mic delay and an octave jump in the pitch tracker', () => {
    const heard = run.map((_, i) => pick(i, 60, run[i]!.midi + (i === 1 ? 12 : 0)));
    expect(gradeRun({ notes: run, due, beatLen: beat, latency: 0.06, heard }).map((r) => r.mark)).toEqual(['ok', 'ok', 'ok', 'ok']);
  });

  it('uses each pick once', () => {
    const res = gradeRun({ notes: run, due, beatLen: beat, latency: 0, heard: [pick(0, 0)] });
    expect(res.filter((r) => r.mark === 'ok')).toHaveLength(1);
  });

  it('finds the spot that slipped most, up and down', () => {
    const full = buildRun({ key: 'G', shape: 'box' });
    const res: NoteResult[] = full.map(() => ({ mark: 'ok', offsetMs: 0, heardMidi: null }));
    // The first note on the B string going up, and the last G string note coming down.
    res[8] = { mark: 'late', offsetMs: 140, heardMidi: null };
    res[15] = { mark: 'missed', offsetMs: null, heardMidi: null };
    const spot = slipSpot(full, res)!;
    expect(spot.where).toBe('the jump between the G and B strings');
    expect(spot.slips).toBe(2);
    expect([spot.from, spot.to]).toEqual([6, 17]);
    expect(spotText(spot)).toBe('The jump between the G and B strings slipped twice.');
    expect(slipSpot(full, full.map(() => ({ mark: 'ok', offsetMs: 0, heardMidi: null })))).toBeNull();
  });

  it('says what it heard in plain words', () => {
    const b = buildRun({ key: 'G', shape: 'box' })[9]!;
    expect(noteText(b, { mark: 'ok', offsetMs: 0, heardMidi: null })).toBe('The 6 on the B string. Right on the beat.');
  });
});

describe('run stops', () => {
  const check = courseLesson('box-move')!.check;

  it('puts four scale stops at the start of Level 5, keeping the old id first', () => {
    expect(levelLessons(5).map((l) => l.id)).toEqual(['scale-box', 'box-move', 'box-six', 'box-two', 'answer-fills', 'space', 'level-5']);
    expect(checkSummary(check)).toBe('42 of 46 notes in time at 70 bpm');
    expect(clearLine(courseLesson('scale-box')!.check)).toBe('21 of 23 notes in time at 70 bpm, heard by the app. Two slips a run are fine.');
  });

  it('warms up on one slower run, without the find-the-1 question', () => {
    const eased = easedCheck(check)!;
    expect(eased.kind).toBe('run');
    expect(eased.bpm).toBe(62);
    expect(eased.kind === 'run' && eased.runs).toEqual([{ key: 'D', shape: 'box', findRoot: false }]);
  });

  it('fixes the spot from the latest go only if it slipped', () => {
    const spot = { run: 1, from: 6, to: 17, where: 'the jump between the G and B strings' };
    expect(lastRunSpot([{ at: 1, score: 40, of: 46, need: 42, clean: false, spot }])).toEqual(spot);
    expect(lastRunSpot([{ at: 1, score: 40, of: 46, need: 42, clean: false, spot }, { at: 2, score: 44, of: 46, need: 42, clean: true }])).toBeNull();
    expect(lastRunSpot([])).toBeNull();
  });
});
