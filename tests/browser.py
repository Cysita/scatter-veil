"""Optional offline browser smoke test. Requires Python Playwright and its Chromium."""
import csv
import io
import json
import struct
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import unquote

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def mapping(page, text, filename="test.csv"):
    with page.expect_file_chooser() as request:
        page.get_by_role("button", name="Open CSV").click()
    request.value.set_files(
        {"name": filename, "mimeType": "text/csv", "buffer": text.encode()}
    )
    page.locator("#config[open]").wait_for()


def download(page, fmt):
    with page.expect_download() as event:
        page.locator('[data-format="' + fmt + '"]').click()
    return event.value.path().read_bytes()


def download_rows(page, suffix):
    with page.expect_download() as event:
        page.locator("#save-csv").click()
    assert event.value.suggested_filename == f"scatter-veil-{suffix}.csv"
    blob = event.value.path().read_bytes()
    assert blob.startswith(b"\xef\xbb\xbf")
    return list(csv.DictReader(io.StringIO(blob.decode("utf-8-sig"), newline="")))


def desktop(page):
    page.locator(".plot").first.wait_for()
    assert "Scatter Veil" in page.title()
    assert page.url.endswith("#demo=hidden-orange")
    assert page.locator('meta[property="og:image"]').get_attribute("content").endswith("/docs/preview.png")
    assert page.locator('a.repo').get_attribute('href') == "https://github.com/Cysita/scatter-veil"
    assert page.locator("#finding").inner_text().endswith("Invisible in both orders")
    orange = 'circle[fill="#f6872e"]:not([visibility="hidden"])'
    assert page.locator(".plot " + orange).count() == 0
    page.locator("#locate").click()
    assert "Row 2" in page.locator("#match-label").inner_text()
    page.locator("#next-match").click()
    assert page.locator(".matched").get_attribute("data-id") == "2"
    page.locator("#show-match").click()
    page.locator(".file .ring[visibility=visible]").wait_for()
    page.keyboard.press("Enter")
    assert page.locator("#raw details").count() == 5
    assert "Orange" in page.locator("#raw").inner_text()
    page.keyboard.press("Escape")
    page.locator("#try-order").click()
    assert "51.4%" in page.locator("#finding").inner_text()
    assert page.locator(".reverse .plot " + orange).count() == 120
    assert page.locator("#positions b").last.inner_text() == "120"
    page.locator("#inspect").click()
    assert "Last Orange" in page.locator("#location-note").inner_text()
    page.keyboard.press("Escape")
    page.locator("#export").click()
    svg = ET.fromstring(download(page, "svg"))
    caption = "".join(svg.itertext())
    assert "Orange underneath" in caption and "Orange on top" in caption and "51.4%" in caption
    marks = svg.findall(".//{*}g[@font-family]/{*}circle")  # exclude legend swatches
    assert len(marks) == 1440 and marks[-1].get("fill") == "#f6872e"
    report = json.loads(download(page, "json"))
    assert report["changedGroupSamples"] == 0
    assert report["view"]["mode"] == "endpoints"
    assert report["view"]["drawLast"]["visibleSamplesByGroup"][1] == report["groups"][1]["maxAreaSamples"]
    assert report["groups"][1]["file"]["hidden"] == 360
    assert download(page, "png").startswith(b"\x89PNG")
    page.locator("#csv-options").click()
    rows = download_rows(page, "rows")
    assert len(rows) == 720 and not any(k.startswith("source_") for k in rows[0])
    assert sum(r["last_status"] == "hidden" and r["group_id"] == "2" for r in rows) == 240
    assert [int(r["row"]) for r in sorted(rows, key=lambda r: int(r["last_rank"]))] == report["view"]["drawLast"]["rowOrder"]
    assert [int(r["last_visible_samples"]) for r in rows] == report["view"]["drawLast"]["visibleSamplesByRecord"]
    page.locator("#csv-plotted").click()
    with (ROOT / "examples/hidden-orange.csv").open() as f:
        original = list(csv.DictReader(f))
    for row, raw in zip(download_rows(page, "rows-with-source"), original, strict=True):
        assert [row[f"source_{i}:{k}"] for i,k in enumerate(raw,1)] == ["text:" + v for v in raw.values()]
    page.keyboard.press("Escape")
    page.keyboard.press("Escape")
    page.locator("#focus-group").select_option("0")
    assert "Blue on top" in page.locator(".reverse h2").inner_text()
    page.locator("#try-order").click()
    assert page.locator("#positions b").last.inner_text() == "0"
    assert page.locator(".plot " + orange).count() == 0

    # Never write to the real clipboard during tests. Check both completion paths.
    page.evaluate("() => {navigator.clipboard.writeText = async text => {window.copied = text;}}")
    page.locator("#diameter").press("Home")
    page.locator("#share").click()
    assert page.evaluate("window.copied") == "https://cysita.github.io/scatter-veil/#demo=hidden-orange"
    page.evaluate('() => {navigator.clipboard.writeText = async () => {throw Error("unavailable")}}')
    page.locator("#share").click()
    assert page.locator("#share-url").input_value() == page.evaluate("window.copied")
    with page.expect_download() as example:
        page.locator("#sample").click()
    assert example.value.suggested_filename == "hidden-orange.csv"
    assert example.value.path().read_text() == (ROOT / "examples/hidden-orange.csv").read_text()
    page.goto((ROOT / "index.html").as_uri() + "#demo=shared-trail")
    page.locator("#source option[value='0']:checked").wait_for(state="attached")
    assert page.locator("#diameter").input_value() == "12"
    assert "66.4%" in page.locator("#impact").inner_text()
    page.locator("#source").select_option("1")
    assert "33.3%" in page.locator("#impact").inner_text()
    left, right = page.locator(".plot").all()
    for attr in ["cx", "cy", "r", "fill"]:
        signatures = [[node.get_attribute(attr) for node in plot.locator("circle:not(.ring)").all()]
                      for plot in (left, right)]
        assert len(signatures[0]) == 4 and signatures[0] == signatures[1][::-1]

    left.focus()
    page.keyboard.press("ArrowRight")
    page.keyboard.press("ArrowLeft")
    page.keyboard.press("Enter")
    assert page.locator("#raw details").count() == 2
    page.locator("#raw summary").first.click()
    page.locator("#raw dt").first.wait_for()
    assert "Group" in page.locator("#raw dl").first.inner_text()
    page.keyboard.press("Escape")

    page.locator("#source").select_option("2")
    assert page.url.endswith("#demo=near-misses")
    page.reload()
    page.locator('.jump[data-kind="partial"]').first.click()
    assert "partial" in page.locator("#match-label").inner_text()
    assert page.locator("#neighbors").is_enabled()
    page.keyboard.press("Escape")
    page.locator("#scale").select_option("8")
    assert "10.8%" in page.locator("#impact").inner_text()
    page.locator("#inspect").click()
    page.locator("#forward").click()
    page.locator("#neighbors").click()
    assert page.locator("#position-csv").is_hidden()
    assert page.locator("#raw details").count() == 1
    assert "partial" in page.locator("#raw").inner_text()
    page.keyboard.press("Escape")
    page.locator("#diameter").press("Home")
    assert page.locator("#impact").inner_text().startswith("0%")
    page.locator("#reset").click()
    page.locator("#source").select_option("3")
    page.locator("#map").click()
    assert "100%" in page.locator("#map-key strong").all_text_contents()
    page.keyboard.press("Escape")
    page.locator('.limits[data-group="1"]').click()
    assert "Max 100%" in page.locator("#finding").inner_text()
    page.locator("#compare").click()
    assert page.locator("#impact").inner_text().startswith("0%")

    for records, message in [
        ("1700000000000000000,1,A\n1700000000000000001,1,B", "safe integer"),
        ("1,.1,A\n1,.100000000000000001,B", "loses precision"),
    ]:
        mapping(page, "X,Y,Group\n" + records)
        assert page.locator("#apply").is_disabled()
        assert message in page.locator("#preview").inner_text()
        page.keyboard.press("Escape")
    assert page.locator("#source").input_value() == "3"

    page.locator("#upload").set_input_files(
        {"name": "bad.csv", "mimeType": "text/csv", "buffer": b'x,y,g\n2,3,"unclosed'}
    )
    page.locator("#notice").wait_for()
    assert page.locator("#source").input_value() == "3"

    names = ("Experimental cohort: control", "Experimental cohort: treated")
    mapping(page, "ID,Team,X,Y,Note\n" +
            f"01,{names[0]},1,1,<b>private</b>\n02,{names[1]},1,1,two\n"
            f"03,{names[1]},2,2,three\n04,{names[0]},3,3,four\n05,{names[1]},,3,skip")
    for key, value in [("x", "2"), ("y", "3"), ("group", "1")]:
        page.locator("#col-" + key).select_option(value)
    assert "1 excluded" in page.locator("#preview").inner_text()
    page.locator("#apply").click()
    assert "#" not in page.url and "?" not in page.url
    assert page.locator("#demo-tools").is_hidden()
    assert page.locator("#share-url").input_value() == ""
    page.locator("#inspect").click()
    page.locator("#raw summary").first.click()
    page.locator("#raw dt").first.wait_for()
    assert "<b>private</b>" in page.locator("#raw dd").all_text_contents()
    assert page.locator("#raw dd b").count() == 0
    page.keyboard.press("Escape")

    for mode in ("compare", "split"):
        page.locator("#" + mode).click()
        page.locator("#export").click()
        svg = ET.fromstring(download(page, "svg"))
        text = "".join(svg.itertext())
        assert all(name in text for name in names) and "private" not in text
        assert len(svg.findall(".//{*}script")) == 0
        png = download(page, "png")
        assert png.startswith(b"\x89PNG\r\n\x1a\n")
        assert struct.unpack(">II", png[16:24]) == tuple(int(svg.attrib[k])*2 for k in ("width", "height"))
        report = json.loads(download(page, "json"))
        assert report["counts"]["flips"] == 1 and report["skipped"][0]["row"] == 5
        assert "private" not in str(report)
        assert report["view"]["mode"] == mode
        page.keyboard.press("Escape")

    mapping(page, "X,Y,Group\n" + "1,1,A\n"*15 + "1,1,Secret\n1,1,A\n1.01,1,A\n2,2,A", "example-secret.csv")
    page.locator("#apply").click()
    page.locator("#locate").click()
    assert "Row 16" in page.locator("#match-label").inner_text()
    assert "2 / 2" in page.locator("#page-count").inner_text()
    page.locator("#neighbors").click()
    assert page.locator("#raw details").count() == 1
    page.locator("#stack").click()
    assert page.locator("#page-count").inner_text() == "2 / 2"
    assert page.locator(".matched").get_attribute("data-id") == "15"
    assert "Secret" in page.locator(".matched").inner_text()
    page.locator("#position-csv").click()
    rows = download_rows(page, "position-1")
    assert [int(r["row"]) for r in rows] == list(range(1, 18))
    assert "Secret" not in str(rows)
    page.keyboard.press("Escape")
    assert page.locator("#page-count").inner_text() == "2 / 2"
    page.keyboard.press("Escape")
    page.locator("#try-order").click()
    assert "Secret" not in page.url and "#" not in page.url
    page.locator("#source").select_option("1")
    assert page.url.endswith("#demo=four-rows")
    page.locator("#share").click()
    assert page.locator("#share-url").input_value() == "https://cysita.github.io/scatter-veil/#demo=four-rows"
    page.goto((ROOT / "index.html").as_uri() + "#demo=four-rows&label=private")
    page.locator("#source option[value='5']:checked").wait_for(state="attached")
    assert page.url.endswith("#demo=hidden-orange")


