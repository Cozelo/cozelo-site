/* Cozelo Junctions motif.
   Fills every [data-motif="junctions"] element with an SVG field of square tiles. Each tile holds
   two quarter arcs joining its edge midpoints, so a line only continues where two tiles meet.

   Gold shapes are drawn on purpose, never picked at random. A shape is a set of tile corners
   ("vertices"); the tiles around it are oriented so that one continuous line closes around exactly
   that set, and that line is drawn in gold. Corners inside the shape that aren't part of it end up
   as small navy circles inside the gold outline. Everything else in the field is seeded at random
   by tile position, so the same page always draws the same field.

   Element attributes
     data-surface  white | shade | navy        (line colours for the background)
     data-seed     integer                     (random field)
     data-opts     JSON, see below
     data-opts-narrow  JSON merged over data-opts when the element is under 700px wide
     data-narrow-media media query that switches data-opts-narrow on instead of the 700px width rule
                       (for a field whose shape changes with the page layout, e.g. side panel to strip)
     data-span-from, data-span-to, data-span-x, data-span-gap   see place() below
     data-draw     load | scroll               (draw the gold line in once; only when the gold is one
                                                continuous line, and never under reduced motion)
     data-pop      with data-draw: draw the longest gold line, then pop the other gold shapes in
   data-opts
     tile    tile size in px (default 40)
     fluid   reference width in px: below it the tile shrinks in proportion, so the composition
             keeps its proportions in a narrower field (never grows above tile)
     fit     true: adjust the tile so whole tiles span the width (clean edges, no fade needed)
     rowsMax shrink the tile so at least this many tiles fit the height
     rows    with fit: set the element's height to this many tiles
     anchor  left | right   which edge shape x-coordinates count from (default left)
     anchorY top | bottom   which edge shape y-coordinates count from (default top)
     thin, thick   stroke widths as a share of the tile (navy lines, gold lines)
     hollow  true: only the gold shapes' outer outline is drawn in gold; the tiles inside keep their
             random squiggles, drawn in pale gold, instead of the rows of navy circles
     motion  true: the navy tiles that touch no gold turn a quarter now and then (never under
             reduced motion, and only while the field is on screen)
     shapes  list of gold shapes in tile units, measured from the anchored edges:
       {type:'rect', x, y, w|x2, h, holes} every corner of one parity in the box (a pillar, a slab);
                                       holes:n turns n of the circles inside it gold
       {type:'blob', x, y, n, seed}    n corners grown outward one at a time from (x, y) (organic)
       {type:'dot', x, y, snap}        a single corner: a small gold circle (snap: true keeps it on the same
                                       corner parity as the other shapes, so it never tangles with them)
       {type:'spine', x}               with hollow: one gold squiggle down corner column x, through the
                                       inside of a shape (e.g. the line between a brain's hemispheres)
       {type:'chain', points:[[x,y],…]} corners stepping diagonally through the points (a ribbon)
       {type:'circle', x, y, r:[…]}    true gold circles round the corner (x, y), radii in tiles; the navy
                                       tiles they cross are left out so each ring sits in clear space
       {type:'ring', x, y, r:[…]}      concentric gold rings round the corner (x, y), one per radius in r
                                       (in tiles), each one continuous loop. Add a dot at (x, y) for a
                                       bullseye; keep radii at least 3 apart so the rings stay separate.
     Negative x or y count from the opposite edge.
*/
(function () {
  'use strict';
  var C = { navy: '#1b2f4b', navy3: '#6f82a0', navy4: '#b9c3d2', navy5: '#dde2ea',
    gold: '#c9a245', gold2: '#dcbf72', gold3: '#e6d29a', goldInk: '#7a6228' };
  var SURF = {
    white: { line: C.navy4, gold: [C.gold3, C.gold, C.goldInk] },
    shade: { line: '#b3bdcc', gold: [C.gold3, C.gold, C.goldInk] },
    navy: { line: '#3b5780', gold: [C.goldInk, C.gold, C.gold2] }
  };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var uid = 0;

  function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function cellRand(seed, a, b) { return rng(((seed | 0) * 73856093) ^ (a * 19349663) ^ (b * 83492791))(); }
  function f1(v) { return Math.round(v * 10) / 10; }

  /* Build the set of gold corners from the shape list, in absolute corner coordinates.
     Coordinates: whole numbers are tiles from the anchored edge; negatives count from the far edge;
     values strictly between -1 and 1 (other than 0) are a share of the field (0.25 = a quarter across);
     [share, tiles] is a share plus an offset ([0.25, -2] = two tiles before the quarter mark).
     Connected shapes must share a corner parity, so every shape after the first is nudged one tile
     across if needed; dots are left alone so they can sit in a shape's holes. */
  function corners(shapes, cols, rows, o) {
    var set = {}, P = null;
    function cv(v, n) { if (Array.isArray(v)) return Math.round(v[0] * n) + v[1]; if (v !== 0 && v > -1 && v < 1) v = Math.round(v * n); else if (v < 0) v = n + v; return v; }
    function X(x) { x = cv(x, cols); return o.anchor === 'right' ? cols - x : x; }
    function Y(y) { y = cv(y, rows); return o.anchorY === 'bottom' ? rows - y : y; }
    function add(i, j) { if (i >= 0 && j >= 0 && i <= cols && j <= rows) set[i + ',' + j] = 1; }
    function snap(i, j) { var q = (i + j) & 1; if (P === null) P = q; return q === P ? i : i + 1; }
    (shapes || []).forEach(function (sh) {
      if (sh.type === 'dot') { var dx0 = X(sh.x), dy0 = Y(sh.y); add(sh.snap ? snap(dx0, dy0) : dx0, dy0); return; }
      if (sh.type === 'circle') { (o._circles = o._circles || []).push({ x: X(sh.x), y: Y(sh.y), r: sh.r || [] }); return; }
      if (sh.type === 'spine') { (o._spines = o._spines || []).push({ x: X(sh.x) }); return; }
      if (sh.type === 'rect') {
        var ax = X(sh.x), ay = Y(sh.y), bx = X(sh.x) + (o.anchor === 'right' ? -sh.w : sh.w), by = Y(sh.y) + (o.anchorY === 'bottom' ? -sh.h : sh.h);
        if (sh.w > -1 && sh.w < 1 && sh.w) { bx = X(sh.x + 0) + Math.round(sh.w * cols) * (o.anchor === 'right' ? -1 : 1); }
        if (sh.x2 != null) bx = X(sh.x2);
        var nx = snap(ax, ay) - ax; ax += nx; bx += nx;
        var i0 = Math.min(ax, bx), i1 = Math.max(ax, bx), j0 = Math.min(ay, by), j1 = Math.max(ay, by), p = (ax + ay) & 1;
        for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) if (((i + j) & 1) === p) add(i, j);
        if (sh.holes) {
          /* gold circles inside the outline: corners of the other parity on the middle row, evenly spaced */
          var jm = Math.round((j0 + j1) / 2), cand = [];
          for (var i2 = i0 + 1; i2 < i1; i2++) if (((i2 + jm) & 1) !== p) cand.push(i2);
          for (var k = 0; k < sh.holes && cand.length; k++) {
            var idx = sh.holes === 1 ? Math.floor(cand.length / 2) : Math.round(k * (cand.length - 1) / (sh.holes - 1));
            add(cand[idx], jm);
          }
        }
        return;
      }
      if (sh.type === 'blob') {
        var bx0 = X(sh.x), by0 = Y(sh.y); bx0 = snap(bx0, by0);
        var r = rng(sh.seed || 1), pts = [[bx0, by0]], have = {}, want = sh.n || 10, tries = 0;
        have[pts[0][0] + ',' + pts[0][1]] = 1;
        /* Growth can stall (a start outside a short field has no room to grow), so cap the attempts. */
        while (pts.length < want && tries++ < want * 50) {
          var b = pts[Math.floor(r() * pts.length)], d = [[1, 1], [1, -1], [-1, 1], [-1, -1]][Math.floor(r() * 4)];
          var q = [b[0] + d[0], b[1] + d[1]], kk = q[0] + ',' + q[1];
          if (!have[kk] && q[0] > 0 && q[1] > 0 && q[0] < cols && q[1] < rows) { have[kk] = 1; pts.push(q); }
        }
        pts.forEach(function (pt) { add(pt[0], pt[1]); });
        return;
      }
      if (sh.type === 'ring') {
        /* Each ring is a closed diagonal ribbon: corners stepping one tile at a time round the circle,
           all of the centre's parity, so the ring draws as one continuous gold loop. */
        var cy0 = Y(sh.y), cx0 = snap(X(sh.x), cy0), pr = (cx0 + cy0) & 1;
        (sh.r || []).forEach(function (R) {
          var n = Math.max(8, Math.round(R * 8)), cur = null, first = null;
          for (var t = 0; t <= n; t++) {
            var ang = 2 * Math.PI * (t % n) / n, ti = Math.round(cx0 + R * Math.cos(ang)), tj = Math.round(cy0 + R * Math.sin(ang));
            if (((ti + tj) & 1) !== pr) ti += (cx0 + R * Math.cos(ang) > ti ? 1 : -1);
            if (!cur) { cur = [ti, tj]; first = cur.slice(); add(ti, tj); continue; }
            var g = 0;
            while ((cur[0] !== ti || cur[1] !== tj) && g++ < 50) {
              var dx = ti - cur[0], dy = tj - cur[1];
              /* a pure horizontal or vertical gap is crossed as a zigzag that bulges outward */
              var ox = cur[0] - cx0, oy = cur[1] - cy0;
              var sx = dx ? (dx > 0 ? 1 : -1) : (ox >= 0 ? 1 : -1), sy = dy ? (dy > 0 ? 1 : -1) : (oy >= 0 ? 1 : -1);
              cur = [cur[0] + sx, cur[1] + sy]; add(cur[0], cur[1]);
            }
          }
        });
        return;
      }
      if (sh.type === 'chain') {
        var Pt = sh.points.map(function (pt) { return [X(pt[0]), Y(pt[1])]; });
        Pt[0][0] = snap(Pt[0][0], Pt[0][1]);
        var cur = Pt[0].slice(); add(cur[0], cur[1]);
        for (var n = 1; n < Pt.length; n++) {
          var t = Pt[n], alt = 1, guard = 0;
          if (((t[0] + t[1]) & 1) !== ((cur[0] + cur[1]) & 1)) t = [t[0] + 1, t[1]];
          while ((cur[0] !== t[0] || cur[1] !== t[1]) && guard++ < 800) {
            var dx = t[0] - cur[0], dy = t[1] - cur[1];
            var sx = dx ? (dx > 0 ? 1 : -1) : (alt = -alt), sy = dy ? (dy > 0 ? 1 : -1) : (alt = -alt);
            cur = [cur[0] + sx, cur[1] + sy]; add(cur[0], cur[1]);
          }
        }
      }
    });
    return set;
  }

  function junctions(w, h, S, o) {
    /* fit: stretch the tile so a whole number of tiles spans the width, giving clean edges. */
    var s = o.tile || 40;
    if (o.fluid && w < o.fluid) s = s * w / o.fluid;
    /* rowsMax: shrink the tile so the field is at least this many tiles tall (a shape that must fit the height) */
    if (o.rowsMax && h / s < o.rowsMax) s = h / o.rowsMax;
    if (o.fit) s = w / Math.max(1, Math.round(w / s));
    var cols = Math.round(w / s) === w / s ? w / s : Math.ceil(w / s), rows = Math.ceil(h / s - 0.001), seed = o.seed || 1;
    var G = corners(o.shapes, cols, rows, o), arcs = [];
    function inG(i, j) { return G[i + ',' + j] === 1; }
    /* hollow: a corner is inside a shape if it is gold, or a hole whose four neighbours are all gold.
       A tile with all four corners inside stays random, and its lines never reach the outline. */
    var In = {};
    if (o.hollow) Object.keys(G).forEach(function (k) {
      In[k] = 1;
      var p = k.split(','), i = +p[0], j = +p[1];
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var a = i + d[0], b = j + d[1];
        if (inG(a - 1, b) && inG(a + 1, b) && inG(a, b - 1) && inG(a, b + 1)) In[a + ',' + b] = 1;
      });
    });
    function inner(c, r) { return o.hollow && In[c + ',' + r] && In[(c + 1) + ',' + r] && In[c + ',' + (r + 1)] && In[(c + 1) + ',' + (r + 1)]; }
    var circ = o._circles || [];
    function crossed(c, r) {
      return circ.some(function (q) { var d = Math.hypot(c + 0.5 - q.x, r + 0.5 - q.y);
        return q.r.some(function (R) { return Math.abs(d - R) < 0.9; }); });
    }
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      if (circ.length && crossed(c, r)) continue;
      /* flip: arcs round the top-left and bottom-right corners (the band joins TR and BL). */
      var tl = inG(c, r), tr = inG(c + 1, r), bl = inG(c, r + 1), br = inG(c + 1, r + 1), flip, inn = inner(c, r);
      /* spine: a single gold squiggle down a corner column, two tiles wide, through the hollow inside */
      var sp = inn && (o._spines || []).some(function (q) { return c === q.x - 1 || c === q.x; });
      if (sp) flip = (r & 1) === 1;
      else if (inn) flip = cellRand(seed, r, c) < 0.5;
      else if (tl && br) flip = false;
      else if (tr && bl) flip = true;
      else if (tl || br) flip = true;
      else if (tr || bl) flip = false;
      else {
        var cc = o.anchor === 'right' ? cols - 1 - c : c, rr = o.anchorY === 'bottom' ? rows - 1 - r : r;
        flip = cellRand(seed, rr, cc) < 0.5;
      }
      var x = c * s, y = r * s, m = s / 2;
      var T = [x + m, y], B = [x + m, y + s], L = [x, y + m], R = [x + s, y + m];
      /* on the spine, the arcs that make up the squiggle are flagged sp */
      var left = sp && (o._spines || []).some(function (q) { return c === q.x - 1; });
      var tid = r * cols + c;
      if (flip) { arcs.push({ a: T, b: L, ce: [c, r], inn: inn, sp: sp && !left, t: tid }); arcs.push({ a: B, b: R, ce: [c + 1, r + 1], inn: inn, sp: sp && left, t: tid }); }
      else { arcs.push({ a: T, b: R, ce: [c + 1, r], inn: inn, sp: sp && left, t: tid }); arcs.push({ a: B, b: L, ce: [c, r + 1], inn: inn, sp: sp && !left, t: tid }); }
    }
    var rad = s / 2, quiet = '', soft = '', spine = '', goldArcs = [];
    function sweep(a, b, ce) { var cx = ce[0] * s, cy = ce[1] * s;
      return ((a[0] - cx) * (b[1] - cy) - (a[1] - cy) * (b[0] - cx)) > 0 ? 1 : 0; }
    /* A gold line is every line that passes round a gold corner. Lines are found by joining arcs
       that share an end point; holes inside a shape stay navy because they never touch a gold corner. */
    var par = {}, pk = function (p) { return Math.round(p[0] * 2) + ',' + Math.round(p[1] * 2); };
    function find(a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; }
    arcs.forEach(function (k) { var a = pk(k.a), b = pk(k.b); if (par[a] == null) par[a] = a; if (par[b] == null) par[b] = b; par[find(a)] = find(b); });
    var goldRoot = {}, softRoot = {};
    arcs.forEach(function (k) { if (inG(k.ce[0], k.ce[1]) && !k.inn) goldRoot[find(pk(k.a))] = 1; if (k.inn) softRoot[find(pk(k.a))] = 1; });
    /* motion: a tile is free to turn when neither of its arcs belongs to a gold or pale-gold line */
    var busy = {}, moving = {};
    if (o.motion) arcs.forEach(function (k) { var rt = find(pk(k.a)); if (goldRoot[rt] || softRoot[rt] || k.sp || k.inn) busy[k.t] = 1; });
    arcs.forEach(function (k) {
      if (goldRoot[find(pk(k.a))]) { goldArcs.push(k); return; }
      var seg = 'M' + f1(k.a[0]) + ' ' + f1(k.a[1]) + 'A' + rad + ' ' + rad + ' 0 0 ' + sweep(k.a, k.b, k.ce) + ' ' + f1(k.b[0]) + ' ' + f1(k.b[1]);
      if (o.motion && !busy[k.t]) { moving[k.t] = (moving[k.t] || '') + seg; return; }
      if (k.sp) spine += seg; else if (softRoot[find(pk(k.a))]) soft += seg; else quiet += seg;
    });
    var tiles = Object.keys(moving).map(function (t) { var c = t % cols, r = (t - c) / cols;
      return '<path class="m-t" d="' + moving[t] + '" style="transform-origin:' + f1((c + 0.5) * s) + 'px ' + f1((r + 0.5) * s) + 'px;transition:transform .7s cubic-bezier(.4,0,.2,1)"/>'; }).join('');

    /* Trace gold arcs end to end into continuous lines, so each can be drawn in one stroke. */
    var key = function (p) { return Math.round(p[0] * 2) + ',' + Math.round(p[1] * 2); };
    var at = {};
    goldArcs.forEach(function (k, i) { [k.a, k.b].forEach(function (p) { (at[key(p)] = at[key(p)] || []).push(i); }); });
    var used = [], lines = [];
    for (var i0 = 0; i0 < goldArcs.length; i0++) {
      if (used[i0]) continue;
      /* start from an open end if this line has one */
      var start = i0, startPt = goldArcs[i0].a;
      var walk = function (i, from) { var seen = {}, cur = i, pt = from;
        while (true) { seen[cur] = 1; var k = goldArcs[cur], nxt = key(k.a) === key(pt) ? k.b : k.a;
          var cand = (at[key(nxt)] || []).filter(function (j) { return j !== cur && !seen[j]; });
          if (!cand.length) return { i: cur, end: nxt }; cur = cand[0]; pt = nxt; } };
      var e = walk(i0, goldArcs[i0].a);
      if ((at[key(e.end)] || []).length === 1) { start = e.i; startPt = e.end; }
      var d = 'M' + f1(startPt[0]) + ' ' + f1(startPt[1]), cur = start, pt = startPt, closed = false;
      while (cur != null && !used[cur]) {
        used[cur] = 1;
        var k = goldArcs[cur], fwd = key(k.a) === key(pt), to = fwd ? k.b : k.a;
        d += 'A' + rad + ' ' + rad + ' 0 0 ' + sweep(pt, to, k.ce) + ' ' + f1(to[0]) + ' ' + f1(to[1]);
        var nx = (at[key(to)] || []).filter(function (j) { return j !== cur; });
        pt = to; cur = nx.length ? nx[0] : null;
        if (cur != null && used[cur]) closed = true;
      }
      lines.push({ d: closed ? d + 'Z' : d, n: (d.match(/A/g) || []).length });
    }
    var gid = 'jg' + (++uid), sw = f1(s * (o.thick || 0.13));
    /* The longest gold line is the main one (it can draw itself in); the rest are secondary
       (circles), which can pop in once the main line has finished. */
    lines.sort(function (a, b) { return b.n - a.n; });
    var gold = lines.map(function (ln, i) {
      return '<path class="m-gold ' + (i ? 'm-pop" style="--i:' + (i - 1) : 'm-main"') + '" pathLength="1" d="' + ln.d + '" fill="none" stroke="url(#' + gid + ')" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round"/>';
    }).join('');
    return { lines: lines.length, motion: !!tiles, svg: '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + S.gold[0] +
      '"/><stop offset=".55" stop-color="' + S.gold[1] + '"/><stop offset="1" stop-color="' + S.gold[2] + '"/></linearGradient></defs>' +
      '<path d="' + quiet + '" fill="none" stroke="' + S.line + '" stroke-width="' + f1(s * (o.thin || 0.06)) + '" stroke-linecap="round"/>' +
      (tiles ? '<g class="m-tiles" fill="none" stroke="' + S.line + '" stroke-width="' + f1(s * (o.thin || 0.06)) + '" stroke-linecap="round">' + tiles + '</g>' : '') +
      circ.map(function (q) { return q.r.map(function (R) { return '<circle class="m-ring" cx="' + f1(q.x * s) + '" cy="' + f1(q.y * s) + '" r="' + f1(R * s) +
        '" fill="none" stroke="url(#' + gid + ')" stroke-width="' + sw + '"/>'; }).join(''); }).join('') +
      (soft ? '<path d="' + soft + '" fill="none" stroke="' + S.gold[0] + '" stroke-width="' + f1(s * (o.thin || 0.06) * 1.6) + '" stroke-linecap="round"/>' : '') + gold +
      (spine ? '<path d="' + spine + '" fill="none" stroke="url(#' + gid + ')" stroke-width="' + sw + '" stroke-linecap="round"/>' : '') };
  }

  function opts(el, w) {
    var o = {};
    try { o = JSON.parse(el.getAttribute('data-opts') || '{}'); } catch (e) {}
    var nm = el.getAttribute('data-narrow-media');
    var narrow = nm && window.matchMedia ? window.matchMedia(nm).matches : w < 700;
    if (narrow && el.hasAttribute('data-opts-narrow')) {
      try { var n = JSON.parse(el.getAttribute('data-opts-narrow')); for (var k in n) o[k] = n[k]; } catch (e) {}
    }
    o.seed = +el.getAttribute('data-seed') || 1;
    return o;
  }

  /* Optional placement from page elements:
     data-span-from / data-span-to: selectors; the field runs from the bottom of the first to the
       top of the second (data-span-gap px left clear at each end).
     data-span-x: selector whose left and right edges the field takes (data-span-bleed="left" runs it
       out to the host's left edge). */
  function place(el) {
    var host = el.offsetParent; if (!host) return;
    var hb = host.getBoundingClientRect(), gap = +el.getAttribute('data-span-gap') || 0;
    var a = el.getAttribute('data-span-from') && document.querySelector(el.getAttribute('data-span-from'));
    var z = el.getAttribute('data-span-to') && document.querySelector(el.getAttribute('data-span-to'));
    var xr = el.getAttribute('data-span-x') && document.querySelector(el.getAttribute('data-span-x'));
    if (a && z) { var t = a.getBoundingClientRect().bottom - hb.top + gap, b = z.getBoundingClientRect().top - hb.top - gap;
      el.style.top = Math.round(t) + 'px'; el.style.height = Math.max(0, Math.round(b - t)) + 'px'; }
    if (xr) { var r = xr.getBoundingClientRect(), l = r.left - hb.left;
      /* data-span-bleed="left": run out to the host's left edge instead of stopping at the column */
      if (el.getAttribute('data-span-bleed') === 'left') { el.style.left = '0px'; el.style.width = Math.round(r.right - hb.left) + 'px'; }
      else { el.style.left = Math.round(l) + 'px'; el.style.width = Math.round(r.width) + 'px'; } }
  }

  function render(el) {
    place(el);
    var o0 = opts(el, el.clientWidth);
    if (o0.fit && o0.rows) { var ft = el.clientWidth / Math.max(1, Math.round(el.clientWidth / (o0.tile || 40))); el.style.height = Math.round(ft * o0.rows) + 'px'; }
    var w = Math.round(el.clientWidth), h = Math.round(el.clientHeight);
    if (!w || !h || (el._w === w && el._h === h)) return;
    el._w = w; el._h = h;
    var out = junctions(w, h, SURF[el.getAttribute('data-surface') || 'white'], opts(el, w));
    el.innerHTML = '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true" focusable="false">' + out.svg + '</svg>';
    if (out.motion && !reduce) spin(el);
    var mode = el.getAttribute('data-draw');
    if (mode && !el._drawn && !reduce && (out.lines === 1 || el.hasAttribute('data-pop'))) {
      if (mode === 'scroll' && 'IntersectionObserver' in window) {
        el.classList.add('jx--await');
        if (!el._io) {
          el._io = new IntersectionObserver(function (es) {
            es.forEach(function (en) { if (en.isIntersecting) { el._io.disconnect(); draw(el); } });
          }, { threshold: 0.45 });
          el._io.observe(el);
        }
      } else draw(el);
    }
  }
  /* Turn a couple of free tiles a quarter at a time while the field is on screen. */
  function spin(el) {
    if (el._spin) clearInterval(el._spin);
    if (!el._vis && 'IntersectionObserver' in window) {
      el._vis = { on: true };
      new IntersectionObserver(function (es) { el._vis.on = es[0].isIntersecting; }).observe(el);
    }
    var ts = el.querySelectorAll('.m-t');
    el._spin = setInterval(function () {
      if (document.hidden || (el._vis && !el._vis.on) || !ts.length) return;
      for (var i = 0; i < 2; i++) {
        var t = ts[Math.floor(Math.random() * ts.length)], a = (+t.getAttribute('data-a') || 0) + 90;
        t.setAttribute('data-a', a); t.style.transform = 'rotate(' + a + 'deg)';
      }
    }, 650);
  }
  function draw(el) {
    el._drawn = true; el.classList.remove('jx--await'); el.classList.add('jx--draw');
    setTimeout(function () { el.classList.remove('jx--draw'); }, 4400);
  }

  var els = [].slice.call(document.querySelectorAll('[data-motif="junctions"]'));
  els.forEach(render);
  /* Spanned fields depend on other elements' positions: re-place them after fonts load and on resize. */
  var spanned = els.filter(function (el) { return el.hasAttribute('data-span-to') || el.hasAttribute('data-span-x'); });
  function replace() { spanned.forEach(render); }
  if (spanned.length) {
    window.addEventListener('resize', replace);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(replace);
    window.addEventListener('load', replace);
  }
  if ('ResizeObserver' in window) {
    var ro = new ResizeObserver(function (en) { en.forEach(function (e) { render(e.target); }); });
    els.forEach(function (el) { ro.observe(el); });
  }
})();
