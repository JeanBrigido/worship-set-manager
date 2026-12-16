/**
 * The old progress keys and the atom each one counts toward, for
 * `migrateOldProgress` (see migrate.ts for the key forms). Written against the
 * real catalog in atoms.ts; migrateMap.test.ts checks every atom id exists.
 *
 * Sources:
 * - course:<lessonId>        lessons in course/course.ts
 * - drill:<idPrefix>         fretDrill.ts (fret:s:<string>, fret:n:<string>:<fret>),
 *                            keyDrill.ts (keys:<key>:<f|r>:<number>), capoDrill.ts (capo:…)
 * - road:<skillId>           roads/roads.ts SKILLS
 * - tempo:<changeId>         practice/tempo.ts TEMPO_CHANGES
 * - ear:<drillId>:<level>    practice/earLevels.ts (find1, chords, key); every
 *                            learner starts at level 1, so only level 2 and up count
 *
 * Lessons with no atom (level checks, spontaneous worship) are left out.
 */
export const MIGRATION_MAP: Record<string, string> = {
  // Course lessons.
  'course:numbers': 'numbers-g-d',
  'course:four-chords': 'numbers-g-d',
  'course:hear-1': 'hear-home',
  'course:beat-1': 'pulse',
  'course:capo': 'capo-math',
  'course:chart': 'chart-symbols',
  'course:hammer': 'sus-add9',
  'course:partials': 'triads-top-major',
  'course:fills': 'fills-land-1',
  'course:eighths': 'eighths-70',
  'course:dynamics': 'dynamics',
  'course:chuck': 'muted-chuck',
  'course:pushes': 'pushes',
  'course:three': 'songs-in-three',
  'course:hear-4-5': 'bass-motion',
  'course:hear-6m': 'chord-numbers-ear',
  'course:by-ear': 'song-chart-ear',
  'course:notes-low': 'notes-e-string',
  'course:barre': 'barre-chords',
  'course:higher': 'barre-any-root',
  'course:scale-box': 'major-pentatonic',
  'course:box-move': 'major-pentatonic',
  'course:box-six': 'minor-pent-6m',
  'course:box-two': 'major-positions',
  'course:answer-fills': 'fills-on-triads',
  'course:space': 'pads-holds',
  'course:out-of-way': 'register',
  'course:holds': 'pads-holds',

  // Drill items: the longest matching prefix wins.
  'drill:fret:s:': 'string-names',
  'drill:fret:n:0:': 'notes-e-string',
  'drill:fret:n:1:': 'notes-a-string',
  'drill:fret:n:': 'notes-all-strings',
  'drill:keys:G:': 'numbers-g-d',
  'drill:keys:D:': 'numbers-g-d',
  'drill:keys:A:': 'numbers-a-e-c',
  'drill:keys:E:': 'numbers-a-e-c',
  'drill:keys:C:': 'numbers-a-e-c',
  'drill:keys:': 'numbers-all-keys',
  'drill:capo:': 'capo-math',

  // Road skills, clean at tempo.
  'road:fill-answer': 'fills-on-triads',
  'road:fill-climb': 'fills-land-1',
  'road:fill-ring': 'pads-holds',
  'road:trem-one': 'requinto-tremolo',
  'road:trem-melody': 'requinto-tremolo',
  'road:trem-across': 'requinto-tremolo',
  'road:thirds': 'requinto-thirds-sixths',
  'road:sixths': 'requinto-thirds-sixths',
  'road:trio-intro': 'requinto-trio-intro',
  'road:ranchera': 'vals-ranchera',
  'road:corrido': 'polka-corrido',
  'road:polka': 'polka-corrido',
  'road:bolero': 'bolero',
  'road:huapango': 'huapango',
  'road:cumbia': 'cumbia',

  // The tempo ladder's changes: all open-chord changes.
  'tempo:G-C': 'open-changes',
  'tempo:G-D': 'open-changes',
  'tempo:G-Em': 'open-changes',
  'tempo:Em-C': 'open-changes',
  'tempo:C-D': 'open-changes',
  'tempo:D-G': 'open-changes',
  'tempo:D-A': 'open-changes',
  'tempo:D-Bm': 'open-changes',
  'tempo:A-D': 'open-changes',
  'tempo:A-E': 'open-changes',

  // Ear drill levels reached.
  'ear:find1:2': 'hear-home',
  'ear:key:2': 'hear-home',
  'ear:chords:2': 'bass-motion',
  'ear:chords:3': 'chord-numbers-ear',
  'ear:chords:6': 'hear-2m-3m',
};
