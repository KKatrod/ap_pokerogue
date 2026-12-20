import type { MapDirection, MapPoint } from "#app/archipelago/ap-biome-map";
import {
  getNextPlace,
  MAP_BOUNDS,
  MAP_BOX_HEIGHT,
  MAP_BOX_WIDTH,
  MAP_PATHS,
  MAP_PLACES,
} from "#app/archipelago/ap-biome-map";
import { getTrackerMap, type TrackerMapPlace, type TrackerStatus } from "#app/archipelago/ap-tracker";
import { archipelago } from "#app/archipelago/archipelago";
import { globalScene } from "#app/global-scene";
import { BiomeId } from "#enums/biome-id";
import { TextStyle } from "#enums/text-style";
import { getBiomeKey } from "#field/arena";
import { addTextObject } from "#ui/text";
import { getBiomeName } from "#utils/common";
import Phaser from "phaser";

/** Scale of the chart when a place is selected */
const ZOOM = 0.42;
const BACKGROUND = 0x1c2030;
const PATH_COLORS: Record<number, number> = { 1: 0xc8c8d0, 2: 0x68a0f8, 3: 0xe0c040 };
const PATH_HIGHLIGHT = 0xff9020;
/** Part of the arena images shown in a box: the enemy side, above the message window */
const THUMBNAIL = { x: 96, y: 0, width: 224, height: 132 } as const;

const toNumber = (color: string) => Number.parseInt(color.slice(1), 16);

/**
 * Biome map of the Archipelago tracker: the whole map, or a closer view following the selected place. The places and
 * the paths are always the same; with Biome Sanity, each place shows the biome it holds in the seed.
 */
export class ApBiomeMap extends Phaser.GameObjects.Container {
  private readonly statusColors: Record<TrackerStatus, string>;
  private readonly background: Phaser.GameObjects.Rectangle;
  private readonly chart: Phaser.GameObjects.Container;
  private places: TrackerMapPlace[] = [];
  /** Names of the biomes and their backgrounds, only in the closer view */
  private names: (Phaser.GameObjects.Text | Phaser.GameObjects.Rectangle)[] = [];
  private bands: Phaser.GameObjects.Rectangle[] = [];
  private highlight: Phaser.GameObjects.Graphics;
  private selected: BiomeId = BiomeId.TOWN;
  /** Incremented when the map is drawn again: images loaded for an older drawing are ignored */
  private drawing = 0;

  constructor(statusColors: Record<TrackerStatus, string>) {
    super(globalScene, 0, 0);
    this.statusColors = statusColors;
    const { width, height } = globalScene.scaledCanvas;
    this.background = globalScene.add.rectangle(-1, -1, width, height, BACKGROUND).setOrigin(0);
    this.chart = globalScene.add.container(0, 0);
    this.add([this.background, this.chart]);
    this.setVisible(false);
  }

  /** Draws the map of the seed, with the current biome of the run selected */
  open(): void {
    this.close();
    this.places = getTrackerMap();
    const current = this.getCurrentPlace();
    this.selected = current ?? BiomeId.TOWN;

    const paths = globalScene.add.graphics();
    this.chart.add(paths);
    for (const { place, links } of this.places) {
      for (const link of links) {
        drawPath(paths, MAP_PATHS.get(place)?.get(link.place), PATH_COLORS[link.weight] ?? PATH_COLORS[1], 3);
      }
    }
    for (const place of this.places) {
      this.addBox(place);
    }
    if (current !== null) {
      this.addCurrentMarker(current);
    }
    this.highlight = globalScene.add.graphics();
    this.chart.add(this.highlight);
    this.loadThumbnails();
    this.setVisible(true);
  }

  close(): void {
    this.drawing++;
    this.names = [];
    this.bands = [];
    this.chart.removeAll(true);
    this.setVisible(false);
  }

  /** The whole map, between the header and the bottom of the screen */
  showOverview(top: number): void {
    const { width, height } = globalScene.scaledCanvas;
    const mapWidth = MAP_BOUNDS.right - MAP_BOUNDS.left;
    const mapHeight = MAP_BOUNDS.bottom - MAP_BOUNDS.top;
    const scale = Math.min((width - 4) / mapWidth, (height - top - 4) / mapHeight);
    this.chart
      .setScale(scale)
      .setPosition(
        (width - mapWidth * scale) / 2 - MAP_BOUNDS.left * scale,
        top + (height - top - mapHeight * scale) / 2 - MAP_BOUNDS.top * scale,
      );
    this.names.forEach(name => name.setVisible(false));
    this.highlight.clear();
  }

  /** Closer view centered on the selected place, above the description */
  showSelected(bottom: number): TrackerMapPlace {
    const { width, height } = globalScene.scaledCanvas;
    const [x, y] = MAP_PLACES.get(this.selected)!;
    // Follows the place without leaving the map
    const follow = (size: number, center: number, min: number, max: number) =>
      Phaser.Math.Clamp(size / 2 - center * ZOOM, size - max * ZOOM, -min * ZOOM);
    this.chart
      .setScale(ZOOM)
      .setPosition(
        follow(width, x, MAP_BOUNDS.left - 10, MAP_BOUNDS.right + 10),
        follow(height - bottom, y, MAP_BOUNDS.top - 15, MAP_BOUNDS.bottom + 10),
      );
    this.names.forEach(name => name.setVisible(true));

    const place = this.places.find(p => p.place === this.selected)!;
    this.highlight.clear();
    for (const link of place.links) {
      drawPath(this.highlight, MAP_PATHS.get(place.place)?.get(link.place), PATH_HIGHLIGHT, 6);
    }
    this.highlight.lineStyle(5, 0xffffff).strokeRect(...boxRect(x, y, 7));
    return place;
  }

