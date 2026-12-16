'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { QuestionHeader } from '@/components/guitar/spine/question/QuestionHeader';
import { type AnswerResult, QuestionView } from '@/components/guitar/spine/question/QuestionView';
import { STATE_NAMES, StatePick } from '@/components/guitar/spine/StatePick';
import { Sheet } from '@/components/guitar/Sheet';
import { BackLink, Page, PrimaryButton, PrimaryLink, SecondaryButton } from '@/components/guitar/ui';
import { CELLULOID, PICK_PATH, PICK_VIEWBOX } from '@/lib/guitar/pick';
import { ATOMS, STAGES, playsGuitar } from '@/lib/guitar/spine/atoms';
import { atLeast } from '@/lib/guitar/spine/mastery';
import { pickQuestion } from '@/lib/guitar/spine/picker';
import { type ProbeGroup, type ProbeResult, applyPlacement } from '@/lib/guitar/spine/placement';
import { seeded } from '@/lib/guitar/spine/session';
import { loadSpine, saveSpine } from '@/lib/guitar/spine/store';
import type { AtomDef, Question, SpineData } from '@/lib/guitar/spine/types';
import { currentStage, lookup, nextNewAtoms, stageStatus } from '@/lib/guitar/spine/unlock';
import { type ProbeAnswer, TESTED_OUT_CHOICES, groupGuitar, nextProbe, probeDone, probeProgress, probeResult, probesFor } from './placementFlow';
import { TRACK_NAMES, readSessionMinutes } from './runner';
import { useSpineReady } from './useSpineReady';

const byId = lookup(ATOMS);

type Phase =
  | { kind: 'intro' }
  | { kind: 'probe' }
  | { kind: 'tested' }
  | { kind: 'result'; after: SpineData; placed: { atom: AtomDef; state: 'fluent' | 'mastered' }[]; questions: number; minutes: number };

/**
 * /start: placement. A few questions per skill, track by track and stage by
 * stage, stopping a track at the first group missed; then the skills you
 * already play on the guitar; then where you start.
 */
export function Placement() {
  const data = useSpineReady();
  if (!data) return <Page className="min-h-[100dvh] pb-5">{null}</Page>;
  return <PlacementFlow data={data} />;
}

function PlacementFlow({ data }: { data: SpineData }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ kind: 'intro' });
  const [guitar, setGuitar] = useState(false);
  const [probes, setProbes] = useState<ProbeGroup[]>([]);
  const [results, setResults] = useState<ProbeResult[]>([]);
  const [at, setAt] = useState<{ group: ProbeGroup; atomId: string } | null>(null);
  const [q, setQ] = useState<Question | null>(null);
  const [tested, setTested] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const answers = useRef<ProbeAnswer[]>([]);
  const recent = useRef<string[]>([]);
  const count = useRef(0);
  const startedAt = useRef(0);
  /** Questions shown so far: keys each one, so an answer doesn't remount it. */
  const asked = useRef(0);
  const rng = useRef(seeded(String(Date.now())));

  const ask = (next: { group: ProbeGroup; atomId: string } | null) => {
    setAt(next);
    if (!next) {
      setQ(null);
      setPhase({ kind: 'tested' });
      window.scrollTo(0, 0);
      return;
    }
    const question = pickQuestion({
      atom: byId(next.atomId)!,
      progress: data.atoms[next.atomId],
      recent: recent.current,
      rng: rng.current,
      mode: 'review',
      guitar: groupGuitar(next.group),
    });
    recent.current.push(question.id);
    asked.current++;
    setQ(question);
    window.scrollTo(0, 0);
  };

  const begin = () => {
    const list = probesFor(ATOMS, guitar);
    startedAt.current = Date.now();
    setProbes(list);
    setResults([]);
    answers.current = [];
    setPhase({ kind: 'probe' });
    ask(nextProbe(list, [], ATOMS));
  };

  // The answer shows in place; Next asks what comes after it.
  const after = useRef<{ group: ProbeGroup; atomId: string } | null>(null);
  const onAnswer = (r: AnswerResult) => {
    if (!at) return;
    count.current++;
    answers.current.push({ correct: r.correct, ms: r.ms });
    if (!probeDone(answers.current, at.group.questions)) {
      after.current = at;
      return;
    }
    const next = [...results, probeResult(at.atomId, answers.current)];
    answers.current = [];
    setResults(next);
    after.current = nextProbe(probes, next, ATOMS);
  };

  const place = (testedOut: string[]) => {
    const now = Date.now();
    const before = loadSpine();
    const after = applyPlacement(before, results, now, ATOMS, testedOut);
    saveSpine(after);
    const placed = ATOMS.filter((a) => {
      const was = before.atoms[a.id]?.state;
      const is = after.atoms[a.id]?.state;
      return atLeast(is, 'fluent') && is !== was;
    }).map((a) => ({ atom: a, state: after.atoms[a.id]!.state as 'fluent' | 'mastered' }));
    const minutes = startedAt.current ? Math.max(1, Math.round((now - startedAt.current) / 60000)) : 0;
    setPhase({ kind: 'result', after, placed: placed.sort((x, y) => (x.state === y.state ? 0 : x.state === 'mastered' ? -1 : 1)), questions: count.current, minutes });
    window.scrollTo(0, 0);
  };

  if (phase.kind === 'intro')
    return (
      <Intro
        placedAt={data.placedAt}
        guitar={guitar}
        onGuitar={setGuitar}
        onStart={begin}
        onSkip={() => {
          saveSpine(applyPlacement(loadSpine(), [], Date.now(), ATOMS, []));
          router.push('/session');
        }}
      />
    );

  if (phase.kind === 'probe' && at && q) {
    const atom = byId(at.atomId)!;
    return (
      <Page className="min-h-[100dvh] pb-5">
        <QuestionHeader partLabel={`Placement, ${TRACK_NAMES[atom.track]}, Stage ${at.group.stage}`} progress={probeProgress(probes, at)} onClose={() => setConfirm(true)} />
        <QuestionView key={`${asked.current}:${q.id}`} question={q} onAnswer={onAnswer} guitar={groupGuitar(at.group)} onNext={() => ask(after.current)} />
        {confirm ? (
          <Sheet title="Stop the questions here?" onClose={() => setConfirm(false)}>
            <p className="mt-2 text-[15px] leading-normal text-gtr-text">What you answered still counts. Next you tell us what you already play.</p>
            <div className="mt-5 flex flex-col gap-3">
              <SecondaryButton onClick={() => setConfirm(false)}>Keep going</SecondaryButton>
              <PrimaryButton
                onClick={() => {
                  setConfirm(false);
                  ask(null);
                }}
              >
                Stop the questions
              </PrimaryButton>
            </div>
          </Sheet>
        ) : null}
      </Page>
    );
  }

  if (phase.kind === 'result') return <Result {...phase} />;

  return (
    <Tested
      tested={tested}
      onToggle={(id) => setTested((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]))}
      onDone={() => place(tested)}
    />
  );
}

