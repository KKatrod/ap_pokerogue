/**
 * Drawing of the biome map (in-game tracker): the places of the biomes and the paths between them, with the same
 * layout as the biome chart of the PopTracker pack. Coordinates are those of the chart. With Biome Sanity, the
 * places and the paths stay the same and each place shows the biome it holds.
 */
import { BiomeId } from "#enums/biome-id";

export type MapPoint = readonly [x: number, y: number];

/** Size of a biome box */
export const MAP_BOX_WIDTH = 104;
export const MAP_BOX_HEIGHT = 61;
/** Part of the chart with boxes and paths */
export const MAP_BOUNDS = { left: 30, top: 35, right: 1970, bottom: 1005 } as const;

/** Centre of the box of each place */
export const MAP_PLACES: ReadonlyMap<BiomeId, MapPoint> = new Map<BiomeId, MapPoint>([
  [BiomeId.TOWN, [101, 720]],
  [BiomeId.PLAINS, [275, 597]],
  [BiomeId.GRASS, [275, 720]],
  [BiomeId.TALL_GRASS, [623, 720]],
  [BiomeId.METROPOLIS, [101, 597]],
  [BiomeId.FOREST, [623, 474]],
  [BiomeId.SEA, [1666, 720]],
  [BiomeId.SWAMP, [970, 656]],
  [BiomeId.BEACH, [1492, 597]],
  [BiomeId.LAKE, [1318, 597]],
  [BiomeId.SEABED, [1492, 843]],
  [BiomeId.MOUNTAIN, [1898, 474]],
  [BiomeId.BADLANDS, [1318, 966]],
  [BiomeId.CAVE, [1318, 720]],
  [BiomeId.DESERT, [797, 228]],
  [BiomeId.ICE_CAVE, [1666, 351]],
  [BiomeId.MEADOW, [970, 474]],
  [BiomeId.POWER_PLANT, [275, 351]],
  [BiomeId.VOLCANO, [1782, 597]],
  [BiomeId.GRAVEYARD, [970, 843]],
  [BiomeId.DOJO, [275, 105]],
  [BiomeId.FACTORY, [449, 474]],
  [BiomeId.RUINS, [970, 228]],
  [BiomeId.WASTELAND, [1666, 908]],
  [BiomeId.ABYSS, [1145, 843]],
  [BiomeId.SPACE, [1145, 228]],
  [BiomeId.CONSTRUCTION_SITE, [449, 228]],
  [BiomeId.JUNGLE, [623, 105]],
  [BiomeId.FAIRY_CAVE, [1492, 351]],
  [BiomeId.TEMPLE, [797, 105]],
  [BiomeId.SLUM, [101, 474]],
  [BiomeId.SNOWY_FOREST, [1492, 474]],
  [BiomeId.ISLAND, [1492, 720]],
  [BiomeId.LABORATORY, [449, 351]],
  [BiomeId.END, [200, 930]],
]);

