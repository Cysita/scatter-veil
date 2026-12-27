# Scatter Veil

**Half the rows are orange. Can you find them?** A scatterplot can hide an entire series even when reversing the draw order leaves the picture unchanged. Scatter Veil shows how much of each group can be visible and lets you inspect the rows under a mark.

**[Try the orange puzzle](https://cysita.github.io/scatter-veil/#demo=hidden-orange)** · **[Offline ZIP](https://github.com/Cysita/scatter-veil/releases/download/v1.2.0/scatter-veil-v1.2.0-offline.zip)** · [简体中文](README.zh-CN.md) · [Example CSV](examples/hidden-orange.csv) · [v1.2.0](https://github.com/Cysita/scatter-veil/releases/tag/v1.2.0)

[![The same 720 synthetic rows with Orange underneath, then on top. Its estimated visible area goes from zero to 51.4%.](docs/preview.png)](https://cysita.github.io/scatter-veil/#demo=hidden-orange)

Open the demo. Both plots are blue. Choose **Find hidden rows** to see row 2, an orange reading at (1, 20). Rows 1 and 5 are blue at that same position, so either direction buries the orange rows.

Close the inspector and choose **Reveal orange**. A rising series appears. Moving Orange from underneath to the top changes its estimated share of marked area from **0% to 51.4%**. Its share of rows stays at **360 of 720**. Even on top, 240 orange rows remain hidden behind other orange rows.

**Want those rows back?** Use **Position CSV** in the inspector to recover all five observations, including the three identical orange ones. Or [export every row and redraw the plot with pandas](#from-a-hidden-point-to-a-new-figure).

**Using Observable Plot?** Try [One dot, four observations](https://cysita.github.io/scatter-veil/examples/observable-plot/). At 15 minutes and 22 °C, reverse the order to swap the top reading. Two identical readings stay hidden. Expand the code example to give `Plot.pointer` one target per exact coordinate pair and list every row in a single tip. [Source and CSV](examples/observable-plot/) · [Offline HTML](https://github.com/Cysita/scatter-veil/releases/download/v1.2.0/scatter-veil-v1.2.0-observable-plot.html)

## Check your own plot

Open [Scatter Veil](https://cysita.github.io/scatter-veil/) or extract the ZIP and double-click `index.html`. Keep the neighboring files together. No installation, build, account or server is needed. CSV processing stays in the browser.

1. **Open CSV** or drop a file. Pick X, Y and group, check excluded rows and choose **Draw charts**. Use the pencil to change columns. Match the actual plotting order, especially if your plotting library draws separate traces.
2. **Compare orders** shows file order and its reverse. Pick a group and choose **Compare limits** to draw it first and last. You can also click its **Min · Max** values below the plots. **Restore orders** returns to the original pair.
3. Click a mark, or focus a chart and use the arrow keys and Enter. **Same position** lists records at the nearest center. **Nearby** lists other centers whose disks intersect it. Expand a row for its original fields.
4. Click a **Hidden** or **Partial** count to jump to the matching records for that group and order. **Next match** advances through the records. **Show point** marks the selected location on the chart.
5. Reduce the diameter to separate nearby points. Try **Split groups** if positions coincide. Within-group repeats may need labels or counts.

## From a hidden point to a new figure

In the [orange demo](https://cysita.github.io/scatter-veil/#demo=hidden-orange), choose **Reveal orange → Export → CSV**. Leave **All records** selected, click **Add X, Y & group**, then **Download CSV**. [See the export dialog](docs/row-export.png).

In a notebook, look up the entire stack behind row 2, then find the 120 rows that only appear when Orange moves to the top.

```python
import pandas as pd

r = pd.read_csv("scatter-veil-rows-with-source.csv", na_filter=False)
stack = r[r.position_id == r.loc[r.row == 2, "position_id"].item()]
print(stack[["row", "file_top_row", "reverse_top_row", "last_top_row"]])
revealed = r.query('file_status == "hidden" and reverse_status == "hidden" and last_status != "hidden"')
print(len(revealed))  # 120
```

The top record changes from **5** in file order to **1** in reverse and **4** with Orange last. Rows 2 and 3 are still hidden. To show the repeats, run the [pandas and Matplotlib example](examples/redraw.py) from the extracted folder with the download alongside `index.html`.

```sh
python examples/redraw.py scatter-veil-rows-with-source.csv
```

It checks the selected fields against the original 720 records, prints the five rows, then writes a PNG next to the CSV. The lower panels count observations per series and position. All 360 orange readings contribute to 120 dots.

[![File order hides Orange. Drawing Orange last exposes 120 rows. Separate panels show the repeat counts.](docs/redraw.png)](examples/redraw.py)

## Five more cases to try

| Try this demo | What to look for |
| --- | --- |
| [Hidden middle](https://cysita.github.io/scatter-veil/#demo=hidden-middle) | A, B, A share one position. Both plots show A. Choose B and compare limits. B can occupy 0% or 100% of the marked area. No order gives B 50%. |
| [Near misses](https://cysita.github.io/scatter-veil/#demo=near-misses) | No coordinates repeat. Two centers are 6 plot pixels apart. At 12 px diameter about 10.7% of the area changes group on the default grid. At 2 px it falls to zero. |
| [Four rows](https://cysita.github.io/scatter-veil/#demo=four-rows) | Check the [CSV](examples/four-rows.csv) by hand. A and B have two rows each. A takes one of three disks in file order and two in reverse. |
| [No overlap](https://cysita.github.io/scatter-veil/#demo=no-overlap) | Every group keeps its 50% area share under any order. |
| [Shared trail](https://cysita.github.io/scatter-veil/#demo=shared-trail) | Both teams contribute 480 rows. Reversal alone changes the top group on 66.4% of the marked area with the default settings. |

[![Shared trail in Scatter Veil. North covers 16.2% of the marked area in file order and 82.6% in reverse.](docs/compare.png)](https://cysita.github.io/scatter-veil/#demo=shared-trail)

**Example CSV** downloads the selected synthetic dataset. **Copy demo link** shares its original settings. The [Shared trail CSV](examples/shared-trail.csv) contains 320 shared waypoints and 160 additional readings per team. All six examples are generated locally by [examples.js](examples.js).

<details>
<summary>Recreate the layer swap in a Matplotlib notebook</summary>

Run this from the extracted folder with Matplotlib available. The two blocks keep their internal order. Compare the trends visually. Different chart dimensions and marker sizes can change the measured coverage.

```python
import csv
import matplotlib.pyplot as plt

with open("examples/hidden-orange.csv", encoding="utf-8", newline="") as f:
    rows = list(csv.DictReader(f))

fig, axes = plt.subplots(1, 2, figsize=(10, 3), sharex=True, sharey=True)
colors = {"Blue": "#2356cb", "Orange": "#f6872e"}
for ax, top in zip(axes, ["Blue", "Orange"]):
    ordered = sorted(rows, key=lambda row: row["Series"] == top)
    ax.scatter([int(r["Time"]) for r in ordered], [int(r["Reading"]) for r in ordered],
               c=[colors[r["Series"]] for r in ordered], linewidths=0)
    ax.set_title(f"{top} on top")
plt.show()
```

</details>

## How it counts

The plots use every eligible row, the same color assignment and the same linear axes. File order draws the last eligible row on top. Reversed order draws the first one on top.

**Why the limits work.** At a sample covered only by group A, every order shows A. Where another group also covers that sample, putting all of A underneath hides it. So A's minimum is its exclusive coverage divided by the union of all disks. Moving all of A to the top shows every sample it covers, giving the maximum. Each preview preserves the order within A and within the remaining rows.

These endpoints are attainable **for one group at a time** on the chosen grid. Intermediate values can be impossible. Groups sharing samples cannot simultaneously reach their maxima. The limits describe sensitivity to ordering. Choosing a representative figure still requires judgment.

| Quantity | Definition |
| --- | --- |
| Row share | Group rows divided by all eligible rows. |
| Exact positions | Distinct numeric (X, Y) pairs. A mixed position has more than one group. A switch means the two displayed orders have different top groups at that pair, ignoring nearby circles. Split view reports the original comparison. |
| Hidden, partial, clear | For each row, zero, some or all samples inside its disk remain visible. A later disk from the same group can also hide it. |
| Visible area share | Visible samples of the group divided by all covered samples. Each covered location counts once. Change is reversed minus file share, or last minus first in the limits preview, in percentage points. |
| Area changing group | Fraction of the union where the visible groups differ between orders. Opposite changes at different locations can cancel in group totals. |
| Mixed area | Fraction of the union covered by at least two groups. The map separates switches from locations that stay mixed with the same group on top. |

The centers span **480 × 250 plot pixels**, from observed minima to maxima. A constant axis is centered. Equal opaque disks have diameters of 2–24 plot pixels, without outlines or clipping. Scaling the page scales the entire figure. The analysis stays fixed.

[analysis.js](analysis.js) samples each plot pixel on a regular 4 × 4 or 8 × 8 grid. A center at `((i + 0.5) / k, (j + 0.5) / k)` counts when its squared distance from a disk center is at most the squared radius. The scan includes space beyond the outermost centers. The first and last covering rows give both orders. Per-group interval counts find mixed locations even if a middle layer never shows. Divide area sample counts by `k²` for square plot pixels.

**Area and visibility are estimates.** Very thin edges can be missed. In *Near misses*, the two circles have radius 6 and center distance 6. Their analytic overlap is `24π − 18√3 ≈ 44.22` square plot pixels. The 4 × 4 grid gives 43.75 and 8 × 8 gives 44.125. This example gives no general error bound. Antialiasing can change screen appearance. The inspector uses geometric neighbors, excluding tangencies within floating-point precision.

This is a sensitivity check under a specified rendering model. Match your plotting order and relative marker size before interpreting the result. Different axis ranges, aspect ratios, log scales, strokes, varying sizes and transparency can change coverage. Neither order is guaranteed representative. A zero change can still hide groups.

## Export and privacy

**Export → CSV** downloads one record per logical input row, including exclusions. **Repeated positions CSV** keeps every eligible record at a shared coordinate pair. **Position CSV** on **Same position** includes the entire stack across all pages. Nearby circles can hide a stack's top row even when no other row has the same coordinates.

No source headers or cell values are included by default. IDs and patterns can still identify observations. Choosing columns adds `-with-source` to the filename and includes those fields even for excluded rows in **All records**. Opening the dialog or changing the scope clears the selection.

<details>
<summary>CSV fields, spreadsheet import and safe decoding</summary>

| Fields in `scatter-veil-rows/1` | Meaning |
| --- | --- |
| `row`, `position_id`, `same_xy_count`, `mixed_xy` | Source record number, numeric XY pair in first-seen order, eligible rows at the pair, and 1 if multiple groups occur there. |
| `group_id`, `target_group_id` | Group in legend order and the group moved in a limits preview. IDs, column numbers and ranks start at 1 and apply only to this analysis. |
| `file_*`, `reverse_*` | Each order has `status`, `visible_samples`, `top_row` at the exact XY and bottom-to-top `rank`. Divide visible samples by `footprint_samples` for the row's visible fraction. Split view keeps the overlaid orders. |
| `first_*`, `last_*` | Extra columns for the two orders in **Compare limits**. Subsets retain full-plot ranks and measurements. |
| `excluded_reason` | Space-separated missing or invalid fields, e.g. `invalid_x missing_group`. Excluded records have status `excluded` and blank measurements. |
| `view`, `scope`, `input_rows`, `diameter_px`, `grid`, `x_column`, `y_column`, `group_column` | View, selected rows, original size, disk diameter, samples per axis per pixel and original column mapping. |

Join on `row` in the **same input** before sorting or filtering. Verify a stable ID or the original fields first. Equal row counts cannot establish a match. In a spreadsheet import as UTF-8 with a comma separator. Filter `file_status` to `hidden`, then filter `position_id` in the full table to recover peers.

In R, preserve the [original column names](https://stat.ethz.ch/R-manual/R-devel/library/utils/html/read.table.html) and [read the UTF-8 BOM](https://stat.ethz.ch/R-manual/R-devel/library/base/html/connections.html) with `read.csv("scatter-veil-rows-with-source.csv", check.names = FALSE, fileEncoding = "UTF-8-BOM")`.

Opt-in headers start with `source_N:` and every value starts with `text:`, including empty strings, leading zeros and formula-like text. Percent signs, quotes, separators, line breaks and final whitespace are escaped. In Python use `from urllib.parse import unquote` and `unquote(cell.split(":", 1)[1])` **once** on an opted-in field or header. Preserve the original CSV for long values that exceed [spreadsheet limits](https://support.microsoft.com/en-us/excel/excel-specifications-and-limits). Decoded content is untrusted. Keep the prefixes in spreadsheets and avoid [putting decoded values back into spreadsheet cells](https://owasp.org/www-community/attacks/CSV_Injection).

</details>

**Export** saves the current figure as SVG or a 2× PNG. The JSON report retains the `scatter-veil/1` fields for the original file and reversed orders, including when previewing or splitting groups.

- Each group adds `minAreaSamples`, `maxAreaSamples`, `minAreaShare` and `maxAreaShare`. Shares are fractions between 0 and 1.
- `view.mode` is `compare`, `split` or `endpoints`. A preview adds the selected `group`, `changedGroupSamples`, and panels `drawFirst` and `drawLast`. In each panel, `rowOrder` lists source record numbers from bottom to top. `visibleSamplesByRecord` aligns with `records` in original order and `visibleSamplesByGroup` aligns with `groups`.
- The only shared links contain a built-in demo ID. There is no sharing control for a local file. A demo link always opens the original example, even after you change its columns, view or diameter. No local file name, record, group label or setting is added to the URL.

## Input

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

An independent sample-by-sample implementation enumerates all row permutations on six small cases at both grid sizes. Other checks include a continuous lens calculation, input reversal, precision collisions, cancellation and same-group overlap. For optional browser checks, use Python 3.10+, [Playwright](https://playwright.dev/python/) and its Chromium.

```sh
python tests/browser.py
```

The browser test opens the local file offline, exercises the file picker, keyboard and touch paths, checks both demos' links and row navigation, reads actual downloads and checks long labels at phone and tablet widths.

For an external cross-check, open the [pinned Seaborn MPG CSV](https://github.com/mwaskom/seaborn-data/blob/2fae127e7dfdb4080e82396c47194c3acb22c86f/mpg.csv) separately. Select `model_year`, `cylinders` and `origin`. The 398 rows give **43 positions, 19 mixed and 12 switches**. The file is not bundled or fetched by the app.

## Background

The [Cross Validated question about z-order bias](https://stats.stackexchange.com/questions/11984/how-can-i-remove-the-z-order-bias-of-a-coloured-scatter-plot) asks how to handle points hidden by later groups. [Datashader’s Plotting Pitfalls](https://datashader.org/user_guide/Plotting_Pitfalls.html#overplotting) illustrates how equally frequent groups can look unequal. Scatter Veil turns that comparison into a local check on a particular CSV, down to the contributing rows.

The row export addresses two related questions. Which drawing order would expose a crowded series, as in [Seaborn #3830](https://github.com/mwaskom/seaborn/issues/3830)? Which other observations share a hovered position, as in [Plotly.js #8113](https://github.com/plotly/plotly.js/issues/8113)? Draw ranks and position IDs let you investigate both in your own data.

## 简体中文

[一半记录是橙色的，你能找到它们吗？](https://cysita.github.io/scatter-veil/#demo=hidden-orange) 点 **Reveal orange** 查看被盖住的上升趋势。可直接载入本地 CSV，也可在页面点 **中文** 查看上手指南。详见[完整中文说明](README.zh-CN.md)。

[MIT License](LICENSE) © Cysita
