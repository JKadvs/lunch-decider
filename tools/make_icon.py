"""生成应用图标：暖色渐变背景 + 倾斜骰子。

用法：python tools/make_icon.py
产物：assets/app.ico（多尺寸）、assets/app.png（512）
"""

import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S = 1024
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")


def gradient_background(size=S):
    """从左上暖橙到右下朱红的径向偏角渐变。"""
    y, x = np.mgrid[0:size, 0:size].astype(np.float64)
    t = (x / size * 0.55 + y / size * 0.45)
    t = np.clip(t, 0, 1)

    top = np.array([255, 173, 92], dtype=np.float64)
    mid = np.array([250, 118, 62], dtype=np.float64)
    bottom = np.array([226, 55, 36], dtype=np.float64)

    first = t <= 0.55
    second = ~first

    arr = np.zeros((size, size, 3), dtype=np.float64)
    a = np.clip(t[first] / 0.55, 0, 1)[:, None]
    arr[first] = top * (1 - a) + mid * a
    b = np.clip((t[second] - 0.55) / 0.45, 0, 1)[:, None]
    arr[second] = mid * (1 - b) + bottom * b

    return Image.fromarray(arr.astype(np.uint8), "RGB")


def rounded_mask(size=S, radius=int(S * 0.225)):
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return mask


def dice_layer(size=S, angle=-13.0):
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)

    pad = int(size * 0.262)
    box = [pad, pad, size - pad, size - pad]
    radius = int(size * 0.088)

    # 骰子本体
    d.rounded_rectangle(box, radius=radius, fill=(255, 252, 246, 255))

    # 五个点数
    left = box[0] + int(size * 0.108)
    right = box[2] - int(size * 0.108)
    top = box[1] + int(size * 0.108)
    bottom = box[3] - int(size * 0.108)
    cx, cy = size / 2, size / 2
    r = int(size * 0.047)
    pips = [(left, top), (right, top), (cx, cy), (left, bottom), (right, bottom)]
    for px, py in pips:
        d.ellipse([px - r, py - r, px + r, py + r], fill=(240, 82, 45, 255))

    return layer.rotate(angle, resample=Image.BICUBIC, center=(size / 2, size / 2))


def main():
    os.makedirs(ASSETS, exist_ok=True)

    bg = gradient_background().convert("RGBA")

    # 顶部柔光
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(glow).ellipse([-S * 0.25, -S * 0.55, S * 0.95, S * 0.35], fill=(255, 255, 255, 46))
    glow = glow.filter(ImageFilter.GaussianBlur(70))
    bg = Image.alpha_composite(bg, glow)

    dice = dice_layer()

    # 骰子投影
    shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    shadow.paste(dice, (0, int(S * 0.012)), dice)
    shadow = shadow.filter(ImageFilter.GaussianBlur(int(S * 0.022)))
    shadow.putalpha(shadow.split()[3].point(lambda v: int(v * 0.32)))
    bg = Image.alpha_composite(bg, shadow)

    bg = Image.alpha_composite(bg, dice)

    # 圆角裁切
    icon = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    icon.paste(bg, (0, 0), rounded_mask())

    icon.save(os.path.join(ASSETS, "app.png"))

    sizes = [256, 128, 64, 48, 32, 16]
    icon.resize((256, 256), Image.LANCZOS).save(
        os.path.join(ASSETS, "app.ico"),
        format="ICO",
        sizes=[(s, s) for s in sizes],
    )
    print("icon written:", os.path.join(ASSETS, "app.ico"))


if __name__ == "__main__":
    main()
