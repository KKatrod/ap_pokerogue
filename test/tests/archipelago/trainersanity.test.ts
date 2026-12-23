import { apHooks } from "#app/archipelago/ap-hooks";
import { getBiomeChoiceHints, getTrackerTabs } from "#app/archipelago/ap-tracker";
import { AP_LEAGUES, AP_TRAINERS } from "#app/archipelago/ap-trainers";
import { archipelago, getTrainerLocationId } from "#app/archipelago/archipelago";
import { getGameMode } from "#app/game-mode";
import { allBiomes } from "#data/data-lists";
import { BattleType } from "#enums/battle-type";
import { BiomeId } from "#enums/biome-id";
import { BiomePoolTier } from "#enums/biome-pool-tier";
import { GameModes } from "#enums/game-modes";
import { MoveId } from "#enums/move-id";
import { SpeciesId } from "#enums/species-id";
import { TrainerType } from "#enums/trainer-type";
import { TrainerVariant } from "#enums/trainer-variant";
import { Trainer } from "#field/trainer";
import { GameManager } from "#test/framework/game-manager";
import { getBiomeName } from "#utils/common";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const LEAGUE_FLOORS = [182, 184, 186, 188, 190];

describe("Archipelago - Trainersanity", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;
  let checked: Set<number>;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    game = new GameManager(phaserGame);
    checked = new Set();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.assign(archipelago, { active: false, slotData: {}, runLeague: null, profile: null });
  });

  /** An Archipelago run with checks on the given trainers */
  function useSeed(trainers: TrainerType[], slotData: Record<string, unknown> = {}): void {
    Object.assign(archipelago, {
      active: true,
      profile: {},
      slotData: { trainersanity_trainers: trainers, ...slotData },
    });
    vi.spyOn(archipelago, "isLocationChecked").mockImplementation(id => checked.has(id));
    vi.spyOn(archipelago, "checkLocationsWithNotice").mockImplementation(ids => {
      ids.forEach(id => checked.add(id));
      return ids;
    });
    game.scene.gameMode = getGameMode(GameModes.CLASSIC);
    game.scene.gameMode.isArchipelago = true;
  }

  const beat = (...types: TrainerType[]) => types.forEach(type => checked.add(getTrainerLocationId(type)));
  const kind = (...kinds: string[]) => [...AP_TRAINERS.values()].filter(t => kinds.includes(t.kind)).map(t => t.type);

  function drawLeagueBattle(classicWave: number): TrainerType {
    const resolved: any = { waveIndex: game.scene.gameMode.getFixedBossWave(classicWave) };
    game.scene["handleFixedBattle"](resolved);
    return resolved.trainer.config.trainerType;
  }

  it("knows the same trainers as the game", () => {
    for (const [biomeId, { trainerPool }] of allBiomes) {
      for (const leader of trainerPool[BiomePoolTier.BOSS]) {
        expect(AP_TRAINERS.get(leader)).toMatchObject({ kind: "leader", biomes: [biomeId] });
      }
    }
    expect(kind("leader")).toHaveLength(74);
    expect(kind("elite", "champion")).toHaveLength(58);
  });

  it("sends the Gym Leaders not beaten yet first", () => {
    useSeed(kind("leader"));
    game.scene.newArena(BiomeId.CAVE);
    vi.spyOn(game.scene.gameMode, "isGymWave").mockReturnValue(true);
    const draw = () => new Set(Array.from({ length: 40 }, () => game.scene.arena.randomTrainerType(20, false, true)));

    expect(draw()).toEqual(new Set([TrainerType.BROCK, TrainerType.ROXANNE, TrainerType.ROARK]));
    beat(TrainerType.BROCK, TrainerType.ROARK);
    expect(draw()).toEqual(new Set([TrainerType.ROXANNE]));
    // All beaten: the usual draw
    beat(TrainerType.ROXANNE);
    expect(draw().size).toBe(3);
  });

  it("sends the trainer classes not beaten yet first, only with their checks", () => {
    useSeed(kind("class"));
    game.scene.newArena(BiomeId.GRASS);
    const classes = [...AP_TRAINERS.values()].filter(t => t.kind === "class" && t.biomes.includes(BiomeId.GRASS));
    const last = TrainerType.BLACK_BELT;
    beat(...classes.map(t => t.type).filter(type => type !== last));
    for (let i = 0; i < 20; i++) {
      expect(game.scene.arena.randomTrainerType(13, false, true)).toBe(last);
    }

    useSeed(kind("leader"));
    const drawn = new Set(Array.from({ length: 40 }, () => game.scene.arena.randomTrainerType(13, false, true)));
    expect(drawn.size).toBeGreaterThan(1);
  });

  it.each([false, true])("keeps the league of one game, until every member was beaten (blitz: %s)", blitz => {
    useSeed(kind("elite", "champion"), { blitz });
    let runs = 0;
    while (archipelago.getUnbeatenTrainers(kind("elite", "champion")).length > 0) {
      runs++;
      game.scene.setSeed(`run${runs}`);
      archipelago.restoreSessionState(undefined);
      const league: TrainerType[] = [];
      for (const wave of LEAGUE_FLOORS) {
        league.push(drawLeagueBattle(wave));
        // Each victory changes the trainers left; the session is saved and loaded between the battles
        beat(league.at(-1)!);
        archipelago.restoreSessionState(JSON.parse(JSON.stringify(archipelago.getSessionState())));
      }
      expect(AP_LEAGUES.some(l => l.every((members, i) => members.includes(league[i])))).toBe(true);
    }
    // Two trainers for some battles: the fewest runs possible
    expect(runs).toBe(16);
  });

  it("only uses the league of a single generation", () => {
    useSeed(AP_LEAGUES[1].flat(), { generations: [2] });
    expect(drawLeagueBattle(182)).toBe(TrainerType.WILL);
    expect(drawLeagueBattle(186)).toBe(TrainerType.BRUNO);
  });

  it("sends the check of a beaten trainer, and of both Tate and Liza", async () => {
    useSeed(kind("leader"));
    archipelago.onTrainerDefeated(new Trainer(TrainerType.BROCK, TrainerVariant.DEFAULT));
    archipelago.onTrainerDefeated(new Trainer(TrainerType.TATE, TrainerVariant.DOUBLE));
    archipelago.onTrainerDefeated(new Trainer(TrainerType.LORELEI, TrainerVariant.DEFAULT));
    expect(checked).toEqual(
      new Set([TrainerType.BROCK, TrainerType.TATE, TrainerType.LIZA].map(type => getTrainerLocationId(type))),
    );
  });

  it("sends the check once the battle is won", async () => {
    game.override
      .battleType(BattleType.TRAINER)
      .randomTrainer({ trainerType: TrainerType.HIKER })
      .startingWave(12)
      .startingLevel(1000)
      .enemyMoveset(MoveId.SPLASH);
    await game.classicMode.startBattle(SpeciesId.KYUREM);
    useSeed([TrainerType.HIKER]);
    const defeated = vi.spyOn(archipelago, "onTrainerDefeated");
    const [first, ...others] = game.scene.currentBattle.enemyParty;
    others.forEach(pokemon => (pokemon.hp = 0));
    expect(first.hp).toBeGreaterThan(0);
    game.move.use(MoveId.DRAGON_PULSE);
    await game.phaseInterceptor.to("TrainerVictoryPhase");
    expect(defeated).toHaveBeenCalledOnce();
    expect(checked).toContain(getTrainerLocationId(TrainerType.HIKER));
  });

  describe("more_champions", () => {
    const extraFloors = (biome: BiomeId, offsetGym: boolean, last = 200) => {
      game.scene.newArena(biome);
      game.scene.offsetGym = offsetGym;
      return Array.from({ length: last }, (_, i) => i + 1).filter(w => game.scene.gameMode.isExtraLeaderWave(w));
    };

    it.each([
      { blitz: false, offsetGym: false, extra: 18 - 6 },
      { blitz: false, offsetGym: true, extra: 18 - 6 },
      { blitz: true, offsetGym: false, extra: 8 - 5 },
    ])("adds a Gym Leader to each block, never on an important battle (%o)", ({ blitz, offsetGym, extra }) => {
      useSeed([], { more_champions: true, blitz });
      const last = blitz ? 90 : 190;
      const floors = extraFloors(BiomeId.CAVE, offsetGym, last).filter(w => w > 10);
      const { gameMode } = game.scene;
      expect(floors).toHaveLength(extra);
      for (const wave of floors) {
        expect(gameMode.isFixedBattle(wave)).toBe(false);
        expect(gameMode.isGymWave(wave, offsetGym)).toBe(false);
        expect(wave % 10).toBe(9);
        expect(gameMode.isWaveTrainer(wave)).toBe(true);
        expect(AP_TRAINERS.get(game.scene.arena.randomTrainerType(wave))?.kind).toBe("leader");
      }
      // Every block between the Town and the End has exactly one Gym Leader
      for (let first = 11; first < last; first += 10) {
        const waves = Array.from({ length: 10 }, (_, i) => first + i);
        expect(waves.filter(w => floors.includes(w) || gameMode.isGymWave(w, offsetGym))).toHaveLength(1);
      }
    });

    it("adds none in the Town, the End, or once the Gym Leaders of the biome were beaten", () => {
      useSeed(kind("leader"), { more_champions: true });
      expect(extraFloors(BiomeId.TOWN, false)).toEqual([]);
      expect(extraFloors(BiomeId.END, false)).toEqual([]);
      expect(extraFloors(BiomeId.GRASS, false)).not.toEqual([]);
      beat(TrainerType.ERIKA);
      expect(extraFloors(BiomeId.GRASS, false)).toEqual([]);
    });

    it("changes nothing without the option", () => {
      useSeed(kind("leader"));
      expect(extraFloors(BiomeId.CAVE, false)).toEqual([]);
      expect(apHooks.isExtraLeaderWave(39)).toBe(false);
    });
  });

  describe("tracker", () => {
    const trainersTab = () => getTrackerTabs().find(t => t.key === "trainers")!;
    const group = (biome: BiomeId) => trainersTab().groups.find(g => g.biome === biome)!;
    const passes = (count: number) => vi.spyOn(archipelago, "getFloorPassCount").mockReturnValue(count);

    it("lists the trainers by biome and by league, those left first", () => {
      useSeed([...AP_TRAINERS.keys()]);
      beat(TrainerType.BROCK, TrainerType.BRUNO);
      passes(0);
      const tab = trainersTab();
      // A class met in several biomes, or a member of two leagues, counts once
      expect(tab).toMatchObject({ total: AP_TRAINERS.size, done: 2 });
      expect(tab.groups.filter(g => g.biome === undefined)).toHaveLength(10);
      const cave = group(BiomeId.CAVE);
      expect(cave.label).toBe(getBiomeName(BiomeId.CAVE));
      expect(cave.checks[0].trainerType).toBe(TrainerType.ROXANNE);
      expect(cave.checks.at(-1)).toMatchObject({ trainerType: TrainerType.BROCK, status: "done" });
      // The Youngster of the Town
      expect(group(BiomeId.TOWN).status).toBe("available");
    });

    it("needs a path to the biome which ends on a Gym Leader block", () => {
      useSeed(kind("leader", "elite", "champion"));
      passes(1);
      expect(group(BiomeId.PLAINS).status).toBe("available");
      // Without the Map, the biomes after the Plains only come up by chance
      const hasMap = vi.spyOn(archipelago, "hasMap").mockReturnValue(false);
      passes(4);
      expect(group(BiomeId.PLAINS).status).toBe("available");
      expect(group(BiomeId.TALL_GRASS).status).toBe("reachable");
      hasMap.mockReturnValue(true);
      // 3 biomes away: no Gym Leader on floors 31-40, the next ones are on floors 41-50
      passes(3);
      expect(group(BiomeId.TALL_GRASS).status).toBe("locked");
      (archipelago as any).slotData.more_champions = true;
      expect(group(BiomeId.TALL_GRASS).status).toBe("available");
      (archipelago as any).slotData.more_champions = false;
      // Same numbers of biomes as the apworld
      const open = [1, 2, 3, 4, 5, 6, 7].map(count => {
        passes(count);
        return trainersTab().groups.filter(g => g.status === "available").length;
      });
      expect(open).toEqual([1, 4, 4, 14, 23, 23, 33]);

      passes(17);
      expect(trainersTab().groups.at(-1)!.status).toBe("locked");
      passes(18);
      expect(trainersTab().groups.at(-1)!.status).toBe("available");
    });

    it("colors a destination once its trainers were beaten too", () => {
      useSeed(kind("leader"));
      expect(getBiomeChoiceHints([BiomeId.GRASS]).get(BiomeId.GRASS)).toBe("new");
      beat(TrainerType.ERIKA);
      expect(getBiomeChoiceHints([BiomeId.GRASS]).get(BiomeId.GRASS)).toBe("done");
    });
  });
});
