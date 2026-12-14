'use client';

import { importChart, keyName, looksLikeChordPro, parseKey } from '@wsm/theory';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createSong } from '@/lib/guitar/songs';
import type { SongSource } from '@/lib/guitar/types';
import { ChartPreview } from './ChartPreview';
import { BackLink, Page, PageTitle, PrimaryButton, SecondaryButton, Segmented, TextField, Tip } from './ui';

type Tab = 'paste' | 'link' | 'setmanager';

interface Origin {
  source: SongSource;
  sourceUrl: string | null;
  setManagerSongVersionId: string | null;
  note: string | null;
}

const PASTED: Origin = { source: 'paste', sourceUrl: null, setManagerSongVersionId: null, note: null };

export function AddSong() {
  const router = useRouter();
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>('paste');
  const [text, setText] = useState('');
  const [title, setTitle] = useState<string | null>(params.get('title'));
  const [artist, setArtist] = useState<string | null>(null);
  const [keyOverride, setKeyOverride] = useState<string | null>(null);
  const [origin, setOrigin] = useState<Origin>(PASTED);
  const [saving, setSaving] = useState(false);

  const imported = useMemo(() => {
    if (!text.trim()) return null;
    const key = keyOverride ? parseKey(keyOverride) ?? undefined : undefined;
    return importChart(text, { key });
  }, [text, keyOverride]);

  const meta = imported?.parsed.meta;
  const finalTitle = (title ?? meta?.title ?? '').trim();
  const finalArtist = (artist ?? meta?.artist ?? '').trim();
  const hasChords = !!imported && imported.parsed.warnings.length === 0;

  const loadText = (next: string, from: Origin, extra: { title?: string; artist?: string; key?: string } = {}) => {
    setText(next);
    setOrigin(from);
    setKeyOverride(extra.key ?? null);
    if (extra.title) setTitle(extra.title);
    if (extra.artist) setArtist(extra.artist);
    setTab('paste');
  };

  const save = async () => {
    if (!imported || !finalTitle) return;
    setSaving(true);
    try {
      const source: SongSource = origin.source === 'paste' && looksLikeChordPro(text) ? 'chordpro' : origin.source;
      const song = await createSong({
        title: finalTitle,
        artist: finalArtist || null,
        key: keyName(imported.displayKey),
        capo: meta?.capo && meta.capo <= 11 ? meta.capo : 0,
        tempo: meta?.tempo && meta.tempo >= 30 && meta.tempo <= 300 ? meta.tempo : null,
        timeSignature: meta?.time && /^\d{1,2}\/\d{1,2}$/.test(meta.time) ? meta.time : null,
        chart: imported.chart,
        source,
        sourceUrl: origin.sourceUrl,
        setManagerSongVersionId: origin.setManagerSongVersionId,
        kind: 'song',
      });
      router.push(`/guitar/song?id=${song.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page className="pb-16">
      <BackLink href="/guitar/songs" label="Back to songs" />
      <PageTitle>Add a song</PageTitle>

      <Segmented
        label="Get the chart from"
        className="mt-6"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'paste', label: 'Paste' },
          { value: 'link', label: 'Link' },
          { value: 'setmanager', label: 'Set manager' },
        ]}
      />

      <div className="mt-6">
        {tab === 'paste' ? <PasteTab text={text} note={origin.note} onText={(t) => (t ? setText(t) : loadText('', PASTED))} onFile={(t) => loadText(t, { ...PASTED, source: 'chordpro' })} /> : null}
        {tab === 'link' ? <LinkTab onLoaded={(t, url, pageTitle) => loadText(t, { source: 'link', sourceUrl: url, setManagerSongVersionId: null, note: `From ${new URL(url).hostname}. Check it, then save.` }, { title: pageTitle })} onPaste={() => setTab('paste')} /> : null}
        {tab === 'setmanager' ? (
          <SetManagerTab
            onLoaded={(t, s) =>
              loadText(t, { source: 'setmanager', sourceUrl: null, setManagerSongVersionId: s.versionId, note: 'From the set manager. Check it, then save.' }, { title: s.title, artist: s.artist ?? undefined, key: s.key ?? undefined })
            }
          />
        ) : null}
      </div>

      {imported && tab === 'paste' ? (
        <div className="mt-8 flex flex-col gap-5 border-t border-gtr-rule pt-6">
          <TextField label="Title" value={title ?? meta?.title ?? ''} onChange={(e) => setTitle(e.target.value)} placeholder="Song title" />
          <TextField label="Artist" value={artist ?? meta?.artist ?? ''} onChange={(e) => setArtist(e.target.value)} placeholder="Optional" />
          <ChartPreview imported={imported} onKeyChange={setKeyOverride} />
          <PrimaryButton onClick={save} disabled={!finalTitle || !hasChords || saving} className="mt-2">
            Save song
          </PrimaryButton>
          {!finalTitle ? <p className="-mt-2 text-sm text-gtr-muted">Give it a title to save it.</p> : null}
        </div>
      ) : null}
    </Page>
  );
}

function PasteTab({
  text,
  note,
  onText,
  onFile,
}: {
  text: string;
  note: string | null;
  onText: (t: string) => void;
  onFile: (t: string) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-3">
      {note ? <p className="text-[15px] font-semibold text-gtr-ink">{note}</p> : null}
      <label className="flex flex-col gap-1.5">
        <span className="text-[15px] font-bold">Chart</span>
        <textarea
          value={text}
          onChange={(e) => onText(e.target.value)}
          rows={12}
          spellCheck={false}
          autoCapitalize="off"
          placeholder={'Chords above lyrics, or ChordPro:\n\nVerse 1\nG          C        G\nAmazing grace, how sweet the sound'}
          className="min-h-[240px] rounded-[14px] border-[1.5px] border-gtr-rule2 bg-white p-3.5 font-mono text-[15px] leading-snug placeholder:text-gtr-faint focus:border-gtr-ink focus:outline-none"
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <SecondaryButton onClick={() => fileRef.current?.click()}>Open a ChordPro file</SecondaryButton>
        <input
          ref={fileRef}
          type="file"
          accept=".cho,.crd,.chopro,.chordpro,.pro,.txt,text/plain"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (file && file.size < 512_000) onFile(await file.text());
            e.target.value = '';
          }}
        />
      </div>
      {!text ? (
        <Tip lead="Tip.">
          From SongSelect, download the ChordPro file and open it here. From anywhere else, copy the chords and lyrics and
          paste them. Keep each chord line directly above its lyric line.
        </Tip>
      ) : null}
    </div>
  );
}

function LinkTab({ onLoaded, onPaste }: { onLoaded: (text: string, url: string, title?: string) => void; onPaste: () => void }) {
  const { status } = useSession();
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (status === 'unauthenticated') {
    return (
      <Tip lead="Sign in to import from a link.">
        Or copy the chart from the page and paste it. <Link href="/auth/signin?callbackUrl=/guitar/songs/new">Sign in</Link>
      </Tip>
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
          <p className="text-[15px] font-semibold text-gtr-mistake" role="alert">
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
      <Tip lead="Sign in to use songs from the set manager.">
        <Link href="/auth/signin?callbackUrl=/guitar/songs/new">Sign in</Link>
      </Tip>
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
        <span className="text-[15px] font-bold">Search the set manager</span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Song title or artist"
          className="h-12 rounded-xl border-[1.5px] border-gtr-rule2 bg-white px-3.5 text-[17px] placeholder:text-gtr-faint focus:border-gtr-ink focus:outline-none"
        />
      </label>
      {message ? (
        <p className="text-[15px] font-semibold text-gtr-mistake" role="alert">
          {message}
        </p>
      ) : null}
      <ul>
        {(results ?? []).map((s) => (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => open(s)}
              disabled={opening !== null}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 border-b border-gtr-rule text-left"
            >
              <span>
                <span className="block text-[17px] font-semibold">{s.title}</span>
                {s.artist ? <span className="block text-sm text-gtr-muted">{s.artist}</span> : null}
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
