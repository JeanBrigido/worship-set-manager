/**
 * This Sunday's set, as the practice app sees it: each song in the set's key,
 * the player's own part (second guitar by default), how ready each section is,
 * and which Path skills the songs use. Built from the set manager's upcoming
 * set, the guitar library and the per-section practice store.
 */

/** How ready one section is for Sunday. */
export type SectionState = 'mastered' | 'ready' | 'practicing' | 'new';
/** How ready a song is. 'missing': not in the guitar library yet, so it can't be practised. */
export type SongState = 'mastered' | 'ready' | 'practicing' | 'new' | 'missing';

export interface SundaySection {
  /** Section name from the chart, e.g. 'Chorus'. Unique within a song (repeats merged). */
  name: string;
  /** Position in the chart's section order (first appearance). */
  index: number;
  /** Chord numbers in order, e.g. ['1', '4', '1', '5']. */
  numbers: string[];
  /** The chords as the player fingers them with their capo, e.g. ['D', 'G', 'D', 'A']. */
  shapes: string[];
  /** The chords as they sound in the set key, e.g. ['Bb', 'Eb', 'Bb', 'F']. */
  sounds: string[];
  /** Beats per chord (from the song's bars; one bar per chord when none were set). */
  lengths: number[];
  state: SectionState;
  /** Highest tempo with a clean pass, if any. */
  bestCleanBpm: number | null;
  /** Bar index within the section (0-based) that slipped most in recent passes, if any. */
  hardBar: number | null;
}

export interface SundayPart {
  /** 'second' unless the player set otherwise. */
  role: 'second' | 'main';
  capo: number;
  /** The shapes the player fingers, e.g. 'D'. */
  shapeKey: string;
  /** One line on how to play it, e.g. 'Pick the top three strings in the verses, strum lightly in the choruses.' */
  how: string;
}

export interface SundaySong {
  /** 1-based position in the set. */
  position: number;
  title: string;
  /** GuitarSong id when the song is in the library. */
  songId: string | null;
  /** Set key, e.g. 'Bb'. */
  key: string;
  /** Sunday's tempo: the set manager's bpm, else the song's, else 76. */
  bpm: number;
  beatsPerBar: 3 | 4;
  /** '4/4', '3/4' or '6/8'. */
  time: string;
  /** What the main guitar plays: capo and shapes. */
  main: { capo: number; shapeKey: string };
  /** The player's part (null when the song is missing). */
  part: SundayPart | null;
  sections: SundaySection[];
  state: SongState;
  /** Row line for Today, e.g. 'Bb. Chorus at 64 of 72 BPM' (keys written with ♭/♯ by the screen). */
  line: string;
  /** Path atoms this song uses (capo, songs in three, numbers in its key, second-guitar skills...). */
  skills: string[];
  /** When the song was last run whole (a Sunday run or a play-along), epoch ms; 0 for never. */
  lastRunAt?: number;
}

export interface SundaySet {
  id: string;
  name: string;
  /** ISO date of the service. */
  date: string;
  daysAway: number;
  songs: SundaySong[];
  /** Songs at 'ready' or better. */
  readyCount: number;
  /** Distinct set keys, in set order, e.g. ['D', 'G', 'Bb', 'C']. */
  keys: string[];
  /** Union of the songs' skills. */
  skills: string[];
}

/** One pass of a section loop, recorded by the loop screen. */
export interface LoopPass {
  songId: string;
  section: string;
  bpm: number;
  clean: boolean;
  /** Bar index within the section that slipped, when one did. */
  slipBar?: number | null;
  at: number;
}

/** One whole-song run with the track. */
export interface SongRun {
  songId: string;
  bpm: number;
  /** Share of changes on time, 0..1. */
  onTime: number;
  at: number;
}
