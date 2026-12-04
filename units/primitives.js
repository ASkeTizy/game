/* ==========================================================================
   primitives.js — общие изометрические примитивы для визуала установок.
   Подключается в index.html ПЕРЕД файлами установок (units/*.js).

   Система координат внутри одной установки:
     u, v — оси на земле (u идёт вправо-вниз, v — влево-вниз), z — высота вверх.
     Экран: x = u − v,  y = (u + v) / 2 − z.
     (0, 0) — центр основания установки.
   Проекция 2:1 — та же, что и у сетки расстановки установок в script.js.
   ========================================================================== */
window.UnitArt = window.UnitArt || {};
(function (UA) {
  'use strict';

  /* Материалы: по три тона (верх, левая грань, правая грань). Свет — слева сверху. */
  var MATERIALS = {
    concrete:  { top: '#b4bdc7', left: '#8b95a1', right: '#6a737f' },
    steel:     { top: '#d3dae2', left: '#9da8b4', right: '#78838f' },
    steelDark: { top: '#95a0ac', left: '#707a86', right: '#555d68' },
    blue:      { top: '#74b3f2', left: '#3d84cc', right: '#2a629f' },
    blueDark:  { top: '#4a86cc', left: '#3065a6', right: '#214b7c' },
    red:       { top: '#f2836f', left: '#d4523f', right: '#aa3a2c' },
    white:     { top: '#f7fafc', left: '#dbe2ea', right: '#bcc6d1' },
    yellow:    { top: '#ffe580', left: '#f4c93c', right: '#d2a427' },
    dark:      { top: '#525d6b', left: '#3f4854', right: '#2f3640' }
  };

  /* Накопленные градиенты: их забирает script.js и кладёт в <defs> сцены. */
  var defs = {};

  function f(n) { return Math.round(n * 10) / 10; }
  function pt(u, v, z) { return { x: f(u - v), y: f((u + v) / 2 - (z || 0)) }; }
  function P(u, v, z) { var p = pt(u, v, z); return p.x + ',' + p.y; }
  function mat(name) { return MATERIALS[name] || MATERIALS.steel; }

  /* Градиент боковой поверхности вертикального цилиндра (блик слева). */
  function cylGrad(name) {
    var id = 'cg-' + name, m = mat(name);
    if (!defs[id]) {
      defs[id] = '<linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="0">' +
        '<stop offset="0" stop-color="' + m.left + '"/>' +
        '<stop offset="0.22" stop-color="' + m.top + '"/>' +
        '<stop offset="0.62" stop-color="' + m.left + '"/>' +
        '<stop offset="1" stop-color="' + m.right + '"/></linearGradient>';
    }
    return id;
  }

  /* Градиент шара (блик слева сверху). */
  function sphGrad(name) {
    var id = 'sg-' + name, m = mat(name);
    if (!defs[id]) {
      defs[id] = '<radialGradient id="' + id + '" cx="0.35" cy="0.3" r="0.78">' +
        '<stop offset="0" stop-color="' + m.top + '"/>' +
        '<stop offset="0.55" stop-color="' + m.left + '"/>' +
        '<stop offset="1" stop-color="' + m.right + '"/></radialGradient>';
    }
    return id;
  }

  /* Прямоугольный параллелепипед: центр (u, v), полуразмеры hu/hv, высота h, основание z0. */
  function box(u, v, hu, hv, h, name, z0) {
    var m = mat(name); z0 = z0 || 0;
    var z1 = z0 + h;
    var B = P(u - hu, v - hv, z1), R = P(u + hu, v - hv, z1),
        F = P(u + hu, v + hv, z1), L = P(u - hu, v + hv, z1);
    var F0 = P(u + hu, v + hv, z0), L0 = P(u - hu, v + hv, z0), R0 = P(u + hu, v - hv, z0);
    return '<path class="face" d="M' + F + 'L' + L + 'L' + L0 + 'L' + F0 + 'Z" fill="' + m.left + '"/>' +
           '<path class="face" d="M' + R + 'L' + F + 'L' + F0 + 'L' + R0 + 'Z" fill="' + m.right + '"/>' +
           '<path class="face" d="M' + B + 'L' + R + 'L' + F + 'L' + L + 'Z" fill="' + m.top + '"/>';
  }

  /* Вертикальный цилиндр (колонна, резервуар, труба). rx — радиус по горизонтали. */
  function cyl(u, v, rx, h, name, z0, dome) {
    var m = mat(name); z0 = z0 || 0;
    var c = pt(u, v, z0), ry = rx / 2, x = c.x, yb = c.y, yt = yb - h;
    var s = '<path class="face" d="M' + (x - rx) + ',' + yt + 'L' + (x - rx) + ',' + yb +
            'A' + rx + ',' + ry + ' 0 0 0 ' + (x + rx) + ',' + yb +
            'L' + (x + rx) + ',' + yt + 'Z" fill="url(#' + cylGrad(name) + ')"/>';
    if (dome) {
      /* купольная крышка: половина эллипса высотой dome * ry */
      s += '<path class="face" d="M' + (x - rx) + ',' + yt +
           'A' + rx + ',' + f(ry * dome) + ' 0 0 1 ' + (x + rx) + ',' + yt + 'Z" fill="' + m.top + '"/>';
    } else {
      s += '<ellipse class="face" cx="' + x + '" cy="' + yt + '" rx="' + rx + '" ry="' + ry + '" fill="' + m.top + '"/>';
    }
    return s;
  }

  /* Цветное кольцо-полоса на боковой поверхности цилиндра (zLo..zHi — абсолютные высоты). */
  function band(u, v, rx, zLo, zHi, name) {
    var c = pt(u, v, 0), x = c.x;
    return '<path d="M' + (x - rx) + ',' + f(c.y - zHi) + 'L' + (x - rx) + ',' + f(c.y - zLo) +
           'L' + (x + rx) + ',' + f(c.y - zLo) + 'L' + (x + rx) + ',' + f(c.y - zHi) + 'Z" fill="url(#' + cylGrad(name) + ')"/>';
  }

  /* Фланец / площадка обслуживания: плоский диск чуть шире колонны на высоте z. */
  function disk(u, v, rx, z, color) {
    var c = pt(u, v, z);
    return '<ellipse class="face" cx="' + c.x + '" cy="' + c.y + '" rx="' + rx + '" ry="' + f(rx / 2) + '" fill="' + (color || '#5b6673') + '"/>';
  }

  /* Шар (сферический резервуар) с центром на высоте z. */
  function sphere(u, v, z, R, name) {
    var c = pt(u, v, z);
    return '<circle class="face" cx="' + c.x + '" cy="' + c.y + '" r="' + R + '" fill="url(#' + sphGrad(name) + ')"/>' +
           '<ellipse cx="' + c.x + '" cy="' + c.y + '" rx="' + R + '" ry="' + f(R * 0.32) +
           '" fill="none" stroke="rgba(14,22,32,.22)" stroke-width="1.2"/>';
  }

  /* Опора от земли до высоты z. */
  function leg(u, v, z) {
    return '<path d="M' + P(u, v, 0) + 'L' + P(u, v, z) + '" stroke="#4a5563" stroke-width="3" stroke-linecap="round"/>';
  }

  /* Труба внутри установки: точки [[u, v, z], ...], w — толщина. */
  function tube(points, w) {
    var d = 'M' + points.map(function (p) { return P(p[0], p[1], p[2]); }).join('L');
    w = w || 6;
    return '<path d="' + d + '" fill="none" stroke="#59646f" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>' +
           '<path d="' + d + '" fill="none" stroke="#a3aeba" stroke-width="' + f(w * 0.35) + '" stroke-linecap="round" stroke-linejoin="round" transform="translate(0,' + f(-w * 0.22) + ')"/>';
  }

  /* Окно/дверь на правой грани коробки: t0..t1 — доля ширины от переднего ребра, zLo..zHi — высота. */
  function sideWindow(u, v, hu, hv, t0, t1, zLo, zHi, fill) {
    function at(t, z) {
      var fu = u + hu, fv0 = v + hv, fv1 = v - hv;
      return P(fu, fv0 + (fv1 - fv0) * t, z);
    }
    return '<path d="M' + at(t0, zHi) + 'L' + at(t1, zHi) + 'L' + at(t1, zLo) + 'L' + at(t0, zLo) + 'Z" fill="' + fill + '"/>';
  }

  /* Окно на левой грани коробки: t — доля ширины от переднего ребла в сторону левого угла. */
  function frontWindow(u, v, hu, hv, t0, t1, zLo, zHi, fill) {
    function at(t, z) {
      var fv = v + hv, fu0 = u + hu, fu1 = u - hu;
      return P(fu0 + (fu1 - fu0) * t, fv, z);
    }
    return '<path d="M' + at(t0, zHi) + 'L' + at(t1, zHi) + 'L' + at(t1, zLo) + 'L' + at(t0, zLo) + 'Z" fill="' + fill + '"/>';
  }

  /* Стандартная железобетонная плита-основание с разметкой. */
  function slab(hu, hv) {
    hu = hu || 62; hv = hv || 62;
    var L = P(-hu, hv, 16), F = P(hu, hv, 16), R = P(hu, -hv, 16);
    var Li = P(-hu + 10, hv - 10, 16), Fi = P(hu - 10, hv - 10, 16),
        Ri = P(hu - 10, -hv + 10, 16), Bi = P(-hu + 10, -hv + 10, 16);
    return box(0, 0, hu, hv, 16, 'concrete') +
      '<path d="M' + Li + 'L' + Fi + 'L' + Ri + 'L' + Bi + 'Z" fill="none" stroke="rgba(40,52,66,.3)" stroke-width="1.5"/>' +
      '<path d="M' + L + 'L' + F + 'L' + R + '" fill="none" stroke="#f4c93c" stroke-width="2.2" stroke-linejoin="round"/>';
  }

  UA.primitives = {
    pt: pt, P: P,
    box: box, cyl: cyl, band: band, disk: disk, sphere: sphere, leg: leg,
    tube: tube, sideWindow: sideWindow, frontWindow: frontWindow, slab: slab,
    /* Отдать накопленные градиенты и очистить накопитель. */
    takeDefs: function () { var out = ''; for (var id in defs) { if (Object.prototype.hasOwnProperty.call(defs, id)) { out += defs[id]; } } defs = {}; return out; }
  };
})(window.UnitArt);
