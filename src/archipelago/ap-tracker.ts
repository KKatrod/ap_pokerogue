/**
 * In-game tracker of the Archipelago mode (same rules as the PopTracker pack, `archipelago/poptracker`, and the
 * apworld): the checks of the seed grouped by floor block, biome, shop tier and Dexsanity biome, with their state.
 * - `done`: every check of the group was sent;
 * - `available`: some checks can be done now (in logic);
 * - `reachable`: some checks can be done, but out of logic (biome floors without the Map, the next biome is random);
 * - `locked`: the checks left need more items (Floor Passes, Biome Passes, End Pass).
 */
import { speciesDataRegistry } from "#app/global-species-data-registry";
import { allBiomes } from "#data/data-lists";
import { BiomeId } from "#enums/biome-id";
import { getBiomeName } from "#utils/common";
import dexData from "../../archipelago/dex-data.json";
import { apHooks } from "./ap-hooks";
import { apText } from "./ap-messages";
import {
  ApDexsanityMode,
  ApLocationMode,
  archipelago,
  getBiomeLocationId,
  getDexLocationId,
  getShopLocationId,
  getWaveBonusLocationId,
  getWaveLocationId,
} from "./archipelago";

const GATE_INTERVAL = 10;
/** Blocks of a Classic run, used for the biome depths (the apworld uses the same depths with Blitz) */
const CLASSIC_BLOCK_COUNT = 20;

export type TrackerStatus = "done" | "available" | "reachable" | "locked";

export interface TrackerCheck {
  label: string;
  status: TrackerStatus;
}

export interface TrackerGroup {
  label: string;
  checks: TrackerCheck[];
  /** State of the group: the best state of the checks left (done when none is left) */
  status: TrackerStatus;
  done: number;
  total: number;
}

export interface TrackerTab {
  key: "floors" | "biomes" | "shop" | "pokedex";
  label: string;
  groups: TrackerGroup[];
  /** Checks of the tab (a Pokémon met in several biomes counts once) */
  done: number;
  total: number;
  available: number;
}

/** A tab with its summary; checks with the same label are the same check (Pokémon listed in several biomes) */
function makeTab(key: TrackerTab["key"], label: string, groups: TrackerGroup[], unique = false): TrackerTab {
  const all = groups.flatMap(g => g.checks);
  const checks = unique ? [...new Map(all.map(c => [c.label, c])).values()] : all;
  return {
    key,
    label,
    groups,
    done: checks.filter(c => c.status === "done").length,
    total: checks.length,
    available: checks.filter(c => c.status === "available").length,
  };
}

const STATUS_ORDER: TrackerStatus[] = ["available", "reachable", "locked"];

function makeGroup(label: string, checks: TrackerCheck[]): TrackerGroup {
  const left = checks.filter(c => c.status !== "done");
  const status = left.length === 0 ? "done" : (STATUS_ORDER.find(s => left.some(c => c.status === s)) ?? "locked");
  return { label, checks, status, done: checks.length - left.length, total: checks.length };
}

/* --------------------------------------------------------------------------------------------- Biome graph */

let biomeLinks: Map<BiomeId, BiomeId[]> | null = null;
let biomeDepths: Map<BiomeId, number> | null = null;
/** Biome map (Biome Sanity) the cached links and depths were computed for */
let biomeMapKey = "";

/** Drops the cached links and depths when the biome map (Biome Sanity) changed */
function checkBiomeMap(): void {
  const key = JSON.stringify([...archipelago.getBiomeMap()]);
  if (key !== biomeMapKey) {
    biomeMapKey = key;
    biomeLinks = null;
    biomeDepths = null;
  }
}

/**
 * Links of each biome (plain and weighted ones: both are offered eventually), like the apworld data generator.
 * With Biome Sanity, a biome has the links of its place of the biome map, towards the biomes placed at the linked
 * places.
 */
function getBiomeLinks(): Map<BiomeId, BiomeId[]> {
  checkBiomeMap();
  if (!biomeLinks) {
    biomeLinks = new Map();
    const map = archipelago.getBiomeMap();
    for (const [place, biome] of allBiomes) {
      biomeLinks.set(
        map.get(place) ?? place,
        archipelago.mapBiomeLinks(biome.biomeLinks).map(link => (Array.isArray(link) ? link[0] : link) as BiomeId),
      );
    }
  }
  return biomeLinks;
}

