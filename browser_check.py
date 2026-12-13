"""Exercise the static demo in a new browser context and capture its actual UI."""

import argparse
import csv
import io
import json
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parent


def check(browser, capture):
    page = browser.new_page(viewport={"width": 1440, "height": 1200}, device_scale_factor=1)
    errors = []
    remote_requests = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("request", lambda req: remote_requests.append(req.url) if req.url.startswith(("https://", "http://")) else None)
    page.goto((ROOT / "index.html").as_uri(), wait_until="networkidle")
    page.get_by_role("button", name="Reset demo").click()
    page.get_by_role("heading", name="Relationship review").click()
    expect(page.get_by_text("11/12 records mapped · 9/12 relationships matched.")).to_be_visible()
    nodes = page.locator("#chain .node")
    status = nodes.locator(".node-status")
    expect(status).to_have_text(["Needs review", "Needs review", "Needs review", "Matched"], timeout=1800)
    for badge in status.all():
        expect(badge).to_be_visible()
    if capture:
        page.screenshot(path=ROOT / "cover.png", animations="disabled")
    csv_button = page.get_by_role("button", name="Mapping CSV")
    verify = page.get_by_role("button", name="Verify migration")
    expect(csv_button).to_be_disabled()
    page.get_by_label("Target company").select_option("AC-427")
    expect(status.nth(0)).to_have_text("Needs review")
    expect(nodes.nth(0)).to_have_class(re.compile(r"\bis-open\b"))
    page.get_by_label("Target contact").select_option("PE-061")
    verify.click()
    expect(csv_button).to_be_disabled()
    expect(page.get_by_text("This choice conflicts with the target links.")).to_be_visible()
    page.get_by_label("Target company").select_option("AC-420")
    expect(status).to_have_text(["Matched"] * 4)
    expect(page.get_by_text("Duplicate company resolved", exact=True)).to_be_visible()
    expect(csv_button).to_be_disabled()
    verify.click()
    expect(csv_button).to_be_enabled()
    with page.expect_download() as downloaded:
        csv_button.click()
    payload = downloaded.value.path().read_text(encoding="utf-8")
    rows = list(csv.DictReader(io.StringIO(payload)))
    assert len(rows) == 12 and len({row["destination_id"] for row in rows}) == 12
    with page.expect_download() as downloaded:
        page.get_by_role("button", name="Report JSON").click()
    report = json.loads(downloaded.value.path().read_text(encoding="utf-8"))
    assert all(link["ok"] for link in report["relationships"]) and len(report["relationships"]) == 12
    assert report["unused_destination_records"][0]["id"] == "AC-427"
    page.get_by_role("button", name="Record map").click()
    page.locator("summary").filter(has_text="Delivery window").click()
    expect(page.get_by_text("contact · C-09 → PE-061 · destination points to PE-061 · verified")).to_be_visible()
    page.get_by_role("button", name="Review queue").click()
    page.get_by_label("Show company").select_option("A-35")
    expect(page.locator("#chain")).to_contain_text("contact note")
    page.get_by_label("Target contact").select_option("PE-051")
    expect(csv_button).to_be_disabled()
    page.set_viewport_size({"width": 390, "height": 844})
    page.get_by_role("button", name="Reset demo").click()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    expect(page.get_by_label("Target contact")).to_be_visible()
    page.get_by_label("Target contact").select_option("PE-061")
    page.get_by_label("Target company").select_option("AC-420")
    verify.click()
    expect(csv_button).to_be_enabled()
    assert not errors and not remote_requests, (errors, remote_requests)
    page.close()
    print("Verified desktop and mobile, exception recovery, both exports and offline operation.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--channel", help="Installed Chromium channel, e.g. chrome or msedge.")
    parser.add_argument("--capture", action="store_true", help="Regenerate cover.png.")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=args.channel, headless=True)
        try:
            check(browser, args.capture)
        finally:
            browser.close()
