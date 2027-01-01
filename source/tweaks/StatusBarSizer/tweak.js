// StatusBarSizer — jinsb source tweak.
// Resizes and moves the status bar's clock, battery, Wi-Fi and cellular signal.
// Every element gets its own size (50-200 %) and X/Y offset in points.
//
// How it works: SpringBoard lays the status bar items out with Auto Layout, so the tweak does not touch frames.
// It gives each element a CGAffineTransform: scale around its own centre + translation in points.
// In iOS 26/27 every status bar view belongs to an STUIStatusBarDisplayItem, which computes the view's transform
// in -_updateComputedTransform (dynamicScale * viewTransform * transform, or dynamicHidingTransform while the item
// is hidden) and writes it to the view. The tweak leaves that state alone: after the original method has run, it
// multiplies its own transform into the view's transform. So SpringBoard's own animations (Dynamic Island, Control
// Center, app transitions) keep working, and every recompute — including the identity reset in
// -[STUIStatusBar _fixupDisplayItemAttributes] — puts the size and offsets back on the view at once.
// A display item is recognised by its identifier (e.g. "STUIStatusBarIndicatorQuietModeItem/quietMode.quietMode"
// is the silent-mode bell, the other "STUIStatusBarIndicator*" items are the Focus / Do Not Disturb / sleep
// indicators, "STUIStatusBarCellularItem/type.type" is "5G+"), so they are found even when the view behind them is
// a plain image view. Views without a display item (the Duo cluster, older bars) get the transform directly.
// Control Center and Cover Sheet bars are left alone: their items sit in their own glass containers and a shift
// there pushes the battery out of its capsule.
// Hooks on the status bar layout and the clock/battery text schedule a new search when SpringBoard rebuilds views.

const ELEMENTS = ["clock", "battery", "wifi", "cellular"];
const IDENTITY = [1, 0, 0, 1, 0, 0];
const CLOCK_COLON = /^\s*[\p{L}.\p{Z}]{0,8}\p{Nd}{1,2}:\p{Nd}{2}(:\p{Nd}{2})?\s*[\p{L}.\p{Z}]{0,8}$/u;
const CLOCK_DOT = /^\s*[\p{L}.\p{Z}]{0,8}\p{Nd}{1,2}\.\p{Nd}{2}(?:\.\p{Nd}{2}\s*[\p{L}.\p{Z}]{0,8}|\s*)$/u;
const NETWORK_TYPE = /^(?:5G|4G|LTE|3G|2G|NR|GPRS|EDGE|HSPA|H\+|E)(?:A|\+|\s*(?:UC|UW|Plus))?$/i;
const FALLBACK = {
  clock: ["STUIStatusBarStringView", "STUIStatusBarTimeItemView"],
  battery: ["STUIStatusBarStaticBatteryView", "STUIStatusBarBatteryView", "STUIStatusBarBatteryItemView"],
  wifi: ["STUIStatusBarWifiSignalIconView", "STUIStatusBarWifiSignalView", "STUIStatusBarWifiView", "STUIStatusBarWifiItemView"],
  cellular: ["STUIStatusBarCellularSignalView", "STUIStatusBarCellularItemView", "STUIStatusBarSignalView"],
};
// Status bars of system overlays: their items live in their own clipped glass containers.
const OVERLAY_HINTS = ["controlcenter", "ccui", "coversheet", "notificationcenter", "lockscreen"];

let active = true;
let current = readSettings();
let tracked = [];
let displays = [];
let displayByHash = {};
let displayByView = {};
let loggedItems = {};
let loggedItemsCount = 0;
let loggedError = "";
let lastSummary = "";
let lastDiscoverAt = 0;
let discoverPending = false;

function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

