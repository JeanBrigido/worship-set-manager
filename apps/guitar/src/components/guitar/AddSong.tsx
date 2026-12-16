'use client';

import { type Chord, type Key, type Section, guessLanguage, importPaste, sectionKeyNotes, keyName, looksLikeChordPro, parseKey, shapeKeyFor } from '@wsm/theory';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useEffect, useMemo, useState } from 'react';
import { type Spot, draftToSong, dropTab, isUnsure, joinWithNext, keepSection, openDoubts, renameSection, replacement, sameSpot, sameTitle, setChord, splitSection } from '@/lib/guitar/pasteDraft';
import { createSong, updateSong, useOwnSongs } from '@/lib/guitar/songs';
import type { GuitarSong, SongSource } from '@/lib/guitar/types';
import { CheckStep } from './paste/CheckStep';
import { ChordSheet } from './paste/ChordSheet';
import { NameSheet } from './paste/NameSheet';
import { type Fields, PasteStep } from './paste/PasteStep';
import { SameTitleSheet } from './paste/SameTitleSheet';
import { SplitStep } from './paste/SplitStep';
import { PillLink, PrimaryButton, SecondaryButton, Segmented, TextField, Tip } from './ui';

type Tab = 'paste' | 'link' | 'setmanager';
type Step = { kind: 'paste' } | { kind: 'check' } | { kind: 'split'; index: number };

interface Origin {
  source: SongSource;
  sourceUrl: string | null;
  setManagerSongVersionId: string | null;
  note: string | null;
}

const PASTED: Origin = { source: 'paste', sourceUrl: null, setManagerSongVersionId: null, note: null };

const uKey = (k: Key) => keyName(k, 'unicode');

