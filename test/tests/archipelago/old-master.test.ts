import { getAdaptTypes, getImproviseMoves, getSurpassForms } from "#app/archipelago/ap-old-master-encounter";
import { modifierTypes } from "#data/data-lists";
import { BiomeId } from "#enums/biome-id";
import { FormChangeItem } from "#enums/form-change-item";
import { MoveId } from "#enums/move-id";
import { MysteryEncounterTier } from "#enums/mystery-encounter-tier";
import { MysteryEncounterType } from "#enums/mystery-encounter-type";
import { PokemonType } from "#enums/pokemon-type";
import { SpeciesId } from "#enums/species-id";
import { StatusEffect } from "#enums/status-effect";
import { UiMode } from "#enums/ui-mode";
import { PokemonFormChangeItemModifier } from "#modifiers/modifier";
import type { ModifierType } from "#modifiers/modifier-type";
import { PokemonMove } from "#moves/pokemon-move";
import { allMysteryEncounters, mysteryEncountersByBiome } from "#mystery-encounters/mystery-encounter-biomes";
import { GameManager } from "#test/framework/game-manager";
import { runMysteryEncounterToEnd } from "#test/utils/encounter-test-utils";
import type { ModifierSelectUiHandler } from "#ui/modifier-select-ui-handler";
import Phaser from "phaser";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

