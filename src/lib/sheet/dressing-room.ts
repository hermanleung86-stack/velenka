import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { sessionMiddleware } from "./session.ts";

const pickSchema = z.object({
  top: z.string().max(24),
  bottom: z.string().max(24),
  shoes: z.string().max(24),
  accessory: z.string().max(24),
  hair: z.string().max(24),
  expression: z.string().max(24),
  pose: z.string().max(24),
});

export const dressingStatusFn = createServerFn({ method: "GET" }).handler(async () => {
  const { dressingStatus } = await import("./dressing-room.server");
  return dressingStatus();
});

export const listDressingLooksFn = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(async ({ data }) => {
    const { listDressingLooks } = await import("./dressing-room.server");
    return listDressingLooks(data.id);
  });

export const startDressingJobFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80), pick: pickSchema, clerkPin: z.string().max(12).optional() }))
  .handler(async ({ data, context }) => {
    const { enqueueDressingJob } = await import("./dressing-room.server");
    return enqueueDressingJob(data.id, data.pick, data.clerkPin, context.userId);
  });

export const wearDressingLookFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ id: z.string().min(1).max(80), lookId: z.string().min(1).max(40), clerkPin: z.string().max(12).optional() }))
  .handler(async ({ data, context }) => {
    const { wearDressingLook } = await import("./dressing-room.server");
    return wearDressingLook(data.id, data.lookId, data.clerkPin, context.userId);
  });
