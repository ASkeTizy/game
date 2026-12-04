/* ==========================================================================
   «Путь нефти: собери свой продукт» — интерактивный стенд НПЗ.

   Файл содержит:
     1. ДАННЫЕ   — установки, трубы, продукты, маршруты (править здесь);
     2. ЗНАЧКИ   — SVG-символы продуктов;
     3. СЦЕНА    — сборка изометрической схемы завода;
     4. ИГРА     — состояние, проверка цепочки, отрисовка;
     5. СОБЫТИЯ  — клики, клавиатура, окна.

   Визуал установок лежит отдельно: units/*.js (функции в window.UnitArt).
   ========================================================================== */
(function () {
  'use strict';

  const UA = window.UnitArt;

  /* ==========================================================================
     1. ДАННЫЕ
     ========================================================================== */

  /* Сетка расстановки: клетка [a, b] → x = ox + (a − b)·ax,  y = oy + (a + b)·ay.
     Соседние клетки по оси a или b соединяются прямой трубой. */
  const GRID = { ax: 300, ay: 150, ox: 775, oy: 500 };
  const SCENE = { w: 1550, h: 925 };   // размеры сцены в её внутренних единицах
  const PIPE_LIFT = 9;                 // на сколько трубы подняты над землёй
  const FLOW_SPEED = 680;              // скорость продукта в трубе, единиц сцены в секунду
  const ERROR_MS = 2600;               // сколько длится «подгорание» при ошибке

  /* Установки. cell — клетка сетки; name — полное название (для озвучивания),
     short — подпись на карте и в цепочках; genericText / genericOut — что показывать,
     пока маршрут ещё не определён. */
  const UNITS = {
    tank: {
      name: 'Резервуар с нефтью', short: 'Резервуар нефти', cell: [-2, 0], source: true
    },
    avt: {
      name: 'ЭЛОУ-АВТ', short: 'ЭЛОУ-АВТ', cell: [0, 0],
      genericText: 'Нефть делится на фракции', genericOut: 'fractions'
    },
    gfu: {
      name: 'ГФУ — газофракционирование', short: 'ГФУ', cell: [-1, 1],
      genericText: 'Разделение на пропан-бутановую фракцию', genericOut: 'pb_frac'
    },
    reforming: {
      name: 'Каталитический риформинг', short: 'Риформинг', cell: [0, 1],
      genericText: 'Нафта превращается в высокооктановый компонент', genericOut: 'reformate'
    },
    hydrotreat: {
      name: 'Гидроочистка', short: 'Гидроочистка', cell: [1, 0],
      genericText: 'Из фракции удаляется сера — выделяется H₂S', genericOut: 'diesel_clean'
    },
    vacuum: {
      name: 'Вакуумный блок', short: 'Вакуумный блок', cell: [1, -1],
      genericText: 'Разделение мазута при 40–80 мм рт. ст.', genericOut: 'fractions'
    },
    cracking: {
      name: 'Каталитический крекинг', short: 'Кат. крекинг', cell: [1, 1],
      genericText: 'Вакуумный газойль превращается в бензиновую фракцию и лёгкий газойль',
      genericOut: 'gasoline_frac'
    },
    psa: {
      name: 'Блок выделения ВСГ (КБА / PSA)', short: 'Блок PSA', cell: [0, 2],
      genericText: 'Адсорбционное разделение → H₂ 99,9%', genericOut: 'hydrogen'
    },
    claus: {
      name: 'Установка Клауса', short: 'Установка Клауса', cell: [2, 0],
      genericText: 'H₂S → элементарная сера (S 99,9%)', genericOut: 'sulfur'
    },
    visbreaking: {
      name: 'Висбрекинг', short: 'Висбрекинг', cell: [0, -1],
      genericText: 'Термический крекинг гудрона → битум + газы', genericOut: 'bitumen'
    }
  };

  /* Трубы между установками: [откуда, куда]. Порядок = направление потока. */
  const PIPES = [
    ['tank', 'avt'],
    ['avt', 'gfu'], ['avt', 'reforming'], ['avt', 'hydrotreat'], ['avt', 'vacuum'],
    ['gfu', 'reforming'],
    ['reforming', 'cracking'], ['hydrotreat', 'cracking'],
    ['vacuum', 'visbreaking'],
    ['reforming', 'psa'], ['hydrotreat', 'claus']
  ];

  /* Продукты: name — подпись у значка; icon — вид значка; color — цвет;
     flow — цвет потока в трубе. */
  const PRODUCTS = {
    oil:           { name: 'Нефть', icon: 'drop', color: '#1f1c1a', flow: '#f2a93b' },
    fractions:     { name: 'Фракции нефти', icon: 'flask', color: '#f08a3c', flow: '#f2a93b' },
    naphtha:       { name: 'Нафта', icon: 'drop', color: '#ffe27a', flow: '#ffe27a' },
    reformate:     { name: 'Высокооктановый компонент', icon: 'drop', color: '#ffb020', flow: '#ffb020' },
    gasoline_frac: { name: 'Бензиновая фракция', icon: 'drop', color: '#fff0a0', flow: '#fff0a0' },
    gasoline:      { name: 'Бензин АИ-95', icon: 'pump', color: '#e5484d', label: '95', flow: '#ff6a4d' },
    diesel_frac:   { name: 'Дизельная фракция', icon: 'drop', color: '#c9781c', flow: '#c9781c' },
    diesel_clean:  { name: 'Обессеренная фракция', icon: 'drop', color: '#e8a63a', flow: '#e8a63a' },
    light_gasoil:  { name: 'Лёгкий газойль', icon: 'drop', color: '#f0c070', flow: '#f0c070' },
    diesel:        { name: 'ДТ Евро-5', icon: 'truck', color: '#2f7fd1', label: 'ДТ', flow: '#6fb3ff' },
    mazut:         { name: 'Мазут топочный', icon: 'barrel', color: '#2b2118', flow: '#b5651d' },
    vgo:           { name: 'Вакуумный газойль', icon: 'gauge', color: '#f08a3c', flow: '#ff9a3c' },
    gudron:        { name: 'Гудрон', icon: 'drop', color: '#1a120c', flow: '#6b4a2a' },
    bitumen:       { name: 'Битум БНД', icon: 'road', color: '#3b444f', flow: '#8a95a3' },
    head_gas:      { name: 'Головные газы и лёгкая нафта', icon: 'cloud', color: '#d7e0ea', flow: '#d8ecff' },
    pb_frac:       { name: 'Пропан-бутановая фракция', icon: 'cloud', color: '#ff9f43', flow: '#ff9f43' },
    lpg:           { name: 'СУГ (LPG)', icon: 'cylinder', color: '#e5484d', flow: '#ff8a6a' },
    vsg:           { name: 'ВСГ (70–90% H₂)', icon: 'cloud', color: '#9fe3ff', flow: '#9fe3ff' },
    hydrogen:      { name: 'Водород технический', icon: 'h2', color: '#e3f4ff', flow: '#8fd8ff' },
    sour_frac:     { name: 'Сернистые фракции', icon: 'drop', color: '#a9b23a', flow: '#c9d34a' },
    h2s:           { name: 'H₂S', icon: 'cloud', color: '#c9d84a', flow: '#d6e24e' },
    sulfur:        { name: 'Сера техническая', icon: 'crystal', color: '#f6cf3a', flow: '#ffd94a' },
    unknown:       { name: '?', icon: 'question', color: '#a7b5c5', flow: '#ffc93c' }
  };

  /* Маршруты: path — цепочка установок; steps — «что происходит» на каждом шаге и
     какой продукт получается на выходе (out — ключ из PRODUCTS); params — ключевые
     параметры продукта для экрана результата; stars — сложность 1–3. */
  const ROUTES = [
    {
      id: 'gasoline', product: 'Бензин АИ-95', icon: 'gasoline', stars: 2,
      path: ['avt', 'reforming', 'cracking'],
      params: [['Октановое число', '~95'], ['Сера', '≤10 ppm']],
      steps: [
        { text: 'Нефть делится на фракции: нафта (н.к.–180 °C) отделяется', out: 'naphtha' },
        { text: 'Нафта превращается в высокооктановый компонент (95–98 RON)', out: 'reformate' },
        { text: 'Добавляет бензиновую фракцию из вакуумного газойля', out: 'gasoline' }
      ]
    },
    {
      id: 'diesel', product: 'Дизельное топливо Евро-5', icon: 'diesel', stars: 2,
      path: ['avt', 'hydrotreat', 'cracking'],
      params: [['Сера', '≤10 ppm'], ['Цетановое число', '≥51']],
      steps: [
        { text: 'Отбор дизельной фракции (180–360 °C)', out: 'diesel_frac' },
        { text: 'Сера ≤10 ppm, цетановое число ≥51', out: 'diesel_clean' },
        { text: 'Добавляет лёгкий газойль → компонент ДТ', out: 'diesel' }
      ]
    },
    {
      id: 'vgo', product: 'Вакуумный газойль (ВГО)', icon: 'vgo', stars: 1,
      path: ['avt', 'vacuum'],
      params: [['Давление', '40–80 мм рт. ст.'], ['Фракция ВГО', '350–550 °C']],
      steps: [
        { text: 'Отбор мазута (>360 °C)', out: 'mazut' },
        { text: 'Разделение мазута при 40–80 мм рт. ст. → ВГО (350–550 °C)', out: 'vgo' }
      ]
    },
    {
      id: 'lpg', product: 'Сжиженный углеводородный газ (СУГ / LPG)', icon: 'lpg', stars: 3,
      path: ['avt', 'gfu', 'reforming'],
      params: [['Пропан', '40–60 %'], ['Бутан', '40–60 %']],
      steps: [
        { text: 'Отбор головных газов и лёгкой нафты (н.к.–120 °C)', out: 'head_gas' },
        { text: 'Разделение на пропан-бутановую фракцию', out: 'pb_frac' },
        { text: 'Даёт дополнительный объём С3–С4', out: 'lpg' }
      ]
    },
    {
      id: 'bitumen', product: 'Битум БНД (дорожный)', icon: 'bitumen', stars: 3,
      path: ['avt', 'vacuum', 'visbreaking'],
      params: [['Пенетрация', '60–90'], ['Температура размягчения', '45–50 °C']],
      steps: [
        { text: 'Отбор мазута', out: 'mazut' },
        { text: 'Отбор гудрона', out: 'gudron' },
        { text: 'Термический крекинг гудрона → битум + газы', out: 'bitumen' }
      ]
    },
    {
      id: 'mazut', product: 'Мазут топочный', icon: 'mazut', stars: 1,
      path: ['avt'],
      params: [['Марки', 'М100, М40'], ['Отбор', 'остаток >360 °C']],
      steps: [
        { text: 'Отбор остатка >360 °C — мазута', out: 'mazut' }
      ]
    },
    {
      id: 'hydrogen', product: 'Водород технический', icon: 'hydrogen', stars: 3,
      path: ['reforming', 'psa'],
      params: [['Чистота', '99,9 %']],
      steps: [
        { text: 'Выделяется ВСГ (70–90% H₂)', out: 'vsg' },
        { text: 'Адсорбционное разделение → H₂ 99,9%', out: 'hydrogen' }
      ]
    },
    {
      id: 'sulfur', product: 'Сера техническая', icon: 'sulfur', stars: 3,
      path: ['avt', 'hydrotreat', 'claus'],
      params: [['Сера', '99,9 %'], ['Форма', 'гранулы']],
      steps: [
        { text: 'Отбор сернистых фракций', out: 'sour_frac' },
        { text: 'Выделяется H₂S', out: 'h2s' },
        { text: 'H₂S → элементарная сера (S 99,9%)', out: 'sulfur' }
      ]
    }
  ];

  /* ==========================================================================
     2. ЗНАЧКИ ПРОДУКТОВ
     ========================================================================== */

  const OUT = '#121a24';   // цвет контура значков

  /* Каждый построитель возвращает содержимое <symbol viewBox="0 0 48 48">. */
  const ICONS = {
    drop: function (p) {
      return '<path d="M24 3C24 3 7 24.5 7 33a17 17 0 0 0 34 0C41 24.5 24 3 24 3Z" fill="' + p.color + '" stroke="' + OUT + '" stroke-width="2.5"/>' +
        '<ellipse cx="17" cy="32" rx="3.2" ry="6" fill="#fff" opacity=".5" transform="rotate(-16 17 32)"/>';
    },
    cloud: function (p) {
      return '<path d="M12 38a8.5 8.5 0 0 1 1-17a11.5 11.5 0 0 1 20-2a9.5 9.5 0 0 1 2.5 19Z" fill="' + p.color + '" stroke="' + OUT + '" stroke-width="2.5" stroke-linejoin="round"/>';
    },
    pump: function (p) {
      return '<rect x="8" y="42" width="32" height="4" rx="1.5" fill="' + OUT + '"/>' +
        '<rect x="12" y="6" width="21" height="37" rx="3" fill="' + p.color + '" stroke="' + OUT + '" stroke-width="2.5"/>' +
        '<rect x="16" y="10" width="14" height="10" rx="1.5" fill="#eef5fc" stroke="' + OUT + '" stroke-width="1.5"/>' +
        '<text x="23" y="18.2" text-anchor="middle" aria-hidden="true" font-family="Arial, sans-serif" font-size="8" font-weight="700" fill="#1b2733">' + p.label + '</text>' +
        '<rect x="16" y="24" width="14" height="12" rx="1.5" fill="rgba(255,255,255,.28)"/>' +
        '<path d="M33 15h4a3 3 0 0 1 3 3v14" fill="none" stroke="' + OUT + '" stroke-width="3" stroke-linecap="round"/>';
    },
    truck: function (p) {
      return '<rect x="3" y="13" width="27" height="17" rx="4" fill="' + p.color + '" stroke="' + OUT + '" stroke-width="2.5"/>' +
        '<path d="M30 18h8l6 7v5H30Z" fill="#c9d4de" stroke="' + OUT + '" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<rect x="34" y="20.5" width="5.5" height="4.5" fill="#7fc3f5"/>' +
        '<text x="16.5" y="25.5" text-anchor="middle" aria-hidden="true" font-family="Arial, sans-serif" font-size="9" font-weight="700" fill="#fff">' + p.label + '</text>' +
        '<circle cx="12" cy="34" r="4.6" fill="#1b2733" stroke="' + OUT + '" stroke-width="2"/>' +
        '<circle cx="37" cy="34" r="4.6" fill="#1b2733" stroke="' + OUT + '" stroke-width="2"/>' +
        '<circle cx="12" cy="34" r="1.8" fill="#aeb8c3"/><circle cx="37" cy="34" r="1.8" fill="#aeb8c3"/>';
    },
    cylinder: function (p) {
      return '<rect x="21" y="4" width="6" height="5" rx="1" fill="' + OUT + '"/>' +
        '<path d="M16 16a8 8 0 0 1 16 0v22a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4Z" fill="' + p.color + '" stroke="' + OUT + '" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<rect x="19" y="23" width="10" height="7" rx="1.5" fill="#fff" opacity=".9"/>';
    },
    road: function () {
      return '<path d="M11 43 19 5h10l8 38Z" fill="#454f5b" stroke="' + OUT + '" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M24 9v6M24 21v6M24 33v6" stroke="#ffd34d" stroke-width="2.6" stroke-linecap="round"/>';
    },
    barrel: function (p) {
      return '<rect x="11" y="8" width="26" height="34" rx="3" fill="' + p.color + '" stroke="' + OUT + '" stroke-width="2.5"/>' +
        '<path d="M11.5 18h25M11.5 32h25" stroke="#7a6247" stroke-width="2"/>' +
        '<ellipse cx="24" cy="9" rx="12" ry="2.6" fill="#4a3527"/>';
    },
    h2: function () {
      return '<circle cx="24" cy="24" r="20" fill="#e3f4ff" stroke="' + OUT + '" stroke-width="2.5"/>' +
        '<text x="16.5" y="31" text-anchor="middle" aria-hidden="true" font-family="Arial, sans-serif" font-size="20" font-weight="800" fill="#0b6fb8">H</text>' +
        '<text x="31" y="33.5" text-anchor="middle" aria-hidden="true" font-family="Arial, sans-serif" font-size="12" font-weight="800" fill="#0b6fb8">2</text>';
    },
    crystal: function () {
      return '<path d="M24 5 37 17 31 39H17L11 17Z" fill="#f6cf3a" stroke="' + OUT + '" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M11 17l13 6 13-6M24 23v16" stroke="#c79a16" stroke-width="1.6" fill="none"/>' +
        '<circle cx="17" cy="14" r="2.2" fill="#fff" opacity=".8"/>';
    },
    flask: function () {
      return '<path d="M19 5h10v10l9 20a4 4 0 0 1-4 6H14a4 4 0 0 1-4-6l9-20Z" fill="#dfe8f1" stroke="' + OUT + '" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M14.5 27h19l3.6 8.2a2.5 2.5 0 0 1-2.4 3.3H13.3a2.5 2.5 0 0 1-2.4-3.3Z" fill="#f08a3c"/>' +
        '<path d="M17 21h14l2.5 6h-19Z" fill="#ffd75a"/>';
    },
    gauge: function () {
      return '<circle cx="24" cy="24" r="20" fill="#fff" stroke="' + OUT + '" stroke-width="2.5"/>' +
        '<path d="M12 20a13 13 0 0 1 24 0" fill="none" stroke="#e5484d" stroke-width="3.5" stroke-linecap="round"/>' +
        '<path d="M24 24 33 13" stroke="' + OUT + '" stroke-width="2.6" stroke-linecap="round"/>' +
        '<circle cx="24" cy="24" r="2.8" fill="' + OUT + '"/>';
    },
    /* «продукт неизвестен» — цепочка не совпадает ни с одним маршрутом */
    question: function () {
      return '<circle cx="24" cy="24" r="20" fill="#e3e9ef" stroke="' + OUT + '" stroke-width="2.5"/>' +
        '<text x="24" y="33" text-anchor="middle" aria-hidden="true" font-family="Arial, sans-serif" font-size="25" font-weight="800" fill="#5b6673">?</text>';
    }
  };

  function iconDefs() {
    return Object.keys(PRODUCTS).map(function (id) {
      const p = PRODUCTS[id];
      return '<symbol id="p-' + id + '" viewBox="0 0 48 48">' + ICONS[p.icon](p) + '</symbol>';
    }).join('');
  }

  /* ==========================================================================
     3. СЦЕНА
     ========================================================================== */

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function cellXY(cell) {
    return { x: GRID.ox + (cell[0] - cell[1]) * GRID.ax, y: GRID.oy + (cell[0] + cell[1]) * GRID.ay };
  }

  /* Клубы пара/дыма: кружки, анимируемые CSS, когда родитель активен. */
  function steamMarkup(x, y, count) {
    let s = '<g class="steam" transform="translate(' + x + ',' + y + ')">';
    for (let i = 0; i < count; i++) { s += '<circle class="puff" r="7" style="--i:' + i + '"/>'; }
    return s + '</g>';
  }

  /* Пламя и дым для состояния «подгорает». */
  function fireMarkup() {
    let s = '<g class="fire">';
    [[-40, 36], [-10, 48], [22, 42], [48, 22]].forEach(function (pos, i) {
      s += '<g transform="translate(' + pos[0] + ',' + pos[1] + ')" style="--i:' + i + '">' +
        '<path class="flame" d="M0 2C-11 -6 -9 -22 0 -36C9 -22 11 -6 0 2Z" fill="#ff7a1a"/>' +
        '<path class="flame inner" d="M0 2C-6 -3 -5 -13 0 -21C5 -13 6 -3 0 2Z" fill="#ffd34d"/></g>';
    });
    s += '<g class="steam smoke" transform="translate(0,-80)">';
    for (let i = 0; i < 3; i++) { s += '<circle class="puff" r="9" style="--i:' + i + '"/>'; }
    return s + '</g></g>';
  }

  function unitMarkup(id) {
    const u = UNITS[id], pos = cellXY(u.cell), art = UA[id], h = art.height;
    const source = !!u.source;
    let s = '<g class="unit' + (source ? ' is-source' : '') + '" id="unit-' + id + '" data-unit="' + id + '"' +
      ' role="button" tabindex="0" aria-pressed="false"' +
      ' aria-label="' + esc(u.name) + (source ? ' — отсюда начинается маршрут' : '') + '"' +
      ' transform="translate(' + pos.x + ',' + pos.y + ')">';
    s += '<ellipse class="unit-glow" cx="0" cy="4" rx="184" ry="94"/>';
    s += '<g class="unit-anim"><g class="unit-body">' + art() + '</g></g>';
    s += '<g class="unit-fire" aria-hidden="true">' + fireMarkup() + '</g>';
    s += '<g class="unit-steam" aria-hidden="true">' +
      art.steam.map(function (p) { return steamMarkup(p[0], p[1], 3); }).join('') + '</g>';
    s += '<g class="unit-badge" aria-hidden="true"></g>';
    s += '<g class="unit-step" aria-hidden="true"></g>';
    s += '<g class="unit-label"><rect class="label-bg" x="-70" y="66" width="140" height="36" rx="9"/>' +
      '<text class="label-text" x="0" y="90" text-anchor="middle">' + esc(u.short) + '</text>' +
      '<g class="label-products"></g></g>';
    s += '<rect class="focus-ring" x="-126" y="' + (-(h + 44)) + '" width="252" height="' + (h + 156) + '" rx="16"/>';
    s += '<rect class="hit" x="-150" y="' + (-(h + 60)) + '" width="300" height="' + (h + 156) + '"/></g>';
    return s;
  }

  function pipeMarkup(from, to) {
    const a = cellXY(UNITS[from].cell), b = cellXY(UNITS[to].cell);
    const x1 = a.x, y1 = a.y - PIPE_LIFT, x2 = b.x, y2 = b.y - PIPE_LIFT;
    const d = 'M' + x1 + ',' + y1 + 'L' + x2 + ',' + y2;
    const len = Math.hypot(x2 - x1, y2 - y1);
    const free = len - 260;                       // свободный участок между плитами
    const n = Math.max(0, Math.floor(free / 110));
    let sup = '';
    for (let i = 1; i <= n; i++) {
      const t = (130 + (i - 0.5) * (free / n)) / len;
      const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
      sup += 'M' + px + ',' + (py + PIPE_LIFT) + 'L' + px + ',' + (py + 3);
    }
    const tEnd = 1 - 140 / len;                   // точка входа трубы в установку
    return '<g class="pipe" id="pipe-' + from + '-' + to + '" data-from="' + from + '" data-to="' + to + '">' +
      (sup ? '<path d="' + sup + '" stroke="#39434f" stroke-width="3" stroke-linecap="round"/>' : '') +
      '<path class="pipe-shadow" d="' + d + '"/><path class="pipe-base" d="' + d + '"/>' +
      '<path class="pipe-shine" d="' + d + '"/><path class="pipe-flow" d="' + d + '"/>' +
      steamMarkup(x1 + (x2 - x1) * tEnd, y1 + (y2 - y1) * tEnd - 5, 2) + '</g>';
  }

  /* Декорации: факельная труба, парк мелких резервуаров, эстакада труб. */
  function decorMarkup() {
    const p = UA.primitives;
    const flare = p.slab(34, 34) + p.cyl(0, 0, 7, 150, 'steel', 16) +
      p.band(0, 0, 7, 120, 128, 'red') + p.band(0, 0, 7, 100, 108, 'red') +
      '<path class="flare-flame" d="M-6,-166C-11,-180 0,-184 0,-200C0,-184 11,-180 6,-166Z" fill="#ff9a3c"/>' +
      '<path class="flare-flame inner" d="M-3,-166C-5,-175 0,-178 0,-188C0,-178 5,-175 3,-166Z" fill="#ffe27a"/>';
    const park = p.slab(46, 46) + p.cyl(-14, -12, 18, 30, 'steelDark', 16) +
      p.cyl(16, 10, 18, 30, 'steelDark', 16) + p.cyl(-16, 18, 13, 24, 'steel', 16);
    const rack = p.slab(84, 26) + p.box(-60, 0, 7, 20, 28, 'steelDark', 16) +
      p.box(0, 0, 7, 20, 28, 'steelDark', 16) + p.box(60, 0, 7, 20, 28, 'steelDark', 16) +
      p.tube([[-76, -8, 42], [76, -8, 42]], 6) + p.tube([[-76, 2, 42], [76, 2, 42]], 6) +
      p.tube([[-76, 12, 44], [76, 12, 44]], 6);
    return '<g class="decor" transform="translate(1375,200)">' + flare + '</g>' +
      '<g class="decor" transform="translate(475,200)">' + park + '</g>' +
      '<g class="decor" transform="translate(775,180)">' + rack + '</g>';
  }

  /* Сетка на земле: линии вдоль обеих изометрических осей. */
  function gridMarkup() {
    let s = '';
    const reach = SCENE.w + SCENE.h;
    for (let c = -reach; c <= SCENE.h + reach; c += 150) {
      s += '<path d="M0,' + c + 'l' + reach + ',' + (reach / 2) + '"/>';
      s += '<path d="M0,' + c + 'l' + reach + ',-' + (reach / 2) + '"/>';
    }
    return '<g class="grid">' + s + '</g>';
  }

  function buildScene() {
    // Установки рисуем сзади наперёд; их примитивы накапливают градиенты в <defs>
    const order = Object.keys(UNITS).sort(function (a, b) { return cellXY(UNITS[a].cell).y - cellXY(UNITS[b].cell).y; });
    const units = order.map(unitMarkup).join('');
    const decor = decorMarkup();
    const pipes = PIPES.map(function (pp) { return pipeMarkup(pp[0], pp[1]); }).join('');
    let sparks = '';
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      sparks += '<circle class="spark" r="4" style="--dx:' + (Math.cos(ang) * 80).toFixed(1) + 'px;' +
        '--dy:' + (Math.sin(ang) * 80).toFixed(1) + 'px;--dl:' + ((i % 3) * 0.06).toFixed(2) + 's"/>';
    }
    const glow = function (id, color) {
      return '<radialGradient id="' + id + '" cx="0.5" cy="0.5" r="0.5">' +
        '<stop offset="0" stop-color="' + color + '" stop-opacity=".7"/>' +
        '<stop offset="1" stop-color="' + color + '" stop-opacity="0"/></radialGradient>';
    };
    return '<svg id="scene" viewBox="0 0 ' + SCENE.w + ' ' + SCENE.h + '" preserveAspectRatio="xMidYMid meet" ' +
      'role="group" aria-label="Схема нефтеперерабатывающего завода">' +
      '<defs>' + iconDefs() + UA.primitives.takeDefs() +
      glow('unit-glow-grad', '#ffb524') + glow('hint-glow-grad', '#3b8de0') + glow('error-glow-grad', '#e5484d') +
      '</defs>' +
      '<rect class="ground" width="' + SCENE.w + '" height="' + SCENE.h + '"/>' +
      gridMarkup() + decor + pipes + units +
      '<g class="traveler" id="traveler" aria-hidden="true"><circle r="19" fill="#fff" stroke="#ffb524" stroke-width="3"/>' +
      '<use id="traveler-icon" href="#p-oil" x="-14" y="-14" width="28" height="28"/></g>' +
      '<g class="sparkles" id="sparkles" aria-hidden="true">' + sparks + '</g>' +
      '</svg>';
  }

  /* Подгонка плашек подписей под текст и значки уже полученных продуктов. */
  function fitLabels() {
    Object.keys(UNITS).forEach(function (id) {
      const g = document.getElementById('unit-' + id);
      if (!g) return;
      const text = g.querySelector('.label-text');
      const rect = g.querySelector('.label-bg');
      const icons = g.querySelectorAll('.label-products use');
      const w = text.getComputedTextLength() + 26 + icons.length * 30;
      rect.setAttribute('x', (-w / 2).toFixed(1));
      rect.setAttribute('width', w.toFixed(1));
      text.setAttribute('x', (-(icons.length * 15)).toFixed(1));
      icons.forEach(function (u, k) {
        u.setAttribute('x', (w / 2 - 38 - k * 30).toFixed(1));
      });
      g.querySelector('.label-products').setAttribute('transform', 'translate(0,84)');
    });
  }

  /* ==========================================================================
     4. ИГРА
     ========================================================================== */

  const state = { chain: [], done: [], hint: null, busy: false, won: null, resultFromWin: false };
  const pipePath = {};   // id трубы → элемент <path class="pipe-base">
  let el = {};

  /* Поиск пути по трубам от установки from до to (в направлении потока). */
  function findPath(from, to) {
    if (from === to) return [];
    const queue = [[from]];
    const seen = new Set([from]);
    while (queue.length) {
      const path = queue.shift();
      const last = path[path.length - 1];
      const nexts = PIPES.filter(function (pp) { return pp[0] === last && !seen.has(pp[1]); });
      for (const pp of nexts) {
        seen.add(pp[1]);
        const p2 = path.concat([pp[1]]);
        if (pp[1] === to) {
          const ids = [];
          for (let i = 0; i < p2.length - 1; i++) { ids.push('pipe-' + p2[i] + '-' + p2[i + 1]); }
          return ids;
        }
        queue.push(p2);
      }
    }
    return [];
  }

  /* Трубы для каждого шага цепочки: от резервуара к первой установке и далее
     по прямым трубам; если прямой трубы нет — по кратчайшему пути по графу. */
  function flowPathsFor(chain) {
    const out = [];
    let prev = 'tank';
    chain.forEach(function (unit) {
      out.push(findPath(prev, unit));
      prev = unit;
    });
    return out;
  }

  /* Сведения о шаге цепочки: если цепочка совпадает с началом одного или нескольких
     маршрутов, берём их описание; иначе — общую подсказку для установки. */
  function stepInfo(chain, i) {
    const unit = chain[i];
    const cands = ROUTES.filter(function (r) {
      return r.path.length > i && r.path.slice(0, i + 1).every(function (u, k) { return u === chain[k]; });
    });
    const texts = Array.from(new Set(cands.map(function (r) { return r.steps[i].text; })));
    const outs = Array.from(new Set(cands.map(function (r) { return r.steps[i].out; })));
    return {
      text: cands.length && texts.length === 1 ? texts[0] : UNITS[unit].genericText,
      // цепочка уже не совпадает ни с одним маршрутом — продукт неизвестен
      out: cands.length === 0 ? 'unknown' : (outs.length === 1 ? outs[0] : UNITS[unit].genericOut)
    };
  }

  function samePath(a, b) {
    return a.length === b.length && a.every(function (u, i) { return u === b[i]; });
  }

  function findRoute(chain) {
    return ROUTES.find(function (r) { return samePath(r.path, chain); }) || null;
  }

  function doneIds() { return state.done.map(function (r) { return r.id; }); }

  function stars(n) { return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n); }

  /* Кружок со значком продукта. */
  function badgeCore(outId, r, size) {
    return '<circle r="' + r + '" fill="#fff" stroke="#ffb524" stroke-width="3"/>' +
      '<use href="#p-' + outId + '" x="' + (-size / 2) + '" y="' + (-size / 2) + '" width="' + size + '" height="' + size + '"/>';
  }

  /* Полная отрисовка состояния: установки, трубы, цепочка, сообщение, задания. */
  function render() {
    const chain = state.chain;
    const infos = chain.map(function (_, i) { return stepInfo(chain, i); });
    const flowing = new Set();
    flowPathsFor(chain).forEach(function (ids) { ids.forEach(function (id) { flowing.add(id); }); });
    const done = doneIds();

    document.getElementById('scene').classList.toggle('has-hint', !!state.hint);

    Object.keys(UNITS).forEach(function (id) {
      const g = document.getElementById('unit-' + id);
      const idx = chain.indexOf(id);
      const inHint = !!state.hint && state.hint.path.indexOf(id) >= 0;
      const h = UA[id].height;
      g.classList.toggle('is-active', idx >= 0);
      g.classList.toggle('is-hint', inHint && idx < 0);
      g.classList.toggle('is-error', state.busy && idx >= 0);
      g.setAttribute('aria-pressed', idx >= 0 ? 'true' : 'false');

      const badge = g.querySelector('.unit-badge');
      const step = g.querySelector('.unit-step');
      if (idx >= 0) {
        const last = idx === chain.length - 1;
        const wonHere = !!state.won && state.won.unit === id;
        const outId = wonHere ? state.won.product : infos[idx].out;
        badge.innerHTML = last
          ? '<g transform="translate(0,' + (-(h + 36)) + ')"><g class="badge badge-big">' +
            badgeCore(outId, 22, 34) +
            (outId === 'unknown' ? '' : '<text class="badge-label" y="46">' + esc(PRODUCTS[outId].name) + '</text>') +
            '</g></g>'
          : '<g transform="translate(34,' + (-(h + 4)) + ')"><g class="badge">' + badgeCore(outId, 15, 23) + '</g></g>';
        step.innerHTML = '';
      } else if (inHint) {
        badge.innerHTML = '';
        const n = state.hint.path.indexOf(id) + 1;
        step.innerHTML = '<g transform="translate(-62,-' + (h + 22) + ')"><g class="stepnum">' +
          '<circle r="16"/><text y="6">' + n + '</text></g></g>';
      } else {
        badge.innerHTML = '';
        step.innerHTML = '';
      }

      // значки продуктов, полученных на этой установке, — на плашке подписи
      const earned = state.done.filter(function (r) { return r.path[r.path.length - 1] === id; });
      g.querySelector('.label-products').innerHTML = earned.map(function (r) {
        return '<use href="#p-' + r.icon + '" y="-12" width="24" height="24"/>';
      }).join('');
    });
    fitLabels();

    document.querySelectorAll('.pipe').forEach(function (p) {
      p.classList.toggle('is-flowing', flowing.has(p.id));
    });

    renderChain(infos);

    if (!state.busy) {
      el.msg.classList.remove('is-error');
      if (chain.length) {
        const u = UNITS[chain[chain.length - 1]];
        el.msg.innerHTML = '<b>' + esc(u.short) + '</b> — ' + esc(infos[chain.length - 1].text);
      } else {
        el.msg.textContent = 'Нажмите на установку — нефть пойдёт по трубам. Маршруты — в списке заданий.';
      }
    }

    el.finish.classList.toggle('is-ready', chain.length > 0 && !state.busy);

    document.querySelectorAll('.task').forEach(function (t) {
      const r = ROUTES.find(function (x) { return x.id === t.dataset.route; });
      t.classList.toggle('is-done', done.indexOf(r.id) >= 0);
      t.setAttribute('aria-pressed', !!state.hint && state.hint.id === r.id ? 'true' : 'false');
    });
    document.querySelectorAll('.seg').forEach(function (s) {
      s.classList.toggle('is-done', done.indexOf(s.dataset.route) >= 0);
    });
    el.doneCount.textContent = state.done.length;
  }

  function renderChain(infos) {
    let html = '<li class="chip chip-start"><span class="chip-icon"><svg viewBox="0 0 48 48" aria-hidden="true">' +
      '<use href="#p-oil"/></svg></span><span class="chip-name">Нефть</span></li>';
    state.chain.forEach(function (id, i) {
      const u = UNITS[id];
      html += '<li class="chip" data-index="' + i + '">' +
        '<span class="chip-icon"><svg viewBox="0 0 48 48" aria-hidden="true"><use href="#p-' + infos[i].out + '"/></svg></span>' +
        '<span class="chip-name">' + esc(u.short) + '</span>' +
        '<button class="chip-x" type="button" data-index="' + i + '" aria-label="Убрать «' + esc(u.short) + '» и следующие шаги">×</button></li>';
    });
    el.chain.innerHTML = html;
  }

  function buildTasks() {
    el.tasks.innerHTML = ROUTES.map(function (r) {
      const names = r.path.map(function (u) { return UNITS[u].short; }).join(', ');
      return '<li><button type="button" class="task" data-route="' + r.id + '" aria-pressed="false" ' +
        'aria-label="' + esc(r.product) + '. Сложность ' + r.stars + ' из 3. Маршрут: ' + esc(names) + '">' +
        '<span class="task-icon"><svg viewBox="0 0 48 48" aria-hidden="true"><use href="#p-' + r.icon + '"/></svg></span>' +
        '<span class="task-main"><span class="task-top"><span class="task-name">' + esc(r.product) + '</span>' +
        '<span class="task-stars" aria-hidden="true">' + stars(r.stars) + '</span></span>' +
        '<span class="task-chain" aria-hidden="true">' +
        r.path.map(function (u) { return '<span>' + esc(UNITS[u].short) + '</span>'; }).join('<i>→</i>') +
        '</span></span></button></li>';
    }).join('');
    el.segs.innerHTML = ROUTES.map(function (r) {
      return '<li class="seg" data-route="' + r.id + '"><svg viewBox="0 0 48 48" aria-hidden="true">' +
        '<use href="#p-' + r.icon + '"/></svg><span class="visually-hidden">' + esc(r.product) + '</span></li>';
    }).join('');
  }

  /* --- анимация продукта в трубе --- */
  let travel = null;

  function cancelTravel() {
    if (travel) { cancelAnimationFrame(travel); travel = null; }
    if (el.traveler) el.traveler.classList.remove('is-on');
  }

  function endTravel() {
    travel = null;
    el.traveler.classList.remove('is-on');
  }

  function animateFlow(pipeIds, outId) {
    cancelTravel();
    const paths = pipeIds.map(function (id) { return pipePath[id]; }).filter(Boolean);
    if (!paths.length) return;
    el.travelerIcon.setAttribute('href', '#p-' + outId);
    let seg = 0, start = null;
    el.traveler.classList.add('is-on');
    function frame(ts) {
      if (start === null) start = ts;
      let path = paths[seg], len = path.getTotalLength();
      let t = ((ts - start) / 1000) * FLOW_SPEED / len;
      while (t >= 1) {
        const end = path.getPointAtLength(len);
        el.traveler.setAttribute('transform', 'translate(' + end.x + ',' + end.y + ')');
        seg += 1;
        if (seg >= paths.length) { endTravel(); return; }
        path = paths[seg]; len = path.getTotalLength();
        start = ts; t = 0;
      }
      const p = path.getPointAtLength(t * len);
      el.traveler.setAttribute('transform', 'translate(' + p.x + ',' + p.y + ')');
      travel = requestAnimationFrame(frame);
    }
    travel = requestAnimationFrame(frame);
  }

  /* --- искры при получении продукта --- */
  let sparkleTimer = null;
  function sparkleAt(x, y) {
    el.sparkles.setAttribute('transform', 'translate(' + x + ',' + y + ')');
    el.sparkles.classList.remove('play');
    void el.sparkles.getBoundingClientRect();   // перезапуск анимации
    el.sparkles.classList.add('play');
    clearTimeout(sparkleTimer);
    sparkleTimer = setTimeout(function () { el.sparkles.classList.remove('play'); }, 1200);
  }

  /* --- действия игрока --- */
  function addUnit(id) {
    if (state.busy || !UNITS[id]) return;
    if (UNITS[id].source) { tankHint(); return; }
    if (state.chain.indexOf(id) >= 0) return;       // уже в цепочке — не дублируем
    const prevOut = state.chain.length ? stepInfo(state.chain, state.chain.length - 1).out : 'oil';
    state.chain.push(id);
    state.won = null;
    render();
    const flows = flowPathsFor(state.chain);
    animateFlow(flows[flows.length - 1], prevOut);
  }

  function tankHint() {
    el.msg.classList.remove('is-error');
    el.msg.innerHTML = 'Нефть из резервуара сама подаётся на установки. Выбирайте установки по порядку — маршрут подскажут задания.';
    animateFlow(['pipe-tank-avt'], 'oil');
  }

  function removeFrom(i) {
    if (state.busy) return;
    state.chain = state.chain.slice(0, i);
    state.won = null;
    cancelTravel();
    render();
  }

  function resetChain() {
    if (state.busy) return;
    state.chain = [];
    state.won = null;
    cancelTravel();
    render();
  }

  /* Одна кнопка на все продукты: проверяем собранную цепочку. */
  function finish() {
    if (state.busy) return;
    if (!state.chain.length) {
      el.msg.classList.remove('is-error');
      el.msg.textContent = 'Сначала соберите цепочку: нажмите на установку.';
      el.finish.classList.remove('is-nudge');
      void el.finish.offsetWidth;
      el.finish.classList.add('is-nudge');
      return;
    }
    const route = findRoute(state.chain);
    if (route) { succeed(route); } else { fail(); }
  }

  function succeed(route) {
    const again = doneIds().indexOf(route.id) >= 0;
    if (!again) state.done.push(route);
    const lastId = route.path[route.path.length - 1];
    state.won = { unit: lastId, product: route.icon };
    cancelTravel();
    render();
    const pos = cellXY(UNITS[lastId].cell);
    sparkleAt(pos.x, pos.y - UA[lastId].height - 36);
    state.resultFromWin = true;
    openResult(route, again);
  }

  function fail() {
    state.busy = true;
    cancelTravel();
    render();
    el.msg.classList.add('is-error');
    el.msg.textContent = 'Неверный техпроцесс';
    setTimeout(function () {
      state.busy = false;
      state.chain = [];
      render();
    }, ERROR_MS);
  }

  function openResult(route, again) {
    el.resultIcon.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><use href="#p-' + route.icon + '"/></svg>';
    el.resultTitle.textContent = route.product;
    el.resultStars.textContent = stars(route.stars);
    el.resultStars.setAttribute('aria-label', 'Сложность ' + route.stars + ' из 3');
    el.resultChain.textContent = route.path.map(function (u) { return UNITS[u].short; }).join(' → ');
    el.resultParams.innerHTML = route.params.map(function (pp) {
      return '<div class="param"><span class="param-k">' + esc(pp[0]) + '</span><span class="param-v">' + esc(pp[1]) + '</span></div>';
    }).join('');
    el.resultSteps.innerHTML = route.steps.map(function (s, i) {
      return '<li><b>' + esc(UNITS[route.path[i]].short) + '</b> — ' + esc(s.text) + '</li>';
    }).join('');
    el.resultNote.textContent = again ? 'Этот продукт уже есть в копилке.' : 'Продукт добавлен в выполненные задания.';
    openModal(el.result);
  }

  function closeResult() {
    closeModal(el.result);
    if (!state.resultFromWin) return;
    state.resultFromWin = false;
    state.chain = [];
    state.won = null;
    render();
    if (state.done.length === ROUTES.length) { openFinal(); }
  }

  function openFinal() {
    el.finalIcons.innerHTML = state.done.map(function (r) {
      return '<li><svg viewBox="0 0 48 48" aria-hidden="true"><use href="#p-' + r.icon + '"/></svg><span>' + esc(r.product) + '</span></li>';
    }).join('');
    openModal(el.final);
  }

  function restart() {
    [el.result, el.final].forEach(function (m) { m.hidden = true; });
    state.chain = []; state.done = []; state.hint = null; state.won = null; state.busy = false;
    state.resultFromWin = false;
    cancelTravel();
    render();
    document.getElementById('unit-avt').focus();
  }

  let confirmTimer = null;
  function onRestartClick() {
    if (!state.done.length || el.restart.classList.contains('is-confirm')) {
      clearTimeout(confirmTimer);
      el.restart.classList.remove('is-confirm');
      el.restart.textContent = 'Начать заново';
      restart();
      return;
    }
    el.restart.classList.add('is-confirm');
    el.restart.textContent = 'Сбросить прогресс? Нажмите ещё раз';
    confirmTimer = setTimeout(function () {
      el.restart.classList.remove('is-confirm');
      el.restart.textContent = 'Начать заново';
    }, 3500);
  }

  /* Клик по заданию: подсветка маршрута на схеме; для выполненного — карточка продукта. */
  function onTask(btn) {
    const r = ROUTES.find(function (x) { return x.id === btn.dataset.route; });
    if (doneIds().indexOf(r.id) >= 0) {
      state.resultFromWin = false;
      openResult(r, true);
      return;
    }
    state.hint = state.hint && state.hint.id === r.id ? null : r;
    render();
  }

  /* Стрелки: переход к ближайшей установке в направлении стрелки. */
  function moveFocus(fromId, dx, dy) {
    const a = cellXY(UNITS[fromId].cell);
    let best = null, bestScore = -Infinity;
    Object.keys(UNITS).forEach(function (id) {
      if (id === fromId) return;
      const b = cellXY(UNITS[id].cell);
      const vx = b.x - a.x, vy = (b.y - a.y) * 1.6;   // ряды ближе колонн — учитываем
      const len = Math.hypot(vx, vy);
      const dot = (vx * dx + vy * dy) / len;
      if (dot <= 0.35) return;                       // только в направлении стрелки
      const score = dot - len / 3000;
      if (score > bestScore) { bestScore = score; best = id; }
    });
    if (best) document.getElementById('unit-' + best).focus();
  }

  /* ==========================================================================
     5. СОБЫТИЯ
     ========================================================================== */

  let lastFocus = null;

  function openModal(m) {
    lastFocus = document.activeElement;
    m.hidden = false;
    const btn = m.querySelector('.btn-primary');
    if (btn) btn.focus();
  }

  function closeModal(m) {
    m.hidden = true;
    if (lastFocus && typeof lastFocus.focus === 'function') { lastFocus.focus(); }
    lastFocus = null;
  }

  /* Tab не выходит за пределы открытого окна */
  function trapTab(m, e) {
    const items = Array.from(m.querySelectorAll('button:not([disabled])'));
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function init() {
    const byId = function (id) { return document.getElementById(id); };
    el = {
      msg: byId('msg'), chain: byId('chain'), finish: byId('btn-finish'), reset: byId('btn-reset'),
      tasks: byId('tasks'), segs: byId('segs'), doneCount: byId('done-count'), restart: byId('btn-restart'),
      start: byId('start'), startBtn: byId('btn-start'), teaser: byId('teaser'),
      result: byId('result'), resultIcon: byId('result-icon'), resultTitle: byId('result-title'),
      resultStars: byId('result-stars'), resultChain: byId('result-chain'), resultParams: byId('result-params'),
      resultSteps: byId('result-steps'), resultNote: byId('result-note'), resultClose: byId('btn-result-close'),
      final: byId('final'), finalIcons: byId('final-icons'), finalRestart: byId('btn-final-restart')
    };

    byId('scene-wrap').innerHTML = buildScene();
    el.traveler = byId('traveler');
    el.travelerIcon = byId('traveler-icon');
    el.sparkles = byId('sparkles');
    document.querySelectorAll('.pipe').forEach(function (p) {
      pipePath[p.id] = p.querySelector('.pipe-base');
    });
    el.teaser.innerHTML = ROUTES.map(function (r) {
      return '<li><svg viewBox="0 0 48 48" aria-hidden="true"><use href="#p-' + r.icon + '"/></svg></li>';
    }).join('');

    buildTasks();
    render();

    // установки: клик и клавиатура
    const scene = byId('scene');
    scene.addEventListener('click', function (e) {
      const g = e.target.closest('.unit');
      if (g) addUnit(g.dataset.unit);
    });
    scene.addEventListener('keydown', function (e) {
      const g = e.target.closest('.unit');
      if (!g) return;
      const id = g.dataset.unit;
      const dirs = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (dirs[e.key]) { e.preventDefault(); moveFocus(id, dirs[e.key][0], dirs[e.key][1]); }
      else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); addUnit(id); }
    });

    el.chain.addEventListener('click', function (e) {
      const x = e.target.closest('.chip-x');
      if (x) removeFrom(Number(x.dataset.index));
    });
    el.finish.addEventListener('click', finish);
    el.reset.addEventListener('click', resetChain);
    el.tasks.addEventListener('click', function (e) {
      const t = e.target.closest('.task');
      if (t) onTask(t);
    });
    el.restart.addEventListener('click', onRestartClick);
    el.startBtn.addEventListener('click', function () {
      closeModal(el.start);
      byId('unit-avt').focus();
    });
    el.resultClose.addEventListener('click', closeResult);
    el.finalRestart.addEventListener('click', restart);

    [el.start, el.result, el.final].forEach(function (m) {
      m.addEventListener('keydown', function (e) { trapTab(m, e); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!el.result.hidden) { closeResult(); return; }
      if (!el.final.hidden) { restart(); return; }
      if (el.start.hidden) resetChain();
    });

    el.startBtn.focus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
