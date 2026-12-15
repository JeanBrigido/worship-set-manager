'use client';

import Link from 'next/link';
import { type ReactNode, useId } from 'react';
import {
  BOARD_W,
  LABEL_BOTTOM,
  boardHeight,
  pathSpots,
  stringPath,
} from '@/lib/guitar/path/layout';
import { CELLULOID, type Celluloid, PICK_PATH } from '@/lib/guitar/pick';

export type NodeState = 'done' | 'here' | 'open' | 'locked';

export interface PathNode {
  key: string;
  name: string;
  sub: string;
  state: NodeState;
  fill: Celluloid;
  /** 0 to 1, for the node you're on. */
  progress: number;
  href?: string;
  onClick?: () => void;
  selected?: boolean;
}

/** The pick outline, nudged down 3 units so its shadow can sit under it. */
const EDGE =
  'M50 109 C40 101 8 65 4 41 C0 17 22 7 50 7 C78 7 100 17 96 41 C92 65 60 101 50 109 Z';

function NodePick({ n, delay }: { n: PathNode; delay: number }) {
  const id = useId().replace(/:/g, '');
  const done = n.state === 'done';
  const here = n.state === 'here';
  const locked = n.state === 'locked';
  const top = 106 - Math.max(0.08, Math.min(1, n.progress)) * 102;
  return (
    <span
      className="gtr-drop inline-block"
      style={{ animationDelay: `${delay}ms` }}
    >
      <svg
        width="60"
        height="66"
        viewBox="-4 -4 108 118"
        aria-hidden="true"
        className={`overflow-visible ${here ? 'gtr-swing' : ''}`}
      >
        <defs>
          <clipPath id={`pn${id}`}>
            <path d={PICK_PATH} />
          </clipPath>
        </defs>
        <path d={EDGE} fill={done || here ? '#00000022' : 'transparent'} />
        <path
          d={PICK_PATH}
          fill={done ? CELLULOID[n.fill] : locked ? '#EEEAF3' : '#FFFFFF'}
        />
        {here ? (
          <rect
            x="0"
            y={top}
            width="100"
            height="110"
            fill={CELLULOID[n.fill]}
            clipPath={`url(#pn${id})`}
          />
        ) : null}
        <path
          d={PICK_PATH}
          fill="none"
          stroke={locked ? '#B7B1C6' : '#1E1B2E'}
          strokeWidth={n.selected ? 8 : 5}
          strokeDasharray={n.state === 'open' || locked ? '9 7' : undefined}
          strokeLinejoin="round"
        />
        {locked ? (
          <path
            d="M38 46v-8a12 12 0 0 1 24 0v8M34 46h32v24H34z"
            fill="none"
            stroke="#615D77"
            strokeWidth="6"
            strokeLinejoin="round"
          />
        ) : null}
        <circle cx="50" cy="14" r="6" fill="#1E1B2E" />
      </svg>
    </span>
  );
}

/**
 * A road as picks hung on strings, in the order they open: done ones in
 * celluloid, yours swinging and filling, open ones dashed, locked ones grey
 * with a lock. The finish sits at the bottom of the board.
 */
export function PathBoard({
  nodes,
  label,
  finish,
}: {
  nodes: PathNode[];
  label: string;
  finish: ReactNode;
}) {
  const spots = pathSpots(nodes.length);
  const h = boardHeight(nodes.length);
  const finishTop = h - 100;
  return (
    <div
      className="relative mx-auto mt-3 rounded-[20px] bg-gtr-card"
      style={{ width: BOARD_W, maxWidth: '100%', height: h }}
    >
      <svg
        width={BOARD_W}
        height={h}
        viewBox={`0 0 ${BOARD_W} ${h}`}
        aria-hidden="true"
        className="absolute left-0 top-0"
      >
        {nodes.slice(1).map((n, i) => {
          const live = n.state !== 'locked';
          return (
            <path
              key={n.key}
              d={stringPath(spots[i]!, spots[i + 1]!)}
              fill="none"
              stroke={live ? '#1E1B2E' : '#B7B1C6'}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={live ? undefined : '6 6'}
              className={live ? 'gtr-string' : ''}
              style={{ animationDelay: `${i * 120}ms` }}
            />
          );
        })}
        {nodes.length ? (
          <path
            d={`M${spots.at(-1)!.x} ${spots.at(-1)!.y + LABEL_BOTTOM} C${spots.at(-1)!.x} ${finishTop - 4} 175 ${finishTop - 14} 175 ${finishTop}`}
            fill="none"
            stroke="#B7B1C6"
            strokeWidth="3"
            strokeDasharray="6 6"
            strokeLinecap="round"
          />
        ) : null}
      </svg>
      <ol aria-label={label}>
        {nodes.map((n, i) => {
          const s = spots[i]!;
          const body = (
            <>
              <NodePick n={n} delay={i * 90} />
              <span className="mt-0.5 line-clamp-2 text-[15px] font-semibold leading-[1.2]">
                {n.name}
              </span>
              <span className="block truncate text-[13px] leading-[1.3] text-gtr-muted">
                {n.sub}
              </span>
            </>
          );
          const cls =
            'block rounded-xl text-center text-gtr-ink no-underline hover:text-gtr-ink';
          const aria = `${n.name}: ${n.sub}`;
          return (
            <li
              key={n.key}
              aria-current={n.state === 'here' ? 'step' : undefined}
              className="absolute"
              style={{
                left: s.x - 75,
                top: s.y,
                width: 150,
                opacity: n.state === 'locked' ? 0.55 : 1,
              }}
            >
              {n.onClick ? (
                <button
                  type="button"
                  onClick={n.onClick}
                  aria-label={aria}
                  aria-pressed={n.selected}
                  className={`${cls} w-full`}
                >
                  {body}
                </button>
              ) : n.href ? (
                <Link href={n.href} aria-label={aria} className={cls}>
                  {body}
                </Link>
              ) : (
                <span aria-label={aria} className={cls}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="absolute inset-x-7" style={{ top: finishTop }}>
        {finish}
      </div>
    </div>
  );
}

/** The finish at the bottom of a board: dashed and locked until it's earned. */
export function PathFinish({
  title,
  sub,
  href,
  open,
}: {
  title: string;
  sub: string;
  href?: string;
  open: boolean;
}) {
  const inner = (
    <>
      {open ? (
        <svg
          width="34"
          height="37"
          viewBox="0 0 100 110"
          aria-hidden="true"
          className="flex-none"
        >
          <path
            d={PICK_PATH}
            fill="#E0942F"
            stroke="#1E1B2E"
            strokeWidth="6"
            strokeLinejoin="round"
          />
        </svg>
      ) : (
        <svg
          width="34"
          height="34"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#615D77"
          strokeWidth="2"
          strokeLinejoin="round"
          aria-hidden="true"
          className="flex-none"
        >
          <path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z" />
        </svg>
      )}
      <span className="min-w-0">
        <span className="block font-display text-[18px] font-extrabold leading-tight">
          {title}
        </span>
        <span className="block text-[13px] leading-snug text-gtr-muted">
          {sub}
        </span>
      </span>
    </>
  );
  const cls = `flex min-h-[76px] items-center gap-3.5 rounded-[20px] border-2 px-4 py-2 text-gtr-ink no-underline hover:text-gtr-ink ${
    open
      ? 'gtr-press border-gtr-ink bg-gtr-card'
      : 'border-dashed border-gtr-wire bg-gtr-lining'
  }`;
  return href ? (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
