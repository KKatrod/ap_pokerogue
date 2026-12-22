/**
 * In-game tracker of the Archipelago mode (opened from the menu): the checks of the seed by tab (floors, biomes,
 * shop, Pokédex, trainers), grouped (floor block, biome, shop tier, league), then the checks of a group (icons for the Pokémon of a
 * biome); and the biome map. Playable with the keyboard, a gamepad or the touch controls (directions, A, B).
 */
import { apText } from "#app/archipelago/ap-messages";
import {
  getDexEncounters,
  getTrackerTabs,
  type TrackerGroup,
  type TrackerStatus,
  type TrackerTab,
} from "#app/archipelago/ap-tracker";
import { globalScene } from "#app/global-scene";
import { settings } from "#app/global-settings-manager";
import { speciesDataRegistry } from "#app/global-species-data-registry";
import { BiomePoolTier } from "#enums/biome-pool-tier";
import { Button } from "#enums/buttons";
import { TextStyle } from "#enums/text-style";
import { TimeOfDay } from "#enums/time-of-day";
import { ApBiomeMap } from "#ui/ap-biome-map";
import { ApDexGrid } from "#ui/ap-dex-grid";
import { addTextObject } from "#ui/text";
import { UiHandler } from "#ui/ui-handler";
import { addWindow } from "#ui/ui-theme";
import { getBiomeName } from "#utils/common";
import { toCamelCase } from "#utils/strings";
import i18next from "i18next";
import Phaser from "phaser";

/** Rows shown at once */
const ROWS = 8;
const HEADER_HEIGHT = 36;
const ROW_HEIGHT = 16;
const LABEL_X = 16;
const ICON_SIZE = 14;
/** Description of the selected place of the biome map, or of the selected Pokémon */
const INFO_HEIGHT = 34;

/** Colour of each state (with the usual text shadow) */
const STATUS_COLORS: Record<TrackerStatus, string> = {
  done: "#a0a0a0",
  available: "#78c850",
  reachable: "#f8d030",
  locked: "#f87070",
};

const STATUS_TEXT_KEYS = {
  done: "trackerDone",
  available: "trackerAvailable",
  reachable: "trackerReachable",
  locked: "trackerLocked",
} as const;

interface TrackerRow {
  label: string;
  value: string;
  status: TrackerStatus;
  texture?: string | undefined;
}

export class ApTrackerUiHandler extends UiHandler {
  private container: Phaser.GameObjects.Container;
  private titleText: Phaser.GameObjects.Text;
  private summaryText: Phaser.GameObjects.Text;
  private helpText: Phaser.GameObjects.Text;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  /** Icons of the rows that have one (Zygarde Cores and Cells) */
  private readonly icons: Phaser.GameObjects.Image[] = [];
  private readonly values: Phaser.GameObjects.Text[] = [];
  private cursorObj: Phaser.GameObjects.Image;
  private arrowUp: Phaser.GameObjects.Sprite;
  private arrowDown: Phaser.GameObjects.Sprite;
  private header: Phaser.GameObjects.Container;
  private map: ApBiomeMap;
  private dexGrid: ApDexGrid;
  private info: Phaser.GameObjects.Container;
  private infoNameText: Phaser.GameObjects.Text;
  private infoDetailText: Phaser.GameObjects.Text;
  /** Biome map: a place is selected (closer view) */
  private exploring = false;

  private tabs: TrackerTab[] = [];
  private tabIndex = 0;
  /** Group whose checks are shown, or `null` for the groups of the tab */
  private groupIndex: number | null = null;
  /** First row shown */
  private scroll = 0;
  /** Cursor of the group list, kept when coming back from the checks */
  private groupCursor = 0;

