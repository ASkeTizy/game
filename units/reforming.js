/* Визуал «Каталитический риформинг»: три реактора в ряд, печь с трубой,
   компрессорный блок. */
window.UnitArt = window.UnitArt || {};
(function (UA) {
  'use strict';
  var P = UA.primitives;

  UA.reforming = function () {
    // Три реактора вдоль оси v — рисуем сзади наперёд
    var reactors = [-30, 0, 30].map(function (v) {
      return P.cyl(14, v, 13, 100, 'blue', 16, 0.5) + P.disk(14, v, 16, 60, '#3f4854');
    }).join('');

    return [
      P.slab(62, 62),

      // Печь (красный корпус) и дымовая труба
      P.box(-22, -24, 20, 15, 54, 'red', 16),
      P.sideWindow(-22, -24, 20, 15, 0.4, 0.68, 28, 42, '#ffb524'),
      P.cyl(-34, -32, 6, 58, 'steelDark', 70),
      P.disk(-34, -32, 6, 128, '#3f4854'),

      // Реакторы и коллектор между ними
      reactors,
      P.tube([[14, -30, 104], [14, 30, 104]], 5),
      P.tube([[-2, -9, 60], [14, -9, 60]], 6),

      // Компрессорный блок
      P.box(-26, 30, 13, 10, 22, 'steel', 16)
    ].join('');
  };

  UA.reforming.height = 140;
  UA.reforming.steam = [[-2, -165]];
})(window.UnitArt);
