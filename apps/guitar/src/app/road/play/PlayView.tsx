'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { Ring } from '@/components/guitar/roads/parts';
import { type GoResult, GoStrip, NoteStrip, SkillPlayer } from '@/components/guitar/roads/SkillPlayer';
import { StrokeChart, strokeCallout } from '@/components/guitar/roads/StrokeChart';
import { StrumLane } from '@/components/guitar/roads/StrumLane';
import type { StrokeBeat, StrokeSummary } from '@/lib/listen/written';
import { TabView } from '@/components/guitar/roads/TabView';
import { BackLink, Page } from '@/components/guitar/ui';
import { CELLULOID } from '@/lib/guitar/pick';
import { type SkillState, reviewBpm, roadState } from '@/lib/guitar/roads/mastery';
import { roadById, skillById } from '@/lib/guitar/roads/roads';
import { useSkillTries } from '@/lib/guitar/roads/store';

const shortDate = (at: number) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const daysAgo = (at: number, now: number) => Math.max(1, Math.round((now - at) / 86_400_000));

/** Play a skill: the review screen when it's fading, the exercise, then how it went. */
export function PlayView() {
  const params = useSearchParams();
  const skill = skillById(params?.get('id') ?? '');
  const road = skill ? roadById(skill.road) : undefined;
  const tries = useSkillTries();
  const [now, setNow] = useState(0);
  useEffect(() => setNow(Date.now()), []);
  const [mode, setMode] = useState<'intro' | 'play' | 'result'>('intro');
  const [review, setReview] = useState(false);
  const [bpmOverride, setBpmOverride] = useState<number | null>(null);
  const [result, setResult] = useState<{ go: GoResult; before: SkillState } | null>(null);
  const [round, setRound] = useState(0);

  const state = useMemo(() => {
    if (!skill || !tries || !now) return null;
    return roadState(skill.road, tries, now).find((s) => s.skill.id === skill.id) ?? null;
  }, [skill, tries, now]);

  // A skill that isn't fading goes straight to the exercise.
  useEffect(() => {
    if (state && mode === 'intro' && !state.fading) setMode('play');
  }, [state, mode]);

  if (!skill || !road) {
    return (
      <Page className="pt-3">
        <BackLink href="/learn" label="Back to Learn" />
        <p className="mt-4 text-[17px]">
          That skill isn’t here. <Link href="/learn">See every road</Link>
        </p>
      </Page>
    );
  }
  if (!state) return <Page className="pt-3">{null}</Page>;

  const back = `/road?id=${road.id}`;
  const color = CELLULOID[road.color];
  const bpm = bpmOverride ?? (review ? reviewBpm(skill) : state.next);
  const shownBpm = mode === 'result' && result ? result.go.bpm : bpm;
  const header = (
    <div className="flex min-h-[52px] items-center justify-between gap-2">
      <BackLink href={back} label={`Back to ${road.title}`} />
      <h1 className="min-w-0 truncate font-display text-[20px] font-extrabold">{mode === 'intro' ? road.title : skill.title}</h1>
      <span className="flex h-[30px] flex-none items-center rounded-full bg-gtr-mint px-2.5 text-[12.5px] font-extrabold text-gtr-ink">
        {shownBpm}
      </span>
    </div>
  );

  // ---------------------------------------------------------------- fading
  if (mode === 'intro' && state.fading) {
    const last = state.lastClean ?? state.masteredAt!;
    return (
      <Page className="flex min-h-[100dvh] flex-col pb-8 pt-3">
        {header}
        <div className="mt-8 flex justify-center">
          <Ring value={state.progress} color={color} size={120} stroke={10}>
            <Pick size={54} fill={road.color} mark="check" />
          </Ring>
        </div>
        <p className="mt-3.5 text-center text-[14px] font-bold text-gtr-muted">Fading</p>
        <h2 className="mt-1 text-center font-display text-[30px] font-black leading-[1.05]">{skill.title}</h2>
        <p className="mt-2.5 text-center text-[15px] leading-normal text-gtr-text">
          Mastered {shortDate(state.masteredAt!)}, last played clean {daysAgo(last, now)} days ago. One clean go at {reviewBpm(skill)}{' '}
          brings it back to full.
        </p>
        <dl className="mt-5 rounded-[22px] bg-gtr-card px-3.5">
          <div className="flex min-h-[46px] items-center justify-between border-b border-gtr-rule text-[14.5px]">
            <dt>Best clean</dt>
            <dd className="m-0 font-bold">{state.best} bpm</dd>
          </div>
          <div className="flex min-h-[46px] items-center justify-between text-[14.5px]">
            <dt>Review starts at</dt>
            <dd className="m-0 font-bold">{reviewBpm(skill)} bpm</dd>
          </div>
        </dl>
        <div className="mt-auto pt-8">
          <button
            type="button"
            onClick={() => {
              setReview(true);
              setMode('play');
            }}
            className="gtr-press flex h-14 w-full items-center justify-center rounded-btn bg-gtr-ink font-display text-[18px] font-extrabold text-white"
          >
            Review, 2 min
          </button>
          <button
            type="button"
            onClick={() => setMode('play')}
            className="mt-1 block w-full py-2.5 text-center text-[14px] font-bold text-gtr-ink"
          >
            Play it at {state.next} instead
          </button>
        </div>
      </Page>
    );
  }

  // ---------------------------------------------------------------- result
  if (mode === 'result' && result) {
    const { go, before } = result;
    const ex = skill.exercise;
    const gain = Math.round((state.progress - before.progress) * 100);
    const slower = Math.max(skill.bpm.start, go.bpm - 2 * skill.bpm.step);
    const fewHeard = go.tab
      ? go.score * 2 < go.of
      : (go.strum?.hits ?? 0) * 2 < (ex.kind === 'strum' ? ex.slots.length * ex.chords.length : 1);
    const again = (b: number | null, r = review) => {
      setBpmOverride(b);
      setReview(r);
      setRound((n) => n + 1);
      setMode('play');
    };
    return (
      <Page className="flex min-h-[100dvh] flex-col pb-8 pt-3">
        {header}
        <div className="mt-1.5 text-center" role="status">
          <p className="font-display text-[44px] font-black leading-none">
            {go.score} of {go.of}
          </p>
          <p className="mt-1.5 text-[14px] text-gtr-muted">
            {ex.kind === 'tab' ? (go.written ? 'right and in time' : 'in time') : 'goes clean'}, at {go.bpm} bpm.{' '}
            {go.clean
              ? state.status === 'mastered' && before.status !== 'mastered'
                ? 'Clean at the target: mastered.'
                : review
                  ? 'Clean: back to full.'
                  : 'Clean.'
              : `Clean needs ${go.need}.`}
          </p>
        </div>
        <div className="mt-3 rounded-[24px] bg-gtr-card px-2.5 pb-2 pt-3">
          {ex.kind === 'tab' ? (
            <TabView
              ex={ex}
              results={go.tab ?? []}
              written={go.written?.results ?? null}
              spot={go.spotRange}
              label={`${skill.title}: how each note went`}
            />
          ) : (
            <StrumLane ex={ex} marks={worstGo(go)} label={`${skill.title}: the go that slipped most`} />
          )}
        </div>
        {go.written ? (
          <WrittenLegend />
        ) : ex.kind === 'tab' ? (
          <NoteStrip ex={ex} results={go.tab ?? []} />
        ) : (
          <GoStrip ex={ex} grade={go.strum} />
        )}
        {go.written?.strokes ? <Strokes {...go.written.strokes} /> : null}
        {go.writtenNote ? <p className="mt-2 text-[13px] leading-snug text-gtr-muted">{go.writtenNote}</p> : null}
        {fewHeard ? (
          <p className="mt-3 rounded-[22px] bg-gtr-tint px-3.5 py-3 text-[14.5px] leading-normal">
            <strong>The app heard very little.</strong> If you played it all, put the phone closer to the guitar, or use headphones so the
            click doesn’t cover you.
          </p>
        ) : go.written?.spot || go.spot ? (
          <div className="mt-3 rounded-[22px] bg-gtr-card p-3.5 shadow-[inset_0_0_0_2px_#E0942F]">
            <p className="font-display text-[18px] font-extrabold leading-tight">{go.written?.spot?.title ?? go.spot}</p>
            <p className="mt-1 text-[14px] leading-normal text-gtr-text">
              {go.written?.spot ? `${go.written.spot.text} ` : ''}Slow it down until that spot is easy, then come back up.
            </p>
            {slower < go.bpm ? (
              <button
                type="button"
                onClick={() => again(slower, false)}
                className="gtr-press mt-2.5 flex h-11 w-full items-center justify-center rounded-[14px] bg-gtr-ink text-[14.5px] font-extrabold text-white"
              >
                Play it at {slower}
              </button>
            ) : null}
          </div>
        ) : ex.kind === 'strum' && go.strum?.accents !== null && go.strum ? (
          <p className="mt-3 rounded-[22px] bg-gtr-card px-3.5 py-3 text-[14.5px] leading-normal">
            {go.strum.accents
              ? 'The accents came through louder. That’s the feel.'
              : 'The accents didn’t stand out. Lean into the big arrows.'}
          </p>
        ) : null}
        <div className="mt-3 flex items-center gap-3 rounded-[22px] bg-gtr-card px-3.5 py-3">
          <Pick
            size={30}
            fill={state.status === 'mastered' ? road.color : 'card'}
            mark={state.status === 'mastered' ? 'check' : undefined}
          />
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] font-extrabold">{skill.title}</span>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-gtr-lining">
              <span
                className="gtr-meter-in block h-full rounded-full"
                style={{ width: `${Math.round(state.progress * 100)}%`, background: color }}
              />
            </span>
          </span>
          {gain > 0 ? <span className="text-[13px] font-extrabold text-[#1F8A72]">+{gain}%</span> : null}
        </div>
        <div className="mt-auto pt-6">
          <button
            type="button"
            onClick={() => again(null, false)}
            className="gtr-press flex h-14 w-full items-center justify-center rounded-btn bg-gtr-ink font-display text-[18px] font-extrabold text-white"
          >
            {go.clean && state.next > go.bpm ? `Next rung: ${state.next} bpm` : 'Go again'}
          </button>
          {go.written?.takeId ? (
            <Link href={`/road/take?id=${go.written.takeId}`} className="mt-1 block py-2.5 text-center text-[14px] font-bold text-gtr-ink">
              Hear your take
            </Link>
          ) : null}
          <Link href={back} className="mt-1 block py-2.5 text-center text-[14px] font-bold text-gtr-ink">
            Back to the road
          </Link>
        </div>
      </Page>
    );
  }

  // ---------------------------------------------------------------- play
  return (
    <Page className="pb-10 pt-3">
      {header}
      <SkillPlayer
        key={`${round}-${bpm}`}
        skill={skill}
        bpm={bpm}
        review={review}
        onDone={(go) => {
          setResult({ go, before: state });
          setMode('result');
        }}
      />
    </Page>
  );
}