  setup(): void {
    const ui = this.getUi();
    const width = globalScene.scaledCanvas.width;
    const height = globalScene.scaledCanvas.height;

    this.container = globalScene.add.container(1, -height + 1);
    this.container.setInteractive(new Phaser.Geom.Rectangle(0, 0, width, height), Phaser.Geom.Rectangle.Contains);

    const headerBg = addWindow(0, 0, width - 2, HEADER_HEIGHT).setOrigin(0);
    this.titleText = addTextObject(8, 4, "", TextStyle.HEADER_LABEL).setOrigin(0);
    this.summaryText = addTextObject(8, 20, "", TextStyle.STATS_LABEL).setOrigin(0);
    this.helpText = addTextObject(width - 10, 6, apText("trackerHelp"), TextStyle.STATS_LABEL).setOrigin(1, 0);
    const bodyBg = addWindow(0, HEADER_HEIGHT, width - 2, height - HEADER_HEIGHT - 2).setOrigin(0);
    this.map = new ApBiomeMap(STATUS_COLORS);
    this.header = globalScene.add.container(0, 0, [headerBg, this.titleText, this.helpText, this.summaryText]);
    this.container.add([bodyBg, this.map, this.header]);

    const infoBg = addWindow(0, 0, width - 2, INFO_HEIGHT).setOrigin(0);
    this.infoNameText = addTextObject(8, 5, "", TextStyle.STATS_LABEL).setOrigin(0);
    this.infoDetailText = addTextObject(8, 18, "", TextStyle.STATS_LABEL).setOrigin(0);
    this.info = globalScene.add.container(0, height - INFO_HEIGHT - 2, [
      infoBg,
      this.infoNameText,
      this.infoDetailText,
    ]);
    this.container.add(this.info);

    for (let i = 0; i < ROWS; i++) {
      const y = HEADER_HEIGHT + 6 + i * ROW_HEIGHT;
      this.labels.push(addTextObject(LABEL_X, y, "", TextStyle.STATS_LABEL).setOrigin(0));
      this.values.push(addTextObject(width - 12, y, "", TextStyle.STATS_VALUE).setOrigin(1, 0));
      this.icons.push(
        globalScene.add
          .image(LABEL_X, y - 1, "cursor")
          .setOrigin(0)
          .setVisible(false),
      );
    }
    this.container.add([...this.labels, ...this.values, ...this.icons]);

    this.cursorObj = globalScene.add.image(0, 0, "cursor").setOrigin(0);
    this.container.add(this.cursorObj);

    const isLegacyTheme = settings.isLegacyTheme;
    this.arrowUp = globalScene.add.sprite(width / 2, HEADER_HEIGHT + (isLegacyTheme ? 7 : 3), "prompt").setFlipY(true);
    this.arrowDown = globalScene.add.sprite(width / 2, height - (isLegacyTheme ? 9 : 5), "prompt");
    this.dexGrid = new ApDexGrid(9, HEADER_HEIGHT + 5, STATUS_COLORS);
    this.container.add([this.dexGrid, this.arrowUp, this.arrowDown]);

    ui.add(this.container);
    this.container.setVisible(false);
  }

  show(args: any[]): boolean {
    super.show(args);
    this.tabs = getTrackerTabs();
    this.tabIndex = Math.min(this.tabIndex, Math.max(0, this.tabs.length - 1));
    this.groupIndex = null;
    this.groupCursor = 0;
    this.cursor = 0;
    this.scroll = 0;
    this.exploring = false;
    if (this.tabs.length > 0) {
      this.moveToCurrentBiome();
    }

    this.container.setActive(true).setVisible(true);
    this.arrowUp.setActive(true).play("prompt");
    this.arrowDown.setActive(true).play("prompt");
    if (settings.isLegacyTheme) {
      this.arrowUp.setTint(0x484848);
      this.arrowDown.setTint(0x484848);
    }
    this.render();
    this.getUi()
      .moveTo(this.container, this.getUi().length - 1)
      .hideTooltip();
    return true;
  }

