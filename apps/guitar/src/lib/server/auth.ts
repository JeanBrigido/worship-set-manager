import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

/** The sign-in error when the backend can't be reached, so the page doesn't blame the password. */
export const UNREACHABLE = 'unreachable';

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
      async authorize(credentials) {
        if (!credentials?.email || !credentials.password) return null;
        let res: Response;
        try {
          res = await fetch(`${API_BASE}/api/users/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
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
