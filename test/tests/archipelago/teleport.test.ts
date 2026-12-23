import { archipelago, getBiomePassItemId } from "#app/archipelago/archipelago";
import { modifierTypes } from "#data/data-lists";
import { BiomeId } from "#enums/biome-id";
import { Button } from "#enums/buttons";
import { MysteryEncounterType } from "#enums/mystery-encounter-type";
import { SpeciesId } from "#enums/species-id";
import { UiMode } from "#enums/ui-mode";
import { GameManager } from "#test/framework/game-manager";
import type { OptionSelectUiHandler } from "#ui/option-select-ui-handler";
import Phaser from "phaser";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/** The Teleport of Archipelakazam: the next biome of the run, among the unlocked ones */
describe("Archipelago - Teleport", () => {
  let phaserGame: Phaser.Game;
  let game: GameManager;
  // biome-ignore lint/suspicious/noExplicitAny: private fields of the manager, set for the test
  const manager = archipelago as any;

  beforeAll(() => {
    phaserGame = new Phaser.Game({ type: Phaser.HEADLESS });
  });

  beforeEach(() => {
    game = new GameManager(phaserGame);
    manager.slotData = { biome_passes: true };
    manager.receivedItems = [BiomeId.VOLCANO, BiomeId.CAVE, BiomeId.END].map(b => ({ item: getBiomePassItemId(b) }));
    manager.teleportBiome = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.assign(manager, { profile: null, slotData: {}, receivedItems: [], teleportBiome: null });
  });

  it("offers the biomes whose pass was received and the Town, never the current one nor the End", () => {
    expect(new Set(archipelago.getTeleportBiomes(BiomeId.GRASS))).toEqual(
      new Set([BiomeId.TOWN, BiomeId.VOLCANO, BiomeId.CAVE]),
    );
    expect(archipelago.getTeleportBiomes(BiomeId.CAVE)).not.toContain(BiomeId.CAVE);
    manager.slotData = {};
    const all = archipelago.getTeleportBiomes(BiomeId.GRASS);
    expect(all).toContain(BiomeId.LABORATORY);
    expect(all).not.toContain(BiomeId.END);
  });

  it("is saved with the session, and forgotten by a new run", () => {
    manager.profile = { seedName: "seed", slotName: "slot" };
    archipelago.setTeleportBiome(BiomeId.VOLCANO);
    const state = JSON.parse(JSON.stringify(archipelago.getSessionState()));
    archipelago.startNewRun();
    expect(archipelago.takeTeleportBiome(BiomeId.GRASS)).toBeNull();
    archipelago.restoreSessionState(state);
    expect(archipelago.takeTeleportBiome(BiomeId.GRASS)).toBe(BiomeId.VOLCANO);
    expect(archipelago.takeTeleportBiome(BiomeId.GRASS)).toBeNull();
    archipelago.setTeleportBiome(BiomeId.VOLCANO);
    expect(archipelago.takeTeleportBiome(BiomeId.VOLCANO)).toBeNull();
  });

  it("is chosen in the encounter, and can be cancelled", async () => {
    game.override
      .mysteryEncounterChance(100)
      .mysteryEncounter(MysteryEncounterType.ARCHIPELAGO_FATE)
      .startingWave(43)
      .startingBiome(BiomeId.GRASS)
      .disableTrainerWaves();
    await game.runToMysteryEncounter(MysteryEncounterType.ARCHIPELAGO_FATE, [SpeciesId.SNORLAX]);
    const { ui } = game.scene;
    const biomes = archipelago.getTeleportBiomes(BiomeId.GRASS);
    const option = game.scene.currentBattle.mysteryEncounter!.options[3];

    const choose = async (index: number) => {
      const mode = ui.mode;
      const chosen = option.onPreOptionPhase!();
      await vi.waitFor(() => expect(ui.mode).toBe(UiMode.OPTION_SELECT));
      const handler = ui.getHandler<OptionSelectUiHandler>();
      for (let i = 0; i < index; i++) {
        handler.processInput(Button.DOWN);
      }
      handler.processInput(Button.ACTION);
      const result = await chosen;
      await vi.waitFor(() => expect(result || ui.mode === mode).toBe(true));
      return result;
    };
    expect(await choose(biomes.length)).toBe(false);
    expect(manager.teleportBiome).toBeNull();
    expect(await choose(biomes.indexOf(BiomeId.VOLCANO))).toBe(true);
    expect(manager.teleportBiome).toBe(BiomeId.VOLCANO);
  });

  it.each([false, true])("replaces the next biome (Map: %s)", async hasMap => {
    game.override.startingWave(50).startingBiome(BiomeId.GRASS).startingLevel(200).disableTrainerWaves();
    await game.classicMode.startBattle(SpeciesId.SNORLAX);
    game.scene.gameMode.isArchipelago = true;
    if (hasMap) {
      game.scene.addModifier(modifierTypes.MAP().newModifier(), true);
    }
    archipelago.setTeleportBiome(BiomeId.VOLCANO);
    const { phaseManager } = game.scene;
    const unshift = vi.spyOn(phaseManager, "unshiftNew");
    const phase = phaseManager.create("SelectBiomePhase");
    vi.spyOn(phase, "end").mockImplementation(() => {});
    phase.start();
    await vi.waitFor(() => expect(unshift).toHaveBeenCalledWith("SwitchBiomePhase", BiomeId.VOLCANO));
    expect(game.scene.ui.mode).not.toBe(UiMode.OPTION_SELECT);
  });
});
