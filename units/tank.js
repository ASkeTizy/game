/* Визуал «Резервуар с нефтью» — стартовая точка завода:
   большой вертикальный резервуар со лестницей и насосной станцией. */
window.UnitArt = window.UnitArt || {};
(function (UA) {
  'use strict';
  var P = UA.primitives;

  UA.tank = function () {
    // Лестница вдоль стенки резервуара: два поручня и ступеньки
    var stair = '<path d="M-64,36 L62,-78" stroke="#5b6673" stroke-width="3" stroke-linecap="round"/>' +
                '<path d="M-58,30 L68,-84" stroke="#5b6673" stroke-width="3" stroke-linecap="round"/>';
    for (var i = 0; i < 9; i++) {
      var t = i / 8, x1 = -64 + 126 * t, y1 = 36 - 114 * t;
      stair += '<path d="M' + x1 + ',' + y1 + 'l6,-6" stroke="#5b6673" stroke-width="2"/>';
    }

    return [
      P.slab(86, 86),

      // Корпус резервуара с синей полосой
      P.cyl(0, 0, 100, 92, 'white', 16),
      P.band(0, 0, 100, 70, 78, 'blue'),
      P.band(0, 0, 100, 30, 34, 'steelDark'),
      stair,

      // Вентиляционный патрубок на крыше
      P.cyl(-12, -10, 14, 10, 'steelDark', 108),
      P.disk(-12, -10, 14, 118, '#3f4854'),

      // Насосная станция (синий блок)
      P.box(-30, 52, 13, 9, 18, 'blue', 16)
    ].join('');
  };

  UA.tank.height = 122;
  UA.tank.steam = [];
})(window.UnitArt);
