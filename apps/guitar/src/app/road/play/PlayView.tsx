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
import { Header, ListCard, Missing, Page, PillButton, PrimaryButton, SecondaryButton, SecondaryLink, StatTile, Tip } from '@/components/guitar/ui';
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
    return <Missing back="/learn" backLabel="Back to Path" title="That skill isn’t here" body="It may have moved, or the link is old." action={{ href: '/learn', label: 'See every road' }} />;
  }
  if (!state) return <Page className="pt-3">{null}</Page>;

  const back = `/road?id=${road.id}`;
  const color = CELLULOID[road.color];
  const bpm = bpmOverride ?? (review ? reviewBpm(skill) : state.next);
  const header = <Header back={back} backLabel={`Back to ${road.title}`} title={mode === 'intro' ? road.title : skill.title} />;

  // ---------------------------------------------------------------- fading
  if (mode === 'intro' && state.fading) {
    const last = state.lastClean ?? state.masteredAt!;
    return (
      <Page className="min-h-[100dvh] pb-5">
        {header}
        <div className="mt-8 flex justify-center">
          <Ring value={state.progress} color={color} size={120} stroke={10}>
            <Pick size={54} fill={road.color} mark="check" />
          </Ring>
        </div>
        <p className="mt-4 text-center text-[13px] text-gtr-muted">Fading</p>
        <h2 className="mt-1 text-center font-display text-[30px] font-extrabold leading-[1.1]">{skill.title}</h2>
        <p className="mt-2 text-center text-[15px] leading-normal text-gtr-text">
          Mastered {shortDate(state.masteredAt!)}, last played clean {daysAgo(last, now)} days ago. One clean go at {reviewBpm(skill)}{' '}
          brings it back to full.
        </p>
        <ListCard className="mt-6">
          <dl>
            <div className="flex min-h-[56px] items-center justify-between gap-3 border-b border-gtr-rule px-4 text-[15px]">
              <dt className="text-gtr-text">Best clean</dt>
              <dd className="m-0 font-semibold tabular-nums">{state.best} bpm</dd>
            </div>
            <div className="flex min-h-[56px] items-center justify-between gap-3 px-4 text-[15px]">
              <dt className="text-gtr-text">Review starts at</dt>
              <dd className="m-0 font-semibold tabular-nums">{reviewBpm(skill)} bpm</dd>
            </div>
          </dl>
        </ListCard>
        <div className="mt-auto flex flex-col gap-3 pt-8">
          <SecondaryButton onClick={() => setMode('play')}>Play it at {state.next} instead</SecondaryButton>
          <PrimaryButton
            onClick={() => {
              setReview(true);
              setMode('play');
            }}
          >
            Review, 2 min
          </PrimaryButton>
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
      <Page className="min-h-[100dvh] pb-5">
        {header}
        <div className="mt-3 flex items-center gap-3" role="status">
          {go.clean ? <Pick size={40} fill="mint" mark="check" className="gtr-flick" /> : <Pick size={40} fill="amber" tilt="right" />}
          <div className="min-w-0">
            <p className="font-display text-[44px] font-extrabold leading-none tabular-nums">
              {go.score} of {go.of}
            </p>
          </div>
        </div>
        <p className="mt-2 text-[15px] leading-normal text-gtr-text">
          {ex.kind === 'tab' ? (go.written ? 'right and in time' : 'in time') : 'goes clean'}, at {go.bpm} bpm.{' '}
          {go.clean
            ? state.status === 'mastered' && before.status !== 'mastered'
              ? 'Clean at the target: mastered.'
              : review
                ? 'Clean: back to full.'
                : 'Clean.'
            : `Clean needs ${go.need}.`}
        </p>
        <div className="mt-3 rounded-tile bg-gtr-card px-2 pb-2 pt-3">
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
        {go.writtenNote ? <p className="mt-2 text-[13px] leading-[1.35] text-gtr-muted">{go.writtenNote}</p> : null}
        {fewHeard ? (
          <Tip lead="The app heard very little." className="mt-3">
            If you played it all, put the phone closer to the guitar, or use headphones so the click doesn’t cover you.
          </Tip>
        ) : go.written?.spot || go.spot ? (
          <div className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3">
            <p className="font-display text-[22px] font-extrabold leading-[1.15]">{go.written?.spot?.title ?? go.spot}</p>
            <p className="mt-1 text-[15px] leading-normal text-gtr-text">
              {go.written?.spot ? `${go.written.spot.text} ` : ''}Slow it down until that spot is easy, then come back up.
            </p>
            {slower < go.bpm ? (
              <PillButton onClick={() => again(slower, false)} className="mt-3 gap-2">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M7 4l13 8-13 8z" />
                </svg>
                Play it at {slower}
              </PillButton>
            ) : null}
          </div>
        ) : ex.kind === 'strum' && go.strum?.accents !== null && go.strum ? (
          <p className="mt-3 rounded-tile bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text">
            {go.strum.accents
              ? 'The accents came through louder. That’s the feel.'
              : 'The accents didn’t stand out. Lean into the big arrows.'}
          </p>
        ) : null}
        <div className="mt-3 flex items-center gap-3 rounded-tile bg-gtr-card px-4 py-3">
          <Pick
            size={30}
            fill={state.status === 'mastered' ? road.color : 'card'}
            mark={state.status === 'mastered' ? 'check' : undefined}
          />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{skill.title}</span>
            <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-gtr-rule">
              <span
                className="gtr-meter-in block h-full rounded-full"
                style={{ width: `${Math.round(state.progress * 100)}%`, background: color }}
              />
            </span>
          </span>
          {gain > 0 ? <span className="text-[13px] font-semibold tabular-nums text-gtr-ink">+{gain}%</span> : null}
        </div>
        <div className="mt-auto flex flex-col gap-3 pt-6">
          {go.written?.takeId ? <SecondaryLink href={`/road/take?id=${go.written.takeId}`}>Hear your take</SecondaryLink> : null}
          <PrimaryButton onClick={() => again(null, false)}>
            {go.clean && state.next > go.bpm ? `Next rung: ${state.next} bpm` : 'Go again'}
          </PrimaryButton>
          <Link href={back} className="gtr-press flex min-h-11 items-center justify-center text-[15px] font-semibold text-gtr-ink no-underline hover:text-gtr-ink">
            Back to the road
          </Link>
        </div>
      </Page>
    );
  }

  // ---------------------------------------------------------------- play
  return (
    <Page className="min-h-[100dvh] pb-5">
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

/** What the marks on the "What you played" staff mean. */
export function WrittenLegend() {
  const items: Array<[string, string]> = [
    ['bg-gtr-mint border-[1.5px] border-gtr-ink', 'Right'],
    ['bg-gtr-amber border-[1.5px] border-gtr-ink', 'Early or late'],
    ['bg-gtr-cherry border-[1.5px] border-gtr-ink', 'Another note'],
    ['bg-gtr-card border-[1.5px] border-dashed border-gtr-muted', 'Not heard'],
  ];
  return (
    <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[13px] text-gtr-muted" aria-hidden="true">
      {items.map(([cls, text]) => (
        <span key={text} className="flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded-full ${cls}`} />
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
      <div className="mt-3 grid grid-cols-2 gap-3">
        <StatTile label="Strokes a beat" value={summary.perBeat} />
        <StatTile label="Beats steady" value={`${summary.steady} of ${summary.of}`} />
      </div>
      <div className="mt-3 rounded-tile bg-gtr-card px-4 pb-2 pt-3">
        <p className="text-[15px] font-semibold">Strokes on each beat</p>
        <div className="mt-1.5">
          <StrokeChart beats={beats} summary={summary} />
        </div>
      </div>
      {call ? (
        <div className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3">
          <p className="font-display text-[22px] font-extrabold leading-[1.15]">{call.title}</p>
          <p className="mt-1 text-[15px] leading-normal text-gtr-text">{call.text}</p>
        </div>
      ) : null}
      <p className="mt-2 text-[13px] leading-[1.35] text-gtr-muted">Strokes are new to the app, so they don’t count against clean yet.</p>
    </>
  );
}
