# RENATKO

Твики для [jinsb](https://github.com/34306/jinsb) — инжектора для iOS 27.0–27.2.x от 34306.

Репозиторий одновременно — **сайт** (GitHub Pages из `docs/`) и **источник для jinsb**: в `docs/` лежат `repo.json`, пакеты и иконки, поэтому один и тот же адрес открывается в браузере и добавляется в jinsb как источник.

- Сайт: https://kalimullovrinat2q-cloud.github.io/RENATKO/
- Репозиторий: https://github.com/kalimullovrinat2q-cloud/RENATKO
- Источник для jinsb: тот же адрес, что у сайта
- Первый твик: **StatusBarSizer 1.7** — размер и отступы часов, батареи, Wi-Fi и сотовой связи в статус-баре

## Что внутри

| Путь | Что это |
|---|---|
| `source/` | исходники твиков: `source.json`, `tweaks/<Name>/package.json`, `tweak.js`, `icon.png` |
| `tools/build.mjs` | собирает `source/` в `docs/` (`repo.json`, `packages/`, `icons/`) — Node, без зависимостей; формат совпадает с `tools/make_source.py` из jinsb |
| `tools/icons.mjs` | рисует иконки PNG без зависимостей |
| `tests/` | тесты твика на фейковом SpringBoard + проверка, что `docs/` собран из актуальных исходников |
| `docs/` | сайт и собранный источник для GitHub Pages (`index.html`, `styles.css`, `app.js`, `repo.json`, `packages/`, `icons/`) |
| `.github/workflows/ci.yml` | CI: `node tools/build.mjs --check` и `node --test` |

## Установка

1. Установи **jinsb** на iOS 27.0–27.2.x: собери IPA из [34306/jinsb](https://github.com/34306/jinsb) (arm64e, не LiveContainer).
2. В jinsb открой **Sources** → **+** → вставь адрес источника: `https://kalimullovrinat2q-cloud.github.io/RENATKO/`.
3. Найди **StatusBarSizer** → **Install** → **Inject**.
4. **Tweaks → StatusBarSizer** — 12 ползунков.

## StatusBarSizer

Отдельный твик для статус-бара. Для каждого элемента — часов, батареи, Wi-Fi и сотовой связи — свои размер и отступы:

| Настройка | Ключ | Диапазон | По умолчанию |
|---|---|---|---|
| Размер | `clockSize`, `batterySize`, `wifiSize`, `cellularSize` | 50–200 % | 100 % |
| Отступ X | `clockX`, `batteryX`, `wifiX`, `cellularX` | −1000…+1000 pt | 0 |
| Отступ Y | `clockY`, `batteryY`, `wifiY`, `cellularY` | −20…+20 pt | 0 |

100 % — оригинальный размер. Отрицательный X двигает элемент влево, положительный — вправо; отрицательный Y — вверх, положительный — вниз. Изменения применяются сразу, без респринга.

Отступ X — до ±1000 pt: этого хватает, чтобы перенести иконку на другую сторону бара. Например, чтобы поставить Wi‑Fi рядом с часами, сдвинь Wi‑Fi по X влево: около −260 pt на экране 402 pt в портрете и около −700…−800 pt в ландшафте (на широком экране). Иконка рисуется поверх остальных элементов бара; её размер и остальные элементы не меняются.

### Пресет «как на iPhone 18 Pro Max»

На сайте в превью есть кнопка **«Как на 18 Pro Max»** — она выставляет значения ниже одним нажатием.

| Ползунок | Значение |
|---|---|
| Часы · размер | 105 % |
| Часы · отступ X | 0 |
| Часы · отступ Y | 0 |
| Батарея · размер | 110 % |
| Батарея · отступ X | 0 |
| Батарея · отступ Y | 0 |
| Wi‑Fi · размер | 105 % |
| Wi‑Fi · отступ X | 0 |
| Wi‑Fi · отступ Y | 0 |
| Сотовая · размер | 105 % |
| Сотовая · отступ X | 0 |
| Сотовая · отступ Y | 0 |

Пресет рассчитан на обычный iPhone с экраном 402 pt (16 Pro / 17 / 17 Pro / 18 Pro) на iOS 27.0–27.1 и повторяет размеры 18 Pro Max (440 pt), не меняя позиции элементов:

- Элементы статус-бара у 18 Pro Max крупнее (iOS 27 UI Kit): батарея 32×15 против 29,3×13,7 pt (+9–10 %), Wi‑Fi 20,7×15,3 против 19,3×14,3 pt (+7 %), сотовая 20,3×16,3 против 20,3×15 pt (+9 % по высоте), время 18,67 против 17,67 pt (+5,7 %). Отсюда 110 % батарее и 105 % часам, Wi‑Fi и сотовой.
- Отступы X не используются: иконки около часов (Focus / «Не беспокоить», тихий режим, сон, Live Activity) должны стоять рядом с часами как в оригинальной iOS. Часы масштабируются вокруг правого края и растут влево, иконки рядом с ними — вокруг левого края и растут вправо, поэтому зазор между ними остаётся оригинальным. Сдвиг X — только если нужно подвинуть элемент вручную.
- На самом 18 Pro Max (и других Pro Max с экраном 440 pt) ничего менять не нужно: 100 % и 0 — это уже эталон.
- На iPhone Duo статус-бар вертикальный: для «крупнее как на Pro Max» подойдут те же размеры 105 / 110 / 105 / 105 % и отступы 0.
- Если на устройстве iOS 27.2, где Apple вернула уменьшенные иконки, а нужен именно уменьшенный вид — альтернатива: часы 95 %, батарея 95 %, Wi‑Fi 95–100 %, сотовая 95 %, отступы 0.

### Как устроен твик

- Написан на JavaScript под API jinsb: `views`, `hook`, `pref`, `onPrefs`, `onSwitch`, `after`, `every`, `log`.
- **Поиск элементов.** Обходит дерево `STUIStatusBar` → `STUIStatusBarForegroundView` и классифицирует вьюхи по имени класса (`…Battery…`, `…Wifi…`, `…Cellular…`, `…Signal…`). Часы определяются по тексту: `19:43`, `5:48 PM`, `17.48`, `7.40.55 PM`, двухстрочные `19:43\nMon 28/12/2026`. Если элемент лежит вне дерева статус-бара — ищется по известным классам (`STUIStatusBarStaticBatteryView`, `STUIStatusBarBatteryView`, `STUIStatusBarWifiSignalIconView`, `STUIStatusBarWifiView`, `STUIStatusBarCellularSignalView` и т. п.). На iPhone Duo, где элементы кластера могут быть `STUIStatusBarImageView`, тип берётся из `accessibilityIdentifier` / `accessibilityLabel` (в том числе русских: «Сотовые данные», «Батарея», «Заряд», «Часы», «Время»). Индикатор тихого режима (колокольчик рядом с часами) считается частью часов и едет вместе с ними; подпись сети (`5G`, `5G+`, `5GA`, `LTE`) и вид `STUIStatusBarDualCellularSignalView` — часть сотовой связи.
- **Только внешний элемент.** Процент батареи внутри `STUIStatusBarBatteryView` и полоски сигнала внутри `STUIStatusBarWifiView` не масштабируются дважды: выбирается самый внешний подходящий предок.
- **Трансформация, а не frame.** Auto Layout статус-бара не трогается: каждому элементу выставляется `CGAffineTransform` (масштаб + сдвиг в точках). Часы масштабируются вокруг правого края, иконки рядом с ними — вокруг левого, остальные элементы — вокруг центра. В iOS 26/27 вьюха статус-бара принадлежит `STUIStatusBarDisplayItem`, который в `-[STUIStatusBarDisplayItem _updateComputedTransform]` сам считает её трансформацию (`dynamicScale × viewTransform × transform`, а у скрытого элемента — `dynamicHidingTransform`) и пишет её во вьюху. Твик не трогает состояние display item'а: сразу после оригинала он домножает свою трансформацию на то, что SpringBoard уже поставил вьюхе. Поэтому собственные анимации SpringBoard (Dynamic Island, Control Center, переходы между приложениями) работают как задумано, а любая пересборка статус-бара — включая сброс в identity в `-[STUIStatusBar _fixupDisplayItemAttributes]` — тут же возвращает размеры и сдвиги на место. Если display item'а нет (кластер Duo, старые бары), трансформация ставится вьюхе напрямую через `setTransform:`.
- **Поиск по display item'ам.** Идентификатор display item'а выглядит как `STUIStatusBarTimeItem/time.time` (класс item'а + строка), а регион — `leading` или `trailing` (`-[STUIStatusBarDisplayItem region]` → `identifier`). Всё, что лежит в регионе `leading` (часы, тихий режим, Focus / «Не беспокоить» / сон, геолокация, имя оператора, Live Activity), едет и масштабируется вместе с часами — как в оригинальной раскладке iOS, даже если идентификатор иконки незнакомый, а вьюха — обычный `STUIStatusBarImageView`. Остальные элементы определяются по идентификатору: все `STUIStatusBarIndicator*Item` — иконки рядом с часами, `…CellularItem/type` — «5G+», `…CellularItem/signalStrength` — dual-SIM полоски (едут с сотовой связью), `…BatteryItem/percent` — процент батареи. Неизвестные элементы региона `trailing` не трогаются. Хук на `_updateComputedTransform` домножает нашу трансформацию сразу после того, как SpringBoard посчитал свою, поэтому новые статус-бары (бар страницы приложения) получают размеры сразу при создании.
- **Центр управления и шторка.** Бар в шторке, на экране блокировки и в расширенном Центре управления получает **те же размеры**, что и основной бар, но **без отступов X/Y** и с масштабом вокруг центра — его иконки остаются в своих стеклянных капсулах и не улетают за край панели. Оверлей определяется по классам вьюх (`…ControlCenter…`, `…CCUI…`, `…CCUIHeaderPocketView…`, `…CoverSheet…`, `…NotificationCenter…`, `…LockScreen…`), классу окна, цепочке его `rootViewController` (например, `CCUIMainViewController`), а также по самому бару: `STUIStatusBar` в режиме `mode != 0` — это расширенный бар Центра управления (его элементы лежат в регионах `expanded…`). Состояние «оверлей» пересчитывается, когда бар переезжает в другое окно, и раз в 4 секунды: пока бар в шторке или Центре управления, к нему применяются только размеры, а когда он возвращается на главный экран — размеры и отступы снова (в логе видно `overlay: …` и `plain: …`). Вьюхи без окна (бар ещё строится или переезжает) не трогаются.
- **Обновления.** Хуки на `layoutSubviews`, `didMoveToWindow` и `setMode:` у `STUIStatusBar`, на `layoutSubviews` / `didMoveToWindow` у `STUIStatusBarForegroundView` и на `setText:` / `setAttributedText:` / `applyStyleAttributes:` у `STUIStatusBarStringView` запускают отложенный повторный поиск и перепроверку оверлеев. Хук на `setDynamicallyHidden:` у `STUIStatusBarDisplayItem` сразу возвращает размеры и отступы элементу, который снова стал видимым (бар выходит из-за шторки или Центра управления) — без кадра со стоковым баром. Четыре раза в секунду тик восстановления проверяет, что трансформация на месте: если SpringBoard переписал трансформацию вьюхи напрямую (не через display item) и её сейчас не анимирует (анимация `opacity` не мешает, ждём только анимацию самой трансформации), наша трансформация возвращается сразу. Раз в секунду тик проверяет, что элементы всё ещё в окне, и пересчитывает «оверлей»; раз в 12 секунд — страховочный поиск (например, после пересборки статус-бара).
- **Выключение и нейтральные значения.** `onSwitch(false)` возвращает `CGAffineTransformIdentity`. Если все значения нейтральные (100 %, 0, 0), твик вообще не трогает `transform` вьюх, чтобы не мешать системным анимациям статус-бара.
- **Лог.** В логе jinsb видно, что нашлось: `[JS com.renatko.statusbarsizer] targets: clock 1, battery 1, wifi 1, cellular 1`, список вьюх статус-бара строкой `bar views: …`, а также по строке `item: <идентификатор> | <регион> [mode N] | <класс вьюхи> <класс окна>[/<rootViewController>] [lvl=N] <кадр> | <элемент / overlay <элемент> / unused>` на каждый встреченный display item — по ней видно, как называются иконки режимов, в каком регионе, окне и с каким root view controller живёт бар и где стоит вьюха. Строки `overlay: <идентификатор> | <причина>` и `plain: <идентификатор>` показывают, когда бар считается оверлеем и когда снова основным. Ошибки, если случатся, пишутся один раз строкой `display error: …`.

### Проверка и ограничения

- Логика твика проверяется в `tests/tweak.test.mjs` на фейковом SpringBoard: классический бар, классы iOS 27 (`STUIStatusBarStaticBatteryView`, `STUIStatusBarWifiSignalIconView`), кластер Duo с `STUIStatusBarImageView` и подсказками, часы разных форматов, пересборка статус-бара, выключение/включение, сброс к нейтральным значениям, зажим значений, а также `STUIStatusBarDisplayItem`: сброс `transform` как в `_fixupDisplayItemAttributes`, анимации Dynamic Island (`dynamicScale` / `dynamicHiding`), собственная анимация SpringBoard через `viewTransform` (твик её не перезаписывает), новые бары, созданные после включения твика, классификация по идентификатору (колокольчик, Wi-Fi, «5G+», dual-SIM, иконки режимов Focus / «Не беспокоить» / сон / тихий режим), неактивные и посторонние display item'ы, восстановление трансформации тиком после прямой перезаписи вьюхи (и пропуск, пока идёт анимация), пропуск баров Control Center / Cover Sheet, классификация по региону `leading` (любая иконка рядом с часами, даже с незнакомым идентификатором, едет с часами; неизвестный элемент `trailing` не трогается), якорь масштаба (часы растут влево, иконки рядом — вправо, зазор не меняется), оверлейные бары (Центр управления по `CCUIHeaderPocketView` / `CCUIStatusBar` / `CCUIMainViewController` и по глубокой цепочке супервью, расширенный бар по `STUIStatusBar` mode 1 и регионам `expanded…`, шторка / экран блокировки) получают только размеры без отступов, возврат бара из Центра управления обратно (`overlay` → `plain`) с полными отступами, восстановление трансформации за 0,25 с, немедленный возврат трансформации при `setDynamicallyHidden:NO`, большой отступ X (иконка переносится на другую сторону бара, значения зажимаются в ±1000 pt), а также пресет сайта без отступов X.
- На живом iPhone твик не запускался: в среде, где он собирался, нет Xcode и устройства. Если на конкретной сборке iOS 27 элементы не находятся (`targets: clock 0, …` в логе) — добавь реальные имена классов в `FALLBACK` в `tweak.js` или подсказки в `accessibilityIdentifier`.
- Масштаб визуальный: соседние элементы не раздвигаются. Часы растут влево, иконки рядом с ними — вправо, поэтому зазор между ними остаётся оригинальным; для ручного сдвига есть отступы X/Y.

## Идеи для следующих твиков

Те же 12 идей с карточками и сложностью — на сайте в разделе «Идеи».

1. **CleanBar** *(easy, status bar)* — скрывать выбранные элементы статус-бара: Wi-Fi, сотовую связь, батарею, будильник, геолокацию. Компаньон к StatusBarSizer: переиспользуй поиск вьюх и ставь `setHidden:` / `setAlpha:`; настройки — `switch` на каждый элемент.
2. **ClockLab** *(easy, status bar)* — свои часы: секунды, дата, формат, шрифт, вес, цвет. Хуки `STUIStatusBarStringView` `setText:` / `setAttributedText:` / `applyStyleAttributes:`, как в `tweak_sources/2nd/stay.js` из jinsb; собирай `NSAttributedString` через `cls("NSAttributedString")`.
3. **BatteryLab** *(easy, status bar)* — процент внутри или сбоку от иконки, цвет по уровню заряда, своя молния, порог предупреждения. Хук `STUIStatusBarBatteryView` `setBatteryState:` (или тик раз в секунду) + своя `UILabel` рядом, как NetHUD добавляет свои вьюхи в SpringBoard.
4. **StatusBarActions** *(medium, status bar)* — тап, двойной тап и долгое нажатие по элементам: блокировка, скриншот, буфер, запуск приложения. Включи `setUserInteractionEnabled_(true)` на найденных вьюхах и хукай `touchesEnded:withEvent:` / `hitTest:withEvent:`; действие — через `cls("UIApplication").sharedApplication().openURL_` или системные контроллеры SpringBoard.
5. **KeyHaptics** *(medium, keyboard)* — вибрация и анимация нажатия клавиш. Клавиатура живёт в процессе приложения, поэтому твик ставится через `"app"` в `package.json` и вкладку Apps в jinsb; хукай клавиатурные вьюхи (`UIKBKeyView` / `UIKeyboardImpl`) и дёргай вибрацию.
6. **VolumeHUD** *(medium, system)* — компактный HUD громкости и яркости вместо системного. Найди вьюхи системного HUD в окнах SpringBoard (`views("…VolumeHUD…")`), скрой их и покажи своё окно поверх (уровень как у NetHUD — `100000000`) с тонкой полоской и анимацией.
7. **DockStyle** *(easy, home screen)* — прозрачность, радиус, размытие и размер дока, число иконок. В jinsb уже есть работа с `SBFloatingDockView` / `SBFloatingDockPlatterView` (ClearDock, Dock5) — начни с `layer().setCornerRadius_` и `setAlpha:`.
8. **ChargeFX** *(easy, system)* — реакция на подключение зарядки: анимация, звук, вибрация, уведомление о 100 %. Лови изменение состояния батареи (хук `STUIStatusBarBatteryView` `setBatteryState:` или тик) и показывай свою вьюху в окне поверх, как NetHUD.
9. **Screenshot+** *(easy, system)* — скриншоты без превью, сразу в буфер, своё имя файла и папка. Хукай менеджер скриншотов SpringBoard и `cls("UIPasteboard").generalPasteboard().setImage_`.
10. **AppLite** *(medium, apps)* — серия лайт-твиков через `"app": "<bundle id>"`: Spotify без баннеров, Instagram без Reels, Telegram без историй. В jinsb есть готовые примеры (`source/tweaks/YouTubeLite`, `TikTokLite`, `FacebookPlusLite`): `filter(...)` для рекламы, `always(...)` для методов-заглушек, `hook(...)` для логики.
11. **IconTuner** *(medium, home screen)* — размер иконок и подписей, колонки, ряды, расстояние. Быстрый старт — трансформации `SBIconView` как в StatusBarSizer; сетка — через `SBIconListGridLayout` / `SBIconListView` (в jinsb есть большой пример — Atria).
12. **LiveIsland** *(hard, dynamic island)* — свои данные вокруг Dynamic Island: скорость сети, батарея, дата, погода. Самое сложное: активити и вьюхи острова принадлежат отдельным сценам SpringBoard; смотри, как NetHUD ищет кластеры статус-бара по окнам и сценам.

## Разработка

```bash
node tools/build.mjs          # source/ → docs/repo.json, docs/packages/, docs/icons/
node tools/icons.mjs          # перерисовать иконки
node --test            # тесты твика + проверка сборки
node tools/build.mjs --check  # убедиться, что docs/ не отстал от source/
```

Нужен только Node.js 20+ (проверено на Node 26), без `npm install`.

**Новый твик:** создай `source/tweaks/<Name>/package.json` и `tweak.js` (по образцу `source/tweaks/StatusBarSizer`), при желании `icon.png`, затем `node tools/build.mjs`. Формат описан в `source_template/README.md` из jinsb: `package.json` (`id`, `name`, `version`, `author`, `section`, `description`, `prefs`), `tweak.js`, `icon.png`.

**Публикация на GitHub Pages:** репозиторий уже опубликован — сайт и источник доступны по адресу https://kalimullovrinat2q-cloud.github.io/RENATKO/ (Pages: ветка `main`, папка `/docs`). Сайт сам подставляет этот адрес в инструкции и кнопки копирования, а ссылки на GitHub определяет из адреса страницы. Для форка: Settings → Pages → Deploy from a branch → `main` → `/docs`. Если репозиторий лежит не в `docs/` или нужен свой адрес — задай `CONFIG.repo` / `CONFIG.sourceUrl` в начале `docs/app.js`.

## Кредиты

- [34306/jinsb](https://github.com/34306/jinsb) — приложение и формат source-репозитория.
- [mapixdev.com](https://mapixdev.com/) — настроение, типографика и анимации сайта.
- Твик, сайт и иконки — RENATKO.

## Лицензия

MIT — см. [LICENSE](LICENSE). jinsb и его части распространяются под своими лицензиями.
