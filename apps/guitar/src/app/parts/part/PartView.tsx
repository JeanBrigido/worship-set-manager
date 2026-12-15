'use client';

import { keyName } from '@wsm/theory';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { BandChip, PRIMARY_BTN, QUIET_BTN, partNumbers, useBand, useDemo } from '@/components/guitar/parts/PartBits';
import { type GoResult, NoteStrip, SkillPlayer } from '@/components/guitar/roads/SkillPlayer';
import { TabView } from '@/components/guitar/roads/TabView';
import { BackLink, Page } from '@/components/guitar/ui';
import type { AlongSong } from '@/lib/guitar/along/along';
import {
  type PartState,
  type PartTry,
  type SongPart,
  nextRung,
  partNeed,
  partState,
  partTab,
  partWindow,
  rungsFor,
  withLeadIn,
} from '@/lib/guitar/parts/parts';
import { deletePart, recordPartTry, useParts } from '@/lib/guitar/parts/store';
import { usePartSong } from '@/lib/guitar/parts/usePartSong';
import { type Skill, type TabExercise, needOf } from '@/lib/guitar/roads/roads';
import { tabSteps } from '@/lib/guitar/roads/tabGrade';

const STATE_TEXT: Record<PartState['kind'], string> = {
  ready: 'Ready for Sunday',
  song: 'Clean at tempo. Now inside the song',
  close: 'Climbing',
  faded: 'Was ready. Play it inside the song again',
  new: 'New',
};

/** One part: the tempo ladder up to Sunday's, each go after the bar before it. */
export function PartView() {
  const params = useSearchParams();
  const id = params?.get('id') ?? '';
  const setKey = params?.get('key') || null;
  const { parts, tries, ready } = useParts();
  const part = parts.find((p) => p.id === id);
  const { song, lengths, loaded } = usePartSong(part?.songId ?? '', setKey);
  if (!ready || (part && !loaded)) return <Page className="pt-3">{null}</Page>;
  if (!part) {
    return (
      <Page className="pt-3">
        <BackLink href="/parts" label="Back to song parts" />
        <p className="mt-4 text-[17px]">
          That part isn’t here. It may have been deleted on another phone. <Link href="/parts">Back to song parts</Link>
        </p>
      </Page>
    );
  }
  if (!song) {
    return (
      <Page className="pt-3">
        <BackLink href="/parts" label="Back to song parts" />
        <h1 className="mt-2 font-display text-[28px] font-black">{part.name}</h1>
        <p className="mt-3 text-[16px] leading-normal">
          Its song, {part.songTitle}, isn’t on this phone, so there’s nothing to play it over. Add the song, or delete the part.
        </p>
        <DeleteButton part={part} />
      </Page>
    );
  }
  return <Practice key={part.id} part={part} song={song} lengths={lengths} tries={tries[part.id] ?? []} setKey={setKey} />;
}