def row_exports(page):
    # Duplicates, a gap, reordered axes and multiline source text including a literal % escape.
    note = ' =试验,"甲"\r\n一组%22 '
    value = '\t=1+2;"读数"\n备注, @A|%0A'
    buf = io.StringIO(newline="")
    csv.writer(buf).writerows([
        [note, "Y", "Group", "X", "Extra"], [value, "2", "甲", "01", "private"],
        [], ["NA", "bad", "", "", "private"], ["003", "2", "乙", "1.0", "private"],
        ["003", "2", "乙", "1.0", "private"], ["-2", "3", "甲", "5", "private"],
    ])
    mapping(page, buf.getvalue(), "private.csv")
    for key, col in [("x", "3"), ("y", "1"), ("group", "2")]:
        page.locator("#col-" + key).select_option(col)
    page.locator("#apply").click()
    page.locator("#split").click()
    page.locator("#repeated-csv").click()
    assert page.locator("#csv-scope").input_value() == "repeated"
    rows = download_rows(page, "repeated")
    assert [r["row"] for r in rows] == ["1", "3", "4"]
    assert all(r["view"] == "split" and r["file_top_row"] == "4" for r in rows)
    assert "试验" not in str(rows) and "private" not in str(rows)
    page.locator("#csv-fields input").last.check()
    page.locator("#csv-scope").select_option("all")
    assert page.locator("#csv-fields :checked").count() == 0
    page.locator("#csv-fields input").first.check()
    assert "excluded rows" in page.locator("#csv-privacy").inner_text()
    rows = download_rows(page, "rows-with-source")
    assert len(rows) == 5 and rows[1]["excluded_reason"] == "missing_x invalid_y missing_group"
    column, = [c for c in rows[0] if c.startswith("source_")]
    assert unquote(column.split(":", 1)[1]) == note
    assert [unquote(r[column][5:]) for r in rows] == [value, "NA", "003", "003", "-2"]
    assert all(r[column].startswith("text:") for r in rows)
    assert "private" not in str(rows) and not ("#" in page.url or "?" in page.url)
    page.locator("#csv-plotted").click()
    assert page.locator("#csv-fields :checked").count() == 4
    page.locator("#csv-clear").click()
    assert page.locator("#csv-fields :checked").count() == 0
    page.locator("#csv-fields input").last.check()
    page.locator("#row-export").get_by_role("button", name="Cancel").click()
    page.locator("#export").click()
    page.locator("#csv-options").click()
    assert page.locator("#csv-fields :checked").count() == 0
    page.keyboard.press("Escape")
    page.keyboard.press("Escape")

    mapping(page, "X,Y,Group,Note\n1,2,A," + "%" * 12000)
    page.locator("#apply").click()
    page.locator("#export").click()
    page.locator("#csv-options").click()
    page.locator("#csv-fields input").last.check()
    cell = download_rows(page, "rows-with-source")[0]["source_4:Note"]
    assert unquote(cell[5:]) == "%" * 12000
    assert "32,767" in page.locator("#csv-status").inner_text()

    # The existing Plot example has its own row links and order switch.
    page.goto((ROOT / "examples/observable-plot/index.html").as_uri() + "#row=11&order=file&lang=zh")
    assert page.locator("#quantity").inner_text() == "4 条记录"
    page.locator("#reverse").click()
    assert "row=11&order=reverse&lang=zh" in page.locator("#new-tab").get_attribute("href")


