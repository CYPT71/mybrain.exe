/** Optimise les images intégrées aux Google Docs avec Sharp, selon images.compress de google-docs.yml. */
import sharp from "sharp";
import { connectorConfig, configValue, configList, yamlBlock } from "./config.mjs";

/** Lit le bloc images de config/connectors/google-docs.yml : compression, variantes et sizes. */
export async function imageSettings() {
  const images = yamlBlock(await connectorConfig("google-docs"), "images");
  const compress = yamlBlock(images, "compress");
  return {
    strategy: configValue(compress, "strategy", "size"),
    maxBytes: Number(configValue(compress, "max-kb", "300")) * 1024,
    quality: Number(configValue(compress, "quality", "80")),
    threshold: Number(configValue(compress, "threshold", "0.85")),
    minQuality: Number(configValue(compress, "min-quality", "40")),
    minWidth: Number(configValue(compress, "min-width", "640")),
    widths: configList(images, "responsive-widths").map(Number).filter((width) => width > 0),
    sizes: configValue(images, "sizes", "100vw"),
  };
}

// rotate() applique l'orientation EXIF : les photos tournées sont redressées avant l'encodage.
async function encode(input, width, quality) {
  const { data, info } = await sharp(input)
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .webp({ quality, effort: 5 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/**
 * size      : baisse la qualité par paliers de 10 (jusqu'à min-quality), puis réduit la largeur
 *             de 15 % (jamais sous min-width) jusqu'à tenir sous max-kb.
 * quality   : encode à la qualité donnée.
 * threshold : encode à la qualité donnée ; l'original est gardé si le gain est trop faible.
 */
async function fit(input, width, settings) {
  if (settings.strategy !== "size") return encode(input, width, settings.quality);
  let best;
  for (let quality = settings.quality; quality >= settings.minQuality; quality -= 10) {
    best = await encode(input, width, quality);
    if (best.data.length <= settings.maxBytes) return best;
  }
  for (let next = Math.round(best.width * 0.85); best.data.length > settings.maxBytes && next >= settings.minWidth; next = Math.round(next * 0.85)) {
    best = await encode(input, next, settings.minQuality);
  }
  return best;
}

/** Renvoie la version principale et les variantes responsives ; null si l'original doit rester tel quel. */
export async function optimizeImage(content, extension, settings) {
  if (!["jpg", "png", "webp"].includes(extension)) return null; // GIF animés et SVG restent intacts
  const master = await fit(content, undefined, settings);
  if (settings.strategy === "threshold" && master.data.length > content.length * settings.threshold) return null;
  if (extension === "webp" && master.data.length >= content.length) return null;
  const variants = [];
  for (const width of settings.widths.filter((candidate) => candidate < master.width)) {
    const variant = await fit(content, width, settings);
    // A smaller width that weighs more than the main image saves nothing.
    if (variant.data.length < master.data.length) variants.push(variant);
  }
  return { master, variants };
}
