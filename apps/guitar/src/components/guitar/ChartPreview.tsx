'use client';

import { type ImportedChart, chartChords, keyName, summarizeProgressions } from '@wsm/theory';
import { BarRow } from './Chart';
import { KeySelect } from './KeySelect';

/** What the parser made of a pasted chart, with the key open to correction. */
export function ChartPreview({
  imported,
  onKeyChange,
}: {
  imported: ImportedChart;
  onKeyChange: (key: string) => void;
}) {
  const chordCount = chartChords(imported.chart.sections).length;
  const first = summarizeProgressions(imported.chart)[0];
  const confidence = imported.candidates[0]?.confidence ?? 0;
  const key = keyName(imported.displayKey);

  let keyHint: string;
  if (imported.keySource === 'chart') keyHint = 'Taken from the chart.';
  else if (imported.keySource === 'none') keyHint = 'No chords found yet, so no key.';
  else if (confidence >= 0.25) keyHint = `Worked out from the chords. Change it if it’s wrong.`;
  else keyHint = 'Not sure about this one. Check it against the recording.';

  return (
    <div className="flex flex-col gap-5">
      <KeySelect label="Key" value={key} onChange={onKeyChange} hint={keyHint} />
      <p className="text-[15px] text-gtr-text">
        {imported.chart.sections.length
          ? `${imported.chart.sections.map((s) => s.name).join(', ')}. ${chordCount} chords.`
          : 'Nothing to read yet.'}
      </p>
      {imported.parsed.warnings.map((w) => (
        <p key={w} className="text-[15px] font-semibold text-gtr-mistake">
          {w}
        </p>
      ))}
      {first ? (
        <div>
          <p className="mb-2 text-[15px] font-bold">{first.name} in numbers</p>
          <BarRow chords={first.loop} songKey={imported.key} mode="numbers" flip="" />
        </div>
      ) : null}
    </div>
  );
}