function Header({ label, onBack, href }: { label: string; onBack?: () => void; href?: string }) {
  const icon = (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
  const cls = '-ml-3 flex h-12 w-12 items-center justify-center rounded-full text-gtr-ink';
  return (
    <div className="flex min-h-12 items-center gap-2.5">
      {href ? (
        <Link href={href} aria-label={`Back to ${label}`} className={cls}>
          {icon}
        </Link>
      ) : (
        <button type="button" onClick={onBack} aria-label={`Back to ${label}`} className={cls}>
          {icon}
        </button>
      )}
      <span className="flex-1 text-[13px] text-gtr-muted">{label}</span>
    </div>
  );
}

export function AddSong() {
  const router = useRouter();
  const params = useSearchParams();
  const own = useOwnSongs().data;
  const [tab, setTab] = useState<Tab>('paste');
  const [text, setText] = useState('');
  const [origin, setOrigin] = useState<Origin>(PASTED);
  // What you typed over the app's guesses; null keeps the guess.
  const [edits, setEdits] = useState<Partial<Fields>>(() => (params.get('title') ? { title: params.get('title')! } : {}));
  const [step, setStep] = useState<Step>({ kind: 'paste' });
  const [draft, setDraft] = useState<{ from: string; sections: Section<Chord>[] } | null>(null);
  const [chordAt, setChordAt] = useState<Spot | null>(null);
  const [naming, setNaming] = useState<number | null>(null);
  const [sameTitleOpen, setSameTitleOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const guess = useMemo(() => (text.trim() ? importPaste(text) : null), [text]);
  const pasted = useMemo(() => {
    if (!guess || !edits.key) return guess;
    const sounding = parseKey(edits.key);
    return sounding ? importPaste(text, { key: shapeKeyFor(sounding, guess.capo) }) : guess;
  }, [guess, text, edits.key]);

  const fields: Fields = {
    title: edits.title ?? pasted?.title ?? '',
    artist: edits.artist ?? pasted?.artist ?? '',
    key: edits.key ?? (pasted ? keyName(pasted.soundingKey) : 'C'),
    time: edits.time ?? pasted?.time ?? '4/4',
    tempo: edits.tempo ?? (pasted?.tempo ? String(pasted.tempo) : ''),
  };

  // The draft follows the paste until you check it; edits on the check screen survive a look back.
  const draftKey = `${text}\u0000${edits.key ?? ''}`;
  const sections = useMemo(() => (draft && draft.from === draftKey ? draft.sections : (pasted?.sections ?? [])), [draft, draftKey, pasted]);
  const doubts = useMemo(() => (pasted ? openDoubts(sections, pasted.key) : []), [sections, pasted]);
  const keyNotes = useMemo(() => (pasted ? sectionKeyNotes(sections, pasted.key) : []), [sections, pasted]);
  const lang = useMemo(() => guessLanguage(sections), [sections]);
  const edit = (next: Section<Chord>[]) => setDraft({ from: draftKey, sections: next });

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step.kind]);

  const loadText = (next: string, from: Origin, extra: { title?: string; artist?: string; key?: string } = {}) => {
    setText(next);
    setOrigin(from);
    setDraft(null);
    setEdits((e) => ({ ...e, key: extra.key, ...(extra.title ? { title: extra.title } : {}), ...(extra.artist ? { artist: extra.artist } : {}) }));
    setTab('paste');
  };

  const capoText = pasted?.capo ? `${uKey(pasted.displayKey)} shapes, capo ${pasted.capo}` : '';
  let keyHint = '';
  if (pasted) {
    const confidence = pasted.candidates[0]?.confidence ?? 0;
    const from = edits.key ? 'Set by you' : pasted.keySource === 'chart' ? 'From the chart' : 'From the chords';
    if (!edits.key && pasted.keySource === 'none') keyHint = 'No chords yet';
    else if (!edits.key && pasted.keySource === 'detected' && confidence < 0.25) keyHint = `A guess from the chords${capoText ? `: ${capoText}` : ''}. Check it against the recording.`;
    else keyHint = capoText ? `${from}: ${capoText}` : from;
  }
  const timeHint = edits.time ? 'Set by you' : pasted?.timeGuessed ? 'A guess' : 'From the chart';

  const summary = pasted
    ? [fields.artist.trim() ? `${fields.artist.trim()}.` : '', `Sounds in ${uKey(pasted.soundingKey)}${capoText ? `: ${capoText}` : ''}.`, `${fields.time}.`]
        .filter(Boolean)
        .join(' ')
    : '';
  // "Tab kept under the Intro.": the parts written out with tab, not their copies.
  const withTab = Array.from(new Set(sections.filter((s) => s.tab?.length && !s.again).map((s) => s.name)));
  const tabText = withTab.length ? ` Tab kept under the ${withTab.length === 1 ? withTab[0] : `${withTab.slice(0, -1).join(', ')} and ${withTab[withTab.length - 1]}`}.` : '';
  const detail = pasted ? `Numbers count from ${uKey(pasted.key)}.${tabText}` : '';

  const song = () =>
    draftToSong(
      {
        title: fields.title,
        artist: fields.artist,
        sections,
        key: pasted!.key,
        soundingKey: pasted!.soundingKey,
        capo: pasted!.capo,
        tempo: fields.tempo ? Number(fields.tempo) : null,
        time: fields.time,
        lang,
      },
      { ...origin, source: origin.source === 'paste' && looksLikeChordPro(text) ? 'chordpro' : origin.source },
      (k) => keyName(k),
    );

  const finish = async (save: () => Promise<GuitarSong>) => {
    setSaving(true);
    try {
      const saved = await save();
      router.push(`/song?id=${saved.id}`);
    } finally {
      setSaving(false);
    }
  };

  const matches = useMemo(() => sameTitle(own ?? [], fields.title), [own, fields.title]);
  const onSave = () => {
    if (!pasted || !fields.title.trim()) {
      setStep({ kind: 'paste' });
      return;
    }
    if (matches.length) setSameTitleOpen(true);
    else void finish(() => createSong(song()));
  };

  const content = () => {
    if (step.kind === 'split' && pasted && sections[step.index]) {
      return (
        <>
          <Header label="Check the chart" onBack={() => setStep({ kind: 'check' })} />
          <SplitStep
            key={step.index}
            sections={sections}
            index={step.index}
            songKey={pasted.key}
            onSplit={(cuts) => {
              edit(splitSection(sections, step.index, cuts));
              setStep({ kind: 'check' });
            }}
            onJoin={(withNext) => {
              edit(joinWithNext(sections, withNext ? step.index : step.index - 1));
              setStep({ kind: 'check' });
            }}
          />
        </>
      );
    }
    if (step.kind === 'check' && pasted) {
      return (
        <>
          <Header label="Add a song" onBack={() => setStep({ kind: 'paste' })} />
          <CheckStep
            title={fields.title}
            summary={summary}
            detail={detail}
            sections={sections}
            songKey={pasted.key}
            doubts={doubts}
            keyNotes={keyNotes}
            onKeep={(i) => edit(keepSection(sections, i))}
            onDropTab={(i) => edit(dropTab(sections, i))}
            onName={setNaming}
            onChord={setChordAt}
            onSave={onSave}
            saving={saving}
          />
        </>
      );
    }
    return (
      <>
        <Header label="Songs" href="/songs" />
        <h1 className="mt-1 font-display text-[30px] font-extrabold leading-tight">Add a song</h1>
        <Segmented
          label="Get the chart from"
          className="mt-3 !h-12"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'paste', label: 'Paste' },
            { value: 'link', label: 'Link' },
            { value: 'setmanager', label: 'Set manager' },
          ]}
        />
        {tab === 'paste' ? (
          <PasteStep
            text={text}
            onText={(t) => {
              setText(t);
              setDraft(null);
              if (!t) loadText('', PASTED);
            }}
            pasted={pasted}
            fields={fields}
            onField={(f) => setEdits((e) => ({ ...e, ...f }))}
            keyHint={keyHint}
            timeHint={timeHint}
            onOpenFile={(t) => loadText(t, { ...PASTED, source: 'chordpro' })}
            onCheck={() => {
              if (!draft || draft.from !== draftKey) setDraft({ from: draftKey, sections: pasted?.sections ?? [] });
              setStep({ kind: 'check' });
            }}
            note={origin.note}
          />
        ) : (
          <div className="mt-6">
            {tab === 'link' ? (
              <LinkTab
                onLoaded={(t, url, pageTitle) =>
                  loadText(t, { source: 'link', sourceUrl: url, setManagerSongVersionId: null, note: `From ${new URL(url).hostname}. Check it, then save.` }, { title: pageTitle })
                }
                onPaste={() => setTab('paste')}
              />
            ) : null}
            {tab === 'setmanager' ? (
              <SetManagerTab
                onLoaded={(t, s) =>
                  loadText(
                    t,
                    { source: 'setmanager', sourceUrl: null, setManagerSongVersionId: s.versionId, note: 'From the set manager. Check it, then save.' },
                    { title: s.title, artist: s.artist ?? undefined, key: s.key ?? undefined },
                  )
                }
              />
            ) : null}
          </div>
        )}
      </>
    );
  };

  const doubtAt = chordAt ? doubts.find((d) => sameSpot(d, chordAt)) : undefined;
  const namingSection = naming !== null ? sections[naming] : undefined;

  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-2xl flex-col px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-3">
      {content()}

      {chordAt && pasted && sections[chordAt.section] ? (
        <ChordSheet
          key={`${chordAt.section}-${chordAt.line}-${chordAt.segment}`}
          sections={sections}
          at={chordAt}
          doubt={doubtAt}
          songKey={pasted.key}
          onChange={(chord, everywhere) => {
            edit(setChord(sections, chordAt, chord, everywhere));
            setChordAt(null);
          }}
          onClose={() => setChordAt(null)}
        />
      ) : null}

      {naming !== null && namingSection ? (
        <NameSheet
          key={naming}
          section={namingSection}
          lang={lang}
          canSplit={namingSection.lines.length > 1 || sections.length > 1}
          onName={(name, repeat) => {
            edit(renameSection(sections, naming, name, repeat));
            setNaming(null);
          }}
          onSplit={() => {
            setStep({ kind: 'split', index: naming });
            setNaming(null);
          }}
          onClose={() => setNaming(null)}
        />
      ) : null}

      {sameTitleOpen && pasted && matches.length ? (
        <SameTitleSheet
          title={fields.title.trim()}
          matches={matches}
          paste={{ key: keyName(pasted.soundingKey), artist: fields.artist.trim(), sub: capoText || `${sections.filter((s) => !isUnsure(s)).length} sections` }}
          saving={saving}
          onAdd={() => void finish(() => createSong(song()))}
          onReplace={(target) => void finish(() => updateSong(target, replacement(song())))}
          onClose={() => setSameTitleOpen(false)}
        />
      ) : null}
    </main>
  );
}

