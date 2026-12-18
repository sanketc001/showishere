(function (global) {
  'use strict';

  function toAlpha(indexZeroBased, upper) {
    var n = Math.max(0, Math.floor(indexZeroBased));
    var result = '';
    do {
      var rem = n % 26;
      result = String.fromCharCode((upper ? 65 : 97) + rem) + result;
      n = Math.floor(n / 26) - 1;
    } while (n >= 0);
    return result;
  }

  function formatNumber(indexZeroBased, mode, startAt) {
    var start = parseInt(startAt, 10);
    if (isNaN(start) || start < 1) start = 1;
    var val = indexZeroBased + start;

    if (mode === 'alpha_upper') {
      return toAlpha(val - 1, true);
    }
    if (mode === 'alpha_lower') {
      return toAlpha(val - 1, false);
    }
    return String(val);
  }

  function generateSeatNumbers(count, mode, startAt, reversed) {
    var start = parseInt(startAt, 10);
    if (isNaN(start) || start < 1) start = 1;

    var nums = [];
    if (mode === 'odd_even') {
      // Alternating center-out or split odd/even: odd numbers on one side, even on the other
      var odds = [];
      var evens = [];
      for (var i = 0; i < count; i++) {
        var n = start + i;
        if (i % 2 === 0) odds.push(String(start + odds.length * 2));
        else evens.push(String(start + 1 + evens.length * 2));
      }
      nums = odds.reverse().concat(evens);
    } else {
      for (var j = 0; j < count; j++) {
        nums.push(formatNumber(j, mode, start));
      }
    }

    if (reversed) {
      nums.reverse();
    }
    return nums;
  }

  function applyRowNumbering(rows, mode, startAt, reversed) {
    if (!rows || !rows.length) return;
    var count = rows.length;
    for (var i = 0; i < count; i++) {
      var idx = reversed ? count - 1 - i : i;
      rows[i].row_number = formatNumber(idx, mode, startAt);
    }
  }

  function applySeatNumbering(row) {
    if (!row || !row.seats) return;
    var mode = row.seat_numbering || 'numeric';
    var startAt = row.seat_start_at || 1;
    var reversed = !!row.seat_reversed;
    var nums = generateSeatNumbers(row.seats.length, mode, startAt, reversed);
    for (var i = 0; i < row.seats.length; i++) {
      row.seats[i].seat_number = nums[i];
    }
  }

  global.SeatEditor = global.SeatEditor || {};
  global.SeatEditor.Numbering = {
    formatNumber: formatNumber,
    generateSeatNumbers: generateSeatNumbers,
    applyRowNumbering: applyRowNumbering,
    applySeatNumbering: applySeatNumbering
  };
})(window);