function readNumber(key, fallback) {
  const raw = pref(key);
  if (raw === null || raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function readSettings() {
  const out = {};
  for (const name of ELEMENTS) {
    out[name] = {
      size: clamp(readNumber(name + "Size", 100), 50, 200),
      x: clamp(readNumber(name + "X", 0), -60, 60),
      y: clamp(readNumber(name + "Y", 0), -40, 40),
    };
  }
  return out;
}

function transformOf(settings) {
  const scale = settings.size / 100;
  return [scale, 0, 0, scale, settings.x, settings.y];
}

function sameTransform(a, b) {
  if (!a || a.length < 6) return false;
  for (let i = 0; i < 6; i++) if (Math.abs(Number(a[i]) - b[i]) > 0.001) return false;
  return true;
}

function isIdentity(t) { return sameTransform(t, IDENTITY); }

// CGAffineTransformConcat(a, b) = a * b: p * a first, then * b.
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

// Only the tweak's own transforms (scale around the centre + offset) are ever inverted.
function inverseOf(t) {
  const a = Number(t[0]);
  const d = Number(t[3]);
  if (!a || !d) return IDENTITY.slice();
  return [1 / a, 0, 0, 1 / d, -Number(t[4]) / a, -Number(t[5]) / d];
}

function classOf(view) { return String(view.class()); }

function logError(what, error) {
  const text = String(error);
  if (loggedError === text) return;
  loggedError = text;
  log("display error:", what, text);
}

function clockLike(text) {
  if (typeof text !== "string" || text.length < 4 || text.length > 64) return false;
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\uFFFC/g, "").trim();
    if (line.length < 4 || line.length > 20) continue;
    if (CLOCK_COLON.test(line) || CLOCK_DOT.test(line)) return true;
  }
  return false;
}

// The network type ("5G", "5G+", "LTE") is a plain STUIStatusBarStringView next to the signal bars.
function networkLike(text) {
  if (typeof text !== "string") return false;
  const line = text.replace(/\uFFFC/g, "").trim();
  return line.length > 0 && line.length <= 12 && NETWORK_TYPE.test(line);
}

function textOf(view) {
  if (view.respondsToSelector_("text")) {
    const value = view.text();
    if (typeof value === "string") return value;
  }
  return null;
}

function categoryFromName(name) {
  const n = name.toLowerCase();
  if (n.indexOf("battery") >= 0) return "battery";
  if (n.indexOf("wifi") >= 0 || n.indexOf("wi-fi") >= 0) return "wifi";
  if (n.indexOf("cellular") >= 0) return "cellular";
  if (n.indexOf("clock") >= 0 || n.indexOf("timeitem") >= 0 || n.indexOf("timeview") >= 0 || n.indexOf("timelabel") >= 0) return "clock";
  // The silent-mode bell and the Focus / Do Not Disturb / sleep indicators sit next to the clock and travel with it.
  if (n.indexOf("silent") >= 0 || n.indexOf("silence") >= 0 || n.indexOf("mute") >= 0 || n.indexOf("quiet") >= 0 || n.indexOf("focus") >= 0) return "clock";
  if (n.indexOf("signal") >= 0) return "signal";
  return null;
}

// Some iOS 27 views are plain STUIStatusBarImageView / STUIStatusBarItemView: their identifier or label can still
// name the item ("wifi", "cellular", "battery", "clock").
function categoryFromHint(view) {
  let hint = "";
  if (view.respondsToSelector_("accessibilityIdentifier")) {
    const id = view.accessibilityIdentifier();
    if (typeof id === "string") hint += " " + id;
  }
  if (view.respondsToSelector_("accessibilityLabel")) {
    const label = view.accessibilityLabel();
    if (typeof label === "string") hint += " " + label;
  }
  hint = hint.toLowerCase().replace(/[\u2010-\u2015]/g, "-");
  if (hint.indexOf("battery") >= 0 || hint.indexOf("батаре") >= 0 || hint.indexOf("заряд") >= 0) return "battery";
  if (hint.indexOf("wifi") >= 0 || hint.indexOf("wi-fi") >= 0) return "wifi";
  if (hint.indexOf("cellular") >= 0 || hint.indexOf("carrier") >= 0 || hint.indexOf("сотовая") >= 0 || hint.indexOf("сотовые") >= 0) return "cellular";
  if (hint.indexOf("clock") >= 0 || hint.indexOf("часы") >= 0 || hint.indexOf("время") >= 0) return "clock";
  if (hint.indexOf("silent") >= 0 || hint.indexOf("mute") >= 0 || hint.indexOf("quiet") >= 0 || hint.indexOf("без звука") >= 0 || hint.indexOf("тихий режим") >= 0) return "clock";
  if (hint.indexOf("focus") >= 0 || hint.indexOf("фокус") >= 0 || hint.indexOf("не беспокоить") >= 0 || hint.indexOf("небеспокоить") >= 0 || hint.indexOf("режим сна") >= 0) return "clock";
  return null;
}

function classify(view, name) {
  let category = categoryFromName(name);
  if (!category) {
    const text = textOf(view);
    if (text !== null) {
      if (name.indexOf("StringView") >= 0 && clockLike(text)) category = "clock";
      else if (networkLike(text)) category = "cellular";
    }
  }
  if (!category && name.indexOf("StatusBar") >= 0) category = categoryFromHint(view);
  return category;
}