function LinkTab({ onLoaded, onPaste }: { onLoaded: (text: string, url: string, title?: string) => void; onPaste: () => void }) {
  const { status } = useSession();
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (status === 'unauthenticated') {
    return (
      <div>
        <Tip lead="Sign in to import from a link.">Or copy the chart from the page and paste it.</Tip>
        <PillLink href="/signin?callbackUrl=/songs/new" className="mt-3">
          Sign in
        </PillLink>
      </div>
    );
  }

  const fetchChart = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/guitar/fetch-chart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body?.error?.message ?? 'That page couldn’t be read. Copy the chart and paste it instead.');
        return;
      }
      onLoaded(body.data.text, body.data.url, body.data.title);
    } catch {
      setError('You look offline. Copy the chart and paste it instead.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void fetchChart();
      }}
    >
      <TextField label="Link to a chart" type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" required />
      <PrimaryButton type="submit" disabled={!url.trim() || loading}>
        {loading ? 'Getting the chart…' : 'Get the chart'}
      </PrimaryButton>
      {error ? (
        <div className="flex flex-col gap-3">
          <p className="rounded-tile border-l-[6px] border-gtr-cherry bg-gtr-card px-4 py-3 text-[15px] font-semibold text-gtr-ink" role="alert">
            {error}
          </p>
          <SecondaryButton onClick={onPaste}>Paste it instead</SecondaryButton>
        </div>
      ) : (
        <Tip>
          Works with pages that share charts openly. Sites like Ultimate Guitar and SongSelect don’t allow apps to read
          them, so copy and paste from those instead.
        </Tip>
      )}
    </form>
  );
}

