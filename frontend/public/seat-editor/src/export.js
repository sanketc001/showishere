(function (global) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function getExportFileBaseName(plan) {
    var raw = (plan && plan.venue_name && plan.venue_name.trim())
      ? plan.venue_name.trim()
      : ((plan && plan.name) ? plan.name : 'Seat map');
    return raw.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'Seat_map';
  }

  function downloadBlob(filename, content, mimeType) {
    var blob = new Blob([content], { type: mimeType || 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function savePlanJson(plan) {
    var baseName = getExportFileBaseName(plan);
    downloadBlob(baseName + '.json', JSON.stringify(plan, null, 2), 'application/json;charset=utf-8');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function applyPrintOrientation(orientation) {
    var styleId = 'print-page-orientation';
    var styleEl = document.getElementById(styleId);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = '@media print { @page { size: ' + orientation + '; margin: 10mm; } }';
  }

  function buildPrintSheet(plan) {
    var State = global.SeatEditor.State;
    var sheet = document.getElementById('print-sheet');
    var zonesLayer = document.getElementById('zones-layer');
    if (!sheet || !zonesLayer) return;

    sheet.innerHTML = '';

    var venueTitle = (plan.venue_name && plan.venue_name.trim()) ? plan.venue_name.trim() : (plan.name || 'Seat map');
    var planSub = (plan.venue_name && plan.venue_name.trim() && plan.name) ? ' — ' + plan.name : '';
    var activeSeats = State.getTotalSeatCount();
    var reservedSeats = State.getReservedSeatCount ? State.getReservedSeatCount() : 0;

    // Header
    var header = document.createElement('div');
    header.className = 'print-header';
    header.innerHTML =
      '<div class="print-title-block">' +
        '<div class="print-venue-title">' + escapeHtml(venueTitle) + '<span class="print-plan-sub">' + escapeHtml(planSub) + '</span></div>' +
      '</div>' +
      '<div class="print-seat-summary">' +
        'Total Seats: <strong>' + activeSeats + '</strong>' +
        (reservedSeats > 0 ? ' <span class="print-reserved-note">(' + reservedSeats + ' reserved excluded)</span>' : '') +
      '</div>';
    sheet.appendChild(header);

    // Auto-fit full drawing SVG
    var canvasWrap = document.createElement('div');
    canvasWrap.className = 'print-canvas-wrap';

    var bbox;
    try {
      bbox = zonesLayer.getBBox();
    } catch (e) {
      bbox = { x: 0, y: 0, width: 400, height: 300 };
    }
    var w = bbox && bbox.width > 0 ? bbox.width : 400;
    var h = bbox && bbox.height > 0 ? bbox.height : 300;
    var x = bbox && bbox.width > 0 ? bbox.x : 0;
    var y = bbox && bbox.height > 0 ? bbox.y : 0;
    var pad = Math.max(24, Math.round(Math.max(w, h) * 0.05));

    // Auto-choose page orientation based on drawing aspect ratio
    var orientation = w >= h ? 'landscape' : 'portrait';
    applyPrintOrientation(orientation);
    sheet.setAttribute('data-orientation', orientation);

    var printSvg = document.createElementNS(SVG_NS, 'svg');
    printSvg.setAttribute('class', 'print-svg');
    printSvg.setAttribute('viewBox', (x - pad) + ' ' + (y - pad) + ' ' + (w + pad * 2) + ' ' + (h + pad * 2));
    printSvg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

    var clonedZones = zonesLayer.cloneNode(true);
    clonedZones.removeAttribute('id');
    // Ensure all zones are fully visible in exported PDF
    clonedZones.querySelectorAll('.zone-group').forEach(function (zg) {
      zg.classList.remove('inactive');
      zg.style.opacity = '1';
    });
    printSvg.appendChild(clonedZones);
    canvasWrap.appendChild(printSvg);
    sheet.appendChild(canvasWrap);

    // Bottom Legend Bar: ONLY categories that are actually used (count > 0)
    var legend = document.createElement('div');
    legend.className = 'print-legend';

    var WHEELCHAIR_ICON =
      '<svg viewBox="0 0 24 24">' +
        '<circle cx="9.2" cy="4.4" r="2.0" fill="#003F87"/>' +
        '<path d="M 8.6 6.8 L 8.6 13.8 L 14.6 13.8 L 17.4 19.6 L 20.2 18.3" fill="none" stroke="#003F87" stroke-width="2.1" stroke-linecap="square" stroke-linejoin="miter"/>' +
        '<path d="M 9.2 10.0 L 13.8 10.0" fill="none" stroke="#003F87" stroke-width="1.9"/>' +
        '<path d="M 7.15 11.16 A 4.9 4.9 0 1 0 14.04 17.47" fill="none" stroke="#003F87" stroke-width="2.1" stroke-linecap="butt"/>' +
      '</svg>';

    (plan.categories || []).forEach(function (cat) {
      var count = State.getCategorySeatCount(cat.name);
      if (count <= 0) return;

      var item = document.createElement('div');
      item.className = 'print-legend-item';

      var swatchStyle = cat.icon === 'wheelchair'
        ? 'background:#ffffff;border:1.5px solid #003F87'
        : (cat.name === 'Reserved'
            ? 'background:#E9E9E9;border:1px solid #9ca3af'
            : 'background:#ffffff;border:1.5px solid ' + cat.color);

      var priceText = (cat.name !== 'Reserved' && cat.price !== '' && cat.price !== undefined && cat.price !== null)
        ? ' (₹' + escapeHtml(cat.price) + ')'
        : '';

      item.innerHTML =
        '<span class="print-legend-swatch" style="' + swatchStyle + '">' +
          (cat.icon === 'wheelchair' ? WHEELCHAIR_ICON : '') +
        '</span>' +
        '<span class="print-legend-name">' + escapeHtml(cat.name) + priceText + '</span>' +
        '<span class="print-legend-count">' + count + (cat.name === 'Reserved' ? ' reserved' : (count === 1 ? ' seat' : ' seats')) + '</span>';
      legend.appendChild(item);
    });

    var uncatCount = State.getUncategorizedSeatCount ? State.getUncategorizedSeatCount() : 0;
    if (uncatCount > 0) {
      var uncatItem = document.createElement('div');
      uncatItem.className = 'print-legend-item';
      uncatItem.innerHTML =
        '<span class="print-legend-swatch" style="background:#ffffff;border:1px solid #111827"></span>' +
        '<span class="print-legend-name">Uncategory</span>' +
        '<span class="print-legend-count">' + uncatCount + (uncatCount === 1 ? ' seat' : ' seats') + '</span>';
      legend.appendChild(uncatItem);
    }

    if (legend.children.length > 0) {
      sheet.appendChild(legend);
    }
  }

  function exportPdfOrPrint(plan) {
    var activePlan = plan || (global.SeatEditor && global.SeatEditor.State && global.SeatEditor.State.store.plan);
    var prevTitle = document.title;
    if (activePlan) {
      buildPrintSheet(activePlan);
      document.title = getExportFileBaseName(activePlan);
    }

    function restoreTitle() {
      document.title = prevTitle;
      window.removeEventListener('afterprint', restoreTitle);
    }
    window.addEventListener('afterprint', restoreTitle);

    window.print();
    setTimeout(restoreTitle, 1500);
  }

  global.SeatEditor = global.SeatEditor || {};
  global.SeatEditor.Export = {
    getExportFileBaseName: getExportFileBaseName,
    savePlanJson: savePlanJson,
    buildPrintSheet: buildPrintSheet,
    exportPdfOrPrint: exportPdfOrPrint
  };
})(window);