function Intro({ placedAt, guitar, onGuitar, onStart, onSkip }: { placedAt?: number; guitar: boolean; onGuitar: (g: boolean) => void; onStart: () => void; onSkip: () => void }) {
  return (
    <Page className="min-h-[100dvh] pb-5">
      <BackLink href="/" label="Back to Today" />
      <p className="mt-1 text-[13px] text-gtr-muted">Placement</p>
      <h1 className="mt-0.5 font-display text-[30px] font-extrabold leading-[1.1]">Find where you start</h1>
      <p className="mt-2 text-[15px] leading-normal text-gtr-text">
        About 8 minutes of questions: theory, then ear. A few per skill, and each part stops at the first group you miss, so you never sit through what’s too hard yet.
      </p>
      {placedAt ? (
        <p className="mt-3 rounded-tile border-l-[6px] border-gtr-amber bg-gtr-card px-4 py-3 text-[15px] leading-normal text-gtr-text">
          <strong className="font-semibold text-gtr-ink">Placed before. </strong>
          Placing again only moves skills up, never down.
        </p>
      ) : null}
      <button
        type="button"
        role="switch"
        aria-checked={guitar}
        onClick={() => onGuitar(!guitar)}
        className="gtr-press mt-4 flex min-h-[64px] w-full items-center gap-3 rounded-tile bg-gtr-card px-4 py-3 text-left text-gtr-ink"
      >
        <StatePick state={guitar ? 'fluent' : 'new'} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-[1.3]">I have my guitar</span>
          <span className="block text-[13px] leading-[1.35] text-gtr-muted">Adds rhythm and hands questions, heard through the mic</span>
        </span>
        <span className="text-[13px] text-gtr-muted">{guitar ? 'On' : 'Off'}</span>
      </button>
      <div className="mt-auto flex flex-col gap-3 pt-6">
        <SecondaryButton onClick={onSkip}>Skip, start at the beginning</SecondaryButton>
        <PrimaryButton onClick={onStart}>Start</PrimaryButton>
      </div>
    </Page>
  );
}

