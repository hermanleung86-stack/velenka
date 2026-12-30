import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ADMIN_PIN } from "../admin-gate.ts";
import { ownsCharacter } from "./account.ts";
import { sessionMiddleware } from "./session.ts";
import {
  addMission,
  deleteMission,
  getMissionFlowModule,
  getPartyMissionId,
  getPartyMissionLabel,
  listMissions,
  moveMission,
  setMissionDone,
  setMissionFlowModule,
  setPartyMissionId,
  updateMission,
} from "./mission-db.ts";

export { MISSION_NATURES, MISSION_SERIES, missionSuitable } from "./mission-db.ts";

export const listMissionsFn = createServerFn({ method: "GET" }).handler(
  async () => listMissions(),
);

export const addMissionFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      title: z.string(),
      detail: z.string().optional(),
      series: z.array(z.string()).optional(),
      natures: z.array(z.string()).optional(),
    }),
  )
  .handler(async ({ data }) =>
    addMission(data.title, data.detail ?? "", data.series ?? [], data.natures ?? []),
  );

export const updateMissionFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string(),
      title: z.string().optional(),
      code: z.string().max(40).optional(),
      detail: z.string().optional(),
      ending: z.string().max(2000).optional(),
      series: z.array(z.string()).optional(),
      natures: z.array(z.string()).optional(),
      card: z
        .object({
          missionType: z.string().max(40).optional(),
          headcount: z.string().max(24).optional(),
          duration: z.string().max(24).optional(),
          requirement: z.string().max(80).optional(),
          difficulty: z.string().max(24).optional(),
          showType: z.boolean().optional(),
          showHeadcount: z.boolean().optional(),
          showDuration: z.boolean().optional(),
          showRequirement: z.boolean().optional(),
          showDifficulty: z.boolean().optional(),
          showImage: z.boolean().optional(),
          image: z.string().max(500_000).optional(),
        })
        .optional(),
    }),
  )
  .handler(async ({ data }) =>
    updateMission(data.id, {
      title: data.title,
      code: data.code,
      detail: data.detail,
      ending: data.ending,
      series: data.series,
      natures: data.natures,
      card: data.card,
    }),
  );

export const moveMissionFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string(), dir: z.union([z.literal(-1), z.literal(1)]) }))
  .handler(async ({ data }) => moveMission(data.id, data.dir));

export const deleteMissionFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data }) => deleteMission(data.id));

export const setMissionDoneFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(
    z.object({
      missionId: z.string(),
      tabId: z.string(),
      done: z.boolean(),
      clerkPin: z.string().max(12).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const ok =
      data.clerkPin === ADMIN_PIN ||
      (Boolean(context.userId) && (await ownsCharacter(context.userId, data.tabId)));
    if (!ok) throw new Error("只有這個角色的主人或 GM 能改");
    return setMissionDone(data.missionId, data.tabId, data.done);
  });

export const loadPartyMissionFn = createServerFn({ method: "GET" }).handler(
  async () => {
    const id = await getPartyMissionId();
    const label = await getPartyMissionLabel();
    return { id, label };
  },
);

export const setPartyMissionFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().max(40) }))
  .handler(async ({ data }) => {
    const id = await setPartyMissionId(data.id);
    const label = await getPartyMissionLabel();
    return { id, label };
  });

export const getMissionFlowLinkFn = createServerFn({ method: "POST" })
  .validator(z.object({ clerkPin: z.string().max(12), missionId: z.string().max(60) }))
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以做這件事");
    return { flowModule: await getMissionFlowModule(data.missionId) };
  });

export const setMissionFlowLinkFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      clerkPin: z.string().max(12),
      missionId: z.string().max(60),
      flowModule: z.string().max(80),
    }),
  )
  .handler(async ({ data }) => {
    if (data.clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以做這件事");
    return { flowModule: await setMissionFlowModule(data.missionId, data.flowModule) };
  });
