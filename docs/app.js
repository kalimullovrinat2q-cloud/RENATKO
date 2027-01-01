(() => {
  "use strict";

  // Set these if the repo lives somewhere other than <user>.github.io/RENATKO/.
  const CONFIG = { repo: "", sourceUrl: "" };

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;

  const T = {
    ru: {
      title: "RENATKO — твики для jinsb",
      nAbout: "о репо", nTweak: "твик", nIdeas: "идеи", nInstall: "установка", nLinks: "ссылки", nGithub: "GitHub",
      heroBadge: "jinsb source · iOS 27",
      heroLede: "твики для jinsb — iOS 27",
      metaStatus: "source online",
      metaClock: "моё время",
      metaCount: "1 твик · 12 идей",
      menuAria: "Меню",
      ticker: [
        "StatusBarSizer 1.7",
        "часы · батарея · wi-fi · сотовая связь",
        "размер 50–200%",
        "отступы X/Y в точках",
        "классический бар + кластер Duo",
        "jinsb source",
      ],
      aboutKicker: "01 — about",
      aboutTitle: "кто такой RENATKO?",
      aboutP1: "RENATKO — репозиторий твиков для jinsb, инжектора для iOS 27 от 34306. Твики здесь — это JavaScript-скрипты, которые живут в SpringBoard: находят его вьюхи, вешают хуки и меняют то, что видно на экране.",
      aboutP2: "Один и тот же репозиторий — это сайт и источник для jinsb. GitHub Pages отдаёт папку docs/: там лежит сайт, repo.json, пакеты и иконки. Добавь адрес источника в jinsb — и твики появятся в приложении.",
      aboutP3: "Первый твик — StatusBarSizer: размер и отступы часов, батареи, Wi-Fi и сотовой связи в статус-баре. Дальше — идеи от скрытия элементов бара до лайт-версий приложений.",
      factPlatform: "Платформа",
      factFormat: "Формат", factFormatV: "jinsb source · JS",
      factInside: "В репозитории", factInsideV: "StatusBarSizer 1.7 + 12 идей",
      factLicense: "Лицензия",
      idStatus: "source online",
      idMini: "jinsb source · repo.json + пакеты",
      miniKicker: "based on",
      miniText: "Инжектор твиков для iOS 27.0–27.2.x от 34306. RENATKO собирается под его формат source: package.json, tweak.js, prefs.",
      tweakKicker: "02 — tweak",
      tweakSub: "Статус-бар на твоих условиях: каждый элемент — своего размера и на своём месте. Часы, батарея, Wi-Fi, сотовая связь.",
      segClassic: "Classic bar", segDuo: "Duo cluster", ghostLabel: "Контуры",
      tabClock: "Часы", tabBattery: "Батарея", tabWifi: "Wi-Fi", tabCellular: "Сотовая",
      labelSize: "Размер", labelX: "Отступ X", labelY: "Отступ Y",
      btnReset: "Сбросить всё",
      btnPreset: "Как на 18 Pro Max",
      presetApplied: "Пресет «как на iPhone 18 Pro Max» применён",
      presetNote: "Пресет «как на iPhone 18 Pro Max»: часы 105 %, батарея 110 %, Wi‑Fi и сотовая 105 %, отступы 0 — размеры как у 18 Pro Max, а позиции как в оригинальной iOS: часы растут влево, иконки рядом с ними остаются рядом. Для iPhone с экраном 402 pt (16 Pro / 17 / 17 Pro / 18 Pro). На самом 18 Pro Max — всё 100 % и 0.",
      tweakDesc: "Отдельный твик для статус-бара: меняет размер и отступы четырёх элементов. Всё настраивается ползунками в jinsb и применяется сразу.",
      feat1: "Размер каждого элемента: 50–200 % от оригинала",
      feat2: "Отступы X и Y в точках: до ±1000 pt по горизонтали — иконку можно перенести хоть на другую сторону бара — и ±20 pt по вертикали",
      feat3: "Изменения применяются на лету, без респринга",
      feat4: "Классический статус-бар и вертикальный кластер iPhone Duo",
      feat5: "Настройки — в Tweaks → StatusBarSizer, 12 ползунков",
      specEl: "Элемент", specSize: "Размер",
      btnInstall: "Установить", btnSource: "Исходник",
      ideasKicker: "03 — ideas",
      ideasTitle: "идеи для следующих твиков",
      ideasSub: "Что ещё можно собрать в RENATKO — от простого к сложному. StatusBarSizer уже в репо, остальное ждёт своей очереди.",
      installKicker: "04 — install",
      installTitle: "установка",
      installSub: "Пара минут: источник в jinsb, установка твика и настройка ползунками.",
      step1Title: "Установи jinsb",
      step1Text: "Нужен jinsb на iOS 27.0–27.2.x. Собери приложение из репозитория 34306/jinsb и установи IPA (arm64e, не LiveContainer).",
      step2Title: "Добавь источник",
      step2Text: "В jinsb открой вкладку Sources, нажми + и вставь адрес источника:",
      step2Hint: "Адрес — это этот же сайт: GitHub Pages отдаёт repo.json из docs/.",
      localHint: "Сайт открыт локально. После публикации на GitHub Pages здесь появится адрес вида https://USERNAME.github.io/RENATKO/.",
      step3Title: "Установи StatusBarSizer",
      step3Text: "Найди StatusBarSizer в списке источника, нажми Install, затем Inject. Твик появится во вкладке Tweaks.",
      step4Title: "Настрой под себя",
      step4Text: "Tweaks → StatusBarSizer: 12 ползунков — размер и отступы X/Y для часов, батареи, Wi-Fi и сотовой связи. Изменения применяются сразу.",
      devKicker: "для разработчика",
      devTitle: "Сборка и публикация",
      devText: "Сайт и источник живут в docs/. Включи GitHub Pages: Settings → Pages → Deploy from a branch → main → /docs. После этого адрес сайта — это и есть адрес источника для jinsb.",
      linksKicker: "05 — links", linksTitle: "ссылки",
      linkGithub: "GitHub · RENATKO", linkGithubSub: "исходники, твики, сайт",
      linkJinsbSub: "приложение, под которое всё собрано",
      linkSource: "StatusBarSizer · tweak.js", linkSourceSub: "исходник твика в репо",
      linkLicense: "Лицензия MIT", linkLicenseSub: "делай что хочешь, оставь кредит",
      footerRight: "твики для jinsb · iOS 27",
      copied: "Скопировано",
      copyFail: "Не удалось скопировать",
    },
    en: {
      title: "RENATKO — tweaks for jinsb",
      nAbout: "about", nTweak: "tweak", nIdeas: "ideas", nInstall: "install", nLinks: "links", nGithub: "GitHub",
      heroBadge: "jinsb source · iOS 27",
      heroLede: "tweaks for jinsb — iOS 27",
      metaStatus: "source online",
      metaClock: "my time",
      metaCount: "1 tweak · 12 ideas",
      menuAria: "Menu",
      ticker: [
        "StatusBarSizer 1.7",
        "clock · battery · wi-fi · cellular",
        "size 50–200%",
        "X/Y offsets in points",
        "classic bar + Duo cluster",
        "jinsb source",
      ],
      aboutKicker: "01 — about",
      aboutTitle: "what is RENATKO?",
      aboutP1: "RENATKO is a tweak repo for jinsb, the iOS 27 tweak injector by 34306. Tweaks here are JavaScript scripts that live in SpringBoard: they find its views, hook its methods and change what you see on screen.",
      aboutP2: "The same repository is both the website and the jinsb source. GitHub Pages serves the docs/ folder: the site, repo.json, packages and icons. Add the source URL to jinsb and the tweaks show up in the app.",
      aboutP3: "The first tweak is StatusBarSizer: size and offsets for the clock, battery, Wi-Fi and cellular signal in the status bar. After that come ideas from hiding bar items to app lite tweaks.",
      factPlatform: "Platform",
      factFormat: "Format", factFormatV: "jinsb source · JS",
      factInside: "In the repo", factInsideV: "StatusBarSizer 1.7 + 12 ideas",
      factLicense: "License",
      idStatus: "source online",
      idMini: "jinsb source · repo.json + packages",
      miniKicker: "based on",
      miniText: "The iOS 27.0–27.2.x tweak injector by 34306. RENATKO targets its source format: package.json, tweak.js, prefs.",
      tweakKicker: "02 — tweak",
      tweakSub: "Your status bar, your rules: every element gets its own size and position. Clock, battery, Wi-Fi, cellular.",
      segClassic: "Classic bar", segDuo: "Duo cluster", ghostLabel: "Outlines",
      tabClock: "Clock", tabBattery: "Battery", tabWifi: "Wi-Fi", tabCellular: "Cellular",
      labelSize: "Size", labelX: "Offset X", labelY: "Offset Y",
      btnReset: "Reset all",
      btnPreset: "Like 18 Pro Max",
      presetApplied: "iPhone 18 Pro Max preset applied",
      presetNote: "iPhone 18 Pro Max preset: clock 105%, battery 110%, Wi‑Fi and cellular 105%, offsets 0 — 18 Pro Max sizes with original iOS positions: the clock grows to the left and the icons next to it stay next to it. For a 402 pt iPhone (16 Pro / 17 / 17 Pro / 18 Pro). On the 18 Pro Max itself everything stays 100% and 0.",
      tweakDesc: "A standalone status bar tweak: resizes and moves four elements. Everything is set with sliders in jinsb and applies instantly.",
      feat1: "Per-element size: 50–200 % of the original",
      feat2: "X and Y offsets in points: up to ±1000 pt horizontally — enough to move an icon to the other side of the bar — and ±20 pt vertically",
      feat3: "Changes apply on the fly, no respring",
      feat4: "Classic status bar and the iPhone Duo vertical cluster",
      feat5: "Settings live in Tweaks → StatusBarSizer, 12 sliders",
      specEl: "Element", specSize: "Size",
      btnInstall: "Install", btnSource: "Source",
      ideasKicker: "03 — ideas",
      ideasTitle: "ideas for the next tweaks",
      ideasSub: "What else to build in RENATKO, from easy to ambitious. StatusBarSizer is already shipped; the rest is waiting its turn.",
      installKicker: "04 — install",
      installTitle: "install",
      installSub: "A couple of minutes: add the source to jinsb, install the tweak, tune the sliders.",
      step1Title: "Install jinsb",
      step1Text: "You need jinsb on iOS 27.0–27.2.x. Build the app from the 34306/jinsb repo and install the IPA (arm64e, not LiveContainer).",
      step2Title: "Add the source",
      step2Text: "In jinsb open the Sources tab, tap + and paste the source URL:",
      step2Hint: "The URL is this very site: GitHub Pages serves repo.json from docs/.",
      localHint: "The site is open locally. Once published on GitHub Pages, a URL like https://USERNAME.github.io/RENATKO/ shows up here.",
      step3Title: "Install StatusBarSizer",
      step3Text: "Find StatusBarSizer in the source list, tap Install, then Inject. The tweak appears in the Tweaks tab.",
      step4Title: "Make it yours",
      step4Text: "Tweaks → StatusBarSizer: 12 sliders for size and X/Y offsets of the clock, battery, Wi-Fi and cellular signal. Changes apply at once.",
      devKicker: "for developers",
      devTitle: "Build and publish",
      devText: "The site and the source live in docs/. Turn on GitHub Pages: Settings → Pages → Deploy from a branch → main → /docs. After that the site URL is the jinsb source URL.",
      linksKicker: "05 — links", linksTitle: "links",
      linkGithub: "GitHub · RENATKO", linkGithubSub: "sources, tweaks, site",
      linkJinsbSub: "the app everything is built for",
      linkSource: "StatusBarSizer · tweak.js", linkSourceSub: "the tweak source in the repo",
      linkLicense: "MIT license", linkLicenseSub: "do what you want, keep the credit",
      footerRight: "tweaks for jinsb · iOS 27",
      copied: "Copied",
      copyFail: "Could not copy",
    },
  };

  const IDEAS = [
    { n: "02", level: 1, tags: ["status bar"], title: "CleanBar", ru: "Скрывать выбранные элементы статус-бара: Wi-Fi, сотовую связь, батарею, будильник, геолокацию. Компаньон к StatusBarSizer: сначала убрать лишнее, потом подогнать размер.", en: "Hide selected status bar items: Wi-Fi, cellular, battery, alarm, location. A companion to StatusBarSizer: remove what you don't need, then resize the rest." },
    { n: "03", level: 1, tags: ["status bar"], title: "ClockLab", ru: "Часы по-своему: секунды, дата, свой формат, шрифт, вес и цвет. Расширение идей jinsb-твика 2nd.", en: "Make the clock yours: seconds, date, custom format, font, weight and colour. Extends the ideas of jinsb's 2nd." },
    { n: "04", level: 1, tags: ["status bar"], title: "BatteryLab", ru: "Процент батареи внутри или сбоку от иконки, цвет по уровню заряда, своя молния зарядки и порог предупреждения.", en: "Battery percentage inside or beside the icon, colour by charge level, a custom charging bolt and a low-battery alert." },
    { n: "05", level: 2, tags: ["status bar"], title: "StatusBarActions", ru: "Тап, двойной тап и долгое нажатие по элементам статус-бара: блокировка, скриншот, буфер обмена, запуск приложения.", en: "Tap, double tap and long press on status bar items: lock, screenshot, clipboard, open an app." },
    { n: "06", level: 2, tags: ["keyboard"], title: "KeyHaptics", ru: "Вибрация и анимация нажатия клавиш системной клавиатуры во всех приложениях. Работает через SpringBoard и вьюхи клавиатуры.", en: "Haptic feedback and press animations for system keyboard keys in every app, through SpringBoard and keyboard views." },
    { n: "07", level: 2, tags: ["system"], title: "VolumeHUD", ru: "Компактный HUD громкости и яркости вместо системного: тонкая полоска у края и плавная анимация без перекрытия экрана.", en: "A compact volume and brightness HUD instead of the system one: a thin bar at the edge, smooth animation, no full-screen overlay." },
    { n: "08", level: 1, tags: ["home screen"], title: "DockStyle", ru: "Прозрачность, радиус, размытие и размер дока; сколько иконок влезает и как далеко док от края.", en: "Dock opacity, corner radius, blur and size; how many icons fit and how far the dock sits from the edge." },
    { n: "09", level: 1, tags: ["system"], title: "ChargeFX", ru: "Реакция на подключение зарядки: анимация, звук, вибрация и уведомление, когда батарея заряжена.", en: "React to plugging in the charger: animation, sound, haptics and a notification when the battery is full." },
    { n: "10", level: 1, tags: ["system"], title: "Screenshot+", ru: "Скриншоты без превью, сразу в буфер обмена, со своим именем файла и папкой.", en: "Screenshots without the preview, straight to the clipboard, with custom file names and folder." },
    { n: "11", level: 2, tags: ["apps"], title: "AppLite", ru: "Серия лайт-твиков через поле app в package.json: Spotify без баннеров, Instagram без Reels, Telegram без историй.", en: "A series of app lite tweaks via the app field in package.json: Spotify without banners, Instagram without Reels, Telegram without stories." },
    { n: "12", level: 2, tags: ["home screen"], title: "IconTuner", ru: "Размер иконок и подписей, число колонок и рядов, расстояние между иконками на домашнем экране.", en: "Icon and label sizes, columns and rows, spacing between icons on the home screen." },
    { n: "13", level: 3, tags: ["dynamic island"], title: "LiveIsland", ru: "Свои данные вокруг Dynamic Island: скорость сети, батарея, дата или погода в компактном виде.", en: "Your own data around the Dynamic Island: network speed, battery, date or weather in a compact form." },
  ];
  const LEVELS = ["easy", "medium", "hard"];

  let lang = "ru";
  try { lang = localStorage.getItem("renatko-lang") || "ru"; } catch (e) { /* private mode */ }
  if (!T[lang]) lang = "ru";

  const $ = (sel, scope) => (scope || document).querySelector(sel);
  const $$ = (sel, scope) => Array.from((scope || document).querySelectorAll(sel));

  function detectSourceUrl() {
    if (CONFIG.sourceUrl) return CONFIG.sourceUrl;
    if (location.protocol === "file:") return "https://USERNAME.github.io/RENATKO/";
    let p = location.pathname;
    if (p.endsWith("/index.html")) p = p.slice(0, -"index.html".length);
    if (!p.endsWith("/")) p += "/";
    return location.origin + p;
  }

  function detectRepoUrl() {
    if (CONFIG.repo) return CONFIG.repo.replace(/\/+$/, "");
    const host = location.hostname;
    if (/\.github\.io$/i.test(host)) {
      const user = host.split(".")[0];
      const seg = location.pathname.split("/").filter(Boolean)[0];
      return seg ? `https://github.com/${user}/${seg}` : `https://github.com/${user}`;
    }
    return "https://github.com";
  }

  const sourceUrl = detectSourceUrl();
  const repoUrl = detectRepoUrl();
  const isLocal = location.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  function wireLinks() {
    $$("[data-source-url]").forEach((el) => { el.textContent = sourceUrl; });
    $$("[data-repo-link]").forEach((el) => {
      const kind = el.dataset.repoLink;
      if (kind === "tweak") el.href = `${repoUrl}/blob/main/source/tweaks/StatusBarSizer/tweak.js`;
      else if (kind === "license") el.href = `${repoUrl}/blob/main/LICENSE`;
      else if (kind === "readme") el.href = `${repoUrl}/blob/main/README.md`;
      else el.href = repoUrl;
    });
    const hint = $("#local-hint");
    if (hint && isLocal) hint.hidden = false;
  }

  // ---------- toast + copy ----------
  let toastTimer = 0;
  function toast(message) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 1700);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fall through */ }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  function flashCopied(btn) {
    if (!btn) return;
    btn.classList.add("copied");
    setTimeout(() => btn.classList.remove("copied"), 1400);
  }

  // ---------- ticker ----------
  function renderTicker() {
    const track = $("#ticker-track");
    if (!track) return;
    const items = T[lang].ticker;
    const html = items.map((text) => `<span class="ticker-item"><svg><use href="#i-spark"/></svg>${text}</span>`).join("");
    track.innerHTML = html + html;
  }

  // ---------- ideas ----------
  function renderIdeas() {
    const grid = $("#ideas-grid");
    if (!grid) return;
    grid.innerHTML = IDEAS.map((idea, i) => {
      const delay = Math.min(i, 8) * 55;
      return `<article class="card idea spot rv" style="--d:${delay}ms">
        <div class="idea-top">
          <span class="idea-num">${idea.n}</span>
          <span class="idea-level" data-level="${idea.level}"><i></i><i></i><i></i><span>${LEVELS[idea.level - 1]}</span></span>
        </div>
        <div class="idea-tags">${idea.tags.map((t) => `<span class="chip">${t}</span>`).join("")}</div>
        <h3 class="idea-title">${idea.title}</h3>
        <p class="idea-text">${idea[lang]}</p>
      </article>`;
    }).join("");
    observeReveals(grid);
  }

  // ---------- reveal on scroll ----------
  let revealObserver = null;
  function observeReveals(scope) {
    if (!("IntersectionObserver" in window) || reduceMotion) {
      $$(".rv", scope).forEach((el) => el.classList.add("in"));
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("in");
          revealObserver.unobserve(entry.target);
        }
      }, { threshold: 0.1, rootMargin: "0px 0px -6% 0px" });
    }
    $$(".rv:not(.in)", scope).forEach((el) => revealObserver.observe(el));
  }

  // ---------- hero ----------
  let typeTimer = 0;
  function splitName() {
    const el = $("#hero-name");
    if (!el) return;
    const text = el.dataset.text || el.textContent.trim();
    if (reduceMotion) { el.textContent = text; return; }
    el.innerHTML = Array.from(text).map((ch, i) => `<span class="ltr" style="--i:${i}">${ch}</span>`).join("");
  }

  function typeLede() {
    const el = $("#typed");
    if (!el) return;
    const text = T[lang].heroLede;
    clearInterval(typeTimer);
    if (reduceMotion) { el.textContent = text; return; }
    el.textContent = "";
    let i = 0;
    typeTimer = setInterval(() => {
      i += 1;
      el.textContent = text.slice(0, i);
      if (i >= text.length) clearInterval(typeTimer);
    }, 44);
  }

  function wireTilt() {
    const hero = $(".hero");
    const name = $("#hero-name");
    const sky = $(".sky");
    if (!hero || !name || reduceMotion || !finePointer) return;
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      const rx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      const ry = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      name.style.setProperty("--rx", rx.toFixed(3));
      name.style.setProperty("--ry", ry.toFixed(3));
      if (sky) {
        sky.style.setProperty("--px", rx.toFixed(3));
        sky.style.setProperty("--py", ry.toFixed(3));
      }
    });
    hero.addEventListener("pointerleave", () => {
      name.style.setProperty("--rx", "0");
      name.style.setProperty("--ry", "0");
      if (sky) { sky.style.setProperty("--px", "0"); sky.style.setProperty("--py", "0"); }
    });
  }

  function tickClock() {
    const el = $("#clock");
    if (!el) return;
    const now = new Date();
    el.textContent = now.toLocaleTimeString(lang === "ru" ? "ru-RU" : "en-GB", { hour: "2-digit", minute: "2-digit" });
  }

  // ---------- starfield ----------
  function startStars() {
    const canvas = $("#stars");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let w = 0, h = 0, stars = [], shooting = null, frame = 0, raf = 0, running = true, nextShot = 180;

    function build() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.max(70, Math.min(230, Math.round((w * h) / 11000)));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 1.05 + 0.3,
        a: Math.random() * 0.45 + 0.22,
        amp: Math.random() * 0.32 + 0.08,
        sp: Math.random() * 0.0018 + 0.0005,
        ph: Math.random() * Math.PI * 2,
        vx: (Math.random() - 0.5) * 0.05,
        big: Math.random() < 0.07,
      }));
    }

    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#f4f3f1";
      for (const s of stars) {
        const alpha = Math.max(0.07, s.a + Math.sin(t * s.sp + s.ph) * s.amp);
        if (!reduceMotion) {
          s.x += s.vx;
          if (s.x < -3) s.x = w + 3;
          if (s.x > w + 3) s.x = -3;
        }
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        if (s.big) {
          ctx.globalAlpha = alpha * 0.32;
          ctx.fillRect(s.x - s.r * 4, s.y - 0.4, s.r * 8, 0.8);
          ctx.fillRect(s.x - 0.4, s.y - s.r * 4, 0.8, s.r * 8);
        }
      }
      if (shooting) {
        const k = shooting.life / shooting.max;
        const alpha = Math.sin(k * Math.PI) * 0.85;
        const grad = ctx.createLinearGradient(shooting.x, shooting.y, shooting.x - shooting.vx * 12, shooting.y - shooting.vy * 12);
        grad.addColorStop(0, `rgba(244,243,241,${alpha.toFixed(3)})`);
        grad.addColorStop(1, "rgba(244,243,241,0)");
        ctx.globalAlpha = 1;
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(shooting.x, shooting.y);
        ctx.lineTo(shooting.x - shooting.vx * 12, shooting.y - shooting.vy * 12);
        ctx.stroke();
        shooting.x += shooting.vx;
        shooting.y += shooting.vy;
        shooting.life += 1;
        if (shooting.life >= shooting.max) shooting = null;
      }
      ctx.globalAlpha = 1;
    }

    function step() {
      if (!running) return;
      frame += 1;
      if (!shooting && frame > nextShot) {
        shooting = {
          x: w * (0.15 + Math.random() * 0.65),
          y: h * (0.04 + Math.random() * 0.3),
          vx: 4.2 + Math.random() * 2.2,
          vy: 1.9 + Math.random() * 1.2,
          life: 0,
          max: 46 + Math.floor(Math.random() * 22),
        };
        nextShot = frame + 260 + Math.floor(Math.random() * 320);
      }
      draw(frame);
      raf = requestAnimationFrame(step);
    }

    build();
    if (reduceMotion) {
      draw(0);
    } else {
      step();
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          running = false;
          cancelAnimationFrame(raf);
        } else if (!running) {
          running = true;
          raf = requestAnimationFrame(step);
        }
      });
    }
    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        build();
        if (reduceMotion) draw(0);
      }, 120);
    });
  }

  // ---------- interactive preview ----------
  const ELEMENTS = ["clock", "battery", "wifi", "cellular"];
  const RANGES = {
    size: { min: 50, max: 200, step: 5, def: 100 },
    x: { min: -1000, max: 1000, step: 1, def: 0 },
    y: { min: -20, max: 20, step: 1, def: 0 },
  };
  const PRESETS = {
    promax: {
      clock: { size: 105, x: 0, y: 0 },
      battery: { size: 110, x: 0, y: 0 },
      wifi: { size: 105, x: 0, y: 0 },
      cellular: { size: 105, x: 0, y: 0 },
    },
  };
  const state = {};
  for (const el of ELEMENTS) state[el] = { size: 100, x: 0, y: 0 };
  let activeEl = "clock";

  function slotsOf(el) { return $$(`.sb-slot[data-el="${el}"]`); }
  const slotCache = {};
  for (const el of ELEMENTS) slotCache[el] = slotsOf(el);

  function applyElement(el) {
    const s = state[el];
    const scale = (s.size / 100).toFixed(4);
    const x = s.x.toFixed(2);
    const y = s.y.toFixed(2);
    for (const slot of slotCache[el]) {
      slot.style.setProperty("--s", scale);
      slot.style.setProperty("--x", x);
      slot.style.setProperty("--y", y);
    }
  }

  const fmt = {
    size: (v) => `${v}%`,
    x: (v) => `${v > 0 ? "+" : ""}${v} pt`,
    y: (v) => `${v > 0 ? "+" : ""}${v} pt`,
  };

  function readoutText() {
    const s = state[activeEl];
    return `{ "${activeEl}Size": ${s.size}, "${activeEl}X": ${s.x}, "${activeEl}Y": ${s.y} }`;
  }

  function paintSlider(input, value) {
    const min = Number(input.min), max = Number(input.max);
    const pct = ((value - min) / (max - min)) * 100;
    input.style.setProperty("--pct", `${pct}%`);
  }

  function syncControls() {
    for (const key of ["size", "x", "y"]) {
      const input = $(`#ctl-${key}`);
      const out = $(`#out-${key}`);
      const value = state[activeEl][key];
      if (input) { input.value = String(value); paintSlider(input, value); }
      if (out) out.textContent = fmt[key](value);
    }
    const readout = $("#readout");
    if (readout) readout.textContent = readoutText();
  }

  function wirePreview() {
    const stage = $("#stage");
    if (!stage) return;
    for (const el of ELEMENTS) applyElement(el);

    $$(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.mode;
        stage.dataset.mode = mode;
        $$(".seg-btn").forEach((b) => {
          const on = b === btn;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-selected", on ? "true" : "false");
        });
      });
    });

    const ghost = $("#ghost");
    if (ghost) {
      ghost.addEventListener("change", () => stage.classList.toggle("show-ghost", ghost.checked));
    }

    $$(".el-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        activeEl = tab.dataset.el;
        $$(".el-tab").forEach((b) => {
          const on = b === tab;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-selected", on ? "true" : "false");
        });
        syncControls();
      });
    });

    for (const key of ["size", "x", "y"]) {
      const input = $(`#ctl-${key}`);
      if (!input) continue;
      input.addEventListener("input", () => {
        const value = Number(input.value);
        state[activeEl][key] = value;
        paintSlider(input, value);
        const out = $(`#out-${key}`);
        if (out) out.textContent = fmt[key](value);
        const readout = $("#readout");
        if (readout) readout.textContent = readoutText();
        applyElement(activeEl);
      });
    }

    const reset = $("#reset");
    if (reset) {
      reset.addEventListener("click", () => {
        for (const el of ELEMENTS) {
          state[el].size = RANGES.size.def;
          state[el].x = RANGES.x.def;
          state[el].y = RANGES.y.def;
          applyElement(el);
        }
        syncControls();
      });
    }

    const preset = $("#preset-promax");
    if (preset) {
      preset.addEventListener("click", () => {
        for (const el of ELEMENTS) {
          const p = PRESETS.promax[el];
          state[el].size = p.size;
          state[el].x = p.x;
          state[el].y = p.y;
          applyElement(el);
        }
        syncControls();
        toast(T[lang].presetApplied);
      });
    }

    const copyReadout = $("#copy-readout");
    if (copyReadout) {
      copyReadout.addEventListener("click", async () => {
        const ok = await copyText(readoutText());
        flashCopied(copyReadout);
        toast(ok ? T[lang].copied : T[lang].copyFail);
      });
    }

    syncControls();
  }

  // ---------- misc wiring ----------
  function wireCopyButtons() {
    $$("[data-copy-source]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const ok = await copyText(sourceUrl);
        flashCopied(btn);
        toast(ok ? T[lang].copied : T[lang].copyFail);
      });
    });
  }

  function wireSpotlight() {
    document.addEventListener("pointermove", (e) => {
      if (!finePointer) return;
      const target = e.target instanceof Element ? e.target.closest(".spot") : null;
      if (!target) return;
      const r = target.getBoundingClientRect();
      target.style.setProperty("--mx", `${Math.round(e.clientX - r.left)}px`);
      target.style.setProperty("--my", `${Math.round(e.clientY - r.top)}px`);
    });
  }

  function wireHeader() {
    const bar = $("#bar");
    const onScroll = () => { if (bar) bar.classList.toggle("scrolled", window.scrollY > 20); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    const menu = $("#menu");
    const dock = $("#dock");
    if (menu && dock) {
      const setOpen = (open) => {
        document.body.classList.toggle("menu-open", open);
        menu.setAttribute("aria-expanded", open ? "true" : "false");
      };
      menu.addEventListener("click", (e) => {
        e.stopPropagation();
        setOpen(!document.body.classList.contains("menu-open"));
      });
      dock.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
      document.addEventListener("click", (e) => {
        if (!document.body.classList.contains("menu-open")) return;
        if (!dock.contains(e.target) && e.target !== menu) setOpen(false);
      });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
      window.addEventListener("resize", () => { if (window.innerWidth > 880) setOpen(false); });
    }
  }

  function applyLang(next, initial) {
    lang = T[next] ? next : "ru";
    try { localStorage.setItem("renatko-lang", lang); } catch (e) { /* ignore */ }
    document.documentElement.lang = lang;
    document.title = T[lang].title;
    for (const el of $$("[data-i18n]")) {
      const key = el.dataset.i18n;
      const value = T[lang][key];
      if (typeof value === "string") el.textContent = value;
    }
    const langBtn = $("#lang");
    if (langBtn) {
      langBtn.textContent = lang === "ru" ? "EN" : "RU";
      langBtn.setAttribute("aria-label", lang === "ru" ? "Switch to English" : "Переключить на русский");
    }
    const menuBtn = $("#menu");
    if (menuBtn) menuBtn.setAttribute("aria-label", T[lang].menuAria);
    renderTicker();
    renderIdeas();
    typeLede();
    tickClock();
    if (!initial) {
      const readout = $("#readout");
      if (readout) readout.textContent = readoutText();
    }
  }

  // ---------- boot ----------
  splitName();
  wireLinks();
  wireCopyButtons();
  wireHeader();
  wirePreview();
  wireSpotlight();
  wireTilt();
  startStars();
  observeReveals();
  tickClock();
  setInterval(tickClock, 1000);
  applyLang(lang, true);

  const langBtn = $("#lang");
  if (langBtn) {
    langBtn.addEventListener("click", () => applyLang(lang === "ru" ? "en" : "ru", false));
  }
})();
