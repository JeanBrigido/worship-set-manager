import { createHmac } from 'crypto';
import { isIP } from 'net';
import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

/** The sign-in error when the backend can't be reached, so the page doesn't blame the password. */
export const UNREACHABLE = 'unreachable';

type Headers = Record<string, string | string[] | undefined> | undefined;

/**
 * The signing-in person's IP, signed with the shared secret, so the backend's
 * login limit applies to them rather than to this server. Vercel sets the
 * first X-Forwarded-For entry to the real client.
 */
function clientIpHeaders(headers: Headers): Record<string, string> {
  const secret = process.env.JWT_SECRET;
  const raw = headers?.['x-forwarded-for'] ?? headers?.['x-real-ip'];
  const ip = (Array.isArray(raw) ? raw[0] : raw)?.split(',')[0]?.trim();
  if (!secret || !ip || !isIP(ip)) return {};
  const sig = createHmac('sha256', secret).update(`client-ip:${ip}`).digest('hex');
  return { 'x-wsm-client-ip': ip, 'x-wsm-client-sig': sig };
}

/**
 * Sign-in for the guitar app. The password is checked by the set manager's
 * backend (POST /api/users/login), so this app needs no database access. The
 * session keeps only the user's id, name, email and roles.
 */
export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials.password) return null;
        let res: Response;
        try {
          res = await fetch(`${API_BASE}/api/users/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...clientIpHeaders(req?.headers as Headers) },
            body: JSON.stringify({ email: credentials.email, password: credentials.password }),
            cache: 'no-store',
          });
        } catch {
          throw new Error(UNREACHABLE);
        }
        // A wrong password is a 401; anything 5xx (or a rate limit) is the server's problem, not yours.
        if (res.status >= 500 || res.status === 429) throw new Error(UNREACHABLE);
        if (!res.ok) return null;
        const body = (await res.json()) as { data?: { user?: { id: string; email: string; name: string | null; roles: string[] } } };
        const user = body.data?.user;
        if (!user) return null;
        return { id: user.id, email: user.email, name: user.name ?? user.email, roles: user.roles };
      },
    }),
  ],
  session: { strategy: 'jwt' },
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.roles = user.roles;
      return token;
    },
    async session({ session, token }) {
      if (token) {
        session.user.id = token.sub!;
        session.user.roles = token.roles ?? [];
      }
      return session;
    },
  },
  pages: { signIn: '/signin' },
};
