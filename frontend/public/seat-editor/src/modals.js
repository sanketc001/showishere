(function (global) {
  'use strict';

  var CATEGORY_PRESETS = [
    '#1D4ED8', '#e03400', '#bb36d3', '#3a863d', '#1075da',
    '#00819e', '#f59e0b', '#ec4899', '#6366f1', '#14b8a6'
  ];

  function initModals() {
    var State = global.SeatEditor.State;
    var store = State.store;

    var backdrop = document.getElementById('modal-backdrop');
    var card = document.getElementById('modal-card');
    var body = document.getElementById('modal-body');
    var closeBtn = document.getElementById('modal-close');

    function close() {
      backdrop.classList.add('hidden');
      card.className = 'modal-card';
      body.innerHTML = '';
    }

    closeBtn.addEventListener('click', close);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) close();
    });
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) {
        close();
      }
    });

    function openWelcomeModal() {
      card.className = 'modal-card';
      body.innerHTML =
        '<h2 class="modal-title">Welcome to the ShowIsHere seating map editor!</h2>' +
        '<p class="modal-body-text">Create your venue seating layout with ease! Design an interactive seating map for your event and give attendees a seamless ticket-booking experience.</p>' +
        '<p class="modal-body-text">With this tool, you can create any combination of <strong>straight, diagonal, or curved seating rows</strong> with rounded-square seats, customize your venue by adding stages, sections, and other shapes or upload an existing seating map as a reference.</p>' +
        '<p class="modal-body-text"><strong>Quick Tip:</strong> Hold <kbd>CTRL</kbd> + scroll to zoom in or out. Use <kbd>CTRL</kbd> + drag (or <kbd>SPACE</kbd> + drag) to move around the workspace.</p>' +
        '<div class="welcome-examples">' +
          '<div class="welcome-example-card">' +
            '<span class="welcome-badge ok">✓</span>' +
            '<svg viewBox="0 0 120 86">' +
              '<rect x="20" y="8" width="80" height="14" rx="2" fill="#dbeafe" stroke="#1D4ED8" stroke-width="1.2"/>' +
              '<g fill="#1D4ED8">' +
                '<rect x="18" y="30" width="9" height="9" rx="2.5"/><rect x="31" y="30" width="9" height="9" rx="2.5"/><rect x="44" y="30" width="9" height="9" rx="2.5"/><rect x="57" y="30" width="9" height="9" rx="2.5"/><rect x="70" y="30" width="9" height="9" rx="2.5"/><rect x="83" y="30" width="9" height="9" rx="2.5"/><rect x="96" y="30" width="9" height="9" rx="2.5"/>' +
                '<rect x="18" y="44" width="9" height="9" rx="2.5"/><rect x="31" y="44" width="9" height="9" rx="2.5"/><rect x="44" y="44" width="9" height="9" rx="2.5"/><rect x="57" y="44" width="9" height="9" rx="2.5"/><rect x="70" y="44" width="9" height="9" rx="2.5"/><rect x="83" y="44" width="9" height="9" rx="2.5"/><rect x="96" y="44" width="9" height="9" rx="2.5"/>' +
                '<rect x="18" y="58" width="9" height="9" rx="2.5"/><rect x="31" y="58" width="9" height="9" rx="2.5"/><rect x="44" y="58" width="9" height="9" rx="2.5"/><rect x="57" y="58" width="9" height="9" rx="2.5"/><rect x="70" y="58" width="9" height="9" rx="2.5"/><rect x="83" y="58" width="9" height="9" rx="2.5"/><rect x="96" y="58" width="9" height="9" rx="2.5"/>' +
              '</g>' +
            '</svg>' +
          '</div>' +
          '<div class="welcome-example-card">' +
            '<span class="welcome-badge ok">✓</span>' +
            '<svg viewBox="0 0 120 86">' +
              '<rect x="12" y="10" width="96" height="66" rx="4" fill="#f1f5f9" stroke="#64748b" stroke-width="1.2"/>' +
              '<rect x="35" y="16" width="50" height="12" rx="2" fill="#e2e8f0" stroke="#475569"/>' +
              '<g fill="#e03400"><rect x="26" y="36" width="8" height="8" rx="2"/><rect x="38" y="36" width="8" height="8" rx="2"/><rect x="50" y="36" width="8" height="8" rx="2"/><rect x="62" y="36" width="8" height="8" rx="2"/><rect x="74" y="36" width="8" height="8" rx="2"/><rect x="86" y="36" width="8" height="8" rx="2"/></g>' +
              '<g fill="#3a863d"><rect x="26" y="50" width="8" height="8" rx="2"/><rect x="38" y="50" width="8" height="8" rx="2"/><rect x="50" y="50" width="8" height="8" rx="2"/><rect x="62" y="50" width="8" height="8" rx="2"/><rect x="74" y="50" width="8" height="8" rx="2"/><rect x="86" y="50" width="8" height="8" rx="2"/></g>' +
            '</svg>' +
          '</div>' +
          '<div class="welcome-example-card">' +
            '<span class="welcome-badge ok">✓</span>' +
            '<svg viewBox="0 0 120 86">' +
              '<path d="M40 18 A35 35 0 0 0 80 18" fill="none" stroke="#1D4ED8" stroke-width="2"/>' +
              '<g fill="#bb36d3">' +
                '<rect x="22" y="34" width="8" height="8" rx="2"/><rect x="34" y="42" width="8" height="8" rx="2"/><rect x="48" y="46" width="8" height="8" rx="2"/><rect x="64" y="46" width="8" height="8" rx="2"/><rect x="78" y="42" width="8" height="8" rx="2"/><rect x="90" y="34" width="8" height="8" rx="2"/>' +
              '</g>' +
              '<g fill="#1075da">' +
                '<rect x="18" y="52" width="8" height="8" rx="2"/><rect x="32" y="60" width="8" height="8" rx="2"/><rect x="48" y="64" width="8" height="8" rx="2"/><rect x="64" y="64" width="8" height="8" rx="2"/><rect x="80" y="60" width="8" height="8" rx="2"/><rect x="94" y="52" width="8" height="8" rx="2"/>' +
              '</g>' +
            '</svg>' +
          '</div>' +
          '<div class="welcome-example-card">' +
            '<span class="welcome-badge no">✕</span>' +
            '<svg viewBox="0 0 120 86">' +
              '<circle cx="38" cy="30" r="10" fill="#e2e8f0" stroke="#94a3b8"/>' +
              '<circle cx="82" cy="30" r="10" fill="#e2e8f0" stroke="#94a3b8"/>' +
              '<circle cx="60" cy="58" r="10" fill="#e2e8f0" stroke="#94a3b8"/>' +
              '<g fill="#94a3b8">' +
                '<rect x="35" y="13" width="6" height="6" rx="1.5"/><rect x="35" y="42" width="6" height="6" rx="1.5"/><rect x="21" y="27" width="6" height="6" rx="1.5"/><rect x="49" y="27" width="6" height="6" rx="1.5"/>' +
                '<rect x="79" y="13" width="6" height="6" rx="1.5"/><rect x="79" y="42" width="6" height="6" rx="1.5"/><rect x="65" y="27" width="6" height="6" rx="1.5"/><rect x="93" y="27" width="6" height="6" rx="1.5"/>' +
              '</g>' +
            '</svg>' +
          '</div>' +
        '</div>' +
        '<div class="modal-footer">' +
          '<button type="button" class="btn btn-primary" id="welcome-go-btn">LET\'S GO!</button>' +
        '</div>';

      backdrop.classList.remove('hidden');
      document.getElementById('welcome-go-btn').addEventListener('click', close);
    }

    function openZoneModal(existingZone) {
      card.className = 'modal-card modal-sm';
      var isEdit = !!existingZone;
      body.innerHTML =
        '<h2 class="modal-title">' + (isEdit ? 'Rename zone' : 'Create a new zone') + '</h2>' +
        '<div class="modal-field">' +
          '<label for="zone-name-input">Name</label>' +
          '<input type="text" id="zone-name-input" class="text-input" placeholder="First floor" value="' + (isEdit ? escapeHtml(existingZone.name) : '') + '" />' +
        '</div>' +
        '<div class="modal-footer">' +
          '<button type="button" class="btn btn-secondary" id="zone-cancel-btn">CANCEL</button>' +
          '<button type="button" class="btn btn-primary" id="zone-save-btn">' + (isEdit ? 'SAVE' : 'CREATE') + '</button>' +
        '</div>';

      backdrop.classList.remove('hidden');
      var input = document.getElementById('zone-name-input');
      input.focus();
      input.select();

      function submit() {
        var name = input.value.trim();
        if (!name) return;
        if (isEdit) {
          existingZone.name = name;
        } else {
          var newZone = {
            id: State.uuid(),
            name: name,
            locked: false,
            position: { x: 0, y: 0 },
            rows: [],
            areas: []
          };
          store.plan.zones.push(newZone);
          store.activeZoneId = newZone.id;
        }
        State.pushHistory();
        State.notify('plan');
        close();
      }

      document.getElementById('zone-cancel-btn').addEventListener('click', close);
      document.getElementById('zone-save-btn').addEventListener('click', submit);
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') submit();
      });
    }

    /*
     * Ticket mode (ShowIsHere): a ticket category keeps the ticket's name and price (both frozen),
     * only its note and color change. Wheelchair picks the ticket category it is sold in: its seats
     * take that price and count towards that category's ticket quantity.
     */
    function openTicketCategoryModal(cat, catIndex) {
      var isWheelchair = cat.name === 'Wheelchair';
      var tickets = State.store.ticketCategories || [];
      card.className = 'modal-card modal-sm';
      var selectedColor = cat.color;
      var chipsHtml = CATEGORY_PRESETS.map(function (c) {
        return '<button type="button" class="palette-chip' + (c.toLowerCase() === String(selectedColor).toLowerCase() ? ' active' : '') + '" data-color="' + c + '" style="background:' + c + '"></button>';
      }).join('');
      var priceText = cat.price !== '' && cat.price !== undefined && cat.price !== null ? String(cat.price) : '';
      var wheelHtml = isWheelchair
        ? '<div class="modal-field">' +
            '<label for="cat-counts-as">Ticket category</label>' +
            '<select id="cat-counts-as" class="text-input">' +
              '<option value="">Select category</option>' +
              tickets.map(function (t) {
                return '<option value="' + escapeHtml(t.name) + '"' + (t.name === cat.counts_as ? ' selected' : '') + '>' +
                  escapeHtml(t.name) + ' – ₹' + escapeHtml(t.price) + '</option>';
              }).join('') +
            '</select>' +
            '<small class="modal-body-text" style="display:block;margin-top:4px">Wheelchair seats are sold at this category\'s price and count in its ticket quantity.</small>' +
          '</div>'
        : '';
      body.innerHTML =
        '<h2 class="modal-title">' + (isWheelchair ? 'Edit Wheelchair category' : 'Edit category') + '</h2>' +
        '<div class="modal-field"><label for="cat-name-input">Name</label>' +
          '<input type="text" id="cat-name-input" class="text-input" value="' + escapeHtml(cat.name) + '" disabled /></div>' +
        wheelHtml +
        '<div class="modal-field"><label for="cat-price-input">Price (₹)</label>' +
          '<input type="text" id="cat-price-input" class="text-input" value="' + escapeHtml(priceText) + '" placeholder="From the ticket category" disabled /></div>' +
        '<div class="modal-field"><label for="cat-note-input">Note (optional)</label>' +
          '<textarea id="cat-note-input" class="textarea-input" rows="2" placeholder="Optional note for this category...">' + escapeHtml(cat.note || '') + '</textarea></div>' +
        (isWheelchair ? '' :
          '<div class="modal-field"><label>Color</label>' +
            '<div class="color-field">' +
              '<input type="color" id="cat-color-picker" class="color-swatch-input" value="' + selectedColor + '" />' +
              '<input type="text" id="cat-color-hex" class="color-hex-input" value="' + selectedColor + '" />' +
            '</div>' +
            '<div class="color-palette-presets" id="cat-presets">' + chipsHtml + '</div></div>') +
        '<p class="modal-body-text" style="font-size:12px">' + (isWheelchair ? '' : 'Name and price come from the ticket type. ') + '</p>' +
        '<div class="modal-footer">' +
          '<button type="button" class="btn btn-secondary" id="cat-cancel-btn">CANCEL</button>' +
          '<button type="button" class="btn btn-primary" id="cat-save-btn">SAVE</button>' +
        '</div>';
      backdrop.classList.remove('hidden');
      var picker = document.getElementById('cat-color-picker');
      var hex = document.getElementById('cat-color-hex');
      var countsAs = document.getElementById('cat-counts-as');
      var priceInput = document.getElementById('cat-price-input');
      function syncColor(val) {
        selectedColor = val;
        if (picker) picker.value = val;
        if (hex) hex.value = val;
        document.querySelectorAll('#cat-presets .palette-chip').forEach(function (chip) {
          chip.classList.toggle('active', chip.getAttribute('data-color').toLowerCase() === val.toLowerCase());
        });
      }
      if (picker && hex) {
        picker.addEventListener('input', function () { syncColor(picker.value); });
        hex.addEventListener('change', function () {
          if (/^#[0-9a-fA-F]{6}$/.test(hex.value.trim())) syncColor(hex.value.trim());
        });
        document.querySelectorAll('#cat-presets .palette-chip').forEach(function (chip) {
          chip.addEventListener('click', function () { syncColor(chip.getAttribute('data-color')); });
        });
      }
      function ticketPrice(name) {
        var t = tickets.find(function (x) { return x.name === name; });
        return t ? t.price : '';
      }
      if (countsAs) countsAs.addEventListener('change', function () { priceInput.value = ticketPrice(countsAs.value); });
      function submit() {
        var target = State.store.plan.categories[catIndex];
        target.note = document.getElementById('cat-note-input').value.trim();
        if (!isWheelchair) {
          target.color = selectedColor;
        } else {
          var prevAs = target.counts_as || '';
          var prevPrice = target.price;
          var next = countsAs.value;
          var over = State.tryCategoryChange(
            function () { target.counts_as = next; target.price = ticketPrice(next); },
            function () { target.counts_as = prevAs; target.price = prevPrice; }
          );
          if (over) {
            alert(over.name + ' has ' + over.limit + ' tickets: with the wheelchair seats it would have ' + over.seats + ' seats. Unmark some ' + over.name + ' seats first.');
            return;
          }
        }
        State.pushHistory();
        State.notify('plan');
        close();
      }
      document.getElementById('cat-cancel-btn').addEventListener('click', close);
      document.getElementById('cat-save-btn').addEventListener('click', submit);
    }

    function openCategoryModal(existingCat, catIndex) {
      if (existingCat && existingCat.name === 'Reserved') return;
      if (State.store.ticketCategories && existingCat && (existingCat.ticket || existingCat.name === 'Wheelchair')) {
        openTicketCategoryModal(existingCat, catIndex);
        return;
      }
      card.className = 'modal-card modal-sm';
      var isEdit = !!existingCat;
      var isWheelchair = isEdit && existingCat.name === 'Wheelchair';
      var selectedColor = isEdit ? existingCat.color : '#1D4ED8';
      var oldName = isEdit ? existingCat.name : '';
      var existingPrice = isEdit && existingCat.price !== undefined && existingCat.price !== null ? String(existingCat.price) : '';
      var existingNote = isEdit && existingCat.note ? existingCat.note : '';

      var chipsHtml = CATEGORY_PRESETS.map(function (c) {
        return '<button type="button" class="palette-chip' + (c.toLowerCase() === selectedColor.toLowerCase() ? ' active' : '') + '" data-color="' + c + '" style="background:' + c + '"></button>';
      }).join('');

      var nameFieldHtml = isWheelchair
        ? '<div class="modal-field">' +
            '<label for="cat-name-input">Name (fixed)</label>' +
            '<input type="text" id="cat-name-input" class="text-input" value="Wheelchair" disabled />' +
          '</div>'
        : '<div class="modal-field">' +
            '<label for="cat-name-input">Name</label>' +
            '<input type="text" id="cat-name-input" class="text-input" placeholder="Category X" value="' + (isEdit ? escapeHtml(existingCat.name) : '') + '" />' +
          '</div>';

      var colorFieldHtml = isWheelchair
        ? ''
        : '<div class="modal-field">' +
            '<label>Color</label>' +
            '<div class="color-field">' +
              '<input type="color" id="cat-color-picker" class="color-swatch-input" value="' + selectedColor + '" />' +
              '<input type="text" id="cat-color-hex" class="color-hex-input" value="' + selectedColor + '" />' +
            '</div>' +
            '<div class="color-palette-presets" id="cat-presets">' + chipsHtml + '</div>' +
          '</div>';

      body.innerHTML =
        '<h2 class="modal-title">' + (isWheelchair ? 'Edit Wheelchair category' : (isEdit ? 'Edit category' : 'Create a new category')) + '</h2>' +
        nameFieldHtml +
        '<div class="modal-field">' +
          '<label for="cat-price-input">Price (₹)</label>' +
          '<input type="number" id="cat-price-input" class="text-input" min="0" step="any" placeholder="e.g. 500" value="' + escapeHtml(existingPrice) + '" />' +
        '</div>' +
        '<div class="modal-field">' +
          '<label for="cat-note-input">Note (optional)</label>' +
          '<textarea id="cat-note-input" class="textarea-input" rows="2" placeholder="Optional note for this category...">' + escapeHtml(existingNote) + '</textarea>' +
        '</div>' +
        colorFieldHtml +
        '<div class="modal-footer">' +
          '<button type="button" class="btn btn-secondary" id="cat-cancel-btn">CANCEL</button>' +
          '<button type="button" class="btn btn-primary" id="cat-save-btn">' + (isEdit ? 'SAVE' : 'CREATE') + '</button>' +
        '</div>';

      backdrop.classList.remove('hidden');
      var nameInput = document.getElementById('cat-name-input');
      var priceInput = document.getElementById('cat-price-input');
      var noteInput = document.getElementById('cat-note-input');
      var picker = document.getElementById('cat-color-picker');
      var hex = document.getElementById('cat-color-hex');
      if (isWheelchair) {
        priceInput.focus();
      } else {
        nameInput.focus();
      }

      function syncColor(val) {
        selectedColor = val;
        if (picker) picker.value = val;
        if (hex) hex.value = val;
        document.querySelectorAll('#cat-presets .palette-chip').forEach(function (chip) {
          chip.classList.toggle('active', chip.getAttribute('data-color').toLowerCase() === val.toLowerCase());
        });
      }

      if (picker && hex) {
        picker.addEventListener('input', function () { syncColor(picker.value); });
        hex.addEventListener('change', function () {
          if (/^#[0-9a-fA-F]{6}$/.test(hex.value.trim())) syncColor(hex.value.trim());
        });
        document.querySelectorAll('#cat-presets .palette-chip').forEach(function (chip) {
          chip.addEventListener('click', function () {
            syncColor(chip.getAttribute('data-color'));
          });
        });
      }

      function submit() {
        var rawPrice = priceInput.value.trim();
        var parsedPrice = rawPrice === '' ? '' : Math.max(0, Number(rawPrice));
        if (rawPrice !== '' && isNaN(parsedPrice)) {
          alert('Please enter a valid price.');
          return;
        }
        var noteVal = noteInput.value.trim();

        if (isWheelchair) {
          store.plan.categories[catIndex].price = parsedPrice;
          store.plan.categories[catIndex].note = noteVal;
          State.pushHistory();
          State.notify('plan');
          close();
          return;
        }

        var name = nameInput.value.trim();
        if (!name) return;
        if (!isEdit && (name.toLowerCase() === 'wheelchair' || name.toLowerCase() === 'reserved')) {
          alert('"' + name + '" is a fixed system category.');
          return;
        }
        if (isEdit) {
          store.plan.categories[catIndex].name = name;
          store.plan.categories[catIndex].color = selectedColor;
          store.plan.categories[catIndex].price = parsedPrice;
          store.plan.categories[catIndex].note = noteVal;
          if (oldName !== name) {
            store.plan.zones.forEach(function (z) {
              z.rows.forEach(function (r) {
                r.seats.forEach(function (s) {
                  if (s.category === oldName) s.category = name;
                });
              });
            });
          }
        } else {
          // Insert editable categories before fixed categories
          var firstFixedIdx = store.plan.categories.findIndex(function (c) { return !!c.fixed; });
          var newCat = { name: name, color: selectedColor, price: parsedPrice, note: noteVal, fixed: false };
          if (firstFixedIdx === -1) {
            store.plan.categories.push(newCat);
          } else {
            store.plan.categories.splice(firstFixedIdx, 0, newCat);
          }
        }
        State.pushHistory();
        State.notify('plan');
        close();
      }

      document.getElementById('cat-cancel-btn').addEventListener('click', close);
      document.getElementById('cat-save-btn').addEventListener('click', submit);
      if (!isWheelchair) {
        nameInput.addEventListener('keydown', function (e) {
          if (e.key === 'Enter') submit();
        });
      }
      priceInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') submit();
      });
    }

    function openValidationModal(result) {
      card.className = 'modal-card modal-md';
      var content = result.valid
        ? '<p class="modal-body-text" style="color:#15803d;font-weight:500;">Your seating plan has no validation errors and is ready to save.</p>'
        : '<p class="modal-body-text">Your seating plan contains the following validation issues:</p>' +
          '<ul class="validation-list">' +
          result.errors.map(function (err) { return '<li>' + escapeHtml(err) + '</li>'; }).join('') +
          '</ul>';

      body.innerHTML =
        '<h2 class="modal-title">Validation result</h2>' +
        content +
        '<div class="modal-footer">' +
          '<button type="button" class="btn btn-primary" id="val-ok-btn">OK</button>' +
        '</div>';

      backdrop.classList.remove('hidden');
      document.getElementById('val-ok-btn').addEventListener('click', close);
    }

    function openNumberPrompt(title, label, defaultValue, onSubmit) {
      card.className = 'modal-card modal-sm';
      body.innerHTML =
        '<h2 class="modal-title">' + escapeHtml(title) + '</h2>' +
        '<div class="modal-field">' +
          '<label for="num-prompt-input">' + escapeHtml(label) + '</label>' +
          '<input type="number" id="num-prompt-input" class="text-input" value="' + escapeHtml(defaultValue) + '" />' +
        '</div>' +
        '<div class="modal-footer">' +
          '<button type="button" class="btn btn-secondary" id="num-cancel-btn">CANCEL</button>' +
          '<button type="button" class="btn btn-primary" id="num-ok-btn">APPLY</button>' +
        '</div>';

      backdrop.classList.remove('hidden');
      var input = document.getElementById('num-prompt-input');
      input.focus();
      input.select();

      function submit() {
        var val = input.value;
        close();
        onSubmit(val);
      }

      document.getElementById('num-cancel-btn').addEventListener('click', close);
      document.getElementById('num-ok-btn').addEventListener('click', submit);
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') submit();
      });
    }

    function toast(msg) {
      var tooltip = document.getElementById('floating-tooltip');
      tooltip.textContent = msg;
      tooltip.style.left = '50%';
      tooltip.style.top = '60px';
      tooltip.style.transform = 'translateX(-50%)';
      tooltip.classList.remove('hidden');
      setTimeout(function () {
        tooltip.classList.add('hidden');
        tooltip.style.transform = '';
      }, 2400);
    }

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    return {
      openWelcomeModal: openWelcomeModal,
      openZoneModal: openZoneModal,
      openCategoryModal: openCategoryModal,
      openValidationModal: openValidationModal,
      openNumberPrompt: openNumberPrompt,
      toast: toast,
      close: close
    };
  }

  global.SeatEditor = global.SeatEditor || {};
  global.SeatEditor.Modals = null;
  global.SeatEditor.initModals = function () {
    global.SeatEditor.Modals = initModals();
    return global.SeatEditor.Modals;
  };
})(window);
