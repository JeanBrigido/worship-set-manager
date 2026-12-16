'use client';

import { chartChords, chartToChordPro, importChart, keyName, parseKey, toChordChart } from '@wsm/theory';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useId, useState } from 'react';
import { KeySelect } from '@/components/guitar/KeySelect';
import { BackLink, Missing, Page, PrimaryButton, Tip } from '@/components/guitar/ui';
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
      <Missing
        back="/songs"
        backLabel="Back to songs"
        title="Song not found"
        body="It may have been deleted on another phone."
        action={{ href: '/songs', label: 'Back to songs' }}
      />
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
      router.replace(`/song?id=${saved.id}`);
    } finally {
      setSaving(false);
    }
  };

  const sectionCount = parsed.chart.sections.length;
  const stepTempo = (by: number) => {
    // Below 30 clears the tempo: it's optional.
    if (tempo === null) return setForm({ ...form, tempo: '80' });
    const next = Math.min(300, tempo + by);
    setForm({ ...form, tempo: next < 30 ? '' : String(next) });
  };

  return (
    <Page className="min-h-[100dvh] pb-5">
      <div className="flex min-h-12 items-center gap-2.5">
        <BackLink href={`/song?id=${song.id}`} label={`Back to ${song.title}`} />
        <span className="min-w-0 flex-1 truncate text-[13px] text-gtr-muted">{song.title}</span>
      </div>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{song.builtIn ? 'Edit a copy' : 'Edit song'}</h1>
      {song.builtIn ? (
        <p className="mt-2 text-[15px] leading-normal text-gtr-text">Built-in songs stay as they are. Saving makes your own copy.</p>
      ) : null}

      <div className="mt-6 rounded-tile bg-gtr-card px-4 py-1">
        <InlineField label="Title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
        <InlineField label="Artist" value={form.artist} onChange={(v) => setForm({ ...form, artist: v })} placeholder="Optional" last />
      </div>

      <div className="mt-6 rounded-tile bg-gtr-card px-4 py-1">
        <div className="border-b border-gtr-rule py-3">
          <KeySelect label="Key" value={form.key} onChange={changeKey} />
        </div>
        <StepRow
          label="Capo"
          value={form.capo === 0 ? 'No capo' : `Capo ${form.capo}`}
          downLabel="Capo down a fret"
          upLabel="Capo up a fret"
          onDown={() => setForm({ ...form, capo: Math.max(0, form.capo - 1) })}
          onUp={() => setForm({ ...form, capo: Math.min(11, form.capo + 1) })}
        />
        <StepRow
          label="Tempo"
          value={
            tempo === null ? (
              <span className="text-[15px] font-semibold">No tempo</span>
            ) : (
              <>
                {tempo} <span className="font-gtr text-[13px] font-normal text-gtr-muted">bpm</span>
              </>
            )
          }
          downLabel="Slower"
          upLabel="Faster"
          onDown={() => stepTempo(-1)}
          onUp={() => stepTempo(1)}
          hint={tempoOk ? undefined : '30 to 300'}
        />
        <label className="flex items-center gap-3 pb-3.5 pt-3">
          <span className="flex-1">
            <span className="block text-[13px] font-semibold text-gtr-muted">Time</span>
            <span className="block text-[13px] text-gtr-muted">Like 4/4 or 6/8</span>
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={form.time}
            onChange={(e) => setForm({ ...form, time: e.target.value })}
            placeholder="4/4"
            aria-invalid={!timeOk}
            className={`mr-14 h-12 w-[92px] rounded-btn border-2 bg-gtr-card px-3 text-center font-display text-[22px] font-extrabold text-gtr-ink placeholder:text-gtr-muted focus:border-gtr-ink focus:outline-none ${timeOk ? 'border-gtr-rule' : 'border-gtr-amber'}`}
          />
        </label>
      </div>

      <label htmlFor="chart-text" className="mt-6 block text-[13px] font-semibold text-gtr-muted">
        Chart in {keyName(songKeyOf(form.key), 'unicode')}
      </label>
      <div className="mt-2 rounded-tile bg-gtr-card px-4 pb-3 pt-3.5">
        <textarea
          id="chart-text"
          value={form.text}
          onChange={(e) => setForm({ ...form, text: e.target.value })}
          rows={14}
          spellCheck={false}
          autoCapitalize="off"
          className="block min-h-[300px] w-full resize-y border-0 bg-transparent p-0 font-gtr text-[15px] leading-[1.6] text-gtr-ink focus:outline-none"
        />
        <p className="mt-2.5 border-t border-gtr-rule pt-2.5 text-[13px] tabular-nums text-gtr-muted">
          {sectionCount} {sectionCount === 1 ? 'section' : 'sections'}, {chordCount} {chordCount === 1 ? 'chord' : 'chords'}
        </p>
      </div>
      <Tip lead="Chords go in square brackets" className="mt-3">
        just before the syllable they land on, like [G]Amazing. A line like {'{c: Chorus}'} starts a section.
      </Tip>

      <div className="mt-auto pt-6">
        <PrimaryButton onClick={save} disabled={!canSave} className="w-full">
          {song.builtIn ? 'Save my copy' : 'Save changes'}
        </PrimaryButton>
      </div>
    </Page>
  );
}

/** A label over a borderless 18 value, one row of a card. */
function InlineField({ label, value, onChange, placeholder, last }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; last?: boolean }) {
  return (
    <label className={`block pb-3 pt-2.5 ${last ? '' : 'border-b border-gtr-rule'}`}>
      <span className="block text-[13px] font-semibold text-gtr-muted">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-0.5 block w-full border-0 bg-transparent p-0 text-[18px] font-medium leading-[1.4] text-gtr-ink placeholder:text-gtr-muted focus:outline-none"
      />
    </label>
  );
}

/** A card row: 13 label, then − value + with round Lining buttons. */
function StepRow({
  label,
  value,
  downLabel,
  upLabel,
  onDown,
  onUp,
  hint,
}: {
  label: string;
  value: ReactNode;
  downLabel: string;
  upLabel: string;
  onDown: () => void;
  onUp: () => void;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-2 border-b border-gtr-rule py-3">
      <span className="flex-1">
        <span id={id} className="block text-[13px] font-semibold text-gtr-muted">
          {label}
        </span>
        {hint ? <span className="block text-[13px] text-gtr-muted">{hint}</span> : null}
      </span>
      <RoundStep label={downLabel} onClick={onDown} />
      <output aria-labelledby={id} aria-live="polite" className="w-[92px] whitespace-nowrap text-center font-display text-[22px] font-extrabold tabular-nums">
        {value}
      </output>
      <RoundStep label={upLabel} plus onClick={onUp} />
    </div>
  );
}

function RoundStep({ label, plus, onClick }: { label: string; plus?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="gtr-press flex h-12 w-12 flex-none items-center justify-center rounded-full bg-gtr-lining text-gtr-ink">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
        <path d={plus ? 'M6 12h12M12 6v12' : 'M6 12h12'} />
      </svg>
    </button>
  );
}
