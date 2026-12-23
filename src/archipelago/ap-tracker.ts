/**
 * In-game tracker of the Archipelago mode (same rules as the PopTracker pack, `archipelago/poptracker`, and the
 * apworld): the checks of the seed grouped by floor block, biome, shop tier, Dexsanity biome, and biome or league of
 * the trainers (Trainersanity), with their state.
 * - `done`: every check of the group was sent;
 * - `available`: some checks can be done now (in logic);
 * - `reachable`: some checks can be done, but out of logic (biome floors without the Map, the next biome is random);
 * - `locked`: the checks left need more items (Floor Passes, Biome Passes, End Pass).
 */
import { speciesDataRegistry } from "#app/global-species-data-registry";
import { allBiomes } from "#data/data-lists";
import { BiomeId } from "#enums/biome-id";
import type { BiomePoolTier } from "#enums/biome-pool-tier";
import type { SpeciesId } from "#enums/species-id";
import { TimeOfDay } from "#enums/time-of-day";
import type { TrainerType } from "#enums/trainer-type";
import { getBiomeName } from "#utils/common";
import dexData from "../../archipelago/dex-data.json";
import { MAP_PLACES } from "./ap-biome-map";
import { apHooks } from "./ap-hooks";
import { AP_ZYGARDE_CELL_TEXTURE, AP_ZYGARDE_CORE_TEXTURE } from "./ap-icon";
import { apText } from "./ap-messages";
import { AP_LEAGUES, AP_TRAINERS, type ApTrainer, getApTrainerName } from "./ap-trainers";
import {
  ApDexsanityMode,
  ApLocationMode,
  archipelago,
  getBiomeLocationId,
  getDexLocationId,
  getShopLocationId,
  getTrainerLocationId,
  getWaveBonusLocationId,
  getWaveLocationId,
} from "./archipelago";
import { BLITZ_GYM_WAVES } from "./blitz";

const GATE_INTERVAL = 10;
/** Blocks of a Classic run, used for the biome depths (the apworld uses the same depths with Blitz) */
const CLASSIC_BLOCK_COUNT = 20;

export type TrackerStatus = "done" | "available" | "reachable" | "locked";

export interface TrackerCheck {
  label: string;
  status: TrackerStatus;
  /** Floor of a biome (and not a Pokémon) */
  floor?: boolean;
  /** Dexsanity: the Pokémon to obtain */
  speciesId?: SpeciesId;
  /** Trainersanity: the trainer to beat */
  trainerType?: TrainerType;
}

export interface TrackerGroup {
  label: string;
  /** Dexsanity and Trainersanity: the biome of the group */
  biome?: BiomeId;
  checks: TrackerCheck[];
  /** State of the group: the best state of the checks left (done when none is left) */
  status: TrackerStatus;
  done: number;
  total: number;
  /** Icon shown before the label */
  texture?: string | undefined;
}

export interface TrackerTab {
  key: "floors" | "biomes" | "map" | "shop" | "pokedex" | "trainers" | "goals";
  label: string;
  groups: TrackerGroup[];
  /** Checks of the tab (a Pokémon or a trainer met in several biomes counts once) */
  done: number;
  total: number;
  available: number;
}

/** Checks with the same key are the same check, listed in several groups (Pokémon and trainers of several biomes) */
const checkKey = (check: TrackerCheck): string =>
  check.trainerType === undefined ? check.label : `trainer ${check.trainerType}`;