/** Earliest block where each biome can be visited (same as `compute_biome_depths` in the apworld) */
function getBiomeDepths(): Map<BiomeId, number> {
  checkBiomeMap();
  if (!biomeDepths) {
    const links = getBiomeLinks();
    biomeDepths = new Map([[BiomeId.TOWN, 0]]);
    const queue: BiomeId[] = [BiomeId.TOWN];
    while (queue.length > 0) {
      const biome = queue.shift()!;
      const depth = biomeDepths.get(biome)!;
      for (const target of links.get(biome) ?? []) {
        if (target !== BiomeId.END && !biomeDepths.has(target) && depth + 1 < CLASSIC_BLOCK_COUNT - 1) {
          biomeDepths.set(target, depth + 1);
          queue.push(target);
        }
      }
    }
  }
  return biomeDepths;
}

/* --------------------------------------------------------------------------------------------- Reachability */

/** What the received items allow: computed once per tracker refresh */
class Reach {
  readonly passes = archipelago.getFloorPassCount();
  readonly blockCount = archipelago.getFinalWave() / GATE_INTERVAL;
  readonly biomePasses = archipelago.isBiomePassesEnabled();
  readonly hasMap = archipelago.hasMap();
  /** Fly Ticket with the Map and 2 Floor Passes: see `flyReachable` */
  readonly canFly = archipelago.hasFlyTicket() && this.hasMap && this.passes >= 2;
  readonly endReachable =
    this.passes >= this.blockCount - 1 && (!archipelago.isEndPassRequired() || archipelago.hasEndPass());

  /** The block (0-based) of floors can be reached: one Floor Pass per block before it */
  blockReachable(block: number): boolean {
    return block >= this.blockCount - 1 ? this.endReachable : this.passes >= block;
  }

  /** Same as `can_reach_biome` in the apworld: towards biomes whose Biome Pass was received */
  canReachBiome(target: BiomeId): boolean {
    const maxDepth = Math.min(this.passes, this.blockCount - 2);
    const seen = new Set<BiomeId>([BiomeId.TOWN]);
    let frontier: BiomeId[] = [BiomeId.TOWN];
    for (let depth = 0; depth < maxDepth && !seen.has(target); depth++) {
      const next: BiomeId[] = [];
      for (const biome of frontier) {
        for (const link of getBiomeLinks().get(biome) ?? []) {
          if (link !== BiomeId.END && !seen.has(link) && archipelago.hasBiomePass(link)) {
            seen.add(link);
            next.push(link);
          }
        }
      }
      if (next.length === 0) {
        break;
      }
      frontier = next;
    }
    return seen.has(target);
  }

  /** The biome can come up in a run (Floor Passes, and Biome Passes with `biome_passes: true`) */
  biomeReachable(biome: BiomeId): boolean {
    if (biome === BiomeId.TOWN) {
      return true;
    }
    if (biome === BiomeId.END) {
      return this.endReachable;
    }
    if (this.biomePasses) {
      return this.canReachBiome(biome);
    }
    return this.passes >= (getBiomeDepths().get(biome) ?? Number.POSITIVE_INFINITY);
  }

  /**
   * Out of logic (the apworld ignores it): with the Fly Ticket, the Map and 2 Floor Passes, a run reaches floor 30
   * and visits a biome 2 steps away; the next run flies to it from the Town and visits the biomes after it, and so
   * on. With enough runs, every biome with a path from the Town (through unlocked biomes with Biome Passes) comes up.
   */
  flyReachable(target: BiomeId): boolean {
    if (!this.canFly || target === BiomeId.END) {
      return false;
    }
    const seen = new Set<BiomeId>([BiomeId.TOWN]);
    const queue: BiomeId[] = [BiomeId.TOWN];
    while (queue.length > 0 && !seen.has(target)) {
      for (const link of getBiomeLinks().get(queue.shift()!) ?? []) {
        if (link !== BiomeId.END && !seen.has(link) && (!this.biomePasses || archipelago.hasBiomePass(link))) {
          seen.add(link);
          queue.push(link);
        }
      }
    }
    return seen.has(target);
  }

