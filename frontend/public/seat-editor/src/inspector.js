(function (global) {
  'use strict';

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') el.className = attrs[k];
        else if (k === 'text') el.textContent = attrs[k];
        else if (k === 'html') el.innerHTML = attrs[k];
        else if (k.indexOf('on') === 0 && typeof attrs[k] === 'function') {
          el.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        } else if (attrs[k] !== undefined && attrs[k] !== null) {
          el.setAttribute(k, String(attrs[k]));
        }
      });
    }
    if (Array.isArray(children)) {
      children.forEach(function (c) {
        if (c) el.appendChild(c);
      });
    }
    return el;
  }

  function helpBadge(tip) {
    if (!tip) return null;
    return h('span', { class: 'help-badge', 'data-help': tip, html: '<i class="bi bi-info-circle"></i>' });
  }

  function toolboxRow(labelText, inputEl, helpText) {
    var labelChildren = [document.createTextNode(labelText)];
    if (helpText) labelChildren.push(helpBadge(helpText));
    return h('div', { class: 'toolbox-row' }, [
      h('div', { class: 'toolbox-label' }, labelChildren),
      h('div', { class: 'toolbox-input' }, [inputEl])
    ]);
  }

  function createStepper(value, step, min, max, onChange) {
    var wrap = h('div', { class: 'stepper' });
    var input = h('input', {
      type: 'text',
      class: 'stepper-input',
      value: value !== undefined && value !== null ? String(value) : ''
    });

    function commit(val) {
      var num = parseFloat(val);
      if (isNaN(num)) return;
      if (min !== undefined && num < min) num = min;
      if (max !== undefined && num > max) num = max;
      num = Math.round(num * 100) / 100;
      input.value = String(num);
      onChange(num);
    }

    var minusBtn = h('button', {
      type: 'button',
      class: 'stepper-btn',
      text: '−',
      onClick: function () {
        var curr = parseFloat(input.value);
        if (isNaN(curr)) curr = 0;
        commit(curr - (step || 1));
      }
    });

    var plusBtn = h('button', {
      type: 'button',
      class: 'stepper-btn',
      text: '+',
      onClick: function () {
        var curr = parseFloat(input.value);
        if (isNaN(curr)) curr = 0;
        commit(curr + (step || 1));
      }
    });

    input.addEventListener('change', function () {
      commit(input.value);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        commit(input.value);
        input.blur();
      }
    });

    wrap.appendChild(minusBtn);
    wrap.appendChild(input);
    wrap.appendChild(plusBtn);
    return wrap;
  }

  function createSelect(options, currentVal, onChange) {
    var sel = h('select', { class: 'select-input' });
    options.forEach(function (opt) {
      var o = h('option', { value: opt.value, text: opt.label });
      if (opt.value === currentVal) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      onChange(sel.value);
    });
    return sel;
  }

  function createSwitch(checked, onChange) {
    var label = h('label', { class: 'switch' });
    var input = h('input', { type: 'checkbox' });
    input.checked = !!checked;
    input.addEventListener('change', function () {
      onChange(input.checked);
    });
    label.appendChild(input);
    label.appendChild(h('span', { class: 'switch-slider' }));
    return label;
  }

  function createColorField(colorVal, onChange, allowTransparent) {
    var isTransp = colorVal === 'transparent' || colorVal === 'none';
    var val = isTransp ? 'transparent' : (colorVal || '#cccccc');
    var wrap = h('div', { class: 'color-field' });
    var swatch = h('input', { type: 'color', class: 'color-swatch-input', value: normalizeHex(isTransp ? '#ffffff' : val) });
    var hex = h('input', { type: 'text', class: 'color-hex-input', value: val });

    swatch.addEventListener('input', function () {
      hex.value = swatch.value;
      onChange(swatch.value, false);
    });
    swatch.addEventListener('change', function () {
      onChange(swatch.value, true);
    });
    hex.addEventListener('change', function () {
      var v = hex.value.trim();
      if (v === 'transparent' || v === 'none') {
        onChange('transparent', true);
      } else if (/^#[0-9a-fA-F]{6}$/.test(v)) {
        swatch.value = v;
        onChange(v, true);
      }
    });

    wrap.appendChild(swatch);
    wrap.appendChild(hex);
    if (allowTransparent) {
      wrap.appendChild(h('button', {
        type: 'button',
        class: 'color-clear-btn',
        title: 'Set transparent (none)',
        text: '×',
        onClick: function () {
          hex.value = 'transparent';
          onChange('transparent', true);
        }
      }));
    }
    return wrap;
  }

  function normalizeHex(c) {
    if (!c) return '#cccccc';
    if (/^#[0-9a-fA-F]{6}$/.test(c)) return c;
    if (/^#[0-9a-fA-F]{3}$/.test(c)) {
      return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    }
    return '#cccccc';
  }

  function initInspector(canvasApi) {
    var State = global.SeatEditor.State;
    var Numbering = global.SeatEditor.Numbering;
    var Modals = global.SeatEditor.Modals;
    var store = State.store;

    var zonesListEl = document.getElementById('zones-list');
    var toolboxEl = document.getElementById('toolbox-content');

    document.getElementById('btn-add-zone').addEventListener('click', function () {
      Modals.openZoneModal(null);
    });

    function renderZones() {
      zonesListEl.innerHTML = '';
      var activeZone = State.getActiveZone();

      store.plan.zones.forEach(function (zone, idx) {
        var isSelected = zone.id === activeZone.id;
        var row = h('div', {
          class: 'tree-row' + (isSelected ? ' selected' : '') + (zone.locked ? ' locked' : ''),
          onClick: function () {
            State.setActiveZone(zone.id);
          }
        });

        var main = h('div', { class: 'tree-row-main' }, [
          h('span', {
            class: 'tree-row-icon',
            html: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12,16L19.36,10.27L21,9L12,2L3,9L4.63,10.27M12,18.54L4.62,12.81L3,14.07L12,21.07L21,14.07L19.37,12.8L12,18.54Z"/></svg>'
          }),
          h('span', { class: 'tree-row-name', text: zone.name })
        ]);

        var actions = h('div', { class: 'tree-row-actions' });

        // Up
        actions.appendChild(h('button', {
          type: 'button',
          class: 'row-mini-btn',
          title: 'Move zone up',
          html: '<svg viewBox="0 0 24 24"><path d="M13,20H11V8L5.5,13.5L4.08,12.08L12,4.16L19.92,12.08L18.5,13.5L13,8V20Z"/></svg>',
          onClick: function (e) {
            e.stopPropagation();
            if (idx > 0) {
              var tmp = store.plan.zones[idx - 1];
              store.plan.zones[idx - 1] = zone;
              store.plan.zones[idx] = tmp;
              State.pushHistory();
              State.notify('plan');
            }
          }
        }));

        // Down
        actions.appendChild(h('button', {
          type: 'button',
          class: 'row-mini-btn',
          title: 'Move zone down',
          html: '<svg viewBox="0 0 24 24"><path d="M11,4H13V16L18.5,10.5L19.92,11.92L12,19.84L4.08,11.92L5.5,10.5L11,16V4Z"/></svg>',
          onClick: function (e) {
            e.stopPropagation();
            if (idx < store.plan.zones.length - 1) {
              var tmp = store.plan.zones[idx + 1];
              store.plan.zones[idx + 1] = zone;
              store.plan.zones[idx] = tmp;
              State.pushHistory();
              State.notify('plan');
            }
          }
        }));

        // Rename
        actions.appendChild(h('button', {
          type: 'button',
          class: 'row-mini-btn',
          title: 'Rename zone',
          html: '<svg viewBox="0 0 24 24"><path d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z"/></svg>',
          onClick: function (e) {
            e.stopPropagation();
            Modals.openZoneModal(zone);
          }
        }));

        // Lock toggle
        actions.appendChild(h('button', {
          type: 'button',
          class: 'row-mini-btn' + (zone.locked ? ' active-lock' : ''),
          title: zone.locked ? 'Unlock zone' : 'Lock zone',
          html: '<svg viewBox="0 0 24 24"><path d="M12,17A2,2 0 0,0 14,15C14,13.89 13.1,13 12,13A2,2 0 0,0 10,15A2,2 0 0,0 12,17M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V10C4,8.89 4.9,8 6,8H7V6A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,3A3,3 0 0,0 9,6V8H15V6A3,3 0 0,0 12,3Z"/></svg>',
          onClick: function (e) {
            e.stopPropagation();
            zone.locked = !zone.locked;
            State.pushHistory();
            State.notify('plan');
          }
        }));

        // Delete
        if (store.plan.zones.length > 1) {
          actions.appendChild(h('button', {
            type: 'button',
            class: 'row-mini-btn',
            title: 'Delete zone',
            html: '<svg viewBox="0 0 24 24"><path d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>',
            onClick: function (e) {
              e.stopPropagation();
              if (confirm('Delete zone "' + zone.name + '" and all its contents?')) {
                store.plan.zones.splice(idx, 1);
                State.pushHistory();
                State.notify('plan');
              }
            }
          }));
        }

        row.appendChild(main);
        row.appendChild(actions);
        zonesListEl.appendChild(row);
      });
    }

    function renderDefaultToolbox() {
      // 1. Plan section (NO page Width/Height since entire screen is workspace)
      var planSec = h('div', { class: 'inspector-section' }, [
        h('div', { class: 'section-header' }, [
          h('div', { class: 'section-title-wrap' }, [h('span', { class: 'section-title', text: 'Plan' })])
        ])
      ]);

      var venueInput = h('input', {
        type: 'text',
        class: 'text-input',
        placeholder: 'e.g. Grand Theater',
        value: store.plan.venue_name || ''
      });
      venueInput.addEventListener('change', function () {
        store.plan.venue_name = venueInput.value.trim();
        State.pushHistory();
        State.notify('plan');
      });
      planSec.appendChild(toolboxRow('Venue name', venueInput, 'Used as the file name when saving JSON or exporting PDF.'));
      if (store.eventDate) {
        planSec.appendChild(toolboxRow('Date', h('div', { class: 'readonly-value', id: 'sih-plan-date', text: store.eventDate }),
          'The event date & time this seat map is for. Each date of an event has its own seat map.'));
      }

      var nameInput = h('input', { type: 'text', class: 'text-input', value: store.plan.name || 'Seat map' });
      nameInput.addEventListener('change', function () {
        store.plan.name = nameInput.value.trim() || 'Seat map';
        State.pushHistory();
        State.notify('plan');
      });
      planSec.appendChild(toolboxRow('Name', nameInput));

      planSec.appendChild(toolboxRow(
        'Seat size',
        createStepper(store.plan.defaultSeatSize || 20, 2, 10, 60, function (v) {
          store.plan.defaultSeatSize = v;
          State.pushHistory();
          State.notify('plan');
        }),
        'Default width and height for newly created rounded-square seats.'
      ));

      planSec.appendChild(toolboxRow(
        'Corner radius',
        createStepper(store.plan.defaultBorderRadius != null ? store.plan.defaultBorderRadius : 5, 1, 0, 30, function (v) {
          store.plan.defaultBorderRadius = v;
          State.pushHistory();
          State.notify('plan');
        }),
        'Default border-radius for rounded-square seats.'
      ));

      var activeSeatsCount = State.getTotalSeatCount();
      var reservedCount = State.getReservedSeatCount ? State.getReservedSeatCount() : 0;
      var seatCountText = reservedCount > 0
        ? activeSeatsCount + ' (' + reservedCount + ' reserved deducted)'
        : String(activeSeatsCount);

      planSec.appendChild(toolboxRow(
        'Number of seats',
        h('div', { class: 'readonly-value', text: seatCountText })
      ));

      toolboxEl.appendChild(planSec);
      toolboxEl.appendChild(h('hr', { class: 'inspector-divider' }));

      // 2. Categories section
      var catSec = h('div', { class: 'inspector-section' }, [
        h('div', { class: 'section-header' }, [
          h('div', { class: 'section-title-wrap' }, [h('span', { class: 'section-title', text: 'Categories' })]),
          store.ticketCategories ? null : h('button', {
            type: 'button',
            class: 'small-icon-btn',
            title: 'Create a new category',
            html: '<svg viewBox="0 0 24 24"><path d="M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z"/></svg>',
            onClick: function () {
              Modals.openCategoryModal(null);
            }
          })
        ])
      ]);

      var catList = h('div', { class: 'categories-list' });
      var WHEELCHAIR_SWATCH_SVG =
        '<svg viewBox="0 0 24 24">' +
          '<circle cx="9.2" cy="4.4" r="2.0" fill="#003F87"/>' +
          '<path d="M 8.6 6.8 L 8.6 13.8 L 14.6 13.8 L 17.4 19.6 L 20.2 18.3" fill="none" stroke="#003F87" stroke-width="2.1" stroke-linecap="square" stroke-linejoin="miter"/>' +
          '<path d="M 9.2 10.0 L 13.8 10.0" fill="none" stroke="#003F87" stroke-width="1.9"/>' +
          '<path d="M 7.15 11.16 A 4.9 4.9 0 1 0 14.04 17.47" fill="none" stroke="#003F87" stroke-width="2.1" stroke-linecap="butt"/>' +
        '</svg>';

      store.plan.categories.forEach(function (cat, idx) {
        var count = State.getCategorySeatCount(cat.name);
        var isFixed = !!cat.fixed;
        var swatchStyle = cat.icon === 'wheelchair'
          ? 'background:#ffffff;border:2px solid #003F87'
          : (cat.name === 'Reserved'
              ? 'background:#E9E9E9;border-color:#9ca3af'
              : 'background:#ffffff;border:2px solid ' + cat.color);
        var swatchEl = h('span', {
          class: 'cat-swatch',
          style: swatchStyle,
          html: cat.icon === 'wheelchair' ? WHEELCHAIR_SWATCH_SVG : ''
        });

        var hasPrice = cat.name !== 'Reserved' && cat.price !== '' && cat.price !== undefined && cat.price !== null;
        var priceBadge = hasPrice
          ? h('span', { class: 'cat-price-badge', text: '₹' + cat.price })
          : null;

        // Ticket mode: seats marked out of the category's ticket quantity, e.g. "63/100 seats"
        // (wheelchair seats count in their ticket category too).
        var ticket = store.ticketCategories && store.ticketCategories.find(function (t) { return t.name === cat.name; });
        var countLabel = ticket
          ? h('span', {
              class: 'tree-row-count',
              'data-testid': 'cat-seat-count',
              text: (State.effectiveCounts()[cat.name] || 0) + '/' + (Number(ticket.quantity) || 0) + ' seats'
            })
          : count > 0
          ? h('span', {
              class: 'tree-row-count',
              text: cat.name === 'Reserved'
                ? count + ' reserved'
                : count + (count === 1 ? ' seat' : ' seats')
            })
          : null;

        var editBtn = h('button', {
          type: 'button',
          class: 'row-mini-btn',
          title: cat.name === 'Wheelchair' ? 'Edit Wheelchair price & note' : 'Edit category',
          html: '<svg viewBox="0 0 24 24"><path d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z"/></svg>',
          onClick: function (e) {
            e.stopPropagation();
            Modals.openCategoryModal(cat, idx);
          }
        });

        var lockIcon = h('span', {
          class: 'cat-fixed-lock',
          title: 'Fixed category (cannot be deleted or renamed)',
          html: '<svg viewBox="0 0 24 24"><path d="M12,17A2,2 0 0,0 14,15C14,13.89 13.1,13 12,13A2,2 0 0,0 10,15A2,2 0 0,0 12,17M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V10C4,8.89 4.9,8 6,8H7V6A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,3A3,3 0 0,0 9,6V8H15V6A3,3 0 0,0 12,3Z"/></svg>'
        });

        var rightEl;
        if (cat.name === 'Reserved') {
          rightEl = lockIcon;
        } else if (cat.name === 'Wheelchair') {
          rightEl = h('div', { class: 'tree-row-fixed-actions' }, [
            h('div', { class: 'tree-row-actions' }, [editBtn]),
            lockIcon
          ]);
        } else if (cat.ticket && store.ticketCategories) {
          // Ticket categories come from the ticket types: they can't be deleted here.
          rightEl = h('div', { class: 'tree-row-actions' }, [editBtn]);
        } else {
          rightEl = h('div', { class: 'tree-row-actions' }, [
            editBtn,
            h('button', {
              type: 'button',
              class: 'row-mini-btn',
              title: 'Delete category',
              html: '<svg viewBox="0 0 24 24"><path d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>',
              onClick: function (e) {
                e.stopPropagation();
                store.plan.zones.forEach(function (z) {
                  z.rows.forEach(function (r) {
                    r.seats.forEach(function (s) {
                      if (s.category === cat.name) s.category = '';
                    });
                  });
                });
                store.plan.categories.splice(idx, 1);
                State.pushHistory();
                State.notify('plan');
              }
            })
          ]);
        }

        var row = h('div', { class: 'tree-row', title: cat.note || '' }, [
          h('div', { class: 'tree-row-main' }, [
            swatchEl,
            h('span', { class: 'tree-row-name', text: cat.name + (cat.name === 'Wheelchair' && cat.counts_as ? ' (' + cat.counts_as + ')' : '') }),
            priceBadge,
            countLabel
          ]),
          rightEl
        ]);
        catList.appendChild(row);
      });

      // Uncategory row: shows uncategorized seat count and resets categorized seats in active zone on click
      var uncatCount = State.getUncategorizedSeatCount ? State.getUncategorizedSeatCount() : 0;
      var uncatRow = h('div', {
        class: 'tree-row uncategory-row',
        title: 'Click to reset categorized seats in current zone to Uncategory',
        onClick: function () {
          var resetCount = State.resetCategorizedSeatsInActiveZone();
          if (resetCount > 0) {
            Modals.toast('Reset ' + resetCount + ' seat(s) to Uncategory');
          } else {
            Modals.toast('No categorized seats in current zone to reset');
          }
        }
      }, [
        h('div', { class: 'tree-row-main' }, [
          h('span', { class: 'cat-swatch', style: 'background:#ffffff;border:1px solid #111827' }),
          h('span', { class: 'tree-row-name', text: 'Uncategory' }),
          h('span', {
            class: 'tree-row-count',
            text: uncatCount + (uncatCount === 1 ? ' seat' : ' seats')
          })
        ]),
        h('span', { class: 'uncat-reset-hint', text: 'Reset' })
      ]);
      catList.appendChild(uncatRow);

      catSec.appendChild(catList);
      if (store.ticketCategories) {
        catSec.appendChild(h('p', {
          class: 'readonly-value',
          style: 'font-size:11px;line-height:1.4;margin-top:8px',
          text: store.ticketCategories.length
            ? 'Categories come from your ticket types: name and price are fixed. The count shows seats marked out of the ticket quantity (e.g. 63/100 seats); you can\'t mark more.'
            : 'Add ticket types for this date first: they become the seat categories.'
        }));
      }
      toolboxEl.appendChild(catSec);
      toolboxEl.appendChild(h('hr', { class: 'inspector-divider' }));

      // 3. Background picture section
      var bgSec = h('div', { class: 'inspector-section' }, [
        h('div', { class: 'section-header' }, [
          h('div', { class: 'section-title-wrap' }, [h('span', { class: 'section-title', text: 'Background picture' })])
        ]),
        h('p', {
          class: 'helper-text',
          text: 'The background you upload here will not be saved as part of your plan, it is just useful for placing objects on the plan.'
        })
      ]);

      var bgControls = h('div', { class: 'bg-controls-row' });
      bgControls.appendChild(h('button', {
        type: 'button',
        class: 'btn btn-secondary',
        text: 'UPLOAD IMAGE',
        onClick: function () {
          document.getElementById('file-load-bg').click();
        }
      }));
      if (store.backgroundImage && store.backgroundImage.src) {
        bgControls.appendChild(h('button', {
          type: 'button',
          class: 'btn btn-danger-outline',
          text: 'REMOVE',
          onClick: function () {
            store.backgroundImage = null;
            State.notify('plan');
          }
        }));
      }
      bgSec.appendChild(bgControls);
      toolboxEl.appendChild(bgSec);
    }

    function renderRowsToolbox(selectedRows) {
      var isSingle = selectedRows.length === 1;
      var firstRow = selectedRows[0];

      // Row section
      var rowSec = h('div', { class: 'inspector-section' }, [
        h('div', { class: 'section-header' }, [
          h('div', { class: 'section-title-wrap' }, [h('span', { class: 'section-title', text: 'Row' })])
        ])
      ]);

      if (!isSingle && selectedRows.length > 1) {
        var r0 = selectedRows[0].position.y;
        var r1 = selectedRows[1].position.y;
        var estRowSpacing = Math.round(Math.abs(r1 - r0) * 10) / 10 || 26;
        rowSec.appendChild(toolboxRow('Row spacing', createStepper(estRowSpacing, 1, 10, 200, function (v) {
          var anchorY = selectedRows[0].position.y;
          selectedRows.forEach(function (r, idx) {
            r.position.y = Math.round((anchorY + idx * v) * 10) / 10;
          });
          State.pushHistory();
          State.notify('plan');
        })));
      }

      var rowSpacings = selectedRows.map(function (r) {
        if (r.seats.length < 2) return null;
        return Math.round(Math.hypot(
          r.seats[1].position.x - r.seats[0].position.x,
          r.seats[1].position.y - r.seats[0].position.y
        ) * 100) / 100;
      }).filter(function (v) { return v !== null; });

      var estSeatSpacing = '';
      if (rowSpacings.length) {
        var allSame = rowSpacings.every(function (v) { return Math.abs(v - rowSpacings[0]) <= 0.15; });
        if (allSame) estSeatSpacing = Math.round(rowSpacings[0] * 10) / 10;
      } else if (firstRow.seats.length < 2) {
        estSeatSpacing = 26;
      }
      rowSec.appendChild(toolboxRow('Seat spacing', createStepper(estSeatSpacing, 1, 10, 200, function (v) {
        selectedRows.forEach(function (r) {
          if (r.seats.length < 2) return;
          var s0 = r.seats[0];
          var sLast = r.seats[r.seats.length - 1];
          var dx = sLast.position.x - s0.position.x;
          var dy = sLast.position.y - s0.position.y;
          var len = Math.hypot(dx, dy) || 1;
          var ux = dx / len;
          var uy = dy / len;
          r.seats.forEach(function (s, idx) {
            s.position.x = Math.round((s0.position.x + ux * idx * v) * 10) / 10;
            s.position.y = Math.round((s0.position.y + uy * idx * v) * 10) / 10;
          });
        });
        State.pushHistory();
        State.notify('plan');
      })));

      if (isSingle) {
        var rowNumInput = h('input', { type: 'text', class: 'text-input', value: firstRow.row_number || '' });
        rowNumInput.addEventListener('change', function () {
          firstRow.row_number = rowNumInput.value;
          State.pushHistory();
          State.notify('plan');
        });
        rowSec.appendChild(toolboxRow('Row number', rowNumInput, 'The row number shown on tickets and beside the row.'));

        var rowLabelInput = h('input', {
          type: 'text',
          class: 'text-input',
          placeholder: 'Row ' + (firstRow.row_number || '1'),
          value: firstRow.row_label || ''
        });
        rowLabelInput.addEventListener('change', function () {
          firstRow.row_label = rowLabelInput.value;
          State.pushHistory();
          State.notify('plan');
        });
        rowSec.appendChild(toolboxRow(
          'Row label',
          rowLabelInput,
          'You can set this to modify how the row is printed on the ticket, e.g. you can make the ticket say "Table 3" instead of "Row 3". This is optional!'
        ));
      }

      // Show row numbers checkboxes
      var pos = firstRow.row_number_position || 'both';
      var startCb = h('input', { type: 'checkbox' });
      startCb.checked = pos === 'both' || pos === 'start';
      var endCb = h('input', { type: 'checkbox' });
      endCb.checked = pos === 'both' || pos === 'end';

      function updateRowNumPos() {
        var s = startCb.checked;
        var e = endCb.checked;
        var nextPos = s && e ? 'both' : (s ? 'start' : (e ? 'end' : 'none'));
        selectedRows.forEach(function (r) { r.row_number_position = nextPos; });
        State.pushHistory();
        State.notify('plan');
      }
      startCb.addEventListener('change', updateRowNumPos);
      endCb.addEventListener('change', updateRowNumPos);

      rowSec.appendChild(toolboxRow('Show row numbers', h('div', { class: 'checkbox-group' }, [
        h('label', { class: 'checkbox-label' }, [startCb, document.createTextNode('Start')]),
        h('label', { class: 'checkbox-label' }, [endCb, document.createTextNode('End')])
      ])));

      // Action buttons: Add seat, Align on circle (radius), Align on circle (center)
      var actionsStrip = h('div', { class: 'action-btn-strip' }, [
        h('button', {
          type: 'button',
          class: 'toolbox-icon-btn',
          title: 'Add seat to row',
          html: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="12" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M19,4V10M16,7H22" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
          onClick: function () {
            selectedRows.forEach(function (r) {
              var len = r.seats.length;
              var last = len ? r.seats[len - 1] : null;
              var prev = len >= 2 ? r.seats[len - 2] : null;
              var dx = (last && prev) ? (last.position.x - prev.position.x) : 26;
              var dy = (last && prev) ? (last.position.y - prev.position.y) : 0;
              var baseSize = last ? (last.size || 20) : (store.plan.defaultSeatSize || 20);
              var baseBr = last && last.border_radius != null ? last.border_radius : (store.plan.defaultBorderRadius || 5);
              r.seats.push({
                id: State.uuid(),
                seat_guid: State.uuid(),
                seat_number: String(len + 1),
                position: { x: last ? last.position.x + dx : 0, y: last ? last.position.y + dy : 0 },
                size: baseSize,
                border_radius: baseBr,
                category: last && State.canAddSeat(last.category) ? last.category : '',
                optimizer_hint: ''
              });
              Numbering.applySeatNumbering(r);
            });
            State.pushHistory();
            State.notify('plan');
          }
        }),
        h('button', {
          type: 'button',
          class: 'toolbox-icon-btn' + (store.circleAlignMode === 'radius' ? ' current-tool' : ''),
          title: 'Align on circle (by radius)',
          html: '<svg viewBox="0 0 24 24"><path d="M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4M12,11A1,1 0 0,0 11,12A1,1 0 0,0 12,13H19V11H12Z"/></svg>',
          onClick: function () {
            canvasApi.alignSelectedRowsOnCircle('radius');
          }
        }),
        h('button', {
          type: 'button',
          class: 'toolbox-icon-btn' + (store.circleAlignMode === 'center' ? ' current-tool' : ''),
          title: 'Align on circle (by center)',
          html: '<svg viewBox="0 0 24 24"><path d="M12,2C6.48,2 2,6.48 2,12C2,17.52 6.48,22 12,22C17.52,22 22,17.52 22,12C22,6.48 17.52,2 12,2M12,20C7.58,20 4,16.42 4,12C4,7.58 7.58,4 12,4C16.42,4 20,7.58 20,12C20,16.42 16.42,20 12,20M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9Z"/></svg>',
          onClick: function () {
            canvasApi.alignSelectedRowsOnCircle('center');
          }
        })
      ]);
      rowSec.appendChild(toolboxRow('Actions', actionsStrip));
      toolboxEl.appendChild(rowSec);

      // Multi-row Row numbers section
      if (!isSingle) {
        toolboxEl.appendChild(h('hr', { class: 'inspector-divider' }));
        var rnSec = h('div', { class: 'inspector-section' }, [
          h('div', { class: 'section-header' }, [
            h('div', { class: 'section-title-wrap' }, [h('span', { class: 'section-title', text: 'Row numbers' })])
          ])
        ]);

        var rnState = { mode: 'alpha_upper', startAt: 1, reversed: false };
        function applyRN() {
          Numbering.applyRowNumbering(selectedRows, rnState.mode, rnState.startAt, rnState.reversed);
          State.pushHistory();
          State.notify('plan');
        }

        rnSec.appendChild(toolboxRow('Numbering', createSelect([
          { value: 'numeric', label: '1, 2, 3, …' },
          { value: 'alpha_upper', label: 'A, B, C, …' },
          { value: 'alpha_lower', label: 'a, b, c, …' }
        ], rnState.mode, function (v) { rnState.mode = v; applyRN(); })));

        rnSec.appendChild(toolboxRow('Starting at', createStepper(rnState.startAt, 1, 1, 9999, function (v) {
          rnState.startAt = v;
          applyRN();
        })));

        rnSec.appendChild(toolboxRow('Reversed', createSwitch(rnState.reversed, function (checked) {
          rnState.reversed = checked;
          applyRN();
        })));

        toolboxEl.appendChild(rnSec);
      }

      // Seat numbers section
      toolboxEl.appendChild(h('hr', { class: 'inspector-divider' }));
      var snSec = h('div', { class: 'inspector-section' }, [
        h('div', { class: 'section-header' }, [
          h('div', { class: 'section-title-wrap' }, [h('span', { class: 'section-title', text: 'Seat numbers' })])
        ])
      ]);

      snSec.appendChild(toolboxRow('Numbering', createSelect([
        { value: 'numeric', label: '1, 2, 3, …' },
        { value: 'odd_even', label: '1, 3, 5, … / 2, 4, 6, …' },
        { value: 'alpha_upper', label: 'A, B, C, …' },
        { value: 'alpha_lower', label: 'a, b, c, …' }
      ], firstRow.seat_numbering || 'numeric', function (v) {
        selectedRows.forEach(function (r) {
          r.seat_numbering = v;
          Numbering.applySeatNumbering(r);
        });
        State.pushHistory();
        State.notify('plan');
      })));

      snSec.appendChild(toolboxRow('Starting at', createStepper(firstRow.seat_start_at || 1, 1, 1, 9999, function (v) {
        selectedRows.forEach(function (r) {
          r.seat_start_at = v;
          Numbering.applySeatNumbering(r);
        });
        State.pushHistory();
        State.notify('plan');
      })));

      snSec.appendChild(toolboxRow('Reversed', createSwitch(firstRow.seat_reversed, function (checked) {
        selectedRows.forEach(function (r) {
          r.seat_reversed = checked;
          Numbering.applySeatNumbering(r);
        });
        State.pushHistory();
        State.notify('plan');
      })));

      var seatLabelInput = h('input', {
        type: 'text',
        class: 'text-input',
        placeholder: 'Seat %s',
        value: firstRow.seat_label || ''
      });
      seatLabelInput.addEventListener('change', function () {
        selectedRows.forEach(function (r) { r.seat_label = seatLabelInput.value; });
        State.pushHistory();
        State.notify('plan');
      });
      snSec.appendChild(toolboxRow(
        'Seat label',
        seatLabelInput,
        'You can set this to modify how the seats in this row are printed on the ticket, e.g. you can make the ticket say "Couch 3" instead of "Seat 3". Use "%s" for the seat number. This is optional!'
      ));
      toolboxEl.appendChild(snSec);

      // Seat section
      toolboxEl.appendChild(h('hr', { class: 'inspector-divider' }));
      var allSeats = [];
      selectedRows.forEach(function (r) {
        r.seats.forEach(function (s) { allSeats.push(s); });
      });
      renderSeatPropertiesSection(allSeats, false);
    }

    function renderSeatPropertiesSection(seats, showIndividualFields) {
      if (!seats.length) return;
      var first = seats[0];
      var isFrozenSelection = showIndividualFields && seats.every(function (s) {
        return s.category === 'Reserved';
      });

      var sec = h('div', { class: 'inspector-section' }, [
        h('div', { class: 'section-header' }, [
          h('div', { class: 'section-title-wrap' }, [h('span', { class: 'section-title', text: 'Seat' })])
        ])
      ]);

      if (isFrozenSelection) {
        sec.appendChild(h('div', {
          class: 'frozen-notice',
          text: 'Reserved seat is frozen and deducted from the total seat count. Change Category below to unfreeze.'
        }));
      }

      var sizeStepper = createStepper(first.size || 20, 1, 8, 80, function (v) {
        seats.forEach(function (s) { s.size = v; });
        State.pushHistory();
        State.notify('plan');
      });
      if (isFrozenSelection) sizeStepper.classList.add('is-disabled');
      sec.appendChild(toolboxRow('Size', sizeStepper, 'Width and height of the square seat in pixels.'));

      var brStepper = createStepper(first.border_radius != null ? first.border_radius : 5, 1, 0, 40, function (v) {
        seats.forEach(function (s) { s.border_radius = v; });
        State.pushHistory();
        State.notify('plan');
      });
      if (isFrozenSelection) brStepper.classList.add('is-disabled');
      sec.appendChild(toolboxRow('Border radius', brStepper, 'Corner border radius of the square seat.'));

      if (showIndividualFields && seats.length === 1) {
        var sNumInput = h('input', { type: 'text', class: 'text-input', value: first.seat_number || '' });
        if (isFrozenSelection) sNumInput.disabled = true;
        sNumInput.addEventListener('change', function () {
          first.seat_number = sNumInput.value;
          State.pushHistory();
          State.notify('plan');
        });
        sec.appendChild(toolboxRow('Seat number', sNumInput, 'This is the number of the seat that will be shown to users.'));

        var sGuidInput = h('input', { type: 'text', class: 'text-input', value: first.seat_guid || '' });
        if (isFrozenSelection) sGuidInput.disabled = true;
        sGuidInput.addEventListener('change', function () {
          first.seat_guid = sGuidInput.value;
          State.pushHistory();
          State.notify('plan');
        });
        sec.appendChild(toolboxRow('Seat ID', sGuidInput, 'This is the internal number of the seat, used to keep track of which seats are purchased. In a plan that is already in use, this should never change.'));
      }

      var catOpts = [{ value: '', label: 'Uncategory' }].concat(
        store.plan.categories.map(function (c) { return { value: c.name, label: c.name }; })
      );
      sec.appendChild(toolboxRow('Category', createSelect(catOpts, first.category || '', function (v) {
        var over = State.assignCategory(seats, v);
        if (over) {
          Modals.toast(over.name + ': only ' + over.limit + ' tickets – you can\'t mark more seats in this category.');
          State.notify('selection');
          return;
        }
        State.pushHistory();
        State.notify('plan');
      }), 'The category defines the color of the seat, and the product that will be sold when selecting the seat in the shop.'));

      if (showIndividualFields) {
        var optSelect = createSelect([
          { value: '', label: '—' },
          { value: '>', label: '>' },
          { value: '<>', label: '<>' },
          { value: '<', label: '<' }
        ], first.optimizer_hint || '', function (v) {
          seats.forEach(function (s) { s.optimizer_hint = v; });
          State.pushHistory();
          State.notify('plan');
        });
        if (isFrozenSelection) optSelect.disabled = true;
        sec.appendChild(toolboxRow('Optimizer hint', optSelect, 'This allows the ticket shop to know which seats to sell first. Use > on the first seat of a row and < on the last seat, for example, or <> on a middle seat.'));
      }

      toolboxEl.appendChild(sec);
    }

    function renderAreasToolbox(selectedAreas) {
      var area = selectedAreas[0];
      var isSingle = selectedAreas.length === 1;
      var zone = State.getActiveZone();

      var sec = h('div', { class: 'inspector-section' }, [
        h('div', { class: 'section-header' }, [
          h('div', { class: 'section-title-wrap' }, [
            h('span', { class: 'section-title', text: isSingle ? (area.shape.charAt(0).toUpperCase() + area.shape.slice(1)) : 'Shapes (' + selectedAreas.length + ')' })
          ])
        ])
      ]);

      sec.appendChild(toolboxRow('Rotation', createStepper(area.rotation || 0, 5, -360, 360, function (v) {
        selectedAreas.forEach(function (a) { a.rotation = v; });
        State.pushHistory();
        State.notify('plan');
      })));

      if (isSingle && area.shape === 'rectangle') {
        sec.appendChild(toolboxRow('Width', createStepper(area.rectangle.width, 5, 5, 5000, function (v) {
          area.rectangle.width = v;
          State.pushHistory();
          State.notify('plan');
        })));
        sec.appendChild(toolboxRow('Height', createStepper(area.rectangle.height, 5, 5, 5000, function (v) {
          area.rectangle.height = v;
          State.pushHistory();
          State.notify('plan');
        })));
      } else if (isSingle && area.shape === 'stage') {
        sec.appendChild(toolboxRow('Width', createStepper(area.stage.width, 5, 20, 5000, function (v) {
          area.stage.width = v;
          State.pushHistory();
          State.notify('plan');
        })));
        sec.appendChild(toolboxRow('Height', createStepper(area.stage.height, 5, 16, 5000, function (v) {
          area.stage.height = v;
          if (area.stage.curve_depth >= v) area.stage.curve_depth = Math.max(4, v - 4);
          State.pushHistory();
          State.notify('plan');
        })));
        sec.appendChild(toolboxRow('Curve depth', createStepper(area.stage.curve_depth != null ? area.stage.curve_depth : Math.round(area.stage.height * 0.68), 2, 0, Math.max(0, area.stage.height - 2), function (v) {
          area.stage.curve_depth = v;
          State.pushHistory();
          State.notify('plan');
        })));
      } else if (isSingle && area.shape === 'circle') {
        sec.appendChild(toolboxRow('Radius', createStepper(area.circle.radius, 5, 5, 5000, function (v) {
          area.circle.radius = v;
          State.pushHistory();
          State.notify('plan');
        })));
      } else if (isSingle && area.shape === 'ellipse') {
        sec.appendChild(toolboxRow('Radius (x)', createStepper(area.ellipse.radius.x, 5, 5, 5000, function (v) {
          area.ellipse.radius.x = v;
          State.pushHistory();
          State.notify('plan');
        })));
        sec.appendChild(toolboxRow('Radius (y)', createStepper(area.ellipse.radius.y, 5, 5, 5000, function (v) {
          area.ellipse.radius.y = v;
          State.pushHistory();
          State.notify('plan');
        })));
      }

      sec.appendChild(toolboxRow('Color', createColorField(area.color || (area.shape === 'text' ? 'transparent' : '#cccccc'), function (c, commit) {
        selectedAreas.forEach(function (a) { a.color = c; });
        if (commit) {
          State.pushHistory();
          State.notify('plan');
        } else {
          State.notify('canvas-only');
        }
      }, true)));
      sec.appendChild(toolboxRow('Border', createColorField(area.border_color || (area.shape === 'text' ? 'transparent' : '#000000'), function (c, commit) {
        selectedAreas.forEach(function (a) { a.border_color = c; });
        if (commit) {
          State.pushHistory();
          State.notify('plan');
        } else {
          State.notify('canvas-only');
        }
      }, true)));

      var textInput = h('input', { type: 'text', class: 'text-input', value: area.text || '' });
      textInput.addEventListener('change', function () {
        selectedAreas.forEach(function (a) { a.text = textInput.value; });
        State.pushHistory();
        State.notify('plan');
      });
      sec.appendChild(toolboxRow('Text', textInput));

      sec.appendChild(toolboxRow('Text size', createStepper(area.text_size || 16, 1, 6, 200, function (v) {
        selectedAreas.forEach(function (a) { a.text_size = v; });
        State.pushHistory();
        State.notify('plan');
      })));

      if (area.shape !== 'text') {
        sec.appendChild(toolboxRow('Text position (x)', createStepper((area.text_position && area.text_position.x) || 0, 2, -2000, 2000, function (v) {
          selectedAreas.forEach(function (a) {
            a.text_position = a.text_position || { x: 0, y: 0 };
            a.text_position.x = v;
          });
          State.pushHistory();
          State.notify('plan');
        })));
        sec.appendChild(toolboxRow('Text position (y)', createStepper((area.text_position && area.text_position.y) || 0, 2, -2000, 2000, function (v) {
          selectedAreas.forEach(function (a) {
            a.text_position = a.text_position || { x: 0, y: 0 };
            a.text_position.y = v;
          });
          State.pushHistory();
          State.notify('plan');
        })));
      }

      sec.appendChild(toolboxRow('Text color', createColorField(area.text_color || '#333333', function (c, commit) {
        selectedAreas.forEach(function (a) { a.text_color = c; });
        if (commit) {
          State.pushHistory();
          State.notify('plan');
        } else {
          State.notify('canvas-only');
        }
      }, false)));

      var stackStrip = h('div', { class: 'action-btn-strip' }, [
        h('button', {
          type: 'button',
          class: 'toolbox-icon-btn',
          title: 'Send to back',
          html: '<svg viewBox="0 0 24 24"><path d="M2,2H11V11H2V2M9,4H4V9H9V4M22,13V22H13V13H22M15,20H20V15H15V20M16,8V11H13V8H16M11,16H8V13H11V16Z"/></svg>',
          onClick: function () {
            var remaining = zone.areas.filter(function (a) { return store.selection.ids.indexOf(a.id) === -1; });
            var moved = zone.areas.filter(function (a) { return store.selection.ids.indexOf(a.id) !== -1; });
            zone.areas = moved.concat(remaining);
            State.pushHistory();
            State.notify('plan');
          }
        }),
        h('button', {
          type: 'button',
          class: 'toolbox-icon-btn',
          title: 'Bring to front',
          html: '<svg viewBox="0 0 24 24"><path d="M2,2H11V6H9V4H4V9H6V11H2V2M22,13V22H13V18H15V20H20V15H18V13H22M8,8H16V16H8V8Z"/></svg>',
          onClick: function () {
            var remaining = zone.areas.filter(function (a) { return store.selection.ids.indexOf(a.id) === -1; });
            var moved = zone.areas.filter(function (a) { return store.selection.ids.indexOf(a.id) !== -1; });
            zone.areas = remaining.concat(moved);
            State.pushHistory();
            State.notify('plan');
          }
        })
      ]);
      sec.appendChild(toolboxRow('Stacking order', stackStrip));

      toolboxEl.appendChild(sec);
    }

    function renderToolbox() {
      toolboxEl.innerHTML = '';
      var activeZone = State.getActiveZone();
      var sel = store.selection;

      if (sel.type === 'rows' && sel.ids.length) {
        var selectedRows = sel.ids.map(function (id) {
          return activeZone.rows.find(function (r) { return r.id === id; });
        }).filter(Boolean);
        if (selectedRows.length) {
          renderRowsToolbox(selectedRows);
          return;
        }
      }

      if (sel.type === 'seats' && sel.ids.length) {
        var selectedSeats = [];
        activeZone.rows.forEach(function (r) {
          r.seats.forEach(function (s) {
            if (sel.ids.indexOf(s.id) !== -1) selectedSeats.push(s);
          });
        });
        if (selectedSeats.length) {
          renderSeatPropertiesSection(selectedSeats, true);
          return;
        }
      }

      if (sel.type === 'areas' && sel.ids.length) {
        var selectedAreas = sel.ids.map(function (id) {
          return activeZone.areas.find(function (a) { return a.id === id; });
        }).filter(Boolean);
        if (selectedAreas.length) {
          renderAreasToolbox(selectedAreas);
          return;
        }
      }

      if (sel.type === 'mixed') {
        var mixRows = (sel.rowIds || []).map(function (id) {
          return activeZone.rows.find(function (r) { return r.id === id; });
        }).filter(Boolean);
        var mixAreas = (sel.areaIds || []).map(function (id) {
          return activeZone.areas.find(function (a) { return a.id === id; });
        }).filter(Boolean);
        if (mixRows.length || mixAreas.length) {
          var mixSec = h('div', { class: 'inspector-section' }, [
            h('div', { class: 'section-header' }, [
              h('div', { class: 'section-title-wrap' }, [
                h('span', { class: 'section-title', text: 'All selected (' + mixRows.length + ' rows, ' + mixAreas.length + ' shapes)' })
              ])
            ])
          ]);
          if (mixRows.length) {
            var mixSeats = [];
            mixRows.forEach(function (r) { r.seats.forEach(function (s) { mixSeats.push(s); }); });
            var mixCatOpts = [{ value: '', label: 'Uncategory' }].concat(
              store.plan.categories.map(function (c) { return { value: c.name, label: c.name }; })
            );
            mixSec.appendChild(toolboxRow('Seat category', createSelect(mixCatOpts, '', function (v) {
              var over = State.assignCategory(mixSeats, v);
              if (over) {
                Modals.toast(over.name + ': only ' + over.limit + ' tickets – you can\'t mark more seats in this category.');
                State.notify('selection');
                return;
              }
              State.pushHistory();
              State.notify('plan');
            })));
          }
          toolboxEl.appendChild(mixSec);
          return;
        }
      }

      renderDefaultToolbox();
    }

    function render() {
      renderZones();
      renderToolbox();
    }

    State.subscribe(function (reason) {
      if (reason === 'selection-live' || reason === 'canvas-only') return;
      render();
    });

    render();
  }

  global.SeatEditor = global.SeatEditor || {};
  global.SeatEditor.Inspector = {
    initInspector: initInspector
  };
})(window);
