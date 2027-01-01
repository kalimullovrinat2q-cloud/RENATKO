// Runs source/tweaks/StatusBarSizer/tweak.js against a fake jinsb + SpringBoard status bar hierarchy.
//   node --test

import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tweakDir = path.join(root, "source", "tweaks", "StatusBarSizer");
const pkg = JSON.parse(fs.readFileSync(path.join(tweakDir, "package.json"), "utf8"));
const script = fs.readFileSync(path.join(tweakDir, "tweak.js"), "utf8");

const IDENTITY = [1, 0, 0, 1, 0, 0];

class FakeLayer {
  constructor(view) { this.view = view; }
  respondsToSelector_(sel) { return sel === "animationKeys"; }
  animationKeys() { return this.view.animations.slice(); }
}

class FakeView {
  constructor(env, className, options = {}) {
    this.env = env;
    this.id = env.nextId++;
    this.className = className;
    this.parent = null;
    this.children = [];
    this.transformValue = IDENTITY.slice();
    this.transformSets = 0;
    this.animations = [];
    this.textValue = options.text ?? null;
    this.identifier = options.identifier ?? null;
    this.label = options.label ?? null;
    this.boundsValue = options.bounds ?? [0, 0, 0, 0];
    this.frameValue = options.frame ?? [0, 0, this.boundsValue[2], this.boundsValue[3]];
    this.rootVC = options.rootViewController ?? null;
    this.modeValue = options.mode ?? null;
    this.levelValue = options.level ?? 0;
  }
  add(child) {
    child.parent = this;
    this.children.push(child);
    return child;
  }
  detach(child) {
    this.children = this.children.filter((c) => c !== child);
    if (child.parent === this) child.parent = null;
  }
  // the jinsb proxy surface the tweak uses
  class() { return this.className; }
  hash() { return this.id; }
  superview() { return this.parent; }
  window() {
    let top = this;
    while (top.parent) top = top.parent;
    return this.env.roots.includes(top) ? top : null;
  }
  subviews() { return this.children.slice(); }
  transform() { return this.transformValue.slice(); }
  setTransform_(t) { this.transformValue = Array.from(t); this.transformSets++; }
  layer() { return new FakeLayer(this); }
  bounds() { return this.boundsValue.slice(); }
  frame() { return this.frameValue.slice(); }
  rootViewController() { return this.rootVC; }
  mode() { return this.modeValue; }
  windowLevel() { return this.levelValue; }
  respondsToSelector_(sel) {
    if (sel === "text") return this.textValue !== null;
    if (sel === "rootViewController") return this.rootVC !== null;
    if (sel === "mode") return this.modeValue !== null;
    return sel === "accessibilityIdentifier" || sel === "accessibilityLabel" || sel === "layer"
      || sel === "bounds" || sel === "frame" || sel === "window" || sel === "windowLevel";
  }
  text() { return this.textValue; }
  accessibilityIdentifier() { return this.identifier; }
  accessibilityLabel() { return this.label; }
}

class FakeViewController {
  constructor(className, parent = null) {
    this.className = className;
    this.parent = parent;
  }
  class() { return this.className; }
  respondsToSelector_(sel) { return sel === "parentViewController"; }
  parentViewController() { return this.parent; }
}

// CGAffineTransformConcat(a, b) = a * b
function concat(a, b) {
  return [
    a[0] * b[0] + a[1] * b[2],
    a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2],
    a[2] * b[1] + a[3] * b[3],
    a[4] * b[0] + a[5] * b[2] + b[4],
    a[4] * b[1] + a[5] * b[3] + b[5],
  ];
}

class FakeIdentifier {
  constructor(text) { this.text = text; }
  stringRepresentation() { return this.text; }
  description() { return `<STUIStatusBarIdentifier: ${this.text}>`; }
  respondsToSelector_(sel) { return sel === "stringRepresentation" || sel === "description"; }
}

// STUIStatusBarRegion: the display item knows the region it is laid out in ("leading", "trailing", ...).
class FakeRegion {
  constructor(name, bar = null) { this.name = name; this.bar = bar; }
  identifier() { return this.name; }
  description() { return `<STUIStatusBarRegion: ${this.name}>`; }
  statusBar() { return this.bar; }
  respondsToSelector_(sel) { return sel === "identifier" || sel === "description" || sel === "statusBar"; }
}

// STUIStatusBarDisplayItem: computes the view's transform, like SystemStatusUI does:
// view.transform = dynamicScale * viewTransform * transform (or dynamicHiding while hidden).
// viewTransform is SpringBoard's own state: the tweak must not write it, it composes onto view.transform.
class FakeDisplayItem {
  constructor(env, options = {}) {
    this.env = env;
    this.id = env.nextId++;
    this.className = "STUIStatusBarDisplayItem";
    this.identifierText = options.identifier ?? "";
    this.regionValue = options.region ? new FakeRegion(options.region, options.bar ?? null) : null;
    this.viewValue = options.view ?? null;
    this.makeView = options.makeView ?? null;
    this.container = options.container ?? null;
    this.viewTransformValue = IDENTITY.slice();
    this.transformValue = IDENTITY.slice();
    this.dynamicScaleValue = IDENTITY.slice();
    this.dynamicHidingValue = IDENTITY.slice();
    this.hidden = false;
    this.viewTransformSets = 0;
    this.computes = 0;
    this.viewCalls = 0;
  }
  hash() { return this.id; }
  identifier() { return new FakeIdentifier(this.identifierText); }
  region() { return this.regionValue; }
  containerView() { return this.container; }
  view() {
    this.viewCalls++;
    if (!this.viewValue && this.makeView) {
      this.viewValue = this.makeView();
      this._updateComputedTransform();
    }
    return this.viewValue;
  }
  viewTransform() { return this.viewTransformValue.slice(); }
  transform() { return this.transformValue.slice(); }
  dynamicallyHidden() { return this.hidden; }
  setDynamicallyHidden_(hidden) {
    const apply = (value) => { this.hidden = !!value; };
    const fn = this.env.hookFor("STUIStatusBarDisplayItem", "setDynamicallyHidden:");
    if (fn) fn(this, apply, !!hidden);
    else apply(!!hidden);
  }
  valueForKey_(key) {
    if (key === "_view") return this.viewValue;
    throw new Error("no key " + key);
  }
  setViewTransform_(t) { this.viewTransformValue = Array.from(t); this.viewTransformSets++; this._updateComputedTransform(); }
  setTransform_(t) { this.transformValue = Array.from(t); this._updateComputedTransform(); }
  setDynamicScaleTransform_(t) { this.dynamicScaleValue = Array.from(t); this._updateComputedTransform(); }
  setDynamicHidingTransform_(t) { this.dynamicHidingValue = Array.from(t); this._updateComputedTransform(); }
  _updateComputedTransform() {
    const orig = () => this.applyComputedTransform();
    const fn = this.env.hookFor("STUIStatusBarDisplayItem", "_updateComputedTransform");
    if (fn) fn(this, orig);
    else orig();
  }
  applyComputedTransform() {
    this.computes++;
    if (!this.viewValue) return;
    if (this.hidden) {
      this.viewValue.transformValue = this.dynamicHidingValue.slice();
      return;
    }
    this.viewValue.transformValue = concat(this.dynamicScaleValue, concat(this.viewTransformValue, this.transformValue));
  }
  respondsToSelector_(sel) {
    if (sel === "region") return this.regionValue !== null;
    return sel === "identifier" || sel === "containerView" || sel === "view" || sel === "viewTransform" || sel === "setViewTransform:"
      || sel === "transform" || sel === "dynamicallyHidden" || sel === "valueForKey:";
  }
}

