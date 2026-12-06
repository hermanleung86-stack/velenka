import { createMiddleware } from "@tanstack/react-start";

/** 登入了就帶上用戶，沒登入則是空字串。不擋公開頁。 */
export const sessionMiddleware = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const { getBearerToken } = await import("@/lib/auth/client");
    return next({ sendContext: { bearerToken: getBearerToken() ?? undefined } });
  })
  .server(async ({ next, context }) => {
    const { getSessionUser } = await import("@/lib/auth/verify.server");
    const user = await getSessionUser(context.bearerToken);
    return next({ context: { userId: user?.id ?? "", email: user?.email ?? "" } });
  });
