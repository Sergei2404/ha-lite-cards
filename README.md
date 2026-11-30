# HA Lite Cards

Легкі картки для Home Assistant, які працюють навіть на старих планшетах (Android 5, Fully Kiosk, старий WebView):
без бібліотек і без сучасного синтаксису JS (`?.`, `??`, `.at()`, поля класів), лише ES2015 + Custom Elements v1.

![Плитки](docs/tiles.png)

| Картка | Що показує |
|---|---|
| `custom:battery-tile-card` | Квадратна плитка в стилі HomeKit: великий заряд батареї, заряджається чи ні, потужність |
| `custom:outage-tile-card` | Плитка в стилі HomeKit для графіка відключень: час найближчої зміни, поточний стан, шкала доби |
| `custom:svitlo-lite-card` | Повна картка графіка відключень на сьогодні й завтра |

Картки графіка відключень беруть дані з інтеграції [Svitlo.live](https://github.com/chaichuk/svitlo_live)
(сенсор `sensor.svitlo_<регіон>_<черга>_electricity` з атрибутами `today_48half` / `tomorrow_48half`).

## Встановлення через HACS

1. HACS → ⋮ → **Custom repositories** → `https://github.com/Sergei2404/ha-lite-cards`, тип **Dashboard** → **Add**.
2. Знайдіть **HA Lite Cards** → **Download**. HACS сам додасть ресурс.
3. Перезавантажте сторінку дашборда (на планшеті — у Fully Kiosk).

Якщо раніше картки були підключені вручну (`/local/...js`), видаліть ті ресурси, щоб не завантажувалась стара версія.

## battery-tile-card

```yaml
type: custom:battery-tile-card
entity: sensor.battery_soc
power_entity: sensor.battery_power
name: Батарея
```

| Параметр | Обов'язковий | Опис |
|---|---|---|
| `entity` | так | Заряд батареї, % |
| `power_entity` | ні | Потужність батареї, Вт: плюс — заряд, мінус — розряд |
| `name` | ні | Підпис, за замовчуванням «Батарея» |
| `invert_power` | ні | `true`, якщо у вашого сенсора плюс означає розряд |
| `idle_watts` | ні | Поріг у Вт, нижче якого вважається «не заряджається» (за замовчуванням 15) |
| `low_level` | ні | Рівень, нижче якого батарейка червона (за замовчуванням 20) |

Під час заряду плитка світла з зеленою батарейкою і блискавкою, під час розряду — темна з помаранчевою позначкою.
Розмір у сітці секцій за замовчуванням 2×2; шрифти масштабуються від меншої сторони плитки.

## outage-tile-card

```yaml
type: custom:outage-tile-card
entity: sensor.svitlo_kyiv_1_1_electricity
name: Світло
status_entity: binary_sensor.grid_present
since_entity: input_datetime.grid_last_change
```

| Параметр | Обов'язковий | Опис |
|---|---|---|
| `entity` | так | Сенсор Svitlo.live `..._electricity` |
| `name` | ні | Підпис, за замовчуванням «Світло» |
| `status_entity` | ні | Фактична наявність світла (`on`/`off`), напр. датчик напруги на вводі; без нього стан береться з графіка |
| `since_entity` | ні | Коли востаннє змінився стан (`input_datetime` або сенсор із датою); без нього — `last_changed` з `status_entity` |
| `show_tomorrow` | ні | Друга шкала на завтра (для вищої плитки, 2×3) |

Велика цифра — час найближчої зміни за графіком; над нею «Вимкнуть о · за 1:02», під нею скільки триває поточний стан.
Якщо світла немає, хоча за графіком мало бути, плитка пише «Позапланове відключення».

## svitlo-lite-card

![svitlo-lite-card](docs/svitlo-lite-card.png)

```yaml
type: custom:svitlo-lite-card
entity: sensor.svitlo_kyiv_1_1_electricity
title: Світло
status_entity: binary_sensor.grid_present
since_entity: input_datetime.grid_last_change
show_tomorrow: true
```

Параметри ті самі, що в `outage-tile-card` (замість `name` — `title`); `show_tomorrow` за замовчуванням `true`.

## Розробка

- Картки лежать у `src/`, `./build.sh` збирає з них `dist/ha-lite-cards.js` (його й підключає HACS). Версія — у файлі `VERSION`.
- Тестові сторінки з вигаданими даними: `python3 -m http.server` у корені репозиторію, далі
  `http://localhost:8000/test/showcase.html` (або `test-battery-tile.html`, `test-outage-tile.html`, `test-svitlo-lite.html`).
- Реліз: змінити `VERSION`, запустити `./build.sh`, закомітити й `gh release create vX.Y.Z` — HACS покаже оновлення в HA.