  /**
   * State of a biome: without Biome Passes, the next biome is random without the Map (out of logic) after the one
   * right after the Town; the Fly Ticket can also reach it (out of logic)
   */
  biomeStatus(biome: BiomeId): TrackerStatus {
    if (!this.biomeReachable(biome)) {
      return this.flyReachable(biome) ? "reachable" : "locked";
    }
    const needsMap = !this.biomePasses && (getBiomeDepths().get(biome) ?? 0) > 1 && biome !== BiomeId.END;
    return needsMap && !this.hasMap ? "reachable" : "available";
  }
}

const checkStatus = (locationId: number, otherwise: TrackerStatus): TrackerStatus =>
  archipelago.isLocationChecked(locationId) ? "done" : otherwise;

/* --------------------------------------------------------------------------------------------- Tabs */

/** "Floor N Cleared" (and "Floor N Bonus") checks, by block of 10 floors */
function getFloorTab(reach: Reach): TrackerTab {
  const finalWave = archipelago.getFinalWave();
  const withBonus = archipelago.getFloorChecks() >= 2;
  const groups: TrackerGroup[] = [];
  for (let block = 0; block < reach.blockCount; block++) {
    const first = block * GATE_INTERVAL + 1;
    const last = Math.min((block + 1) * GATE_INTERVAL, finalWave - 1);
    const otherwise = reach.blockReachable(block) ? "available" : "locked";
    const checks: TrackerCheck[] = [];
    for (let wave = first; wave <= last; wave++) {
      checks.push({ label: apText("trackerFloor", { wave }), status: checkStatus(getWaveLocationId(wave), otherwise) });
      if (withBonus) {
        checks.push({
          label: apText("trackerFloorBonus", { wave }),
          status: checkStatus(getWaveBonusLocationId(wave), otherwise),
        });
      }
    }
    if (checks.length > 0) {
      groups.push(makeGroup(apText("trackerFloors", { first, last }), checks));
    }
  }
  return makeTab("floors", apText("trackerTabFloors"), groups);
}

/** Biome floors: one group per biome (the End: floors 1 to 9, its 10th floor is the final boss) */
function getBiomeTab(reach: Reach): TrackerTab {
  const groups: TrackerGroup[] = [];
  const depths = getBiomeDepths();
  const biomes = [...depths.keys(), BiomeId.END].sort(
    (a, b) => (a === BiomeId.END ? 99 : depths.get(a)!) - (b === BiomeId.END ? 99 : depths.get(b)!) || a - b,
  );
  for (const biome of biomes) {
    const otherwise = reach.biomeStatus(biome);
    const floors = biome === BiomeId.END ? GATE_INTERVAL - 1 : GATE_INTERVAL;
    const checks: TrackerCheck[] = [];
    for (let floor = 1; floor <= floors; floor++) {
      checks.push({
        label: apText("trackerFloor", { wave: floor }),
        status: checkStatus(getBiomeLocationId(biome, floor), otherwise),
      });
    }
    groups.push(makeGroup(getBiomeName(biome), checks));
  }
  return makeTab("biomes", apText("trackerTabBiomes"), groups);
}

/** Shop items, by tier of the regular shop (unlocked on the tier's first floor) */
function getShopTab(reach: Reach): TrackerTab {
  const count = archipelago.getShopItemCount();
  const perTier = archipelago.getShopItemsPerTier();
  const tierWaves = archipelago.getShopTierWaves();
  const byTier = new Map<number, TrackerCheck[]>();
  for (let index = 1; index <= count; index++) {
    const tier = perTier > 0 ? Math.floor((index - 1) / perTier) : 0;
    if (tier >= tierWaves.length) {
      break;
    }
    const reachable = reach.passes >= Math.floor((tierWaves[tier] - 1) / GATE_INTERVAL);
    const checks = byTier.get(tier) ?? [];
    checks.push({
      label: apText("trackerShopItem", { index }),
      status: checkStatus(getShopLocationId(index), reachable ? "available" : "locked"),
    });
    byTier.set(tier, checks);
  }
  const groups = [...byTier].map(([tier, checks]) =>
    makeGroup(apText("trackerShopTier", { tier: tier + 1, wave: tierWaves[tier] }), checks),
  );
  return makeTab("shop", apText("trackerTabShop"), groups);
}

interface DexEntry {
  id: number;
  starter: number;
  prevolution: number | null;
  biomes: number[];
}