class FakeEnv {
  constructor() {
    this.prefs = {};
    for (const row of pkg.prefs) if (row.key) this.prefs[row.key] = row.default;
    this.roots = [];
    this.hooks = [];
    this.prefHandlers = [];
    this.switchHandlers = [];
    this.timers = [];
    this.now = 0;
    this.logs = [];
    this.origCalls = [];
    this.nextId = 1;
    this.methods = {
      STUIStatusBar: ["layoutSubviews", "didMoveToWindow", "setMode:"],
      STUIStatusBarForegroundView: ["layoutSubviews", "didMoveToWindow"],
      STUIStatusBarStringView: ["setText:", "setAttributedText:", "applyStyleAttributes:"],
      STUIStatusBarDisplayItem: ["_updateComputedTransform", "setDynamicallyHidden:"],
    };
  }
  view(className, options) { return new FakeView(this, className, options); }
  displayItem(options) { return new FakeDisplayItem(this, options); }
  viewsOf(name) {
    const out = [];
    const walk = (v) => {
      if (v.className === name) out.push(v);
      for (const child of v.children) walk(child);
    };
    for (const root of this.roots) walk(root);
    return out;
  }
  hook(cls, sel, fn) {
    if (!(this.methods[cls] ?? []).includes(sel)) return false;
    this.hooks.push({ cls, sel, fn });
    return true;
  }
  after(seconds, fn) { this.timers.push({ at: this.now + Math.max(20, seconds * 1000), fn, every: 0 }); }
  every(seconds, fn) { this.timers.push({ at: this.now + seconds * 1000, fn, every: seconds * 1000 }); }
  setPref(key, value) {
    this.prefs[key] = value;
    for (const fn of this.prefHandlers) fn();
  }
  setSwitch(on) { for (const fn of this.switchHandlers) fn(on); }
  advance(ms) {
    const target = this.now + ms;
    for (let guard = 0; guard < 5000; guard++) {
      let next = null;
      for (const t of this.timers) if (t.at <= target && (!next || t.at < next.at)) next = t;
      if (!next) break;
      this.now = next.at;
      if (next.every) next.at += next.every;
      else this.timers = this.timers.filter((t) => t !== next);
      next.fn();
    }
    this.now = target;
  }
  hookFor(cls, sel) {
    for (let i = this.hooks.length - 1; i >= 0; i--) if (this.hooks[i].cls === cls && this.hooks[i].sel === sel) return this.hooks[i].fn;
    return null;
  }
  invokeHook(cls, sel, self, orig, ...args) {
    let called = false;
    for (const h of this.hooks) {
      if (h.cls !== cls || h.sel !== sel) continue;
      called = true;
      h.fn(self, orig, ...args);
    }
    return called;
  }
  callHook(cls, sel) {
    return this.invokeHook(cls, sel, null, () => { this.origCalls.push(`${cls} ${sel}`); });
  }
  run() {
    const context = vm.createContext({
      views: (name) => this.viewsOf(name),
      hook: (cls, sel, fn) => this.hook(cls, sel, fn),
      after: (seconds, fn) => this.after(seconds, fn),
      every: (seconds, fn) => this.every(seconds, fn),
      pref: (key) => this.prefs[key],
      setPref: (key, value) => this.setPref(key, value),
      onPrefs: (fn) => this.prefHandlers.push(fn),
      onSwitch: (fn) => this.switchHandlers.push(fn),
      whenGone: () => {},
      log: (...args) => this.logs.push(args.join(" ")),
      post: () => {},
      traffic: () => [0, 0],
      device: { model: "iPhone19,4", system: "27.1", width: 402, height: 874, scale: 3, duo: true },
    });
    vm.runInContext(script, context, { filename: "tweak.js" });
    return this;
  }
}

function classicScene(env) {
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const clock = fg.add(env.view("STUIStatusBarStringView", { text: "19:43" }));
  const carrier = fg.add(env.view("STUIStatusBarStringView", { text: "MTS" }));
  const cellular = fg.add(env.view("STUIStatusBarCellularSignalView"));
  const cellInner = cellular.add(env.view("STUIStatusBarSignalView"));
  const wifi = fg.add(env.view("STUIStatusBarWifiView"));
  const wifiInner = wifi.add(env.view("STUIStatusBarSignalView"));
  const battery = fg.add(env.view("STUIStatusBarBatteryView"));
  const percent = battery.add(env.view("STUIStatusBarBatteryPercentView", { text: "87%" }));
  env.roots.push(win);
  return { win, bar, fg, clock, carrier, cellular, cellInner, wifi, wifiInner, battery, percent };
}

function rounded(t) { return Array.from(t, (n) => Math.round(n * 1000) / 1000); }
function assertTransform(view, scale, x, y, message) {
  assert.deepEqual(rounded(view.transformValue), rounded([scale, 0, 0, scale, x, y]), message ?? "transform");
}
function assertIdentity(view, message) {
  assert.deepEqual(rounded(view.transformValue), IDENTITY, message ?? "identity");
}
function assertViewTransform(item, scale, x, y, message) {
  assert.deepEqual(rounded(item.viewTransformValue), rounded([scale, 0, 0, scale, x, y]), message ?? "display item viewTransform");
}

// iOS 27 status bar as SystemStatusUI builds it: the views are owned by STUIStatusBarDisplayItem objects,
// and the silent-mode bell is a plain STUIStatusBarImageView (no hint in its class name).
function displayScene(env) {
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const clock = fg.add(env.view("STUIStatusBarStringView", { text: "6:29" }));
  const bell = fg.add(env.view("STUIStatusBarImageView"));
  const cellular = fg.add(env.view("STUIStatusBarDualCellularSignalView"));
  const network = fg.add(env.view("STUIStatusBarStringView", { text: "5G+" }));
  const battery = fg.add(env.view("STUIStatusBarStaticBatteryView"));
  const percent = fg.add(env.view("STUIStatusBarStringView", { text: "55%" }));
  env.roots.push(win);
  const items = {
    clock: env.displayItem({ identifier: "STUIStatusBarTimeItem/time.time", view: clock, container: fg }),
    bell: env.displayItem({ identifier: "STUIStatusBarIndicatorQuietModeItem/quietMode.quietMode", view: bell, container: fg }),
    cellular: env.displayItem({ identifier: "STUIStatusBarCellularItem/signalStrength.signalStrength", view: cellular, container: fg }),
    network: env.displayItem({ identifier: "STUIStatusBarCellularItem/type.type", view: network, container: fg }),
    battery: env.displayItem({ identifier: "STUIStatusBarBatteryItem/staticIcon.staticIcon", view: battery, container: fg }),
    percent: env.displayItem({ identifier: "STUIStatusBarBatteryItem/percent.percent", view: percent, container: fg }),
  };
  for (const key of Object.keys(items)) items[key]._updateComputedTransform();
  return { win, bar, fg, clock, bell, cellular, network, battery, percent, items };
}

// The site's "Like 18 Pro Max" preset: sizes only, no offsets — the clock and the icons next to it keep the
// positions iOS gives them.
function applyPreset(env) {
  env.setPref("clockSize", 105);
  env.setPref("clockX", 0);
  env.setPref("clockY", 0);
  env.setPref("batterySize", 110);
  env.setPref("batteryX", 0);
  env.setPref("batteryY", 0);
  env.setPref("wifiSize", 105);
  env.setPref("wifiX", 0);
  env.setPref("wifiY", 0);
  env.setPref("cellularSize", 105);
  env.setPref("cellularX", 0);
  env.setPref("cellularY", 0);
}