function Practice({
  part,
  song,
  lengths,
  tries,
  setKey,
}: {
  part: SongPart;
  song: AlongSong;
  lengths: number[];
  tries: PartTry[];
  setKey: string | null;
}) {
  const params = useSearchParams();
  const target = song.tempo;
  const rungs = rungsFor(target);
  const state = partState(tries, target);
  const [mode, setMode] = useState<'intro' | 'play' | 'result'>('intro');
  const [bpm, setBpm] = useState(() => nextRung(tries, target));
  const [go, setGo] = useState<GoResult | null>(null);
  const [round, setRound] = useState(0);
  const [band, setBand] = useBand();
  const demo = useDemo();

  const ex: TabExercise = useMemo(() => ({ ...partTab(part, keyName(song.key), song.capo), capo: song.capo || undefined }), [part, song]);
  const win = useMemo(() => partWindow(part, song, lengths), [part, song, lengths]);
  const skill: Skill = useMemo(
    () => ({
      id: `part:${part.id}`,
      road: 'lead',
      unit: 0,
      title: part.name,
      about: '',
      how: 'The band plays the bar before your part, so you come in the way you will on Sunday.',
      exercise: withLeadIn(ex),
      bpm: { start: rungs[0]!, target, step: rungs[1]! - rungs[0]! },
    }),
    [part, ex, rungs, target],
  );
  const q = `id=${part.id}${setKey ? `&key=${encodeURIComponent(setKey)}` : ''}`;
  const best = Math.max(0, ...tries.filter((t) => t.clean).map((t) => t.bpm));

  const header = (
    <div className="flex min-h-[52px] items-center justify-between gap-2">
      {mode === 'intro' ? (
        <BackLink href="/parts" label="Back to song parts" />
      ) : (
        <button
          type="button"
          aria-label="Back"
          onClick={() => setMode('intro')}
          className="-ml-2.5 flex h-11 w-11 items-center justify-center text-gtr-ink"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      )}
      <h1 className="min-w-0 truncate font-display text-[20px] font-extrabold">{part.name}</h1>
      <span className="flex h-[30px] flex-none items-center rounded-full bg-gtr-mint px-2.5 text-[12.5px] font-extrabold text-gtr-ink">
        {bpm}
      </span>
    </div>
  );

  if (mode === 'play') {
    return (
      <Page className="pb-10 pt-3">
        {header}
        <BandChip on={band} onChange={setBand} />
        <div className="mt-3">
          <SkillPlayer
            key={`${round}-${bpm}-${band}`}
            skill={skill}
            bpm={bpm}
            need={partNeed(needOf(ex).of)}
            backing={{ chords: win.leadIn.chords, lengths: win.leadIn.lengths, band }}
            onTry={(t) => recordPartTry(part.id, { at: t.at, bpm: t.bpm, score: t.score, of: t.of, clean: t.clean, inSong: false })}
            onDone={(r) => {
              setGo(r);
              setMode('result');
            }}
          />
        </div>
      </Page>
    );
  }

  if (mode === 'result' && go) {
    const next = nextRung([...tries], target);
    const again = (b: number) => {
      setBpm(b);
      setRound((n) => n + 1);
      setMode('play');
    };
    const slower = rungs.filter((r) => r < go.bpm).pop();
    return (
      <Page className="flex min-h-[100dvh] flex-col pb-8 pt-3">
        {header}
        <div className="mt-1.5 text-center" role="status">
          <p className="font-display text-[44px] font-black leading-none">
            {go.score} of {go.of}
          </p>
          <p className="mt-1.5 text-[14px] text-gtr-muted">
            {go.written ? 'right and in time' : 'in time'}, at {go.bpm} bpm.{' '}
            {go.clean ? (go.bpm >= target ? 'Clean at Sunday’s tempo.' : 'Clean.') : `Clean needs ${go.need}.`}
          </p>
        </div>
        <div className="mt-3 rounded-[24px] bg-gtr-card px-2.5 pb-2 pt-3">
          <TabView
            ex={skill.exercise as TabExercise}
            results={go.tab ?? []}
            written={go.written?.results ?? null}
            spot={go.spotRange}
            lanes={win.leadIn.lanes}
            label={`${part.name}: how each note went`}
          />
        </div>
        {!go.written ? <NoteStrip ex={skill.exercise as TabExercise} results={go.tab ?? []} /> : null}
        {go.writtenNote ? <p className="mt-2 text-[13px] leading-snug text-gtr-muted">{go.writtenNote}</p> : null}
        {go.score * 2 < go.of ? (
          <p className="mt-3 rounded-[22px] bg-gtr-tint px-3.5 py-3 text-[14.5px] leading-normal">
            <strong>The app heard very little.</strong> Come in after the lead-in bar. If you played it all, put the phone closer to the
            guitar.
          </p>
        ) : go.written?.spot || go.spot ? (
          <div className="mt-3 rounded-[22px] bg-gtr-card p-3.5 shadow-[inset_0_0_0_2px_#E0942F]">
            <p className="font-display text-[18px] font-extrabold leading-tight">{go.written?.spot?.title ?? go.spot}</p>
            <p className="mt-1 text-[14px] leading-normal text-gtr-text">
              {go.written?.spot ? `${go.written.spot.text} ` : ''}A rung slower until it’s easy, then back up.
            </p>
            {slower ? (
              <button
                type="button"
                onClick={() => again(slower)}
                className="gtr-press mt-2.5 flex h-11 w-full items-center justify-center rounded-[14px] bg-gtr-ink text-[14.5px] font-extrabold text-white"
              >
                Play it at {slower}
              </button>
            ) : null}
          </div>
        ) : null}
        <Ladder rungs={rungs} tries={tries} current={go.bpm} onPick={again} />
        <div className="mt-auto pt-6">
          {go.clean && go.bpm >= target ? (
            <Link href={`/parts/song?${q}`} className={PRIMARY_BTN}>
              Play it inside the song
            </Link>
          ) : (
            <button type="button" onClick={() => again(go.clean ? next : go.bpm)} className={PRIMARY_BTN}>
              {go.clean && next > go.bpm ? `Next rung: ${next} bpm` : 'Go again'}
            </button>
          )}
          {go.written?.takeId ? (
            <Link href={`/road/take?id=${go.written.takeId}`} className={QUIET_BTN}>
              Hear your take
            </Link>
          ) : null}
          {go.clean && go.bpm >= target ? (
            <button type="button" onClick={() => again(target)} className={QUIET_BTN}>
              Go again at {target}
            </button>
          ) : null}
        </div>
      </Page>
    );
  }

  // ---------------------------------------------------------------- intro
  return (
    <Page className="pb-10 pt-3">
      {header}
      {params?.get('new') ? (
        <p className="rounded-[18px] bg-[#DDF3EC] px-3.5 py-2.5 text-[14.5px] font-semibold" role="status">
          Kept. It’s with {song.title} now.
        </p>
      ) : null}
      <p className="mt-2 text-[15px] text-gtr-text">
        <strong>{song.title}</strong>, {part.where}. {keyName(song.key, 'unicode')}
        {song.capo ? `, capo ${song.capo}` : ''}, Sunday’s tempo {target}.
      </p>
      <div className="mt-3 rounded-[24px] bg-gtr-card px-2.5 pb-2 pt-3">
        <TabView ex={ex} numbers={partNumbers(part.notes, song)} lanes={win.lanes} label={part.name} />
      </div>
      <button type="button" onClick={() => demo.toggle(tabSteps(ex), bpm)} className={QUIET_BTN}>
        {demo.playing ? 'Stop' : `Hear it at ${bpm}`}
      </button>
      <div className="mt-2 flex items-center gap-3 rounded-[22px] bg-gtr-card px-3.5 py-3">
        <Pick size={30} fill={state.kind === 'ready' ? 'mint' : 'card'} mark={state.kind === 'ready' ? 'check' : undefined} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-extrabold">{STATE_TEXT[state.kind]}</span>
          <span className="block text-[13px] text-gtr-muted">
            {best ? `Best clean go: ${best} bpm.` : 'No clean go yet.'} Ready means clean at {target} inside the song, in the last 3 days.
          </span>
        </span>
      </div>
      <Ladder rungs={rungs} tries={tries} current={bpm} onPick={setBpm} />
      <button type="button" onClick={() => setMode('play')} className={`${PRIMARY_BTN} mt-5`}>
        Practice at {bpm}
      </button>
      <Link href={`/parts/song?${q}`} className={QUIET_BTN}>
        Play it inside the song
      </Link>
      <DeleteButton part={part} />
    </Page>
  );
}

