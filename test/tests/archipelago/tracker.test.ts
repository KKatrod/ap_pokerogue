import { getNextPlace, MAP_BOX_HEIGHT, MAP_BOX_WIDTH, MAP_PATHS, MAP_PLACES } from "#app/archipelago/ap-biome-map";
import {
  countDexLeftInBiome,
  getBiomeChoiceHints,
  getDexEncounters,
  getTrackerMap,
  getTrackerTabs,
  type TrackerTab,
} from "#app/archipelago/ap-tracker";
import {
  ApDexsanityMode,
  ApLocationMode,
  archipelago,
  getBiomeLocationId,
  getDexLocationId,
  getWaveLocationId,
} from "#app/archipelago/archipelago";
import { allBiomes } from "#data/data-lists";
import { BiomeId } from "#enums/biome-id";
import { BiomePoolTier } from "#enums/biome-pool-tier";
import { SpeciesId } from "#enums/species-id";
import { TimeOfDay } from "#enums/time-of-day";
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
  entered?: BiomeId[];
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
  vi.spyOn(archipelago, "isBiomeEntered").mockImplementation(biome => (seed.entered ?? []).includes(biome));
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

    // Out of logic without the Map, even when the Grass is the only unlocked biome after the Plains
    for (const [map, status] of [
      [false, "reachable"],
      [true, "available"],
    ] as const) {
      vi.restoreAllMocks();
      useSeed({
        mode: ApLocationMode.BIOME_FLOORS,
        passes: 5,
        biomePasses: true,
        receivedBiomePasses: [BiomeId.PLAINS, BiomeId.GRASS],
        checked: [getBiomeLocationId(BiomeId.GRASS, 1)],
        map,
      });
      biomes = tab(getTrackerTabs(), "biomes");
      expect(group(biomes, getBiomeName(BiomeId.GRASS))).toMatchObject({ status, done: 1 });
    }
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
      BiomeId.PLAINS,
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

  it("needs the Map for the Dexsanity Pokémon met after the Plains", () => {
    for (const map of [false, true]) {
      vi.restoreAllMocks();
      useSeed({ passes: 5, map, dexsanity: ApDexsanityMode.STARTERS, dexSpecies: [SpeciesId.BULBASAUR] });
      const pokedex = tab(getTrackerTabs(), "pokedex");
      const grass = group(pokedex, getBiomeName(BiomeId.GRASS));
      expect(grass.checks.every(c => c.status === (map ? "available" : "reachable"))).toBe(true);
    }
  });

  it("counts a Pokémon met in several biomes as available once one of them can be reached", () => {
    // Pidgey line: the Town and biomes farther away
    useSeed({ passes: 0, dexsanity: ApDexsanityMode.STARTERS, dexSpecies: [SpeciesId.PIDGEY] });
    const pokedex = tab(getTrackerTabs(), "pokedex");
    expect(pokedex.groups.length).toBeGreaterThan(1);
    expect(pokedex.groups.at(-1)!.status).toBe("locked");
    expect(pokedex).toMatchObject({ total: 1, available: 1, done: 0 });
  });

  it("lists the Pokémon of each biome not obtained yet first, with how to meet them", () => {
    const species = [...allBiomes.get(BiomeId.PLAINS).pokemonPool[BiomePoolTier.COMMON][TimeOfDay.DAY]];
    useSeed({ dexsanity: ApDexsanityMode.ALL, dexSpecies: species, checked: [getDexLocationId(species[0])] });
    const plains = tab(getTrackerTabs(), "pokedex").groups.find(g => g.biome === BiomeId.PLAINS)!;
    expect(plains.checks.map(c => c.speciesId).sort()).toEqual([...species].sort());
    expect(plains.checks.map(c => c.status === "done")).toEqual(species.map((_, i) => i === species.length - 1));
    // Every Pokémon listed in a biome is met there, itself or through its line
    for (const mode of [ApDexsanityMode.ALL, ApDexsanityMode.STARTERS]) {
      vi.restoreAllMocks();
      useSeed({ dexsanity: mode, dexSpecies: [SpeciesId.BULBASAUR, SpeciesId.VENUSAUR, SpeciesId.CHARIZARD] });
      for (const { biome, checks } of tab(getTrackerTabs(), "pokedex").groups) {
        for (const { speciesId } of checks) {
          expect(biome === undefined || getDexEncounters(speciesId!, biome).length > 0).toBe(true);
        }
      }
    }
    expect(getDexEncounters(species[0], BiomeId.PLAINS)).toContainEqual(
      expect.objectContaining({ speciesId: species[0], tier: BiomePoolTier.COMMON }),
    );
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

  it("tells the biome choices apart: never visited, visited with checks left, all checks done", () => {
    const plainsDone = Array.from({ length: 10 }, (_, i) => getBiomeLocationId(BiomeId.PLAINS, i + 1));
    const hint = (seed: Seed) => {
      vi.restoreAllMocks();
      useSeed(seed);
      return getBiomeChoiceHints([BiomeId.PLAINS]).get(BiomeId.PLAINS);
    };
    const mode = ApLocationMode.BIOME_FLOORS;
    expect(hint({ mode })).toBe("new");
    expect(hint({ mode, entered: [BiomeId.PLAINS] })).toBe("visited");
    // Older profiles: a check of the biome was sent
    expect(hint({ mode, checked: plainsDone.slice(0, 3) })).toBe("visited");
    expect(hint({ mode, entered: [BiomeId.PLAINS], checked: plainsDone })).toBe("done");
    // No check in the biomes: never "done"
    expect(hint({})).toBe("new");
    expect(hint({ entered: [BiomeId.PLAINS] })).toBe("visited");
  });

  it("draws a path for each link of the biome map, and lets the cursor go everywhere", () => {
    for (const [place, { biomeLinks }] of allBiomes) {
      const targets = biomeLinks.map(link => (Array.isArray(link) ? link[0] : link)).sort();
      expect([...(MAP_PATHS.get(place)?.keys() ?? [])].sort()).toEqual(targets);
      for (const [target, points] of MAP_PATHS.get(place) ?? []) {
        for (const [end, point] of [
          [place, points[0]],
          [target, points.at(-1)!],
        ] as const) {
          const [x, y] = MAP_PLACES.get(end)!;
          expect(Math.abs(point[0] - x)).toBeLessThanOrEqual(MAP_BOX_WIDTH / 2 + 10);
          expect(Math.abs(point[1] - y)).toBeLessThanOrEqual(MAP_BOX_HEIGHT / 2 + 10);
        }
      }
    }
    const seen = new Set<BiomeId>([BiomeId.TOWN]);
    for (const place of seen) {
      for (const direction of ["up", "down", "left", "right"] as const) {
        const next = getNextPlace(place, direction);
        if (next !== null) {
          seen.add(next);
        }
      }
    }
    expect(seen.size).toBe(MAP_PLACES.size);
  });

  it("shows each biome at its place of the map, always offered with Biome Sanity", () => {
    useSeed({ mode: ApLocationMode.BIOME_FLOORS });
    const slum = getTrackerMap().find(p => p.place === BiomeId.SLUM)!;
    expect(slum.links).toContainEqual({ place: BiomeId.SWAMP, biome: BiomeId.SWAMP, weight: 2 });

    vi.restoreAllMocks();
    useSeed({
      mode: ApLocationMode.BIOME_FLOORS,
      biomeMap: [
        [BiomeId.SLUM, BiomeId.VOLCANO],
        [BiomeId.VOLCANO, BiomeId.SWAMP],
        [BiomeId.SWAMP, BiomeId.SLUM],
      ],
    });
    const shuffled = getTrackerMap().find(p => p.place === BiomeId.SLUM)!;
    expect(shuffled).toMatchObject({ biome: BiomeId.VOLCANO, total: 10, visited: false });
    expect(shuffled.links).toContainEqual({ place: BiomeId.SWAMP, biome: BiomeId.SLUM, weight: 1 });
    expect(archipelago.mapBiomeLinks([BiomeId.CONSTRUCTION_SITE, [BiomeId.SWAMP, 2]])).toEqual([
      BiomeId.CONSTRUCTION_SITE,
      BiomeId.SLUM,
    ]);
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
