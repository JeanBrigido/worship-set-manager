import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../prisma";
import { listGuitarSongsQuerySchema as sinceQuerySchema, putProgressSchema } from "../validation/guitarSchemas";

type AuthedRequest = Request & { user?: { userId: string } };

const badRequest = (res: Response, message: string, details?: unknown) =>
  res.status(400).json({ error: { message, code: "VALIDATION_ERROR", details } });

/**
 * GET /api/guitar/progress?since=ISO
 * The user's progress values changed after `since` (all of them without it).
 */
export async function listProgress(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const parsed = sinceQuerySchema.safeParse(req.query);
    if (!parsed.success) return badRequest(res, "Invalid query", parsed.error.issues);
    const serverTime = new Date();
    const items = await prisma.guitarProgress.findMany({
      where: { userId: req.user!.userId, ...(parsed.data.since ? { updatedAt: { gt: parsed.data.since } } : {}) },
      orderBy: { updatedAt: "asc" },
    });
    return res.json({ data: { items, serverTime: serverTime.toISOString() } });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/guitar/progress  { items: [{ key, value, clientUpdatedAt }] }
 * For each key the newer device edit wins. Returns the stored rows for the
 * keys sent, so the device can merge in anything newer it lost to.
 */
export async function putProgress(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const body = putProgressSchema.safeParse(req.body);
    if (!body.success) return badRequest(res, "Invalid progress", body.error.issues);
    const userId = req.user!.userId;
    const keys = Array.from(new Set(body.data.items.map((i) => i.key)));

    const stored = await prisma.$transaction(async (tx) => {
      const existing = await tx.guitarProgress.findMany({ where: { userId, key: { in: keys } } });
      const byKey = new Map(existing.map((e) => [e.key, e]));
      for (const item of body.data.items) {
        const current = byKey.get(item.key);
        if (current && current.clientUpdatedAt >= item.clientUpdatedAt) continue;
        const value = item.value as Prisma.InputJsonValue;
        const row = await tx.guitarProgress.upsert({
          where: { userId_key: { userId, key: item.key } },
          create: { userId, key: item.key, value, clientUpdatedAt: item.clientUpdatedAt },
          update: { value, clientUpdatedAt: item.clientUpdatedAt },
        });
        byKey.set(item.key, row);
      }
      return keys.map((k) => byKey.get(k)!).filter(Boolean);
    });
    return res.json({ data: { items: stored } });
  } catch (err) {
    return next(err);
  }
}