function applyOffsets(env) {
  env.setPref("clockX", -10);
  env.setPref("batteryX", 10);
  env.setPref("wifiX", 10);
  env.setPref("cellularX", 10);
}

test("classic status bar: size and offsets reach the four elements only", () => {
  const env = new FakeEnv().run();
  const scene = classicScene(env);
  // discover() ran before the scene existed; the 12 s timer picks it up
  env.advance(12000);
  assert.match(env.logs.join("\n"), /targets: clock 1, battery 1, wifi 1, cellular 1/);
  for (const v of [scene.clock, scene.battery, scene.wifi, scene.cellular]) assertIdentity(v);

  env.setPref("clockSize", 150);
  env.setPref("clockX", -8);
  env.setPref("clockY", 4);
  env.setPref("batterySize", 80);
  env.setPref("batteryX", 6);
  env.setPref("batteryY", -2);
  env.setPref("wifiSize", 120);
  env.setPref("wifiX", -3);
  env.setPref("wifiY", 1);
  env.setPref("cellularSize", 90);
  env.setPref("cellularX", 2);
  env.setPref("cellularY", 5);

  assertTransform(scene.clock, 1.5, -8, 4);
  assertTransform(scene.battery, 0.8, 6, -2);
  assertTransform(scene.wifi, 1.2, -3, 1);
  assertTransform(scene.cellular, 0.9, 2, 5);
  assertIdentity(scene.cellInner, "the signal bars inside the cellular view must not be scaled twice");
  assertIdentity(scene.wifiInner, "the signal view inside Wi-Fi must not be scaled twice");
  assertIdentity(scene.percent, "the battery percent label is part of the battery view");
  assertIdentity(scene.carrier, "the carrier name is not a clock");
});

test("clock is recognised by its text, not by class alone", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  const fg = win.add(env.view("STUIStatusBarForegroundView"));
  const good = ["9:41", "5:48 PM", "17.48", "19:43\nMon 28/12/2026", "7.40.55 PM"].map((text) => fg.add(env.view("STUIStatusBarStringView", { text })));
  const bad = ["87%", "MTS", "1.25 MB/s", "1.25 MB", "Wi-Fi"].map((text) => fg.add(env.view("STUIStatusBarStringView", { text })));
  env.roots.push(win);
  env.advance(2500);
  env.setPref("clockSize", 120);
  env.setPref("clockX", 5);
  env.setPref("clockY", -2);
  for (const v of good) assertTransform(v, 1.2, 5, -2, `clock text ${JSON.stringify(v.textValue)}`);
  for (const v of bad) assertIdentity(v, `not a clock: ${JSON.stringify(v.textValue)}`);
});

test("switch off puts everything back, switch on applies again", () => {
  const env = new FakeEnv().run();
  const scene = classicScene(env);
  env.advance(2500);
  env.setPref("clockSize", 140);
  env.setPref("batteryX", 10);
  env.setPref("wifiSize", 70);
  env.setPref("cellularY", -6);
  env.advance(100);
  assertTransform(scene.clock, 1.4, 0, 0);
  assertTransform(scene.battery, 1, 10, 0);
  assertTransform(scene.wifi, 0.7, 0, 0);
  assertTransform(scene.cellular, 1, 0, -6);

  env.setSwitch(false);
  for (const v of [scene.clock, scene.battery, scene.wifi, scene.cellular]) assertIdentity(v, "off restores the original transform");
  const setsBefore = scene.clock.transformSets;
  env.advance(15000);
  assert.equal(scene.clock.transformSets, setsBefore, "nothing is applied while the tweak is off");

  env.setSwitch(true);
  assertTransform(scene.clock, 1.4, 0, 0);
  assertTransform(scene.battery, 1, 10, 0);
  assertTransform(scene.wifi, 0.7, 0, 0);
  assertTransform(scene.cellular, 1, 0, -6);
});

test("duo cluster: clock, battery ring and indicator views found by accessibility hint", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  const cluster = win.add(env.view("STUIStatusBarForegroundView"));
  const bell = cluster.add(env.view("STUIStatusBarImageView"));
  const clock = cluster.add(env.view("STUIStatusBarStringView", { text: "19:43\nMon 28/12/2026" }));
  const battery = cluster.add(env.view("STUIStatusBarBatteryView"));
  const wifi = cluster.add(env.view("STUIStatusBarImageView", { identifier: "wifi.indicator", label: "Wi‑Fi" }));
  const cellular = cluster.add(env.view("STUIStatusBarImageView", { label: "Сотовые данные" }));
  env.roots.push(win);
  env.advance(2500);
  env.setPref("clockSize", 130);
  env.setPref("batterySize", 150);
  env.setPref("wifiX", -4);
  env.setPref("cellularY", 7);
  assertTransform(clock, 1.3, 0, 0);
  assertTransform(battery, 1.5, 0, 0);
  assertTransform(wifi, 1, -4, 0);
  assertTransform(cellular, 1, 0, 7);
  assertIdentity(bell, "the silent-mode indicator is not one of the four elements");
});

test("iOS 27 real bar: quiet-mode bell follows the clock, dual-SIM signal and 5G+ follow cellular", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const clock = fg.add(env.view("STUIStatusBarStringView", { text: "6:29" }));
  const bell = fg.add(env.view("STUIStatusBarQuietModeImageView"));
  const cellular = fg.add(env.view("STUIStatusBarDualCellularSignalView"));
  const cellInner = cellular.add(env.view("STUIStatusBarSignalView"));
  const network = fg.add(env.view("STUIStatusBarStringView", { text: "5G+" }));
  const battery = fg.add(env.view("STUIStatusBarStaticBatteryView"));
  const percent = battery.add(env.view("STUIStatusBarStringView", { text: "55%" }));
  env.roots.push(win);
  env.advance(2500);
  assert.match(env.logs.join("\n"), /bar views: .*STUIStatusBarDualCellularSignalView/);
  env.setPref("clockSize", 105);
  env.setPref("clockX", -10);
  env.setPref("batterySize", 110);
  env.setPref("batteryX", 10);
  env.setPref("cellularSize", 105);
  env.setPref("cellularX", 10);
  assertTransform(clock, 1.05, -10, 0);
  assertTransform(bell, 1.05, -10, 0, "the silent-mode bell stays next to the clock");
  assertTransform(cellular, 1.05, 10, 0);
  assertTransform(network, 1.05, 10, 0, "the 5G+ label moves and scales with cellular");
  assertTransform(battery, 1.1, 10, 0);
  assertIdentity(cellInner, "the signal view inside dual-SIM cellular must not be scaled twice");
  assertIdentity(percent, "the battery percent label is part of the battery view");
});

