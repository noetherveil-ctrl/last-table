import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import "./build.mjs";

createServer(async (req, res) => {
  const path = req.url?.split("?")[0];
  if (path !== "/" && path !== "/index.html") return res.writeHead(404).end();
  const html = await readFile("dist/index.html");
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html);
}).listen(4173, "127.0.0.1", () => console.log("http://127.0.0.1:4173"));
