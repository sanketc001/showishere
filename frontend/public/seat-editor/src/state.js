(function (global) {
  'use strict';

  function uuid() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return global.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function createDefaultCategories() {
    return [
      { name: 'VIP', color: '#e03400', price: '', note: '', fixed: false },
      { name: 'Platinum', color: '#bb36d3', price: '', note: '', fixed: false },
      { name: 'Diamond', color: '#3a863d', price: '', note: '', fixed: false },
      { name: 'Gold', color: '#1075da', price: '', note: '', fixed: false },
      { name: 'Regular', color: '#00819e', price: '', note: '', fixed: false },
      { name: 'Wheelchair', color: '#003F87', price: '', note: '', fixed: true, icon: 'wheelchair' },
      { name: 'Reserved', color: '#E9E9E9', fixed: true, frozen: true }
    ];
  }

  function ensureFixedCategories(categories) {
    var existingWheelchair = Array.isArray(categories)
      ? categories.find(function (c) { return c && c.name === 'Wheelchair'; })
      : null;
    var list = Array.isArray(categories) ? categories.filter(function (c) {
      return c && c.name !== 'Wheelchair' && c.name !== 'Reserved';
    }).map(function (c) {
      return {
        name: String(c.name || 'Category'),
        color: c.color || '#1D4ED8',
        price: c.price !== undefined && c.price !== null ? c.price : '',
        note: c.note || '',
        fixed: false,
        ticket: !!c.ticket
      };
    }) : [];
    list.push({
      name: 'Wheelchair',
      color: '#003F87',
      price: existingWheelchair && existingWheelchair.price !== undefined && existingWheelchair.price !== null ? existingWheelchair.price : '',
      note: existingWheelchair && existingWheelchair.note ? existingWheelchair.note : '',
      counts_as: existingWheelchair && existingWheelchair.counts_as ? String(existingWheelchair.counts_as) : '',
      fixed: true,
      icon: 'wheelchair'
    });
    list.push({ name: 'Reserved', color: '#E9E9E9', fixed: true, frozen: true });
    return list;
  }

  function createDefaultPlan() {
    var defaultZoneId = uuid();
    return {
      name: 'Seat map',
      venue_name: '',
      defaultSeatSize: 20,
      defaultBorderRadius: 5,
      categories: createDefaultCategories(),
      zones: [
        {
          id: defaultZoneId,
          name: 'Ground floor',
          locked: false,
          position: { x: 0, y: 0 },
          rows: [],
          areas: []
        }
      ]
    };
  }

  var listeners = [];
  var history = [];
  var historyIndex = -1;
  var MAX_HISTORY = 80;

  var store = {
    plan: createDefaultPlan(),
    activeZoneId: null,
    tool: 'select', // select, seatselect, rows, row, rect, circle, ellipse, polygon, text
    selection: {
      type: 'none', // 'none' | 'rows' | 'seats' | 'areas' | 'mixed'
      ids: [],
      rowIds: [],
      areaIds: []
    },
    clipboard: null,
    view: {
      x: 0,
      y: 0,
      zoom: 1,
      showGrid: true
    },
    backgroundImage: null, // { src, x, y, width, height, opacity }
    rowToolSpacing: 26,
    circleAlignMode: null, // null | 'radius' | 'center'
    statusExtra: null
  };

  store.activeZoneId = store.plan.zones[0].id;

  function initHistory() {
    history = [deepClone(store.plan)];
    historyIndex = 0;
  }
  initHistory();

  function pushHistory() {
    var snap = deepClone(store.plan);
    history = history.slice(0, historyIndex + 1);
    history.push(snap);
    if (history.length > MAX_HISTORY) {
      history.shift();
    } else {
      historyIndex++;
    }
    historyIndex = history.length - 1;
    notify('history');
  }

  function canUndo() {
    return historyIndex > 0;
  }

  function canRedo() {
    return historyIndex < history.length - 1;
  }

  function undo() {
    if (!canUndo()) return false;
    historyIndex--;
    store.plan = deepClone(history[historyIndex]);
    ensureActiveZone();
    clearSelection(false);
    notify('plan');
    return true;
  }

  function redo() {
    if (!canRedo()) return false;
    historyIndex++;
    store.plan = deepClone(history[historyIndex]);
    ensureActiveZone();
    clearSelection(false);
    notify('plan');
    return true;
  }

  function ensureActiveZone() {
    if (!store.plan.zones.length) {
      var z = {
        id: uuid(),
        name: 'Ground floor',
        locked: false,
        position: { x: 0, y: 0 },
        rows: [],
        areas: []
      };
      store.plan.zones.push(z);
      store.activeZoneId = z.id;
      return;
    }
    var exists = store.plan.zones.some(function (z) {
      return z.id === store.activeZoneId;
    });
    if (!exists) {
      store.activeZoneId = store.plan.zones[0].id;
    }
  }

  function getActiveZone() {
    ensureActiveZone();
    return store.plan.zones.find(function (z) {
      return z.id === store.activeZoneId;
    });
  }

  function setActiveZone(zoneId) {
    if (store.activeZoneId === zoneId) return;
    store.activeZoneId = zoneId;
    clearSelection(false);
    notify('zone');
  }

  function setTool(toolName) {
    store.circleAlignMode = null;
    if (store.tool === toolName) return;
    store.tool = toolName;
    if (toolName !== 'select' && toolName !== 'seatselect') {
      clearSelection(false);
    } else if (toolName === 'seatselect' && store.selection.type !== 'seats') {
      clearSelection(false);
    } else if (toolName === 'select' && store.selection.type === 'seats') {
      clearSelection(false);
    }
    notify('tool');
  }

  function setSelection(type, ids, shouldNotify, extra) {
    store.circleAlignMode = null;
    if (type === 'mixed' && extra) {
      var rIds = extra.rowIds ? extra.rowIds.slice() : [];
      var aIds = extra.areaIds ? extra.areaIds.slice() : [];
      if (rIds.length && aIds.length) {
        store.selection = {
          type: 'mixed',
          ids: rIds.concat(aIds),
          rowIds: rIds,
          areaIds: aIds
        };
      } else if (rIds.length) {
        store.selection = { type: 'rows', ids: rIds, rowIds: rIds, areaIds: [] };
      } else if (aIds.length) {
        store.selection = { type: 'areas', ids: aIds, rowIds: [], areaIds: aIds };
      } else {
        store.selection = { type: 'none', ids: [], rowIds: [], areaIds: [] };
      }
    } else {
      store.selection = {
        type: ids && ids.length ? type : 'none',
        ids: ids ? ids.slice() : [],
        rowIds: type === 'rows' && ids ? ids.slice() : [],
        areaIds: type === 'areas' && ids ? ids.slice() : []
      };
    }
    if (shouldNotify !== false) {
      notify('selection');
    }
  }

  function clearSelection(shouldNotify) {
    store.circleAlignMode = null;
    store.selection = { type: 'none', ids: [], rowIds: [], areaIds: [] };
    if (shouldNotify !== false) {
      notify('selection');
    }
  }

  function getCategory(catName) {
    if (!catName) return null;
    return store.plan.categories.find(function (c) {
      return c.name === catName;
    }) || null;
  }

  function getCategoryColor(catName) {
    var cat = getCategory(catName);
    return cat ? cat.color : null;
  }

  function getTotalSeatCount() {
    var total = 0;
    store.plan.zones.forEach(function (z) {
      (z.rows || []).forEach(function (r) {
        (r.seats || []).forEach(function (s) {
          if (s.category !== 'Reserved') total++;
        });
      });
    });
    return total;
  }

  function getReservedSeatCount() {
    var total = 0;
    store.plan.zones.forEach(function (z) {
      (z.rows || []).forEach(function (r) {
        (r.seats || []).forEach(function (s) {
          if (s.category === 'Reserved') total++;
        });
      });
    });
    return total;
  }

  function getCategorySeatCount(catName) {
    var total = 0;
    store.plan.zones.forEach(function (z) {
      (z.rows || []).forEach(function (r) {
        (r.seats || []).forEach(function (s) {
          if (s.category === catName) total++;
        });
      });
    });
    return total;
  }

  function getUncategorizedSeatCount() {
    var total = 0;
    store.plan.zones.forEach(function (z) {
      (z.rows || []).forEach(function (r) {
        (r.seats || []).forEach(function (s) {
          if (!s.category) total++;
        });
      });
    });
    return total;
  }

  /*
   * Ticket mode (ShowIsHere): the categories are the ticket types of the date being mapped. Their name
   * and price are fixed, and seats marked in a category can't outnumber its ticket quantity. Wheelchair
   * seats are sold in the category chosen as its `counts_as` and count towards that category.
   */
  var TICKET_COLORS = ['#e03400', '#1075da', '#3a863d', '#bb36d3', '#00819e', '#f59e0b', '#db2777', '#4f46e5', '#0d9488', '#65a30d'];

  function ticketLimits() {
    if (!store.ticketCategories) return null;
    var out = {};
    store.ticketCategories.forEach(function (t) { out[t.name] = Number(t.quantity) || 0; });
    return out;
  }

  /** {category: seats} with wheelchair seats counted again in their `counts_as` category. */
  function effectiveCounts() {
    var counts = {};
    var wheel = getCategory('Wheelchair');
    var wheelAs = wheel && wheel.counts_as ? wheel.counts_as : '';
    store.plan.zones.forEach(function (z) {
      (z.rows || []).forEach(function (r) {
        (r.seats || []).forEach(function (s) {
          if (!s.category || s.category === 'Reserved') return;
          counts[s.category] = (counts[s.category] || 0) + 1;
          if (s.category === 'Wheelchair' && wheelAs) counts[wheelAs] = (counts[wheelAs] || 0) + 1;
        });
      });
    });
    return counts;
  }

  /** Categories over their ticket quantity: [{name, seats, limit}]. */
  function overLimit() {
    var limits = ticketLimits();
    if (!limits) return [];
    var counts = effectiveCounts();
    return Object.keys(limits).filter(function (n) { return (counts[n] || 0) > limits[n]; })
      .map(function (n) { return { name: n, seats: counts[n] || 0, limit: limits[n] }; });
  }

  /**
   * Runs change() and keeps it only if no category goes over its ticket quantity because of it.
   * Returns null when kept, else the category that would go over.
   */
  function tryCategoryChange(change, undoChange) {
    var before = {};
    overLimit().forEach(function (o) { before[o.name] = o.seats; });
    change();
    var bad = overLimit().filter(function (o) { return before[o.name] === undefined || o.seats > before[o.name]; })[0];
    if (bad) {
      undoChange();
      return bad;
    }
    return null;
  }

  /** True if one more seat can go in this category without passing its ticket quantity. */
  function canAddSeat(cat) {
    var limits = ticketLimits();
    if (!limits || !cat || cat === 'Reserved') return true;
    var counts = effectiveCounts();
    var wheel = getCategory('Wheelchair');
    var target = cat === 'Wheelchair' ? (wheel && wheel.counts_as) || '' : cat;
    return !target || limits[target] === undefined || (counts[target] || 0) + 1 <= limits[target];
  }

  function assignCategory(seats, cat) {
    var prev = seats.map(function (s) { return s.category; });
    return tryCategoryChange(
      function () { seats.forEach(function (s) { s.category = cat; }); },
      function () { seats.forEach(function (s, i) { s.category = prev[i]; }); }
    );
  }

  /** Sets the ticket categories; returns how many seats lost a category that is no longer sold. */
  function applyTicketCategories(list) {
    store.ticketCategories = list.map(function (t) { return { name: String(t.name), price: t.price, quantity: Number(t.quantity) || 0 }; });
    var old = store.plan.categories || [];
    var cats = store.ticketCategories.map(function (t, i) {
      var prev = old.find(function (c) { return c.name === t.name; });
      return {
        name: t.name,
        color: prev && !prev.fixed ? prev.color : TICKET_COLORS[i % TICKET_COLORS.length],
        price: t.price,
        note: prev && prev.note ? prev.note : '',
        fixed: false,
        ticket: true
      };
    });
    var names = cats.map(function (c) { return c.name; });
    var wheel = old.find(function (c) { return c.name === 'Wheelchair'; }) || {};
    var wheelAs = wheel.counts_as && names.indexOf(wheel.counts_as) !== -1 ? wheel.counts_as : '';
    var wheelCat = names.find(function (n) { return n === wheelAs; });
    cats.push({
      name: 'Wheelchair', color: '#003F87', note: wheel.note || '', fixed: true, icon: 'wheelchair',
      counts_as: wheelAs,
      price: wheelCat ? store.ticketCategories[names.indexOf(wheelCat)].price : ''
    });
    cats.push({ name: 'Reserved', color: '#E9E9E9', fixed: true, frozen: true });
    store.plan.categories = cats;
    var cleared = 0;
    store.plan.zones.forEach(function (z) {
      (z.rows || []).forEach(function (r) {
        (r.seats || []).forEach(function (s) {
          if (s.category && s.category !== 'Wheelchair' && s.category !== 'Reserved' && names.indexOf(s.category) === -1) {
            s.category = '';
            cleared++;
          }
        });
      });
    });
    return cleared;
  }

  function resetCategorizedSeatsInActiveZone() {
    var zone = getActiveZone();
    if (!zone || zone.locked) return 0;
    var changed = 0;
    (zone.rows || []).forEach(function (r) {
      (r.seats || []).forEach(function (s) {
        if (s.category) {
          s.category = '';
          changed++;
        }
      });
    });
    if (changed > 0) {
      pushHistory();
      notify('plan');
    }
    return changed;
  }

  function resetPlan() {
    store.plan = createDefaultPlan();
    if (store.ticketCategories) applyTicketCategories(store.ticketCategories);
    store.activeZoneId = store.plan.zones[0].id;
    store.backgroundImage = null;
    clearSelection(false);
    initHistory();
    notify('plan');
  }

  function loadPlanData(rawPlan) {
    var normalized = {
      name: rawPlan.name || 'Seat map',
      venue_name: rawPlan.venue_name || '',
      defaultSeatSize: rawPlan.defaultSeatSize || 20,
      defaultBorderRadius: rawPlan.defaultBorderRadius != null ? rawPlan.defaultBorderRadius : 5,
      categories: Array.isArray(rawPlan.categories) && rawPlan.categories.length
        ? ensureFixedCategories(rawPlan.categories)
        : createDefaultCategories(),
      zones: Array.isArray(rawPlan.zones) && rawPlan.zones.length
        ? rawPlan.zones.map(function (z) {
            var zx = (z.position && z.position.x) || 0;
            var zy = (z.position && z.position.y) || 0;
            return {
              id: z.id || uuid(),
              name: z.name || 'Ground floor',
              locked: !!z.locked,
              position: { x: zx, y: zy },
              rows: (z.rows || []).map(function (r) {
                return {
                  id: r.id || uuid(),
                  position: r.position || { x: 0, y: 0 },
                  row_number: r.row_number != null ? String(r.row_number) : '1',
                  row_label: r.row_label || '',
                  row_number_position: r.row_number_position || 'both',
                  seat_numbering: r.seat_numbering || 'numeric',
                  seat_start_at: r.seat_start_at || 1,
                  seat_reversed: !!r.seat_reversed,
                  seat_label: r.seat_label || '',
                  seats: (r.seats || []).map(function (s) {
                    // Convert Pretix radius to square size if importing an original Pretix JSON
                    var size = s.size != null ? s.size : (s.radius != null ? s.radius * 2 : 20);
                    var br = s.border_radius != null ? s.border_radius : Math.round(size * 0.25);
                    return {
                      id: s.id || uuid(),
                      seat_guid: s.seat_guid || uuid(),
                      seat_number: s.seat_number != null ? String(s.seat_number) : '1',
                      position: s.position || { x: 0, y: 0 },
                      size: size,
                      border_radius: br,
                      category: s.category || '',
                      optimizer_hint: s.optimizer_hint || ''
                    };
                  })
                };
              }),
              areas: (z.areas || []).map(function (a) {
                return Object.assign({
                  id: a.id || uuid(),
                  shape: a.shape || 'rectangle',
                  position: a.position || { x: 0, y: 0 },
                  rotation: a.rotation || 0,
                  color: a.color || '#cccccc',
                  border_color: a.border_color || '#000000',
                  text: a.text || '',
                  text_size: a.text_size || 16,
                  text_color: a.text_color || '#333333',
                  text_position: a.text_position || { x: 0, y: 0 }
                }, a);
              })
            };
          })
        : createDefaultPlan().zones
    };

    store.plan = normalized;
    if (store.ticketCategories) store.lastCleared = applyTicketCategories(store.ticketCategories);
    store.activeZoneId = normalized.zones[0].id;
    clearSelection(false);
    initHistory();
    notify('plan');
  }

  function subscribe(fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (l) { return l !== fn; });
    };
  }

  function notify(reason) {
    listeners.forEach(function (fn) {
      try {
        fn(reason || 'update', store);
      } catch (err) {
        console.error(err);
      }
    });
  }

  global.SeatEditor = global.SeatEditor || {};
  global.SeatEditor.State = {
    store: store,
    uuid: uuid,
    deepClone: deepClone,
    pushHistory: pushHistory,
    canUndo: canUndo,
    canRedo: canRedo,
    undo: undo,
    redo: redo,
    getActiveZone: getActiveZone,
    setActiveZone: setActiveZone,
    setTool: setTool,
    setSelection: setSelection,
    clearSelection: clearSelection,
    getCategory: getCategory,
    getCategoryColor: getCategoryColor,
    getTotalSeatCount: getTotalSeatCount,
    getReservedSeatCount: getReservedSeatCount,
    getCategorySeatCount: getCategorySeatCount,
    getUncategorizedSeatCount: getUncategorizedSeatCount,
    resetCategorizedSeatsInActiveZone: resetCategorizedSeatsInActiveZone,
    resetPlan: resetPlan,
    loadPlanData: loadPlanData,
    applyTicketCategories: applyTicketCategories,
    overLimit: overLimit,
    effectiveCounts: effectiveCounts,
    tryCategoryChange: tryCategoryChange,
    assignCategory: assignCategory,
    canAddSeat: canAddSeat,
    subscribe: subscribe,
    notify: notify
  };
})(window);