/** For the result: the go of the pattern with the most slips. */
function worstGo(go: GoResult) {
  const goes = go.strum?.goes ?? [];
  let worst = goes[0] ?? [];
  for (const g of goes) if (g.filter((m) => m !== 'ok').length > worst.filter((m) => m !== 'ok').length) worst = g;
  return worst;
}

/** What the colors on the "What you played" staff mean. */
export function WrittenLegend() {
  const items: Array<[string, string]> = [
    ['bg-[#DDF3EC] ring-[1.5px] ring-inset ring-[#1F6E5C]', 'Right'],
    ['bg-gtr-tint ring-[1.5px] ring-inset ring-gtr-amber', 'Early or late'],
    ['bg-gtr-cherry', 'Another note'],
    ['ring-[1.5px] ring-inset ring-gtr-faint', 'Not heard'],
  ];
  return (
    <div className="mt-2 flex flex-wrap justify-center gap-x-3.5 gap-y-1 text-[12.5px] text-gtr-muted" aria-hidden="true">
      {items.map(([cls, text]) => (
        <span key={text} className="flex items-center gap-1.5">
          <span className={`h-[11px] w-[11px] rounded-[3px] ${cls}`} />
          {text}
        </span>
      ))}
    </div>
  );
}

/** Tremolo strokes, counted: two numbers, a bar per beat, and where they thinned out. */
function Strokes({ beats, summary }: { beats: StrokeBeat[]; summary: StrokeSummary }) {
  const call = strokeCallout(summary, beats);
  return (
    <>
      <div className="mt-3 flex gap-2.5">
        <div className="flex-1 rounded-[20px] bg-gtr-card px-3.5 py-3">
          <span className="block text-[12.5px] text-gtr-muted">Strokes a beat</span>
          <span className="font-display text-[30px] font-black">{summary.perBeat}</span>
        </div>
        <div className="flex-1 rounded-[20px] bg-gtr-card px-3.5 py-3">
          <span className="block text-[12.5px] text-gtr-muted">Beats steady</span>
          <span className="font-display text-[30px] font-black">
            {summary.steady} of {summary.of}
          </span>
        </div>
      </div>
      <div className="mt-3 rounded-[22px] bg-gtr-card px-3 pb-2 pt-3">
        <p className="text-[15px] font-extrabold">Strokes on each beat</p>
        <div className="mt-1.5">
          <StrokeChart beats={beats} summary={summary} />
        </div>
      </div>
      {call ? (
        <div className="mt-3 rounded-[22px] bg-gtr-card p-3.5 shadow-[inset_0_0_0_2px_#E0942F]">
          <p className="font-display text-[18px] font-extrabold leading-tight">{call.title}</p>
          <p className="mt-1 text-[14px] leading-normal text-gtr-text">{call.text}</p>
        </div>
      ) : null}
      <p className="mt-2 text-[13px] leading-snug text-gtr-muted">Strokes are new to the app, so they don’t count against clean yet.</p>
    </>
  );
}
