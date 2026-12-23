import { allMoves, modifierTypes } from "#data/data-lists";
import { MoveId } from "#enums/move-id";
import { SpeciesId } from "#enums/species-id";
import type { PlayerPokemon } from "#field/pokemon";
import type { PokemonLevelIncrementModifierType, PokemonModifierType } from "#modifiers/modifier-type";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

describe("Archipelago - Level hard cap", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(async () => {
    game = new GameManager(phaserGame);
    game.override.startingLevel(5).startingWave(1).battleStyle("single");
    await game.classicMode.startBattle(SpeciesId.PIKACHU, SpeciesId.SNORLAX);
    game.scene.gameMode.isArchipelago = true;
  });

  const candy = () => modifierTypes.RARE_CANDY() as PokemonLevelIncrementModifierType;
  const feed = (pokemon: PlayerPokemon) => game.scene.addModifier(candy().newModifier(pokemon), true);
  const addJars = (count: number) => {
    for (let i = 0; i < count; i++) {
      game.scene.addModifier(modifierTypes.CANDY_JAR().newModifier(), true);
    }
  };

  it("is the first level where Dynamax Cannon has its full power", () => {
    const [attacker, target] = game.scene.getPlayerParty();
    const power = (level: number) => {
      target.level = level;
      return allMoves[MoveId.DYNAMAX_CANNON].calculateBattlePower(attacker, target);
    };
    for (const cap of [10, 38, 100, 200]) {
      vi.spyOn(game.scene, "getMaxExpLevel").mockReturnValue(cap);
      const hardCap = game.scene.getLevelHardCap();
      expect(power(hardCap)).toBe(power(hardCap + 50));
      expect(power(hardCap - 1)).toBeLessThan(power(hardCap));
    }
    expect(game.scene.getLevelHardCap()).toBe(210);
  });

  it("stops the Rare Candies, whatever the Candy Jars", () => {
    const pokemon = game.scene.getPlayerParty()[0];
    const hardCap = game.scene.getLevelHardCap();
    addJars(30);
    const type = candy() as PokemonModifierType;
    expect(type.selectFilter?.(pokemon)).toBeNull();
    feed(pokemon);
    expect(pokemon.level).toBe(hardCap);
    expect(type.selectFilter?.(pokemon)).not.toBeNull();
    feed(pokemon);
    expect(pokemon.level).toBe(hardCap);
    expect(type.getDescription()).toContain(`${hardCap}`);
  });

  it("lets the Rarer Candy raise the others, and keeps a higher level already reached", () => {
    const [first, second] = game.scene.getPlayerParty();
    const hardCap = game.scene.getLevelHardCap();
    first.level = hardCap + 20;
    addJars(30);
    game.scene.addModifier(modifierTypes.RARER_CANDY().newModifier(), true);
    expect(first.level).toBe(hardCap + 20);
    expect(second.level).toBe(hardCap);
  });

  it("changes nothing in the other modes", () => {
    game.scene.gameMode.isArchipelago = false;
    const pokemon = game.scene.getPlayerParty()[0];
    addJars(30);
    feed(pokemon);
    expect(pokemon.level).toBe(36);
    expect(candy().getDescription()).not.toContain("(");
  });
});
