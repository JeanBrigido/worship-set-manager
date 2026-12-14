'use client';

import { chartChords, chartToChordPro, importChart, keyName, parseKey, toChordChart } from '@wsm/theory';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { KeySelect } from '@/components/guitar/KeySelect';
import { BackLink, Page, PageTitle, PrimaryButton, TextField, Tip } from '@/components/guitar/ui';
import { updateSong, useSong } from '@/lib/guitar/songs';
import { songKeyOf } from '@/lib/guitar/viewPrefs';

/** Chart text in the given key, without metadata (that has its own fields). */
function chartText(chart: Parameters<typeof toChordChart>[0], key: string): string {
  return chartToChordPro(toChordChart(chart, songKeyOf(key)));
}

export function EditView({ id }: { id: string }) {
  const router = useRouter();
  const { data: song, loaded } = useSong(id);
  const [form, setForm] = useState<{
    title: string;
    artist: string;
    key: string;
    capo: number;
    tempo: string;
    time: string;
    text: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (song && !form) {
      setForm({
        title: song.title,
        artist: song.artist ?? '',
        key: song.key,
        capo: song.capo,
        tempo: song.tempo ? String(song.tempo) : '',
        time: song.timeSignature ?? '',
        text: chartText(song.chart, song.key),
      });
    }
  }, [song, form]);

  if (!loaded || (song && !form)) return <Page>{null}</Page>;
  if (!song || !form) {
    return (
      <Page>
        <BackLink href="/guitar/songs" label="Back to songs" />
        <PageTitle>Song not found</PageTitle>
      </Page>
    );
  }

  const parsed = importChart(form.text, { key: songKeyOf(form.key) });
  const chordCount = chartChords(parsed.chart.sections).length;
  const tempo = form.tempo ? Number(form.tempo) : null;
  const tempoOk = tempo === null || (Number.isInteger(tempo) && tempo >= 30 && tempo <= 300);
  const timeOk = !form.time || /^\d{1,2}\/\d{1,2}$/.test(form.time);
  const canSave = form.title.trim() && chordCount > 0 && tempoOk && timeOk && !saving;

  /** Changing the key rewrites the chords in the new key, so the numbers stay the same. */
  const changeKey = (next: string) => {
    const current = importChart(form.text, { key: songKeyOf(form.key) });
    setForm({ ...form, key: next, text: chartText(current.chart, next) });
  };

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const saved = await updateSong(song, {
        title: form.title.trim(),
        artist: form.artist.trim() || null,
        key: keyName(parseKey(form.key) ?? songKeyOf(song.key)),
        capo: form.capo,
        tempo,
        timeSignature: form.time || null,
        chart: parsed.chart,
      });
      router.replace(`/guitar/song?id=${saved.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page className="pb-16">
      <BackLink href={`/guitar/song?id=${song.id}`} label={`Back to ${song.title}`} />
      <PageTitle>{song.builtIn ? 'Edit a copy' : 'Edit song'}</PageTitle>
      {song.builtIn ? (
        <p className="mt-3 text-[15px] text-gtr-text">Built-in songs stay as they are. Saving makes your own copy.</p>
      ) : null}

      <div className="mt-6 flex flex-col gap-5">
        <TextField label="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <TextField label="Artist" value={form.artist} onChange={(e) => setForm({ ...form, artist: e.target.value })} placeholder="Optional" />
        <div className="grid grid-cols-2 gap-3">
          <KeySelect label="Key" value={form.key} onChange={changeKey} />
          <label className="flex flex-col gap-1.5">
            <span className="text-[15px] font-bold">Capo</span>
            <select
              value={form.capo}
              onChange={(e) => setForm({ ...form, capo: Number(e.target.value) })}
              className="h-12 rounded-xl border-[1.5px] border-gtr-rule2 bg-white px-3 text-[17px] font-bold focus:border-gtr-ink focus:outline-none"
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i}>
                  {i === 0 ? 'No capo' : `Capo ${i}`}
                </option>
              ))}
            </select>
          </label>
          <TextField
            label="Tempo"
            inputMode="numeric"
            value={form.tempo}
            onChange={(e) => setForm({ ...form, tempo: e.target.value.replace(/\D/g, '') })}
            placeholder="bpm"
            hint={tempoOk ? undefined : '30 to 300'}
          />
          <TextField label="Time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} placeholder="4/4" hint={timeOk ? undefined : 'Like 4/4 or 6/8'} />
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[15px] font-bold">Chart in {keyName(songKeyOf(form.key), 'unicode')}</span>
          <textarea
            value={form.text}
            onChange={(e) => setForm({ ...form, text: e.target.value })}
            rows={16}
            spellCheck={false}
            autoCapitalize="off"
            className="rounded-[14px] border-[1.5px] border-gtr-rule2 bg-white p-3.5 font-mono text-[15px] leading-snug focus:border-gtr-ink focus:outline-none"
          />
          <span className="text-sm text-gtr-muted">
            {parsed.chart.sections.length} sections, {chordCount} chords.
          </span>
        </label>
        <Tip>
          Chords go in square brackets just before the syllable they land on, like [G]Amazing. A line like {'{c: Chorus}'}
          starts a section.
        </Tip>
        <PrimaryButton onClick={save} disabled={!canSave}>
          {song.builtIn ? 'Save my copy' : 'Save changes'}
        </PrimaryButton>
      </div>
    </Page>
  );
}
