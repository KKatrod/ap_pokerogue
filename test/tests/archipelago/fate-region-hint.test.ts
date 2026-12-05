import { archipelago } from "#app/archipelago/archipelago";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** "See the Fate" - "Find the way": a region of another player and its progression items */
describe("Archipelago - Fate region hint", () => {
  let phaserGame: Phaser.Game;
  // biome-ignore lint/suspicious/noExplicitAny: private fields of the manager, set for the test
  const manager = archipelago as any;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    new GameManager(phaserGame);
    manager.profile = {};
    vi.spyOn(archipelago, "saveProfile").mockImplementation(() => {});
    vi.spyOn(archipelago.client, "getPlayerName").mockImplementation((player: number) => `P${player}`);
  });

  afterEach(() => {
    manager.profile = null;
    manager.slotData = {};
    vi.restoreAllMocks();
  });

  it("tells the region, its world and how many progression items it holds, a different region each time", () => {
    manager.slotData = {
      fate_region_hints: [
        // Hints of older seeds also name one of the items: it is not told anymore
        { region: "Hotland", world: 2, game: "Undertale", count: 4, item: "Timespinner Wheel", owner: 3 },
        { region: "Castle Keep", world: 3, game: "Timespinner", count: 1 },
        { region: "Waterfall", world: 2, game: "Undertale", count: 0 },
      ],
    };

    const first = archipelago.takeFateRegionHint();
    expect(first).toContain("Hotland");
    expect(first).toContain("P2");
    expect(first).toContain("Undertale");
    expect(first).toContain("4");
    expect(first).not.toContain("Timespinner Wheel");

    // The next ones are other regions, with a single progression item, then none
    const second = archipelago.takeFateRegionHint();
    expect(second).toContain("Castle Keep");
    const third = archipelago.takeFateRegionHint();
    expect(third).toContain("Waterfall");
    expect(third).not.toBe(second.replace("Castle Keep", "Waterfall"));
    expect(manager.profile.fateShownRegions).toEqual([0, 1, 2]);
  });

  it("has nothing to tell without region hints (older seeds)", () => {
    manager.slotData = {};
    expect(archipelago.takeFateRegionHint()).not.toContain("undefined");
  });
});
