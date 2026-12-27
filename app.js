(() => {
  "use strict";
  const { colors, integer } = Veil;
  const { percent, esc, short, groupName } = Charts;
  const $ = id => document.getElementById(id);
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const dot = i => '<span class="dot" style="background:' + colors[i] + '"></span>';
  const option = (key, text) => new Option(text, key);
  const fields = [$("col-x"), $("col-y"), $("col-group")];
  const publicURL = "https://cysita.github.io/scatter-veil/";
  const featured = Examples.findIndex(item => item.id === "hidden-orange");
  let source, local, draft, candidate, d, base, r, split = false, previewing = false;
  let matches = null;
  let focusSite = 0, neighbors = [], paging = 0, showNearby = false, loadID = 0;

  function notice(message) {
    $("notice").hidden = !message;
    $("notice").textContent = message;
  }

  function example(i) {
    const item = Examples[i], table = Veil.parseCSV(item.csv());
    return { key: String(i), name: item.name, table, columns: [0, 1, 2], demo: item };
  }

  // The only link payload is a built-in slug. Never serialize file, view or form state.
  function fragment(item) { return item.demo ? "#demo=" + item.demo.id : ""; }
  function clearShare() {
    $("share-result").textContent = "";
    $("share-url").hidden = true;
    $("share-url").value = "";
  }
  function openDemo(i) {
    loadID++;
    document.querySelectorAll("dialog[open]").forEach(el => el.close());
    $("diameter").value = "12";
    $("scale").value = "4";
    activate(example(i));
  }
  function followLink() {
    const i = Examples.findIndex(item => location.hash === "#demo=" + item.id);
    openDemo(i < 0 ? featured : i);
  }
  function activate(item) {
    const next = Veil.prepare(item.table, item.columns);
    source = item;
    if (source.key === "file") local = source;
    const options = Examples.map((item, i) => option(i, "Demo · " + item.name));
    options.unshift(...options.splice(featured, 1));
    $("source").replaceChildren(...options);
    if (local) $("source").append(option("file", "CSV · " + local.name));
    $("source").value = item.key;
    $("source").title = item.name;
    clearShare();
    $("demo-tools").hidden = !item.demo;
    $("demo-name").textContent = item.demo ? "Synthetic example · " + item.demo.name : "";
    const hash = fragment(item);
    if (location.hash !== hash || location.search) {
      try {
        const url = new URL(location.href);
        url.search = "";
        url.hash = hash;
        history.replaceState(null, "", url.href);
      } catch { /* Some file: browsers restrict history. The public link still works. */ }
    }
    d = next;
    focusSite = Math.max(0, d.sites.findIndex(s => s.flip || s.mixed));
    split = false;
    previewing = false;
    $("focus-group").replaceChildren(...d.labels.map((s,i) =>
      option(i,groupName(s,i) === s ? s : "[" + (i+1) + "] " + s)));
    notice("");
    const mapping = $("mapping");
    mapping.innerHTML = ["X", "Y", "Group"].map((name, i) => {
      const value = item.table.headers[item.columns[i]];
      return '<span><b>' + name + '</b><span>' + esc(short(value,22)) + '</span></span>';
    }).join("") + icon("pen");
    mapping.title = "Edit columns · " + item.columns.map(i => item.table.headers[i]).join(" / ");
    mapping.setAttribute("aria-label", mapping.title);
    update(true);
  }

  function update(pickGroup = false) {
    base = Veil.measure(d, +$("diameter").value, +$("scale").value);
    if (pickGroup) {
      // Prefer a group invisible in both orders, then the largest gain over file order.
      const score = g => (g.file.visible + g.reverse.visible === 0 ? base.union : 0) +
        g.maxAreaSamples - g.file.visible;
      const best = base.groups.reduce((a,b) => score(b) > score(a) ? b : a);
      $("focus-group").value = String(base.groups.indexOf(best));
    }
    $("diameter-value").textContent = base.diameter + " px";
    $("diameter").setAttribute("aria-valuetext", base.diameter + " plot pixels");
    $("diameter").style.setProperty("--pos", ((base.diameter - 2) / 22 * 100) + "%");
    $("reset").disabled = base.diameter === 12;
    showView();
  }

  function showView() {
    r = previewing ? Veil.measure(d,base.diameter,base.scale,+$("focus-group").value) : base;
    renderViews();
    breakdown();
  }

  function challenge() {
    return source.demo?.id === "hidden-orange" && source.columns.every((col,i) => col === i);
  }

  function experiment() {
    const index = +$("focus-group").value, g = r.groups[index];
    const area = n => esc(percent(n / r.union));
    const label = esc(percent(g.rows / d.records.length)) + " of rows";
    const hidden = !g.file.visible && !g.reverse.visible;
    const limits = g.minAreaSamples === g.maxAreaSamples ?
      "Fixed at <b>" + area(g.minAreaSamples) + "</b> of marked area" :
      "Min <b>" + area(g.minAreaSamples) + "</b> · Max <b>" + area(g.maxAreaSamples) + "</b> of marked area";
    $("experiment").hidden = split;
    $("group-dot").style.background = colors[index];
    $("focus-group").title = g.label;
    $("finding").innerHTML = label + " · " + (hidden ? "<b>Invisible in both orders</b>" : limits);
    $("try-order").textContent = previewing ? "Restore orders" :
      challenge() && index === 1 ? "Reveal orange" : "Compare limits";
    $("try-order").classList.toggle("reveal", challenge() && index === 1 && !previewing);
    $("locate").hidden = !(g.file.hidden || g.reverse.hidden || g.file.partial || g.reverse.partial);
    $("locate").textContent = (g.file.hidden || g.reverse.hidden) ? "Find hidden rows" : "Find partial rows";
  }

  function areaLegend(mode) {
    const bars = r.groups.map((g, i) => '<span style="width:' + (g[mode].visible / r.union * 100) +
      '%;background:' + colors[i] + '"></span>').join("");
    const entries = r.groups.map((g,i) =>
      '<span class="legend-entry" title="' + esc(g.label) + '">' + dot(i) + '<span>' + esc(groupName(g.label,i)) +
      '</span><strong>' + esc(percent(g[mode].visible / r.union)) + '</strong></span>').join("");
    return '<div class="legend ' + (r.groups.length === 2 ? 'duo' : '') + '">' +
      '<div class="entries"><span class="legend-title">Est. visible area</span>' + entries +
      '</div><div class="bar" aria-hidden="true">' + bars + '</div></div>';
  }

  function renderViews() {
    $("compare").setAttribute("aria-pressed", String(!split && !previewing));
    $("split").setAttribute("aria-pressed", String(split));
    $("headline").classList.toggle("challenge",challenge());
    $("headline").innerHTML = challenge() ? 'Half the rows are <em>orange.</em> Can you find them?' :
      'Same data, <em>different order.</em>';
    experiment();
    const same = r.groups.every(g => g.rows === r.groups[0].rows);
    const counts = integer(d.records.length) + (d.records.length === 1 ? " row" : " rows") + (same && r.groups.length > 1 ?
      ", " + integer(r.groups[0].rows) + " per group" : " in " + r.groups.length + (r.groups.length === 1 ? " group" : " groups"));
    const skipped = d.skipped.length ? ' <button class="text-btn warn" id="skipped">' +
      integer(d.skipped.length) + ' excluded</button>' : '';
    $("description").innerHTML = counts + ". " + (split ? "Same axes, one group at a time." :
      previewing ? "Only the draw order changes." :
      challenge() ? "Both draw orders show only blue." : "Only the drawing order changes.") + skipped;
    if (d.skipped.length) $("skipped").onclick = () => configure(source);

    const panels = Charts.modes(d, split);
    $("charts").classList.toggle("single", panels.length === 1);
    $("charts").classList.toggle("preview", previewing);
    $("charts").innerHTML = panels.map(mode => {
      const name = Charts.title(d,mode,r.target);
      const order = previewing ? (mode === "file" ? "Drawn first · Min" : "Drawn last · Max") :
        mode === "file" ? "Last row on top" : "First row on top";
      const side = split ? integer(r.groups[mode].rows) + (r.groups[mode].rows === 1 ? " row" : " rows") : order;
      const glyph = split ? dot(mode) : previewing ? dot(r.target) : icon("order");
      const aria = name + ". " + side + ". Move through positions with arrow keys. Enter inspects the records.";
      const foot = split ? "" : areaLegend(mode);
      return '<article class="panel ' + mode + '"><div class="panel-head"><h2 title="' + esc(name) + '">' +
        glyph + '<span>' + esc(name) + '</span></h2><span>' + side + '</span></div>' +
        '<svg class="plot" tabindex="0" role="button" aria-label="' + esc(aria) +
        '" viewBox="0 0 ' + Charts.width + ' ' + Charts.height + '">' + Charts.plot(d,r,mode) +
        '<circle class="ring" r="' + (r.diameter / 2 + 4) + '" visibility="hidden"/></svg>' + foot + '</article>';
    }).join("");
    document.querySelectorAll(".plot").forEach((node,i) => bindPlot(node, panels[i]));
    unmark();
    const note = split ? 'No cross-group overlap. Repeated points in the same group can still hide each other.' :
      '<strong>' + esc(percent(r.changed / r.union)) + '</strong> of the marked area changes group (estimate).';
    const extra = !split && r.shared > r.changed ? '<small>' +
      esc(percent((r.shared-r.changed) / r.union)) + ' has multiple groups but keeps the same one on top.</small>' :
      previewing && d.counts.repeated ? '<small>Moving a group leaves duplicates within it stacked.</small>' : "";
    const mapButton = split ? "" : '<button type="button" class="text-btn" id="map">' + icon("layers") + 'Overlap map</button>';
    $("impact").innerHTML = '<span>' + note + extra + '</span><div class="impact-actions">' + mapButton +
      '<button type="button" class="text-btn" id="pick-point">' + icon("target") + 'Inspect a point</button></div>';
    if (!split) $("map").onclick = coverage;
    $("pick-point").onclick = () => inspect(focusSite);
  }

  function coverage() {
    // Blend sample counts only for the optional map. The two source plots remain opaque.
    const pad = Veil.MAX_DIAMETER / 2;
    const canvas = document.createElement("canvas");
    canvas.width = Veil.WIDTH + 2 * pad;
    canvas.height = Veil.HEIGHT + 2 * pad;
    const ctx = canvas.getContext("2d"), image = ctx.createImageData(canvas.width, canvas.height);
    const palette = [[86, 52, 172], [232, 157, 27], [182, 195, 211]];
    for (let i = 0, j = 0; i < r.mask.length; i += 3, j += 4) {
      const a = r.mask[i], b = r.mask[i + 1], c = r.mask[i + 2], n = a + b + c;
      if (!n) continue;
      for (let k = 0; k < 3; k++)
        image.data[j+k] = (palette[0][k] * a + palette[1][k] * b + palette[2][k] * c) / n;
      image.data[j+3] = 255 * n / r.scale ** 2;
    }
    ctx.putImageData(image, 0, 0);
    $("map-plot").innerHTML = '<svg viewBox="0 0 ' + Charts.width + ' ' + Charts.height +
      '" role="img" aria-label="Where the groups overlap" font-family="Arial, sans-serif">' +
      Charts.axes(d) + '<image x="' + (Charts.left-pad) + '" y="' + (Charts.top-pad) +
      '" width="' + canvas.width + '" height="' + canvas.height + '" href="' + canvas.toDataURL() + '"/></svg>';
    $("map-key").innerHTML = [["Mixed · changes group", r.changed],
      ["Mixed · same top group", r.shared - r.changed], ["One group only", r.union - r.shared]]
      .map(([label,count], i) => '<div><span class="dot" style="background:rgb(' + palette[i].join(",") +
        ')"></span>' + label + '<strong>' + esc(percent(count / r.union)) + '</strong></div>').join("");
    $("coverage").showModal();
  }

  function breakdown() {
    $("stats-note").textContent = (previewing ?
      "First and Last refer to when " + groupName(d.labels[r.target],r.target) + " is drawn. Change is Last minus First in percentage points." :
      "Change is Reversed minus File in percentage points for the two overlaid orders.") +
      " Area estimates use the selected grid. Click a hidden or partial count to find those rows.";
    const head = '<div class="stat heading"><span>Group</span><span>Rows</span><span>Order</span>' +
      '<span>Hidden</span><span>Partial</span><span>Clear</span><span>Visible area</span><span>Change</span>' +
      '<span>Min · Max</span></div>';
    $("details").innerHTML = head + r.groups.map((g,i) => {
      const delta = 100 * (g.reverse.visible - g.file.visible) / r.union;
      const change = delta === 0 ? "0 pp" : (delta > 0 ? "+" : "−") +
        (Math.abs(delta) < 0.05 ? "&lt;0.1" : Math.abs(delta).toFixed(1)) + " pp";
      const lines = ["file", "reverse"].map(mode => {
        const stat = g[mode], share = stat.visible / r.union;
        const order = orderLabel(mode);
        const counts = ["hidden","partial"].map(kind => {
          const name = integer(stat[kind]) + " " + kind + " rows · " + g.label + " · " + order;
          return stat[kind] ? '<button class="jump" type="button" data-group="' + i + '" data-mode="' +
            mode + '" data-kind="' + kind + '" aria-label="' + esc(name) + '">' + integer(stat[kind]) + '</button>' :
            '<span><span class="sr-only">' + kind + ' </span>0</span>';
        }).join("");
        return '<div class="values"><span>' + order + '</span>' + counts +
          '<span><span class="sr-only">Clear </span>' + integer(stat.clear) + '</span>' +
          '<span class="area"><span class="sr-only">Visible area </span><i><b style="background:' + colors[i] +
          ';width:' + (share*100) + '%"></b></i>' + esc(percent(share)) + '</span></div>';
      }).join("");
      const full = groupName(g.label,i) === g.label ? g.label : "[" + (i+1) + "] " + g.label;
      return '<div class="stat"><strong>' + dot(i) + '<span>' + esc(full) + '</span></strong>' +
        '<span class="rows"><span class="sr-only">Rows </span>' + integer(g.rows) + ' <small>' + esc(percent(g.rows / d.records.length)) + '</small></span>' +
        '<div class="both"><div class="values mini"><span>Order</span><span>Hidden</span><span>Partial</span>' +
        '<span>Clear</span><span>Area</span></div>' + lines + '</div><strong class="delta">' + change + '</strong>' +
        '<button class="limits" type="button" data-group="' + i + '" aria-label="Compare limits for ' + esc(g.label) + '">' +
        '<span>' + esc(percent(g.minAreaSamples/r.union)) + ' · ' + esc(percent(g.maxAreaSamples/r.union)) +
        '</span>' + icon("next") + '</button></div>';
    }).join("");
    const c = { ...d.counts };
    if (previewing) c.flips = d.sites.filter(site => {
      const [a,b] = stackGroups(site);
      return a !== b;
    }).length;
    $("exact-heading").textContent = split ? "At identical coordinates · original orders" : "At identical coordinates";
    $("repeated-csv").hidden = !c.repeated;
    $("positions").innerHTML = [["positions","Distinct positions"],["repeated","With multiple rows"],
      ["mixed","With multiple groups"],["flips","Top group changes"]].map(([key,label]) =>
      '<div><b>' + integer(c[key]) + '</b>' + label + '</div>').join("");
    const hint = c.mixed > c.flips ? "Some mixed positions keep the same top group in both orders. Split the groups to find hidden layers." :
      c.mixed ? "Smaller circles can reduce nearby overlap. At identical coordinates, split the groups or label counts." :
      c.repeated ? "All repeated positions contain just one group each. Show counts to reveal repeated observations." :
      r.changed ? "All positions are distinct. Try smaller dots to reduce overlap between neighbors." :
      "No group change detected on this grid. Check partial and hidden marks for overlap within groups.";
    $("advice").textContent = hint;
  }

  function orderLabel(mode) {
    if (previewing) return mode === "file" ? "First" : "Last";
    return mode === "file" ? "File" : "Reversed";
  }

  $("details").onclick = event => {
    const button = event.target.closest("button");
    if (!button) return;
    const {group, mode, kind} = button.dataset;
    if (kind) return findRows(+group, mode, kind);
    $("focus-group").value = group;
    split = false;
    previewing = true;
    showView();
    $("focus-group").focus({preventScroll:true});
    $("experiment").scrollIntoView({block:"start"});
  };

  // Choosing a file is transactional. Mapping errors and cancellation keep the current plot.
  function configure(item) {
    draft = item;
    $("candidate").textContent = short(item.name,65) + " · " + integer(item.table.rows.length) + " input rows";
    fields.forEach((select, i) => {
      select.replaceChildren(...item.table.headers.map((s,j) => option(j,s)));
      select.value = String(item.columns[i]);
    });
    preview();
    $("config").showModal();
  }
  function preview() {
    try {
      candidate = Veil.prepare(draft.table, fields.map(el => +el.value));
      const { counts, skipped, labels } = candidate;
      const omitted = skipped.length ? '<p class="warn">' + integer(skipped.length) +
        ' excluded. Check missing or invalid fields on ' +
        skipped.slice(0,5).map(x => "row " + x.row + " (" + x.fields.join(", ") + ")").join(", ") +
        (skipped.length > 5 ? " and more. See CSV or JSON for all exclusions." : ".") + '</p>' : "";
      $("preview").innerHTML = '<strong>' + integer(counts.rows) + ' usable rows · ' + integer(counts.positions) +
        ' positions</strong><p>' + labels.map((s,i) => dot(i) + esc(groupName(s,i))).join(" &nbsp; ") + '</p>' + omitted;
      $("apply").disabled = false;
    } catch (error) {
      $("preview").innerHTML = '<p class="warn">' + esc(error.message) + '</p>';
      $("apply").disabled = true;
    }
  }
  async function read(files) {
    const id = ++loadID;
    try {
      if (files.length !== 1) throw Error("Open one CSV at a time.");
      const file = files[0];
      if (file.size > Veil.LIMIT.bytes) throw Error("Choose a file up to 5 MiB.");
      const buffer = await file.arrayBuffer();
      if (loadID !== id) return;
      let text;
      try { text = new TextDecoder("utf-8", { fatal: true }).decode(buffer); }
      catch { throw Error("Save your CSV as UTF-8 and try again."); }
      const table = Veil.parseCSV(text);
      notice("");
      configure({ name: file.name, key: "file", table, columns: Veil.suggest(table) });
    } catch (error) {
      notice(error.message + " The previous charts are unchanged.");
    }
  }
  $("upload").onchange = event => {
    const files = [...event.target.files];
    event.target.value = "";
    if (files.length) read(files);
  };
  $("open").onclick = () => $("upload").click();
  $("source").onchange = event => {
    if (event.target.value === "file") { loadID++; activate(local); }
    else openDemo(+event.target.value);
  };
  $("mapping").onclick = () => configure(source);
  fields.forEach(el => el.onchange = preview);
  $("apply").onclick = () => {
    activate({ ...draft, columns: candidate.columns });
    $("config").close();
    $("source").focus();
  };
  $("config").onclose = () => { draft = candidate = null; };
  $("how").onclick = $("method").onclick = () => $("info").showModal();
  $("guide").onclick = () => $("chinese").showModal();
  $("start-orange").onclick = () => { openDemo(featured); $("try-order").focus(); };
  document.querySelectorAll("[data-close]").forEach(el => el.onclick = () => el.closest("dialog").close());
  document.addEventListener("dragover", event => {
    if (event.dataTransfer.types.includes("Files")) {
      event.preventDefault();
      if (!document.querySelector("dialog[open]")) $("drop").hidden = false;
    }
  });
  document.addEventListener("dragleave", event => { if (!event.relatedTarget) $("drop").hidden = true; });
  document.addEventListener("drop", event => {
    event.preventDefault();
    $("drop").hidden = true;
    if (!document.querySelector("dialog[open]") && event.dataTransfer.files.length) read([...event.dataTransfer.files]);
  });
  $("compare").onclick = () => { split = false; previewing = false; showView(); };
  $("split").onclick = () => { split = true; previewing = false; showView(); };
  $("try-order").onclick = () => { previewing = !previewing; showView(); };
  $("focus-group").onchange = () => { if (previewing) showView(); else experiment(); };
  $("locate").onclick = () => {
    const group = +$("focus-group").value, g = r.groups[group];
    const kind = g.file.hidden || g.reverse.hidden ? "hidden" : "partial";
    findRows(group,g.file[kind] ? "file" : "reverse",kind);
  };
  $("scale").onchange = () => update();
  $("diameter").oninput = () => update();
  $("reset").onclick = () => { $("diameter").value = "12"; update(); $("diameter").focus(); };

  function unmark() {
    $("tip").hidden = true;
    document.querySelectorAll(".ring").forEach(ring => ring.setAttribute("visibility","hidden"));
  }
  function stackGroups(site) {
    return ["file","reverse"].map(mode => d.records[r.tops[mode][site.index]].g);
  }
  function mark(plot, site, speak = false) {
    focusSite = site.index;
    const x = Charts.left + site.px, y = Charts.top + site.py;
    document.querySelectorAll(".ring").forEach((ring, i) => {
      const present = !split || site.ids.some(id => d.records[id].g === i);
      ring.setAttribute("visibility", present ? "visible" : "hidden");
      ring.setAttribute("cx", x);
      ring.setAttribute("cy", y);
    });
    const tip = $("tip"), box = plot.getBoundingClientRect();
    const count = site.ids.length + (site.ids.length === 1 ? " row" : " rows");
    const head = "X " + site.x + "  ·  Y " + site.y + "  ·  " + count;
    const [a,b] = stackGroups(site);
    const order = "Stack top · " + orderLabel("file") + " vs. " + orderLabel("reverse");
    tip.innerHTML = '<strong>' + head + '</strong><span>' + order + '</span><div>' +
      dot(a) + esc(groupName(d.labels[a], a)) + icon("pair") +
      dot(b) + esc(groupName(d.labels[b], b)) + '</div>' +
      (site.mixed ? '<span>Multiple groups · Click to see all rows</span>' : "");
    tip.hidden = false;
    const mid = box.x + x / Charts.width * box.width;
    const edge = box.y + y / Charts.height * box.height;
    tip.style.left = Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, mid - tip.offsetWidth/2)) + "px";
    tip.style.top = (edge > tip.offsetHeight + 26 ? edge-tip.offsetHeight-21 : edge+21) + "px";
    if (speak) $("announce").textContent = head + ". " + orderLabel("file") + " " + d.labels[a] +
      ". " + orderLabel("reverse") + " " + d.labels[b];
  }

  function bindPlot(plot, mode) {
    const available = split ? d.sites.filter(s => s.ids.some(i => d.records[i].g === mode)) : d.sites;
    function hit(event) {
      const box = plot.getBoundingClientRect();
      const x = (event.clientX - box.x) / box.width * Charts.width - Charts.left;
      const y = (event.clientY - box.y) / box.height * Charts.height - Charts.top;
      let distance = Math.max(r.diameter/2, 10 * Charts.width / box.width) ** 2, site;
      for (const s of available) {
        const dist = (x - s.px) ** 2 + (y - s.py) ** 2;
        if (dist <= distance) { site = s; distance = dist; }
      }
      return site;
    }
    plot.onpointermove = event => {
      if (event.pointerType === "touch") return;
      const site = hit(event);
      if (site) mark(plot, site);
      else unmark();
    };
    plot.onpointerleave = plot.onblur = unmark;
    plot.onclick = event => {
      const site = event.detail ? hit(event) : available.find(s => s.index === focusSite) || available[0];
      if (site) inspect(site.index);
    };
    plot.onfocus = () => {
      if (plot.matches(":focus-visible")) mark(plot, available.find(s => s.index === focusSite) || available[0], true);
    };
    plot.onkeydown = event => {
      const i = Math.max(0, available.findIndex(s => s.index === focusSite));
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        inspect(available[i].index);
      } else if (event.key.startsWith("Arrow")) {
        event.preventDefault();
        const dir = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
        mark(plot, available[(i + dir + available.length) % available.length], true);
      } else if (event.key === "Escape") unmark();
    };
  }
  window.addEventListener("scroll", () => {
    // Returning from the inspector scrolls the focused plot into view. Keep the
    // selected point visible and its fixed-position tooltip anchored to that plot.
    const plot = document.activeElement;
    if (plot?.matches(".plot") && !$("tip").hidden) {
      const box = plot.getBoundingClientRect();
      const y = box.top + (Charts.top + d.sites[focusSite].py) * box.height / Charts.height;
      if (y > 0 && y < innerHeight) return mark(plot,d.sites[focusSite]);
    }
    unmark();
  }, {passive: true});
  window.addEventListener("resize", unmark);
  function findRows(group, mode, kind) {
    const ids = [];
    d.records.forEach((row,i) => {
      if (row.g === group && Veil.status(r[mode][i],r.footprints[i]) === kind) ids.push(i);
    });
    if (ids.length) inspect(d.records[ids[0]].site, {ids,group,mode,kind,cursor:0});
  }

  function inspect(index, filter = null) {
    unmark();
    $("location").replaceChildren(...d.sites.map(s => {
      const [a,b] = stackGroups(s);
      return option(s.index, (s.index + 1) + " · X " + s.x + "   Y " + s.y +
        (a !== b ? " · switch" : s.mixed ? " · mixed" : ""));
    }));
    $("inspector").returnValue = "";
    $("inspector").showModal();
    chooseSite(index,filter);
  }
  function chooseSite(index,filter = null) {
    matches = filter;
    focusSite = (index + d.sites.length) % d.sites.length;
    const site = d.sites[focusSite];
    $("location").value = String(focusSite);
    $("back").disabled = $("forward").disabled = d.sites.length === 1;
    const [a,b] = stackGroups(site);
    $("location-note").innerHTML = "Top of this exact stack · " + orderLabel("file") + " " + dot(a) + '<b>' +
      esc(groupName(d.labels[a],a)) + '</b> · ' + orderLabel("reverse") + ' ' + dot(b) + '<b>' +
      esc(groupName(d.labels[b],b)) + '</b>.' + (previewing ?
        ' Moving ' + esc(groupName(d.labels[r.target],r.target)) + ' first and last.' : "");
    neighbors = [];
    d.records.forEach((row, i) => {
      const other = d.sites[row.site];
      if (Veil.intersects(site, other, r.diameter)) neighbors.push(i);
    });
    $("stack").textContent = "Same position (" + integer(site.ids.length) + ")";
    $("neighbors").textContent = "Nearby (" + integer(neighbors.length) + ")";
    $("neighbors").disabled = !neighbors.length;
    $("matches").hidden = !matches;
    if (matches) {
      const {ids,group,mode,kind,cursor} = matches;
      $("match-label").textContent = groupName(d.labels[group],group) + " · " + kind + " · " +
        orderLabel(mode) + " · " + integer(cursor+1) + " of " + integer(ids.length) + " · Row " + d.records[ids[cursor]].row;
      $("next-match").hidden = ids.length < 2;
    }
    showStack();
    $("inspector").scrollTop = 0;
  }
  const pageSize = 15;
  function showStack() {
    showNearby = false;
    const index = matches ? d.sites[focusSite].ids.indexOf(matches.ids[matches.cursor]) : 0;
    showRows(Math.floor(index / pageSize));
  }
  function showRows(page) {
    paging = page;
    $("position-csv").hidden = showNearby;
    $("stack").setAttribute("aria-pressed", String(!showNearby));
    $("neighbors").setAttribute("aria-pressed", String(showNearby));
    $("row-note").textContent = (showNearby ? "Other positions with intersecting circles." : "Rows with exactly these parsed coordinates.") +
      " Percentages show how much of each circle remains visible in the two overlaid plots. Expand a row for all fields.";
    const ids = showNearby ? neighbors : d.sites[focusSite].ids;
    const pages = Math.ceil(ids.length / pageSize);
    const body = ids.slice(page * pageSize, (page + 1) * pageSize).map(i => {
      const row = d.records[i];
      const cells = ["file", "reverse"].map(mode => {
        const val = r[mode][i], total = r.footprints[i];
        return '<span>' + esc(percent(val / total)) + '<small>' + Veil.status(val,total) + '</small></span>';
      }).join("");
      const current = matches && matches.ids[matches.cursor] === i;
      return '<details data-id="' + i + '"' + (current ? ' class="matched"' : '') + '><summary><span>' + icon("next") + row.row + '</span>' +
        '<b>' + dot(row.g) + '<span>' + esc(groupName(row.group,row.g)) + '</span></b>' + cells + '</summary><dl></dl></details>';
    }).join("");
    $("raw").innerHTML = '<div class="raw-head"><span>Row</span><span>Group</span><span>' +
      orderLabel("file") + '</span><span>' + orderLabel("reverse") + '</span></div>' + body;
    $("raw").querySelectorAll("details").forEach(el => {
      el.ontoggle = () => {
        const dl = el.querySelector("dl");
        if (!el.open || dl.childElementCount) return;
        const raw = d.table.rows[d.records[+el.dataset.id].row-1];
        dl.innerHTML = d.table.headers.map((name,j) => '<dt>' + esc(name) + '</dt><dd>' +
          esc(raw[j]) + '</dd>').join("");
      };
    });
    $("paging").hidden = pages === 1;
    $("page-count").textContent = (page+1) + " / " + pages;
    $("earlier").disabled = page === 0;
    $("later").disabled = page + 1 === pages;
    const match = $("raw").querySelector(".matched");
    $("raw").scrollTop = match ? match.offsetTop - $("raw").offsetTop - 48 : 0;
  }
  $("next-match").onclick = () => {
    matches.cursor = (matches.cursor+1) % matches.ids.length;
    chooseSite(d.records[matches.ids[matches.cursor]].site,matches);
  };
  $("show-match").onclick = () => $("inspector").close("locate");
  $("inspect").onclick = () => inspect(focusSite);
  $("location").onchange = e => chooseSite(+e.target.value);
  $("back").onclick = () => chooseSite(focusSite-1);
  $("forward").onclick = () => chooseSite(focusSite+1);
  $("stack").onclick = showStack;
  $("neighbors").onclick = () => { showNearby = true; showRows(0); };
  $("earlier").onclick = () => showRows(paging-1);
  $("later").onclick = () => showRows(paging+1);
  $("inspector").onclose = () => {
    if (matches && $("inspector").returnValue === "locate") {
      const plot = split ? document.querySelectorAll(".plot")[matches.group] :
        document.querySelector("." + matches.mode + " .plot");
      const site = d.sites[focusSite];
      plot.focus({preventScroll:true});
      plot.scrollIntoView({block:"center",behavior:"instant"});
      requestAnimationFrame(() => { if (document.activeElement === plot) mark(plot,site,true); });
    }
    matches = null;
    $("raw").replaceChildren();
    $("location").replaceChildren();
    unmark();
  };

  function save(blob, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  function asPNG(svg) {
    return new Promise((resolve,reject) => {
      const image = new Image();
      const url = URL.createObjectURL(svg);
      image.onerror = () => { URL.revokeObjectURL(url); reject(Error("Could not draw SVG.")); };
      image.onload = () => {
        URL.revokeObjectURL(url);
        try {
          const canvas = document.createElement("canvas");
          canvas.width = image.width * 2;
          canvas.height = image.height * 2;
          canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(blob => blob ? resolve(blob) : reject(Error("PNG encoding failed.")), "image/png");
        } catch (error) { reject(error); }
      };
      image.src = url;
    });
  }
  $("sample").onclick = () => {
    const demo = source.demo;
    if (demo) save(new Blob([demo.csv() + "\n"], {type:"text/csv"}),demo.id + ".csv");
  };
  $("share").onclick = async () => {
    const item = source;
    if (!item.demo) return;
    clearShare();
    const link = publicURL + fragment(item);
    try {
      await navigator.clipboard.writeText(link);
      if (source === item) $("share-result").textContent = "Copied · default settings";
    } catch {
      if (source !== item) return;
      $("share-result").textContent = "Copy this public demo link";
      $("share-url").value = link;
      $("share-url").hidden = false;
      $("share-url").select();
    }
  };
  $("export").onclick = () => {
    $("save-status").textContent = "";
    $("export-description").textContent = "Save the " + (split ? "split groups" :
      previewing ? "selected group’s minimum and maximum" : "file and reversed order") +
      " figure, or download the full order analysis.";
    $("download").showModal();
  };
  document.querySelectorAll(".format[data-format]").forEach(button => {
    button.onclick = async () => {
      const format = button.dataset.format;
      $("save-status").textContent = "Preparing " + format.toUpperCase() + "…";
      button.disabled = true;
      try {
        const name = "scatter-veil-" + (format === "json" ? "analysis" : split ? "groups" :
          previewing ? "limits" : "orders");
        let blob;
        if (format === "json") {
          blob = new Blob([JSON.stringify(Veil.report(d,base,r,split),null,2) + "\n"], { type:"application/json" });
        } else {
          blob = new Blob([Charts.figure(d,r,split)], { type:"image/svg+xml;charset=utf-8" });
          if (format === "png") blob = await asPNG(blob);
        }
        save(blob, name + "." + format);
        $("save-status").textContent = "Download requested · " + name + "." + format;
      } catch {
        $("save-status").textContent = "Could not export this format. Try another format or a smaller file.";
      } finally { button.disabled = false; }
    };
  });

  // Each visit starts without source values, including after a cancelled export.
  function openCSV(scope) {
    const repeated = d.records.length - (d.counts.positions - d.counts.repeated);
    const choices = [option("all", "All records · " + integer(d.table.rows.length) +
      (d.skipped.length ? " (" + integer(d.skipped.length) + " excluded)" : ""))];
    if (repeated) choices.push(option("repeated", "Repeated positions · " + integer(repeated) + " rows"));
    if (scope === "position") choices.unshift(option("position", "Position " + integer(focusSite+1) + " only"));
    $("csv-scope").replaceChildren(...choices);
    $("csv-scope").value = scope;
    $("csv-fields").replaceChildren(...d.table.headers.map((name,i) => {
      const label = document.createElement("label"), input = document.createElement("input");
      input.type = "checkbox";
      input.autocomplete = "off";
      input.value = i;
      const role = ["X", "Y", "Group"][d.columns.indexOf(i)];
      const text = document.createElement("bdi");
      text.textContent = (i+1) + " · " + name + (role ? " (" + role + ")" : "");
      label.append(input,text);
      return label;
    }));
    csvPreview();
    csvPrivacy();
    $("row-export").showModal();
    $("row-export").scrollTop = 0;
  }
  function csvPreview() {
    const rows = Veil.selectRows(d, $("csv-scope").value, focusSite);
    const sample = rows.slice(0,5);
    $("csv-summary").textContent = (rows.length > sample.length ? "First 5 of " : "") +
      integer(rows.length) + (rows.length === 1 ? " record" : " records") +
      " · " + r.diameter + " px · " + r.scale + " × " + r.scale + " grid";
    $("csv-preview").innerHTML = "<thead><tr><th>Row</th><th>Group</th><th>Position</th><th>" +
      orderLabel("file") + "</th><th>" + orderLabel("reverse") + "</th></tr></thead><tbody>" +
      sample.map(({row,id}) => {
        const record = d.records[id];
        const cells = record ? '<td title="' + esc(record.group) + '">' + dot(record.g) + (record.g+1) +
          "</td><td>" + (record.site+1) +
          "</td>" + ["file","reverse"].map(mode => {
            const state = Veil.status(r[mode][id],r.footprints[id]);
            return '<td class="' + state + '">' + state + "</td>";
          }).join("") : '<td colspan="4" class="warn">Excluded · see excluded_reason</td>';
        return "<tr><td>" + row + "</td>" + cells + "</tr>";
      }).join("") + "</tbody>";
    $("csv-note").textContent = (previewing ? "Preview moves " + groupName(d.labels[r.target],r.target) +
      " first and last. CSV also includes file and reversed orders." : split ?
      "File and reversed orders use the original overlaid plots." :
      "Equal position IDs link records at the same X and Y.") + " Top rows and draw ranks refer to the full plot.";
    $("csv-status").textContent = "";
  }
  const csvColumns = () => Array.from($("csv-fields").querySelectorAll(":checked"), el => +el.value);
  function csvPrivacy() {
    const cols = csvColumns();
    $("csv-clear").disabled = !cols.length;
    $("csv-plotted").disabled = d.columns.every(i => cols.includes(i));
    const includesSkipped = $("csv-scope").value === "all" && d.skipped.length;
    $("csv-privacy").textContent = cols.length ? "Includes " + cols.length +
      (cols.length === 1 ? " column name and its values" : " column names and values") +
      (includesSkipped ? ", even for excluded rows." : ".") +
      " Values use text: and % escapes. Review before sharing." :
      "No source names or values selected. Row, position and group IDs can still reveal patterns.";
    $("csv-status").textContent = "";
  }
  $("csv-options").onclick = () => openCSV("all");
  $("repeated-csv").onclick = () => openCSV("repeated");
  $("position-csv").onclick = () => openCSV("position");
  // Changing scope can expose many more records, including excluded ones.
  $("csv-scope").onchange = () => { csvPreview(); clearCSVColumns(); };
  $("csv-fields").onchange = csvPrivacy;
  $("csv-plotted").onclick = () => {
    for (const i of d.columns) $("csv-fields").children[i].querySelector("input").checked = true;
    csvPrivacy();
  };
  function clearCSVColumns() {
    for (const input of $("csv-fields").querySelectorAll(":checked")) input.checked = false;
    csvPrivacy();
  }
  $("csv-clear").onclick = clearCSVColumns;
  $("row-export").onclose = () => {
    if ($("row-export").open) return;
    $("csv-fields").replaceChildren();
    $("csv-preview").replaceChildren();
    $("csv-note").textContent = "";
  };
  $("save-csv").onclick = () => {
    const scope = $("csv-scope").value, columns = csvColumns();
    const name = "scatter-veil-" + (scope === "all" ? "rows" : scope === "position" ?
      "position-" + (focusSite+1) : "repeated") + (columns.length ? "-with-source" : "") + ".csv";
    try {
      const csv = Veil.rowCSV(d,base,r,{scope,position:focusSite,columns,split});
      save(new Blob([csv], {type:"text/csv;charset=utf-8"}),name);
      const longCell = columns.length && csv.split("\r\n").some(line =>
        line.length > 32767 && line.split(",").some(field => field.length > 32767));
      $("csv-status").textContent = "Download requested · " + name + (longCell ?
        ". A cell exceeds Excel’s 32,767-character limit. Use a CSV reader to keep the full text." : "");
    } catch {
      $("csv-status").textContent = "Could not prepare the CSV. Check the selected columns and try again.";
    }
    $("csv-status").scrollIntoView({block:"nearest"});
  };

  window.addEventListener("hashchange",followLink);
  followLink();
})();
