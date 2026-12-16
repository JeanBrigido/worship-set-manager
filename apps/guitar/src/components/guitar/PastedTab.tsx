'use client';

import { type ReadTab, type TabBlock, type TabItem, readPastedTab } from '@wsm/theory';
import { useEffect, useMemo, useRef, useState } from 'react';

// Celluloid (apps/guitar/DESIGN.md): ink marks on a card, rules for the strings.
const INK = '#1E1B2E';
const MUTED = '#615D77';
const RULE = '#DAD5E3';
const CARD = '#FFFFFF';

const LEFT = 20;
const TOP = 30;
const ROW = 17;
const PAD = 14;
const GAB = "'Gabarito Variable', 'Lexend Variable', sans-serif";
const LEX = "'Lexend Variable', sans-serif";
const ORDER = ['e', 'B', 'G', 'D', 'A', 'E'];

interface Placed {
  x: number;
  kind: string;
  text: string;
  row: number;
}

/**
 * Tab pasted with a chart, drawn as a staff: one bar per block, the chord it
 * was played over above it. Notes sit where the paste put them, so it shows
 * the order of the notes, not their timing. `shift` moves every fret.
 */
export function PastedTab({
  blocks,
  lanes,
  shift = 0,
  label,
}: {
  blocks: readonly TabBlock[];
  lanes: readonly (string | null)[];
  shift?: number;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(318);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setRoom(el.clientWidth - 8));
    ro.observe(el);
    setRoom(el.clientWidth - 8);
    return () => ro.disconnect();
  }, []);

  const read = useMemo(() => blocks.map((b) => readPastedTab(b.rows)), [blocks]);
  const names = useMemo(() => {
    const seen = new Set(read.flatMap((t) => t.strings.map((s) => s.name)));
    return ORDER.filter((n) => seen.has(n));
  }, [read]);

  // A bar is laid out note by note: two notes on one string keep room for
  // their numbers (and a slide or hammer-on between them); notes on different
  // strings only keep their order. `per` adds room by the paste's own spacing,
  // so long gaps stay long when there's space.
  const place = (t: ReadTab, per: number) => {
    const xs = new Map<number, number>();
    const cols = Array.from(
      new Set(
        t.strings.flatMap((s) => s.items.filter((i) => i.kind === 'fret' || i.kind === 'mute' || i.kind === 'bar').map((i) => i.col)),
      ),
    ).sort((x, y) => x - y);
    const wide = (i: TabItem) => (i.kind === 'fret' ? String(Math.max(0, i.fret! + shift)).length * 5 : 4);
    let prev = -1;
    let x = PAD;
    for (const c of cols) {
      let at = prev < 0 ? PAD + c * per : x + 6 + (c - prev) * per;
      for (const st of t.strings) {
        const here = st.items.find((i) => i.col === c && (i.kind === 'fret' || i.kind === 'mute'));
        if (!here) continue;
        const k = st.items.indexOf(here);
        const before = st.items
          .slice(0, k)
          .reverse()
          .find((i) => i.kind === 'fret' || i.kind === 'mute');
        if (!before) continue;
        const marked = st.items.slice(st.items.indexOf(before) + 1, k).some((i) => i.kind !== 'bar');
        at = Math.max(at, xs.get(before.col)! + wide(before) + wide(here) + (marked ? 24 : 8));
      }
      xs.set(c, at);
      x = at;
      prev = c;
    }
    // A slide off the last note needs room after it.
    const off = t.strings.some((st) => {
      const last = st.items[st.items.length - 1];
      return !!last && last.kind !== 'fret' && last.kind !== 'mute' && last.kind !== 'bar';
    });
    const tail = prev < 0 ? 0 : Math.max(0, t.width - prev) * per;
    return { xs, w: x + PAD + (off ? 22 : 0) + tail };
  };
  const avail = room - LEFT - 4;

  // Bars go side by side while they fit, and onto the next line when they don't.
  const lines: number[][] = [];
  let used = Infinity;
  read.forEach((t, k) => {
    const w = place(t, 0).w;
    if (used + w > avail) {
      lines.push([k]);
      used = w;
    } else {
      lines[lines.length - 1]!.push(k);
      used += w;
    }
  });

  const staff = (which: number[], li: number) => {
    // The most extra room per column that still fits the line.
    const total = (per: number) => which.reduce((a, k) => a + place(read[k]!, per).w, 0);
    let lo = 0;
    let hi = 40;
    if (total(0) < avail) {
      for (let n = 0; n < 24; n++) {
        const mid = (lo + hi) / 2;
        if (total(mid) <= avail) lo = mid;
        else hi = mid;
      }
    }
    const laid = which.map((k) => place(read[k]!, lo));
    const width = LEFT + laid.reduce((a, l) => a + l.w, 0) + 4;
    const height = TOP + ROW * (names.length - 1) + 18;

    const parts: JSX.Element[] = [];
    let x0 = LEFT;
    which.forEach((b, n) => {
      const t = read[b]!;
      const bar = laid[n]!;
      const w = bar.w;
      const at = (c: number) => x0 + (bar.xs.get(c) ?? PAD);
      const lane = lanes[b];
      if (lane) {
        parts.push(
          <text key={`l${b}`} x={x0 + 8} y={14} fontFamily={GAB} fontWeight={800} fontSize={13} fill={INK}>
            {lane}
          </text>,
        );
      }
      t.strings.forEach((s) => {
        const row = names.indexOf(s.name);
        if (row < 0) return;
        const y = TOP + row * ROW;
        const notes: Placed[] = [];
        s.items.forEach((item, k) => {
          if (item.kind === 'fret' || item.kind === 'mute') {
            const fret = item.kind === 'fret' ? Math.max(0, item.fret! + shift) : null;
            notes.push({ x: at(item.col), kind: item.kind, text: fret === null ? 'x' : String(fret), row });
            return;
          }
          if (item.kind === 'bar') {
            parts.push(
              <line
                key={`b${b}-${row}-${k}`}
                x1={at(item.col)}
                x2={at(item.col)}
                y1={y - ROW / 2}
                y2={y + ROW / 2}
                stroke={INK}
                strokeWidth={1.5}
              />,
            );
            return;
          }
          // A mark joins the notes either side of it on this string.
          const before = s.items
            .slice(0, k)
            .reverse()
            .find((i) => i.kind === 'fret' || i.kind === 'mute');
          const after = s.items.slice(k + 1).find((i) => i.kind === 'fret' || i.kind === 'mute');
          const a = before ? at(before.col) : at(item.col) - 8;
          const z = after ? at(after.col) : a + 30;
          if (item.kind === 'slide') {
            parts.push(
              <line
                key={`m${b}-${row}-${k}`}
                x1={a + 8}
                x2={z - 8}
                y1={y + 5}
                y2={y - 5}
                stroke={INK}
                strokeWidth={2}
                strokeLinecap="round"
              />,
            );
          } else if (item.kind === 'hammer' || item.kind === 'pull') {
            parts.push(
              <g key={`m${b}-${row}-${k}`}>
                <path d={`M${a + 2} ${y - 10} Q${(a + z) / 2} ${y - 22} ${z - 2} ${y - 10}`} fill="none" stroke={INK} strokeWidth={1.6} />
                <text x={(a + z) / 2} y={y - 20} textAnchor="middle" fontFamily={LEX} fontSize={13} fill={MUTED}>
                  {item.kind === 'hammer' ? 'h' : 'p'}
                </text>
              </g>,
            );
          } else {
            parts.push(
              <text key={`m${b}-${row}-${k}`} x={(a + z) / 2} y={y - 8} textAnchor="middle" fontFamily={LEX} fontSize={13} fill={MUTED}>
                {item.kind === 'bend' ? 'b' : item.kind === 'release' ? 'r' : '~'}
              </text>,
            );
          }
        });
        notes.forEach((n, k) => {
          const w2 = n.text.length > 1 ? 20 : 12;
          parts.push(
            <g key={`n${b}-${row}-${k}`}>
              <rect x={n.x - w2 / 2} y={y - 9} width={w2} height={18} fill={CARD} />
              <text
                x={n.x}
                y={y + 5}
                textAnchor="middle"
                fontFamily={GAB}
                fontWeight={800}
                fontSize={15}
                fill={n.kind === 'mute' ? MUTED : INK}
              >
                {n.text}
              </text>
            </g>,
          );
        });
      });
      x0 += w;
      parts.push(
        <line
          key={`e${b}`}
          x1={x0}
          x2={x0}
          y1={TOP}
          y2={TOP + ROW * (names.length - 1)}
          stroke={INK}
          strokeWidth={b === read.length - 1 ? 2.5 : 1.5}
        />,
      );
    });

    return (
      <svg key={li} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="block">
        {names.map((nm, r) => (
          <g key={nm}>
            <line x1={LEFT} x2={width - 4} y1={TOP + r * ROW} y2={TOP + r * ROW} stroke={RULE} strokeWidth={1.5} />
            <text x={2} y={TOP + r * ROW + 4.5} fontFamily={LEX} fontSize={13} fill={MUTED}>
              {nm}
            </text>
          </g>
        ))}
        <line x1={LEFT} x2={LEFT} y1={TOP} y2={TOP + ROW * (names.length - 1)} stroke={INK} strokeWidth={1.5} />
        {parts}
      </svg>
    );
  };

  const desc = `${label}. ${blocks.length === 1 ? 'One bar' : `${blocks.length} bars`} on the ${names.join(', ')} strings.`;
  return (
    <div ref={box} className="-mx-1 overflow-x-auto px-1" role="img" aria-label={desc}>
      <div className="flex flex-col gap-1">{lines.map(staff)}</div>
    </div>
  );
}