test("display items: SpringBoard's transform reset keeps size and offsets", () => {
  const env = new FakeEnv().run();
  const scene = displayScene(env);
  env.advance(12000);
  for (const v of [scene.clock, scene.bell, scene.cellular, scene.network, scene.battery, scene.percent]) assertIdentity(v);

  applyPreset(env);
  applyOffsets(env);
  assertTransform(scene.clock, 1.05, -10, 0);
  assertTransform(scene.bell, 1.05, -10, 0, "the silent-mode bell follows the clock");
  assertTransform(scene.cellular, 1.05, 10, 0);
  assertTransform(scene.network, 1.05, 10, 0, "the 5G+ label follows cellular");
  assertTransform(scene.battery, 1.1, 10, 0);
  assertTransform(scene.percent, 1.1, 10, 0, "the battery percent label moves with the battery");
  for (const key of Object.keys(scene.items)) {
    assertViewTransform(scene.items[key], 1, 0, 0, "viewTransform is SpringBoard's own state");
    assert.equal(scene.items[key].viewTransformSets, 0, "the tweak never writes viewTransform");
  }

  // -[STUIStatusBar _fixupDisplayItemAttributes]: SpringBoard resets every display item's transform to identity
  for (const key of Object.keys(scene.items)) scene.items[key].setTransform_(IDENTITY);
  assertTransform(scene.clock, 1.05, -10, 0, "the clock keeps its size after the status bar rebuild");
  assertTransform(scene.bell, 1.05, -10, 0);
  assertTransform(scene.cellular, 1.05, 10, 0);
  assertTransform(scene.network, 1.05, 10, 0);
  assertTransform(scene.battery, 1.1, 10, 0);
  assertTransform(scene.percent, 1.1, 10, 0);

  // Dynamic Island scale and hide animations: SpringBoard multiplies its own transform with ours
  scene.items.clock.setDynamicScaleTransform_([0.8, 0, 0, 0.8, 0, 0]);
  assertTransform(scene.clock, 1.05 * 0.8, -10, 0, "the animation transform is composed with ours");
  scene.items.clock.hidden = true;
  scene.items.clock.setDynamicHidingTransform_([0.5, 0, 0, 0.5, 0, 0]);
  assertTransform(scene.clock, 0.5, 0, 0, "a hidden item follows the hiding transform alone");
  scene.items.clock.hidden = false;
  scene.items.clock.setDynamicScaleTransform_(IDENTITY);
  assertTransform(scene.clock, 1.05, -10, 0, "after the animation the size and offsets are back");
  assert.ok(!/display error:/.test(env.logs.join("\n")));
});

test("display items: SpringBoard's own viewTransform animation is kept, not overwritten", () => {
  const env = new FakeEnv().run();
  const scene = displayScene(env);
  env.advance(12000);
  applyPreset(env);
  applyOffsets(env);
  // e.g. the Dynamic Island or Control Center transition animates viewTransform itself
  scene.items.clock.setViewTransform_([0.9, 0, 0, 0.9, 5, 0]);
  assertViewTransform(scene.items.clock, 0.9, 5, 0, "SpringBoard's viewTransform is not overwritten");
  assert.deepEqual(rounded(scene.clock.transformValue), rounded(concat([0.9, 0, 0, 0.9, 5, 0], [1.05, 0, 0, 1.05, -10, 0])), "our transform is composed on top of SpringBoard's");
  scene.items.clock.setViewTransform_(IDENTITY);
  assertTransform(scene.clock, 1.05, -10, 0, "after the animation the offsets are back");
});

test("display items: a status bar built after the settings are set gets them at once", () => {
  const env = new FakeEnv().run();
  applyPreset(env);
  applyOffsets(env);
  // the app's status bar appears later: new views, new display items
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const clock = fg.add(env.view("STUIStatusBarStringView", { text: "6:30" }));
  const bell = fg.add(env.view("STUIStatusBarImageView"));
  const cellular = fg.add(env.view("STUIStatusBarDualCellularSignalView"));
  const network = fg.add(env.view("STUIStatusBarStringView", { text: "5G+" }));
  const battery = fg.add(env.view("STUIStatusBarStaticBatteryView"));
  env.roots.push(win);
  const items = [
    env.displayItem({ identifier: "STUIStatusBarTimeItem/time.time", view: clock, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarIndicatorQuietModeItem/emphasizedQuietMode.emphasizedQuietMode", view: bell, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarCellularItem/signalStrength.signalStrength", view: cellular, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarCellularItem/type.type", view: network, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarBatteryItem/staticIcon.staticIcon", view: battery, container: fg }),
  ];
  // view creation calls -[STUIStatusBarDisplayItem _updateComputedTransform] for every new display item
  for (const item of items) item._updateComputedTransform();
  assertTransform(clock, 1.05, -10, 0);
  assertTransform(bell, 1.05, -10, 0);
  assertTransform(cellular, 1.05, 10, 0);
  assertTransform(network, 1.05, 10, 0);
  assertTransform(battery, 1.1, 10, 0);
  for (const item of items) {
    assert.equal(item.viewTransformSets, 0, "the tweak leaves viewTransform alone");
    assertViewTransform(item, 1, 0, 0);
  }
});

test("display items: switch off clears the transform, switch on applies it again", () => {
  const env = new FakeEnv().run();
  const scene = displayScene(env);
  env.advance(12000);
  applyPreset(env);
  applyOffsets(env);
  assertTransform(scene.clock, 1.05, -10, 0);
  assertTransform(scene.bell, 1.05, -10, 0);
  assertTransform(scene.battery, 1.1, 10, 0);

  env.setSwitch(false);
  for (const key of Object.keys(scene.items)) {
    assertIdentity(scene.items[key].viewValue, "off restores the original view transform");
    assertViewTransform(scene.items[key], 1, 0, 0, "viewTransform stays SpringBoard's");
  }
  env.advance(15000);
  for (const key of Object.keys(scene.items)) assertIdentity(scene.items[key].viewValue, "nothing is applied while the tweak is off");

  env.setSwitch(true);
  assertTransform(scene.clock, 1.05, -10, 0);
  assertTransform(scene.bell, 1.05, -10, 0);
  assertTransform(scene.cellular, 1.05, 10, 0);
  assertTransform(scene.network, 1.05, 10, 0);
  assertTransform(scene.battery, 1.1, 10, 0);
  assertTransform(scene.percent, 1.1, 10, 0);
});

test("display items: the identifier names the element; inactive and unrelated items are left alone", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  // plain image views: only the display item identifier knows what they are
  const bell = fg.add(env.view("STUIStatusBarImageView"));
  const wifi = fg.add(env.view("STUIStatusBarImageView"));
  const location = fg.add(env.view("STUIStatusBarImageView"));
  const cellular = fg.add(env.view("STUIStatusBarCellularSignalView"));
  env.roots.push(win);
  const bellItem = env.displayItem({ identifier: "STUIStatusBarIndicatorQuietModeItem/quietMode.quietMode", view: bell, container: fg });
  const wifiItem = env.displayItem({ identifier: "STUIStatusBarWifiItem/icon.icon", view: wifi, container: fg });
  const locationItem = env.displayItem({ identifier: "STUIStatusBarLocationItem/location.location", view: location, container: fg });
  // an item of another bar that is not on screen yet: no container view, no view
  const offscreen = env.displayItem({ identifier: "STUIStatusBarTimeItem/time.time" });
  // an item without a useful identifier: the view class still decides
  const cellularItem = env.displayItem({ identifier: "", view: cellular, container: fg });
  for (const item of [bellItem, wifiItem, locationItem, offscreen, cellularItem]) item._updateComputedTransform();
  assert.equal(offscreen.viewCalls, 0, "the view of an inactive display item is never asked for");

  applyPreset(env);
  applyOffsets(env);
  assertTransform(bell, 1.05, -10, 0, "quiet-mode bell is the clock");
  assertTransform(wifi, 1.05, 10, 0, "wifi item by identifier");
  assertTransform(cellular, 1.05, 10, 0, "cellular item by view class");
  assertIdentity(location, "the location indicator item here is not one of the four elements");
  for (const item of [bellItem, wifiItem, locationItem, offscreen, cellularItem]) assertViewTransform(item, 1, 0, 0);
  assert.equal(offscreen.viewCalls, 0, "the view of an inactive display item is never asked for");
  assert.ok(!/display error:/.test(env.logs.join("\n")));
});

