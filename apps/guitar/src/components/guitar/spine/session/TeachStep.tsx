'use client';

import { DEFAULT_GUIDED } from '@/lib/guitar/spine/mastery';
import { PICK_PATH } from '@/lib/guitar/pick';
import { keyName, parseKey } from '@wsm/theory';
import type { AtomDef, PartSong } from '@/lib/guitar/spine/types';
import { PrimaryButton } from '@/components/guitar/ui';
import { TRACK_NAMES, capoAnchor, keysLine } from './runner';
import { TeachDemo } from './TeachDemo';

/** Dashed picks, one per guided question still to come. */
export function GuidedPicks({ n }: { n: number }) {
  return (
    <svg role="img" aria-label={`${n} questions, none done yet`} width={n * 23 + 3} height="24" viewBox={`0 0 ${n * 23 + 3} 24`} className="flex-none">
      {Array.from({ length: n }, (_, k) => (
        <g key={k} transform={`translate(${2 + k * 23},1) scale(0.2)`}>
          <path d={PICK_PATH} fill="#FFFFFF" stroke="#615D77" strokeWidth="9" strokeDasharray="12 9" />
        </g>
      ))}
    </svg>
  );
}

const keyLabel = (key: string) => {
  const k = parseKey(key);
  return k ? keyName(k, 'unicode') : key;
};

/** Capo for any key, taught from a set song: count from the shapes up to Sunday's key. */
function CapoCount({ song, mainShapeKey }: { song: PartSong; mainShapeKey?: string | null }) {
  const a = capoAnchor(song, mainShapeKey);
  if (!a) return <SongLine song={song} />;
  const small = a.tiles.length > 5;
  const last = a.tiles.length - 1;
  return (
    <section
      aria-label={`Count from the shape up to the key: ${a.tiles.map((t) => t.name).join(', ')}. Capo ${a.capo}.`}
      className="mt-3 rounded-tile bg-gtr-card px-4 py-3"
    >
      <div className="text-[13px] font-semibold text-gtr-muted">{a.line}</div>
      <div className={`mt-2.5 flex items-start ${small ? 'gap-1' : 'justify-between'}`} aria-hidden="true">
        {a.tiles.map((t, i) => (
          <div key={t.sub} className="flex items-start">
            {i > 0 && !small ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#615D77" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="mr-3 mt-[19px] flex-none">
                <path d="M9 5l7 7-7 7" />
              </svg>
            ) : null}
            <div className="flex flex-col items-center gap-1">
              <span
                className={`flex items-center justify-center rounded-btn border-2 font-display font-extrabold ${small ? 'h-10 w-10 text-[18px]' : 'h-[52px] w-[52px] text-[22px]'} ${
                  i === last ? 'border-gtr-ink bg-gtr-amber' : i === 0 ? 'border-gtr-ink bg-gtr-pearloid' : 'border-gtr-rule bg-gtr-card'
                }`}
              >
                {t.name}
              </span>
              <span className="whitespace-nowrap text-[13px] text-gtr-muted">{small && i > 0 ? t.sub.replace('fret ', '') : t.sub}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2.5 font-display text-[22px] font-extrabold">Capo {a.capo}</div>
    </section>
  );
}

/** "From Sunday’s set: Cuán grande es Él, in B♭." */
function SongLine({ song }: { song: PartSong }) {
  return (
    <p className="mt-2 text-[13px] font-semibold text-gtr-muted">
      From Sunday’s set: {song.title}, in {keyLabel(song.key)}.
    </p>
  );
}

/**
 * A new skill's teach step: the demo, what to do, why, how you know you've
 * got it, then the guided questions it leads into. Taught from a set song,
 * it opens on that song (for the capo, the count up to Sunday's key), and
 * the questions use this week's keys.
 */
export function TeachStep({
  atom,
  part,
  parts,
  onBack,
  onStart,
  song,
  mainShapeKey,
  keys,
}: {
  atom: AtomDef;
  part: number;
  parts: number;
  onBack: () => void;
  onStart: () => void;
  song?: PartSong;
  /** The main guitar's shapes for the song, when the player's part has no capo. */
  mainShapeKey?: string | null;
  keys?: readonly string[];
}) {
  const n = atom.teach.guided ?? DEFAULT_GUIDED;
  const capo = !!song && atom.id === 'capo-math';
  return (
    <>
      <div className="flex min-h-12 items-center gap-2.5">
        <button type="button" aria-label="Leave the session" onClick={onBack} className="-ml-3 flex h-12 w-12 flex-none items-center justify-center rounded-full text-gtr-ink">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <span className="flex-1 text-[13px] text-gtr-muted">{song ? 'New skill, from Sunday’s set' : `New skill, ${TRACK_NAMES[atom.track]}`}</span>
        <span className="text-[13px] tabular-nums text-gtr-muted">
          Part {part} of {parts}
        </span>
      </div>
      <h1 className="mt-1 font-display text-[30px] font-extrabold leading-[1.1]">{atom.title}</h1>

      {capo ? <CapoCount song={song} mainShapeKey={mainShapeKey} /> : song ? <SongLine song={song} /> : null}

      {atom.teach.demo && !capo ? (
        <div className="mt-3">
          <TeachDemo demo={atom.teach.demo} />
        </div>
      ) : null}

      <dl className="mt-3 rounded-tile bg-gtr-card px-4 py-1">
        <div className="border-b border-gtr-rule py-2.5">
          <dt className="text-[13px] font-semibold text-gtr-muted">Do</dt>
          <dd className="mt-0.5 text-[18px] font-medium leading-[1.4]">{atom.teach.do}</dd>
        </div>
        <div className="border-b border-gtr-rule py-2.5">
          <dt className="text-[13px] font-semibold text-gtr-muted">Why</dt>
          <dd className="mt-0.5 text-[15px] leading-[1.45] text-gtr-text">{atom.teach.why}</dd>
        </div>
        <div className="py-2.5">
          <dt className="text-[13px] font-semibold text-gtr-muted">Got it when</dt>
          <dd className="mt-0.5 text-[15px] leading-[1.45] text-gtr-text">{atom.teach.gotIt}</dd>
        </div>
      </dl>

      <div className="mt-3 flex items-center justify-between gap-3 rounded-tile bg-gtr-card px-4 py-3">
        <div>
          <div className="text-[15px] font-semibold">Then {n} questions</div>
          <div className="text-[13px] text-gtr-muted">{keys?.length ? `In this week’s keys: ${keysLine(keys)}` : 'Hints on, no score'}</div>
        </div>
        <GuidedPicks n={n} />
      </div>

      <div className="mt-auto pt-5">
        <PrimaryButton onClick={onStart} className="w-full">
          Try the {n} questions
        </PrimaryButton>
      </div>
    </>
  );
}