let dexById: Map<number, DexEntry> | null = null;

function getDexEntries(): Map<number, DexEntry> {
  dexById ??= new Map((dexData.species as DexEntry[]).map(s => [s.id, s]));
  return dexById;
}

/**
 * Biomes where obtaining the species can be done (same as `get_dex_biomes` in the apworld): where a Pokémon of its
 * line is met with `starters`, where it or one of its pre-evolutions is met with `all`
 */
function getDexBiomes(speciesId: number, mode: ApDexsanityMode): Set<number> {
  const entries = getDexEntries();
  const biomes = new Set<number>();
  if (mode === ApDexsanityMode.STARTERS) {
    for (const entry of entries.values()) {
      if (entry.starter === speciesId) {
        entry.biomes.forEach(b => biomes.add(b));
      }
    }
    return biomes;
  }
  let current: number | null = speciesId;
  while (current != null && entries.has(current)) {
    const entry: DexEntry = entries.get(current)!;
    entry.biomes.forEach(b => biomes.add(b));
    current = entry.prevolution;
  }
  return biomes;
}

/**
 * Dexsanity: number of Pokémon of the list not obtained yet that can be obtained in the biome
 * @returns `null` without Dexsanity
 */
export function countDexLeftInBiome(biome: BiomeId): number | null {
  const mode = archipelago.getDexsanityMode();
  if (mode === ApDexsanityMode.OFF) {
    return null;
  }
  let count = 0;
  for (const speciesId of archipelago.getDexsanitySpecies()) {
    if (!archipelago.isLocationChecked(getDexLocationId(speciesId)) && getDexBiomes(speciesId, mode).has(biome)) {
      count++;
    }
  }
  return count;
}

/**
 * Dexsanity: one group per biome with the Pokémon of the list met there, and "Anywhere" for those met in no biome
 * (only the first floor of the End offers them). A Pokémon can be obtained once a biome where it is met, or the End,
 * can be reached.
 */
function getPokedexTab(reach: Reach): TrackerTab {
  const { byBiome, anywhere } = groupDexChecks(reach);
  const depths = getBiomeDepths();
  const depthOf = (biome: number) => depths.get(biome as BiomeId) ?? 99;
  const groups = [...byBiome]
    .sort(([a], [b]) => depthOf(a) - depthOf(b) || a - b)
    .map(([biome, checks]) => makeGroup(getBiomeName(biome as BiomeId), checks));
  if (anywhere.length > 0) {
    groups.push(makeGroup(apText("trackerAnywhere"), anywhere));
  }
  return makeTab("pokedex", apText("trackerTabPokedex"), groups, true);
}

const dexStatus = (done: boolean, reachable: boolean, byFly = false): TrackerStatus => {
  if (done) {
    return "done";
  }
  if (reachable) {
    return "available";
  }
  return byFly ? "reachable" : "locked";
};

/** The Pokémon of the Dexsanity list, by biome where they can be obtained */
function groupDexChecks(reach: Reach): { byBiome: Map<number, TrackerCheck[]>; anywhere: TrackerCheck[] } {
  const mode = archipelago.getDexsanityMode();
  const byBiome = new Map<number, TrackerCheck[]>();
  const anywhere: TrackerCheck[] = [];
  for (const speciesId of archipelago.getDexsanitySpecies()) {
    const label = speciesDataRegistry.getSpecies(speciesId).name;
    const biomes = getDexBiomes(speciesId, mode);
    const done = archipelago.isLocationChecked(getDexLocationId(speciesId));
    if (biomes.size === 0) {
      anywhere.push({ label, status: dexStatus(done, reach.endReachable) });
    }
    for (const biome of biomes) {
      const reachable = reach.endReachable || reach.biomeReachable(biome as BiomeId);
      const checks = byBiome.get(biome) ?? [];
      checks.push({ label, status: dexStatus(done, reachable, reach.flyReachable(biome as BiomeId)) });
      byBiome.set(biome, checks);
    }
  }
  return { byBiome, anywhere };
}

