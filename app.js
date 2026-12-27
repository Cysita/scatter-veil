(() => {
  "use strict";
  const { colors, integer } = Veil;
  const { percent, esc, short, groupName } = Charts;
  const $ = id => document.getElementById(id);
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const dot = i => '<span class="dot" style="background:' + colors[i] + '"></span>';
  const option = (key, text) => new Option(text, key);
  const fields = [$("col-x"), $("col-y"), $("col-group")];
  let source, local, draft, candidate, d, r, split = false;
  let focusSite = 0, neighbors = [], paging = 0, showNearby = false, loadID = 0;

  function notice(message) {
    $("notice").hidden = !message;
    $("notice").textContent = message;
  }

  function example(i) {
    const item = Examples[i], table = Veil.parseCSV(item.csv());
    return { key: String(i), name: item.name, table, columns: [0, 1, 2] };
  }

  function activate(item) {
    const next = Veil.prepare(item.table, item.columns);
    source = item;
    if (source.key === "file") local = source;
    $("source").replaceChildren(...Examples.map((item, i) => option(i, "Demo · " + item.name)));
    if (local) $("source").append(option("file", "CSV · " + local.name));
    $("source").value = item.key;
    $("source").title = item.name;
    d = next;
    focusSite = Math.max(0, d.sites.findIndex(s => s.flip || s.mixed));
    split = false;
    notice("");
    const mapping = $("mapping");
    mapping.innerHTML = ["X", "Y", "Group"].map((name, i) => {
      const value = item.table.headers[item.columns[i]];
      return '<span><b>' + name + '</b><span>' + esc(short(value,22)) + '</span></span>';
    }).join("") + icon("pen");
    mapping.title = "Edit columns · " + item.columns.map(i => item.table.headers[i]).join(" / ");
    mapping.setAttribute("aria-label", mapping.title);
    update();
  }

  function update() {
    r = Veil.measure(d, +$("diameter").value, +$("scale").value);
    $("diameter-value").textContent = r.diameter + " px";
    $("diameter").setAttribute("aria-valuetext", r.diameter + " plot pixels");
    $("diameter").style.setProperty("--pos", ((r.diameter - 2) / 22 * 100) + "%");
    $("reset").disabled = r.diameter === 12;
    renderViews();
    breakdown();
  }

  function areaLegend(mode) {
    const bars = r.groups.map((g, i) => '<span style="width:' + (g[mode].visible / r.union * 100) +
      '%;background:' + colors[i] + '"></span>').join("");
    const entries = r.groups.map((g,i) =>
      '<span class="legend-entry" title="' + esc(g.label) + '">' + dot(i) + '<span>' + esc(groupName(g.label,i)) +
      '</span><strong>' + esc(percent(g[mode].visible / r.union)) + '</strong></span>').join("");
    return '<div class="legend ' + (r.groups.length === 2 ? 'duo' : '') + '">' +
      '<div class="entries"><span class="legend-title">Visible area</span>' + entries +
      '</div><div class="bar" aria-hidden="true">' + bars + '</div></div>';
  }

  function renderViews() {
    $("compare").setAttribute("aria-pressed", String(!split));
    $("split").setAttribute("aria-pressed", String(split));
    const same = r.groups.every(g => g.rows === r.groups[0].rows);
    const counts = integer(d.records.length) + (d.records.length === 1 ? " row" : " rows") + (same && r.groups.length > 1 ?
      ", " + integer(r.groups[0].rows) + " per group" : " in " + r.groups.length + (r.groups.length === 1 ? " group" : " groups"));
    const skipped = d.skipped.length ? ' <button class="text-btn warn" id="skipped">' +
      integer(d.skipped.length) + ' excluded</button>' : '';
    $("description").innerHTML = counts + ". " + (split ? "Same axes, one group at a time." :
      "Only the drawing order changes.") + skipped;
    if (d.skipped.length) $("skipped").onclick = () => configure(source);

    const panels = Charts.modes(d, split);
    $("charts").classList.toggle("single", panels.length === 1);
    $("charts").innerHTML = panels.map(mode => {
      const name = Charts.title(d,mode);
      const order = mode === "file" ? "Last row on top" : "First row on top";
      const side = split ? integer(r.groups[mode].rows) + (r.groups[mode].rows === 1 ? " row" : " rows") : order;
      const glyph = split ? dot(mode) : icon("order");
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
      '<strong>' + esc(percent(r.changed / r.union)) + '</strong> of the marked area changes group.';
    const extra = !split && r.shared > r.changed ? '<small>' +
      esc(percent((r.shared-r.changed) / r.union)) + ' has multiple groups but keeps the same one on top.</small>' : "";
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
    $("stats-note").textContent = "Row counts and estimated visible area for the two overlaid orders. " +
      "Change is reversed minus file order, in percentage points.";
    const head = '<div class="stat heading"><span>Group</span><span>Rows</span><span>Order</span>' +
      '<span>Hidden</span><span>Partial</span><span>Clear</span><span>Visible area</span><span>Change</span></div>';
    $("details").innerHTML = head + r.groups.map((g,i) => {
      const delta = 100 * (g.reverse.visible - g.file.visible) / r.union;
      const change = delta === 0 ? "0 pp" : (delta > 0 ? "+" : "−") +
        (Math.abs(delta) < 0.05 ? "&lt;0.1" : Math.abs(delta).toFixed(1)) + " pp";
      const lines = ["file", "reverse"].map(mode => {
        const stat = g[mode], share = stat.visible / r.union;
        return '<div class="values"><span>' + (mode === "file" ? "File" : "Reversed") + '</span>' +
          '<span><span class="sr-only">Hidden </span>' + integer(stat.hidden) + '</span>' +
          '<span><span class="sr-only">Partial </span>' + integer(stat.partial) + '</span>' +
          '<span><span class="sr-only">Clear </span>' + integer(stat.clear) + '</span>' +
          '<span class="area"><span class="sr-only">Visible area </span><i><b style="background:' + colors[i] +
          ';width:' + (share*100) + '%"></b></i>' + esc(percent(share)) + '</span></div>';
      }).join("");
      const full = groupName(g.label,i) === g.label ? g.label : "[" + (i+1) + "] " + g.label;
      return '<div class="stat"><strong>' + dot(i) + '<span>' + esc(full) + '</span></strong>' +
        '<span class="rows"><span class="sr-only">Rows </span>' + integer(g.rows) + ' <small>' + esc(percent(g.rows / d.records.length)) + '</small></span>' +
        '<div class="both"><div class="values mini"><span>Order</span><span>Hidden</span><span>Partial</span>' +
        '<span>Clear</span><span>Area</span></div>' + lines + '</div><strong class="delta">' + change + '</strong></div>';
    }).join("");
    const c = d.counts;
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
        (skipped.length > 5 ? " and more. See JSON for all exclusions." : ".") + '</p>' : "";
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
    loadID++;
    activate(event.target.value === "file" ? local : example(+event.target.value));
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
  $("compare").onclick = () => { split = false; renderViews(); };
  $("split").onclick = () => { split = true; renderViews(); };
  $("scale").onchange = update;
  $("diameter").oninput = update;
  $("reset").onclick = () => { $("diameter").value = "12"; update(); $("diameter").focus(); };

  function unmark() {
    $("tip").hidden = true;
    document.querySelectorAll(".ring").forEach(ring => ring.setAttribute("visibility","hidden"));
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
    const order = "Top in this stack · File vs. reverse";
    tip.innerHTML = '<strong>' + head + '</strong><span>' + order + '</span><div>' +
      dot(site.last) + esc(groupName(d.labels[site.last], site.last)) + icon("pair") +
      dot(site.first) + esc(groupName(d.labels[site.first], site.first)) + '</div>';
    tip.hidden = false;
    const mid = box.x + x / Charts.width * box.width;
    const edge = box.y + y / Charts.height * box.height;
    tip.style.left = Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, mid - tip.offsetWidth/2)) + "px";
    tip.style.top = (edge > tip.offsetHeight + 26 ? edge-tip.offsetHeight-21 : edge+21) + "px";
    if (speak) $("announce").textContent = head + ". File " + d.labels[site.last] + ". Reverse " + d.labels[site.first];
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
  window.addEventListener("scroll", unmark, {passive: true});
  window.addEventListener("resize", unmark);
  function inspect(index) {
    unmark();
    $("location").replaceChildren(...d.sites.map(s => option(s.index,
      (s.index + 1) + " · X " + s.x + "   Y " + s.y + (s.flip ? " · switch" : s.mixed ? " · mixed" : ""))));
    chooseSite(index);
    $("inspector").showModal();
  }
  function chooseSite(index) {
    focusSite = (index + d.sites.length) % d.sites.length;
    const site = d.sites[focusSite];
    $("location").value = String(focusSite);
    $("back").disabled = $("forward").disabled = d.sites.length === 1;
    $("location-note").innerHTML = "Top of this exact stack in file order " + dot(site.last) + '<b>' +
      esc(groupName(d.labels[site.last],site.last)) + '</b> and in reverse ' + dot(site.first) + '<b>' +
      esc(groupName(d.labels[site.first],site.first)) + '</b>.';
    neighbors = [];
    d.records.forEach((row, i) => {
      const other = d.sites[row.site];
      if (Veil.intersects(site, other, r.diameter)) neighbors.push(i);
    });
    $("stack").textContent = "Same position (" + integer(site.ids.length) + ")";
    $("neighbors").textContent = "Nearby (" + integer(neighbors.length) + ")";
    $("neighbors").disabled = !neighbors.length;
    showNearby = false;
    showRows(0);
  }
  function showRows(page) {
    paging = page;
    $("stack").setAttribute("aria-pressed", String(!showNearby));
    $("neighbors").setAttribute("aria-pressed", String(showNearby));
    $("row-note").textContent = (showNearby ? "Other positions with intersecting circles." : "Rows with exactly these parsed coordinates.") +
      " Percentages show how much of each circle remains visible in the two overlaid plots. Expand a row for all fields.";
    const ids = showNearby ? neighbors : d.sites[focusSite].ids;
    const size = 15, pages = Math.ceil(ids.length / size);
    const body = ids.slice(page * size, (page + 1) * size).map(i => {
      const row = d.records[i];
      const cells = ["file", "reverse"].map(mode => {
        const val = r[mode][i], total = r.footprints[i];
        return '<span>' + esc(percent(val / total)) + '<small>' + Veil.status(val,total) + '</small></span>';
      }).join("");
      return '<details data-id="' + i + '"><summary><span>' + icon("next") + row.row + '</span>' +
        '<b>' + dot(row.g) + '<span>' + esc(groupName(row.group,row.g)) + '</span></b>' + cells + '</summary><dl></dl></details>';
    }).join("");
    $("raw").innerHTML = '<div class="raw-head"><span>Row</span><span>Group</span><span>File</span><span>Reverse</span></div>' + body;
    $("raw").querySelectorAll("details").forEach(el => {
      el.ontoggle = () => {
        const dl = el.querySelector("dl");
        if (!el.open || dl.childElementCount) return;
        const raw = d.table.rows[d.records[+el.dataset.id].row-1];
        dl.innerHTML = d.table.headers.map((name,j) => '<dt>' + esc(name) + '</dt><dd>' +
          esc(raw[j]) + '</dd>').join("");
      };
    });
    $("page-count").textContent = (page+1) + " / " + pages;
    $("earlier").disabled = page === 0;
    $("later").disabled = page + 1 === pages;
    $("inspector").scrollTop = 0;
  }
  $("inspect").onclick = () => inspect(focusSite);
  $("location").onchange = e => chooseSite(+e.target.value);
  $("back").onclick = () => chooseSite(focusSite-1);
  $("forward").onclick = () => chooseSite(focusSite+1);
  $("stack").onclick = () => { showNearby = false; showRows(0); };
  $("neighbors").onclick = () => { showNearby = true; showRows(0); };
  $("earlier").onclick = () => showRows(paging-1);
  $("later").onclick = () => showRows(paging+1);
  $("inspector").onclose = () => { $("raw").replaceChildren(); $("location").replaceChildren(); unmark(); };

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
  $("sample").onclick = () => save(new Blob([Examples[0].csv() + "\n"], {type:"text/csv"}), "shared-trail.csv");
  $("export").onclick = () => {
    $("save-status").textContent = "";
    $("export-description").textContent = "Save the " + (split ? "split groups" : "order comparison") +
      " figure, or download the full order analysis.";
    $("download").showModal();
  };
  document.querySelectorAll(".format").forEach(button => {
    button.onclick = async () => {
      const format = button.dataset.format;
      $("save-status").textContent = "Preparing " + format.toUpperCase() + "…";
      button.disabled = true;
      try {
        const name = "scatter-veil-" + (format === "json" ? "analysis" : split ? "groups" : "orders");
        let blob;
        if (format === "json") {
          blob = new Blob([JSON.stringify(Veil.report(d,r),null,2) + "\n"], { type:"application/json" });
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

  activate(example(0));
})();
