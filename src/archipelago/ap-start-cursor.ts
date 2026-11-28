/**
 * Frame of the starters given at the start of the Archipelago seed, in the starter selection: the Pokérus frame
 * (of the current UI theme), recoloured in gold.
 */
import { globalScene } from "#app/global-scene";

export const AP_START_CURSOR_TEXTURE = "ap_select_cursor_start";
const SOURCE_TEXTURE = "select_cursor_pokerus";

/** Gold shades replacing the light and dark shades of the Pokérus frame */
const LIGHT = [248, 200, 64] as const;
const DARK = [176, 120, 24] as const;

export function ensureApStartCursorTexture(): void {
  const textures = globalScene.textures;
  if (textures.exists(AP_START_CURSOR_TEXTURE) || !textures.exists(SOURCE_TEXTURE)) {
    return;
  }
  const source = textures.get(SOURCE_TEXTURE).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const canvas = textures.createCanvas(AP_START_CURSOR_TEXTURE, source.width, source.height);
  if (!canvas) {
    return;
  }
  const context = canvas.getContext();
  context.drawImage(source, 0, 0);
  const image = context.getImageData(0, 0, source.width, source.height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) {
      continue;
    }
    // Light pixels of the frame (outer line), dark ones (inner line)
    const shade = data[i] + data[i + 1] + data[i + 2] > 3 * 128 ? LIGHT : DARK;
    data[i] = shade[0];
    data[i + 1] = shade[1];
    data[i + 2] = shade[2];
  }
  context.putImageData(image, 0, 0);
  canvas.refresh();
}
