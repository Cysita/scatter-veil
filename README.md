# Scatter Veil

**Same data, different picture.** Reverse a scatterplot’s drawing order and measure which groups disappear. Open your own CSV, inspect the records underneath a mark, and export the comparison or a figure with separate panels.

**[Try the live demo](https://cysita.github.io/scatter-veil/)** · **[Download the offline ZIP](https://github.com/Cysita/scatter-veil/releases/download/v1.0.0/scatter-veil-v1.0.0-offline.zip)** · [Release notes](https://github.com/Cysita/scatter-veil/releases/tag/v1.0.0) · [简体中文](#简体中文) · [Four-row CSV](examples/four-rows.csv) · [How it counts](#how-it-counts)

![A real Scatter Veil session. Each team has 480 rows. North covers 16.2% of the marked surface in file order and 82.6% in reverse.](docs/compare.png)

Both teams supply **half the rows**. In this synthetic example, reversing only the order changes the top group on **66.4% of the marked area**. The blue and orange disks have identical diameters in both panels.

## Open it

1. Open the [live demo](https://cysita.github.io/scatter-veil/) or extract the offline ZIP and double-click `index.html`. Keep the neighboring files together. The ZIP includes two sample CSVs in `examples/`. No install, build, account or server is needed.
2. Choose **Open CSV** or drop a file. Select X, Y and group, check excluded rows, then choose **Draw charts**. The pencil opens the column picker again.
3. Click a mark to inspect the nearest center. **Same position** lists exact matches. **Nearby** lists other centers whose disks intersect it. Expand a row for the original fields. With a chart focused, use the arrow keys and Enter.
4. Try a smaller diameter for nearby points. **Split groups** removes cross-group coverage on the same axes. Within-group duplicates still need counts or another encoding.
5. **Export** saves the current figure as SVG or a 2× PNG. JSON always describes both overlaid orders, even in split view. It includes row numbers, source X/Y strings, exact stacks, exclusions, plot settings and sample counts.

## Three checks before publication

| Try this demo | What to look for |
| --- | --- |
| [Four rows](examples/four-rows.csv) | A and B each have two rows. Both occur at (1, 1). The other two positions are separate. A takes one of three disks in file order and two in reverse. |
| Near misses | No coordinates repeat. Two centers are 6 plot pixels apart. At 12 px diameter about 10.7% of the surface changes group on the default grid. At 2 px it falls to zero. |
| Hidden middle | A, B, A share one position. Both plots show A. **Overlap map** finds that 100% of the marked area contains multiple groups. B appears in **Split groups**. |

The main [Shared trail CSV](examples/shared-trail.csv) contains 320 shared waypoints and 160 additional readings per team, sorted by team. The fictional route and all examples are generated locally by [examples.js](examples.js). They illustrate failure modes and make no claim about their prevalence.

## How it counts

The two views use every eligible row, the same color assignment and the same linear axes. File order draws the last eligible row on top. Reversed order draws the first one on top.

| Quantity | Definition |
| --- | --- |
| Row share | Group rows divided by all eligible rows. |
| Exact positions | Distinct numeric (X, Y) pairs. A mixed position has more than one group. A switch means the **first and last rows at that pair** have different groups. Nearby circles are ignored for this count. |
| Hidden, partial, clear | For each row, zero, some or all samples inside its disk remain visible. A later disk from the same group can also hide it. |
| Visible area share | Visible samples of the group divided by all covered samples. The denominator is the union of the disks. Each covered location counts once. The change column is reversed minus file share in percentage points. |
| Area changing group | Fraction of the union where the visible groups differ between orders. Opposite changes at different locations can cancel in group totals. |
| Mixed area | Fraction of the union covered by at least two groups. The map separates switches from locations that stay mixed with the same group on top. |

The centers span **480 × 250 plot pixels**, from observed minima to maxima. A constant axis is centered. Equal opaque disks have diameters of 2–24 plot pixels, without outlines or clipping. Scaling the page scales the entire figure. The analysis stays fixed.

[analysis.js](analysis.js) samples each plot pixel on a regular 4 × 4 or 8 × 8 grid. A center at `((i + 0.5) / k, (j + 0.5) / k)` counts when its squared distance from a disk center is at most the squared radius. The scan includes space beyond the outermost centers. The first and last covering rows give both orders. Per-group interval counts find mixed locations even if a middle layer never shows. Divide area sample counts by `k²` for square plot pixels.

**Area and visibility are estimates.** Very thin edges can be missed. In *Near misses*, the two circles have radius 6 and center distance 6. Their analytic overlap is `24π − 18√3 ≈ 44.22` square plot pixels. The 4 × 4 grid gives 43.75 and 8 × 8 gives 44.125. This example gives no general error bound. Antialiasing can change screen appearance. The inspector uses geometric neighbors, excluding tangencies within floating-point precision.

This is a sensitivity check under a specified rendering model. Match your plotting order and relative marker size before interpreting the result. Different axis ranges, aspect ratios, log scales, strokes, varying sizes and transparency can change coverage. Neither order is guaranteed representative. A zero change can still hide groups.

## Data and privacy

- Use a UTF-8, comma-separated file with at least three unique, non-empty headers. Quoted fields, doubled quotes and embedded newlines are supported. Empty physical lines outside quotes are ignored. Record numbers start at 1 after the header.
- X and Y accept finite decimal or scientific notation. Blank or invalid coordinates and empty groups are excluded with a preview and listed in JSON. Group labels are trimmed, case-sensitive and sorted by JavaScript string order for consistent colors.
- Coordinates use double precision. Magnitudes above 9,007,199,254,740,991, distinct decimals that round to the same number on an axis, and ranges too narrow for the tick labels are blocked. For nanosecond timestamps, subtract an origin **before** converting to floating point. The app cannot recover digits already lost upstream.
- Limits are 5 MiB, 12,000 records, 80 columns, 400,000 data cells and 8 groups. Headers and group names allow 250 characters, fields 32,768 UTF-16 code units. Long labels may be abbreviated in figures. Long group abbreviations include an index and suffix. Full labels remain in the breakdown and JSON.
- The live demo loads its files from GitHub Pages. The offline ZIP works without a network connection. The app processes your CSV in the browser and uses no analytics or persistent storage. A loaded file stays available when you switch to a demo. Reload or close the tab to clear the session. Exports can reveal sensitive observations, including obscured rows in vector figures. Check files before sharing.

## Reproduce and test

Run the numerical and CSV tests with Node.js 18 or newer. No npm dependencies are required.

```sh
node --test tests/analysis.test.js
```

The suite includes an independent sample-by-sample implementation, a continuous lens check, input reversal, precision collisions, cancellation and same-group overlap. For optional browser checks, use an environment with Python, [Playwright](https://playwright.dev/python/) and its Chromium installed.

```sh
python tests/browser.py
```

The browser test opens the local file offline, exercises the file picker, keyboard and touch paths, reads actual downloads and checks long labels at phone and tablet widths.

For an external cross-check, open the [pinned Seaborn MPG CSV](https://github.com/mwaskom/seaborn-data/blob/2fae127e7dfdb4080e82396c47194c3acb22c86f/mpg.csv) separately. Select `model_year`, `cylinders` and `origin`. The 398 rows give **43 positions, 19 mixed and 12 switches**. The file is not bundled or fetched by the app.

## Background

The [Cross Validated question about z-order bias](https://stats.stackexchange.com/questions/11984/how-can-i-remove-the-z-order-bias-of-a-coloured-scatter-plot) asks how to handle points hidden by later groups. [Datashader’s Plotting Pitfalls](https://datashader.org/user_guide/Plotting_Pitfalls.html#overplotting) illustrates how equally frequent groups can look unequal. Scatter Veil turns that comparison into a local check on a particular CSV, down to the contributing rows.

## 简体中文

直接[在线试用](https://cysita.github.io/scatter-veil/)，或[下载离线包](https://github.com/Cysita/scatter-veil/releases/download/v1.0.0/scatter-veil-v1.0.0-offline.zip)，完整解压后双击 `index.html`，无需安装。点 **Open CSV** 选择本地文件，指定 X、Y 和类别列，核对排除行后绘图。两张图只改变绘制顺序。点选散点可查看同坐标原始记录和相交的邻近记录。

**样本占比、同坐标重复和可见面积是三个不同的量。** 两图看起来相同也可能有整组被盖住。试试 *Hidden middle*，再打开 **Overlap map** 或 **Split groups**。面积以固定绘图区内的等大实心圆估算，可用 8 × 8 网格复核。对纳秒时间戳请先用整数减去起点，再导入。文件仅在本地处理，分享 SVG 或 JSON 前请检查其中的观测值。

[MIT License](LICENSE) © Cysita
