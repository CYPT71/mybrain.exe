const sourceCache = new Map();

export function loadGlsl(path, baseUrl) {
  const url = new URL(path, baseUrl).href;
  if (!sourceCache.has(url)) {
    sourceCache.set(url, fetch(url).then(async (response) => {
      if (!response.ok) throw new Error(`Unable to load GLSL source: ${url}`);
      return response.text();
    }));
  }
  return sourceCache.get(url);
}
