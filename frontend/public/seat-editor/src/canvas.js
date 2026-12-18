(function (global) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, textContent) {
    var node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] !== undefined && attrs[k] !== null) {
          node.setAttribute(k, String(attrs[k]));
        }
      });
    }
    if (textContent !== undefined) {
      node.textContent = textContent;
    }
    return node;
  }

  function degToRad(d) {
    return (d * Math.PI) / 180;
  }

  function radToDeg(r) {
    return (r * 180) / Math.PI;
  }

  function rotatePoint(x, y, cx, cy, angleDeg) {
    var rad = degToRad(angleDeg);
    var cos = Math.cos(rad);
    var sin = Math.sin(rad);
    var dx = x - cx;
    var dy = y - cy;
    return {
      x: cx + dx * cos - dy * sin,
      y: cy + dx * sin + dy * cos
    };
  }

  function initCanvas() {
    var State = global.SeatEditor.State;
    var Numbering = global.SeatEditor.Numbering;
    var store = State.store;

    var container = document.getElementById('canvas-container');
    var svg = document.getElementById('plan-svg');
    var viewportGroup = document.getElementById('viewport-group');
    var zonesLayer = document.getElementById('zones-layer');
    var overlayLayer = document.getElementById('overlay-layer');
    var infiniteGrid = document.getElementById('infinite-grid');
    var gridPattern = document.getElementById('grid');
    var bgImageEl = document.getElementById('background-image-el');

    var spacePressed = false;
    var interaction = null;
    var circleAlignPointer = null;
    var circleAlignShift = false;
    // interaction types:
    // 'pan', 'marquee', 'move', 'rotate', 'resize-rect', 'resize-circle', 'resize-ellipse',
    // 'drag-poly-point', 'draw-rows', 'draw-row', 'draw-rect', 'draw-circle', 'draw-ellipse', 'draw-polygon'

    // Center view nicely on initial load so origin (0,0) is near center-top-left of workspace
    function centerInitialView() {
      var rect = container.getBoundingClientRect();
      store.view.x = Math.round(rect.width * 0.18);
      store.view.y = Math.round(rect.height * 0.15);
      store.view.zoom = 1;
      applyViewportTransform();
    }

    function clientToWorld(clientX, clientY) {
      var rect = svg.getBoundingClientRect();
      return {
        x: (clientX - rect.left - store.view.x) / store.view.zoom,
        y: (clientY - rect.top - store.view.y) / store.view.zoom
      };
    }

    function snapToGrid(val, step) {
      var s = step || 10;
      return Math.round(val / s) * s;
    }

    function applyViewportTransform() {
      var vx = store.view.x;
      var vy = store.view.y;
      var z = store.view.zoom;
      viewportGroup.setAttribute('transform', 'translate(' + vx + ', ' + vy + ') scale(' + z + ')');
      gridPattern.setAttribute('patternTransform', 'translate(' + vx + ', ' + vy + ') scale(' + z + ')');
      infiniteGrid.style.display = store.view.showGrid ? 'block' : 'none';

      var zoomBtn = document.getElementById('btn-zoom-reset');
      if (zoomBtn) {
        zoomBtn.textContent = Math.round(z * 100) + '%';
      }
      var gridBtn = document.getElementById('btn-grid');
      if (gridBtn) {
        gridBtn.classList.toggle('active-toggle', store.view.showGrid);
      }
    }

    function setZoom(newZoom, anchorClientX, anchorClientY) {
      var clamped = Math.max(0.15, Math.min(5, newZoom));
      var rect = svg.getBoundingClientRect();
      var cx = anchorClientX != null ? anchorClientX - rect.left : rect.width / 2;
      var cy = anchorClientY != null ? anchorClientY - rect.top : rect.height / 2;

      var wx = (cx - store.view.x) / store.view.zoom;
      var wy = (cy - store.view.y) / store.view.zoom;

      store.view.zoom = clamped;
      store.view.x = cx - wx * clamped;
      store.view.y = cy - wy * clamped;
      applyViewportTransform();
    }

    function renderBackground() {
      if (store.backgroundImage && store.backgroundImage.src) {
        bgImageEl.setAttribute('href', store.backgroundImage.src);
        bgImageEl.setAttribute('x', store.backgroundImage.x || 0);
        bgImageEl.setAttribute('y', store.backgroundImage.y || 0);
        bgImageEl.setAttribute('width', store.backgroundImage.width || 800);
        bgImageEl.setAttribute('height', store.backgroundImage.height || 600);
        bgImageEl.setAttribute('opacity', store.backgroundImage.opacity != null ? store.backgroundImage.opacity : 0.45);
        bgImageEl.setAttribute('visibility', 'visible');
      } else {
        bgImageEl.setAttribute('visibility', 'hidden');
        bgImageEl.removeAttribute('href');
      }
    }

    function getAreaBounds(area) {
      var px = (area.position && area.position.x) || 0;
      var py = (area.position && area.position.y) || 0;

      if (area.shape === 'rectangle') {
        var rw = area.rectangle ? area.rectangle.width : 100;
        var rh = area.rectangle ? area.rectangle.height : 60;
        return { minX: px, minY: py, maxX: px + rw, maxY: py + rh, cx: px + rw / 2, cy: py + rh / 2 };
      }
      if (area.shape === 'stage') {
        var sw = area.stage ? area.stage.width : 240;
        var sh = area.stage ? area.stage.height : 60;
        return { minX: px, minY: py, maxX: px + sw, maxY: py + sh, cx: px + sw / 2, cy: py + sh / 2 };
      }
      if (area.shape === 'circle') {
        var r = area.circle ? area.circle.radius : 50;
        return { minX: px - r, minY: py - r, maxX: px + r, maxY: py + r, cx: px, cy: py };
      }
      if (area.shape === 'ellipse') {
        var rx = area.ellipse && area.ellipse.radius ? area.ellipse.radius.x : 70;
        var ry = area.ellipse && area.ellipse.radius ? area.ellipse.radius.y : 45;
        return { minX: px - rx, minY: py - ry, maxX: px + rx, maxY: py + ry, cx: px, cy: py };
      }
      if (area.shape === 'polygon') {
        var pts = (area.polygon && area.polygon.points) || [];
        if (!pts.length) return { minX: px, minY: py, maxX: px + 20, maxY: py + 20, cx: px + 10, cy: py + 10 };
        var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        pts.forEach(function (p) {
          if (px + p.x < minX) minX = px + p.x;
          if (py + p.y < minY) minY = py + p.y;
          if (px + p.x > maxX) maxX = px + p.x;
          if (py + p.y > maxY) maxY = py + p.y;
        });
        return { minX: minX, minY: minY, maxX: maxX, maxY: maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
      }
      if (area.shape === 'text') {
        var txt = area.text || 'Text';
        var ts = area.text_size || 16;
        var estW = Math.max(24, txt.length * ts * 0.62);
        var estH = ts * 1.2;
        return {
          minX: px - estW / 2,
          minY: py - estH / 2,
          maxX: px + estW / 2,
          maxY: py + estH / 2,
          cx: px,
          cy: py
        };
      }
      return { minX: px, minY: py, maxX: px + 20, maxY: py + 20, cx: px + 10, cy: py + 10 };
    }

    function getRowBounds(row) {
      var rx = (row.position && row.position.x) || 0;
      var ry = (row.position && row.position.y) || 0;
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      (row.seats || []).forEach(function (s) {
        var half = (s.size || 20) / 2;
        var sx = rx + s.position.x;
        var sy = ry + s.position.y;
        if (sx - half < minX) minX = sx - half;
        if (sy - half < minY) minY = sy - half;
        if (sx + half > maxX) maxX = sx + half;
        if (sy + half > maxY) maxY = sy + half;
      });
      if (minX === Infinity) return { minX: rx, minY: ry, maxX: rx + 20, maxY: ry + 20, cx: rx + 10, cy: ry + 10 };
      return { minX: minX, minY: minY, maxX: maxX, maxY: maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
    }

    function buildStagePath(px, py, w, h, curveDepth) {
      var cd = curveDepth != null ? Math.max(0, Math.min(h - 2, curveDepth)) : Math.round(h * 0.68);
      var sideH = h - cd;
      var ctrlY = py + sideH + 2 * cd;
      return 'M ' + px + ' ' + py + ' H ' + (px + w) + ' V ' + (py + sideH) + ' Q ' + (px + w / 2) + ' ' + ctrlY + ' ' + px + ' ' + (py + sideH) + ' Z';
    }

    function renderPlan() {
      renderBackground();
      while (zonesLayer.firstChild) zonesLayer.removeChild(zonesLayer.firstChild);

      var activeZone = State.getActiveZone();

      store.plan.zones.forEach(function (zone) {
        var isActive = zone.id === activeZone.id;
        var zg = el('g', {
          class: 'zone-group' + (isActive ? ' active' : ' inactive'),
          'data-zone-id': zone.id,
          transform: 'translate(' + ((zone.position && zone.position.x) || 0) + ', ' + ((zone.position && zone.position.y) || 0) + ')'
        });

        // Render areas (shapes & text) first so seats sit above shapes cleanly
        (zone.areas || []).forEach(function (area) {
          var b = getAreaBounds(area);
          var rot = area.rotation || 0;
          var ag = el('g', {
            class: 'area-group',
            'data-area-id': area.id,
            transform: rot ? 'rotate(' + rot + ' ' + b.cx + ' ' + b.cy + ')' : ''
          });

          var px = (area.position && area.position.x) || 0;
          var py = (area.position && area.position.y) || 0;

          if (area.shape === 'rectangle') {
            ag.appendChild(el('rect', {
              x: px,
              y: py,
              width: area.rectangle ? area.rectangle.width : 100,
              height: area.rectangle ? area.rectangle.height : 60,
              fill: area.color || '#cccccc',
              stroke: area.border_color || '#000000',
              'stroke-width': 1.5
            }));
          } else if (area.shape === 'stage') {
            var stW = area.stage ? area.stage.width : 240;
            var stH = area.stage ? area.stage.height : 60;
            var stCd = area.stage && area.stage.curve_depth != null ? area.stage.curve_depth : Math.round(stH * 0.68);
            ag.appendChild(el('path', {
              d: buildStagePath(px, py, stW, stH, stCd),
              fill: area.color || '#cccccc',
              stroke: area.border_color || '#000000',
              'stroke-width': 1.5,
              'stroke-linejoin': 'round'
            }));
          } else if (area.shape === 'circle') {
            ag.appendChild(el('circle', {
              cx: px,
              cy: py,
              r: area.circle ? area.circle.radius : 50,
              fill: area.color || '#cccccc',
              stroke: area.border_color || '#000000',
              'stroke-width': 1.5
            }));
          } else if (area.shape === 'ellipse') {
            ag.appendChild(el('ellipse', {
              cx: px,
              cy: py,
              rx: area.ellipse && area.ellipse.radius ? area.ellipse.radius.x : 70,
              ry: area.ellipse && area.ellipse.radius ? area.ellipse.radius.y : 45,
              fill: area.color || '#cccccc',
              stroke: area.border_color || '#000000',
              'stroke-width': 1.5
            }));
          } else if (area.shape === 'polygon') {
            var ptsStr = ((area.polygon && area.polygon.points) || [])
              .map(function (p) { return (px + p.x) + ',' + (py + p.y); })
              .join(' ');
            ag.appendChild(el('polygon', {
              points: ptsStr,
              fill: area.color || '#cccccc',
              stroke: area.border_color || '#000000',
              'stroke-width': 1.5
            }));
          } else if (area.shape === 'text') {
            var tFill = area.color && area.color !== 'transparent' ? area.color : 'none';
            var tStroke = area.border_color && area.border_color !== 'transparent' ? area.border_color : 'none';
            if (tFill !== 'none' || tStroke !== 'none') {
              ag.appendChild(el('rect', {
                x: b.minX - 8,
                y: b.minY - 4,
                width: (b.maxX - b.minX) + 16,
                height: (b.maxY - b.minY) + 8,
                rx: 4,
                fill: tFill,
                stroke: tStroke,
                'stroke-width': 1.5
              }));
            }
          }

          if (area.text) {
            var tpx = area.shape === 'text' ? px : b.cx + ((area.text_position && area.text_position.x) || 0);
            var tpy = area.shape === 'text' ? py : b.cy + ((area.text_position && area.text_position.y) || 0);
            ag.appendChild(el('text', {
              x: tpx,
              y: tpy,
              'font-size': area.text_size || 16,
              fill: area.text_color || '#333333',
              'text-anchor': 'middle',
              'dominant-baseline': 'central',
              'font-family': 'Roboto, sans-serif'
            }, area.text));
          }

          zg.appendChild(ag);
        });

        // Render rows & rounded-square seats
        (zone.rows || []).forEach(function (row) {
          var rx = (row.position && row.position.x) || 0;
          var ry = (row.position && row.position.y) || 0;
          var rg = el('g', {
            class: 'row-group',
            'data-row-id': row.id,
            transform: 'translate(' + rx + ', ' + ry + ')'
          });

          var seats = row.seats || [];
          if (seats.length > 0 && row.row_number_position !== 'none') {
            var first = seats[0];
            var last = seats[seats.length - 1];
            var startDx = seats.length > 1 ? (seats[1].position.x - first.position.x) : 1;
            var startDy = seats.length > 1 ? (seats[1].position.y - first.position.y) : 0;
            var startLen = Math.hypot(startDx, startDy) || 1;
            var startUx = startDx / startLen;
            var startUy = startDy / startLen;

            var endDx = seats.length > 1 ? (last.position.x - seats[seats.length - 2].position.x) : 1;
            var endDy = seats.length > 1 ? (last.position.y - seats[seats.length - 2].position.y) : 0;
            var endLen = Math.hypot(endDx, endDy) || 1;
            var endUx = endDx / endLen;
            var endUy = endDy / endLen;

            var firstOffset = (first.size || 20) / 2 + 12;
            var lastOffset = (last.size || 20) / 2 + 12;

            function readableDeg(dxVal, dyVal) {
              var deg = radToDeg(Math.atan2(dyVal, dxVal));
              while (deg > 90) deg -= 180;
              while (deg < -90) deg += 180;
              return Math.round(deg * 100) / 100;
            }

            if (row.row_number_position === 'both' || row.row_number_position === 'start') {
              var lx = first.position.x - startUx * firstOffset;
              var ly = first.position.y - startUy * firstOffset;
              var lRot = readableDeg(startDx, startDy);
              rg.appendChild(el('text', {
                x: lx,
                y: ly,
                fill: '#6b7280',
                'font-size': '12px',
                'font-weight': '500',
                'text-anchor': 'middle',
                'dominant-baseline': 'central',
                transform: lRot ? 'rotate(' + lRot + ' ' + lx + ' ' + ly + ')' : ''
              }, row.row_number || ''));
            }
            if (row.row_number_position === 'both' || row.row_number_position === 'end') {
              var rlx = last.position.x + endUx * lastOffset;
              var rly = last.position.y + endUy * lastOffset;
              var rRot = readableDeg(endDx, endDy);
              rg.appendChild(el('text', {
                x: rlx,
                y: rly,
                fill: '#6b7280',
                'font-size': '12px',
                'font-weight': '500',
                'text-anchor': 'middle',
                'dominant-baseline': 'central',
                transform: rRot ? 'rotate(' + rRot + ' ' + rlx + ' ' + rly + ')' : ''
              }, row.row_number || ''));
            }
          }

          seats.forEach(function (seat) {
            var size = seat.size || 20;
            var br = seat.border_radius != null ? seat.border_radius : 5;
            var isWheelchair = seat.category === 'Wheelchair';
            var isReserved = seat.category === 'Reserved';
            var catColor = isWheelchair ? '#003F87' : (isReserved ? '#E9E9E9' : State.getCategoryColor(seat.category));
            var isSeatSelected = store.selection.type === 'seats' && store.selection.ids.indexOf(seat.id) !== -1;

            var sg = el('g', {
              class: 'seat-group' + (isSeatSelected ? ' is-selected' : '') + (isReserved ? ' seat-frozen' : ''),
              'data-seat-id': seat.id,
              'data-row-id': row.id,
              transform: 'translate(' + seat.position.x + ', ' + seat.position.y + ')'
            });

            // Category seats: white fill + colored outline (same thickness as uncategorized); Reserved: keep #E9E9E9 fill as-is; Wheelchair: white fill + #003F87 outline + #003F87 icon
            var fillColor = isReserved ? '#E9E9E9' : '#ffffff';
            var strokeColor = isSeatSelected && !catColor
              ? '#1D4ED8'
              : (isReserved
                  ? (isSeatSelected ? '#1D4ED8' : '#b5b5b5')
                  : (catColor ? catColor : '#111827'));
            var strokeWidth = 1;

            // Rounded-square seat instead of circle
            sg.appendChild(el('rect', {
              class: 'seat-rect',
              x: -size / 2,
              y: -size / 2,
              width: size,
              height: size,
              rx: Math.min(br, size / 2),
              ry: Math.min(br, size / 2),
              fill: fillColor,
              stroke: strokeColor,
              'stroke-width': strokeWidth
            }));

            if (isWheelchair) {
              var iconScale = size / 24;
              var wg = el('g', {
                transform: 'translate(' + (-size / 2) + ', ' + (-size / 2) + ') scale(' + iconScale + ')',
                'pointer-events': 'none'
              });
              wg.appendChild(el('circle', { cx: 9.2, cy: 4.4, r: 2.0, fill: '#003F87' }));
              wg.appendChild(el('path', {
                d: 'M 8.6 6.8 L 8.6 13.8 L 14.6 13.8 L 17.4 19.6 L 20.2 18.3',
                fill: 'none',
                stroke: '#003F87',
                'stroke-width': 2.1,
                'stroke-linecap': 'square',
                'stroke-linejoin': 'miter'
              }));
              wg.appendChild(el('path', {
                d: 'M 9.2 10.0 L 13.8 10.0',
                fill: 'none',
                stroke: '#003F87',
                'stroke-width': 1.9
              }));
              wg.appendChild(el('path', {
                d: 'M 7.15 11.16 A 4.9 4.9 0 1 0 14.04 17.47',
                fill: 'none',
                stroke: '#003F87',
                'stroke-width': 2.1,
                'stroke-linecap': 'butt'
              }));
              sg.appendChild(wg);
            } else {
              var fontSize = Math.max(8, Math.min(13, Math.round(size * 0.48)));
              var textFill = isReserved ? '#737373' : '#374151';
              sg.appendChild(el('text', {
                x: 0,
                y: 0,
                dy: '.34em',
                'text-anchor': 'middle',
                'font-size': fontSize + 'px',
                'font-weight': '500',
                fill: textFill,
                'pointer-events': 'none'
              }, seat.seat_number || ''));
            }

            rg.appendChild(sg);
          });

          zg.appendChild(rg);
        });

        zonesLayer.appendChild(zg);
      });

      renderOverlay();
    }

    function renderOverlay() {
      while (overlayLayer.firstChild) overlayLayer.removeChild(overlayLayer.firstChild);

      var activeZone = State.getActiveZone();
      var sel = store.selection;

      // Selection visuals
      if (sel.type === 'rows' && sel.ids.length) {
        var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        sel.ids.forEach(function (rid) {
          var row = activeZone.rows.find(function (r) { return r.id === rid; });
          if (!row) return;
          var rx = (row.position && row.position.x) || 0;
          var ry = (row.position && row.position.y) || 0;
          var b = getRowBounds(row);
          if (b.minX < minX) minX = b.minX;
          if (b.minY < minY) minY = b.minY;
          if (b.maxX > maxX) maxX = b.maxX;
          if (b.maxY > maxY) maxY = b.maxY;

          if (row.seats.length > 1) {
            var d = row.seats.map(function (s, idx) {
              return (idx === 0 ? 'M ' : 'L ') + (rx + s.position.x) + ' ' + (ry + s.position.y);
            }).join(' ');
            overlayLayer.appendChild(el('path', { class: 'selection-line', d: d }));
          }
        });

        if (minX !== Infinity) {
          drawSelectionBox(minX - 6, minY - 6, maxX + 6, maxY + 6, true, false);
        }
      } else if (sel.type === 'seats' && sel.ids.length) {
        var sMinX = Infinity, sMinY = Infinity, sMaxX = -Infinity, sMaxY = -Infinity;
        activeZone.rows.forEach(function (row) {
          var rx = (row.position && row.position.x) || 0;
          var ry = (row.position && row.position.y) || 0;
          row.seats.forEach(function (s) {
            if (sel.ids.indexOf(s.id) !== -1) {
              var half = (s.size || 20) / 2;
              var sx = rx + s.position.x;
              var sy = ry + s.position.y;
              if (sx - half < sMinX) sMinX = sx - half;
              if (sy - half < sMinY) sMinY = sy - half;
              if (sx + half > sMaxX) sMaxX = sx + half;
              if (sy + half > sMaxY) sMaxY = sy + half;
            }
          });
        });
        if (sMinX !== Infinity) {
          drawSelectionBox(sMinX - 4, sMinY - 4, sMaxX + 4, sMaxY + 4, false, false);
        }
      } else if (sel.type === 'areas' && sel.ids.length) {
        var aMinX = Infinity, aMinY = Infinity, aMaxX = -Infinity, aMaxY = -Infinity;
        var singleArea = null;
        sel.ids.forEach(function (aid) {
          var area = activeZone.areas.find(function (a) { return a.id === aid; });
          if (!area) return;
          if (sel.ids.length === 1) singleArea = area;
          var b = getAreaBounds(area);
          if (b.minX < aMinX) aMinX = b.minX;
          if (b.minY < aMinY) aMinY = b.minY;
          if (b.maxX > aMaxX) aMaxX = b.maxX;
          if (b.maxY > aMaxY) aMaxY = b.maxY;
        });

        if (singleArea && singleArea.shape === 'polygon') {
          var px = (singleArea.position && singleArea.position.x) || 0;
          var py = (singleArea.position && singleArea.position.y) || 0;
          var b = getAreaBounds(singleArea);
          var gPoly = el('g', {
            transform: singleArea.rotation ? 'rotate(' + singleArea.rotation + ' ' + b.cx + ' ' + b.cy + ')' : ''
          });
          (singleArea.polygon.points || []).forEach(function (pt, idx) {
            gPoly.appendChild(el('circle', {
              class: 'polygon-point-handle',
              cx: px + pt.x,
              cy: py + pt.y,
              r: 5,
              'data-poly-index': idx
            }));
          });
          overlayLayer.appendChild(gPoly);
          drawSelectionBox(aMinX - 4, aMinY - 4, aMaxX + 4, aMaxY + 4, true, false);
        } else if (aMinX !== Infinity) {
          var canResize = !!(singleArea && (singleArea.shape === 'rectangle' || singleArea.shape === 'stage' || singleArea.shape === 'circle' || singleArea.shape === 'ellipse'));
          drawSelectionBox(aMinX - 4, aMinY - 4, aMaxX + 4, aMaxY + 4, true, canResize, singleArea);
        }
      } else if (sel.type === 'mixed' && ((sel.rowIds && sel.rowIds.length) || (sel.areaIds && sel.areaIds.length))) {
        var mMinX = Infinity, mMinY = Infinity, mMaxX = -Infinity, mMaxY = -Infinity;
        (sel.rowIds || []).forEach(function (rid) {
          var row = activeZone.rows.find(function (r) { return r.id === rid; });
          if (!row) return;
          var rx = (row.position && row.position.x) || 0;
          var ry = (row.position && row.position.y) || 0;
          var b = getRowBounds(row);
          if (b.minX < mMinX) mMinX = b.minX;
          if (b.minY < mMinY) mMinY = b.minY;
          if (b.maxX > mMaxX) mMaxX = b.maxX;
          if (b.maxY > mMaxY) mMaxY = b.maxY;
          if (row.seats.length > 1) {
            var d = row.seats.map(function (s, idx) {
              return (idx === 0 ? 'M ' : 'L ') + (rx + s.position.x) + ' ' + (ry + s.position.y);
            }).join(' ');
            overlayLayer.appendChild(el('path', { class: 'selection-line', d: d }));
          }
        });
        (sel.areaIds || []).forEach(function (aid) {
          var area = activeZone.areas.find(function (a) { return a.id === aid; });
          if (!area) return;
          var b = getAreaBounds(area);
          if (b.minX < mMinX) mMinX = b.minX;
          if (b.minY < mMinY) mMinY = b.minY;
          if (b.maxX > mMaxX) mMaxX = b.maxX;
          if (b.maxY > mMaxY) mMaxY = b.maxY;
        });
        if (mMinX !== Infinity) {
          drawSelectionBox(mMinX - 6, mMinY - 6, mMaxX + 6, mMaxY + 6, false, false);
        }
      }

      // Live tool previews
      if (interaction) {
        if (interaction.type === 'marquee') {
          var mx = Math.min(interaction.start.x, interaction.curr.x);
          var my = Math.min(interaction.start.y, interaction.curr.y);
          var mw = Math.abs(interaction.curr.x - interaction.start.x);
          var mh = Math.abs(interaction.curr.y - interaction.start.y);
          overlayLayer.appendChild(el('rect', { class: 'marquee-box', x: mx, y: my, width: mw, height: mh }));
        } else if (interaction.type === 'draw-rows') {
          renderDrawRowsPreview(interaction);
        } else if (interaction.type === 'draw-row') {
          renderDrawRowPreview(interaction);
        } else if (interaction.type === 'draw-rect') {
          var rx = Math.min(interaction.start.x, interaction.curr.x);
          var ry = Math.min(interaction.start.y, interaction.curr.y);
          var rw = Math.abs(interaction.curr.x - interaction.start.x);
          var rh = Math.abs(interaction.curr.y - interaction.start.y);
          overlayLayer.appendChild(el('rect', { class: 'preview-shape', x: rx, y: ry, width: rw, height: rh }));
        } else if (interaction.type === 'draw-stage') {
          var sx = Math.min(interaction.start.x, interaction.curr.x);
          var sy = Math.min(interaction.start.y, interaction.curr.y);
          var sw = Math.max(20, Math.abs(interaction.curr.x - interaction.start.x));
          var sh = Math.max(16, Math.abs(interaction.curr.y - interaction.start.y));
          overlayLayer.appendChild(el('path', { class: 'preview-shape', d: buildStagePath(sx, sy, sw, sh, Math.round(sh * 0.68)) }));
        } else if (interaction.type === 'draw-circle') {
          var cr = Math.hypot(interaction.curr.x - interaction.start.x, interaction.curr.y - interaction.start.y);
          overlayLayer.appendChild(el('circle', { class: 'preview-shape', cx: interaction.start.x, cy: interaction.start.y, r: cr }));
        } else if (interaction.type === 'draw-ellipse') {
          var erx = Math.abs(interaction.curr.x - interaction.start.x);
          var ery = Math.abs(interaction.curr.y - interaction.start.y);
          overlayLayer.appendChild(el('ellipse', { class: 'preview-shape', cx: interaction.start.x, cy: interaction.start.y, rx: erx, ry: ery }));
        } else if (interaction.type === 'draw-polygon') {
          var pts = interaction.points.concat(interaction.curr ? [interaction.curr] : []);
          if (pts.length >= 2) {
            overlayLayer.appendChild(el('polyline', {
              fill: 'rgba(29, 78, 216, 0.14)',
              stroke: '#1D4ED8',
              'stroke-width': 1.5,
              points: pts.map(function (p) { return p.x + ',' + p.y; }).join(' ')
            }));
          }
          interaction.points.forEach(function (p) {
            overlayLayer.appendChild(el('circle', { cx: p.x, cy: p.y, r: 4, fill: '#1D4ED8', stroke: '#fff', 'stroke-width': 1 }));
          });
        }
      }

      // Interactive Pretix-style circle alignment preview
      if (store.circleAlignMode && circleAlignPointer && store.selection.type === 'rows') {
        var previews = computeCircleAlignments(store.circleAlignMode, circleAlignPointer, circleAlignShift);
        if (previews.length) {
          var previewG = el('g', { class: 'row-circle-preview' });
          previews.forEach(function (item) {
            previewG.appendChild(el('circle', {
              class: 'preview',
              cx: item.cx,
              cy: item.cy,
              r: item.r
            }));
            previewG.appendChild(el('circle', {
              class: 'preview-center',
              cx: item.cx,
              cy: item.cy,
              r: 2.5
            }));
            item.seatPoints.forEach(function (sp, idx) {
              var seatObj = item.row.seats[idx];
              var sSize = (seatObj && seatObj.size) || 20;
              var sBr = (seatObj && seatObj.border_radius != null) ? seatObj.border_radius : 5;
              previewG.appendChild(el('rect', {
                class: 'preview-seat',
                x: sp.x - sSize / 2,
                y: sp.y - sSize / 2,
                width: sSize,
                height: sSize,
                rx: Math.min(sBr, sSize / 2),
                ry: Math.min(sBr, sSize / 2)
              }));
            });
          });
          overlayLayer.appendChild(previewG);
        }
      }
    }

    function drawSelectionBox(minX, minY, maxX, maxY, showRotate, showResize, singleArea) {
      var w = maxX - minX;
      var h = maxY - minY;
      var cx = (minX + maxX) / 2;
      var cy = (minY + maxY) / 2;
      var rot = singleArea ? (singleArea.rotation || 0) : 0;

      var g = el('g', {
        transform: rot ? 'rotate(' + rot + ' ' + cx + ' ' + cy + ')' : ''
      });

      g.appendChild(el('rect', {
        class: 'selection-boundary',
        x: minX,
        y: minY,
        width: w,
        height: h
      }));

      if (showRotate) {
        g.appendChild(el('line', {
          class: 'selection-rotate-connector',
          x1: cx,
          y1: minY,
          x2: cx,
          y2: minY - 24
        }));
        g.appendChild(el('circle', {
          class: 'selection-rotate-end',
          cx: cx,
          cy: cy,
          r: 4
        }));
        g.appendChild(el('circle', {
          class: 'selection-rotate-handle',
          cx: cx,
          cy: minY - 24,
          r: 5.5,
          'data-handle': 'rotate'
        }));
      }

      if (showResize) {
        var corners = [
          { name: 'nw', x: minX, y: minY, cursor: 'nwse-resize' },
          { name: 'ne', x: maxX, y: minY, cursor: 'nesw-resize' },
          { name: 'sw', x: minX, y: maxY, cursor: 'nesw-resize' },
          { name: 'se', x: maxX, y: maxY, cursor: 'nwse-resize' }
        ];
        corners.forEach(function (c) {
          g.appendChild(el('rect', {
            class: 'selection-handle',
            x: c.x - 4,
            y: c.y - 4,
            width: 8,
            height: 8,
            rx: 1.5,
            style: 'cursor:' + c.cursor,
            'data-resize-corner': c.name
          }));
        });
      }

      overlayLayer.appendChild(g);
    }

    function computeRowsGrid(start, curr) {
      var spacing = store.rowToolSpacing || 26;
      var x0 = start.x;
      var y0 = start.y;
      var dx = curr.x - x0;
      var dy = curr.y - y0;
      var cols = Math.max(1, Math.floor(Math.abs(dx) / spacing) + 1);
      var rows = Math.max(1, Math.floor(Math.abs(dy) / spacing) + 1);
      var dirX = dx >= 0 ? 1 : -1;
      var dirY = dy >= 0 ? 1 : -1;
      return { x0: x0, y0: y0, cols: cols, rows: rows, dirX: dirX, dirY: dirY, spacing: spacing };
    }

    function renderDrawRowsPreview(inter) {
      var g = computeRowsGrid(inter.start, inter.curr);
      var size = store.plan.defaultSeatSize || 20;
      var br = store.plan.defaultBorderRadius != null ? store.plan.defaultBorderRadius : 5;
      for (var r = 0; r < g.rows; r++) {
        for (var c = 0; c < g.cols; c++) {
          var sx = g.x0 + c * g.spacing * g.dirX;
          var sy = g.y0 + r * g.spacing * g.dirY;
          overlayLayer.appendChild(el('rect', {
            class: 'preview-shape',
            x: sx - size / 2,
            y: sy - size / 2,
            width: size,
            height: size,
            rx: Math.min(br, size / 2),
            ry: Math.min(br, size / 2)
          }));
        }
      }
    }

    function computeSingleRowSeats(start, curr, shiftKey) {
      var spacing = store.rowToolSpacing || 26;
      var dx = curr.x - start.x;
      var dy = curr.y - start.y;
      var dist = Math.hypot(dx, dy);
      var angle = Math.atan2(dy, dx);
      if (shiftKey) {
        var stepRad = degToRad(5);
        angle = Math.round(angle / stepRad) * stepRad;
      }
      var count = Math.max(1, Math.floor(dist / spacing) + 1);
      var seats = [];
      for (var i = 0; i < count; i++) {
        seats.push({
          x: Math.cos(angle) * i * spacing,
          y: Math.sin(angle) * i * spacing
        });
      }
      return seats;
    }

    function renderDrawRowPreview(inter) {
      var seats = computeSingleRowSeats(inter.start, inter.curr, inter.shiftKey);
      var size = store.plan.defaultSeatSize || 20;
      var br = store.plan.defaultBorderRadius != null ? store.plan.defaultBorderRadius : 5;
      seats.forEach(function (pt) {
        overlayLayer.appendChild(el('rect', {
          class: 'preview-shape',
          x: inter.start.x + pt.x - size / 2,
          y: inter.start.y + pt.y - size / 2,
          width: size,
          height: size,
          rx: Math.min(br, size / 2),
          ry: Math.min(br, size / 2)
        }));
      });
    }

    function findRowAtPoint(worldPt) {
      var zone = State.getActiveZone();
      for (var i = zone.rows.length - 1; i >= 0; i--) {
        var row = zone.rows[i];
        var rx = (row.position && row.position.x) || 0;
        var ry = (row.position && row.position.y) || 0;
        for (var j = 0; j < row.seats.length; j++) {
          var s = row.seats[j];
          var half = (s.size || 20) / 2 + 2;
          var sx = rx + s.position.x;
          var sy = ry + s.position.y;
          if (Math.abs(worldPt.x - sx) <= half && Math.abs(worldPt.y - sy) <= half) {
            return { row: row, seat: s };
          }
        }
      }
      return null;
    }

    function findAreaAtPoint(worldPt) {
      var zone = State.getActiveZone();
      for (var i = zone.areas.length - 1; i >= 0; i--) {
        var area = zone.areas[i];
        var b = getAreaBounds(area);
        var pt = area.rotation ? rotatePoint(worldPt.x, worldPt.y, b.cx, b.cy, -area.rotation) : worldPt;
        if (pt.x >= b.minX - 3 && pt.x <= b.maxX + 3 && pt.y >= b.minY - 3 && pt.y <= b.maxY + 3) {
          return area;
        }
      }
      return null;
    }

    function snapshotSelectionPositions() {
      var zone = State.getActiveZone();
      var sel = store.selection;
      var snap = { rows: {}, seats: {}, areas: {} };
      if (sel.type === 'rows') {
        sel.ids.forEach(function (rid) {
          var row = zone.rows.find(function (r) { return r.id === rid; });
          if (row) {
            snap.rows[rid] = {
              x: row.position.x,
              y: row.position.y,
              seats: row.seats.map(function (s) { return { x: s.position.x, y: s.position.y }; })
            };
          }
        });
      } else if (sel.type === 'seats') {
        zone.rows.forEach(function (row) {
          row.seats.forEach(function (s) {
            if (sel.ids.indexOf(s.id) !== -1) {
              snap.seats[s.id] = { x: s.position.x, y: s.position.y };
            }
          });
        });
      } else if (sel.type === 'areas') {
        sel.ids.forEach(function (aid) {
          var area = zone.areas.find(function (a) { return a.id === aid; });
          if (area) {
            snap.areas[aid] = { x: area.position.x, y: area.position.y, rotation: area.rotation || 0 };
          }
        });
      } else if (sel.type === 'mixed') {
        (sel.rowIds || []).forEach(function (rid) {
          var row = zone.rows.find(function (r) { return r.id === rid; });
          if (row) {
            snap.rows[rid] = {
              x: row.position.x,
              y: row.position.y,
              seats: row.seats.map(function (s) { return { x: s.position.x, y: s.position.y }; })
            };
          }
        });
        (sel.areaIds || []).forEach(function (aid) {
          var area = zone.areas.find(function (a) { return a.id === aid; });
          if (area) {
            snap.areas[aid] = { x: area.position.x, y: area.position.y, rotation: area.rotation || 0 };
          }
        });
      }
      return snap;
    }

    function onMouseDown(e) {
      if (e.button === 1 || (e.button === 0 && (e.ctrlKey || e.metaKey || spacePressed))) {
        interaction = {
          type: 'pan',
          startClient: { x: e.clientX, y: e.clientY },
          origView: { x: store.view.x, y: store.view.y }
        };
        container.classList.add('cursor-grabbing');
        return;
      }

      if (e.button !== 0) return;
      var activeZone = State.getActiveZone();
      if (activeZone.locked) {
        global.SeatEditor.Modals.toast('Current zone "' + activeZone.name + '" is locked.');
        return;
      }

      var rawWorld = clientToWorld(e.clientX, e.clientY);
      var world = e.shiftKey ? { x: snapToGrid(rawWorld.x), y: snapToGrid(rawWorld.y) } : rawWorld;

      // Apply interactive circle alignment if active
      if (store.circleAlignMode && store.selection.type === 'rows') {
        applyCircleAlignment(store.circleAlignMode, rawWorld, e.shiftKey);
        return;
      }

      // Polygon creation continues on click
      if (store.tool === 'polygon') {
        if (!interaction || interaction.type !== 'draw-polygon') {
          interaction = { type: 'draw-polygon', points: [world], curr: world };
        } else {
          var pt = world;
          if (e.shiftKey && interaction.points.length > 0) {
            var prev = interaction.points[interaction.points.length - 1];
            var angle = Math.atan2(rawWorld.y - prev.y, rawWorld.x - prev.x);
            var step = degToRad(5);
            angle = Math.round(angle / step) * step;
            var dist = Math.hypot(rawWorld.x - prev.x, rawWorld.y - prev.y);
            pt = { x: prev.x + Math.cos(angle) * dist, y: prev.y + Math.sin(angle) * dist };
          }
          interaction.points.push(pt);
        }
        renderOverlay();
        State.notify('status');
        return;
      }

      // Single row tool: click 1 starts, click 2 finishes
      if (store.tool === 'row') {
        if (!interaction || interaction.type !== 'draw-row') {
          interaction = { type: 'draw-row', start: world, curr: world, shiftKey: e.shiftKey };
          renderOverlay();
          State.notify('status');
          return;
        } else {
          finishSingleRow(interaction);
          interaction = null;
          renderPlan();
          return;
        }
      }

      if (store.tool === 'rows') {
        interaction = { type: 'draw-rows', start: world, curr: world };
        renderOverlay();
        return;
      }

      if (store.tool === 'rect') {
        interaction = { type: 'draw-rect', start: world, curr: world };
        renderOverlay();
        return;
      }

      if (store.tool === 'stage') {
        interaction = { type: 'draw-stage', start: world, curr: world };
        renderOverlay();
        return;
      }

      if (store.tool === 'circle') {
        interaction = { type: 'draw-circle', start: world, curr: world };
        renderOverlay();
        return;
      }

      if (store.tool === 'ellipse') {
        interaction = { type: 'draw-ellipse', start: world, curr: world };
        renderOverlay();
        return;
      }

      if (store.tool === 'text') {
        var newArea = {
          id: State.uuid(),
          shape: 'text',
          position: { x: Math.round(world.x), y: Math.round(world.y) },
          rotation: 0,
          color: 'transparent',
          border_color: 'transparent',
          text: 'Text',
          text_size: 16,
          text_color: '#333333'
        };
        activeZone.areas.push(newArea);
        State.pushHistory();
        State.setTool('select');
        State.setSelection('areas', [newArea.id]);
        return;
      }

      // Check overlay handles first when selecting
      var targetEl = e.target;
      if (targetEl && targetEl.getAttribute) {
        var handleType = targetEl.getAttribute('data-handle');
        if (handleType === 'rotate') {
          startRotateInteraction(rawWorld);
          return;
        }
        var resizeCorner = targetEl.getAttribute('data-resize-corner');
        if (resizeCorner && store.selection.type === 'areas' && store.selection.ids.length === 1) {
          var areaToResize = activeZone.areas.find(function (a) { return a.id === store.selection.ids[0]; });
          if (areaToResize) {
            interaction = {
              type: 'resize-area',
              corner: resizeCorner,
              area: areaToResize,
              origArea: State.deepClone(areaToResize),
              startWorld: rawWorld
            };
            return;
          }
        }
        var polyIdx = targetEl.getAttribute('data-poly-index');
        if (polyIdx !== null && store.selection.type === 'areas' && store.selection.ids.length === 1) {
          var polyArea = activeZone.areas.find(function (a) { return a.id === store.selection.ids[0]; });
          if (polyArea && polyArea.polygon) {
            interaction = {
              type: 'drag-poly-point',
              area: polyArea,
              index: parseInt(polyIdx, 10),
              origPoint: State.deepClone(polyArea.polygon.points[parseInt(polyIdx, 10)]),
              startWorld: rawWorld
            };
            return;
          }
        }
      }

      // Selection tools
      if (store.tool === 'seatselect') {
        var hit = findRowAtPoint(rawWorld);
        if (hit) {
          var sid = hit.seat.id;
          if (e.shiftKey) {
            var nextIds = store.selection.type === 'seats' ? store.selection.ids.slice() : [];
            var idx = nextIds.indexOf(sid);
            if (idx >= 0) nextIds.splice(idx, 1);
            else nextIds.push(sid);
            State.setSelection('seats', nextIds);
          } else {
            if (store.selection.type !== 'seats' || store.selection.ids.indexOf(sid) === -1) {
              State.setSelection('seats', [sid]);
            }
            interaction = {
              type: 'move',
              startWorld: rawWorld,
              moved: false,
              snapshot: snapshotSelectionPositions()
            };
          }
        } else {
          if (!e.shiftKey) State.clearSelection();
          interaction = { type: 'marquee', mode: 'seats', start: rawWorld, curr: rawWorld, shiftKey: e.shiftKey };
        }
        return;
      }

      // Default select tool [V]
      var hitRow = findRowAtPoint(rawWorld);
      if (hitRow) {
        var rid = hitRow.row.id;
        if (e.shiftKey) {
          var rIds = store.selection.type === 'rows' ? store.selection.ids.slice() : [];
          var rIdx = rIds.indexOf(rid);
          if (rIdx >= 0) rIds.splice(rIdx, 1);
          else rIds.push(rid);
          State.setSelection('rows', rIds);
        } else {
          if (store.selection.type !== 'rows' || store.selection.ids.indexOf(rid) === -1) {
            State.setSelection('rows', [rid]);
          }
          interaction = {
            type: 'move',
            startWorld: rawWorld,
            moved: false,
            snapshot: snapshotSelectionPositions()
          };
        }
        return;
      }

      var hitArea = findAreaAtPoint(rawWorld);
      if (hitArea) {
        var aid = hitArea.id;
        if (e.shiftKey) {
          var aIds = store.selection.type === 'areas' ? store.selection.ids.slice() : [];
          var aIdx = aIds.indexOf(aid);
          if (aIdx >= 0) aIds.splice(aIdx, 1);
          else aIds.push(aid);
          State.setSelection('areas', aIds);
        } else {
          if (store.selection.type !== 'areas' || store.selection.ids.indexOf(aid) === -1) {
            State.setSelection('areas', [aid]);
          }
          interaction = {
            type: 'move',
            startWorld: rawWorld,
            moved: false,
            snapshot: snapshotSelectionPositions()
          };
        }
        return;
      }

      if (!e.shiftKey) State.clearSelection();
      interaction = { type: 'marquee', mode: 'rows-or-areas', start: rawWorld, curr: rawWorld, shiftKey: e.shiftKey };
    }

    function startRotateInteraction(rawWorld) {
      var zone = State.getActiveZone();
      var sel = store.selection;
      if (sel.type === 'areas') {
        var areas = sel.ids.map(function (id) { return zone.areas.find(function (a) { return a.id === id; }); }).filter(Boolean);
        if (!areas.length) return;
        var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        areas.forEach(function (a) {
          var b = getAreaBounds(a);
          if (b.minX < minX) minX = b.minX;
          if (b.minY < minY) minY = b.minY;
          if (b.maxX > maxX) maxX = b.maxX;
          if (b.maxY > maxY) maxY = b.maxY;
        });
        var cx = (minX + maxX) / 2;
        var cy = (minY + maxY) / 2;
        interaction = {
          type: 'rotate-areas',
          cx: cx,
          cy: cy,
          startAngle: radToDeg(Math.atan2(rawWorld.y - cy, rawWorld.x - cx)),
          origRotations: areas.map(function (a) { return { area: a, rot: a.rotation || 0 }; }),
          moved: false
        };
      } else if (sel.type === 'rows') {
        var rows = sel.ids.map(function (id) { return zone.rows.find(function (r) { return r.id === id; }); }).filter(Boolean);
        if (!rows.length) return;
        var rMinX = Infinity, rMinY = Infinity, rMaxX = -Infinity, rMaxY = -Infinity;
        rows.forEach(function (r) {
          var b = getRowBounds(r);
          if (b.minX < rMinX) rMinX = b.minX;
          if (b.minY < rMinY) rMinY = b.minY;
          if (b.maxX > rMaxX) rMaxX = b.maxX;
          if (b.maxY > rMaxY) rMaxY = b.maxY;
        });
        var rcx = (rMinX + rMaxX) / 2;
        var rcy = (rMinY + rMaxY) / 2;
        interaction = {
          type: 'rotate-rows',
          cx: rcx,
          cy: rcy,
          startAngle: radToDeg(Math.atan2(rawWorld.y - rcy, rawWorld.x - rcx)),
          origRows: rows.map(function (r) {
            return {
              row: r,
              pos: { x: r.position.x, y: r.position.y },
              seats: r.seats.map(function (s) { return { x: s.position.x, y: s.position.y }; })
            };
          }),
          moved: false
        };
      }
    }

    function onMouseMove(e) {
      if (store.circleAlignMode && !interaction) {
        circleAlignPointer = clientToWorld(e.clientX, e.clientY);
        circleAlignShift = !!e.shiftKey;
        renderOverlay();
        return;
      }
      if (!interaction) return;
      var rawWorld = clientToWorld(e.clientX, e.clientY);

      if (interaction.type === 'pan') {
        store.view.x = interaction.origView.x + (e.clientX - interaction.startClient.x);
        store.view.y = interaction.origView.y + (e.clientY - interaction.startClient.y);
        applyViewportTransform();
        return;
      }

      if (interaction.type === 'move') {
        var dx = rawWorld.x - interaction.startWorld.x;
        var dy = rawWorld.y - interaction.startWorld.y;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) interaction.moved = true;
        var zone = State.getActiveZone();
        if (store.selection.type === 'rows') {
          Object.keys(interaction.snapshot.rows).forEach(function (rid) {
            var r = zone.rows.find(function (item) { return item.id === rid; });
            if (r) {
              r.position.x = interaction.snapshot.rows[rid].x + dx;
              r.position.y = interaction.snapshot.rows[rid].y + dy;
            }
          });
        } else if (store.selection.type === 'seats') {
          zone.rows.forEach(function (row) {
            row.seats.forEach(function (s) {
              if (interaction.snapshot.seats[s.id] && s.category !== 'Reserved') {
                s.position.x = interaction.snapshot.seats[s.id].x + dx;
                s.position.y = interaction.snapshot.seats[s.id].y + dy;
              }
            });
          });
        } else if (store.selection.type === 'areas') {
          Object.keys(interaction.snapshot.areas).forEach(function (aid) {
            var a = zone.areas.find(function (item) { return item.id === aid; });
            if (a) {
              a.position.x = interaction.snapshot.areas[aid].x + dx;
              a.position.y = interaction.snapshot.areas[aid].y + dy;
            }
          });
        } else if (store.selection.type === 'mixed') {
          Object.keys(interaction.snapshot.rows).forEach(function (rid) {
            var r = zone.rows.find(function (item) { return item.id === rid; });
            if (r) {
              r.position.x = interaction.snapshot.rows[rid].x + dx;
              r.position.y = interaction.snapshot.rows[rid].y + dy;
            }
          });
          Object.keys(interaction.snapshot.areas).forEach(function (aid) {
            var a = zone.areas.find(function (item) { return item.id === aid; });
            if (a) {
              a.position.x = interaction.snapshot.areas[aid].x + dx;
              a.position.y = interaction.snapshot.areas[aid].y + dy;
            }
          });
        }
        renderPlan();
        return;
      }

      if (interaction.type === 'rotate-areas') {
        var currAng = radToDeg(Math.atan2(rawWorld.y - interaction.cy, rawWorld.x - interaction.cx));
        var delta = currAng - interaction.startAngle;
        if (e.shiftKey) delta = Math.round(delta / 15) * 15;
        interaction.moved = true;
        interaction.origRotations.forEach(function (item) {
          item.area.rotation = Math.round((item.rot + delta) * 10) / 10;
        });
        renderPlan();
        State.notify('selection-live');
        return;
      }

      if (interaction.type === 'rotate-rows') {
        var currRowAng = radToDeg(Math.atan2(rawWorld.y - interaction.cy, rawWorld.x - interaction.cx));
        var rowDelta = currRowAng - interaction.startAngle;
        if (e.shiftKey) rowDelta = Math.round(rowDelta / 15) * 15;
        interaction.moved = true;
        interaction.origRows.forEach(function (item) {
          item.row.seats.forEach(function (s, idx) {
            var absX = item.pos.x + item.seats[idx].x;
            var absY = item.pos.y + item.seats[idx].y;
            var rotated = rotatePoint(absX, absY, interaction.cx, interaction.cy, rowDelta);
            s.position.x = rotated.x - item.row.position.x;
            s.position.y = rotated.y - item.row.position.y;
          });
        });
        renderPlan();
        return;
      }

      if (interaction.type === 'resize-area') {
        var dxR = rawWorld.x - interaction.startWorld.x;
        var dyR = rawWorld.y - interaction.startWorld.y;
        var orig = interaction.origArea;
        var area = interaction.area;
        if (area.shape === 'rectangle') {
          var nx = orig.position.x;
          var ny = orig.position.y;
          var nw = orig.rectangle.width;
          var nh = orig.rectangle.height;
          if (interaction.corner.indexOf('e') !== -1) nw = Math.max(10, nw + dxR);
          if (interaction.corner.indexOf('s') !== -1) nh = Math.max(10, nh + dyR);
          if (interaction.corner.indexOf('w') !== -1) {
            var maxDx = Math.min(dxR, nw - 10);
            nx += maxDx;
            nw -= maxDx;
          }
          if (interaction.corner.indexOf('n') !== -1) {
            var maxDy = Math.min(dyR, nh - 10);
            ny += maxDy;
            nh -= maxDy;
          }
          area.position.x = Math.round(nx);
          area.position.y = Math.round(ny);
          area.rectangle.width = Math.round(nw);
          area.rectangle.height = Math.round(nh);
        } else if (area.shape === 'stage') {
          var snx = orig.position.x;
          var sny = orig.position.y;
          var snw = orig.stage.width;
          var snh = orig.stage.height;
          if (interaction.corner.indexOf('e') !== -1) snw = Math.max(20, snw + dxR);
          if (interaction.corner.indexOf('s') !== -1) snh = Math.max(16, snh + dyR);
          if (interaction.corner.indexOf('w') !== -1) {
            var sMaxDx = Math.min(dxR, snw - 20);
            snx += sMaxDx;
            snw -= sMaxDx;
          }
          if (interaction.corner.indexOf('n') !== -1) {
            var sMaxDy = Math.min(dyR, snh - 16);
            sny += sMaxDy;
            snh -= sMaxDy;
          }
          var ratio = orig.stage.height > 0 ? (orig.stage.curve_depth / orig.stage.height) : 0.68;
          area.position.x = Math.round(snx);
          area.position.y = Math.round(sny);
          area.stage.width = Math.round(snw);
          area.stage.height = Math.round(snh);
          area.stage.curve_depth = Math.max(4, Math.min(area.stage.height - 2, Math.round(area.stage.height * ratio)));
        } else if (area.shape === 'circle') {
          var rad = Math.max(10, Math.round(Math.hypot(rawWorld.x - orig.position.x, rawWorld.y - orig.position.y)));
          area.circle.radius = rad;
        } else if (area.shape === 'ellipse') {
          area.ellipse.radius.x = Math.max(10, Math.round(Math.abs(rawWorld.x - orig.position.x)));
          area.ellipse.radius.y = Math.max(10, Math.round(Math.abs(rawWorld.y - orig.position.y)));
        }
        interaction.moved = true;
        renderPlan();
        State.notify('selection-live');
        return;
      }

      if (interaction.type === 'drag-poly-point') {
        var dxP = rawWorld.x - interaction.startWorld.x;
        var dyP = rawWorld.y - interaction.startWorld.y;
        interaction.area.polygon.points[interaction.index].x = Math.round(interaction.origPoint.x + dxP);
        interaction.area.polygon.points[interaction.index].y = Math.round(interaction.origPoint.y + dyP);
        interaction.moved = true;
        renderPlan();
        return;
      }

      if (interaction.type === 'draw-polygon') {
        var pt = rawWorld;
        if (e.shiftKey && interaction.points.length > 0) {
          var prev = interaction.points[interaction.points.length - 1];
          var ang = Math.atan2(rawWorld.y - prev.y, rawWorld.x - prev.x);
          var st = degToRad(5);
          ang = Math.round(ang / st) * st;
          var d = Math.hypot(rawWorld.x - prev.x, rawWorld.y - prev.y);
          pt = { x: prev.x + Math.cos(ang) * d, y: prev.y + Math.sin(ang) * d };
        }
        interaction.curr = pt;
        renderOverlay();
        return;
      }

      if (interaction.type === 'draw-row') {
        interaction.curr = rawWorld;
        interaction.shiftKey = e.shiftKey;
        renderOverlay();
        return;
      }

      interaction.curr = e.shiftKey ? { x: snapToGrid(rawWorld.x), y: snapToGrid(rawWorld.y) } : rawWorld;
      renderOverlay();
    }

    function finishSingleRow(inter) {
      var zone = State.getActiveZone();
      var pts = computeSingleRowSeats(inter.start, inter.curr, inter.shiftKey);
      var size = store.plan.defaultSeatSize || 20;
      var br = store.plan.defaultBorderRadius != null ? store.plan.defaultBorderRadius : 5;
      var nextRowNum = Numbering.formatNumber(zone.rows.length, 'alpha_upper', 1);
      var newRow = {
        id: State.uuid(),
        position: { x: Math.round(inter.start.x), y: Math.round(inter.start.y) },
        row_number: nextRowNum,
        row_label: '',
        row_number_position: 'both',
        seat_numbering: 'numeric',
        seat_start_at: 1,
        seat_reversed: false,
        seat_label: '',
        seats: pts.map(function (pt, idx) {
          return {
            id: State.uuid(),
            seat_guid: State.uuid(),
            seat_number: String(idx + 1),
            position: { x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 },
            size: size,
            border_radius: br,
            category: '',
            optimizer_hint: ''
          };
        })
      };
      zone.rows.push(newRow);
      State.pushHistory();
      State.setTool('select');
      State.setSelection('rows', [newRow.id]);
    }

    function finishPolygon() {
      if (!interaction || interaction.type !== 'draw-polygon') return;
      var pts = interaction.points;
      if (pts.length >= 3) {
        var zone = State.getActiveZone();
        var origin = pts[0];
        var relPts = pts.map(function (p) {
          return { x: Math.round(p.x - origin.x), y: Math.round(p.y - origin.y) };
        });
        var newArea = {
          id: State.uuid(),
          shape: 'polygon',
          position: { x: Math.round(origin.x), y: Math.round(origin.y) },
          rotation: 0,
          color: '#cccccc',
          border_color: '#000000',
          text: '',
          text_size: 16,
          text_color: '#333333',
          text_position: { x: 0, y: 0 },
          polygon: { points: relPts }
        };
        zone.areas.push(newArea);
        State.pushHistory();
        interaction = null;
        State.setTool('select');
        State.setSelection('areas', [newArea.id]);
      } else {
        interaction = null;
        renderOverlay();
      }
    }

    function onMouseUp(e) {
      if (!interaction) return;

      if (interaction.type === 'pan') {
        container.classList.remove('cursor-grabbing');
        interaction = null;
        return;
      }

      if (interaction.type === 'draw-polygon' || interaction.type === 'draw-row') {
        return; // handled by click / dblclick / enter
      }

      var zone = State.getActiveZone();

      if (interaction.type === 'move' || interaction.type === 'rotate-areas' || interaction.type === 'rotate-rows' || interaction.type === 'resize-area' || interaction.type === 'drag-poly-point') {
        if (interaction.moved) {
          State.pushHistory();
          State.notify('plan');
        }
        interaction = null;
        return;
      }

      if (interaction.type === 'marquee') {
        var minX = Math.min(interaction.start.x, interaction.curr.x);
        var minY = Math.min(interaction.start.y, interaction.curr.y);
        var maxX = Math.max(interaction.start.x, interaction.curr.x);
        var maxY = Math.max(interaction.start.y, interaction.curr.y);
        if (maxX - minX > 3 || maxY - minY > 3) {
          if (interaction.mode === 'seats') {
            var seatIds = interaction.shiftKey && store.selection.type === 'seats' ? store.selection.ids.slice() : [];
            zone.rows.forEach(function (r) {
              var rx = r.position.x;
              var ry = r.position.y;
              r.seats.forEach(function (s) {
                var sx = rx + s.position.x;
                var sy = ry + s.position.y;
                if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
                  if (seatIds.indexOf(s.id) === -1) seatIds.push(s.id);
                }
              });
            });
            State.setSelection('seats', seatIds);
          } else {
            var rowIds = [];
            zone.rows.forEach(function (r) {
              var b = getRowBounds(r);
              if (b.maxX >= minX && b.minX <= maxX && b.maxY >= minY && b.minY <= maxY) {
                rowIds.push(r.id);
              }
            });
            if (rowIds.length) {
              State.setSelection('rows', rowIds);
            } else {
              var areaIds = [];
              zone.areas.forEach(function (a) {
                var ab = getAreaBounds(a);
                if (ab.maxX >= minX && ab.minX <= maxX && ab.maxY >= minY && ab.minY <= maxY) {
                  areaIds.push(a.id);
                }
              });
              if (areaIds.length) State.setSelection('areas', areaIds);
            }
          }
        }
        interaction = null;
        renderOverlay();
        return;
      }

      if (interaction.type === 'draw-rows') {
        var g = computeRowsGrid(interaction.start, interaction.curr);
        var size = store.plan.defaultSeatSize || 20;
        var br = store.plan.defaultBorderRadius != null ? store.plan.defaultBorderRadius : 5;
        var createdRowIds = [];
        var baseRowIdx = zone.rows.length;
        for (var r = 0; r < g.rows; r++) {
          var rowY = g.y0 + r * g.spacing * g.dirY;
          var seats = [];
          for (var c = 0; c < g.cols; c++) {
            var idx = g.dirX > 0 ? c : g.cols - 1 - c;
            seats.push({
              id: State.uuid(),
              seat_guid: State.uuid(),
              seat_number: String(idx + 1),
              position: { x: Math.round(c * g.spacing * g.dirX), y: 0 },
              size: size,
              border_radius: br,
              category: '',
              optimizer_hint: ''
            });
          }
          if (g.dirX < 0) seats.reverse();
          // Ensure left-to-right seat positions if dragged leftward
          var rowX = g.x0;
          if (g.dirX < 0) {
            rowX = g.x0 - (g.cols - 1) * g.spacing;
            seats.forEach(function (s, i) {
              s.position.x = i * g.spacing;
              s.seat_number = String(i + 1);
            });
          }
          var rowObj = {
            id: State.uuid(),
            position: { x: Math.round(rowX), y: Math.round(rowY) },
            row_number: Numbering.formatNumber(baseRowIdx + r, 'alpha_upper', 1),
            row_label: '',
            row_number_position: 'both',
            seat_numbering: 'numeric',
            seat_start_at: 1,
            seat_reversed: false,
            seat_label: '',
            seats: seats
          };
          zone.rows.push(rowObj);
          createdRowIds.push(rowObj.id);
        }
        interaction = null;
        State.pushHistory();
        State.setTool('select');
        State.setSelection('rows', createdRowIds);
        return;
      }

      if (interaction.type === 'draw-rect') {
        var rx = Math.min(interaction.start.x, interaction.curr.x);
        var ry = Math.min(interaction.start.y, interaction.curr.y);
        var rw = Math.max(16, Math.abs(interaction.curr.x - interaction.start.x));
        var rh = Math.max(16, Math.abs(interaction.curr.y - interaction.start.y));
        var rectArea = {
          id: State.uuid(),
          shape: 'rectangle',
          position: { x: Math.round(rx), y: Math.round(ry) },
          rotation: 0,
          color: '#cccccc',
          border_color: '#000000',
          text: '',
          text_size: 16,
          text_color: '#333333',
          text_position: { x: 0, y: 0 },
          rectangle: { width: Math.round(rw), height: Math.round(rh) }
        };
        zone.areas.push(rectArea);
        interaction = null;
        State.pushHistory();
        State.setTool('select');
        State.setSelection('areas', [rectArea.id]);
        return;
      }

      if (interaction.type === 'draw-stage') {
        var sx = Math.min(interaction.start.x, interaction.curr.x);
        var sy = Math.min(interaction.start.y, interaction.curr.y);
        var sw = Math.max(40, Math.abs(interaction.curr.x - interaction.start.x));
        var sh = Math.max(24, Math.abs(interaction.curr.y - interaction.start.y));
        var stageArea = {
          id: State.uuid(),
          shape: 'stage',
          position: { x: Math.round(sx), y: Math.round(sy) },
          rotation: 0,
          color: '#ffffff',
          border_color: '#000000',
          text: 'STAGE',
          text_size: 16,
          text_color: '#333333',
          text_position: { x: 0, y: 0 },
          stage: { width: Math.round(sw), height: Math.round(sh), curve_depth: Math.round(sh * 0.68) }
        };
        zone.areas.push(stageArea);
        interaction = null;
        State.pushHistory();
        State.setTool('select');
        State.setSelection('areas', [stageArea.id]);
        return;
      }

      if (interaction.type === 'draw-circle') {
        var rad = Math.max(12, Math.round(Math.hypot(interaction.curr.x - interaction.start.x, interaction.curr.y - interaction.start.y)));
        var circleArea = {
          id: State.uuid(),
          shape: 'circle',
          position: { x: Math.round(interaction.start.x), y: Math.round(interaction.start.y) },
          rotation: 0,
          color: '#cccccc',
          border_color: '#000000',
          text: '',
          text_size: 16,
          text_color: '#333333',
          text_position: { x: 0, y: 0 },
          circle: { radius: rad }
        };
        zone.areas.push(circleArea);
        interaction = null;
        State.pushHistory();
        State.setTool('select');
        State.setSelection('areas', [circleArea.id]);
        return;
      }

      if (interaction.type === 'draw-ellipse') {
        var erx = Math.max(16, Math.round(Math.abs(interaction.curr.x - interaction.start.x)));
        var ery = Math.max(12, Math.round(Math.abs(interaction.curr.y - interaction.start.y)));
        var ellArea = {
          id: State.uuid(),
          shape: 'ellipse',
          position: { x: Math.round(interaction.start.x), y: Math.round(interaction.start.y) },
          rotation: 0,
          color: '#cccccc',
          border_color: '#000000',
          text: '',
          text_size: 16,
          text_color: '#333333',
          text_position: { x: 0, y: 0 },
          ellipse: { radius: { x: erx, y: ery } }
        };
        zone.areas.push(ellArea);
        interaction = null;
        State.pushHistory();
        State.setTool('select');
        State.setSelection('areas', [ellArea.id]);
      }
    }

    function onWheel(e) {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || !e.shiftKey) {
        var factor = e.deltaY < 0 ? 1.1 : 0.9;
        setZoom(store.view.zoom * factor, e.clientX, e.clientY);
      } else {
        store.view.x -= e.deltaX;
        store.view.y -= e.deltaY;
        applyViewportTransform();
      }
    }

    function normalizeAngleRad(rad) {
      while (rad <= -Math.PI) rad += Math.PI * 2;
      while (rad > Math.PI) rad -= Math.PI * 2;
      return rad;
    }

    function computeCircleAlignments(mode, pointer, shiftKey) {
      var zone = State.getActiveZone();
      if (!pointer || store.selection.type !== 'rows' || !store.selection.ids.length) return [];

      var rows = store.selection.ids.map(function (id) {
        return zone.rows.find(function (r) { return r.id === id; });
      }).filter(Boolean);

      var wPt = shiftKey ? { x: snapToGrid(pointer.x), y: snapToGrid(pointer.y) } : pointer;
      var results = [];

      rows.forEach(function (row) {
        var seats = row.seats || [];
        if (seats.length < 2) return;
        var rx = (row.position && row.position.x) || 0;
        var ry = (row.position && row.position.y) || 0;
        var p1 = { x: rx + seats[0].position.x, y: ry + seats[0].position.y };
        var pN = { x: rx + seats[seats.length - 1].position.x, y: ry + seats[seats.length - 1].position.y };

        var cx, cy, r;
        if (mode === 'radius') {
          var dx = pN.x - p1.x;
          var dy = pN.y - p1.y;
          var d = Math.hypot(dx, dy) || 1;
          var ux = dx / d;
          var uy = dy / d;
          var nx = -uy;
          var ny = ux;
          var mx = (p1.x + pN.x) / 2;
          var my = (p1.y + pN.y) / 2;
          var s = (wPt.x - mx) * nx + (wPt.y - my) * ny;
          r = Math.max(d / 2, Math.abs(s));
          var dir = s >= 0 ? 1 : -1;
          var h = Math.sqrt(Math.max(0, r * r - (d / 2) * (d / 2)));
          cx = mx + dir * h * nx;
          cy = my + dir * h * ny;
        } else {
          cx = wPt.x;
          cy = wPt.y;
          r = Math.max(10, Math.hypot(p1.x - cx, p1.y - cy));
        }

        var theta1 = Math.atan2(p1.y - cy, p1.x - cx);
        var thetaN = Math.atan2(pN.y - cy, pN.x - cx);
        var deltaTheta = normalizeAngleRad(thetaN - theta1);

        var seatPoints = [];
        for (var i = 0; i < seats.length; i++) {
          var t = seats.length === 1 ? 0 : i / (seats.length - 1);
          var theta = theta1 + t * deltaTheta;
          seatPoints.push({
            x: cx + r * Math.cos(theta),
            y: cy + r * Math.sin(theta)
          });
        }

        results.push({
          row: row,
          rx: rx,
          ry: ry,
          cx: cx,
          cy: cy,
          r: r,
          seatPoints: seatPoints
        });
      });

      return results;
    }

    function applyCircleAlignment(mode, pointer, shiftKey) {
      var computed = computeCircleAlignments(mode, pointer, shiftKey);
      if (!computed.length) return;

      computed.forEach(function (item) {
        item.row.seats.forEach(function (s, idx) {
          var pt = item.seatPoints[idx];
          s.position.x = Math.round((pt.x - item.rx) * 100) / 100;
          s.position.y = Math.round((pt.y - item.ry) * 100) / 100;
        });
      });

      store.circleAlignMode = null;
      circleAlignPointer = null;
      circleAlignShift = false;
      State.pushHistory();
      State.notify('plan');
    }

    function alignSelectedRowsOnCircle(mode) {
      var zone = State.getActiveZone();
      if (zone.locked || store.selection.type !== 'rows' || !store.selection.ids.length) return;

      store.circleAlignMode = mode;
      // Seed initial preview pointer below the first selected row until mouse moves
      var firstRow = zone.rows.find(function (r) { return r.id === store.selection.ids[0]; });
      if (firstRow) {
        var b = getRowBounds(firstRow);
        circleAlignPointer = { x: b.cx, y: b.cy + 260 };
      } else {
        circleAlignPointer = null;
      }
      circleAlignShift = false;

      // Close mobile drawer if open so user immediately sees canvas preview
      var propsPanel = document.getElementById('properties-panel');
      var drawerBackdrop = document.getElementById('drawer-backdrop');
      var btnToggleProps = document.getElementById('btn-toggle-properties');
      if (propsPanel && propsPanel.classList.contains('is-open')) {
        propsPanel.classList.remove('is-open');
        if (drawerBackdrop) drawerBackdrop.classList.add('hidden');
        if (btnToggleProps) btnToggleProps.classList.remove('active-toggle');
      }

      State.notify('circle-align');
      renderOverlay();
    }

    function nudgeSelection(dx, dy) {
      var zone = State.getActiveZone();
      if (zone.locked || store.selection.type === 'none') return false;
      if (store.selection.type === 'rows') {
        store.selection.ids.forEach(function (id) {
          var r = zone.rows.find(function (row) { return row.id === id; });
          if (r) {
            r.position.x += dx;
            r.position.y += dy;
          }
        });
      } else if (store.selection.type === 'seats') {
        zone.rows.forEach(function (r) {
          r.seats.forEach(function (s) {
            if (store.selection.ids.indexOf(s.id) !== -1 && s.category !== 'Reserved') {
              s.position.x += dx;
              s.position.y += dy;
            }
          });
        });
      } else if (store.selection.type === 'areas') {
        store.selection.ids.forEach(function (id) {
          var a = zone.areas.find(function (area) { return area.id === id; });
          if (a) {
            a.position.x += dx;
            a.position.y += dy;
          }
        });
      } else if (store.selection.type === 'mixed') {
        (store.selection.rowIds || []).forEach(function (id) {
          var r = zone.rows.find(function (row) { return row.id === id; });
          if (r) {
            r.position.x += dx;
            r.position.y += dy;
          }
        });
        (store.selection.areaIds || []).forEach(function (id) {
          var a = zone.areas.find(function (area) { return area.id === id; });
          if (a) {
            a.position.x += dx;
            a.position.y += dy;
          }
        });
      }
      renderPlan();
      return true;
    }

    svg.addEventListener('mousedown', onMouseDown);
    svg.addEventListener('dblclick', function () {
      if (interaction && interaction.type === 'draw-polygon') {
        finishPolygon();
      }
    });
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    svg.addEventListener('wheel', onWheel, { passive: false });

    // Touch & two-finger pinch-zoom/pan support for tablet and mobile
    var pinchState = null;
    svg.addEventListener('touchstart', function (e) {
      if (e.touches.length === 2) {
        e.preventDefault();
        interaction = null;
        var t0 = e.touches[0];
        var t1 = e.touches[1];
        pinchState = {
          dist: Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1,
          midX: (t0.clientX + t1.clientX) / 2,
          midY: (t0.clientY + t1.clientY) / 2,
          zoom: store.view.zoom
        };
        return;
      }
      if (e.touches.length === 1) {
        e.preventDefault();
        pinchState = null;
        var touch = e.touches[0];
        onMouseDown({
          button: 0,
          clientX: touch.clientX,
          clientY: touch.clientY,
          target: touch.target,
          shiftKey: false,
          ctrlKey: false,
          metaKey: false
        });
      }
    }, { passive: false });

    svg.addEventListener('touchmove', function (e) {
      if (e.touches.length === 2 && pinchState) {
        e.preventDefault();
        var t0 = e.touches[0];
        var t1 = e.touches[1];
        var newDist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
        var newMidX = (t0.clientX + t1.clientX) / 2;
        var newMidY = (t0.clientY + t1.clientY) / 2;

        store.view.x += newMidX - pinchState.midX;
        store.view.y += newMidY - pinchState.midY;
        var targetZoom = pinchState.zoom * (newDist / pinchState.dist);
        setZoom(targetZoom, newMidX, newMidY);

        pinchState.midX = newMidX;
        pinchState.midY = newMidY;
        return;
      }
      if (e.touches.length === 1 && interaction) {
        e.preventDefault();
        var touch = e.touches[0];
        onMouseMove({
          clientX: touch.clientX,
          clientY: touch.clientY,
          shiftKey: false
        });
      }
    }, { passive: false });

    svg.addEventListener('touchend', function (e) {
      if (pinchState && e.touches.length < 2) {
        pinchState = null;
      }
      if (interaction && e.touches.length === 0) {
        onMouseUp({ button: 0 });
      }
    });

    svg.addEventListener('touchcancel', function () {
      pinchState = null;
      if (interaction) {
        interaction = null;
        renderOverlay();
      }
    });

    function updateCursorClass() {
      container.classList.remove('cursor-crosshair', 'cursor-grab');
      if (spacePressed) {
        container.classList.add('cursor-grab');
      } else if (store.circleAlignMode || (store.tool !== 'select' && store.tool !== 'seatselect')) {
        container.classList.add('cursor-crosshair');
      }
    }

    window.addEventListener('keydown', function (e) {
      if (e.code === 'Space' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
        spacePressed = true;
        updateCursorClass();
      }
      if (e.key === 'Escape') {
        if (store.circleAlignMode) {
          store.circleAlignMode = null;
          circleAlignPointer = null;
          circleAlignShift = false;
          renderOverlay();
          State.notify('circle-align');
        } else if (interaction) {
          interaction = null;
          renderOverlay();
          State.notify('status');
        }
      }
      if (e.key === 'Enter' && interaction && interaction.type === 'draw-polygon') {
        finishPolygon();
      }
      if (store.tool === 'row' && (e.key === '+' || e.key === '=' || e.key === '-')) {
        if (document.activeElement.tagName === 'INPUT') return;
        var delta = e.altKey ? 0.5 : 2;
        if (e.key === '-') delta = -delta;
        store.rowToolSpacing = Math.max(10, Math.round((store.rowToolSpacing + delta) * 10) / 10);
        if (interaction && interaction.type === 'draw-row') renderOverlay();
        State.notify('status');
      }
    });

    window.addEventListener('keyup', function (e) {
      if (e.code === 'Space') {
        spacePressed = false;
        updateCursorClass();
      }
    });

    State.subscribe(function (reason) {
      updateCursorClass();
      if (reason === 'tool' && interaction) {
        interaction = null;
      }
      if (reason === 'selection-live' || reason === 'circle-align') {
        renderOverlay();
        return;
      }
      renderPlan();
    });

    centerInitialView();
    renderPlan();

    return {
      renderPlan: renderPlan,
      setZoom: setZoom,
      centerView: centerInitialView,
      applyViewportTransform: applyViewportTransform,
      alignSelectedRowsOnCircle: alignSelectedRowsOnCircle,
      nudgeSelection: nudgeSelection,
      getInteraction: function () { return interaction; }
    };
  }

  global.SeatEditor = global.SeatEditor || {};
  global.SeatEditor.Canvas = {
    initCanvas: initCanvas
  };
})(window);