test("display items: a view created lazily inside the hook is registered once", () => {
  const env = new FakeEnv().run();
  applyPreset(env);
  applyOffsets(env);
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const battery = fg.add(env.view("STUIStatusBarStaticBatteryView"));
  env.roots.push(win);
  // no identifier: the element is only known once the view getter has created the view (as SystemStatusUI does)
  const item = env.displayItem({ container: fg, makeView: () => battery });
  item.view();
  assertTransform(battery, 1.1, 10, 0);
  assert.equal(item.viewTransformSets, 0, "viewTransform is left to SpringBoard");
  item.setTransform_(IDENTITY);
  assertTransform(battery, 1.1, 10, 0, "the lazy view keeps its size after a reset");
  assert.ok(!/display error:/.test(env.logs.join("\n")));
});

test("display items: neutral defaults do not touch viewTransform or the view", () => {
  const env = new FakeEnv().run();
  const scene = displayScene(env);
  env.advance(15000);
  for (const key of Object.keys(scene.items)) {
    const item = scene.items[key];
    assertViewTransform(item, 1, 0, 0, "defaults leave viewTransform identity");
    assert.equal(item.viewTransformSets, 0, "defaults never write viewTransform");
    assertIdentity(item.viewValue);
  }
  for (const v of [scene.clock, scene.bell, scene.cellular, scene.network, scene.battery, scene.percent]) assert.equal(v.transformSets, 0);
});

test("display items: the tick puts the transform back after SpringBoard overwrites the view directly", () => {
  const env = new FakeEnv().run();
  const scene = displayScene(env);
  env.advance(12000);
  applyPreset(env);
  applyOffsets(env);
  assertTransform(scene.clock, 1.05, -10, 0);

  // SpringBoard sets the view's transform itself, without going through the display item
  scene.clock.transformValue = [0.5, 0, 0, 0.5, 0, 0];
  env.advance(1000);
  assert.deepEqual(rounded(scene.clock.transformValue), rounded(concat([0.5, 0, 0, 0.5, 0, 0], [1.05, 0, 0, 1.05, -10, 0])), "our transform is composed onto SpringBoard's");

  // while a UIView animation is in flight the tick leaves the view alone
  scene.clock.transformValue = [0.7, 0, 0, 0.7, 0, 0];
  scene.clock.animations = ["transform"];
  env.advance(1000);
  assert.deepEqual(rounded(scene.clock.transformValue), [0.7, 0, 0, 0.7, 0, 0], "an animation in flight owns the view");
  // a fade (opacity) does not own the transform: the size comes back while it runs
  scene.clock.animations = ["opacity"];
  env.advance(300);
  assert.deepEqual(rounded(scene.clock.transformValue), rounded(concat([0.7, 0, 0, 0.7, 0, 0], [1.05, 0, 0, 1.05, -10, 0])), "a fade animation does not delay the restore");
  scene.clock.animations = [];
  env.advance(300);
  assert.deepEqual(rounded(scene.clock.transformValue), rounded(concat([0.7, 0, 0, 0.7, 0, 0], [1.05, 0, 0, 1.05, -10, 0])), "after the animation the size and offsets stay");
});

test("overlay status bars (Control Center, Cover Sheet) get the size but keep their own positions", () => {
  const env = new FakeEnv().run();
  const win = env.view("SBCoverSheetWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const clock = fg.add(env.view("STUIStatusBarStringView", { text: "6:29" }));
  const battery = fg.add(env.view("STUIStatusBarStaticBatteryView"));
  env.roots.push(win);
  const items = [
    env.displayItem({ identifier: "STUIStatusBarTimeItem/time.time", view: clock, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarBatteryItem/staticIcon.staticIcon", view: battery, container: fg }),
  ];
  for (const item of items) item._updateComputedTransform();
  env.advance(12000);
  applyPreset(env);
  applyOffsets(env);
  assertTransform(clock, 1.05, 0, 0, "the Cover Sheet clock gets the clock size, not the offset");
  assertTransform(battery, 1.1, 0, 0, "the Cover Sheet battery gets the battery size, not the offset");
  for (const item of items) assertViewTransform(item, 1, 0, 0);
  assert.match(env.logs.join("\n"), /overlay clock/);
  assert.match(env.logs.join("\n"), /overlay: STUIStatusBarTimeItem\/time\.time \| SBCoverSheetWindow/);
});

test("Focus, Do Not Disturb, sleep and silent indicators follow the clock", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const clock = fg.add(env.view("STUIStatusBarStringView", { text: "6:29" }));
  const quiet = fg.add(env.view("STUIStatusBarImageView"));
  const silence = fg.add(env.view("STUIStatusBarImageView"));
  const focus = fg.add(env.view("STUIStatusBarImageView"));
  const sleep = fg.add(env.view("STUIStatusBarImageView"));
  const alarm = fg.add(env.view("STUIStatusBarImageView"));
  const hint = fg.add(env.view("STUIStatusBarImageView", { label: "Не беспокоить" }));
  env.roots.push(win);
  const items = [
    env.displayItem({ identifier: "STUIStatusBarTimeItem/time.time", view: clock, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarIndicatorQuietModeItem/quietMode.quietMode", view: quiet, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarIndicatorRingerSilenceItem/ringerSilence.ringerSilence", view: silence, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarIndicatorFocusItem/focus.focus", view: focus, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarIndicatorFocusSleepItem/sleep.sleep", view: sleep, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarIndicatorAlarmItem/alarm.alarm", view: alarm, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarIndicatorDNDItem/dnd.dnd", view: hint, container: fg }),
  ];
  for (const item of items) item._updateComputedTransform();
  env.advance(12000);
  applyPreset(env);
  applyOffsets(env);
  for (const v of [clock, quiet, silence, focus, sleep, alarm, hint]) assertTransform(v, 1.05, -10, 0, "mode indicators travel with the clock");
});

test("clock with a silent-mode attachment is still a clock", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  const fg = win.add(env.view("STUIStatusBarForegroundView"));
  const clock = fg.add(env.view("STUIStatusBarStringView", { text: "6:29\uFFFC" }));
  env.roots.push(win);
  env.advance(2500);
  env.setPref("clockSize", 105);
  env.setPref("clockX", -10);
  assertTransform(clock, 1.05, -10, 0);
});

test("fallback: views outside the status bar tree are found by class name", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  const clock = win.add(env.view("STUIStatusBarStringView", { text: "9:41" }));
  const battery = win.add(env.view("STUIStatusBarStaticBatteryView"));
  const wifi = win.add(env.view("STUIStatusBarWifiSignalIconView"));
  const cellular = win.add(env.view("STUIStatusBarCellularSignalView"));
  env.roots.push(win);
  env.advance(2500);
  env.setPref("clockSize", 110);
  env.setPref("batterySize", 90);
  env.setPref("wifiY", 3);
  env.setPref("cellularX", -5);
  assertTransform(clock, 1.1, 0, 0);
  assertTransform(battery, 0.9, 0, 0);
  assertTransform(wifi, 1, 0, 3);
  assertTransform(cellular, 1, -5, 0);
});

