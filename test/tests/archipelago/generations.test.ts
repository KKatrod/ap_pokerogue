import { setApGenerations } from "#app/archipelago/ap-generations";
import { archipelago } from "#app/archipelago/archipelago";
import { speciesDataRegistry } from "#app/global-species-data-registry";
import { SingleGenerationChallenge } from "#data/challenge";
import { SpeciesId } from "#enums/species-id";
import { GameManager } from "#test/framework/game-manager";
import { BooleanHolder } from "#utils/common";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

describe("Archipelago - generations and starting starters", () => {
  let phaserGame: Phaser.Game;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    new GameManager(phaserGame);
  });

  afterEach(() => {
    setApGenerations(null);
    (archipelago as any).slotData = {};
  });

  const isValid = (challenge: SingleGenerationChallenge, species: SpeciesId) => {
    const valid = new BooleanHolder(true);
    challenge.applyStarterChoice(speciesDataRegistry.getSpecies(species), valid);
    return valid.value;
  };

  it("widens the Mono Generation challenge to the generations of the seed", () => {
    const challenge = new SingleGenerationChallenge();
    challenge.value = 1;
    expect(isValid(challenge, SpeciesId.TREECKO)).toBe(false);

    setApGenerations([1, 3]);
    expect(isValid(challenge, SpeciesId.BULBASAUR)).toBe(true);
    expect(isValid(challenge, SpeciesId.TREECKO)).toBe(true);
    expect(isValid(challenge, SpeciesId.CHIKORITA)).toBe(false);
    // No mono generation ribbon with several generations
    expect(challenge.ribbonAwarded).toBe(0n);
  });

  it("keeps the usual challenge with a single generation", () => {
    setApGenerations([2]);
    const challenge = new SingleGenerationChallenge();
    challenge.value = 2;
    expect(isValid(challenge, SpeciesId.CHIKORITA)).toBe(true);
    expect(isValid(challenge, SpeciesId.BULBASAUR)).toBe(false);
  });

  it("reads the generations and the starting starters from the slot data", () => {
    (archipelago as any).slotData = { generations: [1, 3], starting_pokemon: [SpeciesId.BULBASAUR, SpeciesId.MUDKIP] };
    expect(archipelago.getGenerations()).toEqual([1, 3]);
    expect(archipelago.getStartingSpecies()).toEqual(new Set([SpeciesId.BULBASAUR, SpeciesId.MUDKIP]));

    (archipelago as any).slotData = { generations: [] };
    expect(archipelago.getGenerations()).toBeNull();
  });
});
