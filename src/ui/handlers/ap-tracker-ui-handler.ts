/**
 * In-game tracker of the Archipelago mode (opened from the menu): the checks of the seed by tab (floors, biomes,
 * shop, Pokédex), grouped (floor block, biome, shop tier), then the checks of a group; and the biome map. Playable
 * with the keyboard, a gamepad or the touch controls (directions, A, B).
 */
import { apText } from "#app/archipelago/ap-messages";
import { getTrackerTabs, type TrackerStatus, type TrackerTab } from "#app/archipelago/ap-tracker";
import { globalScene } from "#app/global-scene";
import { settings } from "#app/global-settings-manager";
import { Button } from "#enums/buttons";
import { TextStyle } from "#enums/text-style";
import { ApBiomeMap } from "#ui/ap-biome-map";
import { addTextObject } from "#ui/text";
import { UiHandler } from "#ui/ui-handler";
import { addWindow } from "#ui/ui-theme";
import { getBiomeName } from "#utils/common";
import Phaser from "phaser";

/** Rows shown at once */
const ROWS = 8;
const HEADER_HEIGHT = 36;
const ROW_HEIGHT = 16;
/** Description of the selected place of the biome map */
const MAP_INFO_HEIGHT = 34;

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
}

export class ApTrackerUiHandler extends UiHandler {
  private container: Phaser.GameObjects.Container;
  private titleText: Phaser.GameObjects.Text;
  private summaryText: Phaser.GameObjects.Text;
  private helpText: Phaser.GameObjects.Text;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly values: Phaser.GameObjects.Text[] = [];
  private cursorObj: Phaser.GameObjects.Image;
  private arrowUp: Phaser.GameObjects.Sprite;
  private arrowDown: Phaser.GameObjects.Sprite;
  private header: Phaser.GameObjects.Container;
  private map: ApBiomeMap;
  private mapInfo: Phaser.GameObjects.Container;
  private mapNameText: Phaser.GameObjects.Text;
  private mapLinksText: Phaser.GameObjects.Text;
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

    const infoBg = addWindow(0, 0, width - 2, MAP_INFO_HEIGHT).setOrigin(0);
    this.mapNameText = addTextObject(8, 5, "", TextStyle.STATS_LABEL).setOrigin(0);
    this.mapLinksText = addTextObject(8, 18, "", TextStyle.STATS_LABEL).setOrigin(0);
    this.mapInfo = globalScene.add.container(0, height - MAP_INFO_HEIGHT - 2, [
      infoBg,
      this.mapNameText,
      this.mapLinksText,
    ]);
    this.container.add(this.mapInfo);

    for (let i = 0; i < ROWS; i++) {
      const y = HEADER_HEIGHT + 6 + i * ROW_HEIGHT;
      this.labels.push(addTextObject(16, y, "", TextStyle.STATS_LABEL).setOrigin(0));
      this.values.push(addTextObject(width - 12, y, "", TextStyle.STATS_VALUE).setOrigin(1, 0));
    }
    this.container.add([...this.labels, ...this.values]);

    this.cursorObj = globalScene.add.image(0, 0, "cursor").setOrigin(0);
    this.container.add(this.cursorObj);

    const isLegacyTheme = settings.isLegacyTheme;
    this.arrowUp = globalScene.add.sprite(width / 2, HEADER_HEIGHT + (isLegacyTheme ? 7 : 3), "prompt").setFlipY(true);
    this.arrowDown = globalScene.add.sprite(width / 2, height - (isLegacyTheme ? 9 : 5), "prompt");
    this.container.add([this.arrowUp, this.arrowDown]);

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
        label: group.label,
        value: `${group.done}/${group.total}`,
        status: group.status,
      }));
    }
    return tab.groups[this.groupIndex].checks.map(check => ({
      label: check.label,
      value: apText(STATUS_TEXT_KEYS[check.status]),
      status: check.status,
    }));
  }

  private render(): void {
    const tab = this.tabs[this.tabIndex];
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

    const rows = this.getRows();
    for (let i = 0; i < ROWS; i++) {
      const row = rows[this.scroll + i];
      const color = row ? STATUS_COLORS[row.status] : STATUS_COLORS.done;
      this.labels[i].setText(row?.label ?? "").setColor(color);
      this.values[i].setText(row?.value ?? "").setColor(color);
    }
    const visibleCursor = this.cursor - this.scroll;
    this.cursorObj.setVisible(rows.length > 0).setPosition(6, HEADER_HEIGHT + 8 + visibleCursor * ROW_HEIGHT);
    this.arrowUp.setVisible(this.scroll > 0);
    this.arrowDown.setVisible(this.scroll + ROWS < rows.length);
  }

  /** Biome map: the whole map, or the selected place with the biomes it leads to */
  private renderMap(shown: boolean): void {
    this.mapInfo.setVisible(shown && this.exploring);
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

    const place = this.map.showSelected(MAP_INFO_HEIGHT);
    const details = [
      getBiomeName(place.biome),
      place.total > 0 ? apText("trackerMapChecks", { done: place.done, total: place.total }) : "",
      apText(STATUS_TEXT_KEYS[place.status]),
      place.visited ? "" : apText("trackerMapNew"),
      this.map.isCurrent(place.place) ? apText("trackerMapHere") : "",
    ];
    this.mapNameText.setText(details.filter(d => d !== "").join(" - ")).setColor(STATUS_COLORS[place.status]);
    const biomes = place.links
      .map(link => getBiomeName(link.biome) + (link.weight > 1 ? ` (${Math.floor(100 / link.weight)} %)` : ""))
      .join(", ");
    this.mapLinksText.setText(biomes ? apText("trackerMapLinks", { biomes }) : apText("trackerMapEnd"));
    for (const text of [this.mapNameText, this.mapLinksText]) {
      text.setScale(1 / 6);
      text.setScale(Math.min(1 / 6, ((globalScene.scaledCanvas.width - 18) / text.displayWidth) * text.scale));
    }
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

  processInput(button: Button): boolean {
    const ui = this.getUi();
    const onMap = this.tabs[this.tabIndex]?.key === "map" ? this.processMapInput(button) : null;
    if (onMap !== null) {
      if (onMap) {
        this.render();
        ui.playSelect();
      }
      return onMap;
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
        if (this.groupIndex === null && rows.length > 0) {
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
