import { archipelago, formatItemCounts } from "#app/archipelago/archipelago";
import { getGameMode } from "#app/game-mode";
import { globalScene } from "#app/global-scene";
import { GameModes } from "#enums/game-modes";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

describe("Archipelago - received items and Katrod", () => {
  let phaserGame: Phaser.Game;
  const manager = archipelago as any;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    new GameManager(phaserGame);
  });

  afterEach(() => {
    manager.active = false;
    manager.katrodWave = undefined;
    vi.restoreAllMocks();
  });

  it("groups the identical items in one name with their count", () => {
    expect(
      formatItemCounts([
        { name: "Poké Ball", count: 5 },
        { name: "Potion", count: 1 },
        { name: "Poké Ball", count: 15 },
        { name: "Rare Candy", count: 1 },
      ]),
    ).toBe("Poké Ball ×20, Potion, Rare Candy");
  });

  it("brings Katrod in about 1 run out of 8, on a floor between 11 and 189", () => {
    manager.active = true;
    vi.spyOn(archipelago, "isKatrodEncounterEnabled").mockReturnValue(true);
    vi.spyOn(archipelago, "isBlitz").mockReturnValue(false);
    const gameMode = globalScene.gameMode;
    globalScene.gameMode = getGameMode(GameModes.CLASSIC);
    globalScene.gameMode.isArchipelago = true;
    const runs = 800;
    let met = 0;
    for (let i = 0; i < runs; i++) {
      (globalScene as any).seed = `katrod-test-${i}`;
      const wave = archipelago.getKatrodWave();
      if (wave !== null) {
        met++;
        expect(wave).toBeGreaterThanOrEqual(11);
        expect(wave).toBeLessThanOrEqual(189);
        expect(wave).not.toBe(archipelago.getFateWave());
        // Same floor for the same run
        expect(archipelago.getKatrodWave()).toBe(wave);
      }
    }
    globalScene.gameMode = gameMode;
    expect(met / runs).toBeGreaterThan(0.08);
    expect(met / runs).toBeLessThan(0.18);
  });
});
