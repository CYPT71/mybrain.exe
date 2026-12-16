/** Résout les images après création du front matter.
 * L'en-tête reçoit une URL ; le corps reçoit une insertion Markdown.
 * Une couverture seule n'est pas ajoutée une deuxième fois dans le corps.
 */
export function rewriteEmbeddedImageLinks(markdown, images, { imageUrl, basePath = "", sizes = "100vw" }) {
  images = Array.isArray(images) ? images : [];
  const attribute = (value) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // Avec des variantes, l'image est écrite en HTML : srcset et dimensions laissent le navigateur
  // choisir la plus légère et réserver sa place avant le chargement.
  const renderImage = (image, alt) => {
    const text = String(alt || image.alt || "Illustration").replace(/\s+/g, " ").trim();
    if (image.variants?.length && image.width && image.height) {
      const srcset = [...image.variants, image].map((source) => `${imageUrl(source)} ${source.width}w`).join(", ");
      return `<img src="${imageUrl(image)}" srcset="${srcset}" sizes="${attribute(sizes)}" width="${image.width}" height="${image.height}" alt="${attribute(text)}" loading="lazy" decoding="async">`;
    }
    const caption = text
      .replace(/\\/g, "\\\\")
      .replace(/[\[\]]/g, "\\$&")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    return `![${caption}](${imageUrl(image)})`;
  };
  const usedImagePaths = new Set();
  const resolvedReferences = new Set();
  const sources = new Map();
  for (const match of markdown.matchAll(/^\s*\[image(\d+)\]:\s*<?(https?:\/\/[^\s>]+)>?\s*$/gim)) {
    if (images[Number(match[1]) - 1]) sources.set(match[2], images[Number(match[1]) - 1]);
  }
  const inlineSources = new Map();
  const replaceImages = (source, inFrontMatter) => {
    const render = (original, alt, image) => {
      if (!image) return original;
      usedImagePaths.add(image.relativePath);
      // Le thème ajoute lui-même le préfixe du site aux URL de l'en-tête.
      return inFrontMatter ? `/assets/${image.relativePath}` : renderImage(image, alt);
    };
    let rewritten = source.replace(/!\[([^\]]*)\]\[([^\]]+)\]/g, (original, alt, reference) => {
      const match = reference.trim().match(/^image(\d+)$/i);
      const image = match ? images[Number(match[1]) - 1] : null;
      if (image) resolvedReferences.add(Number(match[1]));
      return render(original, alt, image);
    });
    rewritten = rewritten.replace(/!\[([^\]]*)\]\(\s*<?([^\s)>]+)>?(?:\s+\\?["'][\s\S]*?\\?["'])?\s*\)/g, (original, alt, url) => {
      let host;
      try {
        host = new URL(url).hostname;
      } catch {
        return inFrontMatter ? url : original;
      }
      if (host !== "googleusercontent.com" && !host.endsWith(".googleusercontent.com")) return inFrontMatter ? url : original;
      let image = sources.get(url) || inlineSources.get(url);
      if (!image) {
        image = images.find(({ relativePath }) => !usedImagePaths.has(relativePath));
      }
      if (image) inlineSources.set(url, image);
      return render(original, alt, image);
    });
    return rewritten;
  };

  const frontMatter = markdown.match(/^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/)?.[0] || "";
  // Les clés dérivées de la couverture sont recalculées à chaque export.
  const ownFrontMatter = frontMatter.replace(/^cover-(?:srcset|width|height):.*(?:\r?\n|$)/gm, "");
  const header = replaceImages(ownFrontMatter, true).replace(/^(cover-picture|cover-image):[ \t]*(.*)$/gm, (_, key, scalar) => {
    let value = scalar.trim();
    if (value.startsWith('"') && value.endsWith('"')) value = JSON.parse(value);
    else if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1).replace(/''/g, "'");
    // La couverture accepte aussi un lien Markdown ordinaire vers une image.
    const link = value.match(/^!?\[[^\]]*\]\(\s*<?([^\s)>]+)>?(?:\s+["'][^"']*["'])?\s*\)$/);
    if (link) value = link[1];
    const prefix = basePath.replace(/\/+$/, "");
    // Retirer les préfixes locaux déjà présents, sans modifier les URL externes.
    while (prefix && value.startsWith(`${prefix}/`)) value = value.slice(prefix.length);
    // Couverture optimisée : variantes pour srcset et dimensions pour réserver sa place.
    // Les chemins restent sans préfixe ; le thème l'ajoute, comme pour cover-picture.
    const cover = images.find((image) => `/assets/${image.relativePath}` === value);
    const lines = [`cover-picture: ${JSON.stringify(value)}`];
    if (cover?.width && cover?.height) {
      if (cover.variants?.length) {
        lines.push(`cover-srcset: ${JSON.stringify([...cover.variants, cover].map((source) => `/assets/${source.relativePath} ${source.width}w`).join(", "))}`);
      }
      lines.push(`cover-width: ${cover.width}`, `cover-height: ${cover.height}`);
    }
    return lines.join("\n");
  });
  let rewritten = header + replaceImages(markdown.slice(frontMatter.length), false);
  // Garder les références non résolues pour ne pas casser les images d'origine.
  rewritten = rewritten.replace(/^[ \t]*\[image(\d+)\]:[^\r\n]*$/gim, (line, number) => (
    resolvedReferences.has(Number(number)) ? "" : line
  ));
  const unused = images.filter(({ relativePath }) => !usedImagePaths.has(relativePath));
  if (!unused.length) return rewritten;
  return `${rewritten.trimEnd()}\n\n${unused.map((image) => renderImage(image, image.alt)).join("\n\n")}\n`;
}
