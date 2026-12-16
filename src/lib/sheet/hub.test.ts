import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Character, Resource } from "./types.ts";
import {
  mergeHubStates,
  overlayHubStates,
  resetHub,
  isSheetOpen,
  readHubCharacter,
  shouldPullSheet,
  snapshotHub,
  writeHubCharacter,
} from "./hub.ts";

function resource(current: number, max = 6): Resource {
  return { current, max, label: "生命" };
}

function char(tabId: string, hp: number): Character {
  return {
    tabId,
    title: "",
    name: tabId,
    tags: [],
    age: "",
    gender: "",
    physique: "",
    height: "",
    occupation: "學生",
    traits: [],
    affiliation: "",
    origin: "",
    alignment: "",
    legality: "",
    wealth: "",
    bio: "",
    followers: "",
    specialties: [],
    weakness: null,
    hp: resource(hp),
    energy: resource(3, 5),
    stress: resource(1, 4),
    leadership: resource(1, 1),
    knowledge: resource(0, 0),
    armor: 0,
    jump: 1,
    initiative: 0,
    attributes: [],
    weapons: [],
    armors: [],
    elementProficiency: 0,
    elementIcon: "",
    elementName: "",
    personality: [],
    cantrips: [],
    spells: [],
    items: ["手電筒"],
    classTraits: [],
    subordinates: [],
    relationships: [],
    quickActions: [],
    reactions: [],
    socialActions: [],
    sessionLogs: [],
    portrait: null,
  };
}

describe("hub", () => {
  it("never auto-pulls from sheet", () => {
    resetHub({ sheetOpen: true });
    writeHubCharacter(char("Waffle", 6), "sheet", 1000);
    writeHubCharacter(char("Waffle", 4), "play", 1200);
    assert.equal(shouldPullSheet("Waffle", 5000), false);
    assert.equal(shouldPullSheet("Mavis", 99_000), false);
    assert.equal(readHubCharacter("Waffle")?.character.hp.current, 4);
  });

  it("keeps play writes as the live source", () => {
    resetHub();
    writeHubCharacter(char("FF", 2), "play", 10_000);
    assert.equal(isSheetOpen(), false);
    assert.equal(shouldPullSheet("FF", 40_000), false);
    assert.equal(snapshotHub().count, 1);
  });

  it("merges hub states and never drops a character", () => {
    const disk = {
      sheetOpen: false,
      pulledAt: 1,
      playAt: 1,
      entries: {
        waffle: { character: char("Waffle", 6), updatedAt: 100, source: "sheet" as const },
        mavis: { character: char("Mavis", 5), updatedAt: 100, source: "sheet" as const },
      },
    };
    const live = {
      sheetOpen: false,
      pulledAt: 2,
      playAt: 200,
      entries: {
        waffle: { character: char("Waffle", 3), updatedAt: 200, source: "play" as const },
      },
    };
    const merged = mergeHubStates(disk, live);
    assert.equal(Object.keys(merged.entries).length, 2);
    assert.equal(merged.entries.waffle.character.hp.current, 3);
    assert.equal(merged.entries.mavis.character.hp.current, 5);
  });

  it("empty live state cannot wipe disk characters", () => {
    const disk = {
      sheetOpen: false,
      pulledAt: 1,
      playAt: 1,
      entries: {
        ff: { character: char("FF", 4), updatedAt: 50, source: "play" as const },
        eva: { character: char("Eva", 6), updatedAt: 50, source: "sheet" as const },
      },
    };
    const merged = mergeHubStates(disk, emptyLike());
    assert.equal(Object.keys(merged.entries).length, 2);
  });

  it("live sheet overlay replaces older play copies of the same tab", () => {
    const seed = {
      sheetOpen: false,
      pulledAt: 1,
      playAt: 9,
      entries: {
        "amy-01": { character: char("Amy-01", 4), updatedAt: 900, source: "play" as const },
        waffle: { character: char("Waffle", 6), updatedAt: 100, source: "sheet" as const },
      },
    };
    const live = {
      sheetOpen: false,
      pulledAt: 20,
      playAt: 9,
      entries: {
        "amy-01": { character: char("Amy-01", 8), updatedAt: 20, source: "sheet" as const },
      },
    };
    const merged = overlayHubStates(seed, live);
    assert.equal(merged.entries["amy-01"].character.hp.current, 8);
    assert.equal(merged.entries["amy-01"].source, "sheet");
    assert.equal(merged.entries.waffle.character.hp.current, 6);
  });

  it("play writes keep the stored portrait", () => {
    resetHub();
    const pictured = { ...char("Waffle", 6), portrait: "/portraits/waffle.jpg" };
    writeHubCharacter(pictured, "sheet", 1000);
    writeHubCharacter(
      { ...char("Waffle", 3), portrait: "/api/character-portrait/Waffle?v=99" },
      "play",
      2000,
    );
    assert.equal(readHubCharacter("Waffle")?.character.portrait, "/portraits/waffle.jpg");
    assert.equal(readHubCharacter("Waffle")?.character.hp.current, 3);
  });

  it("replacePortrait updates the stored portrait on play write", () => {
    resetHub();
    writeHubCharacter(
      { ...char("Waffle", 6), portrait: "/portraits/waffle.jpg" },
      "sheet",
      1000,
    );
    writeHubCharacter(
      { ...char("Waffle", 6), portrait: "/api/character-portrait/Waffle?v=new" },
      "play",
      2000,
      { replacePortrait: true },
    );
    assert.equal(
      readHubCharacter("Waffle")?.character.portrait,
      "/api/character-portrait/Waffle?v=new",
    );
  });

  it("play writes cannot wipe sheet knowledge and initiative", () => {
    resetHub();
    writeHubCharacter(
      {
        ...char("Amy-01", 6),
        name: "涅墨西斯",
        knowledge: { current: 0, max: 1, label: "知識點" },
        initiative: 2,
      },
      "sheet",
      1000,
    );
    writeHubCharacter(
      {
        ...char("Amy-01", 4),
        name: "涅墨西斯",
        knowledge: { current: 0, max: 0, label: "知識點" },
        initiative: 0,
      },
      "play",
      2000,
    );
    const row = readHubCharacter("Amy-01");
    assert.equal(row?.character.hp.current, 4);
    assert.equal(row?.character.knowledge.max, 1);
    assert.equal(row?.character.initiative, 2);
  });

  it("keeps one file per character name", () => {
    resetHub();
    writeHubCharacter(
      { ...char("Waffle", 6), name: "涅墨西斯" },
      "sheet",
      1000,
    );
    writeHubCharacter(
      { ...char("Amy-01", 4), name: "涅墨西斯" },
      "sheet",
      2000,
    );
    assert.equal(snapshotHub().count, 1);
    assert.equal(readHubCharacter("Amy-01")?.character.hp.current, 4);
    assert.equal(readHubCharacter("Waffle"), undefined);
    writeHubCharacter(
      { ...char("Waffle", 2), name: "涅墨西斯" },
      "play",
      3000,
    );
    assert.equal(snapshotHub().count, 1);
    assert.equal(readHubCharacter("Amy-01")?.character.tabId, "Amy-01");
    assert.equal(readHubCharacter("Amy-01")?.character.hp.current, 2);
  });
});

function emptyLike() {
  return { sheetOpen: false, pulledAt: 0, playAt: 0, wipeAt: 0, entries: {} };
}
