// Build a portable, self-contained copy of the same game for offline testing.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const source = read("index.html");
const build = source.match(/styles\.css\?v=(b\d+)/)[1];
const html = source
  .replace(/ +<link rel="(?:manifest|apple-touch-icon)"[^>]+>\r?\n/g, "")
  .replace(/href="icons\/icon-192.png"/, () => 'href="data:image/png;base64,' +
    fs.readFileSync(path.join(root, "icons/icon-192.png")).toString("base64") + '"')
  .replace(/<link rel="stylesheet" href="([\w-]+\.css)\?v=b\d+" \/>/g, (_, file) => "<style>\n" + read(file) + "</style>")
  .replace(/<script src="(js\/[\w-]+\.js)\?v=b\d+"><\/script>/g,
    (_, file) => "<script>\n" + read(file).replace(/<\/script/gi, "<\\/script") + "\n</script>");
if (/<script src=|<link rel="(?:manifest|stylesheet)"/.test(html)) throw new Error("Unbundled game asset");
const dir = path.join(root, "build");
fs.mkdirSync(dir, { recursive: true });
const output = path.join(dir, "CORE-First-Rescue-" + build + ".html");
fs.writeFileSync(output, html);
console.log(output);
