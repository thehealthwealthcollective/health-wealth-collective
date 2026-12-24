/* The Health & Wealth Collective: photo fields for the dashboard (Built by Yoma).
   Every photo is made web-sized in the browser, can be cropped and adjusted (crop.js), and is saved with the
   entry when she clicks Publish (one publish, one commit). Two fields:
   - `widget: image` replaces Decap's own one-photo field everywhere, including photos inside written text.
     Add `crop:` with a name from SPOTS in crop.js to open it in the frame the website uses. Saves the photo's path.
   - `widget: photos` takes many at once (Gallery albums, the photo grid on Pages). Saves [{ image, caption }]. */
(function () {
  if (!window.CMS) return;
  var h = window.h;

  var MAX_AT_ONCE = 100;       // photos per pick; she can pick again for more
  var MAX_EDGE = 1800;         // pixels on the long side, sharp on any screen
  var QUALITY = 0.82;
  var MAX_GIF = 2 * 1024 * 1024;

  function plural(n) { return n + (n === 1 ? " photo" : " photos"); }
  function isPhoto(f) { return /^image\/(?!svg)/.test(f.type) || /\.(jpe?g|png|webp|gif|avif|hei[cf])$/i.test(f.name); }

  // A name nobody has used, so two phones' "IMG_0001.jpg" never replace each other.
  function uniqueName(name, ext) {
    var base = name.replace(/\.[^.]*$/, "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "") || "photo";
    return base + "-" + crypto.randomUUID().slice(0, 8) + "." + ext;
  }

  function hasTransparency(canvas) {
    var c = document.createElement("canvas"); c.width = c.height = 64;
    var x = c.getContext("2d"); x.drawImage(canvas, 0, 0, 64, 64);
    var px = x.getImageData(0, 0, 64, 64).data;
    for (var i = 3; i < px.length; i += 4) if (px[i] < 250) return true;
    return false;
  }

  async function toFile(canvas, name, mayBeClear) {
    var png = mayBeClear && hasTransparency(canvas);
    var blob = await new Promise(function (ok) { canvas.toBlob(ok, png ? "image/png" : "image/jpeg", QUALITY); });
    canvas.width = canvas.height = 0;
    if (!blob) throw new Error("Could not be read");
    return new File([blob], uniqueName(name, png ? "png" : "jpg"), { type: blob.type });
  }
  function isGif(f) { return f.type === "image/gif" || /\.gif$/i.test(f.name || f); }
  function mayBeClear(blob) { return !/^image\/(jpe?g|hei[cf])$/.test(blob.type); }

  // Redraws the photo at web size. This turns it the right way up and leaves out the hidden
  // details phones store in a photo, including where it was taken.
  async function webSized(file) {
    if (isGif(file)) {
      if (file.size > MAX_GIF) throw new Error("GIF over 2 MB");
      return new File([file], uniqueName(file.name, "gif"), { type: "image/gif" });
    }
    var url = URL.createObjectURL(file), canvas = document.createElement("canvas");
    try {
      var img = new Image(); img.src = url; await img.decode();
      var scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      var ctx = canvas.getContext("2d"); ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return await toFile(canvas, file.name, mayBeClear(file));
    } finally { URL.revokeObjectURL(url); canvas.width = canvas.height = 0; }
  }

  async function persist(props, file) {
    var saved = await props.onPersistMedia(file, { field: props.field });
    var path = saved && saved.payload && saved.payload.path;
    if (!path) throw new Error("Not saved");
    return ((props.config || {}).public_folder || "/uploads").replace(/\/$/, "") + "/" + path.split("/").pop();
  }

  // ---------- Crop and adjust ----------
  // Until this page is closed, the photo as it was before cropping is remembered here (only in her browser),
  // so she can adjust again from the whole picture. After that, adjusting starts from the saved version.
  var originals = new Map();
  async function cropped(props, source, saved) {
    var out = await window.HWC_CROP.open(source.blob, { spot: props.field.get("crop"), view: source.view, saved: saved, maxEdge: MAX_EDGE });
    if (!out) return null;
    var path = await persist(props, await toFile(out.canvas, source.name, mayBeClear(source.blob)));
    originals.set(path, { blob: source.blob, name: source.name, view: out.view });
    return path;
  }
  // Opens a photo that's already in the field. Gives back the new photo's path, or null if nothing changed.
  async function adjust(props, path) {
    var source = originals.get(path);
    if (!source) {
      var asset = props.getAsset(path, props.field), res = await fetch(asset.toString()), blob = res.ok && await res.blob();
      if (!blob || !/^image\//.test(blob.type) || (asset.path === "empty.svg")) throw new Error("Not loaded");
      source = { blob: blob, name: path.split("/").pop().replace(/-[0-9a-f]{8}(?=\.[^.]*$)/, "") };
    }
    return cropped(props, source, true);
  }
  var CANT_OPEN = "This photo couldn't be opened. Wait a moment and try again, or upload it again.";

  // Keeps what she types while the rest of the editor catches up.
  var Caption = createClass({
    getInitialState: function () { return { text: this.props.value }; },
    componentDidUpdate: function (prev) {
      if (prev.value !== this.props.value && this.props.value !== this.state.text) this.setState({ text: this.props.value });
    },
    render: function () {
      var me = this;
      return h("input", { type: "text", className: "hwc-ph-cap", placeholder: "Caption (optional)", "aria-label": "Caption for photo " + this.props.n, value: this.state.text,
        onChange: function (e) { me.setState({ text: e.target.value }); me.props.onText(e.target.value); } });
    },
  });

  var PhotosControl = createClass({
    getInitialState: function () { return { total: 0, done: 0, skipped: [], note: "", over: false, drag: -1 }; },
    componentDidMount: function () { this.mounted = true; },
    componentWillUnmount: function () { this.mounted = false; },
    shouldComponentUpdate: function () { return true; },
    componentDidUpdate: function (prev) {
      // A photo chosen from "Already uploaded"
      var id = this.props.forID, path = this.props.mediaPaths.get(id);
      if (path && path !== prev.mediaPaths.get(id)) {
        this.append([].concat(path.toJS ? path.toJS() : path));
        this.props.onRemoveInsertedMedia(id);
      }
    },
    // Decap calls this on Publish
    isValid: function () {
      return this.state.total ? { error: { type: "CUSTOM", message: "Photos are still being added. Try again in a moment." } } : true;
    },

    // Always a copy, so what's already saved in the editor is never changed in place
    list: function () { var v = this.props.value; return ((v && v.toJS ? v.toJS() : v) || []).map(function (p) { return Object.assign({}, p); }); },
    save: function (list) { this.props.onChange(list); },
    append: function (paths) { this.save(this.list().concat(paths.map(function (p) { return { image: p, caption: "" }; }))); },
    setCaption: function (i, text) { var l = this.list(); l[i].caption = text; this.save(l); },
    remove: function (i) { var l = this.list(); l.splice(i, 1); this.save(l); },
    move: function (from, to) {
      var l = this.list(); if (from < 0 || to < 0 || to >= l.length || from === to) return;
      l.splice(to, 0, l.splice(from, 1)[0]); this.save(l);
    },

    add: async function (files) {
      files = Array.from(files); if (!files.length || this.state.total) return;
      var photos = files.filter(isPhoto), skipped = files.filter(function (f) { return !isPhoto(f); }).map(function (f) { return f.name + " (not a photo)"; });
      var extra = photos.length - MAX_AT_ONCE, paths = [];
      photos = photos.slice(0, MAX_AT_ONCE);
      this.setState({ total: photos.length, done: 0, skipped: [], note: "" });
      for (var i = 0; i < photos.length; i++) {
        try {
          var small = await webSized(photos[i]);
          if (!this.mounted) return;
          var path = await persist(this.props, small);
          originals.set(path, { blob: photos[i], name: photos[i].name });
          paths.push(path);
        } catch (err) {
          console.error(photos[i].name, err);
          skipped.push(photos[i].name);
        }
        if (!this.mounted) return;
        this.setState({ done: i + 1 });
      }
      this.setState({ total: 0, done: 0, skipped: skipped,
        note: (paths.length ? plural(paths.length) + " added. Click Publish when you're ready." : "") +
          (extra > 0 ? " That was more than " + MAX_AT_ONCE + " at once, so the last " + extra + " were left out. Publish these, then add the rest." : "") });
      this.props.clearFieldErrors(this.props.forID);
      if (paths.length) this.append(paths);
    },

    adjust: async function (i) {
      var path = this.list()[i].image, next = null;
      this.setState({ note: "" });
      try { next = await adjust(this.props, path); }
      catch (err) { console.error(err); if (this.mounted) this.setState({ note: CANT_OPEN }); }
      if (!next || !this.mounted) return;
      var l = this.list(); if (!l[i] || l[i].image !== path) return;
      l[i].image = next; this.save(l);
    },

    onDrop: function (e) {
      if (!e.dataTransfer.types || Array.from(e.dataTransfer.types).indexOf("Files") < 0) return;
      e.preventDefault(); this.setState({ over: false }); this.add(e.dataTransfer.files);
    },
    tile: function (p, i, all) {
      var me = this, n = i + 1, asset = p.image ? this.props.getAsset(p.image, this.props.field) : "";
      var btn = function (label, text, to, off) { return h("button", { type: "button", "aria-label": label + " " + n, title: label, disabled: off, onClick: to }, text); };
      // Two entries can point at the same file, so the key also counts repeats
      var key = p.image + "#" + all.slice(0, i).filter(function (q) { return q.image === p.image; }).length;
      return h("li", { key: key, className: "hwc-ph-tile" + (this.state.drag === i ? " is-moving" : ""), draggable: true,
          onDragStart: function (e) { if (e.target.tagName === "INPUT") return; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); me.setState({ drag: i }); },
          onDragOver: function (e) { if (me.state.drag >= 0) e.preventDefault(); },
          onDrop: function (e) { if (me.state.drag < 0) return; e.preventDefault(); e.stopPropagation(); me.move(me.state.drag, i); me.setState({ drag: -1 }); },
          onDragEnd: function () { me.setState({ drag: -1 }); } },
        h("div", { className: "hwc-ph-pic" }, h("img", { src: asset ? asset.toString() : "", alt: p.caption || "Photo " + n, loading: "lazy", draggable: false }), h("span", null, n)),
        h("div", { className: "hwc-ph-tools" },
          btn("Move earlier: photo", "←", function () { me.move(i, i - 1); }, i === 0),
          btn("Move later: photo", "→", function () { me.move(i, i + 1); }, i === all.length - 1),
          isGif(p.image || "") ? null : btn("Adjust photo", "Adjust", function () { me.adjust(i); }),
          btn("Remove photo", "Remove", function () { me.remove(i); })),
        h(Caption, { n: n, value: p.caption || "", onText: function (t) { me.setCaption(i, t); } }));
    },
    render: function () {
      var me = this, s = this.state, list = this.list(), busy = s.total > 0;
      return h("div", { id: this.props.forID, className: this.props.classNameWrapper + " hwc-ph" + (s.over ? " is-over" : ""),
          onDragOver: function (e) { if (s.drag < 0 && Array.from(e.dataTransfer.types || []).indexOf("Files") >= 0) { e.preventDefault(); if (!s.over) me.setState({ over: true }); } },
          onDragLeave: function (e) { if (!e.currentTarget.contains(e.relatedTarget)) me.setState({ over: false }); },
          onDrop: this.onDrop },
        h("div", { className: "hwc-ph-drop" },
          h("input", { ref: function (el) { me.input = el; }, type: "file", multiple: true, accept: "image/*,.heic,.heif", hidden: true,
            onChange: function (e) { var f = Array.from(e.target.files); e.target.value = ""; me.add(f); } }),
          h("button", { type: "button", className: "hwc-ph-add", disabled: busy, onClick: function () { me.input.click(); } }, "Add photos"),
          h("p", null, "Choose as many as you like, up to " + MAX_AT_ONCE + " at a time, or drag them here."),
          h("button", { type: "button", className: "hwc-ph-link", disabled: busy, onClick: function () { me.props.onOpenMediaLibrary({ controlID: me.props.forID, forImage: true, field: me.props.field }); } }, "Use one that's already uploaded")),
        h("div", { role: "status" },
          busy ? h("div", { className: "hwc-ph-busy" }, h("progress", { max: s.total, value: s.done }), "Getting " + plural(s.total) + " ready: " + s.done + " done") : null,
          s.note ? h("p", { className: "hwc-ph-note" }, s.note) : null,
          s.skipped.length ? h("p", { className: "hwc-ph-bad" }, "Couldn't add " + s.skipped.join(", ") + ". Save " + (s.skipped.length === 1 ? "it" : "them") + " as JPG or PNG and try again.") : null),
        list.length ? h("p", { className: "hwc-ph-count" }, plural(list.length) + (list.length > 1 ? " · drag to change the order" : "")) : null,
        list.length ? h("ol", { className: "hwc-ph-grid" }, list.map(this.tile)) : null);
    },
  });
  CMS.registerWidget("photos", PhotosControl);

  // ---------- One photo ----------
  var PhotoControl = createClass({
    getInitialState: function () { return { busy: false, note: "", over: false }; },
    componentDidMount: function () { this.mounted = true; },
    componentWillUnmount: function () { this.mounted = false; },
    shouldComponentUpdate: function () { return true; },
    componentDidUpdate: function (prev) {
      // A photo chosen from "Already uploaded"
      var id = this.props.forID, path = this.props.mediaPaths.get(id);
      if (path && path !== prev.mediaPaths.get(id)) {
        this.props.onChange([].concat(path.toJS ? path.toJS() : path)[0]);
        this.props.onRemoveInsertedMedia(id);
      }
    },
    isValid: function () {
      return this.state.busy ? { error: { type: "CUSTOM", message: "The photo is still being added. Try again in a moment." } } : true;
    },
    run: async function (work, problem) {
      if (this.state.busy) return;
      this.setState({ busy: true, note: "" });
      var path = null, note = "";
      try { path = await work(); } catch (err) { console.error(err); note = problem; }
      if (!this.mounted) return;
      this.setState({ busy: false, note: note });
      if (path) { this.props.clearFieldErrors(this.props.forID); this.props.onChange(path); }
    },
    add: function (files) {
      var me = this, file = files[0]; if (!file) return;
      var problem = "Couldn't add " + file.name + ". " + (isGif(file) ? "Moving pictures can be up to 2 MB." : "Save it as JPG or PNG and try again.");
      this.run(async function () {
        if (!isPhoto(file)) throw new Error("Not a photo");
        if (isGif(file)) return persist(me.props, await webSized(file)); // cropping would stop it moving
        return cropped(me.props, { blob: file, name: file.name }, false);
      }, problem);
    },
    render: function () {
      var me = this, p = this.props, s = this.state, value = p.value || "", asset = value ? p.getAsset(value, p.field) : "";
      var btn = function (text, to, cls) { return h("button", { type: "button", className: cls, disabled: s.busy, onClick: to }, text); };
      var pick = function () { me.input.click(); };
      var library = btn("Use one that's already uploaded", function () { p.onOpenMediaLibrary({ controlID: p.forID, forImage: true, allowMultiple: false, value: value, field: p.field }); }, "hwc-ph-link");
      return h("div", { id: p.forID, className: p.classNameWrapper + " hwc-ph" + (s.over ? " is-over" : ""),
          onDragOver: function (e) { if (Array.from(e.dataTransfer.types || []).indexOf("Files") >= 0) { e.preventDefault(); if (!s.over) me.setState({ over: true }); } },
          onDragLeave: function (e) { if (!e.currentTarget.contains(e.relatedTarget)) me.setState({ over: false }); },
          onDrop: function (e) { if (!e.dataTransfer.files.length) return; e.preventDefault(); e.stopPropagation(); me.setState({ over: false }); me.add(e.dataTransfer.files); } },
        h("input", { ref: function (el) { me.input = el; }, type: "file", accept: "image/*,.heic,.heif", hidden: true,
          onChange: function (e) { var f = Array.from(e.target.files); e.target.value = ""; me.add(f); } }),
        value ? h("div", { className: "hwc-ph-one" },
          h("img", { src: asset ? asset.toString() : "", alt: "The photo in this field" }),
          h("div", null,
            isGif(value) ? null : btn("Crop and adjust", function () { me.run(function () { return adjust(p, value); }, CANT_OPEN); }, "hwc-ph-add"),
            btn("Replace", pick, "hwc-ph-alt"), btn("Remove", function () { p.onChange(""); }, "hwc-ph-alt is-remove"), library))
          : h("div", { className: "hwc-ph-drop" }, btn("Add photo", pick, "hwc-ph-add"), h("p", null, "Any size. You can crop and adjust it before it's added."), library),
        h("div", { role: "status" }, s.note ? h("p", { className: "hwc-ph-bad" }, s.note) : null));
    },
  });
  var decaps = CMS.getWidget("image") || {};
  CMS.registerWidget("image", PhotoControl, decaps.preview, decaps.schema);

  // ---------- Publishing a big set ----------
  // On Publish, Decap sends every new file to GitHub at the same moment and gives each one 60 seconds, so a
  // large set on ordinary wifi fails. This sends a few at a time, stays under GitHub's limit of 80 new files
  // a minute, and tries again when one is turned away. Nothing else the dashboard sends is touched.
  var AT_ONCE = 4, BURST = 30, GAP = 1250, TRIES = 5, SEND_LIMIT = 180000;
  var realFetch = window.fetch.bind(window), waiting = [], active = 0, sent = 0, done = 0, nextAt = 0, pill;
  function sleep(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function isUpload(url, init) { return init && init.method === "POST" && /\/git\/blobs(\?|$)/.test(String(url)); }
  function status() {
    var total = done + active + waiting.length;
    if (!active && !waiting.length) { if (pill) pill.remove(); pill = null; done = 0; return; }
    if (total < 4) return; // an ordinary save
    if (!pill) { pill = document.createElement("div"); pill.className = "hwc-ph-pill"; pill.setAttribute("role", "status"); document.body.append(pill); }
    pill.textContent = "Uploading photos: " + done + " of " + total + ". Keep this page open.";
  }
  async function send(url, init) {
    for (var n = 1; ; n++) {
      // Decap's own 60-second clock started while this file was still in line, so it gets a fresh one
      var stop = new AbortController(), clock = setTimeout(function () { stop.abort(); }, SEND_LIMIT), res = null, wait = 2000 * n;
      try {
        res = await realFetch(url, Object.assign({}, init, { signal: stop.signal }));
        if (res.status !== 403 && res.status !== 429 && res.status < 500) return res;
        wait = Number(res.headers.get("retry-after")) * 1000 || (res.status < 500 ? 60000 : wait);
        if (res.status < 500 && n >= 3) return res;
      } catch (err) { if (n >= TRIES) throw err; }
      finally { clearTimeout(clock); }
      if (n >= TRIES) return res;
      await sleep(Math.min(wait, 90000));
    }
  }
  async function next() {
    if (active >= AT_ONCE || !waiting.length) return;
    var job = waiting.shift(); active++; status();
    if (Date.now() > nextAt + 60000) sent = 0;
    var at = sent++ < BURST ? Date.now() : Math.max(Date.now(), nextAt + GAP);
    nextAt = at;
    if (at > Date.now()) await sleep(at - Date.now());
    try { job.ok(await send(job.url, job.init)); } catch (err) { job.no(err); }
    active--; done++; status(); next();
  }
  window.fetch = function (url, init) {
    if (!isUpload(url, init)) return realFetch(url, init);
    return new Promise(function (ok, no) { waiting.push({ url: url, init: init, ok: ok, no: no }); status(); next(); });
  };
  window.addEventListener("beforeunload", function (e) { if (active || waiting.length) e.preventDefault(); });
})();
