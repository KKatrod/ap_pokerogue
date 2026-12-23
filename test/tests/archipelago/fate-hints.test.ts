import {
  archipelago,
  getDexLocationId,
  getShopLocationId,
  getTrainerLocationId,
  getWaveLocationId,
} from "#app/archipelago/archipelago";
import { SpeciesId } from "#enums/species-id";
import { TrainerType } from "#enums/trainer-type";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** "See the Fate": the hints of Archipelakazam, all of them useful to this player */
describe("Archipelago - Fate hints", () => {
  let phaserGame: Phaser.Game;
  let checked: Set<number>;
  // biome-ignore lint/suspicious/noExplicitAny: private fields of the manager, set for the test
  const manager = archipelago as any;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    new GameManager(phaserGame);
    checked = new Set();
    manager.profile = {};
    manager.receivedItems = [];
    // biome-ignore lint/suspicious/noExplicitAny: only the useful part of the packet
    archipelago.client.connected = { slot: 1 } as any;
    vi.spyOn(archipelago, "saveProfile").mockImplementation(() => {});
    vi.spyOn(archipelago, "isLocationChecked").mockImplementation(id => checked.has(id));
    vi.spyOn(archipelago.client, "createHints").mockImplementation(() => {});
    vi.spyOn(archipelago.client, "getPlayerName").mockImplementation((player: number) => `P${player}`);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    archipelago.client.connected = null;
    Object.assign(manager, { profile: null, slotData: {}, receivedItems: [] });
  });

  const passHint = (item: string, location_id: number) => ({
    item,
    item_id: 1,
    location: `Chest ${location_id}`,
    location_id,
    finder: 2,
    game: "Undertale",
  });
  const receive = (player: number, location: number) => manager.receivedItems.push({ item: 1, player, location });

  it("a pass: one not received yet", () => {
    manager.slotData = { fate_pass_hints: [passHint("Progressive Floor Pass", 5), passHint("Biome Pass - Sea", 6)] };
    receive(2, 5);
    expect(archipelago.takeFatePassHint()).toContain("Biome Pass - Sea");
  });

  it("an important item: its place in this world and its owner, a different one each time", () => {
    const places = [
      getWaveLocationId(12),
      getWaveLocationId(37),
      getShopLocationId(15),
      getDexLocationId(SpeciesId.PIKACHU),
      getTrainerLocationId(TrainerType.BROCK),
      getTrainerLocationId(TrainerType.HIKER),
    ];
    manager.slotData = {
      final_wave: 200,
      shop_item_count: 70,
      shop_items_per_tier: 10,
      fate_local_hints: places.map((location_id, i) => ({ location_id, owner: i === 1 ? 1 : 2 })),
    };
    checked.add(places[0]);
    const hints = Array.from({ length: 5 }, () => archipelago.takeFateLocalHint());
    expect(hints[0]).toContain("37");
    expect(hints[0]).not.toContain("P1");
    expect(hints[1]).toContain("P2");
    expect(hints[1]).toContain("tier 2");
    expect(hints[2]).toContain("Pikachu");
    expect(hints[3]).toContain("Brock");
    expect(new Set(hints).size).toBe(5);
    expect(hints.join()).not.toMatch(/undefined|\{\{/);
    // The item must stay unknown: not added to the hints of the multiworld
    expect(archipelago.client.createHints).not.toHaveBeenCalled();
  });

  it("find the way: an item of this player not received yet, and the other ones of the region", () => {
    manager.slotData = {
      fate_item_region_hints: [
        { region: "Ruins", world: 2, game: "Undertale", count: 9, items: [{ item: "Map", location_id: 1 }] },
        {
          region: "Hotland",
          world: 2,
          game: "Undertale",
          count: 4,
          items: [
            { item: "Zygarde Core", location_id: 10 },
            { item: "Zygarde Cell", location_id: 11 },
          ],
        },
        { region: "", world: 3, game: "Timespinner", count: 1, items: [{ item: "Fly Ticket", location_id: 20 }] },
      ],
    };
    receive(2, 1);
    receive(2, 10);
    const first = archipelago.takeFateRegionHint();
    for (const text of ["Zygarde Cell", "Hotland", "P2", "Undertale", "3 other"]) {
      expect(first).toContain(text);
    }
    const second = archipelago.takeFateRegionHint();
    expect(second).toContain("Fly Ticket");
    expect(second).toContain("somewhere in the world of P3");
  });

  it("gives another kind of hint when there is nothing to tell (solo game, older seed)", () => {
    manager.slotData = { fate_pass_hints: [passHint("Progressive Floor Pass", 5)] };
    expect(archipelago.takeFateLocalHint()).toContain("Chest 5");
    expect(archipelago.takeFateRegionHint()).toContain("Chest 5");
    manager.slotData = {};
    expect(archipelago.takeFateRegionHint()).toBe(archipelago.takeFatePassHint());
  });
});
