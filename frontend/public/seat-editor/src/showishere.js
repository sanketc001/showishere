/*
 * ShowIsHere bridge for the seating plan editor.
 *
 * When the editor is opened from the organizer portal (index.html?embed=1, inside a frame), this:
 *  - skips the welcome dialog,
 *  - loads the seat map of the date being mapped and fills in the venue name and the date from the event,
 *  - turns that date's ticket types into the seat categories (name and price fixed, at most the ticket
 *    quantity of seats each; wheelchair seats count in the category picked for them),
 *  - makes "Load plan" offer the event's other dates and the layouts kept on the ShowIsHere server (or a file),
 *  - adds a "Use this seat map" button that hands the plan back to the portal.
 * Messages: editor -> portal {source:'sih-seat-editor', type:'ready'|'save'|'close', plan}
 *           portal -> editor {source:'showishere', type:'init'|'templates', plan, venue, date, categories, templates}
 * Opened on its own (without ?embed=1) the editor works exactly as before.
 */
(function (global) {
  'use strict';

  var params = new URLSearchParams(global.location.search);
  var embedded = params.get('embed') === '1' && global.parent && global.parent !== global;
  if (!embedded) return;

  var templates = [];

  function post(type, extra) {
    var msg = Object.assign({ source: 'sih-seat-editor', type: type }, extra || {});
    global.parent.postMessage(msg, global.location.origin);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  document.addEventListener('DOMContentLoaded', function () {
    var SE = global.SeatEditor;
    var State = SE.State;
    var store = State.store;
    var venueName = '';

    function closeModal() {
      var closeBtn = document.getElementById('modal-close');
      if (closeBtn) closeBtn.click();
    }

    function center() {
      var reset = document.getElementById('btn-zoom-reset');
      if (reset) setTimeout(function () { reset.click(); }, 30);
    }

    function applyVenue() {
      if (venueName && store.plan.venue_name !== venueName) {
        store.plan.venue_name = venueName;
        State.notify('plan');
      }
    }

    function loadPlan(plan) {
      State.loadPlanData(plan);
      applyVenue();
      reportCleared();
      center();
    }

    function reportCleared() {
      var n = store.lastCleared || 0;
      store.lastCleared = 0;
      if (n && SE.Modals) SE.Modals.toast(n + ' seat(s) lost their category: that ticket type is no longer sold for this date.');
    }

    function overMessage() {
      var over = State.overLimit();
      if (!over.length) return '';
      return 'More seats than tickets:\n' + over.map(function (o) {
        return '• ' + o.name + ': ' + o.seats + ' seats for ' + o.limit + ' tickets';
      }).join('\n') + '\n\nUnmark some seats (or raise the ticket quantity) first.';
    }

    // No welcome dialog inside the portal.
    closeModal();

    // Keep ?embed=1 when going to the tutorial and back (the tutorial's back link keeps the query).
    var tutorial = document.getElementById('btn-tutorial');
    if (tutorial) tutorial.setAttribute('href', 'tutorial.html' + global.location.search);

    // "Use this seat map" button in the toolbar.
    var toolbar = document.querySelector('.c-toolbar');
    var useBtn = document.createElement('button');
    useBtn.type = 'button';
    useBtn.id = 'sih-use-plan';
    useBtn.className = 'btn btn-primary';
    useBtn.style.cssText = 'margin-left:auto;white-space:nowrap;align-self:center';
    useBtn.textContent = 'Use this seat map';
    if (toolbar) toolbar.appendChild(useBtn);
    useBtn.addEventListener('click', function () {
      var over = overMessage();
      if (over) {
        global.alert(over);
        return;
      }
      var result = SE.Validation.validatePlan(store.plan);
      if (!result.valid && !global.confirm('Your plan contains validation errors. Use it anyway?')) return;
      applyVenue();
      post('save', { plan: State.deepClone(store.plan) });
    });

    // "Load plan" offers the layouts saved on the server first, then a file.
    var loadBtn = document.getElementById('btn-load');
    var fileInput = document.getElementById('file-load-json');
    if (loadBtn) {
      loadBtn.setAttribute('data-tooltip', 'Load a saved layout or a plan file');
      loadBtn.addEventListener('click', function (e) {
        e.stopImmediatePropagation();
        openPicker();
      }, true);
    }

    function openPicker() {
      var backdrop = document.getElementById('modal-backdrop');
      var card = document.getElementById('modal-card');
      var body = document.getElementById('modal-body');
      if (!backdrop || !body) return;
      card.className = 'modal-card';
      var items = templates.map(function (t, i) {
        return '<button type="button" class="btn sih-template" data-index="' + i + '" style="display:flex;width:100%;justify-content:space-between;gap:12px;margin-bottom:8px;text-align:left">' +
          '<span><strong>' + escapeHtml(t.name) + '</strong><br><small>' + escapeHtml([t.venue_name, t.city].filter(Boolean).join(', ')) + '</small></span>' +
          '<small>' + escapeHtml(t.seats) + ' seats</small></button>';
      }).join('');
      body.innerHTML =
        '<h2 class="modal-title">Load a seat map</h2>' +
        '<p class="modal-body-text">Start from a layout saved on ShowIsHere, or load a plan file (.json) from your computer.</p>' +
        '<div id="sih-template-list">' + (items || '<p class="modal-body-text">No saved layouts yet.</p>') + '</div>' +
        '<div class="modal-actions" style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">' +
        '<button type="button" class="btn" id="sih-load-file">From a file…</button></div>';
      backdrop.classList.remove('hidden');
      body.querySelectorAll('.sih-template').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var t = templates[Number(btn.getAttribute('data-index'))];
          var hasSeats = State.getTotalSeatCount() > 0;
          if (hasSeats && !global.confirm('Replace your current plan with “' + t.name + '”?')) return;
          closeModal();
          loadPlan(State.deepClone(t.layout));
        });
      });
      document.getElementById('sih-load-file').addEventListener('click', function () {
        closeModal();
        if (fileInput) fileInput.click();
      });
    }

    // A plan loaded from a file also gets the event's venue name.
    if (fileInput) fileInput.addEventListener('change', function () { setTimeout(applyVenue, 300); });

    global.addEventListener('message', function (e) {
      if (e.origin !== global.location.origin || e.source !== global.parent) return;
      var m = e.data || {};
      if (m.source !== 'showishere') return;
      if (m.templates) templates = m.templates;
      if (m.type === 'init') {
        venueName = (m.venue || '').trim();
        store.eventDate = m.date || '';
        if (Array.isArray(m.categories)) {
          store.lastCleared = State.applyTicketCategories(m.categories);
        }
        if (m.plan && Array.isArray(m.plan.zones)) loadPlan(m.plan);
        else {
          applyVenue();
          reportCleared();
          State.notify('plan');
        }
      }
    });

    post('ready');
  });
})(window);
