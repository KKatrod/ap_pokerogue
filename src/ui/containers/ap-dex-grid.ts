import type { TrackerCheck, TrackerStatus } from "#app/archipelago/ap-tracker";
import { globalScene } from "#app/global-scene";
import { speciesDataRegistry } from "#app/global-species-data-registry";
import Phaser from "phaser";

const COLUMNS = 12;
/** Rows shown at once */
const ROWS = 4;
const CELL_WIDTH = 25;
const CELL_HEIGHT = 24;
/** 4 screen pixels per icon pixel (the game is drawn 6 times larger) */
const ICON_SCALE = 2 / 3;
/** Pokémon already obtained */
const DONE_ALPHA = 0.25;

/**
 * Dexsanity Pokémon of a biome in the Archipelago tracker, as icons: those already obtained are faded, and the others
 * have a small square of the color of their state.
 */
export class ApDexGrid extends Phaser.GameObjects.Container {
  private readonly statusColors: Record<TrackerStatus, string>;
  private readonly icons: Phaser.GameObjects.Sprite[] = [];
  private readonly dots: Phaser.GameObjects.Rectangle[] = [];
  private readonly cursorObj: Phaser.GameObjects.NineSlice;

  constructor(x: number, y: number, statusColors: Record<TrackerStatus, string>) {
    super(globalScene, x, y);
    this.statusColors = statusColors;
    this.cursorObj = globalScene.add
      .nineslice(0, 0, "select_cursor_highlight", undefined, CELL_WIDTH, CELL_HEIGHT, 1, 1, 1, 1)
      .setOrigin(0);
    this.add(this.cursorObj);
    for (let i = 0; i < COLUMNS * ROWS; i++) {
      const cellX = (i % COLUMNS) * CELL_WIDTH;
      const cellY = Math.floor(i / COLUMNS) * CELL_HEIGHT;
      this.icons.push(
        globalScene.add.sprite(cellX + CELL_WIDTH / 2, cellY + CELL_HEIGHT / 2, "pokemon_icons_0").setScale(ICON_SCALE),
      );
      this.dots.push(globalScene.add.rectangle(cellX + CELL_WIDTH - 5, cellY + 5, 3, 3));
    }
    this.add([...this.icons, ...this.dots]);
    this.setVisible(false);
  }

  /** Shows the Pokémon around the selected one */
  showChecks(checks: readonly TrackerCheck[], cursor: number): void {
    const scroll = this.getScroll(checks.length, cursor);
    for (const [i, icon] of this.icons.entries()) {
      const check = checks[scroll * COLUMNS + i];
      const shown = check?.speciesId !== undefined;
      icon.setVisible(shown);
      this.dots[i].setVisible(shown && check.status !== "done");
      if (!shown) {
        continue;
      }
      const species = speciesDataRegistry.getSpecies(check.speciesId!);
      icon
        .setTexture(species.getIconAtlasKey())
        .setFrame(species.getIconId(false))
        .setAlpha(check.status === "done" ? DONE_ALPHA : 1);
      this.dots[i].setFillStyle(Number.parseInt(this.statusColors[check.status].slice(1), 16));
    }
    this.cursorObj.setPosition((cursor % COLUMNS) * CELL_WIDTH, (Math.floor(cursor / COLUMNS) - scroll) * CELL_HEIGHT);
    this.setVisible(true);
  }

  /** First row shown: the row of the cursor is the second one when possible, to show what comes next */
  private getScroll(count: number, cursor: number): number {
    const lastScroll = Math.max(0, Math.ceil(count / COLUMNS) - ROWS);
    return Phaser.Math.Clamp(Math.floor(cursor / COLUMNS) - 1, 0, lastScroll);
  }

  /** Whether there are rows above and below the ones shown */
  getHidden(count: number, cursor: number): { above: boolean; below: boolean } {
    const scroll = this.getScroll(count, cursor);
    return { above: scroll > 0, below: (scroll + ROWS) * COLUMNS < count };
  }

  /** Position after a move, `null` outside of the grid */
  static move(count: number, cursor: number, dx: number, dy: number): number | null {
    if (dx !== 0) {
      const next = cursor + dx;
      return next >= 0 && next < count ? next : null;
    }
    const row = Math.floor(cursor / COLUMNS) + dy;
    if (row < 0 || row * COLUMNS >= count) {
      return null;
    }
    // The last row may be shorter
    return Math.min(cursor + dy * COLUMNS, count - 1);
  }
}
