/**
 * In-game tracker of the Archipelago mode (opened from the menu): the checks of the seed by tab (floors, biomes,
 * shop, Pokédex), grouped (floor block, biome, shop tier), then the checks of a group. Playable with the keyboard,
 * a gamepad or the touch controls (directions, A, B).
 */
import { apText } from "#app/archipelago/ap-messages";
import { getTrackerTabs, type TrackerStatus, type TrackerTab } from "#app/archipelago/ap-tracker";
import { globalScene } from "#app/global-scene";
import { settings } from "#app/global-settings-manager";
import { Button } from "#enums/buttons";
import { TextStyle } from "#enums/text-style";
import { addTextObject } from "#ui/text";
import { UiHandler } from "#ui/ui-handler";
import { addWindow } from "#ui/ui-theme";
import Phaser from "phaser";

/** Rows shown at once */
const ROWS = 8;
const HEADER_HEIGHT = 36;
const ROW_HEIGHT = 16;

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
    this.container.add([headerBg, this.titleText, this.helpText, this.summaryText, bodyBg]);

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
    this.helpText.setText(apText("trackerHelp"));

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

  processInput(button: Button): boolean {
    const ui = this.getUi();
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
    if (position < 0 || (count > 0 && position >= count)) {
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
    this.container.setVisible(false).setActive(false);
  }
}
