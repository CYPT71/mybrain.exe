import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname } from "node:path";

export async function openThemeBrowser(fixtures = {}) {
  if (!process.argv[2]) throw new Error("Pass the generated _site directory.");
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
  const root = resolve(process.argv[2]);
  const prefix = (process.env.SITE_BASE_PATH || "/mybrain.exe").replace(/\/+$/, "");
  const server = createServer(async (request, response) => {
    try {
      let pathname = decodeURIComponent(new URL(request.url, "http://local").pathname);
      if (!pathname.startsWith(prefix + "/")) throw new Error("Outside site prefix");
      pathname = pathname.slice(prefix.length);
      if (fixtures[pathname]) {
        response.writeHead(200, { "Content-Type": "text/html" }).end(fixtures[pathname](prefix));
        return;
      }
      const file = resolve(root, "." + pathname + (pathname.endsWith("/") ? "index.html" : ""));
      if (!file.startsWith(root + "/")) throw new Error("Outside site directory");
      const body = await readFile(file);
      const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".glsl": "text/plain", ".svg": "image/svg+xml" };
      response.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream" }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  } catch (error) {
    await new Promise((resolve) => server.close(resolve));
    throw error;
  }
  return {
    browser, prefix, origin: `http://127.0.0.1:${server.address().port}${prefix}`,
    async close() { await browser.close(); await new Promise((resolve) => server.close(resolve)); },
  };
}
