import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { fireStressSnap, peekStressSnap, resolveStressSnap } from "./stress-break-db.ts";

export const peekStressSnapFn = createServerFn({ method: "GET" }).handler(async () =>
  peekStressSnap(),
);

export const fireStressSnapFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      fromId: z.string().min(1).max(80),
      fromName: z.string().max(80),
      targets: z.array(z.string().min(1).max(80)).max(24),
      mode: z.enum(["snap", "scold"]).optional(),
    }),
  )
  .handler(async ({ data }) => fireStressSnap(data));

export const resolveStressSnapFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      tabId: z.string().min(1).max(80),
      result: z.enum(["pass", "fail"]),
    }),
  )
  .handler(async ({ data }) => resolveStressSnap(data.tabId, data.result));
