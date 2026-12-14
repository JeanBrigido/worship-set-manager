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