/** The tabs of the seed (floors and / or biomes depending on `location_mode`, shop, Dexsanity) */
export function getTrackerTabs(): TrackerTab[] {
  if (!archipelago.isActive) {
    return [];
  }
  const reach = new Reach();
  const mode = archipelago.getLocationMode();
  const tabs: TrackerTab[] = [];
  if (mode !== ApLocationMode.BIOME_FLOORS) {
    tabs.push(getFloorTab(reach));
  }
  if (mode !== ApLocationMode.FLOORS) {
    tabs.push(getBiomeTab(reach));
  }
  if (archipelago.getShopItemCount() > 0) {
    tabs.push(getShopTab(reach));
  }
  if (archipelago.getDexsanityMode() !== ApDexsanityMode.OFF) {
    tabs.push(getPokedexTab(reach));
  }
  return tabs.filter(tab => tab.groups.length > 0);
}

/* --------------------------------------------------------------------------------------------- Biome choices */

/**
 * What a biome offered when the biome changes holds:
 * - `checks`: checks in logic left in the biome (its floors, Pokémon of the Dexsanity met there);
 * - `leads`: none left, but it leads to a biome in logic with checks left (reached before the floor passes stop);
 * - `empty`: nothing left on this way;
 * - `outOfLogic`: the biome is not in logic (e.g. flown to with the Fly Ticket too early).
 */
export type BiomeChoiceHint = "checks" | "leads" | "empty" | "outOfLogic";

/** @param nextWave - First floor of the biome to choose */
export function getBiomeChoiceHints(choices: readonly BiomeId[], nextWave: number): Map<BiomeId, BiomeChoiceHint> {
  const hints = new Map<BiomeId, BiomeChoiceHint>();
  if (!archipelago.isActive) {
    return hints;
  }
  const reach = new Reach();
  const withFloors = archipelago.getLocationMode() !== ApLocationMode.FLOORS;
  const dexLeft = new Set<number>();
  const dexMode = archipelago.getDexsanityMode();
  if (dexMode !== ApDexsanityMode.OFF) {
    for (const speciesId of archipelago.getDexsanitySpecies()) {
      if (!archipelago.isLocationChecked(getDexLocationId(speciesId))) {
        for (const biome of getDexBiomes(speciesId, dexMode)) {
          dexLeft.add(biome);
        }
      }
    }
  }
  const hasChecksLeft = (biome: BiomeId): boolean => {
    if (dexLeft.has(biome)) {
      return true;
    }
    if (!withFloors) {
      return false;
    }
    const floors = biome === BiomeId.END ? GATE_INTERVAL - 1 : GATE_INTERVAL;
    for (let floor = 1; floor <= floors; floor++) {
      if (!archipelago.isLocationChecked(getBiomeLocationId(biome, floor))) {
        return true;
      }
    }
    return false;
  };
  const inLogicWithChecks = (biome: BiomeId) => reach.biomeStatus(biome) === "available" && hasChecksLeft(biome);

  // The biomes after the one chosen, block by block, while the floor passes let the run go on
  const firstBlock = Math.floor((nextWave - 1) / GATE_INTERVAL);
  const lastBlock = Math.min(reach.passes, reach.blockCount - 2);
  const leadsToChecks = (start: BiomeId): boolean => {
    const seen = new Set<BiomeId>([start]);
    let frontier: BiomeId[] = [start];
    for (let block = firstBlock + 1; block <= lastBlock && frontier.length > 0; block++) {
      const next: BiomeId[] = [];
      for (const biome of frontier) {
        for (const link of getBiomeLinks().get(biome) ?? []) {
          if (link === BiomeId.END || seen.has(link) || (reach.biomePasses && !archipelago.hasBiomePass(link))) {
            continue;
          }
          if (inLogicWithChecks(link)) {
            return true;
          }
          seen.add(link);
          next.push(link);
        }
      }
      frontier = next;
    }
    return false;
  };

  for (const biome of choices) {
    if (reach.biomeStatus(biome) !== "available") {
      hints.set(biome, "outOfLogic");
    } else if (hasChecksLeft(biome)) {
      hints.set(biome, "checks");
    } else {
      hints.set(biome, leadsToChecks(biome) ? "leads" : "empty");
    }
  }
  return hints;
}

// Dexsanity Pokémon left in the current biome, after the biome and floor (registered here: the battle scene cannot
// import the tracker)
apHooks.getBiomeInfo = biome => {
  const count = archipelago.isActive ? countDexLeftInBiome(biome as BiomeId) : null;
  return count === null ? null : apText("biomeDexLeft", { count });
};
