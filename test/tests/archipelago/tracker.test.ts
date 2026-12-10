import { countDexLeftInBiome, getBiomeChoiceHints, getTrackerTabs, type TrackerTab } from "#app/archipelago/ap-tracker";
import {
  ApDexsanityMode,
  ApLocationMode,
  archipelago,
  getBiomeLocationId,
  getDexLocationId,
  getWaveLocationId,
} from "#app/archipelago/archipelago";
import { BiomeId } from "#enums/biome-id";
import { SpeciesId } from "#enums/species-id";
import { GameManager } from "#test/framework/game-manager";
import { getBiomeName } from "#utils/common";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

interface Seed {
  mode?: ApLocationMode;
  passes?: number;
  biomePasses?: boolean;
  receivedBiomePasses?: BiomeId[];
  map?: boolean;
  fly?: boolean;
  checked?: number[];
  shopCount?: number;
  dexsanity?: ApDexsanityMode;
  dexSpecies?: number[];
  biomeMap?: [BiomeId, BiomeId][];
}

/** Fakes a connected Archipelago seed */
function useSeed(seed: Seed): void {
  vi.spyOn(archipelago, "isActive", "get").mockReturnValue(true);
  vi.spyOn(archipelago, "getLocationMode").mockReturnValue(seed.mode ?? ApLocationMode.FLOORS);
  vi.spyOn(archipelago, "getFloorPassCount").mockReturnValue(seed.passes ?? 0);
  vi.spyOn(archipelago, "getFinalWave").mockReturnValue(200);
  vi.spyOn(archipelago, "getFloorChecks").mockReturnValue(1);
  vi.spyOn(archipelago, "isBiomePassesEnabled").mockReturnValue(seed.biomePasses ?? false);
  vi.spyOn(archipelago, "hasBiomePass").mockImplementation(
    biome => !(seed.biomePasses ?? false) || (seed.receivedBiomePasses ?? []).includes(biome),
  );
  vi.spyOn(archipelago, "isEndPassRequired").mockReturnValue(false);
  vi.spyOn(archipelago, "hasEndPass").mockReturnValue(false);
  vi.spyOn(archipelago, "hasMap").mockReturnValue(seed.map ?? false);
  vi.spyOn(archipelago, "hasFlyTicket").mockReturnValue(seed.fly ?? false);
  vi.spyOn(archipelago, "getShopItemCount").mockReturnValue(seed.shopCount ?? 0);
  vi.spyOn(archipelago, "getShopItemsPerTier").mockReturnValue(10);
  vi.spyOn(archipelago, "getShopTierWaves").mockReturnValue([1, 21, 51, 81, 111, 141, 171]);
  vi.spyOn(archipelago, "getDexsanityMode").mockReturnValue(seed.dexsanity ?? ApDexsanityMode.OFF);
  vi.spyOn(archipelago, "getDexsanitySpecies").mockReturnValue(new Set(seed.dexSpecies ?? []));
  vi.spyOn(archipelago, "getBiomeMap").mockReturnValue(new Map(seed.biomeMap ?? []));
  vi.spyOn(archipelago, "isLocationChecked").mockImplementation(id => (seed.checked ?? []).includes(id));
}

const tab = (tabs: TrackerTab[], key: TrackerTab["key"]) => tabs.find(t => t.key === key)!;
const group = (t: TrackerTab, label: string) => t.groups.find(g => g.label === label)!;

