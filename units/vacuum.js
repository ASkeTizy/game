/* Визуал «Вакуумный блок»: ректификационная колонна, вакуумный резервуар
   и насосный блок. */
window.UnitArt = window.UnitArt || {};
(function (UA) {
  'use strict';
  var P = UA.primitives;

  UA.vacuum = function () {
    return [
      P.slab(62, 62),

      // Конденсаторный блок сзади
      P.box(-34, -30, 12, 10, 20, 'steelDark', 16),

      // Вакуумная колонна
      P.cyl(-14, -2, 24, 112, 'steel', 16, 0.5),
      P.band(-14, -2, 24, 92, 102, 'blue'),
      P.disk(-14, -2, 29, 50),
      P.disk(-14, -2, 29, 84),

      // Вакуумный резервуар (синий)
      P.cyl(30, 22, 26, 64, 'blue', 16, 0.35),
      P.tube([[-14, 10, 70], [30, 10, 70], [30, 22, 70]], 6),

      // Насосный блок
      P.box(-28, 34, 12, 9, 18, 'blueDark', 16)
    ].join('');
  };

  UA.vacuum.height = 146;
  UA.vacuum.steam = [[-12, -152]];
})(window.UnitArt);
