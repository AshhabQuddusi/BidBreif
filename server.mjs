import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { handleApi } from "./lib/http.mjs";
import { languages } from "./public/i18n.mjs";

const assets = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/app.mjs": ["app.mjs", "text/javascript; charset=utf-8"],
  "/i18n.mjs": ["i18n.mjs", "text/javascript; charset=utf-8"],
  ...Object.fromEntries(Object.keys(languages).map(code => {
    const name = "locales/" + code + ".mjs";
    return ["/" + name, [name, "text/javascript; charset=utf-8"]];
  })),
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url ?? "/", "http://" + (request.headers.host || "localhost"));
    const path = url.pathname;
    const asset = Object.hasOwn(assets, path) ? assets[path] :
      /^\/fonts\/[a-z-]+\.woff2$/.test(path) ? [path.slice(1), "font/woff2"] : null;
    if (request.method === "GET" && asset) {
      const [name, mime] = asset;
      const body = await readFile(new URL("./public/" + name, import.meta.url));
      response.writeHead(200, {
        "Content-Type": mime, "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      });
      return response.end(body);
    }
    const disconnected = new AbortController();
    response.once("close", () => {
      if (!response.writableEnded) disconnected.abort();
    });
    const options = { method: request.method, headers: request.headers, signal: disconnected.signal };
    if (request.method === "POST") Object.assign(options, { body: Readable.toWeb(request), duplex: "half" });
    const result = await handleApi(new Request(url, options));
    response.writeHead(result.status, Object.fromEntries(result.headers));
    response.end(Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    if (!response.destroyed) {
      response.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ error: "The tender desk could not complete this request." }));
    }
  }
});

const port = Number(process.env.PORT ?? 3260);
server.listen(port, "127.0.0.1", () => {
  console.log(`BidBrief at http://127.0.0.1:${port}`);
});