test("iOS 27 classes: StaticBatteryView and WifiSignalIconView are recognised, inner views are not scaled twice", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const clock = fg.add(env.view("STUIStatusBarStringView", { text: "9:41" }));
  const cellular = fg.add(env.view("STUIStatusBarCellularSignalView"));
  const wifi = fg.add(env.view("STUIStatusBarWifiSignalIconView"));
  const wifiImage = wifi.add(env.view("UIImageView"));
  const wifiSignal = wifi.add(env.view("STUIStatusBarSignalView"));
  const battery = fg.add(env.view("STUIStatusBarStaticBatteryView"));
  const batteryBody = battery.add(env.view("_UIStaticBatteryView"));
  env.roots.push(win);
  env.advance(2500);
  env.setPref("clockSize", 105);
  env.setPref("clockX", -10);
  env.setPref("batterySize", 110);
  env.setPref("batteryX", 10);
  env.setPref("wifiSize", 105);
  env.setPref("wifiX", 10);
  env.setPref("cellularSize", 105);
  env.setPref("cellularX", 10);
  assertTransform(clock, 1.05, -10, 0);
  assertTransform(battery, 1.1, 10, 0);
  assertTransform(wifi, 1.05, 10, 0);
  assertTransform(cellular, 1.05, 10, 0);
  assertIdentity(wifiImage, "the SF Symbol image inside the Wi-Fi view is part of the Wi-Fi view");
  assertIdentity(wifiSignal, "the signal view inside the Wi-Fi view must not be scaled twice");
  assertIdentity(batteryBody, "the battery body inside the battery view must not be scaled twice");
});

test("a rebuilt status bar is picked up after the old views are gone", () => {
  const env = new FakeEnv().run();
  const first = classicScene(env);
  env.advance(2500);
  env.setPref("clockSize", 125);
  env.setPref("wifiX", 9);
  env.advance(100);
  assertTransform(first.clock, 1.25, 0, 0);

  env.roots = [];
  const second = classicScene(env);
  env.advance(2000);
  assertTransform(second.clock, 1.25, 0, 0);
  assertTransform(second.wifi, 1, 9, 0);
  assertTransform(second.battery, 1, 0, 0);
  assertTransform(second.cellular, 1, 0, 0);
});

test("hooks schedule a rediscovery when the status bar lays out a new item", () => {
  const env = new FakeEnv().run();
  const scene = classicScene(env);
  env.advance(12000);
  assert.ok(env.callHook("STUIStatusBarForegroundView", "layoutSubviews"));
  assert.ok(env.origCalls.includes("STUIStatusBarForegroundView layoutSubviews"));

  const extraWifi = scene.fg.add(env.view("STUIStatusBarWifiView"));
  env.setPref("wifiSize", 140);
  env.callHook("STUIStatusBarStringView", "setText:");
  env.advance(1000);
  assertTransform(scene.wifi, 1.4, 0, 0);
  assertTransform(extraWifi, 1.4, 0, 0);
});

test("defaults never fight the system's own transforms", () => {
  const env = new FakeEnv().run();
  const scene = classicScene(env);
  scene.clock.transformValue = [0.9, 0, 0, 0.9, 0, 0];
  env.advance(15000);
  assert.deepEqual(rounded(scene.clock.transformValue), [0.9, 0, 0, 0.9, 0, 0]);
  assert.equal(scene.clock.transformSets, 0);
});

test("returning a slider to neutral restores the identity transform", () => {
  const env = new FakeEnv().run();
  const scene = classicScene(env);
  env.advance(2500);
  env.setPref("clockSize", 160);
  env.setPref("clockX", -12);
  assertTransform(scene.clock, 1.6, -12, 0);
  env.setPref("clockSize", 100);
  assertTransform(scene.clock, 1, -12, 0);
  env.setPref("clockX", 0);
  assertIdentity(scene.clock);
});

test("out-of-range stored values are clamped", () => {
  const env = new FakeEnv().run();
  const scene = classicScene(env);
  env.advance(2500);
  env.setPref("clockSize", 999);
  env.setPref("clockX", -5000);
  env.setPref("clockY", 500);
  assertTransform(scene.clock, 2, -1000, 40);
});

test("large X offsets move an icon to the other side of the bar (Wi-Fi next to the clock)", () => {
  const env = new FakeEnv().run();
  const scene = classicScene(env);
  env.advance(2500);
  env.setPref("wifiSize", 105);
  env.setPref("wifiX", -260);
  assertTransform(scene.wifi, 1.05, -260, 0, "Wi-Fi can be moved from the right side to the clock");
  assertTransform(scene.clock, 1, 0, 0, "the clock stays where it was");
  assertTransform(scene.battery, 1, 0, 0);
  assertTransform(scene.cellular, 1, 0, 0);

  // the same on a display item bar: the offset is applied as is, not clamped to the old ±60
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const wifi = fg.add(env.view("STUIStatusBarWifiSignalIconView"));
  env.roots.push(win);
  const item = env.displayItem({ identifier: "STUIStatusBarWifiItem/icon.icon", region: "trailing", view: wifi, container: fg });
  item._updateComputedTransform();
  env.advance(12000);
  assertTransform(wifi, 1.05, -260, 0);
  env.setPref("wifiX", 1000);
  assertTransform(wifi, 1.05, 1000, 0);
  env.setPref("wifiX", 5000);
  assertTransform(wifi, 1.05, 1000, 0, "stored values beyond the slider are clamped to ±1000");
});

test("every element has the three settings the tweak reads", () => {
  const keys = new Set(pkg.prefs.filter((r) => r.key).map((r) => r.key));
  for (const name of ["clock", "battery", "wifi", "cellular"]) {
    for (const suffix of ["Size", "X", "Y"]) assert.ok(keys.has(name + suffix), `${name}${suffix} missing in package.json`);
  }
  assert.equal(pkg.id, "com.renatko.statusbarsizer");
  for (const name of ["clock", "battery", "wifi", "cellular"]) {
    const row = pkg.prefs.find((r) => r.key === name + "X");
    assert.ok(row, name + "X slider");
    assert.ok(row.min <= -400 && row.max >= 400, name + "X slider must reach the other side of the bar");
  }
});

