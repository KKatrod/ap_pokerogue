/**
 * Trainersanity: the trainers that can hold a check, from `archipelago/trainer-data.json` (written by
 * `archipelago/generate-apworld-data.mjs`, like the data of the apworld): the Gym Leaders and regular trainer classes
 * by biome, and the leagues (Elite Four and Champion of a game).
 */
import type { BiomeId } from "#enums/biome-id";
import { ClassicFixedBossWaves } from "#enums/fixed-boss-waves";
import { TrainerType } from "#enums/trainer-type";
import { trainerConfigs } from "#trainers/trainer-config";
import { toCamelCase } from "#utils/strings";
import i18next from "i18next";
import trainerData from "../../archipelago/trainer-data.json";

export type ApTrainerKind = "leader" | "elite" | "champion" | "class";

export interface ApTrainer {
  type: TrainerType;
  kind: ApTrainerKind;
  /** Biomes where the trainer is met (none for the leagues) */
  biomes: BiomeId[];
}

export const AP_TRAINERS: ReadonlyMap<TrainerType, ApTrainer> = new Map(
  trainerData.trainers.map(t => [t.id, { type: t.id, kind: t.kind as ApTrainerKind, biomes: t.biomes as BiomeId[] }]),
);

/** Trainers of each league: for each of its five battles, the trainers that can be met (one of them is) */
export const AP_LEAGUES: readonly TrainerType[][][] = trainerData.leagues;

/** Story battles (Classic floors) of a league, in the order of the battles of {@linkcode AP_LEAGUES} */
export const LEAGUE_WAVES: readonly number[] = [
  ClassicFixedBossWaves.ELITE_FOUR_1,
  ClassicFixedBossWaves.ELITE_FOUR_2,
  ClassicFixedBossWaves.ELITE_FOUR_3,
  ClassicFixedBossWaves.ELITE_FOUR_4,
  ClassicFixedBossWaves.CHAMPION,
];

/** Name of a trainer, or of a trainer class, in the language of the game */
export function getApTrainerName(type: TrainerType): string {
  if (AP_TRAINERS.get(type)?.kind === "class") {
    const key = `trainerClasses:${toCamelCase(TrainerType[type])}`;
    if (i18next.exists(key)) {
      return i18next.t(key);
    }
  }
  return trainerConfigs[type].name;
}
