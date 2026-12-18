(function (global) {
  'use strict';

  function validatePlan(plan) {
    var errors = [];
    if (!plan || !Array.isArray(plan.zones)) {
      return { valid: false, errors: ['Plan structure is invalid.'] };
    }

    var zoneNames = Object.create(null);
    var seatTuples = Object.create(null);
    var seatGuids = Object.create(null);

    plan.zones.forEach(function (zone) {
      var zName = (zone.name || '').trim();
      if (!zName) {
        errors.push('Every zone must have a non-empty name.');
      } else if (zoneNames[zName]) {
        errors.push('You have multiple zones named "' + zName + '". Zone names must be unique.');
      } else {
        zoneNames[zName] = true;
      }

      (zone.rows || []).forEach(function (row) {
        var rNum = row.row_number != null ? String(row.row_number) : '';
        (row.seats || []).forEach(function (seat) {
          var sNum = seat.seat_number != null ? String(seat.seat_number) : '';
          var tupleKey = zName + '::' + rNum + '::' + sNum;
          if (seatTuples[tupleKey]) {
            if (!seatTuples[tupleKey + '_reported']) {
              errors.push(
                'You have multiple seats with zone "' + zName + '", row "' + rNum + '", and seat "' + sNum + '". This is going to be very confusing.'
              );
              seatTuples[tupleKey + '_reported'] = true;
            }
          } else {
            seatTuples[tupleKey] = true;
          }

          if (seat.seat_guid) {
            if (seatGuids[seat.seat_guid]) {
              errors.push('Duplicate internal Seat ID "' + seat.seat_guid + '" detected.');
            } else {
              seatGuids[seat.seat_guid] = true;
            }
          }
        });
      });
    });

    return {
      valid: errors.length === 0,
      errors: errors
    };
  }

  global.SeatEditor = global.SeatEditor || {};
  global.SeatEditor.Validation = {
    validatePlan: validatePlan
  };
})(window);
