import { apGenerations, setApGenerations } from "#app/archipelago/ap-generations";
import { archipelago } from "#app/archipelago/archipelago";
import { globalScene } from "#app/global-scene";
import { speciesDataRegistry } from "#app/global-species-data-registry";
import { SingleGenerationChallenge } from "#data/challenge";
import { SpeciesId } from "#enums/species-id";
import { GameManager } from "#test/framework/game-manager";
import { BooleanHolder } from "#utils/common";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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

  it("widens the challenge in every Archipelago run, and never outside of the mode", () => {
    const ap = archipelago as any;
    vi.spyOn(globalScene.textures, "exists").mockReturnValue(true);
    vi.spyOn(ap, "saveProfile").mockImplementation(() => {});
    const connected = { slot: 1, missing_locations: [], checked_locations: [], slot_data: { generations: [1, 3] } };
    try {
      ap.onConnected(connected, "Player");
      expect(apGenerations.allowed).toBeNull();

      // The connection stays open on the title screen: a second run is started without connecting again
      for (let run = 0; run < 2; run++) {
        archipelago.activate();
        expect(apGenerations.allowed).toEqual(new Set([1, 3]));
        // Reconnection during the run
        ap.onConnected(connected);
        expect(apGenerations.allowed).toEqual(new Set([1, 3]));
        archipelago.deactivate();
        expect(apGenerations.allowed).toBeNull();
      }

      // Reconnection on the title screen
      ap.onConnected(connected);
      expect(apGenerations.allowed).toBeNull();
    } finally {
      vi.restoreAllMocks();
      Object.assign(ap, { active: false, profile: null, slotConnection: null });
    }
  });

  it("reads the generations and the starting starters from the slot data", () => {
    (archipelago as any).slotData = { generations: [1, 3], starting_pokemon: [SpeciesId.BULBASAUR, SpeciesId.MUDKIP] };
    expect(archipelago.getGenerations()).toEqual([1, 3]);
    expect(archipelago.getStartingSpecies()).toEqual(new Set([SpeciesId.BULBASAUR, SpeciesId.MUDKIP]));

    (archipelago as any).slotData = { generations: [] };
    expect(archipelago.getGenerations()).toBeNull();
  });
});