describe("Archipelago - in-game tracker", () => {
  let phaserGame: Phaser.Game;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    new GameManager(phaserGame);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows nothing outside of an Archipelago game", () => {
    expect(getTrackerTabs()).toEqual([]);
  });

  it("opens the floor blocks with the Floor Passes", () => {
    useSeed({ passes: 2, checked: [getWaveLocationId(1), getWaveLocationId(2)] });
    const floors = tab(getTrackerTabs(), "floors");

    expect(floors.groups).toHaveLength(20);
    expect(floors.groups[0]).toMatchObject({ done: 2, total: 10, status: "available" });
    expect(floors.groups[2].status).toBe("available");
    expect(floors.groups[3].status).toBe("locked");
    // The last floor (final boss) has no check
    expect(floors.groups[19].total).toBe(9);
  });

  it("marks a block done once all its checks are sent", () => {
    const checked = Array.from({ length: 10 }, (_, i) => getWaveLocationId(i + 1));
    useSeed({ checked });
    expect(tab(getTrackerTabs(), "floors").groups[0].status).toBe("done");
  });

  it("puts the biomes out of logic without the Map, in logic with it", () => {
    useSeed({ mode: ApLocationMode.BIOME_FLOORS, passes: 5 });
    let biomes = tab(getTrackerTabs(), "biomes");
    expect(group(biomes, getBiomeName(BiomeId.PLAINS)).status).toBe("available");
    expect(group(biomes, getBiomeName(BiomeId.GRASS)).status).toBe("reachable");
    expect(group(biomes, getBiomeName(BiomeId.END)).status).toBe("locked");
    expect(group(biomes, getBiomeName(BiomeId.END)).total).toBe(9);

    vi.restoreAllMocks();
    useSeed({ mode: ApLocationMode.BIOME_FLOORS, passes: 5, map: true });
    biomes = tab(getTrackerTabs(), "biomes");
    expect(group(biomes, getBiomeName(BiomeId.GRASS)).status).toBe("available");
  });

  it("needs the Biome Passes of a path with biome_passes", () => {
    useSeed({ mode: ApLocationMode.BIOME_FLOORS, passes: 5, biomePasses: true, receivedBiomePasses: [BiomeId.PLAINS] });
    let biomes = tab(getTrackerTabs(), "biomes");
    expect(group(biomes, getBiomeName(BiomeId.PLAINS)).status).toBe("available");
    expect(group(biomes, getBiomeName(BiomeId.GRASS)).status).toBe("locked");

    vi.restoreAllMocks();
    useSeed({
      mode: ApLocationMode.BIOME_FLOORS,
      passes: 5,
      biomePasses: true,
      receivedBiomePasses: [BiomeId.PLAINS, BiomeId.GRASS],
      checked: [getBiomeLocationId(BiomeId.GRASS, 1)],
    });
    biomes = tab(getTrackerTabs(), "biomes");
    expect(group(biomes, getBiomeName(BiomeId.GRASS))).toMatchObject({ status: "available", done: 1 });
  });

  it("follows the shuffled biome map with Biome Sanity", () => {
    // The Volcano takes the place of the Plains (right after the Town), and the Plains the place of the Volcano
    useSeed({
      mode: ApLocationMode.BIOME_FLOORS,
      passes: 1,
      map: true,
      biomeMap: [
        [BiomeId.PLAINS, BiomeId.VOLCANO],
        [BiomeId.VOLCANO, BiomeId.PLAINS],
      ],
    });
    const biomes = tab(getTrackerTabs(), "biomes");
    expect(group(biomes, getBiomeName(BiomeId.VOLCANO)).status).toBe("available");
    expect(group(biomes, getBiomeName(BiomeId.PLAINS)).status).toBe("locked");
    // The biomes after the Volcano: those linked from the place of the Plains
    expect(group(biomes, getBiomeName(BiomeId.GRASS)).status).toBe("locked");
    expect(archipelago.mapBiomeLinks([BiomeId.GRASS, BiomeId.PLAINS, [BiomeId.VOLCANO, 3]])).toEqual([
      BiomeId.GRASS,
      BiomeId.VOLCANO,
      [BiomeId.PLAINS, 3],
    ]);
  });

  it("opens the shop tiers on their first floor", () => {
    useSeed({ shopCount: 30, passes: 2 });
    const shop = tab(getTrackerTabs(), "shop");
    expect(shop.groups).toHaveLength(3);
    // Tier 1 (floor 1) and 2 (floor 21) with 2 passes, not tier 3 (floor 51)
    expect(shop.groups.map(g => g.status)).toEqual(["available", "available", "locked"]);
  });

  it("groups the Dexsanity Pokémon by the biomes where they are met", () => {
    useSeed({
      passes: 3,
      dexsanity: ApDexsanityMode.STARTERS,
      dexSpecies: [SpeciesId.BULBASAUR, SpeciesId.CHARMANDER],
      checked: [getDexLocationId(SpeciesId.BULBASAUR)],
    });
    const pokedex = tab(getTrackerTabs(), "pokedex");
    const checks = pokedex.groups.flatMap(g => g.checks);
    expect(checks.some(c => c.status === "done")).toBe(true);
    expect(checks.some(c => c.status !== "done")).toBe(true);
    expect(pokedex.groups.every(g => g.total > 0)).toBe(true);
  });

  it("shows the biomes reached with the Fly Ticket out of logic (Map and 2 Floor Passes)", () => {
    useSeed({ mode: ApLocationMode.BIOME_FLOORS, passes: 2, map: true });
    const lockedLabels = tab(getTrackerTabs(), "biomes")
      .groups.filter(g => g.status === "locked" && g.label !== getBiomeName(BiomeId.END))
      .map(g => g.label);
    expect(lockedLabels.length).toBeGreaterThan(0);

    vi.restoreAllMocks();
    useSeed({ mode: ApLocationMode.BIOME_FLOORS, passes: 2, map: true, fly: true });
    let biomes = tab(getTrackerTabs(), "biomes");
    for (const label of lockedLabels) {
      expect(group(biomes, label).status).toBe("reachable");
    }
    // The End still needs all the passes
    expect(group(biomes, getBiomeName(BiomeId.END)).status).toBe("locked");

    // Not with a single Floor Pass
    vi.restoreAllMocks();
    useSeed({ mode: ApLocationMode.BIOME_FLOORS, passes: 1, map: true, fly: true });
    biomes = tab(getTrackerTabs(), "biomes");
    expect(group(biomes, lockedLabels[0]).status).toBe("locked");
  });

  it("colors the biome choices: checks left, leads to checks, emptied, out of logic", () => {
    const plainsDone = Array.from({ length: 10 }, (_, i) => getBiomeLocationId(BiomeId.PLAINS, i + 1));
    useSeed({ mode: ApLocationMode.BIOME_FLOORS, passes: 5, map: true });
    expect(getBiomeChoiceHints([BiomeId.PLAINS], 11).get(BiomeId.PLAINS)).toBe("checks");

    vi.restoreAllMocks();
    useSeed({ mode: ApLocationMode.BIOME_FLOORS, passes: 5, map: true, checked: plainsDone });
    expect(getBiomeChoiceHints([BiomeId.PLAINS], 11).get(BiomeId.PLAINS)).toBe("leads");

    // No Floor Pass left to go further
    vi.restoreAllMocks();
    useSeed({ mode: ApLocationMode.BIOME_FLOORS, passes: 1, map: true, checked: plainsDone });
    expect(getBiomeChoiceHints([BiomeId.PLAINS], 11).get(BiomeId.PLAINS)).toBe("empty");

    // Without the Map, the biomes after the Plains are out of logic
    vi.restoreAllMocks();
    useSeed({ mode: ApLocationMode.BIOME_FLOORS, passes: 5 });
    expect(getBiomeChoiceHints([BiomeId.GRASS], 21).get(BiomeId.GRASS)).toBe("outOfLogic");
  });

  it("counts the Dexsanity Pokémon left in a biome", () => {
    useSeed({ dexsanity: ApDexsanityMode.OFF });
    expect(countDexLeftInBiome(BiomeId.PLAINS)).toBeNull();

    vi.restoreAllMocks();
    const species = [SpeciesId.BULBASAUR, SpeciesId.CHARMANDER, SpeciesId.SQUIRTLE, SpeciesId.PIDGEY];
    useSeed({ dexsanity: ApDexsanityMode.STARTERS, dexSpecies: species });
    const biome = [...new Array(100).keys()].find(b => (countDexLeftInBiome(b as BiomeId) ?? 0) > 0) as BiomeId;
    const left = countDexLeftInBiome(biome)!;
    expect(left).toBeGreaterThan(0);

    // One of them obtained: one less
    const obtained = species.find(s => {
      vi.restoreAllMocks();
      useSeed({ dexsanity: ApDexsanityMode.STARTERS, dexSpecies: species, checked: [getDexLocationId(s)] });
      return countDexLeftInBiome(biome) === left - 1;
    });
    expect(obtained).toBeDefined();
  });
});
