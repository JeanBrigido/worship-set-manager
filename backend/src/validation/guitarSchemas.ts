import { z } from "zod";

/**
 * Guitar practice songs. The chart mirrors NumberChart in packages/theory:
 * sections of lines of segments, each segment a Nashville number (or none)
 * and the lyric sung over it.
 */

const degreeSchema = z.object({
  degree: z.number().int().min(1).max(7),
  accidental: z.number().int().min(-1).max(1),
});

const numberChordSchema = degreeSchema.extend({
  suffix: z.string().max(16),
  bass: degreeSchema.optional(),
});

const chartSchema = z.object({
  v: z.literal(1),
  sections: z
    .array(
      z.object({
        name: z.string().max(60),
        repeat: z.number().int().min(2).max(8).optional(),
        // Tab pasted with the chart, kept as written: a guide, not graded.
        tab: z
          .array(
            z.object({
              line: z.number().int().min(0).max(79).nullable(),
              shapes: z.string().regex(/^[A-G](#|b)?m?$/).optional(),
              rows: z.array(z.string().max(400)).min(1).max(8),
            })
          )
          .max(16)
          .optional(),
        lines: z
          .array(
            z.object({
              segments: z
                .array(
                  z.object({
                    chord: numberChordSchema.nullable(),
                    lyric: z.string().max(400),
                  })
                )
                .max(40),
            })
          )
          .max(80),
      })
    )
    .max(60),
});

export const guitarSongIdSchema = z.string().uuid();

export const upsertGuitarSongSchema = z.object({
  title: z.string().trim().min(1).max(200),
  artist: z.string().trim().max(200).nullish(),
  key: z.string().regex(/^[A-G](#|b)?m?$/, "Key must look like G, Bb or F#m"),
  capo: z.number().int().min(0).max(11).default(0),
  tempo: z.number().int().min(30).max(300).nullish(),
  timeSignature: z.string().regex(/^\d{1,2}\/\d{1,2}$/).nullish(),
  chart: chartSchema,
  source: z.enum(["paste", "chordpro", "link", "setmanager", "seed"]),
  sourceUrl: z.string().url().max(2000).nullish(),
  setManagerSongVersionId: z.string().uuid().nullish(),
  kind: z.enum(["song", "progression"]).default("song"),
  /** When the device made the change (ISO time). Older writes lose. */
  clientUpdatedAt: z.coerce.date(),
});

export const listGuitarSongsQuerySchema = z.object({
  since: z.coerce.date().optional(),
});

export const deleteGuitarSongSchema = z.object({
  clientUpdatedAt: z.coerce.date().optional(),
});

export type UpsertGuitarSongInput = z.infer<typeof upsertGuitarSongSchema>;

// ---------------------------------------------------------------- practice

/** Small JSON object of practice details; size-capped so a log entry stays a log entry. */
const detailsSchema = z
  .record(z.string(), z.unknown())
  .refine((v) => JSON.stringify(v).length <= 8000, "Details too large");

export const practiceIdSchema = z.string().uuid();

export const upsertPracticeEntrySchema = z.object({
  kind: z.enum(["session", "looper", "fretboard", "warmup", "ear", "song", "lesson", "theory"]),
  startedAt: z.coerce.date(),
  seconds: z.number().int().min(0).max(6 * 3600),
  details: detailsSchema,
  deletedAt: z.coerce.date().nullish(),
  clientUpdatedAt: z.coerce.date(),
});

export const drillStatSchema = z.object({
  box: z.number().int().min(0).max(20),
  due: z.number().int().min(0),
  seen: z.number().int().min(0),
  correct: z.number().int().min(0),
  avgMs: z.number().int().min(0).max(600_000).nullable(),
  last: z.number().int().min(0),
});

export const putDrillStatsSchema = z.object({
  stats: z
    .array(
      z.object({
        itemId: z.string().regex(/^[a-z0-9:_-]{1,64}$/i),
        stat: drillStatSchema,
        clientUpdatedAt: z.coerce.date(),
      })
    )
    .min(1)
    .max(200),
});

/** Progress values kept per key. Keys are the app's storage keys. */
export const PROGRESS_KEYS = [
  "wsm-guitar-course-done",
  "wsm-guitar-course-skipped",
  "gtr-start-v1",
  "gtr-stop-tries-v1",
  "gtr-skill-tries-v1",
  "gtr-heard-v1",
  "gtr-along-v1",
  "gtr-along-bars-v1",
  "gtr-set-runs-v1",
  "gtr-own-sets-v1",
  "gtr-parts-v1",
  "gtr-part-tries-v1",
  "wsm-guitar-week-goal",
  "wsm-guitar-reminder",
  "wsm-guitar-intros-seen",
  "gtr-spine-v1",
  "gtr-sunday-v1",
] as const;

/** One value's JSON can be at most this long (the heard log is the biggest, ~60kb). */
export const PROGRESS_VALUE_MAX = 200_000;

export const putProgressSchema = z.object({
  items: z
    .array(
      z.object({
        key: z.enum(PROGRESS_KEYS),
        value: z.unknown().refine((v) => v !== undefined && JSON.stringify(v).length <= PROGRESS_VALUE_MAX, {
          message: "Value missing or too big",
        }),
        clientUpdatedAt: z.coerce.date(),
      })
    )
    .min(1)
    .max(PROGRESS_KEYS.length),
});