// ---- display items (STUIStatusBarDisplayItem) ----
// The display item identifier looks like "STUIStatusBarTimeItem/time.time" (item class + string), so it names the
// element even when the view behind it is a plain STUIStatusBarImageView (silent-mode bell, Focus / sleep icons).
function identifierText(di) {
  let text = "";
  try {
    if (di.respondsToSelector_("identifier")) {
      const ident = di.identifier();
      if (ident) {
        if (ident.respondsToSelector_("stringRepresentation")) {
          const rep = ident.stringRepresentation();
          if (typeof rep === "string") text += rep;
        }
        if (!text && ident.respondsToSelector_("description")) {
          const desc = ident.description();
          if (typeof desc === "string") text += desc;
        }
      }
    }
  } catch (e) { text = ""; }
  return text;
}

function categoryFromIdentifier(text) {
  const s = text.toLowerCase();
  if (!s) return null;
  if (s.indexOf("quiet") >= 0 || s.indexOf("silent") >= 0 || s.indexOf("silence") >= 0 || s.indexOf("mute") >= 0) return "clock";
  // Every STUIStatusBarIndicator*Item is one of the icons next to the clock: silent mode, Focus / Do Not Disturb,
  // sleep and the other modes, plus location, alarm and friends.
  if (s.indexOf("indicator") >= 0 || s.indexOf("focus") >= 0) return "clock";
  if (s.indexOf("time") >= 0 || s.indexOf("clock") >= 0) return "clock";
  if (s.indexOf("battery") >= 0) return "battery";
  if (s.indexOf("wifi") >= 0 || s.indexOf("wi-fi") >= 0) return "wifi";
  if (s.indexOf("cellular") >= 0 || s.indexOf("signal") >= 0) return "cellular";
  return null;
}

// Only an active display item has a container view; its view getter would create a new view otherwise.
function displayView(di) {
  try {
    if (!di.respondsToSelector_("containerView")) return null;
    if (!di.containerView()) return null;
    if (!di.respondsToSelector_("view")) return null;
    return di.view() || null;
  } catch (e) { return null; }
}

// The view the display item already owns; never creates one.
function existingView(di) {
  try {
    if (di.respondsToSelector_("valueForKey:")) {
      const view = di.valueForKey_("_view");
      if (view && typeof view === "object") return view;
    }
  } catch (e) {}
  return null;
}

function displayHidden(di) {
  try {
    if (di.respondsToSelector_("dynamicallyHidden")) return !!di.dynamicallyHidden();
  } catch (e) {}
  return false;
}

// The class of an overlay window/view the element lives in, or "" for the normal status bar.
function overlayOf(view) {
  if (!view) return "";
  let current = view;
  let windowChecked = false;
  for (let depth = 0; current && depth < 12; depth++) {
    try {
      const name = classOf(current);
      const low = name.toLowerCase();
      for (let i = 0; i < OVERLAY_HINTS.length; i++) if (low.indexOf(OVERLAY_HINTS[i]) >= 0) return name;
    } catch (e) {}
    if (!windowChecked) {
      windowChecked = true;
      try {
        const win = current.window();
        if (win) {
          const wn = classOf(win);
          const low = wn.toLowerCase();
          for (let i = 0; i < OVERLAY_HINTS.length; i++) if (low.indexOf(OVERLAY_HINTS[i]) >= 0) return wn;
        }
      } catch (e) {}
    }
    try { current = current.superview(); } catch (e) { current = null; }
  }
  return "";
}

function displayCategory(di) {
  const fromText = categoryFromIdentifier(identifierText(di));
  if (fromText) return fromText;
  const view = displayView(di);
  if (view) {
    const category = classify(view, classOf(view));
    if (category === "signal") return "cellular";
    if (category) return category;
  }
  return null;
}

function logItem(text, di, entry) {
  const name = text || "(no identifier)";
  if (loggedItems[name] || loggedItemsCount >= 80) return;
  loggedItems[name] = true;
  loggedItemsCount++;
  let viewName = "?";
  let windowName = "";
  try {
    const view = existingView(di);
    const container = view ? view : (di.respondsToSelector_("containerView") ? di.containerView() : null);
    if (container) {
      viewName = view ? classOf(view) : "no view";
      const win = container.window();
      if (win) windowName = classOf(win);
    }
  } catch (e) {}
  const state = !entry ? "unused" : entry.skip ? "skip " + entry.skip : entry.cat;
  log("item:", name, "|", viewName, windowName, "|", state);
}

