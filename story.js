// Story charts. Plain SVG drawn from story-data.json, no libraries.
(() => {
  const S = JSON.parse(document.getElementById("story-data").textContent);
  const NS = "http://www.w3.org/2000/svg";
  const names = typeof countryNames !== "undefined" ? countryNames : {};
  const nm = c => names[c] || ({SGP: "Singapore"})[c] || c;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue("--" + n).trim();
  const one = x => (Math.round(x * 10) / 10).toLocaleString("en-IE", {minimumFractionDigits: 1, maximumFractionDigits: 1});
  const sgn = x => (x > 0 ? "+" : x < 0 ? "−" : "") + one(Math.abs(x));
  const el = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  };
  const txt = (parent, x, y, s, attrs = {}) => { const t = el("text", {x, y, ...attrs}, parent); t.textContent = s; return t; };
  const tip = document.createElement("div");
  tip.className = "story-tip"; tip.setAttribute("role", "status"); tip.hidden = true;
  document.body.appendChild(tip);
  const showTip = (event, html) => {
    tip.innerHTML = html; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let x = event.clientX + 14, y = event.clientY + 14;
    if (x + r.width > innerWidth - 8) x = event.clientX - r.width - 14;
    if (y + r.height > innerHeight - 8) y = event.clientY - r.height - 14;
    tip.style.left = Math.max(8, x) + "px"; tip.style.top = Math.max(8, y) + "px";
  };
  const hideTip = () => { tip.hidden = true; };
  const hover = (node, html) => {
    node.addEventListener("pointermove", e => showTip(e, html()));
    node.addEventListener("pointerleave", hideTip);
    node.addEventListener("focus", e => { const b = node.getBoundingClientRect(); showTip({clientX: b.right, clientY: b.top}, html()); });
    node.addEventListener("blur", hideTip);
  };
  const frame = (host, w, h, label) => {
    host.replaceChildren();
    return el("svg", {viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": label, class: "story-svg"}, host);
  };
  const scale = (d0, d1, r0, r1) => v => r0 + (v - d0) / (d1 - d0) * (r1 - r0);
  const width = host => Math.max(300, Math.min(900, host.clientWidth || 700));
  const F = S.facts;

  // Fill the facts into the text.
  document.querySelectorAll("[data-fact]").forEach(n => {
    const v = F[n.dataset.fact];
    n.textContent = typeof v === "number" ? v.toLocaleString("en-IE") : v;
  });

  // 1. How long surpluses last.
  function spellHist() {
    const host = document.getElementById("story-spells"); const W = width(host), H = 260;
    const svg = frame(host, W, H, "Number of finished surplus runs by length in years");
    const labels = ["1 year", "2", "3", "4", "5", "6 or more"], v = F.spell_hist, max = Math.max(...v);
    const L = 44, R = 12, T = 18, B = 40, bw = (W - L - R) / v.length;
    const y = scale(0, max, H - B, T);
    [0, 5, 10, 15, 20].filter(t => t <= max + 2).forEach(t => {
      el("line", {x1: L, x2: W - R, y1: y(t), y2: y(t), class: "gridline"}, svg);
      txt(svg, L - 8, y(t) + 4, t, {class: "tick", "text-anchor": "end"});
    });
    v.forEach((n, i) => {
      const r = el("rect", {x: L + i * bw + bw * .14, y: y(n), width: bw * .72, height: y(0) - y(n), fill: i < 2 ? css("surplus-1") : css("surplus"), tabindex: 0, rx: 2}, svg);
      txt(svg, L + i * bw + bw / 2, y(n) - 6, n, {class: "value", "text-anchor": "middle"});
      txt(svg, L + i * bw + bw / 2, H - B + 18, labels[i], {class: "tick", "text-anchor": "middle"});
      hover(r, () => `<b>${n}</b> finished surplus runs lasted ${i < 5 ? labels[i].replace(/^(\d)$/, "$1 years") : "six years or more"}.`);
    });
    txt(svg, L, H - 4, "Length of the run of surplus years", {class: "axis-title"});
  }

  // 2. What parliaments talk about.
  function stanceBar() {
    const host = document.getElementById("story-stance"); const W = width(host), H = 92;
    const svg = frame(host, W, H, "Share of all classified speeches by fiscal stance");
    const parts = [["No fiscal stance", F.share_none, "#c9d3dc"], ["Asks for more spending or lower taxes", F.share_expansion, css("gilt")],
      ["Asks for restraint", F.share_restraint, css("a")], ["Mixed", F.share_mixed, css("navy")]];
    let x = 0; const sx = scale(0, 100, 0, W);
    parts.forEach(([label, v, c]) => {
      const r = el("rect", {x: sx(x), y: 10, width: sx(v), height: 34, fill: c, tabindex: 0}, svg);
      if (v > 9) txt(svg, sx(x) + 8, 32, one(v) + "%", {class: "value", fill: c === "#c9d3dc" ? css("ink") : "#fff"});
      hover(r, () => `<b>${label}</b><br>${one(v)}% of ${F.speeches.toLocaleString("en-IE")} speeches`);
      x += v;
    });
    const key = document.getElementById("story-stance-key");
    key.innerHTML = parts.map(([l, , c]) => `<span style="--swatch:${c}">${l}</span>`).join("");
  }

  // 3. The grid of country-years.
  let gridMode = "net";
  function grid() {
    const host = document.getElementById("story-grid");
    const rows = S.stance;
    const countries = [...new Set(rows.map(r => r.iso3c))].sort((a, b) => nm(a).localeCompare(nm(b)));
    const y0 = Math.min(...rows.map(r => r.year)), y1 = Math.max(...rows.map(r => r.year)), years = y1 - y0 + 1;
    const cell = 18, L = 112, T = 22, W = L + years * cell + 8, H = T + countries.length * cell + 6;
    const svg = frame(host, W, H, "Restraint talk by country and year, with surplus years outlined");
    svg.setAttribute("width", W); svg.classList.add("fixed");
    for (let yr = y0; yr <= y1; yr += 5) txt(svg, L + (yr - y0) * cell + cell / 2, T - 8, yr, {class: "tick", "text-anchor": "middle"});
    const byKey = new Map(rows.map(r => [r.iso3c + r.year, r]));
    const div = v => { // blue for more restraint than usual, gold for less
      const t = Math.max(-1, Math.min(1, v / 10));
      const a = t > 0 ? [29, 95, 150] : [217, 154, 30], k = Math.abs(t);
      return `rgb(${a.map(c => Math.round(244 + (c - 244) * k)).join(",")})`;
    };
    const seq = v => { const k = Math.max(0, Math.min(1, (v - 10) / 55)); return `rgb(${[29, 95, 150].map(c => Math.round(240 + (c - 240) * k)).join(",")})`; };
    countries.forEach((c, i) => {
      txt(svg, L - 8, T + i * cell + cell * .7, nm(c), {class: "tick", "text-anchor": "end"});
      for (let yr = y0; yr <= y1; yr++) {
        const r = byKey.get(c + yr); if (!r) continue;
        const v = gridMode === "net" ? r.net_of_country_year_points : r.restraint_share;
        const fill = v === null || v === undefined ? "#e9eef2" : gridMode === "net" ? div(v) : seq(v);
        const x = L + (yr - y0) * cell, y = T + i * cell;
        const rect = el("rect", {x: x + 1, y: y + 1, width: cell - 2, height: cell - 2, fill, rx: 2}, svg);
        if (r.surplus === 1) el("rect", {x: x + 1.5, y: y + 1.5, width: cell - 3, height: cell - 3, fill: "none", stroke: css("surplus"), "stroke-width": 2.4, rx: 2, "pointer-events": "none"}, svg);
        hover(rect, () => `<b>${nm(c)}, ${yr}</b>${r.surplus === 1 ? " · surplus year" : r.surplus === 0 ? " · deficit year" : ""}<br>` +
          `${one(r.restraint_share)}% of fiscal speeches ask for restraint` +
          (r.net_of_country_year_points !== null && r.net_of_country_year_points !== undefined ? `<br>${sgn(r.net_of_country_year_points)} points against the usual for ${nm(c)} and for ${yr}` : "") +
          `<br><span class="muted">${r.speeches.toLocaleString("en-IE")} fiscal speeches</span>`);
      }
    });
  }
  const gridEnd = () => { const w = document.querySelector(".story-grid-wrap"); if (w) w.scrollLeft = w.scrollWidth; };
  document.querySelectorAll("[name=grid-mode]").forEach(b => b.addEventListener("change", e => { gridMode = e.target.value; grid(); }));

  // Shared dot-and-interval chart.
  function dots(host, items, o) {
    const W = width(host), rowH = o.rowH || 38, T = 26, B = 40, L = Math.min(o.left || 150, Math.round(W * .42)), R = 18;
    const H = T + items.length * rowH + B;
    const svg = frame(host, W, H, o.label);
    const lo = o.min, hi = o.max, x = scale(lo, hi, L, W - R);
    const step = (x(o.ticks[1]) - x(o.ticks[0])) < 30 ? 2 : 1;
    o.ticks.forEach((t, k) => {
      el("line", {x1: x(t), x2: x(t), y1: T - 6, y2: H - B + 4, class: t === 0 ? "zeroline" : "gridline"}, svg);
      if (t === 0 || k % step === 0) txt(svg, x(t), H - B + 20, (t > 0 ? "+" : t < 0 ? "−" : "") + Math.abs(t), {class: "tick", "text-anchor": "middle"});
    });
    txt(svg, W - R, H - 4, o.axis, {class: "axis-title", "text-anchor": "end"});
    items.forEach((d, i) => {
      const yc = T + i * rowH + rowH / 2;
      txt(svg, L - 12, yc + 4, d.label, {class: "tick strong", "text-anchor": "end"});
      (d.marks || [d]).forEach((m, j) => {
        const off = (d.marks ? (j - (d.marks.length - 1) / 2) * 11 : 0);
        const g = el("g", {tabindex: 0}, svg);
        el("line", {x1: x(Math.max(lo, m.lo)), x2: x(Math.min(hi, m.hi)), y1: yc + off, y2: yc + off, stroke: m.color, "stroke-width": 3, "stroke-linecap": "round", opacity: .55}, g);
        el(m.shape === "square" ? "rect" : "circle", m.shape === "square" ? {x: x(m.v) - 6, y: yc + off - 6, width: 12, height: 12, fill: m.color} : {cx: x(m.v), cy: yc + off, r: 6.5, fill: m.color, stroke: "#fff", "stroke-width": 1.5}, g);
        hover(g, () => m.tip);
      });
    });
    return svg;
  }

  // 4. Restraint by year of the surplus run.
  let likeYears = false;
  function spellCoef() {
    const host = document.getElementById("story-spell-coef");
    const items = S.spell.map(r => {
      const v = (likeYears ? r.coef_y : r.coef) * 100, lo = (likeYears ? r.lo_y : r.lo) * 100, hi = (likeYears ? r.hi_y : r.hi) * 100;
      const lab = r.spell_year === "5+" ? "Year 5 or later" : "Year " + r.spell_year;
      return {label: lab, v, lo, hi, color: css("surplus"),
        tip: `<b>${lab} of a surplus run</b><br>${sgn(v)} points of restraint talk against that country's deficit years<br>95% interval ${sgn(lo)} to ${sgn(hi)}<br><span class="muted">${r.n_cy} country-years</span>`};
    });
    dots(host, items, {min: -12, max: 2, ticks: [-12, -9, -6, -3, 0], axis: "Change in restraint talk, points", label: "Restraint talk in each year of a surplus run", left: 120});
  }
  document.getElementById("story-like-years").addEventListener("change", e => { likeYears = e.target.checked; spellCoef(); });

  // 5. Country by country.
  function countryGaps() {
    const host = document.getElementById("story-countries");
    const by = {};
    S.stance.forEach(r => {
      if (r.surplus === null || r.surplus === undefined || r.net_of_country_year_points === null || r.net_of_country_year_points === undefined) return;
      (by[r.iso3c] ||= {1: [], 0: []})[r.surplus].push(r.net_of_country_year_points);
    });
    const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
    const list = Object.entries(by).filter(([, g]) => g[1].length && g[0].length)
      .map(([c, g]) => ({c, gap: mean(g[1]) - mean(g[0]), ns: g[1].length, nd: g[0].length})).sort((a, b) => a.gap - b.gap);
    const W = width(host), rowH = 20, T = 10, B = 40, L = 112, R = 16, H = T + list.length * rowH + B;
    const svg = frame(host, W, H, "Gap in restraint talk between surplus and deficit years, by country");
    const x = scale(-10, 10, L, W - R);
    [-10, -5, 0, 5, 10].forEach(t => {
      el("line", {x1: x(t), x2: x(t), y1: T, y2: H - B + 4, class: t === 0 ? "zeroline" : "gridline"}, svg);
      txt(svg, x(t), H - B + 20, (t > 0 ? "+" : t < 0 ? "−" : "") + Math.abs(t), {class: "tick", "text-anchor": "middle"});
    });
    txt(svg, W - R, H - 4, W < 500 ? "Surplus minus deficit years, points" : "Surplus years minus deficit years, percentage points", {class: "axis-title", "text-anchor": "end"});
    list.forEach((d, i) => {
      const yc = T + i * rowH + rowH / 2, c = d.gap < 0 ? css("surplus") : css("muted");
      txt(svg, L - 10, yc + 4, nm(d.c), {class: "tick" + (d.c === "IRL" ? " strong" : ""), "text-anchor": "end"});
      el("line", {x1: x(0), x2: x(Math.max(-10, Math.min(10, d.gap))), y1: yc, y2: yc, stroke: c, "stroke-width": 2, opacity: .5}, svg);
      const dot = el("circle", {cx: x(Math.max(-10, Math.min(10, d.gap))), cy: yc, r: d.c === "IRL" ? 6.5 : 5, fill: c, tabindex: 0, stroke: d.c === "IRL" ? css("gilt") : "none", "stroke-width": 2.5}, svg);
      hover(dot, () => `<b>${nm(d.c)}</b><br>${sgn(d.gap)} points in surplus years<br><span class="muted">${d.ns} surplus and ${d.nd} deficit years, net of country and year averages</span>`);
    });
  }

  // 6. Timing and the reverse direction.
  function timing() {
    const a = S.timing.map(r => ({label: r.term === "Last year" ? "Surplus last year" : r.term === "This year" ? "Surplus this year" : "Surplus next year",
      v: r.coef * 100, lo: r.lo * 100, hi: r.hi * 100, color: r.term === "Last year" ? css("surplus") : css("surplus-1"),
      tip: `<b>${r.term}</b><br>${sgn(r.coef * 100)} points of restraint talk this year<br>95% interval ${sgn(r.lo * 100)} to ${sgn(r.hi * 100)}`}));
    dots(document.getElementById("story-timing"), a, {min: -8, max: 2, ticks: [-8, -6, -4, -2, 0, 2], axis: "Change in restraint talk this year, points", label: "Restraint talk this year after a surplus last year, this year and next year", left: 150});
    const b = S.reverse.map(r => ({label: ({"Surplus next year": "Surplus next year", "Surplus starts next year": "Run starts", "Surplus ends next year": "Run ends"})[r.outcome] || r.outcome, v: r.coef * 100, lo: r.lo * 100, hi: r.hi * 100, color: css("muted"),
      tip: `<b>${r.outcome}</b><br>${sgn(r.coef * 100)} percentage points for every 10 more points of restraint talk<br>95% interval ${sgn(r.lo * 100)} to ${sgn(r.hi * 100)}, p = ${r.p.toFixed(2)}${r.events ? `<br><span class="muted">${r.events} events</span>` : ""}`}));
    dots(document.getElementById("story-reverse"), b, {min: -18, max: 10, ticks: [-15, -10, -5, 0, 5, 10], axis: "Change in chance, percentage points", label: "Does restraint talk predict surpluses", left: 150});
  }

  // 7. Windfalls.
  function windfall() {
    const items = S.windfall.map(r => ({label: r.definition, marks: [
      {v: r.wf * 100, lo: r.wf_lo * 100, hi: r.wf_hi * 100, color: css("gilt"), shape: "square", tip: `<b>After a windfall surplus</b><br>${r.definition}<br>${sgn(r.wf * 100)} points, 95% interval ${sgn(r.wf_lo * 100)} to ${sgn(r.wf_hi * 100)}`},
      {v: r.ot * 100, lo: r.ot_lo * 100, hi: r.ot_hi * 100, color: css("surplus"), tip: `<b>After any other surplus</b><br>${sgn(r.ot * 100)} points, 95% interval ${sgn(r.ot_lo * 100)} to ${sgn(r.ot_hi * 100)}<br>Test of a difference, p = ${r.diff_p.toFixed(2)}`}]}));
    dots(document.getElementById("story-windfall"), items, {min: -10, max: 2, ticks: [-10, -8, -6, -4, -2, 0, 2], axis: "Change in restraint talk next year, points", label: "Restraint talk after windfall and other surpluses", left: 250, rowH: 46});
  }

  // 8. Ideology.
  function ideology() {
    const host = document.getElementById("story-ideology"); const W = width(host), rowH = 34, T = 14, B = 40, L = Math.min(230, W * .4), R = 20;
    const H = T + S.ideology.length * rowH + B;
    const svg = frame(host, W, H, "How likely each ideology measure's link to saving is to be chance");
    const x = scale(0, 1, L, W - R);
    el("rect", {x: x(0), y: T - 4, width: x(.05) - x(0), height: H - B - T + 8, fill: css("surplus-tint")}, svg);
    txt(svg, x(.05) + 6, T + 6, "Below 0.05, the usual bar", {class: "tick", fill: css("surplus")});
    [0, .25, .5, .75, 1].forEach(t => { el("line", {x1: x(t), x2: x(t), y1: T, y2: H - B + 4, class: "gridline"}, svg); txt(svg, x(t), H - B + 20, t, {class: "tick", "text-anchor": "middle"}); });
    txt(svg, W - R, H - 4, "p-value, comparing each country with itself", {class: "axis-title", "text-anchor": "end"});
    S.ideology.forEach((r, i) => {
      const yc = T + 8 + i * rowH + rowH / 2;
      txt(svg, L - 12, yc + 4, ({"Manifesto rile": "Manifesto left-right", "CHES lrecon": "Chapel Hill economic left-right", "CHES spendvtax": "Chapel Hill spending or tax cuts", "ParlGov": "ParlGov left-right", "CPDS": "CPDS cabinet"})[r.measure] || r.measure, {class: "tick strong", "text-anchor": "end"});
      const d = el("circle", {cx: x(r.p4), cy: yc, r: 7, fill: css("navy"), tabindex: 0}, svg);
      hover(d, () => `<b>${r.measure}</b><br>p = ${r.p4.toFixed(2)} with country fixed effects<br><span class="muted">${r.n_ols} surplus episodes in ${r.countries} countries</span>`);
    });
  }

  // 9. The register.
  function register() {
    const host = document.getElementById("story-register");
    const order = ["supported", "suggestive", "passes, but fails the placebo", "did not replicate on held-out countries", "not supported"];
    const plain = {"supported": "Holds up", "suggestive": "Suggestive", "passes, but fails the placebo": "Passes, but fails the placebo test",
      "did not replicate on held-out countries": "Did not replicate in unseen countries", "not supported": "Not supported"};
    const colour = {"supported": css("surplus"), "suggestive": css("surplus-1"), "passes, but fails the placebo": css("gilt"),
      "did not replicate on held-out countries": "#e3c27a", "not supported": "#c3ccd5"};
    const list = [...S.register].sort((a, b) => order.indexOf(a.verdict) - order.indexOf(b.verdict));
    const W = width(host), per = Math.max(6, Math.min(17, Math.floor((W - 4) / 34))), size = Math.floor((W - 4) / per);
    const H = Math.ceil(list.length / per) * size + 4;
    const svg = frame(host, W, H, "33 claims tested, coloured by verdict");
    const detail = document.getElementById("story-register-detail");
    const say = r => { detail.innerHTML = `<b>${r.id}</b> ${r.claim}<br><span class="muted">${plain[r.verdict]}${r.p_wild !== null && r.p_wild !== undefined ? `, wild bootstrap p ${r.p_wild < 0.001 ? "< 0.001" : "= " + r.p_wild.toFixed(3)}` : ""}${r.n ? `, ${r.n} country-years` : ""}</span>`; };
    list.forEach((r, i) => {
      const g = el("rect", {x: (i % per) * size + 2, y: Math.floor(i / per) * size + 2, width: size - 6, height: size - 6, rx: 4, fill: colour[r.verdict], tabindex: 0}, svg);
      g.addEventListener("pointerenter", () => say(r)); g.addEventListener("focus", () => say(r)); g.addEventListener("click", () => say(r));
    });
    const counts = order.map(v => [v, list.filter(r => r.verdict === v).length]);
    document.getElementById("story-register-key").innerHTML = counts.map(([v, n]) => `<span style="--swatch:${colour[v]}">${plain[v]} (${n})</span>`).join("");
    say(list[0]);
  }

  // 10. Ireland.
  function ireland() {
    const host = document.getElementById("story-ireland"); const W = width(host), H = 280, L = 44, R = 14, T = 16, B = 40;
    const rows = S.stance.filter(r => r.iso3c === "IRL").sort((a, b) => a.year - b.year);
    const svg = frame(host, W, H, "Share of Irish fiscal speeches asking for restraint, with surplus years shaded");
    const y0 = rows[0].year, y1 = rows[rows.length - 1].year;
    const x = scale(y0 - .5, y1 + .5, L, W - R), y = scale(0, 70, H - B, T), bw = x(1) - x(0);
    rows.filter(r => r.surplus === 1).forEach(r => el("rect", {x: x(r.year) - bw / 2, y: T, width: bw, height: H - B - T, fill: css("surplus-tint")}, svg));
    [0, 20, 40, 60].forEach(t => { el("line", {x1: L, x2: W - R, y1: y(t), y2: y(t), class: "gridline"}, svg); txt(svg, L - 8, y(t) + 4, t + "%", {class: "tick", "text-anchor": "end"}); });
    for (let yr = Math.ceil(y0 / 5) * 5; yr <= y1; yr += 5) txt(svg, x(yr), H - B + 18, yr, {class: "tick", "text-anchor": "middle"});
    el("path", {d: rows.map((r, i) => (i ? "L" : "M") + x(r.year) + " " + y(r.restraint_share)).join(""), fill: "none", stroke: css("a"), "stroke-width": 2.5}, svg);
    rows.forEach(r => {
      const g = el("g", {tabindex: 0}, svg);
      el("rect", {x: x(r.year) - bw / 2, y: T, width: bw, height: H - B - T, fill: "transparent"}, g);
      el("circle", {cx: x(r.year), cy: y(r.restraint_share), r: 3.5, fill: css("a")}, g);
      hover(g, () => `<b>Ireland, ${r.year}</b>${r.surplus === 1 ? " · surplus year" : r.surplus === 0 ? " · deficit year" : ""}<br>${one(r.restraint_share)}% of fiscal speeches ask for restraint<br><span class="muted">${r.speeches.toLocaleString("en-IE")} fiscal speeches</span>`);
    });
    txt(svg, L, H - 4, "Shaded years are general government surpluses", {class: "axis-title"});
  }

  const all = () => { spellHist(); stanceBar(); grid(); spellCoef(); countryGaps(); timing(); windfall(); ideology(); register(); ireland(); gridEnd(); };
  all();
  let pending; addEventListener("resize", () => { clearTimeout(pending); pending = setTimeout(all, 150); });
})();
