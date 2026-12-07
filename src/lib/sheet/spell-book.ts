import { createServerFn } from "@tanstack/react-start";
import { sessionMiddleware } from "./session.ts";
import { z } from "zod";
import { getSql } from "../db.ts";
import { ELEMENTS, fillSpell, installSpellBook, type ElementSchool, type ElementSkill } from "./elements.ts";

const Skill = z.object({
  name: z.string().max(40),
  desc: z.string().max(400),
  quick: z.string().max(80),
  expert: z.string().max(80),
  advanced: z.string().max(400).optional(),
  harm: z.string().max(80).optional(),
  cast: z.string().max(24).optional(),
  cost: z.string().max(40).optional(),
  reach: z.string().max(40).optional(),
});

const School = z.object({
  name: z.string().min(1).max(20),
  icon: z.string().max(8),
  hint: z.string().max(200),
  positive: z.string().max(40),
  negative: z.string().max(40),
  cantrips: z.array(Skill).max(12),
  spells: z.array(Skill).max(6),
});

function paint(book: ElementSchool[]): ElementSchool[] {
  return book.map((school) => ({
    ...school,
    cantrips: school.cantrips.map((row) => fillSpell(row as ElementSkill)),
    spells: school.spells.map((row) => fillSpell(row as ElementSkill)),
  }));
}

function asSchools(raw: unknown): ElementSchool[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const parsed = z.array(School).safeParse(raw);
  if (!parsed.success) return null;
  return paint(parsed.data);
}

async function ensureBook() {
  const sql = await getSql();
  await sql.query(
    `create table if not exists spell_book (
      id text primary key,
      payload text not null
    )`,
  );
  const rows = await sql.query<{ payload: string }>(`select payload from spell_book where id = 'book'`);
  if (rows[0]?.payload) {
    try {
      const parsed = asSchools(JSON.parse(rows[0].payload));
      if (parsed) {
        installSpellBook(parsed);
        return parsed;
      }
    } catch {
      /* reseed */
    }
  }
  const seed = paint(ELEMENTS);
  await sql.query(
    `insert into spell_book (id, payload) values ('book', $1)
     on conflict (id) do update set payload = excluded.payload`,
    [JSON.stringify(seed)],
  );
  installSpellBook(seed);
  return seed;
}

export const listSpellBookFn = createServerFn({ method: "GET" }).handler(async () => ensureBook());

export const saveSchoolFn = createServerFn({ method: "POST" })
  .middleware([sessionMiddleware])
  .validator(z.object({ index: z.number().int().min(0).max(40), school: School }))
  .handler(async ({ data, context }) => {
    const { assertGm } = await import("./access.ts");
    assertGm(context.userId);
    
    const book = [...(await ensureBook())];
    if (data.index > book.length) throw new Error("找不到這個系");
    if (data.index === book.length) book.push(data.school);
    else book[data.index] = data.school;
    const sql = await getSql();
    await sql.query(`update spell_book set payload = $1 where id = 'book'`, [JSON.stringify(book)]);
    installSpellBook(book);
    return book;
  });
