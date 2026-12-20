// Extracts the outlines of the letters used by the 3D intro (Inter Tight ExtraBold Italic)
// into src/data/glyphs.json, so the browser can extrude them with Three.js without a font loader.
import fs from "node:fs";
import opentype from "opentype.js";

const file = "node_modules/@fontsource/inter-tight/files/inter-tight-latin-800-italic.woff";
const font = opentype.parse(fs.readFileSync(file).buffer);
const chars = "IEVTS";
const r = (n) => Math.round(n);
const out = { unitsPerEm: font.unitsPerEm, glyphs: {} };
for (const ch of chars) {
  const g = font.charToGlyph(ch);
  const cmds = g.path.commands.map((c) => {
    switch (c.type) {
      case "M": case "L": return [c.type, r(c.x), r(c.y)];
      case "Q": return ["Q", r(c.x1), r(c.y1), r(c.x), r(c.y)];
      case "C": return ["C", r(c.x1), r(c.y1), r(c.x2), r(c.y2), r(c.x), r(c.y)];
      default: return ["Z"];
    }
  });
  out.glyphs[ch] = { adv: r(g.advanceWidth), cmds };
}
fs.writeFileSync("src/data/glyphs.json", JSON.stringify(out));
console.log("wrote", Object.keys(out.glyphs).join(""), fs.statSync("src/data/glyphs.json").size, "bytes");
