import { getTrackerTabs } from "#app/archipelago/ap-tracker";
import {
  AP_BASE_ID,
  ApDexsanityMode,
  ApGoal,
  archipelago,
  getDexLocationId,
  getTrainerLocationId,
} from "#app/archipelago/archipelago";
import { SpeciesId } from "#enums/species-id";
import { TrainerType } from "#enums/trainer-type";
import { TrainerVariant } from "#enums/trainer-variant";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import apData from "../../../src/archipelago/ap-data.json";

const itemId = (key: string) => AP_BASE_ID + apData.items.find(item => item.key === key)!.offset;

describe("Archipelago - Goals", () => {
  let phaserGame: Phaser.Game;
  let setStatus: MockInstance;
  let index: number;
  // biome-ignore lint/suspicious/noExplicitAny: private members
  const ap = archipelago as any;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    new GameManager(phaserGame);
    index = 0;
    setStatus = vi.spyOn(archipelago.client, "setStatus").mockImplementation(() => {});
    vi.spyOn(archipelago.client, "checkLocations").mockImplementation(() => {});
    vi.spyOn(ap, "saveProfile").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    archipelago.client.connected = null;
    Object.assign(ap, { active: false, slotData: {}, profile: null, receivedItems: [], slotConnection: null });
  });

  function useSeed(goal: ApGoal): void {
    const connected = { slot: 1, checked_locations: [], slot_info: { 1: { game: apData.game, name: "P", type: 1 } } };
    // biome-ignore lint/suspicious/noExplicitAny: only the useful part of the packet
    archipelago.client.connected = connected as any;
    Object.assign(ap, {
      active: true,
      slotConnection: connected,
      receivedItems: [],
      profile: { checkedLocations: [], starterData: {}, dexData: {}, announced: 0, goalReached: false },
      slotData: {
        goal,
        core_goal: 2,
        cell_goal: 3,
        dexsanity: ApDexsanityMode.ALL,
        dexsanity_species: [SpeciesId.PIKACHU, SpeciesId.UNOWN],
        trainersanity_trainers: [TrainerType.BROCK, TrainerType.LORELEI],
      },
    });
  }

  const receive = (...keys: string[]) => {
    ap.onReceivedItems(
      index,
      keys.map(key => ({ item: itemId(key), location: 1, player: 1, flags: 1 })),
    );
    index += keys.length;
  };
  const beat = (trainerType: TrainerType) =>
    // biome-ignore lint/suspicious/noExplicitAny: only the useful part of the trainer
    archipelago.onTrainerDefeated({ config: { trainerType }, variant: TrainerVariant.DEFAULT } as any);

  it("eternatus: needs the final boss only", () => {
    useSeed(ApGoal.ETERNATUS);
    archipelago.onFinalBossDefeated();
    expect(setStatus).toHaveBeenCalledOnce();
  });

  it("trainer: needs every trainer of the list, and not the final boss", () => {
    useSeed(ApGoal.TRAINER);
    archipelago.onFinalBossDefeated();
    beat(TrainerType.BROCK);
    beat(TrainerType.BROCK);
    expect(setStatus).not.toHaveBeenCalled();
    beat(TrainerType.LORELEI);
    expect(setStatus).toHaveBeenCalledOnce();
  });

  it("zygarde_hunt: needs the Cores and the Cells, whatever the extra ones", () => {
    useSeed(ApGoal.ZYGARDE_HUNT);
    receive("ZYGARDE_CELL", "ZYGARDE_CELL", "ZYGARDE_CELL", "ZYGARDE_CELL", "ZYGARDE_CORE");
    expect(setStatus).not.toHaveBeenCalled();
    expect(archipelago.getGoalProgress()).toEqual([
      { key: "core", done: 1, total: 2 },
      { key: "cell", done: 3, total: 3 },
    ]);
    expect(archipelago.consumeAnnouncements()).toHaveLength(1);
    receive("ZYGARDE_CORE");
    expect(setStatus).toHaveBeenCalledOnce();
    // The progress, then the goal, told once
    expect(archipelago.consumeAnnouncements()).toHaveLength(2);
    expect(archipelago.consumeAnnouncements()).toHaveLength(0);
    // Nothing to give to the team
    expect(archipelago.getPendingDeliveries()).toHaveLength(0);
  });

  it.each([
    { length: "normal", finalWave: 200, passes: 19 },
    { length: "blitz", finalWave: 100, passes: 9 },
  ])("start_with_floor_passes ($length): opens every floor, told in a single message", ({ finalWave, passes }) => {
    useSeed(ApGoal.TRAINER);
    Object.assign(ap.slotData, { final_wave: finalWave, blitz: finalWave === 100 });
    expect(archipelago.canAdvanceFrom(10)).toBe(false);

    // The items given from the start come together with the connection
    receive(...new Array(passes).fill("FLOOR_PASS"));
    expect(archipelago.getMaxWave()).toBe(finalWave);
    for (let wave = 10; wave < finalWave; wave += 10) {
      expect(archipelago.canAdvanceFrom(wave)).toBe(true);
    }
    expect(archipelago.consumeAnnouncements()).toHaveLength(1);
    expect(archipelago.consumeAnnouncements()).toHaveLength(0);
    expect(archipelago.getPendingDeliveries()).toHaveLength(0);

    // With biome_passes: end_only, the last block still needs its own pass
    ap.slotData.end_pass = true;
    expect(archipelago.canAdvanceFrom(finalWave - 20)).toBe(true);
    expect(archipelago.canAdvanceFrom(finalWave - 10)).toBe(false);
  });

  it("does not complete the goal of the previous slot with the items of a new connection", () => {
    useSeed(ApGoal.ZYGARDE_HUNT);
    // biome-ignore lint/suspicious/noExplicitAny: only the useful part of the packet
    archipelago.client.connected = { slot: 2, checked_locations: [] } as any;
    receive("ZYGARDE_CELL", "ZYGARDE_CELL", "ZYGARDE_CELL", "ZYGARDE_CORE", "ZYGARDE_CORE");
    expect(setStatus).not.toHaveBeenCalled();
  });

  it("insanity: needs every other goal, in any order", () => {
    useSeed(ApGoal.INSANITY);
    const goals = Object.values(ApGoal).filter(g => typeof g === "number" && g !== ApGoal.INSANITY) as ApGoal[];
    expect(goals.every(goal => archipelago.hasGoal(goal))).toBe(true);

    const steps = [
      () => archipelago.onFinalBossDefeated(),
      () => receive("ZYGARDE_CORE", "ZYGARDE_CORE", "ZYGARDE_CELL", "ZYGARDE_CELL", "ZYGARDE_CELL"),
      () => beat(TrainerType.LORELEI),
      () => beat(TrainerType.BROCK),
      () => ap.checkLocation(getDexLocationId(SpeciesId.PIKACHU)),
    ];
    for (const step of steps) {
      step();
      ap.checkGoal();
      expect(setStatus).not.toHaveBeenCalled();
    }
    archipelago.onPokemonObtained(SpeciesId.UNOWN, true);
    expect(setStatus).toHaveBeenCalledOnce();
    expect(getTrackerTabs().find(t => t.key === "goals")).toMatchObject({ done: 5, total: 5 });
  });

  it("completes a goal reached while offline at the next connection", () => {
    useSeed(ApGoal.TRAINER);
    ap.profile.checkedLocations = [TrainerType.BROCK, TrainerType.LORELEI].map(getTrainerLocationId);
    ap.checkGoal();
    expect(ap.profile.goalReached).toBe(true);
  });
});
