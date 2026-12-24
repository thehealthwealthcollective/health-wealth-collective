/* The Health & Wealth Collective: branded live previews for the dashboard (Built by Yoma).
   Each preview uses the website's own stylesheet and page markup, so what she sees while editing
   matches the live page. Private fields (vendor tickets, limits) show in a marked box
   that never appears on the site. */
(function () {
  if (!window.CMS) return;
  var h = window.h;

  CMS.registerPreviewStyle("https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Jost:wght@300;400;500&display=swap");
  CMS.registerPreviewStyle("/assets/css/site.css");
  CMS.registerPreviewStyle(
    "body{background:var(--cream)}" +
    ".pv-bar{position:sticky;top:0;z-index:5;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;background:var(--olive);color:var(--ivory);font:400 12px/1 var(--sans);letter-spacing:.14em;text-transform:uppercase;padding:11px 18px}" +
    ".pv-bar b{font-weight:500;color:var(--gold-light)}" +
    ".pv-private{margin:28px auto 0;max-width:var(--wrap);border:1px dashed var(--gold);border-radius:16px;background:#fff8ec;padding:20px 22px;font-size:15px;color:var(--ink)}" +
    ".pv-private h4{font:500 12px var(--sans);letter-spacing:.14em;text-transform:uppercase;color:var(--bronze);margin:0 0 12px}" +
    ".pv-private dl{display:grid;grid-template-columns:minmax(120px,max-content) 1fr;gap:8px 18px;margin:0}" +
    ".pv-private dt{color:var(--soft)}.pv-private dd{margin:0;overflow-wrap:anywhere}" +
    ".pv-draft{background:var(--clay);color:#fff}" +
    ".pv-empty{color:var(--soft);font-style:italic}" +
    ".pv-wrap{padding:0 max(5vw,18px) 40px}" +
    ".pv-foot{background:var(--sand);border-top:1px solid var(--line);padding:32px max(5vw,18px)}" +
    ".pv-foot .social a{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:50%;border:1px solid var(--line);color:var(--bronze);background:var(--ivory)}",
    { raw: true }
  );

  // ---------- helpers ----------
  function d(entry, key) { var v = entry.getIn(["data"].concat(key)); return v && v.toJS ? v.toJS() : v; }
  function asset(props, p) { if (!p) return ""; var a = props.getAsset(p); return a ? a.toString() : p; }
  function toDate(v) { if (!v) return null; var s = typeof v === "string" ? v.slice(0, 10) + "T12:00:00Z" : v; var x = new Date(s); return isNaN(x) ? null : x; }
  function fmt(v, o) { var x = toDate(v); return x ? x.toLocaleDateString("en-US", Object.assign({ timeZone: "UTC" }, o)) : ""; }
  function price(p) { return Number(p) > 0 ? "$" + Number(p) : "Free"; }
  function bar(label, extra) { return h("div", { className: "pv-bar" }, h("span", null, "Live preview · ", h("b", null, label)), extra ? h("span", null, extra) : null); }
  function priv(rows) {
    rows = rows.filter(function (r) { return r[1] !== undefined && r[1] !== null && r[1] !== ""; });
    if (!rows.length) return null;
    return h("div", { className: "pv-private" }, h("h4", null, "Only you see this · not shown on the website"),
      h("dl", null, rows.map(function (r, i) { return [h("dt", { key: "t" + i }, r[0]), h("dd", { key: "d" + i }, r[1])]; })));
  }
  function today() { var t = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }) + "T00:00:00Z"); return t; }
  var ICON = {
    wellness: "M24 38c-6-4-9-10-9-16 4 1 7 4 9 8 2-4 5-7 9-8 0 6-3 12-9 16zM24 30c-2-6-2-12 0-18 2 6 2 12 0 18zM10 26c2 7 8 12 14 12M38 26c-2 7-8 12-14 12",
    finance: "M10 14v6c0 2 4 4 10 4s10-2 10-4v-6M10 20v6c0 2 4 4 10 4M10 26v6c0 2 4 4 10 4s10-2 10-4M24 28v8c0 2 4 3 8 3s8-1 8-3v-8",
    realestate: "M8 22L24 9l16 13M12 19v19h24V19M20 38v-9h8v9M33 13v-4h4v7",
  };
  function pillarIcon(name) {
    var kids = [];
    if (name === "community") kids = [h("circle", { key: 1, cx: 16, cy: 15, r: 5 }), h("circle", { key: 2, cx: 32, cy: 15, r: 5 }), h("circle", { key: 3, cx: 24, cy: 22, r: 4 }), h("path", { key: 4, d: "M6 38c0-7 4-12 10-12s8 3 8 3 2-3 8-3 10 5 10 12M16 38c0-5 3-8 8-8s8 3 8 8" })];
    else if (name === "finance") kids = [h("ellipse", { key: 1, cx: 20, cy: 14, rx: 10, ry: 4 }), h("ellipse", { key: 2, cx: 32, cy: 28, rx: 8, ry: 3 }), h("path", { key: 3, d: ICON.finance })];
    else kids = [h("path", { key: 1, d: ICON[name] || ICON.wellness })];
    return h("svg", { width: 46, height: 46, viewBox: "0 0 48 48", fill: "none", stroke: "#B48A45", strokeWidth: 1.4, strokeLinecap: "round", strokeLinejoin: "round" }, kids);
  }
  function socialIcon(p) { var m = (window.HWC_ICONS || {}); return { __html: m[p] || m.Website || "" }; }

  // Longer text boxes (Markdown): show single line breaks and extra blank lines as typed, the way the website does.
  // Keep in step with typedMarkdown in eleventy.config.js.
  function typedMarkdown(t) {
    return t.replace(/```[\s\S]*?```|([^\n])(\n{4,})(?=[^\n])/g, function (m, before, gap) { return gap ? before + "\n\n" + "\u200b\n\n".repeat(Math.floor(gap.length / 2) - 1) : m; })
      .replace(/```[\s\S]*?```|([^\n\\])\n(?=[^\n])/g, function (m, before) { return before ? before + "  \n" : m; });
  }
  function body(props) {
    var text = d(props.entry, "body"), widget = CMS.getWidget("markdown");
    if (!text) return null;
    return widget && widget.preview ? h(widget.preview, { value: typedMarkdown(text), getAsset: props.getAsset, resolveWidget: CMS.getWidget }) : props.widgetFor("body");
  }

  // ---------- Event ----------
  var EventPreview = createClass({
    render: function () {
      var e = this.props.entry, p = this.props;
      var date = d(e, "date"), past = toDate(date) && toDate(date) < today();
      var open = !past && d(e, "registration_open") !== false;
      var passes = d(e, "passes") || [], includes = (d(e, "includes") || []).filter(Boolean), img = asset(p, d(e, "image"));
      // A just-added "What's included" item is empty until she types in it, so blanks are left out above.
      var draft = d(e, "draft"), layout = d(e, "image_layout") || "fit";
      var pic = img ? h("div", { className: "evpic evpic-" + layout }, h("img", { src: img, alt: "" })) : null;
      var addons = (d(e, "addons") || []).filter(function (x) { return x && x.name && x.price != null && x.price !== ""; });
      return h("div", null,
        bar("Event page", draft ? "Hidden (draft): not on the website yet" : null),
        h("section", { className: "band" }, h("div", { className: "wrap" },
          layout === "top" ? pic : null,
          h("div", { className: "feat" },
            h("div", { className: "fl" },
              h("div", { className: "tag" }, past ? "Past event" : "Upcoming event"),
              h("h1", { style: { fontSize: "clamp(32px,4vw,46px)" } }, d(e, "title") || h("span", { className: "pv-empty" }, "Event title")),
              h("div", { className: "when" },
                h("div", { className: "date" }, h("b", null, fmt(date, { day: "2-digit" }) || "--"), h("span", null, fmt(date, { month: "short" }) + " " + fmt(date, { year: "numeric" }))),
                h("div", { className: "meta" }, h("span", null, fmt(date, { weekday: "long" }) + (d(e, "time") ? " · " + d(e, "time") : "")), d(e, "location") ? h("span", null, d(e, "location")) : null)),
              d(e, "summary") ? h("p", { className: "typed", style: { color: "var(--soft)" } }, d(e, "summary")) : null,
              includes.length ? h("ul", { className: "inc" }, includes.map(function (i, k) { return h("li", { key: k }, i); })) : null,
              d(e, "dress_code") ? h("div", { className: "dress" }, h("b", null, "Dress code: "), d(e, "dress_code")) : null,
              d(e, "what_to_bring") ? h("div", { className: "dress" }, h("b", null, "What to bring: "), d(e, "what_to_bring")) : null),
            h("div", { className: "fr" },
              layout === "top" ? null : pic,
              h("div", { className: "tag" }, past ? "Passes offered" : "Choose your pass"),
              h("h2", { style: { fontSize: "28px", margin: "2px 0 12px" } }, "Tickets"),
              passes.length ? passes.map(function (ps, k) {
                return h("div", { key: k, className: "pass" + (ps.featured ? " vip" : "") },
                  h("b", null, ps.name || "Pass name"), h("span", { className: "pr" }, price(ps.price)), h("p", null, ps.description),
                  past ? h("span", { className: "closed" }, "Closed") : open ? h("span", { className: "btn sm" }, "Book") : h("span", { className: "closed" }, "Opening soon"));
              }) : h("p", { className: "note" }, "Ticket details coming soon."),
              addons.length && !past ? h("div", { className: "extras" }, h("h3", null, "Add extras to your ticket"), h("p", { className: "note" }, "Choose these when you book."), addons.map(function (x, k) {
                return h("div", { key: k, className: "pass" }, h("b", null, x.name), h("span", { className: "pr" }, (Number(x.price) > 0 ? "+" : "") + price(x.price)), x.description ? h("p", null, x.description) : null,
                  x.offer_to && x.offer_to !== "All tickets" ? h("p", null, "For " + x.offer_to.toLowerCase()) : null);
              })) : null,
              open ? h("span", { className: "btn", style: { width: "100%", marginTop: "18px" } }, "Book now") : null)),
          d(e, "body") ? h("div", { className: "prose", style: { marginTop: "48px" } }, body(p)) : null,
          priv([
            ["Total spots", d(e, "capacity") ? d(e, "capacity") + " (shows Sold out when full)" : ""],
            ["Pass limits", passes.filter(function (x) { return x.capacity; }).map(function (x) { return x.name + ": " + x.capacity; }).join(" · ")],
            ["Add-on limits", addons.filter(function (x) { return x.capacity; }).map(function (x) { return x.name + ": " + x.capacity; }).join(" · ")],
            ["Booking", d(e, "registration_open") === false ? "Closed (shows Opening soon)" : ""],
            ["Vendor tickets", passes.filter(function (x) { return x.ticket_for === "Vendor"; }).map(function (x) { return x.name; }).join(" · ")],
          ]))));
    },
  });

  // ---------- Update (blog post) ----------
  var PostPreview = createClass({
    render: function () {
      var e = this.props.entry, img = asset(this.props, d(e, "image"));
      return h("div", null, bar("Update", d(e, "draft") ? "Hidden (draft): not on the website yet" : null),
        h("header", { className: "phead" },
          h("div", { className: "eyebrow", style: { justifyContent: "center" } }, (d(e, "pillar") || "Update") + " · " + fmt(d(e, "date"), { month: "long", day: "numeric", year: "numeric" })),
          h("h1", null, d(e, "title") || h("span", { className: "pv-empty" }, "Post title")), d(e, "summary") ? h("p", { className: "typed" }, d(e, "summary")) : null),
        h("article", { className: "band" }, h("div", { className: "wrap" },
          img ? h("div", { className: "thumb", style: { maxWidth: "820px", margin: "0 auto 40px", aspectRatio: "16/9" } }, h("img", { src: img, alt: "" })) : null,
          h("div", { className: "prose", style: { margin: "0 auto" } }, body(this.props)))));
    },
  });

  // ---------- Gallery album ----------
  var AlbumPreview = createClass({
    render: function () {
      var e = this.props.entry, p = this.props, photos = d(e, "photos") || [];
      return h("div", null, bar("Photo album", d(e, "draft") ? "Hidden (draft): not on the website yet" : null),
        h("header", { className: "phead" },
          h("div", { className: "eyebrow", style: { justifyContent: "center" } }, "Gallery · " + fmt(d(e, "date"), { month: "long", day: "numeric", year: "numeric" })),
          h("h1", null, d(e, "title") || h("span", { className: "pv-empty" }, "Album title")), d(e, "summary") ? h("p", { className: "typed" }, d(e, "summary")) : null),
        h("section", { className: "band" }, h("div", { className: "wrap" },
          photos.length ? h("div", { className: "photos" }, photos.map(function (ph, k) { return h("div", { key: k, className: "photo" }, h("img", { src: asset(p, ph.image), alt: ph.caption || "" })); }))
            : h("div", { className: "empty" }, h("h3", null, "Photos coming soon"), h("p", null, "Add photos on the left and they'll appear here.")))));
    },
  });

  // ---------- Course ----------
  var CoursePreview = createClass({
    render: function () {
      var e = this.props.entry;
      return h("div", null, bar("Course"),
        h("header", { className: "phead" }, h("div", { className: "eyebrow", style: { justifyContent: "center" } }, d(e, "pillar") || "Course"),
          h("h1", null, d(e, "title") || "Course title"), d(e, "summary") ? h("p", { className: "typed" }, d(e, "summary")) : null),
        h("section", { className: "band" }, h("div", { className: "wrap" },
          h("div", { className: "meta", style: { justifyContent: "center", marginBottom: "24px" } }, d(e, "duration") ? h("span", null, d(e, "duration")) : null, h("span", null, price(d(e, "price")))),
          h("div", { className: "prose", style: { margin: "0 auto" } }, body(this.props)))));
    },
  });

  // ---------- Home page ----------
  var HomePreview = createClass({
    render: function () {
      var e = this.props.entry, pillars = d(e, "pillars") || [];
      return h("div", null, bar("Home page"),
        h("header", { className: "hero" }, h("div", { className: "wrap", style: { gridTemplateColumns: "1fr" } },
          h("div", { className: "mid center" },
            h("img", { className: "seal", src: "/assets/img/logo-1000.webp", alt: "" }),
            h("p", { className: "typed" }, d(e, "hero_intro")),
            h("div", { className: "btns" }, h("span", { className: "btn" }, d(e, "hero_primary_label")), h("span", { className: "btn ghost" }, d(e, "hero_secondary_label")))))),
        h("section", { className: "band alt center" }, h("div", { className: "wrap" },
          h("div", { className: "eyebrow" }, "Our pillars"), h("h2", null, d(e, "pillars_title")),
          h("p", { className: "lead typed", style: { marginTop: "16px" } }, d(e, "pillars_intro")),
          h("div", { className: "grid4" }, pillars.map(function (pl, k) { return h("div", { key: k, className: "pil" }, pillarIcon(pl.icon), h("h3", null, pl.title), h("p", { className: "typed" }, pl.text)); })))),
        h("section", { className: "band book" }, h("div", { className: "wrap" },
          h("div", { className: "eyebrow", style: { justifyContent: "center" } }, "One-on-one"),
          h("h2", null, d(e, "book_title")), h("p", { className: "typed" }, d(e, "book_text")), h("span", { className: "btn" }, "Choose a time"))));
    },
  });

  // ---------- About page ----------
  var AboutPreview = createClass({
    render: function () {
      var e = this.props.entry, p = this.props, founders = d(e, "founders") || [], values = d(e, "values") || [];
      return h("div", null, bar("About page"),
        h("header", { className: "phead" }, h("div", { className: "eyebrow", style: { justifyContent: "center" } }, "Our story"), h("h1", null, "About the Collective")),
        h("section", { className: "band" }, h("div", { className: "wrap split" },
          h("div", { className: "duo" }, founders.slice(0, 2).map(function (f, k) { var src = asset(p, f.photo); return h("div", { key: k, className: "ph" }, src ? h("img", { src: src, alt: f.name }) : "Photo of " + (f.name || "founder")); })),
          h("div", null, h("div", { className: "eyebrow" }, "Meet the founders"), h("h2", null, d(e, "title")),
            h("p", { className: "lead typed", style: { marginTop: "16px" } }, d(e, "intro")), h("p", { className: "typed", style: { color: "var(--soft)" } }, d(e, "story"))))),
        h("section", { className: "band alt" }, h("div", { className: "wrap" },
          h("div", { className: "cgrid", style: { gridTemplateColumns: "repeat(2,minmax(0,1fr))" } }, founders.map(function (f, k) {
            return h("div", { key: k, className: "founder" }, h("div", { className: "role" }, f.role), h("h3", null, f.name), h("p", { className: "typed", style: { color: "var(--soft)", marginTop: "8px" } }, f.bio)); })))),
        h("section", { className: "band" }, h("div", { className: "wrap center" }, h("div", { className: "eyebrow" }, "What we stand for"), h("h2", null, "Move · Learn · Connect · Grow"),
          h("div", { className: "values", style: { marginTop: "40px", textAlign: "left" } }, values.map(function (v, k) { return h("div", { key: k, className: "value" }, h("h3", null, v.title), h("p", { className: "typed" }, v.text)); })))));
    },
  });

  // ---------- Contact & links (footer, social icons, announcement bar) ----------
  var SitePreview = createClass({
    render: function () {
      var e = this.props.entry, socials = (d(e, "socials") || []).filter(function (s) { return s && s.url && !s.hidden; });
      var ann = d(e, "announcement") || {};
      return h("div", null, bar("Announcement bar & footer"),
        ann.show && ann.text ? h("div", { className: "announce" }, h("span", null, ann.text), ann.link ? h("a", { href: "#" }, " " + (ann.link_label || "Learn more") + " →") : null)
          : h("div", { className: "pv-wrap", style: { paddingTop: "18px" } }, h("p", { className: "pv-empty" }, "Announcement bar is off. Turn it on to show a message across the top of every page.")),
        h("div", { className: "phead", style: { padding: "48px 18px" } }, h("div", { className: "eyebrow", style: { justifyContent: "center" } }, d(e, "tagline")), h("h1", { style: { fontSize: "40px" } }, d(e, "name"))),
        h("div", { className: "pv-foot" },
          h("h4", { style: { font: "400 13px var(--sans)", letterSpacing: ".12em", color: "var(--bronze)", textTransform: "uppercase", margin: "0 0 12px" } }, "Connect"),
          socials.length ? h("div", { className: "social" }, socials.map(function (s, k) { return h("a", { key: k, href: "#", title: s.platform, dangerouslySetInnerHTML: socialIcon(s.platform) }); }))
            : h("p", { className: "pv-empty" }, "Add your social media accounts on the left and their icons appear here."),
          h("p", { style: { margin: "10px 0 0", color: "var(--soft)" } }, d(e, "email")), d(e, "phone") ? h("p", { style: { margin: "4px 0 0", color: "var(--soft)" } }, d(e, "phone")) : null,
          h("p", { style: { margin: "4px 0 0", color: "var(--soft)" } }, d(e, "region"))));
    },
  });


  // ---------- Policies ----------
  var PolicyPreview = createClass({
    render: function () {
      var e = this.props.entry;
      return h("div", null, bar("Policy page"),
        h("header", { className: "phead" }, h("div", { className: "eyebrow", style: { justifyContent: "center" } }, "Policies · Last updated " + fmt(d(e, "updated"), { month: "long", day: "numeric", year: "numeric" })),
          h("h1", null, d(e, "title")), d(e, "summary") ? h("p", { className: "typed" }, d(e, "summary")) : null),
        h("section", { className: "band" }, h("div", { className: "wrap" }, h("div", { className: "prose", style: { margin: "0 auto" } }, body(this.props)))));
    },
  });

  // ---------- FAQ ----------
  function linkify(t) {
    var out = [], re = /\[([^\]]+)\]\(([^)\s]+)\)/g, last = 0, m, k = 0;
    t = t || "";
    while ((m = re.exec(t))) { out.push(t.slice(last, m.index)); out.push(h("a", { key: k++, href: "#" }, m[1])); last = m.index + m[0].length; }
    out.push(t.slice(last)); return out;
  }
  var FaqPreview = createClass({
    render: function () {
      var e = this.props.entry, items = d(e, "items") || [];
      return h("div", null, bar("FAQ page"),
        h("header", { className: "phead" }, h("div", { className: "eyebrow", style: { justifyContent: "center" } }, "FAQ"), h("h1", null, d(e, "title")), h("p", { className: "typed" }, d(e, "intro"))),
        h("section", { className: "band" }, h("div", { className: "wrap" }, h("div", { style: { maxWidth: "780px", margin: "0 auto" } },
          h("div", { className: "faq" }, items.map(function (f, k) { return h("details", { key: k, open: true }, h("summary", null, f.q), h("div", { className: "faq-a" }, h("p", { className: "typed" }, linkify(f.a)))); }))))));
    },
  });

  // ---------- Testimonials ----------
  var QuotesPreview = createClass({
    render: function () {
      var e = this.props.entry, p = this.props, items = (d(e, "items") || []).filter(function (x) { return x && x.quote && !x.hidden; });
      return h("div", null, bar("Testimonials", "Home page and Book page"),
        h("section", { className: "band center" }, h("div", { className: "wrap" },
          h("div", { className: "eyebrow" }, "In their words"), h("h2", null, d(e, "title")),
          items.length ? h("div", { className: "quotes" }, items.slice(0, 6).map(function (x, k) {
            var src = asset(p, x.photo);
            return h("figure", { key: k, className: "quote" }, src ? h("img", { src: src, alt: "" }) : null, h("blockquote", { className: "typed" }, "\u201C" + x.quote + "\u201D"),
              h("figcaption", null, h("b", null, x.name), x.detail ? h("span", null, x.detail) : null)); }))
            : h("p", { className: "pv-empty", style: { marginTop: "24px" } }, "No testimonials yet. Add one on the left and this section appears on your site."))));
    },
  });

  CMS.registerPreviewTemplate("policies", PolicyPreview);
  CMS.registerPreviewTemplate("faq", FaqPreview);
  CMS.registerPreviewTemplate("testimonials", QuotesPreview);

  // ---------- Vendor spotlight ----------
  var SpotlightPreview = createClass({
    render: function () {
      var e = this.props.entry, p = this.props, src = asset(p, d(e, "photo")), title = d(e, "title") || "Business name";
      var ig = d(e, "instagram") || "", web = d(e, "website") || "";
      var handle = (ig.match(/instagram\.com\/([^/?#]+)/i) || [])[1];
      return h("div", null, bar("Vendor card", d(e, "featured") ? "Featured on the home page" : null),
        h("section", { className: "band" }, h("div", { className: "wrap" },
          h("div", { className: "vgrid", style: { maxWidth: "340px", margin: "0 auto" } },
            h("article", { className: "vcard" },
              h("div", { className: "vphoto" }, src ? h("img", { src: src, alt: "" }) : h("span", null, title.charAt(0))),
              d(e, "category") ? h("div", { className: "tag" }, d(e, "category")) : null,
              h("h3", null, title), d(e, "owner") ? h("div", { className: "vowner" }, d(e, "owner")) : null,
              d(e, "bio") ? h("p", { className: "typed" }, d(e, "bio")) : null,
              ig || web ? h("div", { className: "vlinks" },
                ig ? h("a", { href: "#", dangerouslySetInnerHTML: { __html: ((window.HWC_ICONS || {}).Instagram || "") + (handle ? "@" + handle : "Instagram") } }) : null,
                web ? h("a", { href: "#", dangerouslySetInnerHTML: { __html: ((window.HWC_ICONS || {}).Website || "") + "Website" } }) : null) : null)),
          h("p", { className: "pv-empty", style: { textAlign: "center", marginTop: "28px" } }, "Shows on Meet our vendors, the Vendors page and the events you link it to."))));
    },
  });

  // ---------- Custom page ----------
  var PagePreview = createClass({
    render: function () {
      var e = this.props.entry, p = this.props, cover = asset(p, d(e, "cover")), photos = d(e, "photos") || [];
      return h("div", null, bar("Page", d(e, "draft") ? "Hidden (draft): not on the website yet" : null),
        h("header", { className: "phead" }, h("div", { className: "eyebrow", style: { justifyContent: "center" } }, d(e, "eyebrow") || "Move · Learn · Connect · Grow"),
          h("h1", null, d(e, "title") || h("span", { className: "pv-empty" }, "Page title")), d(e, "intro") ? h("p", { className: "typed" }, d(e, "intro")) : null),
        h("section", { className: "band" }, h("div", { className: "wrap" },
          cover ? h("div", { className: "thumb", style: { maxWidth: "960px", margin: "0 auto 44px", aspectRatio: "16/8" } }, h("img", { src: cover, alt: "" })) : null,
          h("div", { className: "prose", style: { margin: "0 auto" } }, body(p)),
          photos.length ? h("div", { className: "photos", style: { marginTop: "44px" } }, photos.map(function (ph, k) { return h("figure", { key: k, className: "photo static" }, h("img", { src: asset(p, ph.image), alt: "" }), ph.caption ? h("figcaption", null, ph.caption) : null); })) : null,
          d(e, "button_label") ? h("p", { style: { textAlign: "center", marginTop: "44px" } }, h("span", { className: "btn" }, d(e, "button_label"))) : null)));
    },
  });

  // ---------- Landing page for ads ----------
  var LandingPreview = createClass({
    render: function () {
      var e = this.props.entry, photo = asset(this.props, d(e, "image")), points = d(e, "points") || [], choices = d(e, "choices") || [], phone = d(e, "phone_field") || "Optional";
      var field = function (label) { return h("label", { key: label }, label, h("input", { readOnly: true })); };
      return h("div", { className: "look-" + (d(e, "look") || "gold") }, bar("Ad page", d(e, "draft") ? "Hidden (draft): not on the website yet" : null),
        h("section", { className: "lp" }, h("div", { className: "lp-in" },
          h("div", { className: "lp-copy" }, d(e, "eyebrow") ? h("div", { className: "eyebrow" }, d(e, "eyebrow")) : null,
            h("h1", null, d(e, "title") || h("span", { className: "pv-empty" }, "Headline")),
            d(e, "event") ? h("p", { className: "pv-empty" }, "The event's date, time and city show here.") : d(e, "details") ? h("p", { className: "lp-when" }, d(e, "details")) : null,
            h("p", { className: "lp-intro typed" }, d(e, "intro"))),
          h("div", { className: "lp-form" }, h("div", { className: "card lp-card" },
            h("h2", null, d(e, "form_title") || "Join the list"), field("First name"), field("Email"),
            phone === "Don't ask" ? null : field(phone === "Required" ? "Phone" : "Phone (optional)"),
            d(e, "question") && choices.length ? h("fieldset", null, h("legend", null, d(e, "question")), h("div", { className: "chips" }, choices.map(function (c, k) { return h("label", { key: k }, c); }))) : null,
            h("span", { className: "btn" }, d(e, "button_label") || "Sign me up"))),
          h("div", { className: "lp-more" }, h("ul", { className: "inc" }, points.map(function (x, k) { return h("li", { key: k }, x); }))),
          photo ? h("div", { className: "lp-pic arch" }, h("img", { src: photo, alt: "" })) : null)),
        h("section", { className: "band center" }, h("p", { className: "pv-empty" }, "After they sign up:"), h("h2", null, d(e, "thanks_title") || "You're on the list"), h("p", { className: "lead typed" }, d(e, "thanks_text"))));
    },
  });

  CMS.registerPreviewTemplate("landing", LandingPreview);
  CMS.registerPreviewTemplate("spotlights", SpotlightPreview);
  CMS.registerPreviewTemplate("pages", PagePreview);
  CMS.registerPreviewTemplate("events", EventPreview);
  CMS.registerPreviewTemplate("updates", PostPreview);
  CMS.registerPreviewTemplate("gallery", AlbumPreview);
  CMS.registerPreviewTemplate("courses", CoursePreview);
  CMS.registerPreviewTemplate("home", HomePreview);
  CMS.registerPreviewTemplate("about", AboutPreview);
  CMS.registerPreviewTemplate("site", SitePreview);

  // Handy links at the end of the left menu. Decap has no setting for extra links,
  // so they're added to the page whenever Decap draws the menu.
  const LINKS = [["Guests & vendors", "/admin/guests/"], ["Ticket emails", "/admin/emails/"], ["Payments", "/admin/payments/"], ["Promos & vendor links", "/admin/promos/"], ["Ad leads", "/admin/leads/"], ["View website", "/"]];
  function addLinks() {
    const list = document.querySelector('ul[class*="-SidebarNavList"]');
    const model = list && list.querySelector('a[class*="-SidebarNavLink"]');
    if (!model || list.querySelector(".hwc-link")) return;
    for (const [text, href] of LINKS) {
      const li = document.createElement("li"), a = document.createElement("a");
      li.className = "hwc-link"; a.className = model.className.replace(/\bsidebar-active\b/, "").trim();
      a.href = href; a.textContent = text; li.append(a); list.append(li);
    }
  }
  new MutationObserver(addLinks).observe(document.body, { childList: true, subtree: true });
  addLinks();
})();
