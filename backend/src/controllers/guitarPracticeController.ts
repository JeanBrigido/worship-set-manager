import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../prisma";
import {
  listGuitarSongsQuerySchema as sinceQuerySchema,
  practiceIdSchema,
  putDrillStatsSchema,
  upsertPracticeEntrySchema,
} from "../validation/guitarSchemas";

type AuthedRequest = Request & { user?: { userId: string } };

const badRequest = (res: Response, message: string, details?: unknown) =>
  res.status(400).json({ error: { message, code: "VALIDATION_ERROR", details } });

/**
 * GET /api/guitar/practice?since=ISO
 * Practice log entries changed after `since` (all live ones without it).
 */
export async function listPractice(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const parsed = sinceQuerySchema.safeParse(req.query);
    if (!parsed.success) return badRequest(res, "Invalid query", parsed.error.issues);
    const serverTime = new Date();
    const entries = await prisma.guitarPracticeEntry.findMany({
      where: {
        userId: req.user!.userId,
        ...(parsed.data.since ? { updatedAt: { gt: parsed.data.since } } : { deletedAt: null }),
      },
      orderBy: { updatedAt: "asc" },
    });
    return res.json({ data: { entries, serverTime: serverTime.toISOString() } });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/guitar/practice/:id
 * Creates or updates a log entry; the newer device edit wins.
 */
export async function upsertPractice(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const id = practiceIdSchema.safeParse(req.params.id);
    if (!id.success) return badRequest(res, "Invalid entry id");
    const body = upsertPracticeEntrySchema.safeParse(req.body);
    if (!body.success) return badRequest(res, "Invalid entry", body.error.issues);

    const userId = req.user!.userId;
    const existing = await prisma.guitarPracticeEntry.findUnique({ where: { id: id.data } });
    if (existing && existing.userId !== userId) {
      return res.status(404).json({ error: { message: "Entry not found" } });
    }
    if (existing && existing.clientUpdatedAt > body.data.clientUpdatedAt) {
      return res.json({ data: { entry: existing, applied: false } });
    }
    const fields = {
      kind: body.data.kind,
      startedAt: body.data.startedAt,
      seconds: body.data.seconds,
      details: body.data.details as Prisma.InputJsonValue,
      deletedAt: body.data.deletedAt ?? null,
      clientUpdatedAt: body.data.clientUpdatedAt,
    };
    const entry = await prisma.guitarPracticeEntry.upsert({
      where: { id: id.data },
      create: { id: id.data, userId, ...fields },
      update: fields,
    });
    return res.status(existing ? 200 : 201).json({ data: { entry, applied: true } });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/guitar/drill-stats?since=ISO
 */
export async function listDrillStats(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const parsed = sinceQuerySchema.safeParse(req.query);
    if (!parsed.success) return badRequest(res, "Invalid query", parsed.error.issues);
    const serverTime = new Date();
    const stats = await prisma.guitarDrillStat.findMany({
      where: { userId: req.user!.userId, ...(parsed.data.since ? { updatedAt: { gt: parsed.data.since } } : {}) },
      orderBy: { updatedAt: "asc" },
    });
    return res.json({ data: { stats, serverTime: serverTime.toISOString() } });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/guitar/drill-stats  { stats: [{ itemId, stat, clientUpdatedAt }] }
 * Batch upsert; for each item the newer device edit wins. Returns the stored
 * rows for the items sent.
 */
export async function putDrillStats(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const body = putDrillStatsSchema.safeParse(req.body);
    if (!body.success) return badRequest(res, "Invalid stats", body.error.issues);
    const userId = req.user!.userId;
    const ids = Array.from(new Set(body.data.stats.map((s) => s.itemId)));

    const stored = await prisma.$transaction(async (tx) => {
      const existing = await tx.guitarDrillStat.findMany({ where: { userId, itemId: { in: ids } } });
      const byId = new Map(existing.map((e) => [e.itemId, e]));
      for (const s of body.data.stats) {
        const current = byId.get(s.itemId);
        if (current && current.clientUpdatedAt >= s.clientUpdatedAt) continue;
        const row = await tx.guitarDrillStat.upsert({
          where: { userId_itemId: { userId, itemId: s.itemId } },
          create: { userId, itemId: s.itemId, stat: s.stat, clientUpdatedAt: s.clientUpdatedAt },
          update: { stat: s.stat, clientUpdatedAt: s.clientUpdatedAt },
        });
        byId.set(s.itemId, row);
      }
      return ids.map((id) => byId.get(id)!).filter(Boolean);
    });
    return res.json({ data: { stats: stored } });
  } catch (err) {
    return next(err);
  }
}