  /** Rows of the current view: the groups of the tab, or the checks of a group */
  private getRows(): TrackerRow[] {
    const tab = this.tabs[this.tabIndex];
    if (!tab) {
      return [];
    }
    if (this.groupIndex === null) {
      return tab.groups.map(group => ({
        label: this.isCurrentBiome(group) ? apText("trackerDexHere", { biome: group.label }) : group.label,
        value:
          (tab.key === "pokedex" || tab.key === "trainers") && group.done < group.total
            ? apText("trackerDexLeft", { count: group.total - group.done, done: group.done, total: group.total })
            : `${group.done}/${group.total}`,
        status: group.status,
        texture: group.texture,
      }));
    }
    return tab.groups[this.groupIndex].checks.map(check => ({
      label: check.label,
      value: apText(
        check.trainerType !== undefined && check.status === "done"
          ? "trackerTrainerBeaten"
          : STATUS_TEXT_KEYS[check.status],
      ),
      status: check.status,
    }));
  }

  private render(): void {
    const tab = this.tabs[this.tabIndex];
    this.info.setVisible(false);
    this.dexGrid.setVisible(false);
    this.icons.forEach(icon => icon.setVisible(false));
    this.renderMap(tab?.key === "map");
    if (!tab) {
      this.titleText.setText(apText("trackerTitle"));
      this.summaryText.setText(apText("trackerEmpty"));
      this.labels.forEach(t => t.setText(""));
      this.values.forEach(t => t.setText(""));
      this.cursorObj.setVisible(false);
      this.arrowUp.setVisible(false);
      this.arrowDown.setVisible(false);
      return;
    }

    // Title: the tab, between arrows when there are other tabs; the group when its checks are shown
    const tabTitle = this.tabs.length > 1 ? `< ${tab.label} >` : tab.label;
    const group = this.groupIndex === null ? null : tab.groups[this.groupIndex];
    this.titleText.setText(
      group ? `${apText("trackerTitle")} - ${group.label}` : `${apText("trackerTitle")} - ${tabTitle}`,
    );

    // Summary of the tab (or the group): checks done, and checks that can be done now
    const summary = group
      ? {
          done: group.done,
          total: group.total,
          available: group.checks.filter(c => c.status === "available").length,
        }
      : { done: tab.done, total: tab.total, available: tab.available };
    this.summaryText.setText(apText("trackerSummary", summary));
    // Next to the summary for the biome map, whose title is longer
    this.helpText
      .setText(apText(tab.key === "map" ? "trackerMapHelp" : "trackerHelp"))
      .setY(tab.key === "map" ? 20 : 6);

    if (group && tab.key === "pokedex") {
      this.helpText.setText(apText("trackerDexHelp"));
      this.renderDex(group);
      return;
    }
    this.placeArrowDown(false);
    if (tab.key === "goals") {
      this.summaryText.setText(apText("trackerGoalSummary", { done: tab.done, total: tab.total }));
      this.helpText.setText(apText("trackerGoalHelp"));
    }

    const rows = this.getRows();
    for (let i = 0; i < ROWS; i++) {
      const row = rows[this.scroll + i];
      const color = row ? STATUS_COLORS[row.status] : STATUS_COLORS.done;
      this.labels[i]
        .setText(row?.label ?? "")
        .setColor(color)
        .setX(LABEL_X + (row?.texture ? ICON_SIZE + 3 : 0));
      if (row?.texture) {
        this.icons[i].setTexture(row.texture).setDisplaySize(ICON_SIZE, ICON_SIZE).setVisible(true);
      }
      this.values[i].setText(row?.value ?? "").setColor(color);
    }
    const visibleCursor = this.cursor - this.scroll;
    this.cursorObj.setVisible(rows.length > 0).setPosition(6, HEADER_HEIGHT + 8 + visibleCursor * ROW_HEIGHT);
    this.arrowUp.setVisible(this.scroll > 0);
    this.arrowDown.setVisible(this.scroll + ROWS < rows.length);
  }

  /** The biome of the run, in the Pokédex and trainer tabs */
  private isCurrentBiome(group: TrackerGroup): boolean {
    return (
      group.biome !== undefined
      && !!(globalScene.gameMode?.isArchipelago && globalScene.currentBattle)
      && globalScene.arena?.biomeId === group.biome
    );
  }

