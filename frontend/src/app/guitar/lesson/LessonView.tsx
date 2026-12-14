'use client';

import { fretMidi, keyName, parseKey, transposeKey } from '@wsm/theory';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Tab } from '@/components/guitar/Tab';
import { BackLink, Page, PageTitle, Stepper, Tip } from '@/components/guitar/ui';
import { playSteps, stopAllSound } from '@/lib/guitar/audio/engine';
import { capoLine, lessonById } from '@/lib/guitar/lessons';
import { usePracticeRecorder } from '@/lib/guitar/practice/log';

const SAVED = 'wsm-guitar-lesson-key';

export function LessonView() {
  const params = useSearchParams();
  const router = useRouter();
  const lesson = lessonById(params.get('id') ?? '');
  const [keyText, setKeyText] = useState(params.get('key') ?? 'G');
  const [playing, setPlaying] = useState<{ part: number; step: number } | null>(null);
  const [bpm, setBpm] = useState(72);
  const recorder = usePracticeRecorder('lesson');

  useEffect(() => {
    if (params.get('key')) return;
    try {
      const saved = localStorage.getItem(SAVED);
      if (saved && parseKey(saved)) setKeyText(saved);
    } catch {
      /* private mode */
    }
  }, [params]);
  useEffect(() => () => stopAllSound(), []);

  const key = parseKey(keyText) ?? parseKey('G')!;
  const content = useMemo(() => lesson?.build(key), [lesson, key]);

  if (!lesson || !content) {
    return (
      <Page>
        <BackLink href="/guitar/lessons" label="Back to lessons" />
        <PageTitle>Lesson not found</PageTitle>
      </Page>
    );
  }

  const setKey = (k: string) => {
    setKeyText(k);
    try {
      localStorage.setItem(SAVED, k);
    } catch {
      /* private mode */
    }
    router.replace(`/guitar/lesson?id=${lesson.id}&key=${encodeURIComponent(k)}`, { scroll: false });
  };

  const play = async (part: number) => {
    if (playing) return;
    recorder.activity();
    recorder.setDetails({ lesson: lesson.id, key: keyName(key, 'unicode') });
    const steps = content.parts[part]!.steps.map((s) => ({ midi: s.notes.map((n) => fretMidi(n.string, n.fret + content.capo)), beats: s.beats }));
    try {
      await playSteps(steps, bpm, (i) => setPlaying(i < 0 ? null : { part, step: i }));
    } catch {
      setPlaying(null);
    }
    recorder.activity();
  };

  const loopHref = `/guitar/looper?key=${encodeURIComponent(keyName(key))}&n=${encodeURIComponent(content.loop.replace(/-/g, ','))}&improv=1&from=${encodeURIComponent(lesson.title)}`;

  return (
    <Page className="pb-12">
      <BackLink href="/guitar/lessons" label="Back to lessons" />
      <PageTitle sub={lesson.summary}>{lesson.title}</PageTitle>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <Stepper
          label="Song key"
          value={keyName(key, 'unicode')}
          downLabel="Key down a half step"
          upLabel="Key up a half step"
          onDown={() => setKey(keyName(transposeKey(key, -1)))}
          onUp={() => setKey(keyName(transposeKey(key, 1)))}
        />
        <Stepper label="bpm" value={bpm} downLabel="Slower" upLabel="Faster" onDown={() => setBpm((b) => Math.max(40, b - 4))} onUp={() => setBpm((b) => Math.min(140, b + 4))} />
      </div>
      <p className="mt-3 text-[15px] font-semibold text-gtr-text">{capoLine(content)}</p>

      {content.parts.map((part, i) => (
        <section key={part.title} className="mt-9" aria-label={part.title}>
          <h2 className="text-[22px] font-extrabold leading-tight tracking-[-0.4px]">{part.title}</h2>
          <p className="mb-4 mt-1.5 text-base leading-normal text-gtr-text">{part.text}</p>
          <Tab steps={part.steps} active={playing?.part === i ? playing.step : null} label={part.title} />
          <button
            type="button"
            disabled={playing !== null}
            onClick={() => void play(i)}
            className="gtr-press mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-[12px] bg-gtr-soft text-[15px] font-bold disabled:opacity-50"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M7 4.5v15l12-7.5z" />
            </svg>
            {playing?.part === i ? 'Playing…' : 'Hear it'}
          </button>
        </section>
      ))}

      {!content.parts.length ? <p className="mt-8 text-base text-gtr-text">Nothing for this key yet. Try another key.</p> : null}

      <Link href={loopHref} className="gtr-press mt-10 flex h-14 items-center justify-center rounded-[14px] bg-gtr-cobalt text-base font-bold text-white">
        Practice it over the looper
      </Link>
      <div className="mt-8">
        <Tip lead="Play less.">Pick one idea per song section and repeat it. A fill every line stops being a fill.</Tip>
      </div>
    </Page>
  );
}