function adoptView(entry, view) {
  if (!view) return;
  if (!entry.view) entry.view = view;
  try {
    const key = String(view.hash());
    if (entry.viewKey !== key) {
      entry.viewKey = key;
      displayByView[key] = entry;
    }
  } catch (e) {}
  if (!entry.checked) {
    entry.checked = true;
    entry.skip = overlayOf(view);
  }
}

function registerDisplay(di) {
  let key = "";
  try { key = String(di.hash()); } catch (e) { return null; }
  let entry = displayByHash[key];
  if (entry) {
    if (!entry.view) adoptView(entry, existingView(di));
    return entry;
  }
  const text = identifierText(di);
  const category = displayCategory(di);
  if (!category) {
    logItem(text, di, null);
    return null;
  }
  // The view getter can run _updateComputedTransform again, so the entry may exist by now.
  entry = displayByHash[key];
  if (!entry) {
    entry = { di: di, cat: category, name: text, view: null, viewKey: "", checked: false, skip: "", applied: false, last: null, lastWant: null, dead: false };
    displayByHash[key] = entry;
    displays.push(entry);
    let view = existingView(di);
    if (!view) view = displayView(di);
    if (view) adoptView(entry, view);
    if (!entry.checked) {
      let container = null;
      try { if (di.respondsToSelector_("containerView")) container = di.containerView(); } catch (e) { container = null; }
      entry.checked = true;
      entry.skip = container ? overlayOf(container) : "";
    }
    logItem(text, di, entry);
  }
  return entry;
}

function applyDisplay(entry) {
  if (entry.skip || entry.dead) return;
  const want = transformOf(current[entry.cat]);
  const view = entry.view || existingView(entry.di);
  if (view && !entry.view) adoptView(entry, view);
  if (entry.skip) return;
  if (!view) {
    entry.applied = !isIdentity(want);
    if (isIdentity(want)) { entry.last = null; entry.lastWant = null; }
    return;
  }
  let cur = null;
  try { cur = view.transform(); } catch (e) { entry.dead = true; return; }
  if (!cur || cur.length < 6) return;
  // If the view still carries the transform we composed last time, strip it to get SpringBoard's own transform.
  let base = cur;
  if (entry.last && entry.lastWant && sameTransform(cur, entry.last)) base = concat(cur, inverseOf(entry.lastWant));
  if (isIdentity(want)) {
    entry.applied = false;
    entry.last = null;
    entry.lastWant = null;
    if (!sameTransform(cur, base)) {
      try { view.setTransform_(base); } catch (e) { entry.dead = true; }
    }
    return;
  }
  const composed = concat(base, want);
  entry.applied = true;
  entry.last = composed;
  entry.lastWant = want;
  if (!sameTransform(cur, composed)) {
    try {
      view.setTransform_(composed);
    } catch (e) {
      entry.dead = true;
      logError("transform:", e);
    }
  }
}

function clearDisplay(entry) {
  const last = entry.last;
  const lastWant = entry.lastWant;
  entry.applied = false;
  entry.last = null;
  entry.lastWant = null;
  if (!last || !lastWant || entry.dead) return;
  const view = entry.view;
  if (!view) return;
  try {
    const cur = view.transform();
    if (!cur || !sameTransform(cur, last)) return;
    const base = concat(cur, inverseOf(lastWant));
    if (!sameTransform(cur, base)) view.setTransform_(base);
  } catch (e) { entry.dead = true; }
}

// SpringBoard computes a display item's transform in -_updateComputedTransform (from _fixupDisplayItemAttributes,
// Dynamic Island / Control Center animations, layout) and writes it to the view. Composing our transform right
// after the original has run keeps SpringBoard's animation and leaves our size and offsets on the view.
function onComputedTransform(di, orig) {
  let entry = null;
  try { entry = registerDisplay(di); } catch (e) { logError("register:", e); }
  orig();
  try {
    if (active && entry && !entry.skip && !entry.dead && !displayHidden(di)) applyDisplay(entry);
  } catch (e) { logError("compose:", e); }
}