function Tested({ tested, onToggle, onDone }: { tested: string[]; onToggle: (id: string) => void; onDone: () => void }) {
  const choices = TESTED_OUT_CHOICES.map((id) => byId(id)).filter((a): a is AtomDef => !!a);
  return (
    <Page className="min-h-[100dvh] pb-5">
      <p className="mt-3 text-[13px] text-gtr-muted">Placement, last step</p>
      <h1 className="mt-0.5 font-display text-[30px] font-extrabold leading-[1.1]">You already play these?</h1>
      <p className="mt-2 text-[15px] leading-normal text-gtr-text">Tick what you can play cleanly today. They count as Mastered, so sessions don’t spend time on them.</p>
      <ul className="mt-4 overflow-hidden rounded-tile bg-gtr-card">
        {choices.map((a, i) => {
          const on = tested.includes(a.id);
          return (
            <li key={a.id} className={i < choices.length - 1 ? 'border-b border-gtr-rule' : ''}>
              <button type="button" role="checkbox" aria-checked={on} onClick={() => onToggle(a.id)} className="gtr-press flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left text-gtr-ink">
                <span key={on ? 'on' : 'off'} className={on ? 'gtr-drop' : ''}>
                  <StatePick state={on ? 'mastered' : 'new'} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-[1.3]">{a.title}</span>
                  <span className="block text-[13px] leading-[1.35] text-gtr-muted">
                    {TRACK_NAMES[a.track]}, Stage {a.stage}
                  </span>
                </span>
                <span className="text-[13px] text-gtr-muted">{on ? 'Mastered' : 'Not yet'}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto pt-6">
        <PrimaryButton onClick={onDone} className="w-full">
          {tested.length ? 'Place me' : 'None of these yet'}
        </PrimaryButton>
      </div>
    </Page>
  );
}

function Result({ after, placed, questions, minutes }: Extract<Phase, { kind: 'result' }>) {
  const stage = currentStage(after, STAGES, ATOMS);
  const status = stageStatus(stage, after, ATOMS);
  const perDay = readSessionMinutes() >= 40 ? 2 : 1;
  const first = nextNewAtoms(after, ATOMS, 4, { stage: stage.id });
  const mastered = placed.some((p) => p.state === 'mastered');
  return (
    <Page className="min-h-[100dvh] pb-5">
      <div className="flex min-h-12 items-center justify-between">
        <span className="text-[13px] text-gtr-muted">Placement done</span>
        {questions ? (
          <span className="text-[13px] tabular-nums text-gtr-muted">
            {questions} {questions === 1 ? 'question' : 'questions'}, {minutes} min
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex items-center gap-4">
        <svg role="img" aria-label={`Stage ${stage.id} pick`} width="64" height="70" viewBox={PICK_VIEWBOX} className="gtr-drop flex-none overflow-visible">
          <path d={PICK_PATH} transform="translate(0 2)" fill="#00000022" />
          <path d={PICK_PATH} fill={CELLULOID.amber} stroke="#1E1B2E" strokeWidth="5" />
          <text x="50" y="62" textAnchor="middle" fontFamily="Gabarito Variable, Gabarito, sans-serif" fontWeight={900} fontSize="52" fill="#1E1B2E">
            {stage.id}
          </text>
        </svg>
        <div className="min-w-0">
          <h1 className="font-display text-[30px] font-extrabold leading-[1.05]">You start at Stage {stage.id}</h1>
          <div className="mt-1 text-[15px] text-gtr-text">{stage.title}</div>
        </div>
      </div>
      <p className="mt-3 text-[15px] leading-[1.45] text-gtr-text">
        {mastered ? 'You already play these, so they count as Mastered. ' : ''}
        Stage {stage.id} has {status.total} skills and {status.fluentOrBetter} {status.fluentOrBetter === 1 ? 'is' : 'are'} already done.
      </p>

      {placed.length ? (
        <>
          <h2 className="mt-4 text-[15px] font-semibold">You tested out of</h2>
          <ul className="mt-2 overflow-hidden rounded-tile bg-gtr-card py-0.5">
            {placed.map((p, i) => (
              <li key={p.atom.id} className={`flex items-center gap-3 px-4 py-2 ${i < placed.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
                <StatePick state={p.state} label={STATE_NAMES[p.state]} />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold leading-[1.3]">{p.atom.title}</div>
                  <div className="text-[13px] leading-[1.35] text-gtr-muted">
                    {TRACK_NAMES[p.atom.track]}, Stage {p.atom.stage}
                  </div>
                </div>
                <span className="whitespace-nowrap text-[13px] text-gtr-muted">{STATE_NAMES[p.state]}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {first.length ? (
        <>
          <h2 className="mt-4 text-[15px] font-semibold">Stage {stage.id} starts with</h2>
          <ul className="mt-2 overflow-hidden rounded-tile bg-gtr-card py-0.5">
            {first.map((a, i) => (
              <li key={a.id} className={`flex items-center gap-3 px-4 py-2 ${i < first.length - 1 ? 'border-b border-gtr-rule' : ''}`}>
                <StatePick state="new" label={STATE_NAMES.new} />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold leading-[1.3]">{a.title}</div>
                  <div className="text-[13px] leading-[1.35] text-gtr-muted">
                    {TRACK_NAMES[a.track]}, {playsGuitar(a) ? 'with the guitar' : 'on the phone'}
                  </div>
                </div>
                <span className="whitespace-nowrap text-[13px] text-gtr-muted">Day {Math.floor(i / perDay) + 1}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <div className="mt-auto pt-5">
        <PrimaryLink href="/session" className="w-full">
          Start Stage {stage.id}
        </PrimaryLink>
      </div>
    </Page>
  );
}
