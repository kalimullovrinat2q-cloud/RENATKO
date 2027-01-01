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
  respondsToSelector_(sel) {
    if (sel === "text") return this.textValue !== null;
    return sel === "accessibilityIdentifier" || sel === "accessibilityLabel" || sel === "layer";
  }
  text() { return this.textValue; }
  accessibilityIdentifier() { return this.identifier; }
  accessibilityLabel() { return this.label; }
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

// STUIStatusBarDisplayItem: computes the view's transform, like SystemStatusUI does:
// view.transform = dynamicScale * viewTransform * transform (or dynamicHiding while hidden).
// viewTransform is SpringBoard's own state: the tweak must not write it, it composes onto view.transform.
class FakeDisplayItem {
  constructor(env, options = {}) {
    this.env = env;
    this.id = env.nextId++;
    this.className = "STUIStatusBarDisplayItem";
    this.identifierText = options.identifier ?? "";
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
      STUIStatusBar: ["layoutSubviews"],
      STUIStatusBarForegroundView: ["layoutSubviews", "didMoveToWindow"],
      STUIStatusBarStringView: ["setText:", "setAttributedText:", "applyStyleAttributes:"],
      STUIStatusBarDisplayItem: ["_updateComputedTransform"],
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

function applyPreset(env) {
  env.setPref("clockSize", 105);
  env.setPref("clockX", -10);
  env.setPref("clockY", 0);
  env.setPref("batterySize", 110);
  env.setPref("batteryX", 10);
  env.setPref("batteryY", 0);
  env.setPref("wifiSize", 105);
  env.setPref("wifiX", 10);
  env.setPref("wifiY", 0);
  env.setPref("cellularSize", 105);
  env.setPref("cellularX", 10);
  env.setPref("cellularY", 0);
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
  const win = env.view("UIWindow");
  const bar = win.add(env.view("STUIStatusBar"));
  const fg = bar.add(env.view("STUIStatusBarForegroundView"));
  const battery = env.view("STUIStatusBarStaticBatteryView");
  env.roots.push(win);
  // no identifier: the element is only known once the view getter has created the view (as SystemStatusUI does)
  const item = env.displayItem({ container: fg, makeView: () => battery });
  item._updateComputedTransform();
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
  scene.clock.animations = [];
  env.advance(1000);
  assert.deepEqual(rounded(scene.clock.transformValue), rounded(concat([0.7, 0, 0, 0.7, 0, 0], [1.05, 0, 0, 1.05, -10, 0])), "after the animation the tick restores the size and offsets");
});

test("overlay status bars (Control Center, Cover Sheet) are left alone", () => {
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
  assertIdentity(clock, "the Cover Sheet clock is not transformed");
  assertIdentity(battery, "the Cover Sheet battery is not transformed");
  for (const item of items) assertViewTransform(item, 1, 0, 0);
  assert.match(env.logs.join("\n"), /skip SBCoverSheetWindow/);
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
  env.setPref("clockX", -500);
  env.setPref("clockY", 500);
  assertTransform(scene.clock, 2, -60, 40);
});

test("every element has the three settings the tweak reads", () => {
  const keys = new Set(pkg.prefs.filter((r) => r.key).map((r) => r.key));
  for (const name of ["clock", "battery", "wifi", "cellular"]) {
    for (const suffix of ["Size", "X", "Y"]) assert.ok(keys.has(name + suffix), `${name}${suffix} missing in package.json`);
  }
  assert.equal(pkg.id, "com.renatko.statusbarsizer");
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