function discover() {
  lastDiscoverAt = Date.now();
  const nodes = [];
  const seen = new Set();
  const queue = [];

  function push(view, depth) {
    if (!view) return;
    const key = String(view.hash());
    if (seen.has(key)) return;
    seen.add(key);
    queue.push({ view: view, depth: depth });
  }

  const bars = views("STUIStatusBar");
  for (let i = 0; i < bars.length; i++) push(bars[i], 5);
  const spaces = views("STUIStatusBarForegroundView");
  for (let i = 0; i < spaces.length; i++) push(spaces[i], 4);

  const barViews = [];
  while (queue.length && nodes.length < 160) {
    const item = queue.shift();
    const view = item.view;
    const name = classOf(view);
    nodes.push({ view: view, name: name, category: classify(view, name) });
    if (item.depth > 0) {
      const kids = view.subviews();
      if (kids) {
        if (name === "STUIStatusBarForegroundView") {
          for (let i = 0; i < kids.length; i++) {
            const kid = classOf(kids[i]);
            if (barViews.indexOf(kid) < 0) barViews.push(kid);
          }
        }
        for (let i = 0; i < kids.length; i++) push(kids[i], item.depth - 1);
      }
    }
  }

  // A status bar view that is not in the STUIStatusBar tree (or a class this iOS names differently):
  // look the missing elements up by their own class names.
  const found = { clock: false, battery: false, wifi: false, cellular: false };
  for (let i = 0; i < nodes.length; i++) {
    const c = nodes[i].category;
    if (c && found[c] !== undefined) found[c] = true;
  }
  for (let e = 0; e < ELEMENTS.length; e++) {
    const want = ELEMENTS[e];
    if (found[want]) continue;
    const names = FALLBACK[want];
    for (let n = 0; n < names.length; n++) {
      const list = views(names[n]);
      for (let j = 0; j < list.length; j++) {
        const view = list[j];
        const key = String(view.hash());
        if (seen.has(key)) continue;
        seen.add(key);
        const name = classOf(view);
        const category = classify(view, name);
        if (category) nodes.push({ view: view, name: name, category: category });
      }
    }
  }

  // Outermost view of each kind: a battery percent label inside the battery view or signal bars inside the
  // Wi-Fi view must not be scaled a second time. Overlay bars (Control Center, Cover Sheet) are left alone.
  const candidates = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!node.category) continue;
    if (overlayOf(node.view)) continue;
    const ancestors = [];
    let parent = node.view.superview();
    for (let d = 0; parent && d < 10; d++) {
      ancestors.push(classOf(parent));
      parent = parent.superview();
    }
    node.ancestors = ancestors;
    candidates.push(node);
  }

  function inside(node, test) {
    for (let i = 0; i < node.ancestors.length; i++) if (test(categoryFromName(node.ancestors[i]))) return true;
    return false;
  }

  const picked = { clock: [], battery: [], wifi: [], cellular: [] };
  const signals = [];
  for (let i = 0; i < candidates.length; i++) {
    const node = candidates[i];
    if (node.category === "clock" || node.category === "battery" || node.category === "wifi") {
      if (!inside(node, c => c === node.category)) picked[node.category].push(node);
    } else if (node.category === "cellular") {
      if (!inside(node, c => c === "cellular")) picked.cellular.push(node);
    } else if (node.category === "signal") {
      if (!inside(node, c => c === "wifi" || c === "signal" || c === "cellular")) signals.push(node);
    }
  }
  if (signals.length) picked.cellular = picked.cellular.concat(signals);

  const list = [];
  for (let e = 0; e < ELEMENTS.length; e++) {
    const name = ELEMENTS[e];
    for (let i = 0; i < picked[name].length; i++) list.push({ view: picked[name][i].view, name: name, applied: false });
  }
  tracked = list;

  const summary = ELEMENTS.map(n => n + " " + picked[n].length).join(", ");
  if (summary !== lastSummary) {
    lastSummary = summary;
    log("targets:", summary);
    if (barViews.length) log("bar views:", barViews.join(", "));
  }
}

function viewKeyOf(view) {
  try { return String(view.hash()); } catch (e) { return ""; }
}

function applyItem(item) {
  try {
    const entry = displayByView[viewKeyOf(item.view)];
    if (entry) {
      if (entry.skip && item.applied) item.view.setTransform_(IDENTITY);
      item.applied = false;
      applyDisplay(entry);
      return;
    }
    const want = transformOf(current[item.name]);
    if (isIdentity(want)) {
      if (item.applied) {
        item.view.setTransform_(IDENTITY);
        item.applied = false;
      }
      return;
    }
    if (!sameTransform(item.view.transform(), want)) item.view.setTransform_(want);
    item.applied = true;
  } catch (e) {
    item.applied = false;
    logError("apply:", e);
  }
}