/** Paths leaving each place, up to the arrow head */
export const MAP_PATHS: ReadonlyMap<BiomeId, ReadonlyMap<BiomeId, readonly MapPoint[]>> = new Map(
  (
    [
      [BiomeId.TOWN, [[BiomeId.PLAINS, [160, 688], [217, 631]]]],
      [
        BiomeId.PLAINS,
        [
          [BiomeId.GRASS, [275, 630], [275, 688]],
          [BiomeId.METROPOLIS, [218, 597], [160, 597]],
          [BiomeId.LAKE, [333, 597], [1260, 597]],
        ],
      ],
      [BiomeId.GRASS, [[BiomeId.TALL_GRASS, [333, 720], [565, 720]]]],
      [
        BiomeId.TALL_GRASS,
        [
          [BiomeId.FOREST, [623, 688], [623, 508]],
          [BiomeId.CAVE, [681, 720], [1260, 720]],
        ],
      ],
      [BiomeId.METROPOLIS, [[BiomeId.SLUM, [101, 565], [101, 508]]]],
      [
        BiomeId.SLUM,
        [
          [BiomeId.CONSTRUCTION_SITE, [101, 442], [101, 228], [391, 228]],
          [BiomeId.SWAMP, [159, 474], [362, 474], [362, 656], [912, 656]],
        ],
      ],
      [
        BiomeId.FOREST,
        [
          [BiomeId.JUNGLE, [623, 442], [623, 138]],
          [BiomeId.MEADOW, [681, 474], [912, 474]],
        ],
      ],
      [
        BiomeId.SEA,
        [
          [BiomeId.SEABED, [1608, 754], [1551, 811]],
          [BiomeId.ICE_CAVE, [1666, 688], [1666, 385]],
        ],
      ],
      [
        BiomeId.SWAMP,
        [
          [BiomeId.GRAVEYARD, [970, 688], [970, 811]],
          [BiomeId.TALL_GRASS, [912, 672], [855, 672], [855, 704], [681, 704]],
        ],
      ],
      [
        BiomeId.BEACH,
        [
          [BiomeId.SEA, [1551, 631], [1608, 688]],
          [BiomeId.ISLAND, [1492, 631], [1492, 688]],
        ],
      ],
      [
        BiomeId.LAKE,
        [
          [BiomeId.BEACH, [1377, 597], [1434, 597]],
          [BiomeId.SWAMP, [1260, 614], [1130, 614], [1130, 656], [1029, 656]],
          [BiomeId.CONSTRUCTION_SITE, [1318, 565], [1318, 290], [478, 290], [478, 262]],
        ],
      ],
      [
        BiomeId.SEABED,
        [
          [BiomeId.CAVE, [1434, 811], [1377, 754]],
          [BiomeId.VOLCANO, [1551, 843], [1782, 843], [1782, 631]],
        ],
      ],
      [
        BiomeId.MOUNTAIN,
        [
          [BiomeId.VOLCANO, [1869, 508], [1869, 597], [1841, 597]],
          [BiomeId.WASTELAND, [1898, 508], [1898, 908], [1725, 908]],
          [BiomeId.SPACE, [1869, 442], [1869, 167], [1145, 167], [1145, 195]],
        ],
      ],
      [
        BiomeId.BADLANDS,
        [
          [BiomeId.DESERT, [1260, 966], [797, 966], [797, 262]],
          [BiomeId.MOUNTAIN, [1377, 983], [1927, 983], [1927, 508]],
        ],
      ],
      [
        BiomeId.CAVE,
        [
          [BiomeId.BADLANDS, [1318, 754], [1318, 934]],
          [BiomeId.LAKE, [1318, 688], [1318, 631]],
          [BiomeId.LABORATORY, [1260, 704], [1188, 704], [1188, 351], [508, 351]],
        ],
      ],
      [
        BiomeId.DESERT,
        [
          [BiomeId.RUINS, [855, 228], [912, 228]],
          [BiomeId.CONSTRUCTION_SITE, [739, 228], [508, 228]],
        ],
      ],
      [BiomeId.ICE_CAVE, [[BiomeId.SNOWY_FOREST, [1608, 385], [1551, 442]]]],
      [
        BiomeId.MEADOW,
        [
          [BiomeId.PLAINS, [970, 508], [970, 581], [333, 581]],
          [BiomeId.FAIRY_CAVE, [1029, 474], [1232, 474], [1232, 351], [1434, 351]],
        ],
      ],
      [BiomeId.POWER_PLANT, [[BiomeId.FACTORY, [333, 385], [391, 442]]]],
      [
        BiomeId.VOLCANO,
        [
          [BiomeId.BEACH, [1724, 597], [1551, 597]],
          [BiomeId.ICE_CAVE, [1782, 565], [1782, 351], [1725, 351]],
        ],
      ],
      [BiomeId.GRAVEYARD, [[BiomeId.ABYSS, [1029, 843], [1087, 843]]]],
      [
        BiomeId.DOJO,
        [
          [BiomeId.PLAINS, [217, 138], [188, 180], [188, 520], [217, 565]],
          [BiomeId.JUNGLE, [333, 105], [565, 105]],
          [BiomeId.TEMPLE, [305, 72], [335, 47], [738, 47], [768, 72]],
        ],
      ],
      [
        BiomeId.FACTORY,
        [
          [BiomeId.PLAINS, [391, 508], [333, 565]],
          [BiomeId.LABORATORY, [449, 442], [449, 385]],
        ],
      ],
      [
        BiomeId.RUINS,
        [
          [BiomeId.MOUNTAIN, [1000, 195], [1000, 138], [1927, 138], [1927, 442]],
          [BiomeId.FOREST, [970, 262], [970, 413], [652, 413], [652, 442]],
        ],
      ],
      [BiomeId.WASTELAND, [[BiomeId.BADLANDS, [1666, 942], [1666, 966], [1377, 966]]]],
      [
        BiomeId.ABYSS,
        [
          [BiomeId.CAVE, [1203, 811], [1260, 754]],
          [BiomeId.SPACE, [1145, 811], [1145, 262]],
          [BiomeId.WASTELAND, [1145, 877], [1145, 908], [1608, 908]],
        ],
      ],
      [BiomeId.SPACE, [[BiomeId.RUINS, [1087, 228], [1029, 228]]]],
      [
        BiomeId.CONSTRUCTION_SITE,
        [
          [BiomeId.POWER_PLANT, [391, 262], [333, 319]],
          [BiomeId.DOJO, [391, 195], [333, 138]],
        ],
      ],
      [BiomeId.JUNGLE, [[BiomeId.TEMPLE, [681, 105], [739, 105]]]],
      [
        BiomeId.FAIRY_CAVE,
        [
          [BiomeId.ICE_CAVE, [1551, 351], [1608, 351]],
          [BiomeId.SPACE, [1492, 319], [1492, 228], [1203, 228]],
        ],
      ],
      [
        BiomeId.TEMPLE,
        [
          [BiomeId.DESERT, [797, 138], [797, 195]],
          [BiomeId.SWAMP, [855, 121], [884, 121], [884, 639], [912, 639]],
          [BiomeId.RUINS, [855, 89], [970, 89], [970, 195]],
        ],
      ],
      [
        BiomeId.SNOWY_FOREST,
        [
          [BiomeId.FOREST, [1463, 508], [1435, 536], [680, 536], [652, 508]],
          [BiomeId.MOUNTAIN, [1551, 474], [1840, 474]],
          [BiomeId.LAKE, [1434, 474], [1348, 474], [1348, 565]],
        ],
      ],
      [BiomeId.ISLAND, [[BiomeId.SEA, [1551, 720], [1608, 720]]]],
      [
        BiomeId.LABORATORY,
        [
          [BiomeId.CONSTRUCTION_SITE, [449, 319], [449, 262]],
          [BiomeId.ISLAND, [508, 385], [536, 413], [536, 942], [1208, 942], [1434, 754]],
        ],
      ],
    ] as [BiomeId, [BiomeId, ...MapPoint[]][]][]
  ).map(([place, paths]) => [place, new Map(paths.map(([target, ...points]) => [target, points]))]),
);

export type MapDirection = "up" | "down" | "left" | "right";

/** Place next to another one in a direction (the closest one, preferably in line), `null` at the edge of the map */
export function getNextPlace(from: BiomeId, direction: MapDirection): BiomeId | null {
  const [x, y] = MAP_PLACES.get(from)!;
  const horizontal = direction === "left" || direction === "right";
  const sign = direction === "right" || direction === "down" ? 1 : -1;
  let best: BiomeId | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const [place, [px, py]] of MAP_PLACES) {
    const along = (horizontal ? px - x : py - y) * sign;
    const across = Math.abs(horizontal ? py - y : px - x);
    if (along < 20 || across > along * 2) {
      continue;
    }
    const score = along + across * 2;
    if (score < bestScore) {
      bestScore = score;
      best = place;
    }
  }
  return best;
}
