import { createServerFn } from "@tanstack/react-start";
import { isConfiguredGm } from "../auth/gm-allowlist.ts";
import { ownsCharacter } from "./account.ts";
import { sessionMiddleware } from "./session.ts";

export function assertGm(userId: string | null | undefined) {
  if (!isConfiguredGm(userId)) throw new Error("只有 GM 可以做這件事");
}

export async function canWriteCharacter(userId: string | null | undefined, tabId: string) {
  if (isConfiguredGm(userId)) return true;
  if (!userId) return false;
  return ownsCharacter(userId, tabId);
}

export async function canReadOriginal(userId: string | null | undefined, tabId: string) {
  return canWriteCharacter(userId, tabId);
}

export async function assertCharacterWriter(userId: string | null | undefined, tabId: string) {
  if (!(await canWriteCharacter(userId, tabId))) throw new Error("只有這個角色的主人或 GM 能改");
}

export const amIGmFn = createServerFn({ method: "GET" })
  .middleware([sessionMiddleware])
  .handler(async ({ context }) => ({ gm: isConfiguredGm(context.userId) }));
