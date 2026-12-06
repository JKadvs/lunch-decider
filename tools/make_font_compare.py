"""把四张字体对比截图拼成一张带标注的图。"""
from PIL import Image, ImageDraw, ImageFont
import os

SHOTS = os.path.join(os.path.dirname(__file__), "..", "..", "_shots")
FONTS = r"C:\Windows\Fonts"

LABELS = [
    ("fx-manrope.png", "Manrope + 思源黑体（数字更挺，标题有几何感）"),
    ("fx-inter.png", "Inter + 思源黑体（最中性，屏幕阅读最稳）"),
    ("fx-wenkai.png", "霞鹜文楷（手写感，温暖但不够「界面」）"),
    ("fx-notoserif.png", "思源宋体（有气质，正文偏累）"),
]

def load_font(size):
    for name in ("msyh.ttc", "msyhl.ttc", "segoeui.ttf"):
        path = os.path.join(FONTS, name)
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                continue
    return ImageFont.load_default()

label_font = load_font(15)
head_font = load_font(17)

shots = [(Image.open(os.path.join(SHOTS, f)).convert("RGB"), label) for f, label in LABELS]
width = max(s.width for s, _ in shots) + 24
label_h = 30
gap = 14
head_h = 46
height = head_h + sum(s.height + label_h + gap for s, _ in shots) + 6

canvas = Image.new("RGB", (width, height), (247, 246, 245))
draw = ImageDraw.Draw(canvas)
draw.text((12, 14), "同一套界面 · 换字体后的差别", font=head_font, fill=(28, 25, 23))

y = head_h
for img, label in shots:
    draw.text((12, y), label, font=label_font, fill=(110, 100, 94))
    y += label_h
    canvas.paste(img, (12, y))
    draw.rectangle([12, y, 12 + img.width - 1, y + img.height - 1], outline=(230, 221, 212))
    y += img.height + gap

out = os.path.join(SHOTS, "font-compare.png")
canvas.save(out)
print("saved:", out, canvas.size)