  /** Under the rows, or above the description */
  private placeArrowDown(withInfo: boolean): void {
    const { height } = globalScene.scaledCanvas;
    this.arrowDown.setY(height - (settings.isLegacyTheme ? 9 : 5) - (withInfo ? INFO_HEIGHT : 0));
  }

  /** Dexsanity: the Pokémon of a biome, and how to obtain the selected one there */
  private renderDex(group: TrackerGroup): void {
    this.labels.forEach(t => t.setText(""));
    this.values.forEach(t => t.setText(""));
    this.cursorObj.setVisible(false);
    this.dexGrid.showChecks(group.checks, this.cursor);
    const hidden = this.dexGrid.getHidden(group.checks.length, this.cursor);
    this.placeArrowDown(true);
    this.arrowUp.setVisible(hidden.above);
    this.arrowDown.setVisible(hidden.below);

    const check = group.checks[this.cursor];
    const status = apText(check.status === "done" ? "trackerDexObtained" : STATUS_TEXT_KEYS[check.status]);
    let detail = apText("trackerDexEnd");
    if (group.biome !== undefined) {
      const encounters = getDexEncounters(check.speciesId!, group.biome).map(({ speciesId, tier, times }) => {
        const conditions = [
          i18next.t(`biome:${toCamelCase(BiomePoolTier[tier])}`),
          ...times.map(time => i18next.t(`biome:${toCamelCase(TimeOfDay[time])}`)),
        ];
        return `${speciesDataRegistry.getSpecies(speciesId).name} (${conditions.join(", ")})`;
      });
      detail = apText("trackerDexMet", { encounters: encounters.join(", ") });
    }
    this.showInfo(`${check.label} - ${status}`, check.status, detail);
  }

  /** Description at the bottom of the screen, shrunk to fit its width */
  private showInfo(name: string, status: TrackerStatus, detail: string): void {
    this.infoNameText.setText(name).setColor(STATUS_COLORS[status]);
    this.infoDetailText.setText(detail);
    for (const text of [this.infoNameText, this.infoDetailText]) {
      text.setScale(1 / 6);
      text.setScale(Math.min(1 / 6, ((globalScene.scaledCanvas.width - 18) / text.displayWidth) * text.scale));
    }
    this.info.setVisible(true);
  }

  /** Biome map: the whole map, or the selected place with the biomes it leads to */
  private renderMap(shown: boolean): void {
    this.header.setVisible(!(shown && this.exploring));
    if (!shown) {
      if (this.map.visible) {
        this.map.close();
      }
      return;
    }
    if (!this.map.visible) {
      this.map.open();
    }
    if (!this.exploring) {
      this.map.showOverview(HEADER_HEIGHT);
      return;
    }

    const place = this.map.showSelected(INFO_HEIGHT);
    const details = [
      getBiomeName(place.biome),
      place.total > 0 ? apText("trackerMapChecks", { done: place.done, total: place.total }) : "",
      apText(STATUS_TEXT_KEYS[place.status]),
      place.visited ? "" : apText("trackerMapNew"),
      this.map.isCurrent(place.place) ? apText("trackerMapHere") : "",
    ];
    const biomes = place.links
      .map(link => getBiomeName(link.biome) + (link.weight > 1 ? ` (${Math.floor(100 / link.weight)} %)` : ""))
      .join(", ");
    this.showInfo(
      details.filter(d => d !== "").join(" - "),
      place.status,
      biomes ? apText("trackerMapLinks", { biomes }) : apText("trackerMapEnd"),
    );
  }

