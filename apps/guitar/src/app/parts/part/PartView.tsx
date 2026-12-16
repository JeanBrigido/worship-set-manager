'use client';

import { keyName } from '@wsm/theory';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Pick } from '@/components/guitar/Pick';
import { BandChip, PRIMARY_BTN, QUIET_BTN, partNumbers, useBand, useDemo } from '@/components/guitar/parts/PartBits';
import { BpmBadge, Card, LeadInNote, PartHeader, PartTab, RungLadder, laneLabels, marksOf, writtenMarks } from '@/components/guitar/parts/PartLook';
import { type GoResult, SkillPlayer } from '@/components/guitar/roads/SkillPlayer';
import { BackLink, Missing, Page } from '@/components/guitar/ui';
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
  song: 'Next: inside the song',
  close: 'Climbing',
  faded: 'Faded: run it in the song',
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
      <Missing
        back="/parts"
        backLabel="Back to song parts"
        title="That part isn’t here"
        body="It may have been deleted on another phone."
        action={{ href: '/parts', label: 'Back to song parts' }}
      />
    );
  }
  if (!song) {
    return (
      <Page className="pt-3">
        <BackLink href="/parts" label="Back to song parts" />
        <h1 className="mt-2 font-display text-[30px] font-extrabold leading-[1.1]">{part.name}</h1>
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
  const lanes = useMemo(() => laneLabels(song, lengths, win.start, part.bars), [song, lengths, win.start, part.bars]);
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
  const numbers = partNumbers(part.notes, song);
  const last = tries[tries.length - 1];
  const leadLane = win.leadIn.lanes[0];
  const leadIn = (
    <LeadInNote>
      Each go plays the bar before it first{leadLane ? <>, on the {leadLane}</> : null}, so you come in the way you will on Sunday.
    </LeadInNote>
  );

  const header = (
    <PartHeader
      back={mode === 'intro' ? '/parts' : () => setMode('intro')}
      backLabel={mode === 'intro' ? 'Back to song parts' : 'Back'}
      title={part.name}
      right={<BpmBadge bpm={mode === 'result' && go ? go.bpm : bpm} live={mode === 'play'} />}
    />
  );

  if (mode === 'play') {
    return (
      <Page className="pb-10 pt-2">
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
    const atTop = go.clean && go.bpm >= target;
    const marks = go.written ? writtenMarks(go.written.results) : marksOf(go.tab ?? []);
    return (
      <Page className="min-h-[100dvh] pb-3 pt-2">
        {header}
        <div className="gtr-pop mt-1 text-center" role="status">
          <p className="font-display text-[44px] font-extrabold leading-none">
            {go.score} of {go.of}
          </p>
          <p className="mt-2 text-[15px] text-gtr-muted">
            {go.written ? 'right and in time' : 'in time'}, at {go.bpm} bpm.{' '}
            {go.clean ? (go.bpm >= target ? 'Clean at Sunday’s tempo.' : 'Clean.') : `Clean needs ${go.need}.`}
          </p>
        </div>
        <Card className="mt-4 px-3 pb-1.5 pt-3.5">
          <PartTab ex={ex} lanes={lanes} numbers={numbers} marks={marks} label={`${part.name}: how each note went`} />
        </Card>
        {go.writtenNote ? <p className="mt-2 px-1 text-[13px] leading-snug text-gtr-muted">{go.writtenNote}</p> : null}
        {go.score * 2 < go.of ? (
          <Card className="mt-3 border-l-[6px] border-gtr-amber px-4 py-3.5 text-[15px] leading-normal text-gtr-text">
            <strong>The app heard very little.</strong> Come in after the lead-in bar. If you played it all, put the phone closer to the
            guitar.
          </Card>
        ) : go.written?.spot || go.spot ? (
          <Card className="mt-3 px-4 py-3.5 shadow-[inset_0_0_0_2px_#E0942F]">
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
          </Card>
        ) : null}
        <RungLadder rungs={rungs} tries={tries} current={go.bpm} onPick={again} />
        {go.clean && !atTop ? leadIn : null}
        <div className="sticky bottom-0 -mx-6 mt-auto bg-gradient-to-t from-gtr-lining from-75% to-transparent px-6 pb-2 pt-8">
          {atTop ? (
            <Link href={`/parts/song?${q}`} className={PRIMARY_BTN}>
              Play it inside the song
            </Link>
          ) : (
            <button type="button" onClick={() => again(go.clean ? next : go.bpm)} className={PRIMARY_BTN}>
              {go.clean && next > go.bpm ? `Next rung: ${next} bpm` : 'Go again'}
            </button>
          )}
          {atTop ? (
            <button type="button" onClick={() => again(target)} className={QUIET_BTN}>
              Go again at {target}
            </button>
          ) : (
            <Link href={`/parts/song?${q}`} className={QUIET_BTN}>
              Play it inside the song
            </Link>
          )}
          {go.written?.takeId ? (
            <Link href={`/road/take?id=${go.written.takeId}`} className={QUIET_BTN}>
              Hear your take
            </Link>
          ) : null}
        </div>
      </Page>
    );
  }

  // ---------------------------------------------------------------- intro
  return (
    <Page className="min-h-[100dvh] pb-3 pt-2">
      {header}
      {params?.get('new') ? (
        <p className="gtr-pop mb-2 rounded-[18px] bg-[#DDF3EC] px-4 py-2.5 text-[15px] font-bold" role="status">
          Kept. It’s with {song.title} now.
        </p>
      ) : null}
      <div className="text-center">
        {last ? (
          <>
            <p className="font-display text-[44px] font-extrabold leading-none">
              {last.score} of {last.of}
            </p>
            <p className="mt-2 text-[15px] text-gtr-muted">
              Your last go, at {last.bpm} bpm{last.inSong ? ', inside the song' : ''}. {last.clean ? 'Clean.' : 'Not clean yet.'}
            </p>
          </>
        ) : (
          <>
            <p className="font-display text-[30px] font-extrabold leading-tight">Not played yet</p>
            <p className="mt-1.5 text-[15px] text-gtr-muted">
              {song.title}, {part.where}. Start at {rungs[0]}; Sunday’s tempo is {target}.
            </p>
          </>
        )}
      </div>
      <Card className="mt-4 px-3 pb-1.5 pt-3.5">
        <PartTab ex={ex} lanes={lanes} numbers={numbers} label={part.name} />
      </Card>
      <div className="mt-1 flex items-center justify-between px-1">
        <button type="button" onClick={() => demo.toggle(tabSteps(ex), bpm)} className="min-h-11 text-[14.5px] font-bold">
          {demo.playing ? 'Stop' : `Hear it at ${bpm}`}
        </button>
        <span className={`flex items-center gap-1.5 text-[13.5px] font-bold ${state.kind === 'ready' ? 'text-[#1F6E5C]' : 'text-gtr-muted'}`}>
          {state.kind === 'ready' ? <Pick size={18} fill="mint" mark="check" /> : null}
          {STATE_TEXT[state.kind]}
        </span>
      </div>
      <RungLadder rungs={rungs} tries={tries} current={bpm} onPick={setBpm} />
      {leadIn}
      <DeleteButton part={part} />
      <div className="sticky bottom-0 -mx-6 mt-auto bg-gradient-to-t from-gtr-lining from-75% to-transparent px-6 pb-2 pt-8">
        <button type="button" onClick={() => setMode('play')} className={PRIMARY_BTN}>
          Practice at {bpm}
        </button>
        <Link href={`/parts/song?${q}`} className={QUIET_BTN}>
          Play it inside the song
        </Link>
      </div>
    </Page>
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
          className="h-11 flex-1 rounded-full bg-gtr-ink text-[15px] font-semibold text-white"
        >
          Delete
        </button>
        <button type="button" onClick={() => setSure(false)} className="h-11 flex-1 rounded-full border-2 border-gtr-rule bg-gtr-card text-[15px] font-semibold">
          Keep it
        </button>
      </div>
    </div>
  ) : (
    <button
      type="button"
      onClick={() => setSure(true)}
      className="mt-4 block w-full py-2.5 text-center text-[14px] font-bold text-gtr-ink"
    >
      Delete this part
    </button>
  );
}
