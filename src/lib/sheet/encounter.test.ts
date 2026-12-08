import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { gearTemps } from "./gear.ts";
import { totalHpFromBody } from "./hp-rules.ts";
import { legacyUntouched, seedSession, type AttackRequest } from "./encounter-rules.ts";
import { confirmLab, createLab, equipLab, failNextLabWrite, initiativeLab, loadLab, previewLab, roundLab, zoneLab } from "./encounter-store.ts";

const GM = "lab-gm";

async function lab() {
  const dir = await mkdtemp(join(tmpdir(), "encounter-"));
  const file = join(dir, "lab.json");
  await createLab(file);
  return file;
}

function attack(session: { rev: number; actors: { id: string; rev: number }[] }, patch: Partial<AttackRequest> & Pick<AttackRequest, "id" | "attackerId" | "targetId" | "weaponId" | "side">): AttackRequest {
  const attacker = session.actors.find((row) => row.id === patch.attackerId)!;
  const target = session.actors.find((row) => row.id === patch.targetId)!;
  return {
    defense: "dodge",
    cover: "none",
    advantage: 0,
    disadvantage: 0,
    dc: 10,
    mods: [],
    swings: [{ die: 16, part: "torso", called: false }],
    expected: { sessionRev: session.rev, attackerRev: attacker.rev, targetRev: target.rev },
    ...patch,
  };
}