function applyAll() {
  if (!active) return;
  for (let i = 0; i < tracked.length; i++) applyItem(tracked[i]);
  for (let i = 0; i < displays.length; i++) applyDisplay(displays[i]);
}

function resetAll() {
  for (let i = 0; i < tracked.length; i++) {
    const item = tracked[i];
    try {
      const entry = displayByView[viewKeyOf(item.view)];
      if (entry) {
        item.applied = false;
        continue;
      }
      if (item.applied) {
        item.view.setTransform_(IDENTITY);
        item.applied = false;
      }
    } catch (e) {
      item.applied = false;
    }
  }
  for (let i = 0; i < displays.length; i++) clearDisplay(displays[i]);
}

function hasAnimations(view) {
  try {
    if (!view.respondsToSelector_("layer")) return false;
    const layer = view.layer();
    if (!layer) return false;
    if (!layer.respondsToSelector_("animationKeys")) return false;
    const keys = layer.animationKeys();
    return !!(keys && keys.length);
  } catch (e) { return false; }
}

function tick() {
  if (!active) return;
  if (!tracked.length && !displays.length) {
    scheduleDiscover(0.1);
    return;
  }
  let stale = false;
  for (let i = 0; i < tracked.length; i++) {
    const item = tracked[i];
    try {
      const entry = displayByView[viewKeyOf(item.view)];
      if (entry) {
        if (!item.view.window()) stale = true;
        continue;
      }
      const want = transformOf(current[item.name]);
      if (!item.applied && isIdentity(want)) continue;
      if (!item.view.window()) {
        stale = true;
        continue;
      }
      if (!sameTransform(item.view.transform(), want)) item.view.setTransform_(want);
    } catch (e) {
      stale = true;
    }
  }
  for (let i = 0; i < displays.length; i++) {
    const entry = displays[i];
    if (entry.skip || entry.dead) continue;
    const want = transformOf(current[entry.cat]);
    if (isIdentity(want) && !entry.applied) continue;
    const view = entry.view || existingView(entry.di);
    if (!view) continue;
    if (!entry.last) {
      applyDisplay(entry);
      continue;
    }
    let cur = null;
    try { cur = view.transform(); } catch (e) { entry.dead = true; continue; }
    if (!cur || sameTransform(cur, entry.last)) continue;
    if (displayHidden(entry.di)) continue;
    // An animation in flight owns the view's transform for now; the next tick after it ends puts ours back.
    if (hasAnimations(view)) continue;
    applyDisplay(entry);
  }
  if (stale) scheduleDiscover(0.1);
}

function scheduleDiscover(delay) {
  if (discoverPending || !active) return;
  const since = Date.now() - lastDiscoverAt;
  const wait = Math.max(delay === undefined ? 0.1 : delay, 0.6 - since / 1000);
  discoverPending = true;
  after(Math.max(0.05, wait), () => {
    discoverPending = false;
    if (!active) return;
    discover();
    applyAll();
  });
}

function installHooks() {
  const displayHooked = hook("STUIStatusBarDisplayItem", "_updateComputedTransform", (self, orig) => {
    onComputedTransform(self, orig);
  });
  if (!displayHooked) log("hook unavailable:", "STUIStatusBarDisplayItem", "_updateComputedTransform");
  const hooks = [
    ["STUIStatusBar", "layoutSubviews"],
    ["STUIStatusBarForegroundView", "layoutSubviews"],
    ["STUIStatusBarForegroundView", "didMoveToWindow"],
    ["STUIStatusBarStringView", "setText:"],
    ["STUIStatusBarStringView", "setAttributedText:"],
    ["STUIStatusBarStringView", "applyStyleAttributes:"],
  ];
  for (let i = 0; i < hooks.length; i++) {
    const ok = hook(hooks[i][0], hooks[i][1], (self, orig) => {
      orig();
      if (active) scheduleDiscover(0.1);
    });
    if (!ok) log("hook unavailable:", hooks[i][0], hooks[i][1]);
  }
}

installHooks();
discover();
applyAll();
every(1, tick);
every(12, () => {
  if (!active) return;
  discover();
  applyAll();
});

onPrefs(() => {
  current = readSettings();
  if (active) applyAll();
});

onSwitch(on => {
  active = !!on;
  if (active) {
    discover();
    applyAll();
  } else {
    resetAll();
  }
});
