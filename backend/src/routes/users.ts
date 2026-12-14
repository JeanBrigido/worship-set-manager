import { Router } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import * as usersController from "../controllers/usersController";
import * as authController from "../controllers/authController";
import * as userInstrumentsController from "../controllers/userInstrumentsController";
import * as singerSongKeysController from "../controllers/singerSongKeysController";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireRole } from "../middleware/requireRole";
import { validateRequest } from "../middleware/validateRequest";
import { validateUuid } from "../middleware/validateUuid";
import { Role } from "@prisma/client";
import { signedClientIp } from "../utils/clientIp";

const router = Router();

/**
 * User routes
 * Base path: /users
 */

// Rate limiters for authentication endpoints
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 requests per window
  // Sign-ins relayed by the guitar app count against the person's own IP,
  // so one client can't use up the limit for everyone behind that server.
  keyGenerator: (req) => ipKeyGenerator(signedClientIp(req) ?? req.ip ?? ""),
  message: { error: { message: "Too many login attempts, please try again later" } },
  standardHeaders: true,
  legacyHeaders: false,
});

const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 requests per window
  message: { error: { message: "Too many signup attempts, please try again later" } },
  standardHeaders: true,
  legacyHeaders: false,
});

// Public signup (self-register)
router.post(
  "/signup",
  signupLimiter,
  validateRequest("signupSchema"),
  usersController.signup
);

// Public login
router.post("/login", loginLimiter, validateRequest("loginSchema"), usersController.login);

// Rate limiter for password reset
const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 requests per hour
  message: { error: { message: "Too many password reset attempts, please try again later" } },
  standardHeaders: true,
  legacyHeaders: false,
});

// Forgot password (request reset email)
router.post(
  "/forgot-password",
  passwordResetLimiter,
  validateRequest("forgotPasswordSchema"),
  authController.forgotPassword
);

// Reset password (with token)
router.post(
  "/reset-password",
  passwordResetLimiter,
  validateRequest("resetPasswordSchema"),
  authController.resetPassword
);

// Get current logged-in user
router.get("/me", authMiddleware, usersController.getMe);

// Admin only: list all users
router.get("/", authMiddleware, requireRole([Role.admin]), usersController.listUsers);

// Get user's playable instruments (Self/Admin) - must be before /:id
router.get(
  "/:id/instruments",
  authMiddleware,
  validateUuid('id'),
  userInstrumentsController.getUserInstruments
);

// Get user's song key profile (all songs and keys history) - must be before /:id
router.get(
  "/:id/key-profile",
  authMiddleware,
  validateUuid('id'),
  singerSongKeysController.getUserKeyProfile
);

// Get user's song progress for upcoming services (Self/Admin) - must be before /:id
router.get(
  "/:id/song-progress",
  authMiddleware,
  validateUuid('id'),
  usersController.getSongProgress
);

// Get user profile (Self/Admin - controller handles authorization logic)
router.get("/:id", authMiddleware, validateUuid('id'), usersController.getUser);

// Admin only: create a new user
router.post(
  "/",
  authMiddleware,
  requireRole([Role.admin]),
  validateRequest("createUserSchema"),
  usersController.createUser
);

// Update user (Self/Admin - controller handles authorization logic)
router.put(
  "/:id",
  authMiddleware,
  validateUuid('id'),
  validateRequest("updateUserSchema"),
  usersController.updateUser
);

// Admin only: delete (deactivate) a user
router.delete(
  "/:id",
  authMiddleware,
  validateUuid('id'),
  requireRole([Role.admin]),
  usersController.deleteUser
);

// Admin only: toggle user active status
router.patch(
  "/:id/active",
  authMiddleware,
  validateUuid('id'),
  requireRole([Role.admin]),
  validateRequest("toggleUserActiveSchema"),
  usersController.toggleUserActive
);

// Admin only: quick role update
router.patch(
  "/:id/roles",
  authMiddleware,
  validateUuid('id'),
  requireRole([Role.admin]),
  validateRequest("updateUserRolesSchema"),
  usersController.updateUserRoles
);

// Update user's playable instruments (Self/Admin)
router.put(
  "/:id/instruments",
  authMiddleware,
  validateUuid('id'),
  userInstrumentsController.updateUserInstruments
);

export default router;