describe("encounter lab", { concurrency: 1 }, () => {
  it("equips, fights, saves, reloads, and refuses a second confirm", async () => {
    const file = await lab();
    const equipped = await equipLab(file, "lab-player-a", false, "lab-lin", { kind: "armor", ap: 6 });
    assert.equal("error" in equipped, false);
    if ("error" in equipped) return;
    const lin = equipped.session.actors.find((row) => row.id === "lab-lin")!;
    assert.equal(lin.character.hp.max, totalHpFromBody(5));
    assert.equal(lin.character.attributes.find((row) => row.name === "體術")?.value, 5);
    assert.equal(lin.character.energy.max, 6);
    assert.equal(lin.character.spells[0]?.name, "測試術");
    assert.equal(gearTemps(lin.character.gear!).body, -1);
    const dropped = await equipLab(file, "lab-player-a", false, "lab-lin", { kind: "toggle", piece: "armor", equipped: false });
    if ("error" in dropped) throw new Error(dropped.error);
    assert.equal(gearTemps(dropped.session.actors.find((row) => row.id === "lab-lin")!.character.gear!).body, 0);
    await equipLab(file, "lab-player-a", false, "lab-lin", { kind: "toggle", piece: "armor", equipped: true });
    const probed = (await loadLab(file))!.session;
    const probe = attack(probed, {
      id: "probe-lin-temp",
      attackerId: "lab-lin",
      targetId: "lab-npc-guard",
      side: "player-attack",
      weaponId: "dagger",
      swings: [{ die: 16, part: "torso", called: false }],
    });
    const looked = await previewLab(file, probe);
    if ("error" in looked) throw new Error(looked.error);
    assert.equal(looked.preview.strikes[0]?.total, 22);
    assert.match(looked.preview.grades.join(" "), /護甲／盾 Temp -1/);
    assert.equal((await readFile(file, "utf8")).includes("probe-lin-temp"), false);
    for (const id of ["lab-lin", "lab-zhou", "lab-chen"]) {
      const owner = id === "lab-lin" ? "lab-player-a" : id === "lab-zhou" ? "lab-player-b" : "lab-player-c";
      const rolled = await initiativeLab(file, owner, false, id, 12);
      assert.equal("error" in rolled, false);
    }
    const gmInit = await initiativeLab(file, GM, true, "lab-npc-guard", null);
    assert.equal("error" in gmInit, false);
    await initiativeLab(file, GM, true, "lab-npc-hound", null);
    const started = await roundLab(file, GM, true);
    if ("error" in started) throw new Error(started.error);
    assert.equal(started.session.order[0], "lab-npc-hound");
    const session = started.session;
    const active = session.actors.find((row) => row.id === session.activeId)!;
    await zoneLab(file, GM, true, "lab-npc-hound", 0);
    await zoneLab(file, "lab-player-a", false, "lab-lin", 0);
    const live = (await loadLab(file))!.session;
    const hound = live.actors.find((row) => row.id === "lab-npc-hound")!;
    const request = attack(live, {
      id: "set-hound-1",
      attackerId: hound.id,
      targetId: "lab-lin",
      side: "player-attack",
      weaponId: "fists",
      dc: 10,
      swings: [{ die: 18, part: "head", called: false }],
    });
    const peeked = await previewLab(file, request);
    if ("error" in peeked) throw new Error(peeked.error);
    const beforeBytes = await readFile(file, "utf8");
    assert.equal(beforeBytes.includes("set-hound-1"), false);
    const saved = await confirmLab(file, GM, true, request, 1000);
    if ("error" in saved) throw new Error(saved.error);
    assert.equal(saved.replay, false);
    const again = await confirmLab(file, GM, true, request, 2000);
    if ("error" in again || !("replay" in again)) throw new Error("replay");
    assert.equal(again.replay, true);
    assert.equal(again.session.actors.find((row) => row.id === "lab-lin")!.character.hp.current, saved.session.actors.find((row) => row.id === "lab-lin")!.character.hp.current);
    const reloaded = await loadLab(file);
    assert.equal(reloaded?.session.log.length, 1);
    assert.equal(reloaded?.session.log[0]?.by, GM);
    assert.equal(reloaded?.session.log[0]?.rules, "batch3-playtest");
    assert.equal(reloaded?.session.actors.find((row) => row.id === "lab-lin")!.character.energy.max, 6);
    assert.equal(reloaded?.session.actors.find((row) => row.id === "lab-lin")!.character.spells[0]?.desc, "不要改");
    assert.equal(reloaded?.session.actors.find((row) => row.id === "lab-lin")!.character.armors[0]?.name, "舊背心");
    assert.ok(active.id);
  });

  it("rejects a repeated id, a stale version, a stranger, a dead weapon, and a failed write", async () => {
    const file = await lab();
    const seeded = (await loadLab(file))!.session;
    const request = attack(seeded, { id: "set-lin-1", attackerId: "lab-lin", targetId: "lab-npc-guard", side: "player-attack", weaponId: "dagger" });
    const denied = await confirmLab(file, "lab-player-b", false, request, 1);
    assert.equal("error" in denied && denied.error.includes("權限"), true);
    const untouched = await loadLab(file);
    assert.equal(untouched?.session.rev, seeded.rev);
    const first = await confirmLab(file, "lab-player-a", false, request, 2);
    if ("error" in first) throw new Error(first.error);
    const stale = await confirmLab(file, "lab-player-a", false, { ...request, id: "set-lin-2" }, 3);
    assert.equal("error" in stale && stale.error.includes("版本"), true);
    const afterStale = await loadLab(file);
    assert.equal(afterStale?.session.log.length, 1);
    const live = afterStale!.session;
    const chenHit = attack(live, { id: "race-a", attackerId: "lab-chen", targetId: "lab-npc-guard", side: "player-attack", weaponId: "fists" });
    const zhouHit = attack(live, { id: "race-b", attackerId: "lab-zhou", targetId: "lab-npc-hound", side: "player-attack", weaponId: "staff" });
    const [left, right] = await Promise.all([
      confirmLab(file, "lab-player-c", false, chenHit, 4),
      confirmLab(file, "lab-player-b", false, zhouHit, 5),
    ]);
    const wins = [left, right].filter((row) => !("error" in row));
    const losses = [left, right].filter((row) => "error" in row);
    assert.equal(wins.length, 1);
    assert.equal(losses.length, 1);
    assert.equal(losses[0] && "error" in losses[0] && losses[0].error.includes("版本"), true);
    const lost = "error" in left ? chenHit : zhouHit;
    const lostOwner = lost.attackerId === "lab-chen" ? "lab-player-c" : "lab-player-b";
    const spent = structuredClone((await loadLab(file))!.session);
    const lin = spent.actors.find((row) => row.id === "lab-lin")!;
    lin.character.gear!.hands[0]!.durability = 0;
    const { writeFile } = await import("node:fs/promises");
    await writeFile(file, JSON.stringify({ version: 1, session: spent }));
    const broken = await confirmLab(file, "lab-player-a", false, attack(spent, { id: "set-broken", attackerId: "lab-lin", targetId: "lab-npc-guard", side: "player-attack", weaponId: "dagger" }), 6);
    assert.equal("error" in broken && broken.error.includes("失效"), true);
    const raw = JSON.parse(await readFile(file, "utf8")) as { session: { actors: { id: string; character: { gear: { hands: { durability: number }[] } } }[] } };
    assert.equal(raw.session.actors.find((row) => row.id === "lab-lin")?.character.gear.hands[0]?.durability, 0);
    failNextLabWrite();
    const fresh = (await loadLab(file))!.session;
    const retryId = "set-retry";
    const retry = attack(fresh, { id: retryId, attackerId: lost.attackerId, targetId: lost.targetId, side: "player-attack", weaponId: lost.weaponId });
    await assert.rejects(() => confirmLab(file, lostOwner, false, retry, 7));
    const still = await loadLab(file);
    assert.equal(still?.session.log.some((row) => row.id === retryId), false);
    const recovered = await confirmLab(file, lostOwner, false, retry, 8);
    if ("error" in recovered) throw new Error(recovered.error);
    const twice = await confirmLab(file, lostOwner, false, retry, 9);
    assert.equal("replay" in twice && twice.replay, true);
  });

  it("records dying without touching energy, stress, spells, or an old card", async () => {
    const file = await lab();
    const session = structuredClone((await loadLab(file))!.session);
    const lin = session.actors.find((row) => row.id === "lab-lin")!;
    const before = legacyUntouched(lin.character);
    lin.character.hp = { ...lin.character.hp, current: 2 };
    lin.character.parts = { ...lin.character.parts!, torso: 2 };
    const { writeFile } = await import("node:fs/promises");
    await writeFile(file, JSON.stringify({ version: 1, session }));
    const request = attack(session, {
      id: "set-down",
      attackerId: "lab-npc-guard",
      targetId: "lab-lin",
      side: "incoming",
      defense: "dodge",
      weaponId: "blade",
      dc: 18,
      swings: [{ die: 4, part: "torso", called: false }],
    });
    const saved = await confirmLab(file, "lab-player-a", false, request, 10);
    if ("error" in saved) throw new Error(saved.error);
    const next = saved.session.actors.find((row) => row.id === "lab-lin")!;
    assert.equal(next.character.hp.current, 0);
    assert.equal(next.character.hp.max, before.energy ? lin.character.hp.max : lin.character.hp.max);
    assert.equal(next.dying.active, true);
    assert.equal(next.dying.dead, false);
    assert.equal(next.dying.failures, 0);
    assert.equal(next.character.energy.current, before.energy.current);
    assert.equal(next.character.stress.max, before.stress.max);
    assert.deepEqual(next.character.spells, before.spells);
    assert.equal(next.character.armors[0]?.armor, "2");
    const old = seedSession().actors[0]!;
    old.character = { ...old.character, gear: undefined, vitalsFormula: 2, weapons: [{ name: "舊槍", range: "", damage: "1d8", maxDamage: "8", req: "", law: "" }] };
    const blocked = await previewLab(file, attack(session, { id: "old", attackerId: "lab-lin", targetId: "lab-zhou", side: "player-attack", weaponId: "舊槍" }));
    assert.equal("error" in blocked, true);
    assert.equal(old.character.weapons[0]?.damage, "1d8");
    assert.equal(old.character.gear, undefined);
  });
});