  /** Inputs of the biome map; `null` for those of any tab */
  private processMapInput(button: Button): boolean | null {
    if (!this.exploring) {
      if (button !== Button.ACTION) {
        return null;
      }
      this.exploring = true;
      return true;
    }
    switch (button) {
      case Button.ACTION:
      case Button.CANCEL:
        this.exploring = false;
        return true;
      case Button.UP:
        return this.map.move("up");
      case Button.DOWN:
        return this.map.move("down");
      case Button.LEFT:
        return this.map.move("left");
      case Button.RIGHT:
        return this.map.move("right");
    }
    return false;
  }

  /** Moves among the Pokémon of a biome; `null` for the other inputs and views */
  private processDexInput(button: Button): boolean | null {
    if (this.groupIndex === null) {
      return null;
    }
    const count = this.tabs[this.tabIndex].groups[this.groupIndex].checks.length;
    const move = (dx: number, dy: number) => {
      const next = ApDexGrid.move(count, this.cursor, dx, dy);
      this.cursor = next ?? this.cursor;
      return next !== null;
    };
    switch (button) {
      case Button.UP:
        return move(0, -1);
      case Button.DOWN:
        return move(0, 1);
      case Button.LEFT:
        return move(-1, 0);
      case Button.RIGHT:
        return move(1, 0);
    }
    return null;
  }

  /** Inputs of the views with their own controls; `null` for those of any tab */
  private processViewInput(button: Button): boolean | null {
    switch (this.tabs[this.tabIndex]?.key) {
      case "map":
        return this.processMapInput(button);
      case "pokedex":
        return this.processDexInput(button);
      default:
        return null;
    }
  }

  processInput(button: Button): boolean {
    const ui = this.getUi();
    const handled = this.processViewInput(button);
    if (handled !== null) {
      if (handled) {
        this.render();
        ui.playSelect();
      }
      return handled;
    }
    const rows = this.getRows();
    let success = false;

    switch (button) {
      case Button.CANCEL:
        if (this.groupIndex === null) {
          globalScene.ui.revertMode();
        } else {
          // Back to the groups of the tab
          this.groupIndex = null;
          this.moveCursorTo(this.groupCursor);
        }
        success = true;
        break;
      case Button.ACTION:
        // The goals have no details
        if (this.groupIndex === null && rows.length > 0 && this.tabs[this.tabIndex].key !== "goals") {
          this.groupCursor = this.cursor;
          this.groupIndex = this.cursor;
          this.moveCursorTo(0);
          success = true;
        }
        break;
      case Button.UP:
        success = this.moveCursorTo(this.cursor - 1);
        break;
      case Button.DOWN:
        success = this.moveCursorTo(this.cursor + 1);
        break;
      case Button.LEFT:
      case Button.RIGHT:
        if (this.tabs.length > 1) {
          const step = button === Button.RIGHT ? 1 : -1;
          this.tabIndex = (this.tabIndex + step + this.tabs.length) % this.tabs.length;
          this.groupIndex = null;
          this.groupCursor = 0;
          this.moveCursorTo(0);
          this.moveToCurrentBiome();
          success = true;
        }
        break;
    }

    if (success) {
      this.render();
      ui.playSelect();
    }
    return success;
  }

  /** Pokédex and trainer tabs: start on the biome of the run */
  private moveToCurrentBiome(): void {
    const index = this.tabs[this.tabIndex].groups.findIndex(group => this.isCurrentBiome(group));
    if (index > 0) {
      this.moveCursorTo(index);
    }
  }

  /** Moves the cursor (and scrolls to keep it on screen); `false` outside of the rows */
  private moveCursorTo(position: number): boolean {
    const count = this.getRows().length;
    if (position < 0 || (position > 0 && position >= count)) {
      return false;
    }
    this.cursor = Math.max(0, position);
    if (this.cursor < this.scroll) {
      this.scroll = this.cursor;
    } else if (this.cursor >= this.scroll + ROWS) {
      this.scroll = this.cursor - ROWS + 1;
    }
    if (position === 0) {
      this.scroll = 0;
    }
    return true;
  }

  clear(): void {
    super.clear();
    this.map.close();
    this.container.setVisible(false).setActive(false);
  }
}
