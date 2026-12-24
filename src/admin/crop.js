/* The Health & Wealth Collective: crop and adjust window for the dashboard (Built by Yoma).
   HWC_CROP.open(blob, options) shows the photo in a frame she can drag, zoom, straighten, turn and reshape.
   It gives back { canvas, view }, or null if she cancels. photos.js turns the canvas into a file and saves it.
   A view is every choice she made, so the same photo can be opened again where she left off. */
(function () {
  // Shapes anyone can pick. Wide, Square and Tall match the event page's cropped photo layouts.
  var SHAPES = [["original", "Original"], ["square", "Square", 1], ["tall", "Tall", 4 / 5], ["wide", "Wide", 16 / 9], ["custom", "Custom"]];
  // The exact frames the website uses. A field in config.yml names one with `crop:`. Keep in step with site.css.
  var SPOTS = {
    founder: { ratio: 3 / 4, mask: "arch", note: "The About page shows this photo in an arch." },
    "ad-page": { ratio: 3 / 4.4, mask: "arch", note: "Ad pages show this photo in an arch. Phones trim a little more off the top and bottom." },
    album: { ratio: 4 / 3, mask: "arch", note: "The Gallery page shows this photo in an arch." },
    circle: { ratio: 1, mask: "circle", note: "The website shows this photo in a circle." },
    banner: { ratio: 2, note: "The page shows this photo as a wide banner." },
    post: { ratio: 16 / 9, note: "The post shows this photo wide. Its small card trims the sides a little." },
    card: { ratio: 4 / 3, note: "The website shows this photo a little wider than it is tall." },
  };
  var FILLS = [["White", "#FFFFFF"], ["Cream", "#F4ECDF"], ["Olive", "#4F5634"], ["Black", "#000000"]];
  var MAX_ZOOM = 6, PAD = 22, SMALL = 500;

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) { if (k === "text") e.textContent = attrs[k]; else if (k in e && k !== "list") e[k] = attrs[k]; else e.setAttribute(k, attrs[k]); }
    e.append.apply(e, kids || []);
    return e;
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  async function open(blob, opts) {
    opts = opts || {};
    var url = URL.createObjectURL(blob), img = new Image();
    img.src = url; img.alt = ""; img.draggable = false;
    try { await img.decode(); } catch (err) { URL.revokeObjectURL(url); throw err; }
    try { return await edit(img, opts); } finally { URL.revokeObjectURL(url); }
  }

  function edit(img, opts) {
    var iw = img.naturalWidth, ih = img.naturalHeight, spot = SPOTS[opts.spot];
    // ux, uy: the middle of the frame, in photo pixels from the middle of the photo.
    // zoom: 1 just fills the frame; less than 1 leaves empty space around the photo.
    function fresh() { return { shape: spot ? "spot" : "original", ratio: spot ? spot.ratio : iw / ih, zoom: 1, turns: 0, tilt: 0, flip: 1, ux: 0, uy: 0, fill: FILLS[0][1] }; }
    var v = Object.assign(fresh(), opts.view), started = JSON.stringify(v), drag = null, fingers = new Map();

    // ---------- the window ----------
    var under = el("div", { className: "hwc-cr-under" }), mask = el("i"), frame = el("div", { className: "hwc-cr-frame" }, [el("div", { className: "hwc-cr-mask" }, [mask])]);
    ["nw", "n", "ne", "e", "se", "s", "sw", "w"].forEach(function (k) { frame.append(el("b", { className: "hwc-cr-h", "data-h": k })); });
    var small = el("p", { className: "hwc-cr-small", text: "This part of the photo is small, so it may look blurry on the website." });
    var stage = el("div", { className: "hwc-cr-stage", tabIndex: 0, role: "group", "aria-label": "Photo. Use the arrow keys to move it, and plus or minus to zoom." }, [under, img, frame, small]);
    var shapes = (spot ? [["spot", "Best fit", spot.ratio]] : []).concat(SHAPES).map(function (s) {
      var b = el("button", { type: "button", text: s[1] });
      b.addEventListener("click", function () { v.shape = s[0]; if (s[0] !== "custom") { v.ratio = s[2] || natural(); v.zoom = 1; } draw(); });
      return { key: s[0], b: b };
    });
    var zoom = el("input", { type: "range", min: 0, max: 1000, "aria-label": "Zoom" }), tilt = el("input", { type: "range", min: -45, max: 45, step: 0.5, "aria-label": "Straighten" }), deg = el("output");
    function btn(text, fn, cls) { var b = el("button", { type: "button", text: text, className: cls || "" }); b.addEventListener("click", fn); return b; }
    var fills = FILLS.map(function (f) {
      var b = el("button", { type: "button", title: f[0], "aria-label": f[0] }); b.style.background = f[1];
      b.addEventListener("click", function () { v.fill = f[1]; draw(); }); return { c: f[1], b: b };
    });
    var fillRow = el("div", { className: "hwc-cr-fills" }, [el("span", { text: "Color behind the photo" })].concat(fills.map(function (f) { return f.b; })));
    var use = btn("Use photo", null, "is-main"), cancel = btn("Cancel", function () { box.close(); });
    var box = el("dialog", { className: "hwc-cr", "aria-label": "Crop and adjust photo" }, [
      el("header", {}, [el("h2", { text: "Crop and adjust" }), el("p", { text: (spot ? spot.note + " " : "") + "Drag the photo to move it, or drag the frame's edges to crop." })]),
      stage,
      el("div", { className: "hwc-cr-tools" }, [
        el("div", { className: "hwc-cr-chips", role: "group", "aria-label": "Shape" }, shapes.map(function (s) { return s.b; })),
        el("label", {}, [el("span", { text: "Zoom" }), zoom, el("output")]),
        el("label", {}, [el("span", { text: "Straighten" }), tilt, deg]),
        el("div", { className: "hwc-cr-acts" }, [
          btn("Rotate", function () { v.turns = (v.turns + 1) % 4; if (v.shape === "original" || v.shape === "custom") v.ratio = 1 / v.ratio; draw(); }),
          btn("Flip", function () { v.flip = -v.flip; v.turns = (4 - v.turns) % 4; v.tilt = -v.tilt; v.ux = -v.ux; draw(); }),
          btn("Fill frame", function () { v.zoom = 1; v.ux = v.uy = 0; draw(); }),
          btn("Show whole photo", function () { v.zoom = geo().least; v.ux = v.uy = 0; draw(); }),
          btn("Start over", function () { v = fresh(); draw(); })]),
        fillRow]),
      el("footer", {}, [cancel, use])]);

    // ---------- the math ----------
    function natural() { return v.turns % 2 ? ih / iw : iw / ih; }
    function fit(ratio) {
      var W = stage.clientWidth, H = stage.clientHeight, w = Math.max(40, Math.min(W - 2 * PAD, (H - 2 * PAD) * ratio)), h = w / ratio;
      return { x: (W - w) / 2, y: (H - h) / 2, w: w, h: h };
    }
    function geo() {
      var f = drag || fit(v.ratio), a = (v.turns * 90 + v.tilt) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), C = Math.abs(c), S = Math.abs(s);
      var ex = (f.w * C + f.h * S) / 2, ey = (f.w * S + f.h * C) / 2; // how far the frame reaches along the photo's own sides
      var cover = Math.max(2 * ex / iw, 2 * ey / ih), whole = Math.min(f.w / (iw * C + ih * S), f.h / (iw * S + ih * C));
      return { f: f, a: a, c: c, s: s, ex: ex, ey: ey, cover: cover, least: Math.min(1, whole / cover), k: cover * v.zoom };
    }
    function toPhoto(g, x, y) { return [(x * g.c + y * g.s) / g.k, (-x * g.s + y * g.c) / g.k]; }
    function room(g) { return [iw / 2 - g.ex / g.k, ih / 2 - g.ey / g.k]; } // negative: empty space on that side
    function gaps(g) { var r = room(g), t = 0.5 / g.k; return Math.abs(v.ux) > r[0] + t || Math.abs(v.uy) > r[1] + t; }
    function outSize(g) { var w = g.f.w / g.k, h = g.f.h / g.k, d = Math.min(1, (opts.maxEdge || 1800) / Math.max(w, h)); return [Math.max(1, Math.round(w * d)), Math.max(1, Math.round(h * d))]; }

    function draw() {
      if (!drag) { v.zoom = clamp(v.zoom, geo().least, MAX_ZOOM); }
      var g = geo(), f = g.f;
      if (!drag) { var r = room(g).map(Math.abs); v.ux = clamp(v.ux, -r[0], r[0]); v.uy = clamp(v.uy, -r[1], r[1]); }
      var mx = f.x + f.w / 2 - (v.ux * g.c - v.uy * g.s) * g.k, my = f.y + f.h / 2 - (v.ux * g.s + v.uy * g.c) * g.k;
      img.style.width = iw * g.k + "px"; img.style.height = ih * g.k + "px";
      img.style.transform = "translate(" + (mx - iw * g.k / 2) + "px," + (my - ih * g.k / 2) + "px) rotate(" + g.a + "rad) scaleX(" + v.flip + ")";
      [frame, under].forEach(function (e) { e.style.left = f.x + "px"; e.style.top = f.y + "px"; e.style.width = f.w + "px"; e.style.height = f.h + "px"; });
      under.style.background = v.fill;
      mask.className = v.shape === "spot" && spot.mask ? "is-" + spot.mask : "";
      shapes.forEach(function (s) { s.b.setAttribute("aria-pressed", s.key === v.shape); });
      fills.forEach(function (x) { x.b.setAttribute("aria-pressed", x.c === v.fill); });
      zoom.value = 1000 * Math.log(v.zoom / g.least) / Math.log(MAX_ZOOM / g.least);
      tilt.value = v.tilt; deg.textContent = v.tilt + "°";
      fillRow.style.visibility = gaps(g) ? "" : "hidden";
      var o = outSize(g); small.style.visibility = Math.min(Math.max(o[0], o[1]), Math.max(iw, ih) * 0.95) < SMALL && Math.max(iw, ih) > SMALL ? "" : "hidden";
    }
    function pan(dx, dy) { var p = toPhoto(geo(), dx, dy); v.ux -= p[0]; v.uy -= p[1]; }
    function zoomAt(x, y, by) { // keeps whatever is under the finger or pointer where it is
      var g = geo(), px = x - g.f.x - g.f.w / 2, py = y - g.f.y - g.f.h / 2, a = toPhoto(g, px, py);
      v.zoom = clamp(v.zoom * by, g.least, MAX_ZOOM);
      var b = toPhoto(geo(), px, py); v.ux += a[0] - b[0]; v.uy += a[1] - b[1];
    }

    // ---------- fingers, mouse and keys ----------
    function at(e) { var r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    var grip = null;
    function pull(p) { // dragging an edge or corner: the photo stays still and the frame changes
      var f = Object.assign({}, grip.f), dx = p[0] - grip.p[0], dy = p[1] - grip.p[1], W = stage.clientWidth, H = stage.clientHeight, g0 = grip.g;
      var l = f.x, t = f.y, r = f.x + f.w, b = f.y + f.h;
      if (/w/.test(grip.k)) l = clamp(l + dx, 4, r - 48); if (/e/.test(grip.k)) r = clamp(r + dx, l + 48, W - 4);
      if (/n/.test(grip.k)) t = clamp(t + dy, 4, b - 48); if (/s/.test(grip.k)) b = clamp(b + dy, t + 48, H - 4);
      var last = [drag, v.zoom, v.ux, v.uy];
      drag = { x: l, y: t, w: r - l, h: b - t };
      var mx = l + drag.w / 2 - f.x - f.w / 2, my = t + drag.h / 2 - f.y - f.h / 2, move = toPhoto(g0, mx, my);
      v.zoom = g0.k / geo().cover; v.ux = grip.ux + move[0]; v.uy = grip.uy + move[1];
      // A frame with no empty space in it can't be pulled past the edge of the photo
      if (!grip.gaps && gaps(geo())) { drag = last[0]; v.zoom = last[1]; v.ux = last[2]; v.uy = last[3]; }
      v.shape = "custom"; v.ratio = drag.w / drag.h;
    }
    stage.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      e.preventDefault(); stage.focus({ preventScroll: true });
      if (grip) return;
      stage.setPointerCapture(e.pointerId); stage.classList.add("is-moving");
      var k = e.target.getAttribute && e.target.getAttribute("data-h");
      if (k && !fingers.size) { var g = geo(); drag = g.f; grip = { id: e.pointerId, k: k, p: at(e), f: g.f, g: g, ux: v.ux, uy: v.uy, gaps: gaps(g) }; }
      else fingers.set(e.pointerId, at(e));
    });
    stage.addEventListener("pointermove", function (e) {
      if (grip && grip.id === e.pointerId) { pull(at(e)); return draw(); }
      var was = fingers.get(e.pointerId); if (!was) return;
      var now = at(e), other = null;
      fingers.forEach(function (p, id) { if (id !== e.pointerId) other = p; });
      if (other) {
        pan((now[0] - was[0]) / 2, (now[1] - was[1]) / 2);
        zoomAt((now[0] + other[0]) / 2, (now[1] + other[1]) / 2, Math.hypot(now[0] - other[0], now[1] - other[1]) / Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])));
      } else pan(now[0] - was[0], now[1] - was[1]);
      fingers.set(e.pointerId, now); draw();
    });
    function lift(e) {
      if (grip && grip.id === e.pointerId) { grip = null; drag = null; }
      fingers.delete(e.pointerId);
      if (!grip && !fingers.size) stage.classList.remove("is-moving");
      draw();
    }
    stage.addEventListener("pointerup", lift); stage.addEventListener("pointercancel", lift);
    stage.addEventListener("wheel", function (e) { e.preventDefault(); if (grip) return; var p = at(e); zoomAt(p[0], p[1], Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); draw(); }, { passive: false });
    stage.addEventListener("keydown", function (e) {
      var d = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key], z = { "+": 1.08, "=": 1.08, "-": 1 / 1.08 }[e.key];
      if (!d && !z) return;
      e.preventDefault(); if (d) pan(d[0], d[1]); else v.zoom *= z; draw();
    });
    zoom.addEventListener("input", function () { var m = geo().least; v.zoom = m * Math.pow(MAX_ZOOM / m, zoom.value / 1000); draw(); });
    tilt.addEventListener("input", function () { v.tilt = Number(tilt.value); draw(); });

    function render() {
      var g = geo(), o = outSize(g), canvas = document.createElement("canvas"), x, d = o[0] / g.f.w;
      canvas.width = o[0]; canvas.height = o[1]; x = canvas.getContext("2d"); x.imageSmoothingQuality = "high";
      if (gaps(g)) { x.fillStyle = v.fill; x.fillRect(0, 0, o[0], o[1]); }
      x.translate(o[0] / 2, o[1] / 2); x.scale(d * g.k, o[1] / g.f.h * g.k); x.rotate(g.a); x.translate(-v.ux, -v.uy); x.scale(v.flip, 1);
      x.drawImage(img, -iw / 2, -ih / 2);
      return canvas;
    }

    return new Promise(function (done) {
      var result = null;
      use.addEventListener("click", function () {
        // Nothing changed on a photo that's already saved: leave the file alone instead of saving it again
        var same = opts.saved && JSON.stringify(v) === started && (opts.view || (v.shape === "original") || Math.abs(v.ratio / natural() - 1) < 0.01);
        result = same ? null : { canvas: render(), view: Object.assign({}, v) };
        box.close();
      });
      // Keep Decap's own shortcuts and drag handlers out of this window
      ["keydown", "keyup", "keypress"].forEach(function (n) { box.addEventListener(n, function (e) { e.stopPropagation(); }); });
      var size = new ResizeObserver(function () { grip = drag = null; draw(); });
      // On a phone, Decap's page is wider than the screen and can sit scrolled sideways, so cover the part she can see
      var view = window.visualViewport, phone = window.matchMedia("(max-width: 600px)");
      function place() {
        var on = view && phone.matches;
        box.style.margin = on ? 0 : "";
        [["left", "offsetLeft"], ["top", "offsetTop"], ["width", "width"], ["height", "height"]].forEach(function (k) { box.style[k[0]] = on ? view[k[1]] + "px" : ""; });
      }
      if (view) { view.addEventListener("resize", place); view.addEventListener("scroll", place); }
      box.addEventListener("close", function () { if (view) { view.removeEventListener("resize", place); view.removeEventListener("scroll", place); } size.disconnect(); box.remove(); done(result); });
      document.body.append(box); box.showModal(); place(); draw(); size.observe(stage); use.focus();
    });
  }

  window.HWC_CROP = { open: open };
})();