describe("Archipelago - The Old Master", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    game = new GameManager(phaserGame);
    game.override
      .mysteryEncounterChance(100)
      .mysteryEncounter(MysteryEncounterType.ARCHIPELAGO_OLD_MASTER)
      .startingWave(43)
      .startingBiome(BiomeId.CAVE)
      .startingLevel(50)
      .disableTrainerWaves();
  });

  const give = (type: ModifierType) => game.scene.addModifier(type.newModifier(), true);

  /** Meets the old lady with a Gengar (Mega Stone and Max Mushrooms) knowing one move */
  async function meet() {
    await game.runToMysteryEncounter(MysteryEncounterType.ARCHIPELAGO_OLD_MASTER, [
      SpeciesId.GENGAR,
      SpeciesId.SNORLAX,
      SpeciesId.OGERPON,
    ]);
    const gengar = game.scene.getPlayerParty()[0];
    gengar.moveset = [new PokemonMove(MoveId.LICK)];
    gengar.hp = gengar.getMaxHp();
    return gengar;
  }

  const finish = () => game.phaseInterceptor.to("PostMysteryEncounterPhase");
  const optionMet = (n: number) => game.scene.currentBattle.mysteryEncounter!.options[n - 1].meetsRequirements();

  it("is common, in every biome but the Town and the End, from floor 30, in the Archipelago mode only", async () => {
    const encounter = allMysteryEncounters[MysteryEncounterType.ARCHIPELAGO_OLD_MASTER];
    expect(encounter.encounterTier).toBe(MysteryEncounterTier.COMMON);
    for (const [biome, encounters] of mysteryEncountersByBiome) {
      expect(encounters.includes(MysteryEncounterType.ARCHIPELAGO_OLD_MASTER)).toBe(biome !== BiomeId.TOWN);
    }
    expect(mysteryEncountersByBiome.has(BiomeId.END)).toBe(false);

    await meet();
    expect(encounter.meetsRequirements()).toBe(false);
    game.scene.gameMode.isArchipelago = true;
    expect(encounter.meetsRequirements()).toBe(true);
    game.scene.currentBattle.waveIndex = 29;
    expect(encounter.meetsRequirements()).toBe(false);
  });

  it("Improvise: any TM move, with 0 PP, and the Pokémon falls asleep", async () => {
    const gengar = await meet();
    const moves = getImproviseMoves(gengar);
    expect(moves).toContain(MoveId.THUNDERBOLT);
    expect(moves).not.toContain(gengar.moveset[0].moveId);

    await runMysteryEncounterToEnd(game, 1, { pokemonNo: 1, optionNo: moves.indexOf(MoveId.THUNDERBOLT) + 1 });
    await finish();

    const learned = gengar.moveset.find(m => m.moveId === MoveId.THUNDERBOLT);
    expect(learned?.ppUsed).toBe(learned?.getMovePp());
    expect(gengar.moveset[0].ppUsed).toBe(0);
    expect(gengar.status?.effect).toBe(StatusEffect.SLEEP);
    expect(gengar.isFullHp()).toBe(true);
  });

  it("Improvise: no cost when the move was not learned", async () => {
    const gengar = await meet();
    await runMysteryEncounterToEnd(game, 1, { pokemonNo: 1, optionNo: 1 });
    gengar.moveset = [new PokemonMove(MoveId.LICK)];
    await finish();
    expect(gengar.status).toBeFalsy();
  });

  it("Adapt: needs the Tera Orb, any type but Stellar, then Tera Blast, -20% HP and bad poison", async () => {
    const gengar = await meet();
    expect(optionMet(2)).toBe(false);
    give(modifierTypes.TERA_ORB());
    expect(optionMet(2)).toBe(true);
    gengar.teraType = PokemonType.GHOST;
    const types = getAdaptTypes(gengar);
    expect(types).toHaveLength(17);
    expect(types).not.toContain(PokemonType.STELLAR);

    gengar.hp = Math.floor(gengar.getMaxHp() / 2);
    const hp = gengar.hp;
    await runMysteryEncounterToEnd(game, 2, { pokemonNo: 1, optionNo: types.indexOf(PokemonType.FAIRY) + 1 });
    await finish();

    expect(gengar.teraType).toBe(PokemonType.FAIRY);
    expect(gengar.moveset.some(m => m.moveId === MoveId.TERA_BLAST && m.ppUsed === 0)).toBe(true);
    expect(gengar.hp).toBe(hp - Math.floor(hp * 0.2));
    // Even a Poison-type Pokémon pays the price
    expect(gengar.status?.effect).toBe(StatusEffect.TOXIC);
  });

  it("Surpass: the forms offered depend on the Mega Bracelet and the Dynamax Band", async () => {
    const gengar = await meet();
    const items = () => getSurpassForms(gengar).map(f => f.item);
    expect(optionMet(3)).toBe(false);
    give(modifierTypes.DYNAMAX_BAND());
    expect(items()).toEqual([FormChangeItem.MAX_MUSHROOMS]);
    expect(optionMet(3)).toBe(true);
    give(modifierTypes.MEGA_BRACELET());
    expect(items().sort()).toEqual([FormChangeItem.GENGARITE, FormChangeItem.MAX_MUSHROOMS].sort());
    // No compatible Pokémon left
    vi.spyOn(gengar, "isAllowedInBattle").mockReturnValue(false);
    vi.spyOn(game.scene.getPlayerParty()[1], "isAllowedInBattle").mockReturnValue(false);
    expect(optionMet(3)).toBe(false);
  });

  it("Surpass: the Pokémon changes form with its item, then 10% of its HP left and paralyzed", async () => {
    const gengar = await meet();
    give(modifierTypes.MEGA_BRACELET());
    await runMysteryEncounterToEnd(game, 3, { pokemonNo: 1, optionNo: 1 });
    await finish();

    expect(gengar.getFormKey()).toBe("mega");
    const item = game.scene.findModifier(m => m instanceof PokemonFormChangeItemModifier && m.pokemonId === gengar.id);
    expect((item as PokemonFormChangeItemModifier).formChangeItem).toBe(FormChangeItem.GENGARITE);
    expect(item?.type.id).toBe("RARE_FORM_CHANGE_ITEM");
    expect(gengar.hp).toBe(Math.floor(gengar.getMaxHp() * 0.1));
    expect(gengar.status?.effect).toBe(StatusEffect.PARALYSIS);
  });

  it("Move on: a Memory Mushroom, a Rarer Candy, then different vitamins", async () => {
    await meet();
    for (let i = 0; i < 2; i++) {
      give(modifierTypes.GOLDEN_POKEBALL());
    }
    await runMysteryEncounterToEnd(game, 4);
    await game.phaseInterceptor.to("SelectModifierPhase");
    expect(game.scene.ui.mode).toBe(UiMode.MODIFIER_SELECT);
    const handler = game.scene.ui.handlers[UiMode.MODIFIER_SELECT] as ModifierSelectUiHandler;
    const types = handler.options.map(o => o.modifierTypeOption.type);
    expect(types.map(t => t.id)).toEqual([
      "MEMORY_MUSHROOM",
      "RARER_CANDY",
      ...new Array(types.length - 2).fill("BASE_STAT_BOOSTER"),
    ]);
    expect(types.length).toBeGreaterThanOrEqual(4);
    expect(new Set(types.map(t => t.name)).size).toBe(types.length);
  });
});
