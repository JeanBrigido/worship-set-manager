import { createHmac, timingSafeEqual } from "crypto";
import { isIP } from "net";
import type { Request } from "express";

/**
 * A trusted server in front of the backend (the guitar app's sign-in) can pass
 * the real client's IP so per-IP limits apply to the person, not to the
 * server. The IP only counts when it carries an HMAC made with JWT_SECRET,
 * which only our own servers hold.
 */
export const CLIENT_IP_HEADER = "x-wsm-client-ip";
export const CLIENT_SIG_HEADER = "x-wsm-client-sig";

export function signClientIp(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(`client-ip:${ip}`).digest("hex");
}

/** The signed client IP, or null when it's missing, malformed or the signature is wrong. */
export function signedClientIp(req: Request, secret = process.env.JWT_SECRET ?? ""): string | null {
  const ip = req.get(CLIENT_IP_HEADER);
  const sig = req.get(CLIENT_SIG_HEADER);
  if (!ip || !sig || !secret || !isIP(ip)) return null;
  const expected = Buffer.from(signClientIp(ip, secret), "hex");
  const given = Buffer.from(sig, "hex");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return ip;
}
