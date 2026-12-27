// Pure functions shared by the browser and the Node tests. All distances are in plot units.
const Veil = (() => {
  "use strict";

  const LIMIT = { bytes: 5 * 1024 * 1024, rows: 12000, columns: 80, cells: 400000, groups: 8 };
  const WIDTH = 480, HEIGHT = 250, MAX_DIAMETER = 24;
  const colors = ["#2356cb", "#f6872e", "#008572", "#9b50a9",
    "#b6304e", "#73a427", "#653f2f", "#569ec1"];
  const integer = n => n.toLocaleString("en-US");

  // A logical record can span lines. Blank physical lines outside quotes are ignored.
  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, "");
    if (/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/.test(text))
      throw Error("Unexpected control character. Choose a plain UTF-8 CSV.");
    let headers, rawHeaders, row = [], field = "", quoted = false, afterQuote = false, started = false;
    const rows = [];
    function endField() {
      row.push(field);
      if (row.length > LIMIT.columns) throw Error("Use at most 80 columns.");
      field = "";
      afterQuote = false;
    }
    function endRow() {
      if (!started) return;
      endField();
      if (!headers) {
        rawHeaders = row;
        headers = row.map(s => s.trim());
        if (headers.length < 3) throw Error("Use a comma-separated header with at least three columns.");
        if (headers.some(s => !s) || new Set(headers).size !== headers.length)
          throw Error("Column names must be non-empty and unique.");
        if (headers.some(s => s.length > 250)) throw Error("Shorten column names to 250 characters or less.");
      } else {
        if (row.length !== headers.length)
          throw Error("Record " + (rows.length + 1) + " has " + row.length + " fields. Expected " + headers.length + ".");
        rows.push(row);
        if (rows.length > LIMIT.rows || rows.length * headers.length > LIMIT.cells)
          throw Error("Use at most 12,000 records and 400,000 data cells. No rows were sampled.");
      }
      row = [];
      started = false;
    }
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch !== '"') field += ch;
        else if (text[i + 1] === '"') { field += '"'; i++; }
        else { quoted = false; afterQuote = true; }
      } else if (ch === "\r" || ch === "\n") {
        endRow();
        if (ch === "\r" && text[i + 1] === "\n") i++;
      } else {
        started = true;
        if (ch === ",") endField();
        else if (afterQuote || (ch === '"' && field))
          throw Error("Unexpected quote or text after a quote near record " + (rows.length + 1) + ".");
        else if (ch === '"') quoted = true;
        else field += ch;
      }
      if (field.length > 32768) throw Error("Shorten fields to 32,768 characters or less.");
    }
    if (quoted) throw Error("A quoted field is missing its closing quote.");
    endRow();
    if (!rows.length) throw Error("Include a header and at least one data record.");
    return { headers, rawHeaders, rows };
  }

  function number(value) {
    const s = value.trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)) return NaN;
    const n = Number(s);
    if (!Number.isFinite(n) || (n === 0 && /[1-9]/.test(s.split(/e/i)[0]))) return NaN;
    return n;
  }

  // Canonicalize the input spelling without first rounding its significand to binary64.
  // 1.200, +12e-1 and .012e2 must agree. Different decimals that happen to round to
  // the same Number must never become an "exact" shared coordinate.
  function decimalKey(raw) {
    const [mantissa, exponent = "0"] = raw.trim().toLowerCase().split("e");
    const [whole, part = ""] = mantissa.replace(/^[+-]/, "").split(".");
    const digits = (whole + part).replace(/^0+/, "");
    if (!digits) return "0";
    let end = digits.length;
    while (digits[end - 1] === "0") end--;
    const power = Number(exponent) - part.length + digits.length - end;
    return (mantissa.startsWith("-") ? "-" : "") + digits.slice(0, end) + "e" + power;
  }

  function checkCoordinate(seen, axis, row, value, raw) {
    const advice = " Subtract an offset or rescale the original values before importing.";
    if (Math.abs(value) > Number.MAX_SAFE_INTEGER)
      throw Error(axis + " at row " + row + " exceeds the safe integer range." + advice);
    const prior = seen.get(value), key = decimalKey(raw);
    if (!prior) seen.set(value, { row, key });
    else if (key !== prior.key)
      throw Error(axis + " loses precision. Different values on rows " + prior.row + " and " + row +
        " round to the same number." + advice);
  }

  function suggest({ headers, rows }) {
    const cols = headers.map((name, i) => {
      let numeric = 0;
      const unique = new Set();
      for (const row of rows) {
        const value = row[i].trim();
        if (value && unique.size <= LIMIT.groups) unique.add(value);
        if (Number.isFinite(number(value))) numeric++;
      }
      return { i, name, numeric, count: unique.size };
    });
    const byGroup = c => (c.count && c.count <= LIMIT.groups ? 8 : 0)
      + (/^(group|class|category|origin|species|label|color|route)$/i.test(c.name) ? 4 : 0)
      + (c.numeric === 0 ? 2 : 0) + (c.count > 1 ? 1 : 0);
    const group = cols.slice().reverse().sort((a,b) => byGroup(b) - byGroup(a))[0].i;
    const axes = cols.filter(c => c.i !== group).sort((a,b) => b.numeric - a.numeric);
    return [axes[0].i, axes[1].i, group];
  }

  function axis(values, length, target) {
    const min = Math.min(...values), max = Math.max(...values);
    if (min === max) return { min, max, project: () => length / 2, ticks: [[length / 2, String(min)]] };
    const range = max - min;
    if (!Number.isFinite(range) || range < 1e-300 ||
        range / Math.max(Math.abs(min), Math.abs(max)) < 1e-6)
      throw Error("Subtract a common offset or rescale the axis values to preserve tick precision.");
    const project = n => (n - min) / range * length;
    const power = 10 ** Math.floor(Math.log10(range / target));
    const step = [1, 2, 2.5, 5, 10].map(k => k * power)
      .find(k => k >= range / target * 0.88);
    const ticks = [];
    for (let i = Math.ceil(min / step - 1e-8); i <= Math.floor(max / step + 1e-8); i++) {
      const value = +(i * step).toPrecision(10);
      const label = String(value).length > 8 ? value.toExponential().replace("e+", "e") : String(value);
      ticks.push([project(value), label]);
    }
    return { min, max, project, ticks };
  }

  // Group by parsed numerical coordinates before projecting. Order within a site is file order.
  function prepare(table, columns) {
    const [x, y, c] = columns;
    if (new Set(columns).size !== 3 || columns.some(i => !table.headers[i]))
      throw Error("Choose separate columns for X, Y and group.");
    const records = [], skipped = [], siteMap = new Map(), names = new Set();
    const seenX = new Map(), seenY = new Map();
    table.rows.forEach((raw, index) => {
      const a = number(raw[x]), b = number(raw[y]), group = raw[c].trim();
      if (!Number.isFinite(a) || !Number.isFinite(b) || !group) {
        const fields = [];
        if (!Number.isFinite(a)) fields.push("X");
        if (!Number.isFinite(b)) fields.push("Y");
        if (!group) fields.push("group");
        skipped.push({ row: index + 1, fields });
        return;
      }
      checkCoordinate(seenX, "X", index+1, a, raw[x]);
      checkCoordinate(seenY, "Y", index+1, b, raw[y]);
      if (group.length > 250) throw Error("Shorten group labels to 250 characters or less.");
      names.add(group);
      if (names.size > LIMIT.groups) throw Error("More than 8 groups. Choose a categorical column or subset the file.");
      const key = a + "," + b;
      if (!siteMap.has(key)) siteMap.set(key, { x: a, y: b, ids: [], index: siteMap.size });
      const site = siteMap.get(key);
      site.ids.push(records.length);
      records.push({ row: index + 1, group, site: site.index });
    });
    if (!records.length) throw Error("No usable rows. Choose two numeric columns and a non-empty group.");
    const labels = [...names].sort();
    const sites = [...siteMap.values()];
    const xAxis = axis(sites.map(s => s.x), WIDTH, 6);
    const yAxis = axis(sites.map(s => s.y), HEIGHT, 5);
    for (const r of records) r.g = labels.indexOf(r.group);
    for (const s of sites) {
      s.px = xAxis.project(s.x);
      s.py = HEIGHT - yAxis.project(s.y);
      s.first = records[s.ids[0]].g;
      s.last = records[s.ids.at(-1)].g;
      s.mixed = s.ids.some(i => records[i].g !== s.first);
      s.flip = s.first !== s.last;
    }
    const counts = {
      rows: records.length, positions: sites.length,
      repeated: sites.filter(s => s.ids.length > 1).length,
      mixed: sites.filter(s => s.mixed).length, flips: sites.filter(s => s.flip).length
    };
    return { records, skipped, sites, labels, counts, xAxis, yAxis, columns, table };
  }

  // Both orders store original eligible row indices, from bottom to top. In a preview
  // only the selected group moves. Neither block is reversed, even within a stack.
  function orders(data, target) {
    const ids = data.records.map((_, i) => i);
    if (target === null) return { file: ids, reverse: ids.slice().reverse() };
    if (!Number.isInteger(target) || !data.labels[target]) throw Error("Unknown group.");
    const chosen = [], others = [];
    for (const id of ids) (data.records[id].g === target ? chosen : others).push(id);
    return { file: chosen.concat(others), reverse: others.concat(chosen) };
  }

  // Scan lines of square sample cells. Count each covered sample once, including
  // multiway intersections. The same order arrays drive the SVG and exact stacks.
  function measure(data, diameter, scale = 4, target = null) {
    if (!Number.isInteger(diameter) || diameter < 2 || diameter > MAX_DIAMETER ||
        ![4, 8].includes(scale)) throw Error("Unsupported diameter or sampling grid.");
    const { records, sites, labels } = data;
    const pad = MAX_DIAMETER / 2, radius = diameter * scale / 2;
    const width = (WIDTH + 2 * pad) * scale, height = (HEIGHT + 2 * pad) * scale;
    const file = new Uint32Array(records.length), reverse = new Uint32Array(records.length);
    const footprints = new Uint32Array(records.length);
    const lines = Array.from({length: height}, () => []);
    const centers = sites.map(s => ({ x: (s.px + pad) * scale, y: (s.py + pad) * scale }));
    const order = orders(data, target);
    const tops = { file: new Uint32Array(sites.length), reverse: new Uint32Array(sites.length) };
    for (const mode of ["file", "reverse"])
      for (const i of order[mode]) tops[mode][records[i].site] = i;
    for (const i of order.file) {
      const { y } = centers[records[i].site];
      const start = Math.max(0, Math.ceil(y - radius - 0.5));
      const end = Math.min(height - 1, Math.floor(y + radius - 0.5));
      for (let j = start; j <= end; j++) lines[j].push(i);
    }
    const first = new Int32Array(width), last = new Int32Array(width);
    const lo = new Uint16Array(records.length), hi = new Uint16Array(records.length);
    // Interval events per group recover overlaps that neither endpoint reveals (A,B,A).
    // The small display mask holds three sample counts per plot pixel, each <= 8².
    const events = labels.map(() => new Int16Array(width + 1));
    const exclusive = new Uint32Array(labels.length), covered = new Uint32Array(labels.length);
    const layers = new Uint8Array(width);
    const mask = new Uint8Array(width * height * 3 / scale ** 2);
    let union = 0, changed = 0, shared = 0;
    for (let j = 0; j < height; j++) {
      const line = lines[j];
      if (!line.length) continue;
      first.fill(-1);
      last.fill(-1);
      layers.fill(0);
      const active = new Set();
      for (const id of line) {
        const { x, y } = centers[records[id].site];
        const dx = Math.sqrt(Math.max(0, radius ** 2 - (j + 0.5 - y) ** 2));
        lo[id] = Math.max(0, Math.ceil(x - dx - 0.5));
        hi[id] = Math.min(width, Math.floor(x + dx - 0.5) + 1);
        footprints[id] += hi[id] - lo[id];
        last.fill(id, lo[id], hi[id]);
        const group = records[id].g, diff = events[group];
        active.add(group);
        diff[lo[id]]++;
        diff[hi[id]]--;
      }
      for (const group of active) {
        const diff = events[group];
        let count = 0, widthCovered = 0;
        for (let k = 0; k < width; k++) {
          count += diff[k];
          if (count > 0) { layers[k]++; widthCovered++; }
        }
        covered[group] += widthCovered;
        diff.fill(0);
      }
      if (target === null) {
        for (let k = line.length - 1; k >= 0; k--) {
          const id = line[k];
          first.fill(id, lo[id], hi[id]);
        }
      } else {
        // Repaint the leading block on top, in its original order.
        first.set(last);
        for (const id of line) {
          if (records[id].g !== target) break;
          first.fill(id, lo[id], hi[id]);
        }
      }
      const maskRow = Math.floor(j / scale) * (width / scale);
      for (let k = 0; k < width; k++) {
        const a = last[k], b = first[k];
        if (a === -1) continue;
        union++;
        file[a]++;
        reverse[b]++;
        const flip = records[a].g !== records[b].g;
        if (flip) changed++;
        if (layers[k] > 1) shared++;
        else exclusive[records[a].g]++;
        const channel = flip ? 0 : layers[k] > 1 ? 1 : 2;
        mask[3 * (maskRow + Math.floor(k / scale)) + channel]++;
      }
    }
    function emptyStats() { return { hidden: 0, partial: 0, clear: 0, visible: 0 }; }
    const groups = labels.map((label, i) => ({
      label, rows: 0, footprint: 0, file: emptyStats(), reverse: emptyStats(),
      minAreaSamples: exclusive[i], maxAreaSamples: covered[i]
    }));
    records.forEach(({ g }, i) => {
      const group = groups[g];
      group.rows++;
      group.footprint += footprints[i];
      for (const [stats, n] of [[group.file, file[i]], [group.reverse, reverse[i]]]) {
        stats.visible += n;
        stats[status(n, footprints[i])]++;
      }
    });
    return { diameter, scale, union, changed, shared, mask, file, reverse, footprints, groups, target, order, tops };
  }

  function status(visible, footprint) {
    return visible === 0 ? "hidden" : visible === footprint ? "clear" : "partial";
  }

  // Distinct neighbors with positive geometric intersection, excluding tangent disks.
  function intersects(site, other, diameter) {
    const tolerance = 4 * Number.EPSILON * Math.max(WIDTH, HEIGHT);
    return site !== other &&
      Math.hypot(site.px - other.px, site.py - other.py) < diameter - tolerance;
  }

  // This report leaves out unused source fields; it still contains potentially sensitive data.
  function report(data, result, view = result, split = false) {
    if (result.target !== null) throw Error("Original orders required for the report.");
    const { labels, sites, counts, records, columns, table, skipped } = data;
    const { scale, diameter, union, changed, shared, groups, footprints, file, reverse } = result;
    function panel(mode) {
      return {
        rowOrder: view.order[mode].map(i => records[i].row),
        visibleSamplesByRecord: Array.from(view[mode]),
        visibleSamplesByGroup: view.groups.map(g => g[mode].visible)
      };
    }
    return {
      format: "scatter-veil/1",
      view: view.target === null ? { mode: split ? "split" : "compare" } : {
        mode: "endpoints", group: labels[view.target], changedGroupSamples: view.changed,
        drawFirst: panel("file"), drawLast: panel("reverse")
      },
      columns: { x: table.headers[columns[0]], y: table.headers[columns[1]], group: table.headers[columns[2]] },
      inputRows: table.rows.length, skipped, counts,
      plot: {
        width: WIDTH, height: HEIGHT, diameter, scale,
        xDomain: [data.xAxis.min, data.xAxis.max], yDomain: [data.yAxis.min, data.yAxis.max],
        method: "Linear min to max, Y up, constants centered. Opaque disks with no clipping. " +
          "Area counts use square grid cell centers at (i+0.5)/scale from the top left. " +
          "Divide counts by scale squared for square plot units. File draws the last record on top. " +
          "Each group reaches its minimum on exclusive samples when drawn first and its maximum " +
          "on all its covered samples when drawn last. Intermediate shares may be unattainable."
      },
      unionSamples: union, changedGroupSamples: changed, changedGroupShare: changed / union,
      multiGroupSamples: shared, multiGroupShare: shared / union,
      multiGroupUnchangedSamples: shared - changed,
      groups: groups.map((g, i) => ({
        ...g, color: colors[i], rowShare: g.rows / records.length,
        minAreaShare: g.minAreaSamples / union, maxAreaShare: g.maxAreaSamples / union,
        fileAreaShare: g.file.visible / union, reverseAreaShare: g.reverse.visible / union,
        areaShareDeltaPP: (g.reverse.visible - g.file.visible) * 100 / union
      })),
      positions: sites.map(s => ({
        x: s.x, y: s.y, rows: s.ids.map(i => records[i].row), mixed: s.mixed,
        fileGroupAtSameXY: labels[s.last], reverseGroupAtSameXY: labels[s.first], flip: s.flip
      })),
      records: records.map((r, i) => ({
        row: r.row, x: sites[r.site].x, y: sites[r.site].y, group: r.group,
        sourceX: table.rows[r.row-1][columns[0]], sourceY: table.rows[r.row-1][columns[1]],
        footprint: footprints[i], fileVisible: file[i], reverseVisible: reverse[i],
        fileStatus: status(file[i], footprints[i]), reverseStatus: status(reverse[i], footprints[i])
      }))
    };
  }

  // Keep a logical source record per row, even across exclusions or identical
  // measurements. Never expand a stack into all pairs of observations.
  function selectRows(data, scope = "all", position) {
    const { records, sites, skipped, table } = data;
    const entry = id => ({ row:records[id].row, id });
    if (scope === "position") {
      if (!Number.isInteger(position) || !sites[position]) throw Error("Unknown position.");
      return sites[position].ids.map(entry);
    }
    if (scope === "repeated")
      return records.flatMap((r,id) => sites[r.site].ids.length > 1 ? [entry(id)] : []);
    if (scope !== "all") throw Error("Unknown row selection.");
    const rows = Array(table.rows.length);
    records.forEach((r,id) => { rows[r.row-1] = entry(id); });
    for (const skip of skipped) rows[skip.row-1] = skip;
    return rows;
  }

  // User strings never start a cell. Prefix even empty, numeric or formula-like
  // values. Escape delimiters, quotes, line breaks, literal % and trailing
  // whitespace (some readers trim headers, including our own input parser).
  // Remove the fixed prefix and percent-decode once to recover the source text.
  const encodeField = s => s.replace(/[%,";|\t\r\n\u0085\u2028\u2029]|\s$/g, encodeURIComponent);

  function rowCSV(data, base, view = base, { scope = "all", position, columns = [], split = false } = {}) {
    const { records, sites, table } = data;
    const rows = selectRows(data, scope, position);
    if (!rows.length) throw Error("No rows in this selection.");
    if (new Set(columns).size !== columns.length ||
        columns.some(i => !Number.isInteger(i) || !table.headers[i])) throw Error("Invalid source columns.");
    if (base.target !== null || base.diameter !== view.diameter || base.scale !== view.scale ||
        (split && view.target !== null)) throw Error("Incompatible plot settings.");

    const preview = view.target !== null;
    const panels = [["file", base, "file"], ["reverse", base, "reverse"]];
    if (preview) panels.push(["first", view, "file"], ["last", view, "reverse"]);
    // Invert the full draw orders once. A subset still describes the original plot.
    const ranks = panels.map(([,result,mode]) => {
      const rank = new Uint32Array(records.length);
      result.order[mode].forEach((id,i) => { rank[id] = i + 1; });
      return rank;
    });
    const source = table.rawHeaders || table.headers;
    const header = ["row", "position_id", "same_xy_count", "group_id", "mixed_xy", "excluded_reason",
      ...panels.map(([name]) => name + "_status"), "footprint_samples",
      ...panels.flatMap(([name]) => [name + "_visible_samples", name + "_top_row", name + "_rank"]),
      "view", "target_group_id", "diameter_px", "grid", "x_column", "y_column", "group_column",
      "input_rows", "scope", "format", ...columns.map(i => "source_" + (i+1) + ":" + encodeField(source[i]))];
    const settings = [preview ? "endpoints" : split ? "split" : "compare", preview ? view.target+1 : "",
      base.diameter, base.scale, ...data.columns.map(i => i+1), table.rows.length, scope, "scatter-veil-rows/1"];
    const lines = [header.join(",")];
    for (const {row, id, fields} of rows) {
      const raw = table.rows[row-1], values = [row];
      if (fields) {
        const reasons = fields.map(field => {
          const column = data.columns[["X","Y","group"].indexOf(field)];
          return (raw[column].trim() ? "invalid_" : "missing_") + field.toLowerCase();
        });
        values.push("", "", "", "", reasons.join(" "), ...panels.map(() => "excluded"),
          "", ...Array(3 * panels.length).fill(""));
      } else {
        const record = records[id], site = sites[record.site], total = base.footprints[id];
        values.push(site.index+1, site.ids.length, record.g+1, Number(site.mixed), "",
          ...panels.map(([,result,mode]) => status(result[mode][id], total)), total);
        panels.forEach(([,result,mode],i) =>
          values.push(result[mode][id], records[result.tops[mode][site.index]].row, ranks[i][id]));
      }
      values.push(...settings, ...columns.map(i => "text:" + encodeField(raw[i])));
      lines.push(values.join(","));
    }
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  }

  return { LIMIT, WIDTH, HEIGHT, MAX_DIAMETER, colors, integer, parseCSV, number, suggest, prepare,
    measure, status, intersects, report, selectRows, rowCSV };
})();
if (typeof module !== "undefined") module.exports = Veil;
