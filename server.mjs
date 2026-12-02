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
    const audio = /^\/audio\/([a-z]+)\.mp3$/.exec(path);
    const asset = audio && Object.hasOwn(languages, audio[1]) ? [path.slice(1), "audio/mpeg"] :
      Object.hasOwn(assets, path) ? assets[path] :
      /^\/fonts\/[a-z-]+\.woff2$/.test(path) ? [path.slice(1), "font/woff2"] : null;
    if ((request.method === "GET" || request.method === "HEAD") && asset) {
      const [name, mime] = asset;
      const body = await readFile(new URL("./public/" + name, import.meta.url)).catch(error => {
        if (error.code === "ENOENT") return null;
        throw error;
      });
      if (!body) {
        response.writeHead(404);
        return response.end();
      }
      const headers = {
        "Content-Type": mime,
        "Content-Length": body.length, "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      };
      if (mime === "audio/mpeg") {
        headers["Accept-Ranges"] = "bytes";
        const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? "");
        if (range && request.method === "GET") {
          const start = Number(range[1]);
          const end = Math.min(range[2] ? Number(range[2]) : body.length - 1, body.length - 1);
          if (start > end) {
            response.writeHead(416, { "Content-Range": "bytes */" + body.length });
            return response.end();
          }
          headers["Content-Length"] = end - start + 1;
          headers["Content-Range"] = "bytes " + start + "-" + end + "/" + body.length;
          response.writeHead(206, headers);
          return response.end(body.subarray(start, end + 1));
        }
      }
      response.writeHead(200, headers);
      return response.end(request.method === "HEAD" ? undefined : body);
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
