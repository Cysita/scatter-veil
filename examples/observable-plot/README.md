# One dot, four observations

[Try it online](https://cysita.github.io/scatter-veil/examples/observable-plot/) · [Offline HTML](https://github.com/Cysita/scatter-veil/releases/download/v1.1.0/scatter-veil-v1.1.0-observable-plot.html) · [Synthetic CSV](readings.csv) · [Scatter Veil](../../README.md) · [Open the main app](https://cysita.github.io/scatter-veil/)

At minute 15, four observations share a temperature of 22 °C. File order puts row 14 (sun) on top. **Reversed** puts row 11 (shade) on top. Neither order reveals rows 12 and 13. Both record the same cloud conditions and 18.4 klx of light. Only their source row numbers differ.

Open `index.html` directly in a browser. The file includes the chart, data, interaction and license notices. It needs no server, CDN or install. It makes no background requests and stores no session data.

- Select a dot, use the previous and next buttons, or Tab to the plot and use the arrow keys. Positions are ordered by time, then temperature. Home and End go to the first and last positions.
- Try the nearby dot at **17 min, 22 °C** (row 15). Step left twice to see **15 min, 20 °C** (row 16). Each matches only one coordinate.
- The link beside the row count opens the selection, draw order and language in a new tab. For example, [open the reversed stack](https://cysita.github.io/scatter-veil/examples/observable-plot/#row=11&order=reverse&lang=en).
- To check the CSV in the [main app](../../index.html), set X to `minute`, Y to `temperature` and Group to `condition`. Expect **26 rows, 23 positions and 3 groups**. Row numbers start at 1 after the header. Light is measured in kilolux.

## Reuse the pattern

Expand **Group coincident points in Observable Plot** and copy the five-row example into a browser script with Plot 0.6.19 loaded. It uses `Plot.dot` for the original rows and `Plot.tip(points, Plot.pointer(…))` for one target per numeric pair. Each target keeps the full list of matching rows. The tip can show both identical records.

For your data, assign source row numbers before filtering or sorting. Pass finite numeric `x` and `y` fields into `groupXY`. Change the fixed example domains, colors and tip text to match your data. Invalid coordinates are skipped. Equality is on JavaScript numbers before projection. No rounding, screen-distance clustering or deduplication is applied.

The offline chart uses the same grouping function. [The build script](build.mjs) renders all 26 rows with `Plot.dot`. Browser code reorders those SVG circles and picks the nearest center within 22 CSS pixels. That distance only affects picking. The selected group always comes from exact data coordinates. This is one approach to [coincident points](https://github.com/observablehq/plot/issues/1621), independent of changes to the [pointer transform](https://observablehq.github.io/plot/interactions/pointer).

## Rebuild the SVG

With Node.js 22+ and npm, run inside this directory.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
```

The first install needs registry access or a populated npm cache. With that cache, add `--offline` to `npm ci`. The build checks the fixed CSV fixture and replaces only the marked SVG and notice block in `index.html`. Keep the rest of the HTML when rebuilding. The CSV reader is specific to these four unquoted fields.

[Observable Plot 0.6.19](https://github.com/observablehq/plot/tree/v0.6.19) and [LinkeDOM 0.18.15](https://www.npmjs.com/package/linkedom/v/0.18.15) are ISC-licensed build dependencies. Their notices are embedded in the HTML. No library bundle is distributed. This independent [Scatter Veil](../../README.md) example by Cysita uses synthetic data and was built with AI assistance. [MIT license](../../LICENSE).

## 简体中文

双击 [index.html](index.html#row=11&order=file&lang=zh) 即可离线使用。点右上角「中文」切换语言。第 15 分钟、22 °C 处有四条记录。切换绘制顺序，顶层会在第 14 行和第 11 行之间变化。第 12、13 行的观测值完全一样，两行都保留。第 15 行温度相同、时间不同，第 16 行时间相同、温度不同。这两行各占一个位置。

点选散点或聚焦图表后用方向键切换。行数旁的按钮可在新标签页打开当前选择。展开下方说明可复制原生 Plot 分组提示示例。下载 CSV 后，可在[主工具](../../index.html)中用 `minute`、`temperature`、`condition` 依次作为横轴、纵轴和分组，得到 26 条记录、23 个位置、3 组。示例由 Cysita 使用 AI 协助制作，数据均为合成。
