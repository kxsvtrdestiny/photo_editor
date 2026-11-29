"""Run against python -m http.server 8000 with Playwright, Pillow and Chromium."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE_URL = os.environ.get("PIXEL_STUDIO_URL", "http://127.0.0.1:8000")


def run(browser, temp):
    fixture = Image.new("RGBA", (480, 300), (0, 0, 0, 0))
    draw = ImageDraw.Draw(fixture)
    for box, color in [
        ((0, 0, 239, 149), (194, 70, 53)),
        ((240, 0, 479, 149), (54, 152, 88)),
        ((0, 150, 239, 299), (51, 98, 189)),
        ((240, 150, 479, 299), (229, 168, 58)),
    ]:
        draw.rectangle(box, fill=color)
    draw.ellipse((191, 101, 289, 199), fill=(0, 0, 0, 0))
    fixture.save(temp / "test.png")
    fixture.convert("RGB").save(temp / "test.jpg")
    fixture.save(temp / "test.webp", lossless=True)

    page = browser.new_page(viewport={"width": 1440, "height": 1080}, accept_downloads=True)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("response", lambda response: errors.append(response.url) if response.status >= 400 else None)
    page.goto(BASE_URL)
    page.evaluate("""() => {
      window.revokedUrls = [];
      const revoke = URL.revokeObjectURL;
      URL.revokeObjectURL = url => { window.revokedUrls.push(url); revoke(url); };
    }""")
    loc = page.locator
    preview = loc("#image-slot img")
    output = loc("#filter-value")
    slider = loc("#intensity")
    stage = loc("#stage")
    save = loc("#save")
    reset = loc("#reset")

    def select(name):
        loc(f'[data-filter="{name}"]').click()

    def adjust(name, value):
        select(name)
        slider.fill(str(value))
        expect(output).to_have_text(f"{value}%")

    def transform(operation):
        loc(f'[data-transform="{operation}"]').click()

    def upload(name):
        loc("#file").set_input_files(temp / name)
        expect(loc("#filename")).to_have_text(name)
        expect(preview).to_be_visible()

    def preview_pixels():
        from io import BytesIO

        bounds = preview.bounding_box()
        clip = {key: round(value) for key, value in bounds.items()}
        return Image.open(BytesIO(page.screenshot(clip=clip))).convert("RGB")

    def download():
        with page.expect_download() as event:
            save.click()
        result = event.value
        assert result.suggested_filename == "pixel-studio-edited.png"
        assert result.failure() is None
        with Image.open(result.path()) as exported:
            assert exported.format == "PNG"
            return exported.convert("RGBA")

    def compare(expected, check_colors=True):
        exported = download()
        visible = preview_pixels()
        assert exported.size == expected.size == visible.size
        for x, y in [(25, 25), (visible.width - 26, 25),
                     (25, visible.height - 26), (visible.width - 26, visible.height - 26)]:
            rgba = exported.getpixel((x, y))
            assert rgba[3] == 255
            if check_colors:
                assert rgba == expected.getpixel((x, y))
            assert max(abs(a - b) for a, b in zip(rgba[:3], visible.getpixel((x, y)))) <= 2
        assert exported.getpixel((visible.width // 2, visible.height // 2))[3] == 0
        return exported

    for control in loc("#controls button, #intensity, #reset, #save").all():
        expect(control).to_be_disabled()
    expect(loc("#empty")).to_be_visible()
    page.screenshot(path=ROOT / "docs/desktop-empty.png")
    print("01 PASS")

    upload("test.jpg")
    assert preview.evaluate("(image) => image.naturalWidth") == 480
    old_url = preview.get_attribute("src")
    print("02 PASS")

    upload("test.png")
    assert page.evaluate("url => window.revokedUrls.includes(url)", old_url)
    assert preview.evaluate("(image) => image.naturalHeight") == 300
    print("03 PASS")

    baseline = preview_pixels().getpixel((25, 25))
    adjust("brightness", 60)
    assert all(a < b for a, b in zip(preview_pixels().getpixel((25, 25)), baseline))
    adjust("brightness", 130)
    assert all(a > b for a, b in zip(preview_pixels().getpixel((25, 25)), baseline))
    print("04 PASS")

    adjust("saturate", 0)
    assert len(set(preview_pixels().getpixel((25, 25)))) == 1
    adjust("saturate", 150)
    assert len(set(preview_pixels().getpixel((25, 25)))) > 1
    print("05 PASS")

    adjust("invert", 0)
    before = preview_pixels().getpixel((25, 25))
    adjust("invert", 100)
    after = preview_pixels().getpixel((25, 25))
    assert all(abs(a + b - 255) <= 1 for a, b in zip(before, after))
    print("06 PASS")

    adjust("grayscale", 50)
    midway = preview_pixels().getpixel((25, 25))
    assert 0 < max(midway) - min(midway) < max(after) - min(after)
    adjust("grayscale", 100)
    assert len(set(preview_pixels().getpixel((25, 25)))) == 1
    print("07 PASS")

    for name, value, maximum in [
        ("brightness", 130, 200), ("saturate", 150, 200),
        ("invert", 100, 100), ("grayscale", 100, 100),
    ]:
        select(name)
        expect(slider).to_have_value(str(value))
        expect(slider).to_have_attribute("max", str(maximum))
        expect(output).to_have_text(f"{value}%")
        expect(loc(f'[data-filter="{name}"]')).to_have_attribute("aria-pressed", "true")
    print("08 PASS")

    reset.click()
    transform("left")
    assert preview_pixels().getpixel((25, 25)) == fixture.transpose(Image.Transpose.ROTATE_90).getpixel((25, 25))[:3]
    transform("right")
    transform("right")
    assert preview_pixels().getpixel((25, 25)) == fixture.transpose(Image.Transpose.ROTATE_270).getpixel((25, 25))[:3]
    print("09 PASS")

    for action, method in [("flip-x", Image.Transpose.FLIP_LEFT_RIGHT),
                           ("flip-y", Image.Transpose.FLIP_TOP_BOTTOM)]:
        reset.click()
        transform(action)
        assert preview_pixels().getpixel((25, 25)) == fixture.transpose(method).getpixel((25, 25))[:3]
    print("10 PASS")

    reset.click()
    transform("right")
    transform("flip-x")
    transform("flip-y")
    expected = fixture.transpose(Image.Transpose.ROTATE_90)
    assert preview_pixels().getpixel((25, 25)) == expected.getpixel((25, 25))[:3]
    expect(loc("#dimensions")).to_have_text("300 × 480 px")
    print("11 PASS")

    src = preview.get_attribute("src")
    reset.click()
    expect(preview).to_have_attribute("src", src)
    expect(loc('[data-filter="brightness"]')).to_have_attribute("aria-pressed", "true")
    for name, value in [("brightness", 100), ("saturate", 100), ("invert", 0), ("grayscale", 0)]:
        select(name)
        expect(slider).to_have_value(str(value))
        expect(output).to_have_text(f"{value}%")
    for action in ("flip-x", "flip-y"):
        expect(loc(f'[data-transform="{action}"]')).to_have_attribute("aria-pressed", "false")
    assert preview_pixels().getpixel((25, 25)) == baseline
    print("12 PASS")

    compare(fixture)
    print("13 PASS")

    for action, method in [
        ("right", Image.Transpose.ROTATE_270), ("right", Image.Transpose.ROTATE_180),
        ("right", Image.Transpose.ROTATE_90),
    ]:
        transform(action)
        compare(fixture.transpose(method))
    print("14 PASS")

    reset.click()
    transform("right")
    transform("flip-x")
    transform("flip-y")
    for name, value in [("brightness", 82), ("saturate", 160), ("invert", 32), ("grayscale", 19)]:
        adjust(name, value)
    exported = compare(expected, check_colors=False)
    assert exported.getpixel((25, 25)) != expected.getpixel((25, 25))
    page.screenshot(path=ROOT / "docs/desktop-editing.png")
    print("15 PASS")

    upload("test.webp")
    assert page.evaluate("url => window.revokedUrls.includes(url)", src)
    expect(loc('[data-filter="brightness"]')).to_have_attribute("aria-pressed", "true")
    expect(slider).to_have_value("100")
    assert preview_pixels().getpixel((25, 25)) == baseline
    print("16 PASS")

    page.set_viewport_size({"width": 390, "height": 844})
    transform("right")
    stage_box = stage.bounding_box()
    image_box = preview.bounding_box()
    assert stage_box["y"] < loc(".tools").bounding_box()["y"]
    for axis, size in [("x", "width"), ("y", "height")]:
        assert stage_box[axis] <= image_box[axis]
        assert image_box[axis] + image_box[size] <= stage_box[axis] + stage_box[size]
        assert abs(stage_box[axis] + stage_box[size] / 2 - image_box[axis] - image_box[size] / 2) < 1
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    page.screenshot(path=ROOT / "docs/mobile-editing.png", full_page=True)
    print("17 PASS")

    loc("#file").set_input_files({"name": "invalid.png", "mimeType": "image/png", "buffer": b"invalid"})
    expect(loc("#status")).to_contain_text("无法打开")
    expect(loc("#filename")).to_have_text("test.webp")
    page.evaluate("""() => {
      HTMLCanvasElement.prototype.toBlob = callback => setTimeout(() => callback(null), 500);
    }""")
    save.click()
    expect(save).to_be_disabled()
    expect(save).to_contain_text("正在保存")
    expect(loc("#status")).to_contain_text("保存失败")
    expect(save).to_be_enabled()
    data = list((temp / "test.png").read_bytes())
    stage.evaluate("""(element, bytes) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(bytes)], "dropped.png", { type: "image/png" }));
      element.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    }""", data)
    expect(loc("#filename")).to_have_text("dropped.png")
    page.set_viewport_size({"width": 320, "height": 700})
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    assert not errors, errors
    print("PASS invalid upload, export failure, saving state, drag and drop, 320px layout, and no resource or console errors")


if __name__ == "__main__":
    with TemporaryDirectory() as directory, sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium"),
            args=["--no-sandbox"],
        )
        print(f"Chromium {browser.version}")
        run(browser, Path(directory))
        browser.close()
