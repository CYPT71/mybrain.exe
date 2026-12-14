const sourceCache = new Map();
const loadTimeout = 8000;

export function loadGlsl(path, baseUrl) {
  const url = new URL(path, baseUrl).href;
  if (!sourceCache.has(url)) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), loadTimeout);
    const request = fetch(url, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error(`Unable to load GLSL source: ${url}`);
      return response.text();
    }).catch((error) => {
      sourceCache.delete(url);
      throw error;
    }).finally(() => clearTimeout(timeout));
    sourceCache.set(url, request);
  }
  return sourceCache.get(url);
}
