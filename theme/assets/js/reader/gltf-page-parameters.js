import { animationTiming } from "../shared/animation-timing.js";

// Pure contract, shared by the reader and local tools. Never execute metadata.
export const pageParameterFields = Object.freeze({
  durationMs: Object.freeze({ label: "Tourner une page", unit: "ms", min: 180, max: 4000, step: 10, default: animationTiming.pageTurn }),
  chapterDurationMs: Object.freeze({ label: "Rejoindre un chapitre", unit: "ms", min: 180, max: 6000, step: 10, default: animationTiming.chapterJump }),
  shadowOpacity: Object.freeze({ label: "Ombre du pli", unit: "", min: 0, max: .35, step: .01, default: .14 }),
  curlHeight: Object.freeze({ label: "Courbure de la feuille", unit: "", min: 0, max: 1.4, step: .05, default: 1 }),
});
export const defaultPageParameters = Object.freeze({
  version: 1,
  ...Object.fromEntries(Object.entries(pageParameterFields).map(([key, field]) => [key, field.default])),
  paperColor: Object.freeze([1, 1, 1]),
});
const object = (value) => value && typeof value === "object" && !Array.isArray(value);
function decode(value, source, diagnostics) {
  // Drive's front matter tables may encode an object as JSON text.
  for (let depth = 0; typeof value === "string" && depth < 2; depth++) {
    try { value = JSON.parse(value); }
    catch { diagnostics.push(`${source} : un objet JSON est attendu.`); return {}; }
  }
  if (value == null) return {};
  if (!object(value)) { diagnostics.push(`${source} : un objet de paramètres est attendu.`); return {}; }
  if (value.version !== undefined && value.version !== 1) {
    diagnostics.push(`${source}.version : seule la version 1 est prise en charge ; ces réglages sont ignorés.`);
    return {};
  }
  return value;
}
export function inspectGltfPageParameters(gltf, overrides = {}) {
  const diagnostics = [];
  const node = gltf?.nodes?.find((node) => node.mesh !== undefined);
  const embedded = decode(node?.extras?.pageParameters, "glTF", diagnostics);
  const values = { ...embedded, ...decode(overrides, "article", diagnostics) };
  const result = { version: 1 };
  for (const [key, field] of Object.entries(pageParameterFields)) {
    const value = values[key];
    const min = key === "chapterDurationMs" ? result.durationMs : field.min;
    if (value !== undefined && (!Number.isFinite(value) || value < min || value > field.max))
      diagnostics.push(`${key} : nombre attendu entre ${min} et ${field.max}${field.unit ? " " + field.unit : ""}.`);
    result[key] = Math.max(min, Math.min(field.max, Number.isFinite(value) ? value : field.default));
  }
  if (values.paperColor !== undefined && (!Array.isArray(values.paperColor) || values.paperColor.length !== 3 || !values.paperColor.every((value) => value === 1)))
    diagnostics.push("paperColor : le papier reste blanc [1, 1, 1].");
  for (const key of Object.keys(values))
    if (!(key in defaultPageParameters)) diagnostics.push(`${key} : paramètre inconnu.`);
  result.paperColor = Object.freeze([1, 1, 1]);
  return { parameters: Object.freeze(result), diagnostics: Object.freeze(diagnostics) };
}
export function readGltfPageParameters(gltf, overrides = {}) {
  return inspectGltfPageParameters(gltf, overrides).parameters;
}
