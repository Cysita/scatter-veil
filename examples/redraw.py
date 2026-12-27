"""Redraw the hidden-orange demo with pandas and Matplotlib.

Open index.html, choose Reveal orange → Export → CSV → All records,
then Add X, Y & group → Download CSV. Put the file next to index.html.
Run python examples/redraw.py scatter-veil-rows-with-source.csv there.
"""
import sys
from pathlib import Path
from urllib.parse import unquote

import matplotlib.pyplot as plt
import pandas as pd


def redraw(path):
    source = pd.read_csv(Path(__file__).with_name("hidden-orange.csv"), dtype=str, na_filter=False)
    source.index = pd.RangeIndex(1, len(source) + 1, name="row")
    rows = pd.read_csv(path, na_filter=False)
    fields = [f"source_{i}:{c}" for i, c in enumerate(source.columns, 1)]
    if not {"row", "last_rank", "last_status", *fields}.issubset(rows):
        raise ValueError("Use Reveal orange → Export → CSV → All records → Add X, Y & group.")

    # Check record identity before any filtering. Counts alone cannot detect a different file.
    rows = rows.set_index("row", verify_integrity=True).sort_index()
    if not rows.index.equals(source.index):
        raise ValueError("Export all 720 records, including the singletons.")
    for name, field in zip(source.columns, fields):
        text = rows[field].str
        if not text.startswith("text:").all() or text[5:].map(unquote).tolist() != source[name].tolist():
            raise ValueError("Source rows do not match the original hidden-orange.csv.")
    if not rows[["x_column", "y_column", "group_column", "target_group_id"]].eq([1, 2, 3, 2]).all().all():
        raise ValueError("Restore the demo columns and move Orange, then export again.")
    data = source.astype({"Time": int, "Reading": int}).join(rows, validate="one_to_one")
    stack = data[data.position_id == data.loc[2, "position_id"]]
    print(stack[["Time", "Reading", "Series", "file_status", "reverse_status", "last_status"]])

    ink, muted = "#162239", "#52617a"
    colors = {"Blue": "#2356cb", "Orange": "#f6872e"}
    fig, axes = plt.subplots(2, 2, figsize=(10, 7.5), sharex=True, sharey=True)
    fig.subplots_adjust(left=.08, right=.97, bottom=.12, top=.84, wspace=60/504, hspace=100/274)
    fig.text(.08, .94, "Where did the orange readings go?", color=ink, size=19, weight="bold")
    fig.text(.08, .9, "720 synthetic observations   /   360 in each series", color=muted)
    # Match the model's center span and 12 px outer padding at 120 dpi.
    axes[0, 0].margins(x=12/480, y=12/250)
    size = (data.diameter_px.iloc[0] * 72/120) ** 2

    orange = data[data.Series == "Orange"]
    for ax, order, title in zip(axes[0], ["file", "last"], ["File order", "Orange drawn last"]):
        ordered = data.sort_values(order + "_rank")
        # Paint only the top disk at each exact XY to avoid antialiased rims.
        top = ordered[ordered.index == ordered[order + "_top_row"]]
        ax.scatter(top.Time, top.Reading, c=top.Series.map(colors), s=size, linewidths=0)
        hidden = (orange[order + "_status"] == "hidden").sum()
        ax.set_title(f"{title}  ·  {hidden} orange rows hidden", loc="left", size=11, color=ink, pad=10)

    # Reordering still hides same-series repeats. Count those records on separate axes.
    for ax, (name, color) in zip(axes[1], colors.items()):
        counts = data[data.Series == name].groupby("position_id")
        points = counts.first()
        ax.scatter(points.Time, points.Reading, c=color, s=16 * counts.size(), linewidths=0)
        ax.set_title(f"{name}  ·  {len(points)} positions", loc="left", size=11, color=ink, pad=10)
        ax.set_xlabel("Time", color=ink)

    for ax in axes.flat:
        ax.spines[:].set_visible(False)
        ax.tick_params(length=0, colors=muted, labelsize=9, pad=5)
        ax.grid(axis="y", color="#e1e7ef", linewidth=.7)
        ax.set_axisbelow(True)
    for ax in axes[:, 0]:
        ax.set_ylabel("Reading", color=ink)
    fig.text(.08, .03, "Hidden counts use the exported grid.", size=9, color=muted)
    fig.text(.55, .03, "Rows per dot in lower panels", size=9, color=muted)
    key = [axes[1, 1].scatter([], [], s=16*n, c=muted, linewidths=0, label=str(n)) for n in (1, 2, 3)]
    fig.legend(handles=key, loc="center right", bbox_to_anchor=(.97, .035), ncol=3, frameon=False,
               handletextpad=0, columnspacing=.6, fontsize=9, labelcolor=muted)
    return fig


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python examples/redraw.py scatter-veil-rows-with-source.csv")
    report = Path(sys.argv[1])
    figure = redraw(report)
    output = report.with_name(report.stem + "-redrawn.png")
    figure.savefig(output, dpi=120)
    print(output)