test("leading region: every icon next to the clock follows the clock, even with an unknown identifier", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const clock = fg.add(env.view("STUIStatusBarStringView", { text: "8:27" }));
  // plain image views: nothing in the class name, the identifier is not one the tweak knows
  const moon = fg.add(env.view("STUIStatusBarImageView"));
  const live = fg.add(env.view("STUIStatusBarImageView"));
  const wifi = fg.add(env.view("STUIStatusBarWifiSignalIconView"));
  const battery = fg.add(env.view("STUIStatusBarStaticBatteryView"));
  // an item of the trailing region the tweak knows nothing about
  const trailingUnknown = fg.add(env.view("STUIStatusBarImageView"));
  env.roots.push(win);
  const items = {
    clock: env.displayItem({ identifier: "STUIStatusBarTimeItem/time.time", region: "leading", view: clock, container: fg }),
    moon: env.displayItem({ identifier: "STUIStatusBarSomeModeItem/moon.moon", region: "leading", view: moon, container: fg }),
    live: env.displayItem({ identifier: "STUIStatusBarLiveActivityItem/leading.leading", region: "leading", view: live, container: fg }),
    wifi: env.displayItem({ identifier: "STUIStatusBarWifiItem/icon.icon", region: "trailing", view: wifi, container: fg }),
    battery: env.displayItem({ identifier: "STUIStatusBarBatteryItem/staticIcon.staticIcon", region: "trailing", view: battery, container: fg }),
    trailingUnknown: env.displayItem({ identifier: "STUIStatusBarSomethingItem/other.other", region: "trailing", view: trailingUnknown, container: fg }),
  };
  for (const key of Object.keys(items)) items[key]._updateComputedTransform();
  env.advance(12000);
  applyPreset(env);
  assertTransform(clock, 1.05, 0, 0, "the clock keeps its original position");
  assertTransform(moon, 1.05, 0, 0, "the Focus / Do Not Disturb moon travels with the clock");
  assertTransform(live, 1.05, 0, 0, "the Live Activity icon travels with the clock");
  assertTransform(wifi, 1.05, 0, 0);
  assertTransform(battery, 1.1, 0, 0);
  assertIdentity(trailingUnknown, "an unknown item of the trailing region is left alone");

  env.setPref("clockX", 15);
  assertTransform(clock, 1.05, 15, 0);
  assertTransform(moon, 1.05, 15, 0, "the icons move together with the clock, the gap stays the original one");
  assertTransform(live, 1.05, 15, 0);
  assertTransform(wifi, 1.05, 0, 0);
  assertTransform(battery, 1.1, 0, 0);
  assert.match(env.logs.join("\n"), /item: STUIStatusBarSomeModeItem\/moon\.moon \| leading \| STUIStatusBarImageView UIWindow .*\| clock/);
});

test("the clock grows to the left, the icons next to it to the right, so the gap stays as in iOS", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const clock = fg.add(env.view("STUIStatusBarStringView", { text: "8:27", bounds: [0, 0, 36, 14] }));
  const moon = fg.add(env.view("STUIStatusBarImageView", { bounds: [0, 0, 13, 13] }));
  const battery = fg.add(env.view("STUIStatusBarStaticBatteryView", { bounds: [0, 0, 29, 14] }));
  env.roots.push(win);
  const items = {
    clock: env.displayItem({ identifier: "STUIStatusBarTimeItem/time.time", region: "leading", view: clock, container: fg }),
    moon: env.displayItem({ identifier: "STUIStatusBarIndicatorQuietModeItem/quietMode.quietMode", region: "leading", view: moon, container: fg }),
    battery: env.displayItem({ identifier: "STUIStatusBarBatteryItem/staticIcon.staticIcon", region: "trailing", view: battery, container: fg }),
  };
  for (const key of Object.keys(items)) items[key]._updateComputedTransform();
  env.advance(12000);
  env.setPref("clockSize", 150);
  env.setPref("batterySize", 110);
  // trailing edge of the clock: centre c, half width 18 -> new right edge = c + 18 * 1.5 + tx = c + 18
  assertTransform(clock, 1.5, -9, 0, "the clock's trailing edge stays where iOS put it");
  // leading edge of the moon: centre m, half width 6.5 -> new left edge = m - 6.5 * 1.5 + tx = m - 6.5
  assertTransform(moon, 1.5, 3.25, 0, "the moon's leading edge stays next to the clock");
  // the battery is centred: no edge anchor
  assertTransform(battery, 1.1, 0, 0);

  env.setPref("clockX", -10);
  env.setPref("clockY", 2);
  assertTransform(clock, 1.5, -19, 2);
  assertTransform(moon, 1.5, -6.75, 2);
});

