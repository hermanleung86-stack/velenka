// Run after npm run build. Uses the built Vercel handler, a local database,
// and a mocked Google token endpoint and signing key.
import assert from "node:assert/strict";
import { generateKeyPair, exportJWK, SignJWT } from "jose";

assert.ok(!process.env.DATABASE_URL?.trim(), "Run the Google OAuth check with DATABASE_URL unset");

const origin = "https://www.velenka.xyz";
Object.assign(process.env, {
  GOOGLE_CLIENT_ID: "test-client",
  GOOGLE_CLIENT_SECRET: "local-test-placeholder",
  BETTER_AUTH_URL: origin,
  BETTER_AUTH_SECRET: "test-only-different-7VqKuTaTP86ngnrH1bGmbN",
  VITE_AUTH_ENABLED: "true",
});
const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
const jwk = { ...(await exportJWK(publicKey)), kid: "test-key", alg: "RS256" };
let idToken;
globalThis.fetch = async (input) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname === "www.googleapis.com") return Response.json({ keys: [jwk] });
  assert.equal(url.hostname, "oauth2.googleapis.com");
  assert.equal(url.pathname, "/token");
  return Response.json({ access_token: "test-access-token", id_token: idToken });
};

const { default: app } = await import("../.vercel/output/functions/__server.func/index.mjs");
const api = (path, options = {}) => app.fetch(new Request(origin + "/api/auth" + path, options));
const sql = async (strings, ...values) =>
  (
    await db.query(
      strings.reduce((text, part, index) => (index ? text + "$" + index + part : part), ""),
      values,
    )
  ).rows;

async function seed(id, email, verified, provider) {
  await sql`INSERT INTO "user" ("id", "name", "email", "emailVerified") VALUES (${id}, ${id}, ${email}, ${verified})`;
  await sql`INSERT INTO "account" ("id", "accountId", "providerId", "userId", "updatedAt") VALUES (${id}, ${"broker-" + id}, ${provider}, ${id}, now())`;
}

function cookies(response) {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .filter((cookie) => !cookie.endsWith("="))
    .join("; ");
}
function initiate(path, body, cookie) {
  return api(path, {
    method: "POST",
    headers: { origin, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
}
const oauth = {
  provider: "google",
  callbackURL: "/",
  errorCallbackURL: "/login?googleError=1",
  disableRedirect: true,
};
const initial = await initiate("/sign-in/social", oauth);
assert.equal(initial.status, 200);
await globalThis.__pgliteMigrateChain__;
const db = await globalThis.__pgliteInstance__;
await seed("legacy", "legacy@gmail.com", true, "grok-google");
await seed("unverified", "unverified@gmail.com", false, "grok-google");
await seed("credential", "credential@gmail.com", true, "credential");
await seed("workspace", "legacy@example.org", true, "grok-google");

async function callback(response, { sub, email, verified = true, audience = "test-client" }) {
  assert.equal(response.status, 200);
  const url = new URL((await response.json()).url);
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(url.searchParams.get("redirect_uri"), origin + "/api/auth/callback/google");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  idToken = await new SignJWT({ email, email_verified: verified, name: "Local Test" })
    .setProtectedHeader({ alg: "RS256", kid: jwk.kid })
    .setIssuer("https://accounts.google.com")
    .setAudience(audience)
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(privateKey);
  return api("/callback/google?code=mock&state=" + url.searchParams.get("state"), {
    headers: { cookie: cookies(response) },
  });
}
const signin = (identity) =>
  initiate("/sign-in/social", oauth).then((res) => callback(res, identity));
async function verifySession(response, expected) {
  assert.equal(new URL(response.headers.get("location"), origin).href, origin + "/");
  const session = await api("/get-session", { headers: { cookie: cookies(response) } }).then(
    (res) => res.json(),
  );
  assert.equal(session.user.id, expected);
}
const accountOwners = () =>
  sql`SELECT "accountId", "userId" FROM "account" WHERE "providerId" = 'google' ORDER BY "accountId"`;
const isError = (response) =>
  assert.match(response.headers.get("location") ?? "", /\/login\?googleError=1&error=/);

await verifySession(await signin({ sub: "legacy-sub", email: "LEGACY@gmail.com" }), "legacy");
await verifySession(await signin({ sub: "legacy-sub", email: "changed@example.org" }), "legacy");
isError(await signin({ sub: "different-sub", email: "legacy@gmail.com" }));
isError(await signin({ sub: "unverified-local", email: "unverified@gmail.com" }));
isError(await signin({ sub: "credential-collision", email: "credential@gmail.com" }));
isError(await signin({ sub: "workspace-collision", email: "legacy@example.org" }));
isError(
  await signin({ sub: "unverified-google", email: "unverified-google@gmail.com", verified: false }),
);
isError(
  await signin({
    sub: "wrong-audience",
    email: "wrong-audience@gmail.com",
    audience: "other-client",
  }),
);
assert.deepEqual(await accountOwners(), [{ accountId: "legacy-sub", userId: "legacy" }]);

const signup = await initiate("/sign-up/email", {
  name: "Password User",
  email: "owner@gmail.com",
  password: "password-for-testing-10",
});
assert.equal(signup.status, 200);
const owner = (await signup.json()).user.id;
const signUpCookie = cookies(signup);
assert.equal((await initiate("/link-social", oauth)).status, 401);
isError(
  await callback(await initiate("/link-social", oauth, signUpCookie), {
    sub: "legacy-sub",
    email: "owner@gmail.com",
  }),
);
isError(
  await callback(await initiate("/link-social", oauth, signUpCookie), {
    sub: "wrong-email",
    email: "other@gmail.com",
  }),
);
const linked = await callback(await initiate("/link-social", oauth, signUpCookie), {
  sub: "owner-sub",
  email: "owner@gmail.com",
});
assert.equal(new URL(linked.headers.get("location"), origin).href, origin + "/");
await verifySession(await signin({ sub: "owner-sub", email: "owner@gmail.com" }), owner);
const newSignIn = await signin({ sub: "new-sub", email: "new@gmail.com" });
const newAccount = (await accountOwners()).find((row) => row.accountId === "new-sub");
await verifySession(newSignIn, newAccount.userId);
assert.equal(
  Number((await sql`SELECT count(*) AS n FROM "account" WHERE "providerId" = 'grok-google'`)[0].n),
  3,
);
console.log("Direct Google OAuth integration checks passed.");