interface SmSong {
  id: string;
  title: string;
  artist: string | null;
}

interface Picked {
  title: string;
  artist: string | null;
  versionId: string;
  key: string | null;
}

function SetManagerTab({ onLoaded }: { onLoaded: (text: string, song: Picked) => void }) {
  const { status } = useSession();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SmSong[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'authenticated') return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/songs?limit=30&sortBy=title&search=${encodeURIComponent(query.trim())}`, { signal: ctrl.signal });
        const body = await res.json();
        setResults(res.ok ? (body.data as SmSong[]) : []);
      } catch {
        if (!ctrl.signal.aborted) setMessage('Couldn’t reach the set manager. Are you online?');
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query, status]);

  if (status === 'unauthenticated') {
    return (
      <div>
        <Tip lead="Sign in to use songs from the set manager.">Your songs there show up here to practice.</Tip>
        <PillLink href="/signin?callbackUrl=/songs/new" className="mt-3">
          Sign in
        </PillLink>
      </div>
    );
  }

  const open = async (song: SmSong) => {
    setMessage(null);
    setOpening(song.id);
    try {
      const res = await fetch(`/api/songs/${song.id}`);
      const body = await res.json();
      const versions = (body.data?.versions ?? []) as Array<{ id: string; name: string; defaultKey: string | null; chordSheet: { id: string } | null }>;
      for (const v of versions.filter((x) => x.chordSheet)) {
        const sheetRes = await fetch(`/api/song-versions/${v.id}/chord-sheet`);
        if (!sheetRes.ok) continue;
        const sheet = (await sheetRes.json()).data as { chordText: string | null; originalKey: string | null };
        if (sheet.chordText?.trim()) {
          const key = sheet.originalKey ?? v.defaultKey;
          onLoaded(sheet.chordText, { title: song.title, artist: song.artist, versionId: v.id, key: key && parseKey(key) ? keyName(parseKey(key)!) : null });
          return;
        }
      }
      setMessage(`“${song.title}” has no typed chord chart in the set manager. If it has a PDF, copy the chords from it and paste them.`);
    } catch {
      setMessage('Couldn’t open that song. Try again.');
    } finally {
      setOpening(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-gtr-muted">Search the set manager</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Song title or artist"
          className="h-12 rounded-btn border-2 border-gtr-rule bg-gtr-card px-3.5 text-[18px] font-medium placeholder:text-gtr-faint focus:border-gtr-ink focus:outline-none"
        />
      </label>
      {message ? (
        <p className="rounded-tile border-l-[6px] border-gtr-cherry bg-gtr-card px-4 py-3 text-[15px] font-semibold text-gtr-ink" role="alert">
          {message}
        </p>
      ) : null}
      <ul className={results?.length ? 'overflow-hidden rounded-tile bg-gtr-card' : ''}>
        {(results ?? []).map((s) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => open(s)}
              disabled={opening !== null}
              className="gtr-press flex min-h-[60px] w-full items-center justify-between gap-3 border-b border-gtr-rule px-4 text-left"
            >
              <span>
                <span className="block text-[15px] font-semibold">{s.title}</span>
                {s.artist ? <span className="block text-[13px] text-gtr-muted">{s.artist}</span> : null}
              </span>
              {opening === s.id ? <span className="text-sm text-gtr-muted">Opening…</span> : null}
            </button>
          </li>
        ))}
      </ul>
      {results && !results.length ? <p className="text-[15px] text-gtr-text">No songs match. Try another word, or paste the chart.</p> : null}
    </div>
  );
}