test("Control Center bars: same sizes, no offsets (CCUI ancestors and a CCUI root view controller)", () => {
  const env = new FakeEnv().run();
  // Control Center's expanded status bar lives in CCUIStatusBar inside CCUIHeaderPocketView
  const ccWin = env.view("UIWindow");
  const pocket = ccWin.add(env.view("CCUIHeaderPocketView"));
  const ccBar = pocket.add(env.view("CCUIStatusBar"));
  const bar = ccBar.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const clock = fg.add(env.view("STUIStatusBarStringView", { text: "8:26" }));
  const network = fg.add(env.view("STUIStatusBarStringView", { text: "5G" }));
  const wifi = fg.add(env.view("STUIStatusBarWifiSignalIconView"));
  const battery = fg.add(env.view("STUIStatusBarStaticBatteryView"));
  // a second window whose root view controller is Control Center's main controller, with plain UIViews only
  const plainWin = env.view("UIWindow", { rootViewController: new FakeViewController("CCUIMainViewController", new FakeViewController("UIViewController")) });
  const plainBar = plainWin.add(env.view("STUIStatusBar"));
  const plainFg = plainBar.add(env.view("STUIStatusBarForegroundView"));
  const ccBattery = plainFg.add(env.view("STUIStatusBarStaticBatteryView"));
  // a deeply nested bar (more than 12 views between the item and the CC view)
  const deepWin = env.view("UIWindow");
  const deepCC = deepWin.add(env.view("CCUIMainViewControllerView"));
  let deep = deepCC;
  for (let i = 0; i < 15; i++) deep = deep.add(env.view("UIView"));
  const deepFg = deep.add(env.view("STUIStatusBarForegroundView"));
  const deepClock = deepFg.add(env.view("STUIStatusBarStringView", { text: "8:26" }));
  env.roots.push(ccWin, plainWin, deepWin);
  const items = [
    env.displayItem({ identifier: "STUIStatusBarTimeItem/time.time", region: "leading", view: clock, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarCellularItem/type.type", region: "leading", view: network, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarWifiItem/icon.icon", region: "trailing", view: wifi, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarBatteryItem/staticIcon.staticIcon", region: "trailing", view: battery, container: fg }),
    env.displayItem({ identifier: "STUIStatusBarBatteryItem/plain.plain", view: ccBattery, container: plainFg }),
    env.displayItem({ identifier: "STUIStatusBarTimeItem/deep.deep", region: "leading", view: deepClock, container: deepFg }),
  ];
  for (const item of items) item._updateComputedTransform();
  env.advance(12000);
  applyPreset(env);
  applyOffsets(env);
  // the sizes are applied, the offsets are not: Control Center keeps its own layout
  assertTransform(clock, 1.05, 0, 0);
  assertTransform(network, 1.05, 0, 0);
  assertTransform(wifi, 1.05, 0, 0);
  assertTransform(battery, 1.1, 0, 0);
  assertTransform(ccBattery, 1.1, 0, 0);
  assertTransform(deepClock, 1.05, 0, 0);
  assert.match(env.logs.join("\n"), /overlay: STUIStatusBarTimeItem\/time\.time \| CCUIStatusBar/);
  assert.match(env.logs.join("\n"), /overlay: STUIStatusBarBatteryItem\/plain\.plain \| CCUIMainViewController/);
  assert.match(env.logs.join("\n"), /overlay: STUIStatusBarTimeItem\/deep\.deep \| CCUIMainViewControllerView/);
  assert.ok(!/display error:/.test(env.logs.join("\n")));
});

test("a bar that moves into a Control Center container later switches to size only, and back", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const battery = fg.add(env.view("STUIStatusBarStaticBatteryView"));
  env.roots.push(win);
  const item = env.displayItem({ identifier: "STUIStatusBarBatteryItem/staticIcon.staticIcon", view: battery, container: fg });
  item._updateComputedTransform();
  env.advance(12000);
  env.setPref("batterySize", 120);
  env.setPref("batteryX", 15);
  assertTransform(battery, 1.2, 15, 0);
  // the bar is moved into Control Center's header pocket view
  const pocket = env.view("CCUIHeaderPocketView");
  env.roots.push(pocket);
  pocket.add(win);
  env.advance(13000);
  assertTransform(battery, 1.2, 0, 0, "in Control Center the battery keeps its size but not the offset");
  assert.match(env.logs.join("\n"), /overlay: STUIStatusBarBatteryItem\/staticIcon\.staticIcon \| CCUIHeaderPocketView/);
  // ...and comes back to the main window
  pocket.detach(win);
  env.roots = [win];
  env.advance(13000);
  assertTransform(battery, 1.2, 15, 0, "back on the main screen the offset is applied again");
  assert.match(env.logs.join("\n"), /plain: STUIStatusBarBatteryItem\/staticIcon\.staticIcon/);
});

test("site preset keeps the original positions: sizes only, no X offsets", () => {
  const app = fs.readFileSync(path.join(root, "docs", "app.js"), "utf8");
  const block = app.match(/const PRESETS = \{[\s\S]*?\n  \};/);
  assert.ok(block, "PRESETS block in docs/app.js");
  const expected = { clock: 105, battery: 110, wifi: 105, cellular: 105 };
  for (const name of Object.keys(expected)) {
    const row = block[0].match(new RegExp(name + ": \\{ size: (\\d+), x: (-?\\d+), y: (-?\\d+) \\}"));
    assert.ok(row, `${name} preset row`);
    assert.equal(Number(row[1]), expected[name], `${name} size`);
    assert.equal(Number(row[2]), 0, `${name} offset X`);
    assert.equal(Number(row[3]), 0, `${name} offset Y`);
  }
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
  assert.ok(!/отступ X \| [−+-]?\d*[1-9]/.test(readme), "README preset table has no X offsets");
});

test("Control Center expanded bar: STUIStatusBar mode 1 and expanded regions get the size only", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  // Control Center's expanded status bar: an STUIStatusBar in mode 1, even in a plain UIWindow with no CCUI views
  const bar = win.add(env.view("STUIStatusBar", { mode: 1 }));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const clock = fg.add(env.view("STUIStatusBarStringView", { text: "8:26" }));
  const battery = fg.add(env.view("STUIStatusBarStaticBatteryView"));
  // the same bar class in mode 0, but items laid out in the expanded regions
  const bar2 = win.add(env.view("STUIStatusBar"));
  const fg2 = bar2.add(env.view("STUIStatusBarForegroundView"));
  const network = fg2.add(env.view("STUIStatusBarStringView", { text: "5G" }));
  const wifi = fg2.add(env.view("STUIStatusBarWifiSignalIconView"));
  env.roots.push(win);
  const items = [
    env.displayItem({ identifier: "STUIStatusBarTimeItem/time.time", region: "leading", view: clock, container: fg, bar: bar }),
    env.displayItem({ identifier: "STUIStatusBarBatteryItem/staticIcon.staticIcon", region: "trailing", view: battery, container: fg, bar: bar }),
    env.displayItem({ identifier: "STUIStatusBarCellularItem/type.type", region: "expandedLeading", view: network, container: fg2, bar: bar2 }),
    env.displayItem({ identifier: "STUIStatusBarWifiItem/icon.icon", region: "expandedTrailing", view: wifi, container: fg2, bar: bar2 }),
  ];
  for (const item of items) item._updateComputedTransform();
  env.advance(12000);
  applyPreset(env);
  applyOffsets(env);
  // sizes only, no offsets: the expanded bar (dual SIM, 5G + Wi-Fi, rotation lock, 50%, battery) stays intact
  assertTransform(clock, 1.05, 0, 0);
  assertTransform(battery, 1.1, 0, 0);
  assertTransform(network, 1.05, 0, 0);
  assertTransform(wifi, 1.05, 0, 0);
  assert.match(env.logs.join("\n"), /overlay: STUIStatusBarTimeItem\/time\.time \| expanded bar/);
  assert.match(env.logs.join("\n"), /overlay: STUIStatusBarCellularItem\/type\.type \| expanded region/);
  assert.match(env.logs.join("\n"), /overlay clock/);
  assert.match(env.logs.join("\n"), /overlay battery/);
  assert.ok(!/display error:/.test(env.logs.join("\n")));
});

test("a bar that goes into Control Center and comes back switches to size only and back", () => {
  const env = new FakeEnv().run();
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const battery = fg.add(env.view("STUIStatusBarStaticBatteryView"));
  env.roots.push(win);
  const item = env.displayItem({ identifier: "STUIStatusBarBatteryItem/staticIcon.staticIcon", view: battery, container: fg });
  item._updateComputedTransform();
  env.advance(12000);
  env.setPref("batterySize", 120);
  env.setPref("batteryX", 15);
  assertTransform(battery, 1.2, 15, 0);

  // the bar is moved into Control Center's window
  const ccWin = env.view("SBControlCenterWindow");
  env.roots.push(ccWin);
  ccWin.add(win);
  env.advance(1500);
  assertTransform(battery, 1.2, 0, 0, "in Control Center the battery keeps its size but not the offset");
  assert.match(env.logs.join("\n"), /overlay: STUIStatusBarBatteryItem\/staticIcon\.staticIcon \| SBControlCenterWindow/);

  // ...and comes back to the main window
  ccWin.detach(win);
  env.roots = [win];
  env.advance(1500);
  assertTransform(battery, 1.2, 15, 0, "the bar on the main screen gets its offsets back");
  assert.match(env.logs.join("\n"), /plain: STUIStatusBarBatteryItem\/staticIcon\.staticIcon/);
});

test("a stock transform written directly is restored within a quarter of a second", () => {
  const env = new FakeEnv().run();
  const scene = displayScene(env);
  env.advance(12000);
  applyPreset(env);
  assertTransform(scene.clock, 1.05, 0, 0);
  scene.clock.transformValue = IDENTITY.slice();
  env.advance(300);
  assertTransform(scene.clock, 1.05, 0, 0, "the restore tick puts the size back right away");
});

test("unhiding a display item puts the size back at once (no stock flash)", () => {
  const env = new FakeEnv().run();
  const scene = displayScene(env);
  env.advance(12000);
  applyPreset(env);
  applyOffsets(env);
  scene.items.clock.hidden = true;
  scene.items.clock._updateComputedTransform();
  assertIdentity(scene.clock, "a hidden item follows SpringBoard's hiding transform");
  scene.items.clock.setDynamicallyHidden_(false);
  assertTransform(scene.clock, 1.05, -10, 0, "the size and offsets are back as soon as the item is visible again");
  assert.ok(!/display error:/.test(env.logs.join("\n")));
});

test("docs/ source build is in sync and matches the tweak source", () => {
  execFileSync(process.execPath, ["tools/build.mjs", "--check"], { cwd: root, stdio: "pipe" });
  const repo = JSON.parse(fs.readFileSync(path.join(root, "docs", "repo.json"), "utf8"));
  const item = repo.packages.find((p) => p.id === pkg.id);
  assert.ok(item, "package listed in docs/repo.json");
  const data = fs.readFileSync(path.join(root, "docs", item.file));
  assert.equal(createHash("sha256").update(data).digest("hex"), item.sha256);
  const built = JSON.parse(data.toString("utf8"));
  assert.equal(built.script, script);
  assert.equal(built.version, pkg.version);
  assert.ok(fs.existsSync(path.join(root, "docs", item.icon)));
  assert.ok(fs.existsSync(path.join(root, "docs", repo.icon)));
});