/** A tab with its summary */
function makeTab(key: TrackerTab["key"], label: string, groups: TrackerGroup[], unique = false): TrackerTab {
  const all = groups.flatMap(g => g.checks);
  // A check listed in several biomes counts once, with its best state: the last one set in the map wins
  const bestLast = [...all].sort((a, b) => STATUS_ORDER.indexOf(b.status) - STATUS_ORDER.indexOf(a.status));
  const checks = unique ? [...new Map(bestLast.map(c => [checkKey(c), c])).values()] : all;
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

  /**
   * Biomes the player can go to after the biome, with their Biome Pass if needed (same as `next_biomes` in the
   * apworld): without the Map, the next biome is random when there are several links
   */
  private getNextBiomes(biome: BiomeId, hasMap: boolean): BiomeId[] {
    const links = getBiomeLinks().get(biome) ?? [];
    return hasMap || links.length === 1
      ? links.filter(link => link !== BiomeId.END && (!this.biomePasses || archipelago.hasBiomePass(link)))
      : [];
  }

  /** Same as `can_reach_biome` in the apworld */
  private canReachBiome(target: BiomeId, hasMap: boolean): boolean {
    const maxDepth = Math.min(this.passes, this.blockCount - 2);
    const seen = new Set<BiomeId>([BiomeId.TOWN]);
    let frontier: BiomeId[] = [BiomeId.TOWN];
    for (let depth = 0; depth < maxDepth && !seen.has(target); depth++) {
      const next: BiomeId[] = [];
      for (const biome of frontier) {
        for (const link of this.getNextBiomes(biome, hasMap)) {
          if (!seen.has(link)) {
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

  /** Blocks (0-based) of a run where a Gym Leader can be met (same as `get_leader_blocks` in the apworld) */
  private isLeaderBlock(block: number): boolean {
    if (block < 1 || block > this.blockCount - 2) {
      return false;
    }
    if (archipelago.isMoreChampionsEnabled()) {
      return true;
    }
    const waves = Array.from({ length: GATE_INTERVAL }, (_, i) => block * GATE_INTERVAL + i + 1);
    return waves.some(w => (archipelago.isBlitz() ? BLITZ_GYM_WAVES.includes(w) : w % 30 === 20 || w % 30 === 0));
  }

  /** By whether the Map is held */
  private readonly leaderBiomes = new Map<boolean, Set<BiomeId>>();

  /**
   * Biomes where a Gym Leader can be met (same as `get_leader_biomes` in the apworld): the Gym Leaders only come in
   * some blocks, so every path of the biome map is followed, one biome per block
   */
  private getLeaderBiomes(hasMap: boolean): Set<BiomeId> {
    let leaderBiomes = this.leaderBiomes.get(hasMap);
    if (!leaderBiomes) {
      leaderBiomes = new Set();
      this.leaderBiomes.set(hasMap, leaderBiomes);
      let current = new Set<BiomeId>([BiomeId.TOWN]);
      for (let block = 0; block <= Math.min(this.passes, this.blockCount - 2); block++) {
        if (this.isLeaderBlock(block)) {
          for (const biome of current) {
            leaderBiomes.add(biome);
          }
        }
        current = new Set([...current].flatMap(biome => this.getNextBiomes(biome, hasMap)));
      }
    }
    return leaderBiomes;
  }

  /** State of a trainer not beaten yet, in one of its biomes (`null`: a member of a league) */
  trainerStatus(trainer: ApTrainer, biome: BiomeId | null): TrackerStatus {
    if (biome === null) {
      // The league is on the block before the End
      return this.passes >= this.blockCount - 2 ? "available" : "locked";
    }
    if (trainer.kind !== "leader") {
      return this.biomeStatus(biome);
    }
    if (this.getLeaderBiomes(this.hasMap).has(biome)) {
      return "available";
    }
    return this.getLeaderBiomes(true).has(biome) || this.flyReachable(biome) ? "reachable" : "locked";
  }

  /** The biome can come up in a run (Floor Passes, and Biome Passes with `biome_passes: true`), by chance or not */
  private biomeReachable(biome: BiomeId, hasMap: boolean): boolean {
    if (biome === BiomeId.TOWN) {
      return true;
    }
    if (biome === BiomeId.END) {
      return this.endReachable;
    }
    return this.canReachBiome(biome, hasMap);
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
   * State of a biome: without the Map, the next biome is random after the one right after the Town (out of logic);
   * the Fly Ticket can also reach it (out of logic)
   */
  biomeStatus(biome: BiomeId): TrackerStatus {
    if (this.biomeReachable(biome, this.hasMap)) {
      return "available";
    }
    return this.biomeReachable(biome, true) || this.flyReachable(biome) ? "reachable" : "locked";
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

function getBiomeFloorChecks(biome: BiomeId, otherwise: TrackerStatus): TrackerCheck[] {
  const floors = biome === BiomeId.END ? GATE_INTERVAL - 1 : GATE_INTERVAL;
  return Array.from({ length: floors }, (_, i) => ({
    label: apText("trackerFloor", { wave: i + 1 }),
    status: checkStatus(getBiomeLocationId(biome, i + 1), otherwise),
    floor: true,
  }));
}

/** Biome floors: one group per biome (the End: floors 1 to 9, its 10th floor is the final boss) */
function getBiomeTab(reach: Reach): TrackerTab {
  const groups: TrackerGroup[] = [];
  const depths = getBiomeDepths();
  const biomes = [...depths.keys(), BiomeId.END].sort(
    (a, b) => (a === BiomeId.END ? 99 : depths.get(a)!) - (b === BiomeId.END ? 99 : depths.get(b)!) || a - b,
  );
  for (const biome of biomes) {
    groups.push(makeGroup(getBiomeName(biome), getBiomeFloorChecks(biome, reach.biomeStatus(biome))));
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

/** The Pokémon which give the species: its whole line with `starters`, itself and its pre-evolutions with `all` */
function getDexLine(speciesId: number, mode: ApDexsanityMode): Set<number> {
  const entries = getDexEntries();
  if (mode === ApDexsanityMode.STARTERS) {
    return new Set([...entries.values()].filter(entry => entry.starter === speciesId).map(entry => entry.id));
  }
  const line = new Set<number>();
  let current: number | null = speciesId;
  while (current != null && entries.has(current)) {
    line.add(current);
    current = entries.get(current)!.prevolution;
  }
  return line;
}

/**
 * Biomes where obtaining the species can be done (same as `get_dex_biomes` in the apworld): where a Pokémon of its
 * line is met with `starters`, where it or one of its pre-evolutions is met with `all`
 */
function getDexBiomes(speciesId: number, mode: ApDexsanityMode): Set<number> {
  return new Set([...getDexLine(speciesId, mode)].flatMap(id => getDexEntries().get(id)!.biomes));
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
    .map(
      ([biome, checks]): TrackerGroup => ({
        ...makeGroup(getBiomeName(biome as BiomeId), missingFirst(checks)),
        biome: biome as BiomeId,
      }),
    );
  if (anywhere.length > 0) {
    groups.push(makeGroup(apText("trackerAnywhere"), missingFirst(anywhere)));
  }
  return makeTab("pokedex", apText("trackerTabPokedex"), groups, true);
}

/** The Pokémon not obtained yet, then the others, both in the order of the Pokédex */
function missingFirst(checks: TrackerCheck[]): TrackerCheck[] {
  return checks.sort(
    (a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.speciesId ?? 0) - (b.speciesId ?? 0),
  );
}

/** A wild Pokémon of a biome which gives a Dexsanity Pokémon */
export interface TrackerEncounter {
  speciesId: SpeciesId;
  tier: BiomePoolTier;
  /** Times of day when it is met, empty for all */
  times: TimeOfDay[];
}

/**
 * Dexsanity: how a Pokémon of the list is obtained in a biome, most common first: itself, or another Pokémon of its
 * line (any with `starters`, a pre-evolution to evolve with `all`)
 */
export function getDexEncounters(speciesId: SpeciesId, biome: BiomeId): TrackerEncounter[] {
  const line = getDexLine(speciesId, archipelago.getDexsanityMode());
  const encounters = new Map<string, TrackerEncounter>();
  for (const [tierKey, byTime] of Object.entries(allBiomes.get(biome)?.pokemonPool ?? {})) {
    const tier = Number(tierKey) as BiomePoolTier;
    for (const [timeKey, pool] of Object.entries(byTime as Record<string, readonly SpeciesId[]>)) {
      for (const id of new Set(pool)) {
        if (!line.has(id)) {
          continue;
        }
        const key = `${tier}-${id}`;
        const encounter = encounters.get(key) ?? { speciesId: id, tier, times: [] };
        encounter.times.push(Number(timeKey) as TimeOfDay);
        encounters.set(key, encounter);
      }
    }
  }
  return [...encounters.values()]
    .map(e => ({
      ...e,
      times: e.times.includes(TimeOfDay.ALL) || e.times.length === 4 ? [] : e.times.sort((a, b) => a - b),
    }))
    .sort((a, b) => a.tier - b.tier || a.speciesId - b.speciesId);
}

/** The Pokémon of the Dexsanity list, by biome where they can be obtained */
function groupDexChecks(reach: Reach): { byBiome: Map<number, TrackerCheck[]>; anywhere: TrackerCheck[] } {
  const mode = archipelago.getDexsanityMode();
  const byBiome = new Map<number, TrackerCheck[]>();
  const anywhere: TrackerCheck[] = [];
  for (const speciesId of archipelago.getDexsanitySpecies()) {
    const label = speciesDataRegistry.getSpecies(speciesId).name;
    const biomes = getDexBiomes(speciesId, mode);
    // The first floor of the End offers any Pokémon not obtained yet
    const getStatus = (otherwise: TrackerStatus) =>
      checkStatus(getDexLocationId(speciesId), reach.endReachable ? "available" : otherwise);
    if (biomes.size === 0) {
      anywhere.push({ label, speciesId, status: getStatus("locked") });
    }
    for (const biome of biomes) {
      const checks = byBiome.get(biome) ?? [];
      checks.push({ label, speciesId, status: getStatus(reach.biomeStatus(biome as BiomeId)) });
      byBiome.set(biome, checks);
    }
  }
  return { byBiome, anywhere };
}

/* --------------------------------------------------------------------------------------------- Trainersanity */

const TRAINER_LABEL_KEYS = {
  leader: "trackerTrainerLeader",
  elite: "trackerTrainerElite",
  champion: "trackerTrainerChampion",
} as const;

function getTrainerCheck(reach: Reach, trainer: ApTrainer, biome: BiomeId | null): TrackerCheck {
  const name = getApTrainerName(trainer.type);
  return {
    label: trainer.kind === "class" ? name : apText(TRAINER_LABEL_KEYS[trainer.kind], { name }),
    trainerType: trainer.type,
    status: checkStatus(getTrainerLocationId(trainer.type), reach.trainerStatus(trainer, biome)),
  };
}

/** The trainers not beaten yet first, and the Gym Leaders before the trainer classes */
const sortTrainers = (checks: TrackerCheck[]): TrackerCheck[] =>
  checks.sort(
    (a, b) =>
      Number(a.status === "done") - Number(b.status === "done")
      || Number(AP_TRAINERS.get(a.trainerType!)!.kind === "class")
        - Number(AP_TRAINERS.get(b.trainerType!)!.kind === "class")
      || a.trainerType! - b.trainerType!,
  );

/** The Gym Leaders and trainer classes of the Trainersanity list, by biome */
function groupTrainerChecks(reach: Reach): Map<number, TrackerCheck[]> {
  const byBiome = new Map<number, TrackerCheck[]>();
  for (const type of archipelago.getTrainersanityTrainers()) {
    const trainer = AP_TRAINERS.get(type)!;
    for (const biome of trainer.biomes) {
      byBiome.set(biome, [...(byBiome.get(biome) ?? []), getTrainerCheck(reach, trainer, biome)]);
    }
  }
  return byBiome;
}

/** Trainersanity: one group per biome (Gym Leaders and trainer classes), then one per league, in their battle order */
function getTrainerTab(reach: Reach): TrackerTab {
  const depths = getBiomeDepths();
  const depthOf = (biome: number) => depths.get(biome as BiomeId) ?? 99;
  const groups = [...groupTrainerChecks(reach)]
    .sort(([a], [b]) => depthOf(a) - depthOf(b) || a - b)
    .map(
      ([biome, checks]): TrackerGroup => ({
        ...makeGroup(getBiomeName(biome as BiomeId), sortTrainers(checks)),
        biome: biome as BiomeId,
      }),
    );
  const list = archipelago.getTrainersanityTrainers();
  const generation = archipelago.getSingleGeneration();
  const regions = apText("trackerLeagueRegions").split(",");
  AP_LEAGUES.forEach((league, i) => {
    const members = league.flat().filter(type => list.has(type));
    if (members.length > 0 && (generation === null || generation === i + 1)) {
      const checks = members.map(type => getTrainerCheck(reach, AP_TRAINERS.get(type)!, null));
      groups.push(makeGroup(apText("trackerLeague", { index: i + 1, region: regions[i] }), checks));
    }
  });
  return makeTab("trainers", apText("trackerTabTrainers"), groups, true);
}

/** The tabs of the seed (floors and / or biomes depending on `location_mode`, shop, Dexsanity, Trainersanity) */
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
  tabs.push(getMapTab(reach));
  if (archipelago.getShopItemCount() > 0) {
    tabs.push(getShopTab(reach));
  }
  if (archipelago.getDexsanityMode() !== ApDexsanityMode.OFF) {
    tabs.push(getPokedexTab(reach));
  }
  if (archipelago.getTrainersanityTrainers().size > 0) {
    tabs.push(getTrainerTab(reach));
  }
  tabs.push(getGoalTab());
  return tabs.filter(tab => tab.key === "map" || tab.groups.length > 0);
}

const GOAL_TEXT_KEYS = {
  eternatus: "trackerGoalEternatus",
  pokedex: "trackerGoalPokedex",
  trainer: "trackerGoalTrainer",
  core: "trackerGoalCore",
  cell: "trackerGoalCell",
} as const;

/** What the goal of the seed needs: one line per goal, without checks */
function getGoalTab(): TrackerTab {
  const groups = archipelago.getGoalProgress().map(
    ({ key, done, total }): TrackerGroup => ({
      label: apText(GOAL_TEXT_KEYS[key]),
      checks: [],
      status: done >= total ? "done" : "available",
      done,
      total,
      texture: { core: AP_ZYGARDE_CORE_TEXTURE, cell: AP_ZYGARDE_CELL_TEXTURE }[key as string],
    }),
  );
  return {
    ...makeTab("goals", apText("trackerTabGoals"), groups),
    done: groups.filter(g => g.status === "done").length,
    total: groups.length,
  };
}

/** Biome map (see `getTrackerMap`): its summary is the one of all the checks found in the biomes */
function getMapTab(reach: Reach): TrackerTab {
  const groups = [...getBiomeChecks(reach)].map(([biome, checks]) =>
    // Full labels: a Pokémon met in several biomes counts once, unlike the floors
    makeGroup(
      getBiomeName(biome as BiomeId),
      checks.map(c => ({ ...c, label: c.floor ? `${biome} ${c.label}` : c.label })),
    ),
  );
  return { ...makeTab("map", apText("trackerTabMap"), groups, true), groups: [] };
}

/* --------------------------------------------------------------------------------------------- Biome choices */

/**
 * State of a biome offered as the next destination:
 * - `done`: all its checks (biome floors, Dexsanity Pokémon and Trainersanity trainers met there) were sent;
 * - `new`: the player never went there;
 * - `visited`: already visited, with checks left (or a seed without checks in the biomes).
 */
export type BiomeChoiceHint = "done" | "new" | "visited";

/** State of each biome offered as the next destination (Map), to color the names */
export function getBiomeChoiceHints(choices: readonly BiomeId[]): Map<BiomeId, BiomeChoiceHint> {
  const hints = new Map<BiomeId, BiomeChoiceHint>();
  if (!archipelago.isActive) {
    return hints;
  }
  const checks = getBiomeChecks(new Reach());
  for (const biome of choices) {
    const biomeChecks = checks.get(biome) ?? [];
    if (biomeChecks.length > 0 && biomeChecks.every(c => c.status === "done")) {
      hints.set(biome, "done");
    } else {
      hints.set(biome, isBiomeKnown(biome) ? "visited" : "new");
    }
  }
  return hints;
}

/** Already visited: remembered by the profile, or shown by a check of the biome (older profiles) */
function isBiomeKnown(biome: BiomeId): boolean {
  if (archipelago.isBiomeEntered(biome)) {
    return true;
  }
  return (
    archipelago.getLocationMode() !== ApLocationMode.FLOORS
    && getBiomeFloorChecks(biome, "available").some(c => c.status === "done")
  );
}

/** All the checks of each biome: its floors, and the Dexsanity Pokémon and Trainersanity trainers met there */
function getBiomeChecks(reach: Reach): Map<number, TrackerCheck[]> {
  const checks = new Map<number, TrackerCheck[]>();
  if (archipelago.getDexsanityMode() !== ApDexsanityMode.OFF) {
    for (const [biome, dexChecks] of groupDexChecks(reach).byBiome) {
      checks.set(biome, [...dexChecks]);
    }
  }
  for (const [biome, trainerChecks] of groupTrainerChecks(reach)) {
    checks.set(biome, [...(checks.get(biome) ?? []), ...trainerChecks]);
  }
  if (archipelago.getLocationMode() !== ApLocationMode.FLOORS) {
    for (const biome of [...getBiomeDepths().keys(), BiomeId.END]) {
      checks.set(biome, [...getBiomeFloorChecks(biome, reach.biomeStatus(biome)), ...(checks.get(biome) ?? [])]);
    }
  }
  return checks;
}

/* --------------------------------------------------------------------------------------------- Biome map */

export interface TrackerMapLink {
  place: BiomeId;
  biome: BiomeId;
  /** Offered 1 time out of `weight` (1: always) */
  weight: number;
}

/** A place of the biome map */
export interface TrackerMapPlace {
  place: BiomeId;
  /** Biome at this place (another one with Biome Sanity) */
  biome: BiomeId;
  /** State of the checks of the biome, or whether it can be reached in a seed without checks there */
  status: TrackerStatus;
  done: number;
  total: number;
  visited: boolean;
  links: TrackerMapLink[];
}

/** The biome map of the seed: each place with the biome it holds and the places it leads to */
export function getTrackerMap(): TrackerMapPlace[] {
  const reach = new Reach();
  const checks = getBiomeChecks(reach);
  const map = archipelago.getBiomeMap();
  const places: TrackerMapPlace[] = [];
  for (const [place, { biomeLinks: links }] of allBiomes) {
    if (!MAP_PLACES.has(place)) {
      continue;
    }
    const biome = map.get(place) ?? place;
    const group = makeGroup(getBiomeName(biome), checks.get(biome) ?? []);
    places.push({
      place,
      biome,
      status: group.total > 0 ? group.status : reach.biomeStatus(biome),
      done: group.done,
      total: group.total,
      visited: isBiomeKnown(biome),
      links: links.map(link => {
        const target = (Array.isArray(link) ? link[0] : link) as BiomeId;
        // Biome Sanity: every link is always offered (see `mapBiomeLinks`)
        const weight = Array.isArray(link) && map.size === 0 ? link[1] : 1;
        return { place: target, biome: map.get(target) ?? target, weight };
      }),
    });
  }
  return places;
}

// Dexsanity Pokémon left in the current biome, after the biome and floor (registered here: the battle scene cannot
// import the tracker)
apHooks.getBiomeInfo = biome => {
  const count = archipelago.isActive ? countDexLeftInBiome(biome as BiomeId) : null;
  return count === null ? null : apText("biomeDexLeft", { count });
};
