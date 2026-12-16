'use client';

import { fretMidi, keyName, parseKey, transposeKey } from '@wsm/theory';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Tab } from '@/components/guitar/Tab';
import { BackLink, Missing, Page, PillButton, PrimaryLink, Stepper, Tip } from '@/components/guitar/ui';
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
    return <Missing back="/lessons" backLabel="Back to Lead and color" title="Lesson not found" body="This lesson isn't here anymore. Pick another one." action={{ href: '/lessons', label: 'All lessons' }} />;
  }

  const setKey = (k: string) => {
    setKeyText(k);
    try {
      localStorage.setItem(SAVED, k);
    } catch {
      /* private mode */
    }
    router.replace(`/lesson?id=${lesson.id}&key=${encodeURIComponent(k)}`, { scroll: false });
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

  const loopHref = `/looper?key=${encodeURIComponent(keyName(key))}&n=${encodeURIComponent(content.loop.replace(/-/g, ','))}&improv=1&from=${encodeURIComponent(lesson.title)}`;

  return (
    <Page className="min-h-[100dvh] pb-5">
      <div className="flex min-h-12 items-center gap-2.5">
        <BackLink href="/lessons" label="Back to Lead and color" />
        <span className="flex-1 text-[13px] text-gtr-muted">Lead and color</span>
      </div>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{lesson.title}</h1>
      <p className="mt-2 text-[15px] leading-normal text-gtr-text">{lesson.summary}</p>

      <div className="mt-4 grid grid-cols-2 gap-3">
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
      <p className="mt-3 text-[15px] leading-normal text-gtr-text">{capoLine(content)}</p>

      {content.parts.map((part, i) => {
        const mine = playing?.part === i;
        return (
          <section key={part.title} className="mt-6 rounded-tile bg-gtr-card p-4" aria-label={part.title}>
            <h2 className="font-display text-[22px] font-extrabold leading-[1.15]">{part.title}</h2>
            <p className="mt-1.5 text-[15px] leading-normal text-gtr-text">{part.text}</p>
            <div className="mt-3">
              <Tab steps={part.steps} active={mine && playing ? playing.step : null} label={part.title} />
            </div>
            <PillButton disabled={playing !== null && !mine} aria-disabled={mine || undefined} onClick={() => void play(i)} className="mt-2 gap-2">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7 4l13 8-13 8z" />
              </svg>
              {mine ? 'Playing…' : 'Hear it'}
            </PillButton>
          </section>
        );
      })}

      {!content.parts.length ? <p className="mt-6 text-[15px] leading-normal text-gtr-text">Nothing for this key yet. Try another key.</p> : null}

      <Tip lead="Play less." className="mt-6">
        Pick one idea per song section and repeat it. A fill every line stops being a fill.
      </Tip>

      <div className="mt-auto pt-6">
        <PrimaryLink href={loopHref} className="w-full">
          Practice it over the looper
        </PrimaryLink>
      </div>
    </Page>
  );
}
