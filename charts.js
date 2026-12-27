// The on-screen plot and both figure formats use this same SVG coordinate system.
const Charts = (() => {
  "use strict";
  const { WIDTH, HEIGHT, integer, colors } = Veil;
  const left = 72, top = 18, width = 582, height = 324;
  const esc = value => String(value).replace(/[&<>"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  function short(s, n) {
    const chars = Array.from(s);
    return chars.length <= n ? s : chars.slice(0,n-5).join("") + "…" + chars.slice(-4).join("");
  }
  function groupName(s, i) {
    const chars = Array.from(s);
    if (chars.length <= 15) return s;
    return "[" + (i+1) + "] " + chars.slice(0,2).join("") + "…" + chars.slice(-8).join("");
  }
  function percent(fraction) {
    if (fraction === 0 || fraction === 1) return fraction * 100 + "%";
    if (fraction < 0.0005) return "<0.1%";
    if (fraction > 0.9995) return ">99.9%";
    return (100 * fraction).toFixed(1) + "%";
  }
  function label(x, y, s, size = 14, opts = "") {
    return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" ' + opts + '>' + esc(s) + '</text>';
  }
  const center = 'text-anchor="middle"';
  const bold = 'font-weight="600"';
  const muted = 'fill="#556173"';
  function groupLabel(x, y, s, i, size, maxWidth) {
    const ctx = document.createElement("canvas").getContext("2d");
    ctx.font = "bold " + size + "px Arial, sans-serif";
    const text = ctx.measureText(s).width <= maxWidth ? s : groupName(s,i);
    const measured = Math.min(maxWidth,ctx.measureText(text).width);
    const fit = measured > 0 ? ' textLength="' + measured + '" lengthAdjust="spacingAndGlyphs"' : "";
    return label(x,y,text,size,bold + fit);
  }

  function axes(d) {
    const xName = d.table.headers[d.columns[0]], yName = d.table.headers[d.columns[1]];
    let grid = "", text = "";
    for (const [px, str] of d.xAxis.ticks) {
      const x = left + px;
      grid += "M" + x + " " + top + "v" + HEIGHT;
      const fit = str.length > 9 ? ' textLength="58" lengthAdjust="spacingAndGlyphs"' : "";
      text += label(x, 293, str, str.length > 8 ? 10 : 13, center + fit +
        (str.length <= 5 ? ' class="tick"' : ''));
    }
    for (const [py, str] of d.yAxis.ticks) {
      const y = top + HEIGHT - py;
      grid += "M" + left + " " + y + "h" + WIDTH;
      const fit = str.length > 5 ? ' textLength="34" lengthAdjust="spacingAndGlyphs"' : "";
      text += label(left - 16, y + 4.5, str, 13, 'text-anchor="end"' + fit +
        (str.length <= 3 ? ' class="tick"' : ''));
    }
    text += label(left + WIDTH / 2, 317, short(xName, 27), 14, center + ' ' + bold);
    text += label(0, 0, short(yName, 16), 14, center + ' ' + bold +
      ' transform="translate(14 ' + (top + HEIGHT / 2) + ') rotate(-90)"');
    return '<path d="' + grid + '" stroke="#e2e6ee" stroke-width="1" fill="none"/><g ' + muted + '>' + text + '</g>';
  }

  function plot(d, r, mode) {
    const facet = typeof mode === "number";
    const circles = [];
    for (const id of r.order[facet ? "file" : mode]) {
      const row = d.records[id];
      if (facet && row.g !== mode) continue;
      const s = d.sites[row.site];
      // A lower disk at the exact same center cannot contribute to the surface.
      // Keep its geometry in the vector file, but avoid antialiased color fringes.
      const buried = !facet && r.tops[mode][row.site] !== id;
      circles.push('<circle cx="' + (left + s.px) + '" cy="' + (top + s.py) +
        '" r="' + r.diameter / 2 + '" fill="' + colors[row.g] + '"' + (buried ? ' visibility="hidden"' : '') + '/>');
    }
    return '<g font-family="Arial, sans-serif">' + axes(d) + circles.join("") + '</g>';
  }

  function title(d, mode, target = null) {
    if (target !== null)
      return groupName(d.labels[target],target) + (mode === "file" ? " underneath" : " on top");
    return mode === "file" ? "File order" : mode === "reverse" ? "Reversed order" : groupName(d.labels[mode], mode);
  }

  function modes(d, split) {
    return split ? d.labels.map((_, i) => i) : ["file", "reverse"];
  }

  // Vector figures have no scripts, links, external fonts, or raw unselected fields.
  function figure(d, r, split) {
    const panels = modes(d, split);
    const grid = panels.length > 1 ? 2 : 1;
    const blockHeight = split ? 400 : 426 + 24 * d.labels.length;
    const w = grid * 616 + 44;
    const h = (split ? 130 : 156) + blockHeight * Math.ceil(panels.length / grid);
    const groupColumn = short(d.table.headers[d.columns[2]], grid === 1 ? 12 : 25);
    const caption = split ? "Each group shown separately" :
      r.target !== null ? "Draw one group first and last" : "File order vs. reversed order";
    let content = label(36, 44, caption, 29, bold)
      + label(36, 73, integer(d.counts.rows) + " rows  ·  " + integer(d.counts.positions) +
        " positions  ·  Grouped by " + groupColumn, 16, muted);
    panels.forEach((mode, n) => {
      const x = 22 + (n % grid) * 616, y = 98 + Math.floor(n / grid) * blockHeight;
      content += '<g transform="translate(' + x + ' ' + y + ')">';
      if (split) {
        content += '<circle cx="22" cy="14" r="8" fill="' + colors[n] + '"/>' +
          groupLabel(40, 21, d.labels[mode], mode, 21, 420) +
          label(595, 21, integer(r.groups[n].rows) + " rows", 16, 'text-anchor="end"');
      } else {
        content += label(14, 21, title(d, mode, r.target), 21, bold);
      }
      content += '<g transform="translate(14 39)">' + plot(d, r, mode) + '</g>';
      if (!split) {
        let cursor = 32;
        for (const [i, g] of r.groups.entries()) {
          const length = 550 * g[mode].visible / r.union, ly = 416 + 24 * i;
          content += '<rect x="' + cursor + '" y="382" width="' + length + '" height="9" fill="' + colors[i] + '"/>';
          content += '<circle cx="39" cy="' + (ly-5) + '" r="6" fill="' + colors[i] + '"/>';
          content += groupLabel(55, ly, g.label, i, 15, 242)
            + label(315, ly, percent(g.rows / d.counts.rows) + " of rows", 15, muted)
            + label(582, ly, percent(g[mode].visible / r.union) + " of area", 15, 'text-anchor="end" ' + bold);
          cursor += length;
        }
      }
      content += '</g>';
    });
    if (!split) {
      const focus = r.target !== null ? "These are the selected group's limits. Some intermediate shares may be impossible." :
        "Reversal can leave a group hidden in both views.";
      content += label(36, h - 47, percent(r.shared / r.union) + " of marked area has multiple groups.  " + focus, 14, muted);
    }
    const detail = split ? "Within-group overlap remains" :
      percent(r.changed / r.union) + " of marked area changes group  ·  Estimated on a " + r.scale + " × " + r.scale + " grid per px";
    content += label(36, h - 22, detail + "  ·  " + r.diameter + " px diameter  ·  480 × 250 px axes", 14, muted);
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h +
      '" viewBox="0 0 ' + w + ' ' + h + '" font-family="Arial, sans-serif" fill="#172337">' +
      '<title>' + caption + '</title><rect width="100%" height="100%" fill="#ffffff"/>' + content + '</svg>';
  }
  return { left, top, width, height, percent, short, groupName, esc, modes, title, axes, plot, figure };
})();
