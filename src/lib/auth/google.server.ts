import { randomUUID } from "node:crypto";
import { createAuthMiddleware, getOAuthState } from "better-auth/api";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { getSql } from "../db";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

// Only Google's callback needs the stricter linking policy. X and Gate keep
// their existing behavior.
export const googleLinkingPolicy = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== "/callback/:id" || ctx.params?.id !== "google") return;
  return {
    context: {
      context: {
        options: { account: { accountLinking: { disableImplicitLinking: true } } },
      },
    },
  };
});

export function directGoogle(clientId: string, clientSecret: string) {
  return {
    clientId,
    clientSecret,
    prompt: "select_account" as const,
    disableIdTokenSignIn: true,
    async getUserInfo({ idToken }: { idToken?: string }) {
      if (!idToken) return null;
      const claims = await jwtVerify(idToken, googleKeys, {
        algorithms: ["RS256"],
        issuer: ["https://accounts.google.com", "accounts.google.com"],
        audience: clientId,
        maxTokenAge: "1h",
        requiredClaims: ["sub", "exp"],
      })
        .then(({ payload }) => payload)
        .catch(() => null);

      if (!claims?.sub || typeof claims.email !== "string" || claims.email_verified !== true) {
        return null;
      }
      const email = claims.email.toLowerCase();

      // Google is authoritative for Gmail addresses. Broker account IDs are
      // opaque, so use a verified legacy Gmail record for this one-time bridge.
      // The explicit linking flow uses the user ID from Better Auth's state.
      if (email.endsWith("@gmail.com") && !(await getOAuthState())?.link) {
        const sql = await getSql();
        await sql`
          INSERT INTO "account" ("id", "providerId", "accountId", "userId", "updatedAt")
          SELECT ${randomUUID()}, 'google', ${claims.sub}, u."id", now()
          FROM "user" u
          WHERE u."email" = ${email} AND u."emailVerified" = true
            AND EXISTS (
              SELECT 1 FROM "account" legacy
              WHERE legacy."userId" = u."id" AND legacy."providerId" = 'grok-google'
            )
          ON CONFLICT DO NOTHING
        `;
      }

      return {
        user: {
          id: claims.sub,
          email,
          emailVerified: true,
          name: typeof claims.name === "string" ? claims.name : email,
          image: typeof claims.picture === "string" ? claims.picture : undefined,
        },
        data: claims,
      };
    },
  };
}
