(function (global) {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    var State = global.SeatEditor.State;
    var Validation = global.SeatEditor.Validation;
    var Export = global.SeatEditor.Export;
    var Modals = global.SeatEditor.initModals();
    var canvasApi = global.SeatEditor.Canvas.initCanvas();
    global.SeatEditor.Inspector.initInspector(canvasApi);

    var store = State.store;

    // Toolbar buttons
    var btnNew = document.getElementById('btn-new');
    var btnLoad = document.getElementById('btn-load');
    var btnSave = document.getElementById('btn-save');
    var btnPdf = document.getElementById('btn-export-pdf');
    var btnVal = document.getElementById('btn-validation');
    var btnUndo = document.getElementById('btn-undo');
    var btnRedo = document.getElementById('btn-redo');
    var btnCut = document.getElementById('btn-cut');
    var btnCopy = document.getElementById('btn-copy');
    var btnPaste = document.getElementById('btn-paste');
    var btnDelete = document.getElementById('btn-delete');
    var btnZoomOut = document.getElementById('btn-zoom-out');
    var btnZoomReset = document.getElementById('btn-zoom-reset');
    var btnZoomIn = document.getElementById('btn-zoom-in');
    var btnGrid = document.getElementById('btn-grid');
    var fileLoadJson = document.getElementById('file-load-json');
    var fileLoadBg = document.getElementById('file-load-bg');

    // Mobile/Tablet Properties Drawer toggle
    var propsPanel = document.getElementById('properties-panel');
    var drawerBackdrop = document.getElementById('drawer-backdrop');
    var btnToggleProps = document.getElementById('btn-toggle-properties');
    var btnCloseProps = document.getElementById('btn-close-properties');

    function setDrawerOpen(open) {
      if (!propsPanel || !drawerBackdrop) return;
      propsPanel.classList.toggle('is-open', open);
      drawerBackdrop.classList.toggle('hidden', !open);
      if (btnToggleProps) btnToggleProps.classList.toggle('active-toggle', open);
    }

    if (btnToggleProps) {
      btnToggleProps.addEventListener('click', function () {
        setDrawerOpen(!propsPanel.classList.contains('is-open'));
      });
    }
    if (btnCloseProps) {
      btnCloseProps.addEventListener('click', function () { setDrawerOpen(false); });
    }
    if (drawerBackdrop) {
      drawerBackdrop.addEventListener('click', function () { setDrawerOpen(false); });
    }

    var toolButtons = document.querySelectorAll('.tool-btn');
    toolButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        State.setTool(btn.getAttribute('data-tool'));
      });
    });

    btnNew.addEventListener('click', function () {
      if (confirm('Do you want to start a new plan? Your current plan will be discarded.')) {
        State.resetPlan();
        canvasApi.centerView();
      }
    });

    btnLoad.addEventListener('click', function () {
      fileLoadJson.click();
    });

    fileLoadJson.addEventListener('change', function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        try {
          var data = JSON.parse(ev.target.result);
          State.loadPlanData(data);
          canvasApi.centerView();
        } catch (err) {
          alert('Could not parse plan JSON file: ' + err.message);
        }
      };
      reader.readAsText(file);
      fileLoadJson.value = '';
    });

    fileLoadBg.addEventListener('change', function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          store.backgroundImage = {
            src: ev.target.result,
            x: 0,
            y: 0,
            width: img.naturalWidth || 800,
            height: img.naturalHeight || 600,
            opacity: 0.45
          };
          State.notify('plan');
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
      fileLoadBg.value = '';
    });

    btnSave.addEventListener('click', function () {
      var result = Validation.validatePlan(store.plan);
      if (!result.valid) {
        if (confirm('Your plan contains validation errors. Do you still want to download it?')) {
          Export.savePlanJson(store.plan);
        } else {
          Modals.openValidationModal(result);
        }
      } else {
        Export.savePlanJson(store.plan);
      }
    });

    btnPdf.addEventListener('click', function () {
      Export.exportPdfOrPrint(store.plan);
    });

    btnVal.addEventListener('click', function () {
      Modals.openValidationModal(Validation.validatePlan(store.plan));
    });

    btnUndo.addEventListener('click', function () { State.undo(); });
    btnRedo.addEventListener('click', function () { State.redo(); });

    function copySelection() {
      var zone = State.getActiveZone();
      var sel = store.selection;
      if (sel.type === 'rows' && sel.ids.length) {
        store.clipboard = {
          type: 'rows',
          items: State.deepClone(zone.rows.filter(function (r) { return sel.ids.indexOf(r.id) !== -1; }))
        };
      } else if (sel.type === 'areas' && sel.ids.length) {
        store.clipboard = {
          type: 'areas',
          items: State.deepClone(zone.areas.filter(function (a) { return sel.ids.indexOf(a.id) !== -1; }))
        };
      } else if (sel.type === 'mixed') {
        store.clipboard = {
          type: 'mixed',
          rows: State.deepClone(zone.rows.filter(function (r) { return (sel.rowIds || []).indexOf(r.id) !== -1; })),
          areas: State.deepClone(zone.areas.filter(function (a) { return (sel.areaIds || []).indexOf(a.id) !== -1; }))
        };
      }
      updateToolbarState();
    }

    function deleteSelection() {
      var zone = State.getActiveZone();
      if (zone.locked || store.selection.type === 'none') return;
      var sel = store.selection;
      if (sel.type === 'rows') {
        zone.rows = zone.rows.filter(function (r) { return sel.ids.indexOf(r.id) === -1; });
      } else if (sel.type === 'seats') {
        zone.rows.forEach(function (r) {
          r.seats = r.seats.filter(function (s) { return sel.ids.indexOf(s.id) === -1; });
        });
        zone.rows = zone.rows.filter(function (r) { return r.seats.length > 0; });
      } else if (sel.type === 'areas') {
        zone.areas = zone.areas.filter(function (a) { return sel.ids.indexOf(a.id) === -1; });
      } else if (sel.type === 'mixed') {
        zone.rows = zone.rows.filter(function (r) { return (sel.rowIds || []).indexOf(r.id) === -1; });
        zone.areas = zone.areas.filter(function (a) { return (sel.areaIds || []).indexOf(a.id) === -1; });
      }
      State.clearSelection(false);
      State.pushHistory();
      State.notify('plan');
    }

    function pasteSelection() {
      var zone = State.getActiveZone();
      if (zone.locked || !store.clipboard) return;
      var pastedIds = [];
      if (store.clipboard.type === 'rows' && store.clipboard.items.length) {
        store.clipboard.items.forEach(function (item) {
          var clone = State.deepClone(item);
          clone.id = State.uuid();
          clone.position.x += 24;
          clone.position.y += 24;
          clone.seats.forEach(function (s) {
            s.id = State.uuid();
            s.seat_guid = State.uuid();
          });
          zone.rows.push(clone);
          pastedIds.push(clone.id);
        });
        State.pushHistory();
        State.setSelection('rows', pastedIds);
      } else if (store.clipboard.type === 'areas' && store.clipboard.items.length) {
        store.clipboard.items.forEach(function (item) {
          var clone = State.deepClone(item);
          clone.id = State.uuid();
          clone.position.x += 24;
          clone.position.y += 24;
          zone.areas.push(clone);
          pastedIds.push(clone.id);
        });
        State.pushHistory();
        State.setSelection('areas', pastedIds);
      } else if (store.clipboard.type === 'mixed') {
        var rIds = [];
        var aIds = [];
        (store.clipboard.rows || []).forEach(function (item) {
          var clone = State.deepClone(item);
          clone.id = State.uuid();
          clone.position.x += 24;
          clone.position.y += 24;
          clone.seats.forEach(function (s) {
            s.id = State.uuid();
            s.seat_guid = State.uuid();
          });
          zone.rows.push(clone);
          rIds.push(clone.id);
        });
        (store.clipboard.areas || []).forEach(function (item) {
          var clone = State.deepClone(item);
          clone.id = State.uuid();
          clone.position.x += 24;
          clone.position.y += 24;
          zone.areas.push(clone);
          aIds.push(clone.id);
        });
        if (rIds.length || aIds.length) {
          State.pushHistory();
          State.setSelection('mixed', [], true, { rowIds: rIds, areaIds: aIds });
        }
      }
    }

    btnCopy.addEventListener('click', copySelection);
    btnCut.addEventListener('click', function () {
      copySelection();
      deleteSelection();
    });
    btnPaste.addEventListener('click', pasteSelection);
    btnDelete.addEventListener('click', deleteSelection);

    btnZoomOut.addEventListener('click', function () {
      canvasApi.setZoom(store.view.zoom / 1.15);
    });
    btnZoomIn.addEventListener('click', function () {
      canvasApi.setZoom(store.view.zoom * 1.15);
    });
    btnZoomReset.addEventListener('click', function () {
      canvasApi.centerView();
    });
    btnGrid.addEventListener('click', function () {
      store.view.showGrid = !store.view.showGrid;
      canvasApi.applyViewportTransform();
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', function (e) {
      var tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.ctrlKey || e.metaKey) {
        var k = e.key.toLowerCase();
        if (k === 'a') {
          e.preventDefault();
          var activeZone = State.getActiveZone();
          if (activeZone.locked) return;
          if (store.tool === 'seatselect') {
            var allSeatIds = [];
            (activeZone.rows || []).forEach(function (r) {
              (r.seats || []).forEach(function (s) { allSeatIds.push(s.id); });
            });
            State.setSelection('seats', allSeatIds);
          } else {
            State.setTool('select');
            var allRowIds = (activeZone.rows || []).map(function (r) { return r.id; });
            var allAreaIds = (activeZone.areas || []).map(function (a) { return a.id; });
            State.setSelection('mixed', [], true, { rowIds: allRowIds, areaIds: allAreaIds });
          }
        } else if (k === 'z') {
          e.preventDefault();
          if (e.shiftKey) State.redo();
          else State.undo();
        } else if (k === 'y') {
          e.preventDefault();
          State.redo();
        } else if (k === 'c') {
          e.preventDefault();
          copySelection();
        } else if (k === 'x') {
          e.preventDefault();
          copySelection();
          deleteSelection();
        } else if (k === 'v') {
          e.preventDefault();
          pasteSelection();
        }
        return;
      }

      var keyMap = {
        v: 'select',
        s: 'seatselect',
        b: 'rows',
        n: 'row',
        r: 'rect',
        c: 'circle',
        e: 'ellipse',
        p: 'polygon',
        u: 'stage',
        t: 'text'
      };
      var lower = e.key.toLowerCase();
      if (keyMap[lower]) {
        State.setTool(keyMap[lower]);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelection();
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.key) !== -1) {
        if (store.selection.type === 'none') return;
        e.preventDefault();
        var step = e.shiftKey ? 10 : (e.altKey ? 0.5 : 1);
        var dx = e.key === 'ArrowLeft' ? -step : (e.key === 'ArrowRight' ? step : 0);
        var dy = e.key === 'ArrowUp' ? -step : (e.key === 'ArrowDown' ? step : 0);
        if (canvasApi.nudgeSelection(dx, dy)) {
          State.pushHistory();
        }
      }
    });

    // Status bar hints
    function updateStatusBar() {
      var hintsEl = document.getElementById('status-hints');
      var sel = store.selection;
      var inter = canvasApi.getInteraction();

      if (store.tool === 'row') {
        hintsEl.innerHTML =
          '<span>Click on the position of the first seat to draw</span>' +
          '<span class="status-sep">·</span>' +
          '<span>Hold down <kbd>SHIFT</kbd> to choose a position on the grid</span>' +
          '<span class="status-sep">·</span>' +
          '<span>Spacing ' + store.rowToolSpacing.toFixed(1) + ', press <kbd>+</kbd>/<kbd>-</kbd> to vary (<kbd>ALT</kbd> for smaller steps)</span>';
        return;
      }

      if (store.tool === 'rows') {
        hintsEl.innerHTML =
          '<span>Click and drag to draw a block of rows</span>' +
          '<span class="status-sep">·</span>' +
          '<span>Hold down <kbd>SHIFT</kbd> to snap to grid positions</span>';
        return;
      }

      if (store.tool === 'rect' || store.tool === 'circle' || store.tool === 'ellipse' || store.tool === 'stage') {
        hintsEl.innerHTML =
          '<span>Click and drag to draw a new shape</span>' +
          '<span class="status-sep">·</span>' +
          '<span>Hold down <kbd>SHIFT</kbd> to only start at grid positions</span>';
        return;
      }

      if (store.tool === 'polygon') {
        if (inter && inter.type === 'draw-polygon') {
          hintsEl.innerHTML =
            '<span>Click to add another point</span>' +
            '<span class="status-sep">·</span>' +
            '<span>Press <kbd>ENTER</kbd> or double-click to finish</span>' +
            '<span class="status-sep">·</span>' +
            '<span>Hold <kbd>SHIFT</kbd> for 5° angle steps</span>' +
            '<span class="status-sep">·</span>' +
            '<span>Press <kbd>ESC</kbd> to abort</span>';
        } else {
          hintsEl.innerHTML =
            '<span>Click to add the first point of your polygon</span>' +
            '<span class="status-sep">·</span>' +
            '<span>Hold down <kbd>SHIFT</kbd> to choose a position on the grid</span>';
        }
        return;
      }

      if (store.tool === 'text') {
        hintsEl.innerHTML = '<span>Click anywhere to add a new text object</span>';
        return;
      }

      if (store.circleAlignMode && sel.type === 'rows' && sel.ids.length > 0) {
        hintsEl.innerHTML =
          '<span><strong>' + sel.ids.length + '</strong> ' + (sel.ids.length === 1 ? 'object' : 'objects') + ' selected</span>' +
          '<span class="status-sep">·</span>' +
          '<span>Press <kbd>SHIFT</kbd> to snap to grid</span>' +
          '<span class="status-sep">·</span>' +
          '<span>Click to apply</span>' +
          '<span class="status-sep">·</span>' +
          '<span>Press <kbd>ESC</kbd> to cancel</span>';
        return;
      }

      if (sel.type !== 'none' && sel.ids.length > 0) {
        hintsEl.innerHTML =
          '<span><strong>' + sel.ids.length + '</strong> ' + (sel.ids.length === 1 ? 'object' : 'objects') + ' selected</span>' +
          '<span class="status-sep">·</span>' +
          '<span>Press <kbd>SHIFT</kbd> and click to (de)select more objects</span>' +
          '<span class="status-sep">·</span>' +
          '<span>Press arrow keys to move objects (hold <kbd>SHIFT</kbd> fast, <kbd>ALT</kbd> slow)</span>' +
          '<span class="status-sep">·</span>' +
          '<span>Click and drag to move objects</span>';
        return;
      }

      hintsEl.innerHTML =
        '<span>Click any object to select it</span>' +
        '<span class="status-sep">·</span>' +
        '<span>Scroll or press <kbd>CTRL</kbd> + scroll to zoom</span>' +
        '<span class="status-sep">·</span>' +
        '<span>Click + drag while pressing <kbd>CTRL</kbd> or <kbd>SPACE</kbd> to pan</span>';
    }

    function updateToolbarState() {
      toolButtons.forEach(function (btn) {
        btn.classList.toggle('current-tool', btn.getAttribute('data-tool') === store.tool);
      });

      btnUndo.disabled = !State.canUndo();
      btnRedo.disabled = !State.canRedo();

      var hasSelection = store.selection.type !== 'none' && store.selection.ids.length > 0;
      var canCopy = hasSelection && (store.selection.type === 'rows' || store.selection.type === 'areas' || store.selection.type === 'mixed');
      btnCut.disabled = !canCopy;
      btnCopy.disabled = !canCopy;
      btnPaste.disabled = !(
        store.clipboard &&
        ((store.clipboard.items && store.clipboard.items.length) ||
         (store.clipboard.type === 'mixed' && ((store.clipboard.rows && store.clipboard.rows.length) || (store.clipboard.areas && store.clipboard.areas.length))))
      );
      btnDelete.disabled = !hasSelection;

      var valRes = Validation.validatePlan(store.plan);
      btnVal.classList.toggle('valid', valRes.valid);
      btnVal.classList.toggle('invalid', !valRes.valid);
      btnVal.setAttribute(
        'data-tooltip',
        valRes.valid ? 'Plan is valid' : 'Plan has ' + valRes.errors.length + ' validation issue(s) — click to view'
      );
    }

    // Floating tooltip handler for toolbar, ? help badges, and canvas seats
    var floatingTooltip = document.getElementById('floating-tooltip');
    var planSvg = document.getElementById('plan-svg');

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function positionTooltipAtPointer(clientX, clientY) {
      var pad = 12;
      var w = floatingTooltip.offsetWidth || 200;
      var h = floatingTooltip.offsetHeight || 70;
      var left = Math.min(window.innerWidth - w - pad, clientX + 14);
      var top = Math.min(window.innerHeight - h - pad, clientY + 14);
      floatingTooltip.style.left = Math.max(pad, left) + 'px';
      floatingTooltip.style.top = Math.max(pad, top) + 'px';
    }

    function showSeatTooltip(seatGroup, clientX, clientY) {
      var seatId = seatGroup.getAttribute('data-seat-id');
      var rowId = seatGroup.getAttribute('data-row-id');
      var zone = State.getActiveZone();
      var row = zone && zone.rows ? zone.rows.find(function (r) { return r.id === rowId; }) : null;
      if (!row) return false;
      var colIdx = row.seats.findIndex(function (s) { return s.id === seatId; });
      if (colIdx === -1) return false;

      var seat = row.seats[colIdx];
      // Show tooltip ONLY for categorised seats
      if (!seat.category) {
        floatingTooltip.classList.add('hidden');
        return false;
      }

      var catName = seat.category;
      var catObj = State.getCategory(seat.category);
      var dotColor = catObj ? catObj.color : '#ffffff';
      var rowNum = row.row_number != null && row.row_number !== '' ? String(row.row_number) : '';
      var colNum = colIdx + 1;
      var seatNo = seat.seat_number != null && seat.seat_number !== '' ? String(seat.seat_number) : String(colNum);
      var combinedSeatCode = rowNum + seatNo; // e.g. A31

      var priceLine = '';
      if (seat.category === 'Reserved') {
        priceLine = '<div class="seat-tooltip-meta">Status: Reserved (Frozen)</div>';
      } else {
        var hasPrice = catObj && catObj.price !== '' && catObj.price !== undefined && catObj.price !== null;
        var priceText = hasPrice ? '₹' + escapeHtml(catObj.price) : 'Not set';
        priceLine = '<div class="seat-tooltip-price">Price: ' + priceText + '</div>';
      }

      var noteLine = (catObj && catObj.note)
        ? '<div class="seat-tooltip-note">Note: ' + escapeHtml(catObj.note) + '</div>'
        : '';

      floatingTooltip.innerHTML =
        '<div class="seat-tooltip-card">' +
          '<div class="seat-tooltip-header">' +
            '<span class="seat-tooltip-dot" style="background:' + escapeHtml(dotColor) + '"></span>' +
            '<span>' + escapeHtml(catName) + '</span>' +
          '</div>' +
          '<div class="seat-tooltip-meta">Seat ' + escapeHtml(combinedSeatCode) + ' [Row ' + escapeHtml(rowNum || '-') + ', Col ' + colNum + ']</div>' +
          priceLine +
          noteLine +
        '</div>';

      floatingTooltip.classList.remove('hidden');
      positionTooltipAtPointer(clientX, clientY);
      return true;
    }

    planSvg.addEventListener('mousemove', function (e) {
      if (e.buttons !== 0) {
        floatingTooltip.classList.add('hidden');
        return;
      }
      var seatGroup = e.target.closest ? e.target.closest('.seat-group') : null;
      if (seatGroup) {
        showSeatTooltip(seatGroup, e.clientX, e.clientY);
      } else if (!e.target.closest || !e.target.closest('[data-tooltip], [data-help]')) {
        floatingTooltip.classList.add('hidden');
      }
    });

    planSvg.addEventListener('mouseleave', function () {
      floatingTooltip.classList.add('hidden');
    });

    document.addEventListener('mouseover', function (e) {
      var seatGroup = e.target.closest ? e.target.closest('.seat-group') : null;
      if (seatGroup) {
        showSeatTooltip(seatGroup, e.clientX, e.clientY);
        return;
      }
      var target = e.target.closest ? e.target.closest('[data-tooltip], [data-help]') : null;
      if (!target) {
        floatingTooltip.classList.add('hidden');
        return;
      }
      var text = target.getAttribute('data-tooltip') || target.getAttribute('data-help');
      if (!text) return;
      floatingTooltip.textContent = text;
      floatingTooltip.classList.remove('hidden');
      var rect = target.getBoundingClientRect();
      var left = Math.min(window.innerWidth - 295, Math.max(8, rect.left + rect.width / 2 - 110));
      var top = rect.bottom + 8;
      if (top + 60 > window.innerHeight) {
        top = rect.top - 48;
      }
      floatingTooltip.style.left = left + 'px';
      floatingTooltip.style.top = top + 'px';
    });
    document.addEventListener('mouseout', function (e) {
      if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest('[data-tooltip], [data-help], .seat-group')) {
        floatingTooltip.classList.add('hidden');
      }
    });

    State.subscribe(function () {
      updateToolbarState();
      updateStatusBar();
    });

    // Preserve unsaved draft when navigating to Tutorial in the same tab
    var btnTutorial = document.getElementById('btn-tutorial');
    if (btnTutorial) {
      btnTutorial.addEventListener('click', function () {
        try {
          sessionStorage.setItem('showishere_tutorial_draft', JSON.stringify(store.plan));
        } catch (err) { /* ignore */ }
      });
    }

    var restoredFromTutorial = false;
    try {
      var draftJson = sessionStorage.getItem('showishere_tutorial_draft');
      if (draftJson) {
        sessionStorage.removeItem('showishere_tutorial_draft');
        State.loadPlanData(JSON.parse(draftJson));
        restoredFromTutorial = true;
      }
    } catch (err) { /* ignore */ }

    updateToolbarState();
    updateStatusBar();

    // Show welcome modal on initial load unless returning from Tutorial
    if (!restoredFromTutorial) {
      Modals.openWelcomeModal();
    }
  });
})(window);
