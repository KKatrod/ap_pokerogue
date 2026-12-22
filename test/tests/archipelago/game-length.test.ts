import { apHooks } from "#app/archipelago/ap-hooks";
import { archipelago, getBiomeLocationId, getWaveLocationId } from "#app/archipelago/archipelago";
import { getGameMode } from "#app/game-mode";
import { BiomeId } from "#enums/biome-id";
import { GameModes } from "#enums/game-modes";
import { MoveId } from "#enums/move-id";
import { SpeciesId } from "#enums/species-id";
import { TrainerType } from "#enums/trainer-type";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** Elite Four and Champion of each game, in the order of the pools of the fixed battles */
const LEAGUES: TrainerType[][] = [
  [TrainerType.LORELEI, TrainerType.BRUNO, TrainerType.AGATHA, TrainerType.LANCE],
  [TrainerType.WILL, TrainerType.KOGA, TrainerType.BRUNO, TrainerType.KAREN],
  [TrainerType.SIDNEY, TrainerType.PHOEBE, TrainerType.GLACIA, TrainerType.DRAKE],
  [TrainerType.AARON, TrainerType.BERTHA, TrainerType.FLINT, TrainerType.LUCIAN],
  [TrainerType.SHAUNTAL, TrainerType.MARSHAL, TrainerType.GRIMSLEY, TrainerType.CAITLIN],
  [TrainerType.MALVA, TrainerType.SIEBOLD, TrainerType.WIKSTROM, TrainerType.DRASNA],
];

describe("Archipelago - game length", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    game = new GameManager(phaserGame);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** An Archipelago run mode of the given length */
  function useGameMode(length: "blitz" | "normal" | "endless") {
    vi.spyOn(apHooks, "isBlitz").mockReturnValue(length === "blitz");
    vi.spyOn(apHooks, "isEndless").mockReturnValue(length === "endless");
    const gameMode = getGameMode(GameModes.CLASSIC);
    gameMode.isArchipelago = true;
    return gameMode;
  }

  it.each(["blitz", "normal"] as const)("draws the whole Elite Four from the same game (%s)", length => {
    const gameMode = useGameMode(length);
    game.scene.gameMode = gameMode;
    const waves = [182, 184, 186, 188].map(wave => gameMode.getFixedBossWave(wave));
    const found = new Set<number>();
    for (let i = 0; i < 40; i++) {
      game.scene.setSeed(`league${i}`);
      const members = waves.map(waveIndex => {
        const resolved: any = { waveIndex };
        game.scene["handleFixedBattle"](resolved);
        return resolved.trainer.config.trainerType as TrainerType;
      });
      const byFirst = LEAGUES.findIndex(l => l[0] === members[0]);
      const byLast = LEAGUES.findIndex(l => l[3] === members[3]);
      expect(byFirst).toBe(byLast);
      if (byFirst >= 0) {
        expect(members).toEqual(LEAGUES[byFirst]);
        found.add(byFirst);
      }
    }
    expect(found.size).toBeGreaterThan(2);
  });

  it("ends the run on the final boss, except with Endless where it comes back every 200 floors", () => {
    const wins = (length: Parameters<typeof useGameMode>[0]) => {
      const gameMode = useGameMode(length);
      return [100, 200, 201, 400].map(wave => [
        gameMode.isWaveFinal(wave),
        gameMode.isRunWonAt(wave),
        gameMode.isPastFinalWave(wave),
      ]);
    };
    const no = [false, false, false];
    expect(wins("normal")).toEqual([no, [true, true, false], [false, false, true], [false, false, true]]);
    expect(wins("blitz")[0]).toEqual([true, true, false]);
    expect(wins("endless")).toEqual([no, [true, false, false], no, [true, false, false]]);
  });

  it("opens the floors after the final boss, whose biome floors still hold checks", () => {
    vi.spyOn(archipelago, "isEndless").mockReturnValue(true);
    vi.spyOn(archipelago, "getFinalWave").mockReturnValue(200);
    vi.spyOn(archipelago, "getFloorPassCount").mockReturnValue(19);
    vi.spyOn(archipelago, "getLocationMode").mockReturnValue(2);
    vi.spyOn(archipelago, "getFloorChecks").mockReturnValue(1);
    expect([199, 200, 201, 210, 405].map(wave => archipelago.canAdvanceFrom(wave))).toEqual(new Array(5).fill(true));

    const sent = vi.spyOn(archipelago as any, "checkLocationsWithNotice").mockImplementation(() => {});
    const clear = (wave: number, biome: BiomeId) => {
      sent.mockClear();
      archipelago.onWaveStarted(wave, biome);
      archipelago.onWaveCleared(wave);
      return sent.mock.calls.flatMap(call => call[0] as number[]);
    };
    expect(clear(199, BiomeId.END)).toEqual([getWaveLocationId(199), getBiomeLocationId(BiomeId.END, 9)]);
    expect(clear(200, BiomeId.END)).toEqual([]);
    expect(clear(203, BiomeId.TOWN)).toEqual([getBiomeLocationId(BiomeId.TOWN, 3)]);
    expect(clear(400, BiomeId.END)).toEqual([]);
  });

  it("goes on from the Town after Eternatus, with the goal sent", async () => {
    game.override
      .startingWave(200)
      .startingBiome(BiomeId.END)
      .criticalHits(false)
      .enemyMoveset(MoveId.SPLASH)
      .startingLevel(10000);
    await game.runToFinalBossEncounter([SpeciesId.KYUREM], GameModes.CLASSIC);
    game.scene.gameMode.isArchipelago = true;
    vi.spyOn(apHooks, "isEndless").mockReturnValue(true);
    vi.spyOn(archipelago, "isEndless").mockReturnValue(true);
    const goal = vi.spyOn(archipelago, "onFinalBossDefeated");

    game.move.use(MoveId.DRAGON_PULSE);
    await game.toNextTurn();
    game.move.use(MoveId.DRAGON_PULSE);
    await game.toNextWave();

    expect(goal).toHaveBeenCalledOnce();
    expect(game.scene.currentBattle.waveIndex).toBe(201);
    expect(game.scene.arena.biomeId).toBe(BiomeId.TOWN);
    expect(game.scene.phaseManager.hasPhaseOfType("GameOverPhase")).toBe(false);
  });
});