def mobile(page):
    page.locator("#guide").tap()
    page.locator("#start-orange").tap()
    page.locator("#try-order").tap()
    assert page.locator(".reverse").bounding_box()["y"] < page.locator(".file").bounding_box()["y"]
    assert "51.4%" in page.locator(".reverse").inner_text()
    page.locator("#try-order").tap()
    page.locator("#source").select_option("1")
    page.locator(".plot").first.locator("circle").nth(1).tap()
    assert page.locator("#raw details").count() == 2
    page.locator("#position-csv").tap()
    assert len(download_rows(page, "position-1")) == 2
    page.locator("#row-export .icon-btn").tap()
    page.locator("#forward").tap()
    assert page.locator("#raw details").count() == 1
    page.locator("#inspector [data-close]").tap()
    page.locator("#split").tap()
    assert page.locator(".panel").count() == 2
    page.locator("#compare").tap()
    page.locator("#mapping").tap()
    page.locator("#col-x").select_option("1")
    assert page.locator("#apply").is_disabled()
    page.get_by_role("button", name="Cancel").tap()

    header = "经" * 160 + "," + "Y" * 150 + ",Group\n"
    rows = [f"{i},{i*2}," + "a" * 170 + str(i) for i in range(8)]
    mapping(page, header + "\n".join(rows), "F" * 180 + ".csv")
    page.locator("#apply").tap()
    for view in ("compare", "try-order", "split"):
        page.locator("#" + view).tap()
        for width in (320, 390, 521, 625, 626, 760, 761, 880, 1024):
            page.set_viewport_size({"width": width, "height": 800})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width,view)
    page.set_viewport_size({"width": 320, "height": 640})
    assert page.locator("#repeated-csv").is_hidden()
    page.locator("#export").tap()
    page.locator("#csv-options").tap()
    page.locator("#csv-plotted").tap()
    for selector in ("#row-export", "#csv-fields"):
        assert page.locator(selector).evaluate("e => e.scrollWidth <= e.clientWidth")
    assert len(download_rows(page, "rows-with-source")) == 8


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        problems = []
        for check, width, touch in [(desktop, 1366, False), (row_exports, 1280, False), (mobile, 390, True)]:
            tab = browser.new_page(viewport={"width": width, "height": 844},
                                   is_mobile=touch, has_touch=touch, offline=True)
            tab.set_default_timeout(6000)
            tab.add_init_script("""Object.defineProperty(navigator, "clipboard", {
                value: {writeText: async () => {throw Error("unavailable")}}})""")
            tab.on("pageerror", lambda e: problems.append(str(e)))
            tab.on("console", lambda msg: problems.append(msg.text) if msg.type in ("warning","error") else None)
            tab.on("request", lambda req: problems.append(req.url)
                   if req.url.startswith(("http:", "https:")) else None)
            tab.goto((ROOT / "index.html").as_uri())
            check(tab)
            assert not problems, problems
            print(check.__name__, "passed")
            tab.close()
        browser.close()
