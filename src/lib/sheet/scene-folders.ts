import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "../db.ts";
import { ADMIN_PIN } from "../admin-gate.ts";
import { BASIC_SCENE_FOLDER, SEED_SCENE_FOLDERS, basicSceneKey, type SceneFolder } from "../scene-folders.ts";
import { logAdmin } from "./admin-desks.ts";

// 場景圖資料夾後端：主城區（九區）／舊城區（地區）／學院／城郊。
// 全部要 GM 密碼。資料夾同場景歸屬存 server，換電腦都跟到。

function requireGm(clerkPin: string) {
  if (clerkPin !== ADMIN_PIN) throw new Error("只有 GM 可以做這件事");
}

const Pin = z.object({ clerkPin: z.string().max(12) });

export async function ensureSceneFolderTables() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists scene_folder (
      id text primary key, parent_id text not null default '',
      name text not null, locked integer not null default 0,
      sort integer not null default 0, created_at bigint not null default 0)`,
  );
  await sql.query(
    `create table if not exists scene_assignment (
      scene_key text primary key, folder_id text not null,
      updated_at bigint not null default 0)`,
  );
  await sql.query(
    `create table if not exists scene_recent (
      scene_key text primary key, used_at bigint not null default 0)`,
  );
  // 只喺第一次（表係空）種入預設資料夾；GM 刪咗嘅起始地區唔會復活。
  const rows = await sql.query<{ n: number | string }>(
    `select count(*) as n from scene_folder`,
  );
  if ((Number(rows[0]?.n) || 0) === 0) {
    const at = Date.now();
    for (const folder of SEED_SCENE_FOLDERS) {
      await sql.query(
        `insert into scene_folder (id, parent_id, name, locked, sort, created_at)
         values ($1, $2, $3, $4, $5, $6) on conflict (id) do nothing`,
        [folder.id, folder.parentId, folder.name, folder.locked ? 1 : 0, folder.sort, at],
      );
    }
  }
}

type FolderRow = {
  id: string;
  parent_id: string;
  name: string;
  locked: number | string;
  sort: number | string;
};

async function readFolders(): Promise<SceneFolder[]> {
  const sql = await getSql();
  const rows = await sql.query<FolderRow>(
    `select id, parent_id, name, locked, sort from scene_folder order by sort, name`,
  );
  return rows.map((row) => ({
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    locked: Number(row.locked) === 1,
    sort: Number(row.sort) || 0,
  }));
}

export type SceneLibrary = {
  folders: SceneFolder[];
  /** scene_key → folder_id（只包 GM 搬過嘅；冇嘅用預設歸屬） */
  assignments: Record<string, string>;
  /** 最近用過嘅 scene_key，新到舊 */
  recent: string[];
};

export const listSceneLibraryFn = createServerFn({ method: "POST" })
  .validator(Pin)
  .handler(async ({ data }): Promise<SceneLibrary> => {
    requireGm(data.clerkPin);
    await ensureSceneFolderTables();
    const sql = await getSql();
    const folders = await readFolders();
    const assigned = await sql.query<{ scene_key: string; folder_id: string }>(
      `select scene_key, folder_id from scene_assignment`,
    );
    const assignments: Record<string, string> = {};
    for (const row of assigned) assignments[row.scene_key] = row.folder_id;
    const recentRows = await sql.query<{ scene_key: string }>(
      `select scene_key from scene_recent order by used_at desc limit 12`,
    );
    return { folders, assignments, recent: recentRows.map((row) => row.scene_key) };
  });

export const createSceneFolderFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ parentId: z.string().max(40), name: z.string().trim().min(1).max(24) }))
  .handler(async ({ data }): Promise<SceneFolder> => {
    requireGm(data.clerkPin);
    await ensureSceneFolderTables();
    const folders = await readFolders();
    const parent = folders.find((row) => row.id === data.parentId);
    if (!parent || parent.parentId) throw new Error("子資料夾只可以加喺主城區／舊城區／學院／城郊下面");
    if (folders.some((row) => row.parentId === data.parentId && row.name === data.name)) {
      throw new Error("呢度已經有同名資料夾");
    }
    const sort = Math.max(-1, ...folders.filter((row) => row.parentId === data.parentId).map((row) => row.sort)) + 1;
    const folder: SceneFolder = {
      id: `folder-${crypto.randomUUID().slice(0, 8)}`,
      parentId: data.parentId,
      name: data.name,
      locked: false,
      sort,
    };
    const sql = await getSql();
    await sql.query(
      `insert into scene_folder (id, parent_id, name, locked, sort, created_at) values ($1, $2, $3, 0, $4, $5)`,
      [folder.id, folder.parentId, folder.name, folder.sort, Date.now()],
    );
    await logAdmin("場景資料夾", `新增 ${parent.name} › ${folder.name}`);
    return folder;
  });

export const renameSceneFolderFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ id: z.string().max(40), name: z.string().trim().min(1).max(24) }))
  .handler(async ({ data }): Promise<SceneFolder> => {
    requireGm(data.clerkPin);
    await ensureSceneFolderTables();
    const folders = await readFolders();
    const folder = folders.find((row) => row.id === data.id);
    if (!folder) throw new Error("搵唔到呢個資料夾");
    if (folders.some((row) => row.id !== data.id && row.parentId === folder.parentId && row.name === data.name)) {
      throw new Error("呢度已經有同名資料夾");
    }
    const sql = await getSql();
    await sql.query(`update scene_folder set name = $1 where id = $2`, [data.name, data.id]);
    await logAdmin("場景資料夾", `改名 ${folder.name} → ${data.name}`);
    return { ...folder, name: data.name };
  });

export const deleteSceneFolderFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ id: z.string().max(40) }))
  .handler(async ({ data }): Promise<{ id: string; movedTo: string }> => {
    requireGm(data.clerkPin);
    await ensureSceneFolderTables();
    const folders = await readFolders();
    const folder = folders.find((row) => row.id === data.id);
    if (!folder) throw new Error("搵唔到呢個資料夾");
    if (!folder.parentId) throw new Error("頂層資料夾唔可以刪");
    if (folder.locked) throw new Error("主城九區只可以改名，唔可以刪");
    const sql = await getSql();
    // 入面嘅場景搬返去頂層資料夾，唔會唔見。
    await sql.query(
      `update scene_assignment set folder_id = $1, updated_at = $2 where folder_id = $3`,
      [folder.parentId, Date.now(), data.id],
    );
    // 用預設歸屬、未有 assignment 行嘅基本場景（例如鬼屋→老住宅區）都要搬，
    // 否則資料夾刪咗之後佢會指向唔存在嘅資料夾變孤兒。
    for (const [sceneId, folderId] of Object.entries(BASIC_SCENE_FOLDER)) {
      if (folderId !== data.id) continue;
      await sql.query(
        `insert into scene_assignment (scene_key, folder_id, updated_at) values ($1, $2, $3)
         on conflict (scene_key) do nothing`,
        [basicSceneKey(sceneId), folder.parentId, Date.now()],
      );
    }
    await sql.query(`delete from scene_folder where id = $1`, [data.id]);
    await logAdmin("場景資料夾", `刪除 ${folder.name}（場景搬返頂層）`);
    return { id: data.id, movedTo: folder.parentId };
  });

export const assignSceneFolderFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ sceneKey: z.string().max(60), folderId: z.string().max(40) }))
  .handler(async ({ data }): Promise<{ sceneKey: string; folderId: string }> => {
    requireGm(data.clerkPin);
    await ensureSceneFolderTables();
    const folders = await readFolders();
    if (!folders.some((row) => row.id === data.folderId)) throw new Error("搵唔到呢個資料夾");
    const sql = await getSql();
    await sql.query(
      `insert into scene_assignment (scene_key, folder_id, updated_at) values ($1, $2, $3)
       on conflict (scene_key) do update set folder_id = excluded.folder_id, updated_at = excluded.updated_at`,
      [data.sceneKey, data.folderId, Date.now()],
    );
    return { sceneKey: data.sceneKey, folderId: data.folderId };
  });

export const touchSceneRecentFn = createServerFn({ method: "POST" })
  .validator(Pin.extend({ sceneKey: z.string().max(60) }))
  .handler(async ({ data }): Promise<{ sceneKey: string }> => {
    requireGm(data.clerkPin);
    await ensureSceneFolderTables();
    const sql = await getSql();
    await sql.query(
      `insert into scene_recent (scene_key, used_at) values ($1, $2)
       on conflict (scene_key) do update set used_at = excluded.used_at`,
      [data.sceneKey, Date.now()],
    );
    return { sceneKey: data.sceneKey };
  });

/** 玩家角色卡用：只讀資料夾同歸屬（唔包最近使用），唔使 GM 密碼。 */
export const listSceneFoldersPublicFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ folders: SceneFolder[]; assignments: Record<string, string> }> => {
    await ensureSceneFolderTables();
    const folders = await readFolders();
    const sql = await getSql();
    const rows = await sql.query<{ scene_key: string; folder_id: string }>(
      `select scene_key, folder_id from scene_assignment`,
    );
    const assignments: Record<string, string> = {};
    for (const row of rows) assignments[row.scene_key] = row.folder_id;
    return { folders, assignments };
  },
);
