import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../prisma";
import {
  deleteGuitarSongSchema,
  guitarSongIdSchema,
  listGuitarSongsQuerySchema,
  upsertGuitarSongSchema,
} from "../validation/guitarSchemas";

type AuthedRequest = Request & { user?: { userId: string } };

const badRequest = (res: Response, message: string, details?: unknown) =>
  res.status(400).json({ error: { message, code: "VALIDATION_ERROR", details } });

/**
 * GET /api/guitar/songs?since=ISO
 * The user's songs changed after `since` (all of them without it), including
 * deleted ones so devices can remove them. `serverTime` is the next cursor.
 */
export async function listGuitarSongs(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const parsed = listGuitarSongsQuerySchema.safeParse(req.query);
    if (!parsed.success) return badRequest(res, "Invalid query", parsed.error.issues);
    const serverTime = new Date();
    const songs = await prisma.guitarSong.findMany({
      where: {
        userId: req.user!.userId,
        ...(parsed.data.since ? { updatedAt: { gt: parsed.data.since } } : { deletedAt: null }),
      },
      orderBy: { updatedAt: "asc" },
    });
    return res.json({ data: { songs, serverTime: serverTime.toISOString() } });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/guitar/songs/:id
 * Creates or replaces a song. The id comes from the device. If the stored
 * copy was edited more recently (by device time), it wins and is returned
 * with `applied: false`.
 */
export async function upsertGuitarSong(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const id = guitarSongIdSchema.safeParse(req.params.id);
    if (!id.success) return badRequest(res, "Invalid song id");
    const body = upsertGuitarSongSchema.safeParse(req.body);
    if (!body.success) return badRequest(res, "Invalid song", body.error.issues);

    const userId = req.user!.userId;
    const existing = await prisma.guitarSong.findUnique({ where: { id: id.data } });
    if (existing && existing.userId !== userId) {
      return res.status(404).json({ error: { message: "Song not found" } });
    }
    if (existing && existing.clientUpdatedAt > body.data.clientUpdatedAt) {
      return res.json({ data: { song: existing, applied: false } });
    }

    const fields = {
      title: body.data.title,
      artist: body.data.artist ?? null,
      key: body.data.key,
      capo: body.data.capo,
      tempo: body.data.tempo ?? null,
      timeSignature: body.data.timeSignature ?? null,
      chart: body.data.chart as Prisma.InputJsonValue,
      source: body.data.source,
      sourceUrl: body.data.sourceUrl ?? null,
      setManagerSongVersionId: body.data.setManagerSongVersionId ?? null,
      kind: body.data.kind,
      clientUpdatedAt: body.data.clientUpdatedAt,
      deletedAt: null,
    };
    const song = await prisma.guitarSong.upsert({
      where: { id: id.data },
      create: { id: id.data, userId, ...fields },
      update: fields,
    });
    return res.status(existing ? 200 : 201).json({ data: { song, applied: true } });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/guitar/songs/:id
 * Soft delete, so other devices learn about it on their next sync.
 */
export async function deleteGuitarSong(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const id = guitarSongIdSchema.safeParse(req.params.id);
    if (!id.success) return badRequest(res, "Invalid song id");
    const body = deleteGuitarSongSchema.safeParse(req.body ?? {});
    if (!body.success) return badRequest(res, "Invalid request", body.error.issues);

    const existing = await prisma.guitarSong.findUnique({ where: { id: id.data } });
    if (!existing || existing.userId !== req.user!.userId) {
      return res.status(404).json({ error: { message: "Song not found" } });
    }
    const when = body.data.clientUpdatedAt ?? new Date();
    if (existing.clientUpdatedAt > when) {
      return res.json({ data: { song: existing, applied: false } });
    }
    const song = await prisma.guitarSong.update({
      where: { id: id.data },
      data: { deletedAt: new Date(), clientUpdatedAt: when },
    });
    return res.json({ data: { song, applied: true } });
  } catch (err) {
    return next(err);
  }
}
