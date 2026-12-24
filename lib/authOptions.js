// lib/authOptions.js
// Shared NextAuth configuration.
// Imported by:
//   app/api/auth/[...nextauth]/route.js  — to create the handler
//   app/admin/dashboard/page.js          — to call getServerSession(authOptions)

import { createHash, timingSafeEqual } from "crypto";
import { isLoginBlocked, clearLoginAttempts } from "./loginLimit.js";
import CredentialsProvider from "next-auth/providers/credentials";
// next-auth v4 ships CJS — unwrap .default when bundled as ESM
const Credentials = CredentialsProvider.default ?? CredentialsProvider;

// Compare fixed-length hashes in constant time, so neither the content nor the
// length of the real username/password can be learned from response times.
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const hash = (s) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(a), hash(b));
}

export const authOptions = {
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        // Pull the real client IP from the request headers.
        // On Vercel this is x-forwarded-for; locally it falls back to "local".
        const forwarded = req?.headers?.["x-forwarded-for"];
        const ip        = (typeof forwarded === "string"
          ? forwarded.split(",")[0]
          : "local"
        ).trim();

        // The error message reaches LoginForm as `res.error`
        const blocked = await isLoginBlocked(ip).catch(e => {
          console.error("[login] rate limit check failed:", e);
          throw new Error("login-unavailable");
        });
        if (blocked) throw new Error("too-many-attempts");

        const usernameOk = safeEqual(credentials?.username, process.env.ADMIN_USERNAME);
        const passwordOk = safeEqual(credentials?.password, process.env.ADMIN_PASSWORD);

        if (usernameOk && passwordOk) {
          await clearLoginAttempts(ip).catch(() => {}); // the record expires anyway
          return { id: "1", name: "Admin", role: "admin" };
        }

        // Add a small delay on every failed attempt to slow down brute-force.
        await new Promise(r => setTimeout(r, 600));
        return null;
      },
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 24 * 60 * 60, // 24 hours
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.role = user.role;
      return token;
    },
    async session({ session, token }) {
      if (token) session.user.role = token.role;
      return session;
    },
  },
  pages: {
    signIn: "/admin",
    error:  "/admin",
  },
  secret: process.env.NEXTAUTH_SECRET,
  trustHost: true,
};
