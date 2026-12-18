"use strict";
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const { Window } = require("happy-dom");

// Use real Leaflet projection, max bounds, zoom limits and move events.
// Only layout and animation frames are simulated. No tile service is used.
const win = new Window();
// Enable the browser transform support that Leaflet uses for fractional zoom.
win.WebKitCSSMatrix = class { m11 = 1; };
global.window = win;
global.document = win.document;
after(() => win.happyDOM.close());
const L = require("leaflet");
const source = fs.readFileSync(path.resolve(__dirname, "../src/main/webapp/common/lib/topologyViewport.ts"), "utf8");
const api = {};
new Function("exports", ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText)(api);

const sites = [[40.71, -74.01], [37.77, -122.42], [29.76, -95.37]];

function setup(t, { automatic = true, coords = sites } = {}) {
  const root = document.createElement("div");
  document.body.appendChild(root);
  let width = 627;
  let height = 389;
  Object.defineProperties(root, {
    clientWidth: { get: () => width },
    clientHeight: { get: () => height },
  });
  const map = L.map(root, {
    center: [37.5, -98.5], zoom: 4, minZoom: 3, maxZoom: 11,
    zoomSnap: automatic ? 0.25 : 1,
    maxBounds: [[21.88, -130.8], [52.62, -61.2]],
    trackResize: false, zoomControl: false, attributionControl: false, zoomAnimation: false,
  });
  const queue = new Map();
  let id = 0;
  let observe;
  win.requestAnimationFrame = cb => { queue.set(++id, cb); return id; };
  win.cancelAnimationFrame = job => queue.delete(job);
  global.ResizeObserver = class {
    constructor(cb) { observe = cb; }
    observe(elem) { assert.equal(elem, root); }
    disconnect() { observe = null; }
  };
  const stop = api.observeTopologyViewport(map, 3, automatic ? L.latLngBounds(coords) : undefined);
  const resize = (x, y) => { width = x; height = y; observe?.(); };
  const flush = () => {
    const jobs = Array.from(queue.values());
    queue.clear();
    for (const job of jobs) job();
  };
  t.after(() => { stop(); map.remove(); root.remove(); });
  return { map, resize, flush, stop, queue };
}

test("auto-fit keeps all site labels in the panel when opening, widening or closing Ask AI", t => {
  const { map, resize, flush } = setup(t);
  for (const [w, h] of [[627,389], [500,389], [387,333], [289,306], [260,300], [415,328], [627,389]]) {
    resize(w, h);
    flush();
    for (const site of sites) {
      const { x, y } = map.latLngToContainerPoint(site);
      assert.ok(x >= 53 && x <= w - 53 && y >= 25 && y <= h - 57,
        `${w}x${h} at zoom ${map.getZoom()} clips ${site} at ${x},${y}`);
    }
    if (w === 289) assert.ok(map.getMinZoom() < 3);
  }
  assert.equal(map.getMinZoom(), 3);
  assert.ok(map.getZoom() >= 3);
});

test("the right split leaves room for site labels between the stacking threshold and full width", t => {
  const { map, resize, flush } = setup(t);
  assert.equal(api.maxMetricsShare(0), 80);
  assert.equal(api.maxMetricsShare(400), 35);
  assert.equal(api.maxMetricsShare(2200), 80);
  for (const width of [937, 952, 1037, 1100, 1347, 1660, 2067, 2200]) {
    for (const preferred of [35, 66.67, 80]) {
      const share = Math.min(preferred, api.maxMetricsShare(width));
      // Allow for gutters, the resize handle and the map card borders.
      const w = Math.floor(width * (1 - share / 100)) - 57;
      resize(w, 266);
      flush();
      const markers = sites.map(site => map.latLngToContainerPoint(site));
      for (const marker of markers) {
        assert.ok(marker.x >= 53 && marker.x <= w - 53, `label cut off at ${w}`);
        assert.ok(marker.y >= 25 && marker.y <= 266 - 57, `label cut off at ${w}`);
        for (const other of markers) {
          if (other === marker) continue;
          // A 106px name sits 41px below its marker. The next 46px
          // beacon must clear the text even at the narrowest split.
          assert.ok(Math.abs(other.x - marker.x) > 76 || Math.abs(other.y - marker.y - 41) > 34,
            `marker overlaps label at ${w}x266 (${map.getZoom()})`);
        }
      }
    }
  }
});

test("automatic resizing leaves a manually zoomed and panned view alone", t => {
  const { map, resize, flush } = setup(t);
  flush();
  map.setZoom(6, { animate: false });
  map.panBy([45, 22], { animate: false });
  const before = map.getCenter();
  resize(289, 306);
  flush();
  assert.equal(map.getZoom(), 6);
  assert.ok(map.project(before).distanceTo(map.project(map.getCenter())) <= 1);
});

test("a saved custom view stays centered and is never auto-fitted", t => {
  const { map, resize, flush } = setup(t, { automatic: false });
  const initial = map.getCenter();
  flush();
  resize(300, 310);
  flush();
  assert.equal(map.getZoom(), 4);
  assert.equal(map.getMinZoom(), 3);
  const offset = map.project(initial).subtract(map.project(map.getCenter()));
  assert.ok(Math.abs(offset.x) <= 1 && Math.abs(offset.y) <= 1, String(offset));
});

test("hidden panels, repeated resize notifications and cleanup never trigger stray fits", t => {
  const { map, resize, flush, stop, queue } = setup(t, { coords: [sites[0]] });
  resize(0, 0);
  flush();
  assert.equal(map.getZoom(), 4);
  resize(270, 270);
  resize(320, 320);
  assert.equal(queue.size, 1);
  flush();
  assert.equal(map.getZoom(), 9);
  assert.equal(map.getSize().x, 320);
  resize(540, 290);
  stop();
  assert.equal(queue.size, 0);
  resize(610, 290);
  flush();
  assert.equal(map.getSize().x, 320);
});
