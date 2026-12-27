"""Optional offline browser smoke test. Requires Python Playwright and its Chromium."""
import json
import struct
import xml.etree.ElementTree as ET
from pathlib import Path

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


def desktop(page):
    page.locator(".plot").first.wait_for()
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
    page.locator("#scale").select_option("8")
    assert "10.8%" in page.locator("#impact").inner_text()
    page.locator("#inspect").click()
    page.locator("#forward").click()
    page.locator("#neighbors").click()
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
        page.keyboard.press("Escape")


def mobile(page):
    page.locator("#source").select_option("1")
    page.locator(".plot").first.locator("circle").nth(1).tap()
    assert page.locator("#raw details").count() == 2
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
    for width in (320, 390, 521, 760, 761, 880, 1024):
        page.set_viewport_size({"width": width, "height": 800})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        problems = []
        for check, width, touch in [(desktop, 1366, False), (mobile, 390, True)]:
            tab = browser.new_page(viewport={"width": width, "height": 844},
                                   is_mobile=touch, has_touch=touch, offline=True)
            tab.set_default_timeout(6000)
            tab.on("pageerror", lambda e: problems.append(str(e)))
            tab.on("request", lambda req: problems.append(req.url)
                   if req.url.startswith(("http:", "https:")) else None)
            tab.goto((ROOT / "index.html").as_uri())
            check(tab)
            assert not problems, problems
            print(check.__name__, "passed")
            tab.close()
        browser.close()
