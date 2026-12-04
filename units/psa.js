/* Визуал «Блок выделения ВСГ (КБА / PSA)»: четыре адсорбера в ряд,
   общий коллектор, буферный шар и компрессорный блок. */
window.UnitArt = window.UnitArt || {};
(function (UA) {
  'use strict';
  var P = UA.primitives;

  UA.psa = function () {
    // Четыре адсорбера вдоль оси v — рисуем сзади наперёд
    var adsorbers = [-36, -12, 12, 36].map(function (v) {
      return P.cyl(-4, v, 10, 84, 'blue', 16, 0.5);
    }).join('');

    return [
      P.slab(60, 60),

      // Буферный шар на опорах
      P.leg(18, -22, 28), P.leg(34, -22, 28), P.leg(26, -30, 28), P.leg(26, -14, 28),
      P.sphere(26, -22, 38, 16, 'white'),

      // Адсорберы и коллектор между ними
      adsorbers,
      P.tube([[-4, -36, 40], [-4, 36, 40]], 5),

      // Компрессорный блок
      P.box(16, 30, 13, 9, 22, 'steel', 16)
    ].join('');
  };

  UA.psa.height = 108;
  UA.psa.steam = [[32, -106]];
})(window.UnitArt);