/** The rungs up to Sunday's tempo, top first: clean ones checked, the one picked outlined. */
function Ladder({ rungs, tries, current, onPick }: { rungs: number[]; tries: PartTry[]; current: number; onPick: (bpm: number) => void }) {
  const next = rungs.find((r) => !tries.some((t) => t.clean && t.bpm >= r));
  const top = rungs[rungs.length - 1]!;
  return (
    <div className="mt-3 rounded-[22px] bg-gtr-card px-3.5 py-3">
      <p className="text-[13px] text-gtr-muted">Up to Sunday’s tempo. Tap a rung to play there.</p>
      <ol className="mt-2 space-y-1.5">
        {[...rungs].reverse().map((r) => {
          const clean = tries.some((t) => t.clean && t.bpm >= r);
          const on = r === current;
          return (
            <li key={r}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onPick(r)}
                className={`flex h-11 w-full items-center gap-3 rounded-[12px] px-3 text-left ${on ? 'ring-2 ring-inset ring-gtr-ink' : ''} ${clean ? 'bg-[#DDF3EC]' : 'bg-gtr-lining'}`}
              >
                <span className="w-10 font-display text-[17px] font-black">{r}</span>
                <span className="flex-1 text-[13.5px] text-gtr-muted">{clean ? 'Clean' : r === next ? 'Next' : ''}</span>
                {r === top ? (
                  <span className="rounded-full bg-gtr-ink px-2 py-0.5 text-[12px] font-extrabold text-white">Sunday</span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function DeleteButton({ part }: { part: SongPart }) {
  const router = useRouter();
  const [sure, setSure] = useState(false);
  return sure ? (
    <div className="mt-6 rounded-[18px] bg-gtr-card px-3.5 py-3">
      <p className="text-[15px]">Delete {part.name}? Its goes go with it, on every phone.</p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => {
            deletePart(part.id);
            router.push('/parts');
          }}
          className="h-11 flex-1 rounded-[14px] bg-gtr-mistake text-[15px] font-extrabold text-white"
        >
          Delete
        </button>
        <button type="button" onClick={() => setSure(false)} className="h-11 flex-1 rounded-[14px] bg-gtr-soft text-[15px] font-bold">
          Keep it
        </button>
      </div>
    </div>
  ) : (
    <button
      type="button"
      onClick={() => setSure(true)}
      className="mt-6 block w-full py-2.5 text-center text-[14px] font-bold text-gtr-mistake"
    >
      Delete this part
    </button>
  );
}