  /** Selects the next place in a direction; `false` at the edge of the map */
  move(direction: MapDirection): boolean {
    const next = getNextPlace(this.selected, direction);
    if (next === null) {
      return false;
    }
    this.selected = next;
    return true;
  }

  isCurrent(place: BiomeId): boolean {
    return place === this.getCurrentPlace();
  }

  private getCurrentPlace(): BiomeId | null {
    if (!(globalScene.gameMode?.isArchipelago && globalScene.currentBattle && globalScene.arena)) {
      return null;
    }
    const place = archipelago.getBiomePlace(globalScene.arena.biomeId);
    return MAP_PLACES.has(place) ? place : null;
  }

  private addBox({ place, biome, status }: TrackerMapPlace): void {
    const [x, y] = MAP_PLACES.get(place)!;
    const frame = globalScene.add.graphics();
    frame.fillStyle(0x404858).fillRect(...boxRect(x, y));
    frame.lineStyle(6, toNumber(this.statusColors[status])).strokeRect(...boxRect(x, y, 2));
    // In chart units: the text keeps its usual size on screen in the closer view
    const name = addTextObject(x, y - MAP_BOX_HEIGHT / 2 + 1, getBiomeName(biome), TextStyle.WINDOW_ALT, {
      fontSize: "54px",
    }).setOrigin(0.5, 0);
    name.setColor("#ffffff").setShadowColor("#000000");
    name.setScale(name.scale / ZOOM);
    name.setScale(name.scale * Math.min(1, (MAP_BOX_WIDTH - 2) / name.displayWidth));
    const band = globalScene.add
      .rectangle(x, y - MAP_BOX_HEIGHT / 2, MAP_BOX_WIDTH, name.displayHeight + 2, 0x000000, 0.6)
      .setOrigin(0.5, 0);
    this.names.push(band, name);
    this.bands.push(band);
    this.chart.add([frame, band, name]);
  }

  /** Arrow above the current biome */
  private addCurrentMarker(place: BiomeId): void {
    const [x, y] = MAP_PLACES.get(place)!;
    const top = y - MAP_BOX_HEIGHT / 2;
    const marker = globalScene.add.graphics();
    marker.fillStyle(0xff4040).fillTriangle(x - 16, top - 28, x + 16, top - 28, x, top - 4);
    marker.lineStyle(3, 0xffffff).strokeTriangle(x - 16, top - 28, x + 16, top - 28, x, top - 4);
    this.chart.add(marker);
  }

  /**
   * Pictures of the biomes. Their own texture keys: the battle scene loads and removes the ones of the arenas, and
   * takes a background already loaded for a whole arena.
   */
  private loadThumbnails(): void {
    const drawing = this.drawing;
    let loading = false;
    for (const { biome } of this.places) {
      const key = getBiomeKey(biome);
      // The ground of the End is an animation: background only
      for (const part of biome === BiomeId.END ? ["bg"] : ["bg", "b"]) {
        if (!globalScene.textures.exists(`ap_map_${key}_${part}`)) {
          globalScene.loadImage(`ap_map_${key}_${part}`, "arenas", `${key}_${part}.png`);
          loading = true;
        }
      }
    }
    if (!loading) {
      this.addThumbnails();
      return;
    }
    globalScene.load.once(Phaser.Loader.Events.COMPLETE, () => {
      if (drawing === this.drawing) {
        this.addThumbnails();
      }
    });
    globalScene.load.start();
  }

  private addThumbnails(): void {
    const scale = MAP_BOX_WIDTH / THUMBNAIL.width;
    this.places.forEach(({ place, biome }, index) => {
      const [x, y] = MAP_PLACES.get(place)!;
      for (const part of ["bg", "b"]) {
        const key = `ap_map_${getBiomeKey(biome)}_${part}`;
        if (!globalScene.textures.exists(key)) {
          continue;
        }
        const image = globalScene.add
          .image(x - MAP_BOX_WIDTH / 2 - THUMBNAIL.x * scale, y - MAP_BOX_HEIGHT / 2, key)
          .setOrigin(0)
          .setScale(scale)
          .setCrop(THUMBNAIL.x, THUMBNAIL.y, THUMBNAIL.width, THUMBNAIL.height);
        this.chart.add(image);
        this.chart.moveBelow<Phaser.GameObjects.GameObject>(image, this.bands[index]);
      }
    });
  }
}

function boxRect(x: number, y: number, margin = 0): [number, number, number, number] {
  return [
    x - MAP_BOX_WIDTH / 2 - margin,
    y - MAP_BOX_HEIGHT / 2 - margin,
    MAP_BOX_WIDTH + margin * 2,
    MAP_BOX_HEIGHT + margin * 2,
  ];
}

function drawPath(
  graphics: Phaser.GameObjects.Graphics,
  points: readonly MapPoint[] | undefined,
  color: number,
  width: number,
): void {
  if (!points) {
    return;
  }
  graphics
    .lineStyle(width, color)
    .beginPath()
    .moveTo(...points[0]);
  for (const point of points.slice(1)) {
    graphics.lineTo(...point);
  }
  graphics.strokePath();

  // Arrow head
  const [x, y] = points.at(-1)!;
  const [fromX, fromY] = points.at(-2)!;
  const angle = Math.atan2(y - fromY, x - fromX);
  const size = 12 + width;
  const corner = (turn: number): MapPoint => [x - Math.cos(angle + turn) * size, y - Math.sin(angle + turn) * size];
  graphics.fillStyle(color).fillTriangle(x, y, ...corner(0.45), ...corner(-0.45));
}
