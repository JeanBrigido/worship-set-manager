'use client';

import { allKeys, keyName } from '@wsm/theory';

const KEYS = [...allKeys('major'), ...allKeys('minor')];

/** All 24 keys, conventionally spelled, values in ASCII ("Bb", "F#m"). */
export function KeySelect({
  value,
  onChange,
  label,
  hint,
}: {
  value: string;
  onChange: (key: string) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[15px] font-bold">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 rounded-xl border-[1.5px] border-gtr-rule2 bg-white px-3 text-[17px] font-bold focus:border-gtr-ink focus:outline-none"
      >
        <optgroup label="Major">
          {KEYS.filter((k) => k.mode === 'major').map((k) => (
            <option key={keyName(k)} value={keyName(k)}>
              {keyName(k, 'unicode')}
            </option>
          ))}
        </optgroup>
        <optgroup label="Minor (numbered from the relative major)">
          {KEYS.filter((k) => k.mode === 'minor').map((k) => (
            <option key={keyName(k)} value={keyName(k)}>
              {keyName(k, 'unicode')}
            </option>
          ))}
        </optgroup>
      </select>
      {hint ? <span className="text-sm text-gtr-muted">{hint}</span> : null}
    </label>
  );
}
