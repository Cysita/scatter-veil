// Rebuild only the marked section of index.html. All other HTML is hand-editable.
import {readFile, writeFile} from "node:fs/promises";
import assert from "node:assert/strict";
import * as Plot from "@observablehq/plot";
import {parseHTML} from "linkedom";

const read = file => readFile(new URL(file, import.meta.url), "utf8");
const palette = {Shade: "#2356cb", Cloud: "#098777", Sun: "#f6872e"};

// This fixed fixture has four unquoted fields per line. No CSV parser ships to browsers.
const [header, ...lines] = (await read("readings.csv")).trim().split(/\r?\n/);
assert.equal(header, "minute,temperature,condition,klx");
const rows = lines.map(line => {
  const fields = line.split(",");
  assert.equal(fields.length, 4);
  const [x, y, condition, klx] = fields;
  assert.ok([x, y, klx].every(s => s.trim() && Number.isFinite(+s)));
  assert.ok(Object.hasOwn(palette, condition));
  return {x: +x, y: +y, condition, klx: +klx};
});

// Keep the worked example, its text and its row numbers in sync.
const matches = (x, y) => rows.flatMap((d, i) => d.x === x && d.y === y ? [i + 1] : []);
assert.deepEqual(matches(15, 22), [11, 12, 13, 14]);
assert.deepEqual(rows[11], rows[12]);
assert.deepEqual(rows.slice(10, 14).map(d => d.condition), ["Shade", "Cloud", "Cloud", "Sun"]);
assert.deepEqual(matches(17, 22), [15]);
assert.deepEqual(matches(15, 20), [16]);
assert.equal(new Set(rows.map(({x, y}) => [x, y].join(","))).size, rows.length - 3);

const {document} = parseHTML("<!doctype html><html><body></body></html>");
const svg = Plot.plot({
  document, className: "readings", width: 580, height: 286,
  marginTop: 24, marginRight: 22, marginBottom: 40, marginLeft: 44,
  x: {domain: [0, 30], ticks: [0, 5, 10, 15, 20, 25, 30], grid: true, label: null, tickSize: 0, tickPadding: 11},
  y: {domain: [18, 26], ticks: [18, 20, 22, 24, 26], grid: true, label: null, tickSize: 0, tickPadding: 11},
  marks: [
    Plot.dot(rows, {
      x: "x", y: "y", r: 8, fill: d => palette[d.condition],
      ariaLabel: (_, i) => "Row " + (i + 1)
    })
  ]
});

// Retain Plot's actual circles and annotate each with its immutable source data.
svg.setAttribute("aria-hidden", "true"); // the focusable parent announces the selection
const dots = [...svg.querySelectorAll('g[aria-label="dot"] circle')];
assert.equal(dots.length, rows.length);
dots.forEach((dot, i) => {
  assert.equal(dot.getAttribute("aria-label"), "Row " + (i + 1));
  dot.setAttribute("data-row", i + 1);
  for (const [key, value] of Object.entries(rows[i])) dot.setAttribute("data-" + key, value);
});

const notices = await Promise.all(["@observablehq/plot", "linkedom"].map(async name => {
  const dir = "./node_modules/" + name + "/";
  const {version, license} = JSON.parse(await read(dir + "package.json"));
  return name + " " + version + " (" + license + ")\n" + (await read(dir + "LICENSE")).trim();
}));
const generated = [
  "<!-- plot:start -->", "<!-- Generated with\n" + notices.join("\n\n") + "\n-->",
  svg.outerHTML.replaceAll("<g ", "\n<g ").replaceAll("<circle ", "\n<circle "),
  "<!-- plot:end -->"
].join("\n");

const template = await read("index.html");
const region = /<!-- plot:start -->[\s\S]*?<!-- plot:end -->/g;
assert.equal(template.match(region)?.length, 1);
await writeFile(new URL("index.html", import.meta.url), template.replace(region, () => generated));
console.log("Rendered " + dots.length + " Plot.dot marks in index.html.");
