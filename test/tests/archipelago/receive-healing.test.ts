import { ArchipelagoReceivePhase } from "#app/archipelago/ap-phases";
import { AP_BASE_ID, type ApPendingDelivery, archipelago, getApItemDef } from "#app/archipelago/archipelago";
import { SpeciesId } from "#enums/species-id";
import { GameManager } from "#test/framework/game-manager";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** Received healing items: those nobody needs anymore are sold at once, after each one used */
describe("Archipelago - received healing items", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    game = new GameManager(phaserGame);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const potion = (index: number): ApPendingDelivery =>
    ({
      index,
      item: { item: AP_BASE_ID + 100, location: 0, player: 1, flags: 0 },
      def: getApItemDef(AP_BASE_ID + 100)!,
    }) as ApPendingDelivery;

  it("sells all the potions left once the party is healed", async () => {
    await game.classicMode.startBattle(SpeciesId.BULBASAUR);
    const delivered = vi.spyOn(archipelago, "markDelivered").mockImplementation(() => {});
    const money = vi.spyOn(archipelago, "grantMoneyInstead").mockImplementation(() => {});
    const phase = new ArchipelagoReceivePhase();
    const internals = phase as any;
    internals.queue = [potion(0), potion(1), potion(2)];

    // A Pokémon is hurt: the potions are kept to be given
    const pokemon = game.field.getPlayerPokemon();
    pokemon.hp = 1;
    expect(internals.sellUselessQueued()).toBe(false);
    expect(internals.queue).toHaveLength(3);

    // Healed by the first one: the two others are sold together
    internals.queue.shift();
    pokemon.hp = pokemon.getMaxHp();
    expect(internals.sellUselessQueued()).toBe(true);
    expect(internals.queue).toHaveLength(0);
    expect(money).toHaveBeenCalledTimes(2);
    expect(delivered).toHaveBeenCalledTimes(2);
  });
});
