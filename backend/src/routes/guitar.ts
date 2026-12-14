import express, { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import * as guitarSongs from "../controllers/guitarSongsController";

/**
 * Base path: /api/guitar
 * Personal guitar-practice data. Every route is scoped to the signed-in user.
 * Charts are bigger than the app's global 10kb body limit, so this router has
 * its own parser (index.ts skips the global one for /api/guitar).
 */
const router = Router();

router.use(express.json({ limit: "256kb" }));
router.use(authMiddleware);

router.get("/songs", guitarSongs.listGuitarSongs);
router.put("/songs/:id", guitarSongs.upsertGuitarSong);
router.delete("/songs/:id", guitarSongs.deleteGuitarSong);

export default router;
