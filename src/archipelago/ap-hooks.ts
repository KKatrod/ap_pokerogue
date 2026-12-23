/**
 * Dependency-free hooks used by core modules (game data, modifier types) to reach the Archipelago manager.
 * Core modules are part of large import cycles, so they must not import `archipelago.ts` directly:
 * the manager registers its callbacks here when it is created.
 */

export interface ApSessionState {
  seedName: string;
  slotName: string;
  runBonusDelivered: number[];
  /** League (Elite Four and Champion) of the run, once its first battle was drawn (Trainersanity) */
  league?: number | undefined;
  /** Next biome of the run, chosen with Archipelakazam (Teleport) */
  teleportBiome?: number | undefined;
}

export interface ApHooks {
  getSessionState(): ApSessionState | undefined;
  restoreSessionState(state: ApSessionState | undefined): void;
  /** Extra shop entries (typed loosely to keep this module dependency-free) */
  getShopOptions(waveIndex: number, baseCost: number): any[];
  /** Label to display instead of the price when a shop entry was already bought, or null */
  getSoldLabel(modifierType: any): string | null;
  /** Starter points of an Archipelago team, or null outside the Archipelago mode */
  getStarterValueLimit(): number | null;
  /** Whether the connected seed uses the Blitz option (100 floors, see `blitz.ts`) */
  isBlitz(): boolean;
  /** Whether the runs of the connected seed go on after the final boss (Endless game length) */
  isEndless(): boolean;
  /** Whether an extra Gym Leader is met on this floor (`more_champions` option) */
  isExtraLeaderWave(waveIndex: number): boolean;
  /** Trainersanity: the trainers of the list whose check was not sent yet */
  getUnbeatenTrainers(trainerTypes: readonly number[]): number[];
  /** Trainersanity: trainer of an Elite Four or Champion battle (its Classic floor), or `null` for the usual one */
  getLeagueTrainer(classicWave: number): number | null;
  /** A Pokémon was obtained in an Archipelago run (Dexsanity), `newCatch` unless it evolved or changed form */
  onPokemonObtained(speciesId: number, newCatch: boolean): void;
  /** Mystery encounter forced on this floor (the "See the Fate" encounter), or null */
  getForcedMysteryEncounter(waveIndex: number): number | null;
  /** Text added after the biome and floor (Dexsanity Pokémon left in the biome), or null */
  getBiomeInfo(biomeId: number): string | null;
  /** Text added to the description of the Rare Candies (highest level they can reach), empty outside the Archipelago mode */
  getLevelHardCapInfo(): string;
  /** Label of the shop screen (Archipelago shop items left to buy), or null */
  getShopInfo(waveIndex: number): string | null;
}

export const apHooks: ApHooks = {
  getSessionState: () => undefined,
  restoreSessionState: () => {},
  getShopOptions: () => [],
  getSoldLabel: () => null,
  getStarterValueLimit: () => null,
  isBlitz: () => false,
  isEndless: () => false,
  isExtraLeaderWave: () => false,
  getUnbeatenTrainers: () => [],
  getLeagueTrainer: () => null,
  onPokemonObtained: () => {},
  getForcedMysteryEncounter: () => null,
  getBiomeInfo: () => null,
  getLevelHardCapInfo: () => "",
  getShopInfo: () => null,
};
