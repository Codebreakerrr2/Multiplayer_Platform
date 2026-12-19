"""Tusche und Papier für die Spielgrafiken aus Das Haus auf der Insel.

Die Zeichenfunktionen arbeiten auf der aktuellen Skia-Zeichenfläche c.
Koordinaten in Pixeln, Winkel in Grad, Phasen zwischen 0 und 1.
Der Export rendert die Motive nacheinander in einem Prozess.
"""

import skia as sk
import numpy as np
import cv2
import random as rn
import re
from functools import lru_cache
from math import pi, atan2, cos, sin, sqrt, degrees, hypot

W, H = 1280, 720
ink = "100f1c"
outline = ink
twopi = 2 * pi
c: sk.Canvas | None = None


def sm(a, b, t):
    v = max(0, min(1, (t - a) / (b - a)))
    return v * v * (3 - 2 * v)


def fkey(t, *pairs):
    for (a, x), (b, y) in zip(pairs, pairs[1:]):
        if t < b:
            return x + (y - x) * sm(a, b, t)
    return pairs[-1][1]


def color(k):
    if isinstance(k, str):
        return int(k, 16) | (0xFF000000 if len(k) == 6 else 0)
    return k


def lin(x, y, u, v, *k):
    return sk.GradientShader.MakeLinear([(x, y), (u, v)], [color(i) for i in k])


def rad(x, y, r, *k):
    return sk.GradientShader.MakeRadial((x, y), r, [color(i) for i in k])


def paint(k, w=0, bl=0):
    p = sk.Paint(AntiAlias=True)
    if isinstance(k, sk.Shader):
        p.setShader(k)
    else:
        p.setColor(color(k))
    if w:
        p.setStrokeWidth(w)
        p.setStyle(sk.Paint.kStroke_Style)
        p.setStrokeCap(sk.Paint.kRound_Cap)
        p.setStrokeJoin(sk.Paint.kRound_Join)
    if bl:
        p.setMaskFilter(sk.MaskFilter.MakeBlur(sk.kNormal_BlurStyle, bl))
    return p


def sv(x=0, y=0, rot=0, sx=1, sy=None):
    c.save()
    c.translate(x, y)
    if rot:
        c.rotate(rot)
    if sx != 1 or sy != None:
        c.scale(sx, sx if sy == None else sy)


def rs():
    c.restore()


def clip(x, y, u, v):
    c.clipRect(sk.Rect.MakeLTRB(x, y, u, v))


def rect(x, y, u, v, k, bl=0):
    c.drawRect(sk.Rect.MakeLTRB(x, y, u, v), paint(k, 0, bl))


def el(x, y, rx, ry, k, edge=None, w=1.6, bl=0):
    r = sk.Rect.MakeLTRB(x - rx, y - ry, x + rx, y + ry)
    if k:
        c.drawOval(r, paint(k, 0, bl))
    if edge:
        c.drawOval(r, paint(edge, w))


def line(x, y, u, v, k, w=1, bl=0):
    c.drawLine(x, y, u, v, paint(k, w, bl))


def poly(arr, k, edge=None, w=1.6, bl=0):
    p = sk.Path()
    p.addPoly(arr, True)
    shape(p, k, edge, w, bl)


def shape(p, k, edge=None, w=1.6, bl=0):
    if k:
        c.drawPath(p, paint(k, 0, bl))
    if edge:
        c.drawPath(p, paint(edge, w, bl))


@lru_cache(maxsize=1800)
def path(s):
    if not isinstance(s, str):
        return s
    p = sk.Path()
    mode = ""
    a = []
    for cmd in re.findall(r"[MLCQZ]|[-+]?(?:[0-9]*\.)?[0-9]+(?:e[-+]?[0-9]+)?", s):
        if cmd in ("M", "L", "C", "Q", "Z"):
            if cmd == "Z":
                p.close()
            mode = cmd
            continue
        a.append(float(cmd))
        if mode == "M" and len(a) == 2:
            p.moveTo(*a)
            mode = "L"
            a = []
        if mode == "L" and len(a) == 2:
            p.lineTo(*a)
            a = []
        if mode == "C" and len(a) == 6:
            p.cubicTo(*a)
            a = []
        if mode == "Q" and len(a) == 4:
            p.quadTo(*a)
            a = []
    return p


def draw(d, k, edge=None, w=1.6, bl=0):
    if edge and not bl and w >= 1.02 and isinstance(d, str):
        p, main, rough = inkdrawing(d)
        if k:
            c.drawPath(p, paint(k))
        if rough is not None:
            c.drawPath(rough, paint("76120e14", min(0.98, 0.44 * w)))
            c.drawPath(p, paint("76120e18", min(0.85, 0.36 * w)))
        c.drawPath(main, paint(edge, w * 0.89))
    else:
        shape(path(d), k, edge, w, bl)


def pen(d, k=ink, w=1.6, bl=0):
    if w < 1.6 or w > 5 or bl or not isinstance(d, str):
        return shape(path(d), None, k, w, bl)
    p, main, rough = inkdrawing(d)
    if rough is not None and (k == ink or k == "14121d"):
        c.drawPath(rough, paint("84100412", 0.84))
    c.drawPath(main, paint(k, w * 0.93))


def fbm(shape, seed, octs):
    rng = np.random.default_rng(seed)
    h, w = shape
    g = np.zeros((h, w), np.float32)
    for n, amp in octs:
        s = rng.standard_normal((round(h / n) + 1, round(w / n) + 1), dtype=np.float32)
        g += cv2.resize(s, (w, h), interpolation=cv2.INTER_CUBIC) * amp
    return g


def patina(img, seed, amt=1, blur=0, rough=1):
    a = img.toarray()
    h, w = a.shape[:2]
    xx, yy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    for j, d in enumerate((xx, yy)):
        d += fbm((h, w), seed + j, [(57, 1.52), (16, 0.85), (6, 0.43), (2, 0.26)]) * rough
    a = cv2.remap(a, xx, yy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    n = fbm((h, w), seed + 2, [(66, 4), (22, 3), (8, 2), (4, 1.8), (2, 1.4), (1, 1.9)]) * amt
    a[:, :, :3] = np.clip(
        a[:, :, :3].astype("f") * (1 + n[:, :, None] * 0.009) + n[:, :, None] * 0.48, 0, 255
    ).astype("uint8")
    img = sk.Image.fromarray(a)
    if blur:
        dest = sk.Surface(w, h)
        cn = dest.getCanvas()
        cn.drawImage(
            img,
            0,
            0,
            sk.SamplingOptions(),
            sk.Paint(ImageFilter=sk.ImageFilters.Blur(blur, blur, sk.TileMode.kClamp)),
        )
        return dest.makeImageSnapshot()
    return img


def pine(x, y, w, h, k, R):
    poly([(x - w * 0.032, y), (x - w * 0.012, y - h), (x + w * 0.06, y)], k)
    for sg in (-1, 1):
        for j in range(23):
            p = j / 24
            cy = y - h + p * h * 0.90
            r = w * (0.04 + p**0.8) * R.uniform(0.45, 1.05)
            v = R.uniform(0.08, 0.15) * h
            poly(
                [
                    (x, cy),
                    (x + sg * 0.55 * r, cy + v * 0.63),
                    (x + sg * r, cy + v * 0.85),
                    (x + sg * r * 0.75, cy + v * 0.86),
                    (x + sg * r * 1.1, cy + v * 1.13),
                    (x + sg * r * 0.19, cy + v * 0.85),
                    (x, cy + v),
                ],
                k,
            )


def branch(x, y, theta, l, r, k, R, n):
    if n == 0 or r < 0.52:
        return
    pts = []
    other = []
    for i in range(6):
        w = r * (1 - 0.12 * i)
        pts.append((x + cos(theta) * w, y + sin(theta) * w))
        other.insert(0, (x - cos(theta) * w, y - sin(theta) * w))
        theta += R.uniform(-0.31, 0.31)
        x += sin(theta) * l / 5
        y -= cos(theta) * l / 5
        if i in (1, 3) and R.random() > 0.13:
            branch(
                x,
                y,
                theta + R.choice((-1, 1)) * R.uniform(0.43, 1.22),
                l * 0.68,
                r * 0.34,
                k,
                R,
                n - 1,
            )
    poly(pts + [(x, y)] + other, k)
    branch(x, y, theta, l * 0.85, r * 0.51, k, R, n - 1)


@lru_cache(maxsize=2400)
def _dab(d, width):
    out = sk.Path()
    """Variable Strichbreite, duenne Enden. Mehrere Teilpfade pro Strich sind moeglich."""
    for s in d.split("M")[1:]:
        curve = sk.PathMeasure(path("M" + s), False)
        length = curve.getLength()
        if length < 0.1:
            continue
        n = max(5, int(length * 0.4))
        left = []
        right = []
        for i in range(n + 1):
            u = i / n
            (xx, yy), (tx, ty) = curve.getPosTan(length * u)
            p = (0.05 + 0.6 * sin(pi * u) ** 0.66) * width
            left.append((xx - ty * p, yy + tx * p))
            right.append((xx + ty * p, yy - tx * p))
        out.addPoly(left + right[::-1], True)
    return out


def brush(d, k=outline, width=1.5):
    shape(_dab(d, width), k)


@lru_cache(maxsize=3800)
def inkdrawing(d):
    p = path(d)
    if not isinstance(d, str):
        return p, p, None
    box = p.getBounds()
    s = min(1.38, (box.width() + box.height()) * 0.009)
    if s < 0.3:
        return p, p, None
    results = []
    for run in (0, 1):
        a = sk.Path()
        i = 0
        for verb, pts in p:
            v = int(verb)
            if v == 5:
                if run == 0:
                    a.close()
                continue
            if v > 4:
                continue
            pp = []
            for pt in pts if v == 0 else pts[1:]:
                x, y = pt
                amp = (0.68 if run == 0 else 2.71) * s
                b = i * 11.83 + x * 0.017 + y * 0.041 + 2.17 * run
                dx = amp * (sin(b * 1.31) + 0.23 * cos(i * 6.73))
                dy = amp * (cos(b * 0.97) - 0.42 * sin(i * 2.85))
                pp.extend([x + dx, y + dy])
                i += 1
            if v == 0:
                a.moveTo(*pp)
            elif v == 1:
                a.lineTo(*pp)
            elif v == 2:
                a.quadTo(*pp)
            elif v == 4:
                a.cubicTo(*pp)
        results.append(a)
    return p, *results


def al(k, q):
    return "%02x" % int(255 * min(1, max(0.001, q))) + k


def key(t, *a):
    return fkey(t, *zip(a[::2], a[1::2]))


def light(x, y, w, h, k, p):
    sv(x, y, 0, w, h)
    el(0, 0, 1, 1, rad(0, 0, 1, al(k, p), al(k, p * 0.33), "00" + k))
    rs()


def scrib(x, y, n, sl, h, s=2, k="8220181b"):
    for i in range(n):
        xx = x + s * i
        yy = y + sin(i * 1.65) * 2
        line(xx, yy, xx + sl + 2 * sin(2 * i), yy + h + (i % 3) * 1.5, k, 0.8 + 0.32 * cos(i * 2))


@lru_cache(None)
def font(name, size):
    family = {"georgia": "Georgia", "calibrib": "Calibri", "georgiai": "Georgia"}.get(name, "serif")
    style = sk.FontStyle.Bold() if name == "calibrib" else sk.FontStyle.Normal()
    f = sk.FontMgr.RefDefault().matchFamilyStyle(family, style)
    a = sk.Font(f or sk.Typeface.MakeDefault(), size)
    a.setEdging(sk.Font.Edging.kAntiAlias)
    a.setSubpixel(True)
    return a


def text(s, x, y, size, k="f9edcf", face="georgia", align=0.5, sh=0):
    a = font(face, size)
    x = x - a.measureText(s) * align
    if sh:
        c.drawString(s, x + 1, y + 2, a, paint("df080911", sh, sh * 0.8))
        c.drawString(s, x, y, a, paint("e30b0e14", sh * 0.65))
    c.drawString(s, x, y, a, paint(k))


def eye(x, y, sl=0, shut=0, sad=0):
    sv(x, y, sl)
    brush(
        "M-12 -6 Q-9 -10 6 -8 M-11 -7 L2 -11" if sad == 0 else "M-12 -12 Q-8 -7 7 -7 M-9 -10 L2 -6",
        ink,
        2.4,
    )
    if shut:
        brush("M-9 -2 Q-4 3 3 -1", ink, 2)
    else:
        brush("M-10 0 Q-6 -4 3 -1", ink, 2)
        el(-2, 0, 1.8, 2.3, ink)
    pen("M-8 4 Q-4 6 1 4", "98523731", 0.89)
    rs()


def head(x, y, ang=0, s=1, mood=0, shut=0, speak=0, tears=0, baby=0):
    # Profile turns to the right. The long brow and crooked bridge are kept in every pose.
    sv(x, y, ang, s)
    draw("M-19 -3 L9 1 12 31 -25 36 -20 9Z", "946657", ink)
    draw(
        "M-30 -6 Q-39 -35 -10 -41 C17 -54 36 -42 32 -17 L31 -10 42 5 31 7 Q31 13 27 16 L26 27 16 31 Q5 33 -5 24 L-19 10 -31 8Z",
        lin(-9, 20, 37, -12, "95604f", "da9b72", "edc198") if not baby else "f2c396",
        ink,
        2,
    )
    draw("M-26 5 L-19 -12 -3 -20 26 -29 30 -15 16 -11 7 -4 2 6 -1 19 -10 18 -15 8Z", "45432c2e")
    draw("M3 0 Q15 -6 29 -4 L25 4 14 7 9 5Z", "5383493d")
    draw("M27 -10 L41 5 29 6 24 3Z", "ac5f4c")
    pen("M28 -9 L43 5 32 6 M27 5 L23 4 M31 9 L28 10", ink, 1.05)
    if not baby:
        draw(
            "M-10 4 L-4 12 3 14 11 19 24 17 26 15 29 26 26 25 25 32 21 29 16 34 8 32 2 34 -12 23Z",
            "6c433e",
        )
        scrib(3, 18, 9, -3, 8, 2.7)
        scrib(-9, 9, 5, -4, 9, 2.4)
        brush(
            "M-5 25 L6 35 18 32 M31 15 L16 14 M15 0 L12 4 M32 -19 L22 -21 M-13 9 L0 21", ink, 1.35
        )
    if speak:
        draw("M14 13 Q24 10 29 13 L25 16Z", ink)
    elif mood == 3:
        brush("M10 10 Q16 17 28 11", ink, 1.8)
    else:
        brush("M13 14 Q21 10 29 12", ink, 2.05)
    eye(21, -5, 6 if mood else -9, shut, mood in [1, 3])
    if mood == 2:
        pen("M24 -18 L8 -17 M10 3 L15 5 M-1 23 L7 28", ink, 1)
    draw(
        "M-26 11 L-36 26 -35 15 -47 19 Q-36 10 -40 -6 L-47 -4 -43 -22 -50 -17 Q-39 -42 -19 -44 L-27 -50 2 -48 Q21 -61 37 -49 L31 -48 Q48 -46 47 -32 L38 -35 Q40 -25 26 -21 L30 -29 Q21 -23 3 -23 L-5 -14 -7 1 -13 -3 -14 10Z",
        lin(0, -50, 0, 13, "423138", "201d28", "171722"),
        ink,
        2,
    )
    draw(
        "M-45 -25 Q-25 -45 -3 -42 L-15 -39 3 -39 Q20 -51 34 -45 L19 -40 27 -40 Q6 -31 -26 -30 L-21 -35Z",
        "59403c",
    )
    brush(
        "M-46 -7 Q-35 -37 -11 -41 M-35 -37 Q0 -42 16 -55 M-38 -19 Q-8 -21 1 -30 M-22 -15 L-31 16 M-12 -51 Q10 -47 25 -59 M39 -35 Q45 -31 23 -18",
        ink,
        1.27,
    )
    pen(
        "M-49 -1 L-43 -17 M-19 -48 Q-12 -41 17 -54 M-43 12 Q-37 1 -38 -24 M-4 -46 Q30 -60 41 -46 M30 -26 Q31 -22 14 -16",
        ink,
        0.8,
    )
    draw("M-12 -5 Q-23 -16 -25 -4 Q-23 9 -13 8", "b77e66", ink, 1.7)
    pen("M-21 -4 Q-19 -8 -15 1 L-18 2", "542f2f", 1)
    scrib(-27, -24, 8, -2, 7, 2.45, "a611111c")
    if tears > 0:
        q = min(1, tears)
        pen(f"M17 -3 Q{17 - q * 6} {q * 7} {17 - q * 10} {q * 22 - 3}", "a5dce2c6", 1.14)
        el(17 - 10 * q, 22 * q - 3, 1.1, 1.38, "fcf1da")
        if tears > 1:
            el(8, 19 + 90 * (tears - 1) ** 2, 1.1, 2.2, "def2e7cb")
    rs()


def scarf(x, y, m=0, kid=False):
    sv(x, y)
    draw("M-39 -12 Q-14 -8 19 -13 L32 -1 25 13 8 20 -29 14 -46 3Z", "a04029", ink, 2.1)
    draw("M-43 -8 Q-9 -1 22 -11 L27 -7 Q3 1 -42 -3Z", "e68844")
    pen("M-40 0 Q-22 8 18 2 M-29 12 Q4 13 21 4 M25 -6 L15 9 M17 12 L29 6", "532129", 1.44)
    sv(-33, -4, -34 + 19 * m)
    draw("M0 4 Q-37 6 -61 18 L-56 22 -71 28 -63 29 -75 35 Q-29 28 -5 18Z", "8b3229", ink)
    brush("M-69 27 Q-51 18 -29 17 M-80 32 L-61 24 M-61 36 L-41 28", "dd7841", 1.22)
    rs()
    rs()


def finger(x, y, a=0, s=1, k="d69a74"):
    sv(x, y, a, s)
    draw("M-8 -7 Q-3 -7 1 -10 L8 -13 12 -11 7 -6 Q16 -8 17 -3 L15 4 11 8 -4 8 -11 5Z", k, ink, 1.7)
    pen("M11 -4 L17 -3 M10 0 L17 1 M8 4 L15 5 M-1 -3 L6 -5", "6e3830", 0.96)
    rs()


def limb(ax, ay, bx, by, w, h, k, t=1.8):
    sv(ax, ay, degrees(atan2(by - ay, bx - ax)), 1)
    d = hypot(bx - ax, by - ay)
    draw(
        f"M0 {-w} Q{d * 0.5} {-w * 0.89 - 1} {d} {-h} Q{d + 4} 0 {d} {h} L{d * 0.31} {w} 0 {w} Q{-1.36 * w} 0 0 {-w}Z",
        k,
        ink,
        t,
    )
    brush(
        f"M-2 {w - 2} Q{d * 0.65} {h - 1} {d + 6} {h - 5} M{d - 8} {-h} L{d - 16} 2",
        "8c11131c",
        1.6,
    )
    rs()


def sleeve(ax, ay, bx, by, cx, cy, k="314343", w=1):
    limb(ax, ay, bx, by, 17 * w, 14 * w, k)
    el(bx, by, 13 * w, 13 * w, k)
    limb(bx, by, cx, cy, 14.4 * w, 11.4 * w, k)
    el(bx, by, 12 * w, 11 * w, k)
    sv(cx, cy, degrees(atan2(cy - by, cx - bx)), w)
    pen("M-7 -11 L-8 11 M-4 -9 L-5 12", ink, 1.38)
    el(-12, 6, 1.6, 1.6, "b5935f", ink, 0.6)
    rs()


def shoe(x, y, a, k="251e24"):
    sv(x, y, a)
    draw("M-12 -8 L10 -8 14 -2 Q34 0 32 9 Q29 13 0 11 L-2 8 -2 12 -14 12Z", k, ink, 2)
    pen("M-10 7 Q19 10 31 7 M7 -2 L13 -5 M10 1 L17 -2", "9a7253", 1)
    rs()


def legs(step=0, move=0, sit=0, child=False):
    # stance foot travels opposite the hips until push-off
    for side in (-1, 1):
        p = (step + (0.5 if side < 0 else 0)) % 1
        back = side < 0
        dx = (
            side * 13 * (1 - move)
            + (38 - 152 * p if p < 0.5 else -38 * cos(2 * pi * (p - 0.5))) * move
        )
        lift = (sin(2 * pi * (p - 0.5)) if p > 0.5 else 0) * move
        dx += sit * (59 + 11 * side)
        ay = 106 - 27 * lift - 46 * sit - 3 * move * cos(p * 2 * pi) ** 2
        ax = dx
        u = ax - side * 10
        v = ay
        v0 = hypot(u, v)
        dist = sqrt(max(0, 56**2 - v0**2 / 4)) * (0.37 + 0.63 * max(move, sit))
        kx = (ax + side * 10) / 2 + dist * v / v0
        ky = v / 2 - dist * u / v0
        k = "191b26" if back else "2b2b35"
        limb(10 * side, -4, kx, ky, 18, 13, k)
        limb(kx, ky, ax, ay, 13, 10, k)
        el(kx, ky, 12, 10, k)
        shoe(ax, ay, 30 * lift * cos(2 * pi * (p - 0.5)), "181923" if back else "392c2b")


def trunk(ang=0, mood=0, blink=0, chat=0, tears=0, wind=0, kid=0):
    draw(
        "M-27 -111 Q-52 -107 -52 -77 L-59 -15 -73 30 Q-46 39 3 33 L8 17 11 34 42 31 Q30 -9 36 -52 Q43 -100 11 -107Z",
        lin(-48, -81, 35, -46, "1a262c", "344445", "465853") if not kid else "436974",
        ink,
        2.4,
    )
    draw("M-38 -94 L-24 -11 -40 28 -63 30 Q-52 3 -50 -29Z", "82121925")
    draw(
        "M-37 -85 L-50 -111 -18 -127 12 -121 35 -93 20 -83 26 -77 14 -36 -5 -77Z",
        "35494a",
        ink,
        2.24,
    )
    draw("M-15 -89 L9 -50 16 -73 22 -97Z", "882d23", ink, 1.4)
    brush(
        "M-55 -70 L-60 -12 -69 27 M8 -46 Q8 -17 11 24 M18 -86 L15 -46 M-37 -82 Q-53 -53 -43 -19 M-44 27 L6 30 M39 26 L14 29 M28 -15 L34 4 M19 -94 L27 -84",
        ink,
        1.6,
    )
    for yy in [-51, -28, -5, 18]:
        el(16, yy, 2.5, 2.7, "936c4b", ink, 1)
    scrib(-46, 12, 9, -5, 11, 2.55)
    head(6, -143 + 2 * wind, ang, 1.15 if kid else 1, mood, blink, chat, tears, kid)
    scarf(-1, -101, wind)


def man(
    x,
    y,
    z,
    t=0,
    direction=1,
    walk=0,
    phase=0,
    angle=7,
    mood=0,
    arm=None,
    bag=0,
    chat=0,
    sit=0,
    tear=0,
    kid=0,
):
    b = walk * 3 * cos(4 * pi * phase)
    sv(x, y, 0, z * direction, z)
    sv(0, -118 + 46 * sit + b)
    legs(phase, walk, sit)
    sv(0, 0, 4 + 4 * walk + sit * 4)
    if walk:
        limb(15, -79, 45 + 22 * cos(phase * twopi), -14, 13, 11, "263538")
    trunk(
        angle,
        mood,
        any(0.01 < (t + k) % k < 0.16 for k in [6.8, 11.48]),
        chat,
        tear,
        sin(3 * t) * 0.35 + walk,
        kid,
    )
    if arm is None:
        swing = -cos(twopi * phase) * walk
        ex, ey = -34 + swing * 19, -42
        hx, hy = -19 + swing * 38, 4 - 8 * walk
        if bag:
            hx, hy = -29 + swing * 9, 2
    else:
        ex, ey, hx, hy = arm
    if bag:
        sv(hx - 3, hy, -4 - 4 * sin(phase * twopi))
        pen("M-17 26 L-15 8 Q-14 -1 12 3 L14 19", ink, 5)
        draw("M-51 16 L39 13 45 68 -48 72Z", "613d30", ink, 2.2)
        draw("M-54 15 L40 12 43 29 -51 34Z", "895434", ink)
        for tx in [-36, 21]:
            draw(f"M{tx} 14 L{tx + 8} 14 {tx + 11} 68 {tx + 2} 70Z", "3e2d29", ink, 1.3)
            rect(tx, 28, tx + 10, 34, "cc955f")
        scrib(-14, 53, 11, -7, 11)
        rs()
    finger(hx, hy, 60 if not arm else -16)
    sleeve(-25, -79, ex, ey, hx - 2, hy - 5)
    rs()
    rs()
    rs()


def girl(
    x,
    y,
    z,
    t=0,
    direction=1,
    walk=0,
    phase=0,
    sit=0,
    ang=0,
    chat=0,
    wave=0,
    shade=0,
    reach=0,
    running=False,
):
    sv(x, y, 0, direction * z, z)
    if running:
        sv(0, -89 + 6 * cos(4 * pi * phase - 0.36))
        sv(0, 0, 0, 0.81, 0.76)
        runlegs(phase)
        rs()
        sv(0, 0, 17 + 1.8 * cos(4 * pi * phase))
        sleeve(
            16,
            -59,
            17 - 19 * cos(twopi * phase),
            -32,
            -42 * cos(twopi * phase),
            -54,
            "574030",
            0.76,
        )
    else:
        sv(0, -90 + 37 * sit + walk * 5 * cos(phase * 4 * pi))
        sv(0, 0, 0, 0.81, 0.76)
        legs(phase, walk, sit, True)
        rs()
        sv(0, 0, 3 * walk + 2 * cos(t * 1.7))
    gold = "524039" if shade else "e9a23b"
    gold2 = "433739" if shade else "bd6a24"
    draw(
        "M-25 -85 Q-40 -76 -44 -38 L-59 13 Q-20 27 42 17 L25 -58 Q22 -82 7 -85Z",
        lin(-40, -20, 32, -40, gold2, gold, "695044" if shade else "ffcd5c"),
        ink,
        2.4,
    )
    draw("M-47 -78 Q-27 -105 20 -89 L26 -70 -8 -53Z", gold2, ink)
    pen("M18 -64 L26 19 M-44 10 Q-22 18 42 10 M-26 -34 L2 -29 -1 -4 -28 -8Z", ink, 1.4)
    for yy in [-53, -30, -7]:
        el(16, yy, 2.8, 2.8, "664336", ink, 1)
    sv(4, -115, ang)
    draw(
        "M-11 38 C-57 32 -54 -14 -40 -31 Q-17 -56 14 -44 C41 -39 53 -15 39 14 L45 28Z",
        "4d2927",
        ink,
        2,
    )
    draw(
        "M-24 -20 Q-3 -42 29 -21 L36 -4 43 2 37 6 Q39 31 16 32 L5 38 -20 26Z",
        "453638" if shade else "ebae80",
        ink,
        2,
    )
    if not shade:
        eye(24, 0, -6, abs((t % 3.8) - 0.4) < 0.13 or wave > 0.1, 1)
        el(11, 10, 9, 5, "46bf5040")
        brush("M33 8 L36 7 M16 12 Q22 22 32 14", "65352e", 1.8)
        if chat:
            draw("M17 13 Q25 18 33 14 Q28 26 17 13", ink)
        for i in [8, 12, 16]:
            el(i, 8 + sin(i), 0.94, 0.85, "974b32")
    draw(
        "M-44 9 Q-57 -21 -33 -39 Q-9 -55 20 -43 Q44 -38 44 -15 L34 -17 36 -11 24 -14 14 -25 17 -13 7 -14 3 -8 3 21 -10 17 -16 33 -39 28Z",
        lin(-36, -30, -9, 16, "392127" if shade else "854130", "311d25"),
        ink,
        2.2,
    )
    brush(
        "M-53 7 Q-52 -38 -28 -41 M-38 -19 Q-11 -52 17 -42 M-32 19 Q-28 6 -29 -17 M-16 -23 Q-21 -10 -17 11 M6 -14 L4 29 M19 -30 L29 -11",
        ink,
        1.45,
    )
    brush("M-37 -21 Q-22 -36 2 -34 M-36 -16 L-27 -24 M-21 -26 L-14 -30", "7ded9040", 1.5)
    sv(-35, 14, walk * 22 * cos(phase * twopi) + 6 * sin(t * 2))
    draw(
        "M0 0 L6 11 2 22 8 28 2 38 6 46 -6 52 -15 38 -10 28 -17 17 -8 10 -12 -3Z",
        "5a2926",
        ink,
        1.9,
    )
    draw("M-1 48 L11 40 14 55 0 52 -15 61 -21 44Z", "af3829", ink, 1.7)
    pen("M-12 9 L1 18 M-8 22 L6 27 M-7 32 L4 41", ink, 1)
    rs()
    rs()
    hx = 2 - 28 * walk * cos(twopi * phase) + 62 * wave + 75 * reach
    hy = -6 - 106 * wave - 27 * reach + 8 * sin(5 * t) * wave
    ex = -24 + 20 * wave + 36 * reach
    if running:
        v = cos(twopi * phase)
        hx = -7 + 60 * v
        hy = -33 - 23 * abs(v)
        ex = -29 + 35 * v
    finger(hx, hy, -27 * wave, 0.83, "eebc8d" if not shade else "413438")
    sleeve(-25, -60, ex, -29 - 36 * wave - 12 * reach, hx - 5, hy, gold, 0.82)
    rs()
    rs()
    rs()


def cop(x, y, z, t):
    sv(x, y, 0, z, z)
    legs(0, 0, 0)
    draw(
        "M-60 -90 L-19 -116 30 -110 58 -85 54 28 29 32 27 10 -40 12 -46 34 -61 33Z",
        "192336",
        ink,
        2.6,
    )
    draw("M-37 -103 L9 -44 39 -103 25 -109Z", "788498", ink)
    draw("M-6 -102 L21 -100 13 -94 19 -46 7 -33 -3 -48 3 -93Z", "101521")
    head(1, -142, 2, 1, 0, 1, int(50.05 < t < 59.73 and int(t * 6) % 3 > 0))
    draw("M6 -136 Q14 -141 29 -136 L43 -129 31 -130 23 -132 5 -125 -2 -125Z", "191723", ink)
    draw("M-28 -159 L38 -156 34 -143 13 -141Z", "de131527")
    draw("M-44 -148 L-62 -175 -36 -195 39 -197 55 -179 33 -157Z", "25314a", ink, 2)
    draw("M-39 -149 Q-13 -164 34 -163 L63 -156 Q52 -144 18 -146Z", "0a1424", ink)
    pen("M-45 -154 Q-8 -167 35 -167", "8dacc4", 3)
    draw("M10 -184 L27 -186 25 -175 18 -170 11 -174Z", "d2b37d", ink)
    draw("M-37 -93 L-19 -74 -26 -68 9 -29 -21 -94Z M41 -89 L28 -72 35 -68 15 -29Z", "34435a", ink)
    rect(-48, -16, 46, -7, "111424")
    rect(3, -16, 16, -7, "b8b2a1")
    sleeve(-46, -80, -49, -42, -37, -11, "253551")
    draw("M-58 -86 L-39 -83 -40 -67 -49 -61 -59 -69Z", "58839c", "ddd4a8", 1.5)
    for i in range(8):
        line(-49, -74, -49 + 6 * sin(pi * i / 4), -74 + 6 * cos(pi * i / 4), "ebdbad", 1.6)
    sv(-7, -53)
    rect(-26, -13, 25, 2, "192339")
    text("POLIZEI", 0, 0, 11, "eee5c5", "calibrib")
    rs()
    rs()


def weather(day):
    return [
        ("172535", "52737c", "c69576", "5c7e80", "253b4c", "132231"),
        ("253946", "947267", "f2bd78", "a2a19a", "445962", "263444"),
        ("0b101e", "243149", "476074", "233a50", "111e30", "0c1221"),
        ("476778", "e5976a", "ffe6ab", "efd99d", "6b8181", "47445a"),
        ("4b8599", "efca85", "fff1c8", "a2c2aa", "506f74", "323846"),
    ][day]


def sea(day=0, level=388, sun=420):
    r = rn.Random(99 + day)
    a, b, d, e, h, g = weather(day)
    rect(0, 0, W, H, lin(0, -15, 0, level, a, b, d))
    light(sun, level - 53, 514, 322, "ffde91", 0.17 if day < 3 else 0.59)
    if day > 2:
        el(sun, level - 54, 39, 39, "ffefba")
        light(sun, level - 54, 150, 149, "ffedc5", 0.65)
    for i in range(96):
        x = r.uniform(-70, 1350)
        y = r.uniform(-85, level - 57)
        w = r.uniform(39, 296)
        hh = r.uniform(0.9, 26) * (1 - y / level + 0.15)
        k = al(r.choice([a, a, a, h, "f7c991" if day != 2 else "4e6a84"]), r.uniform(0.06, 0.26))
        sv(x, y, r.uniform(-4, 1), w / 120, hh / 20)
        draw(
            "M-145 15 Q-73 -3 -42 0 Q-10 -25 26 -6 Q41 -4 54 4 L156 15 Q87 16 15 13 L23 20Z",
            k,
            bl=r.uniform(0.3, 5),
        )
        rs()
    for i in range(68):
        x = r.uniform(0, 1260)
        y = r.uniform(10, level - 3)
        line(x, y, x + r.uniform(21, 167), y - r.uniform(-1, 7), al(d, 0.13), r.uniform(0.7, 3))
    for j in range(2):
        pts = [(-20, level + 4)]
        for x in range(-20, 1321, 20):
            y = (
                (22 + 19 * j)
                * (0.5 + 0.39 * cos(x / 148) + 0.14 * sin(x / 54) + 0.08 * cos(x / 27))
                * r.uniform(0.8, 1.2)
            )
            pts.append((x, level - y))
        poly(pts + [(1320, level + 6)], al(h if j == 0 else g, 0.32), bl=2)
    rect(-2, level, 1300, 760, lin(0, level, 0, 742, e, h, g))
    for i in range(1160):
        x = r.uniform(-15, 1275)
        y = r.uniform(level, 720)
        q = (y - level) / (732 - level)
        u = r.uniform(0.5, 2)
        dx = u * (13 + q * 58)
        line(
            x,
            y,
            x + dx,
            y + r.uniform(-4, 4) * q,
            al(r.choice([h, d, e, g]), r.uniform(0.07, 0.6)),
            r.uniform(0.5, 2.1) + q,
        )
    for i in range(150):
        y = r.uniform(level + 1, 720)
        x = r.gauss(sun, 14 + (y - level) * 0.31)
        line(x, y, x + r.uniform(8, 65), y, al(d, 0.23 if day < 3 else 0.57), r.uniform(0.6, 3))
    pen(f"M0 {level} L1280 {level}", al(d, 0.76), 1.85)


def waves(t, day=0, level=388):
    r = rn.Random(16)
    for j in range(62):
        v = r.random()
        x = r.uniform(-60, W) + 26 * sin(0.88 * t + j)
        y = level + (710 - level) * v + 2.7 * sin(t * 1.6 + j)
        q = 0.20 + 0.19 * sin(1.33 * t + 3.1 * j)
        line(x, y, x + v * 60 + 19, y + 1, al(weather(day)[2], q), 0.7 + v * 1.5)


def tower(x, y, s, day=0):
    sv(x, y, 0, s)
    pale, shade, belt = (
        ("828480", "3f5055", "773c39") if day < 3 else ("f4d495", "916257", "ac4730")
    )
    draw("M-63 2 L-36 -244 36 -244 62 2Z", lin(-53, 0, 54, 0, pale, shade, "263340"), ink, 2)
    draw("M-49 -144 L46 -144 51 -97 -52 -94Z", lin(-36, 0, 35, 0, belt, "462f32"))
    for i in [-56, -176, -207]:
        rect(-24, i, -11, i + 21, "182536")
        line(-25, i, -25, i + 20, "efd09b", 2)
    draw(
        "M-55 -255 L52 -255 51 -245 36 -234 -41 -235 -55 -248Z M-44 -306 L-10 -326 0 -346 9 -326 45 -306Z",
        "192734",
        ink,
        2,
    )
    rect(-35, -306, 34, -253, lin(-38, 0, 29, 0, "84665b", "d69556", "49454a"))
    for u in [-37, -19, 0, 20, 36]:
        line(u, -307, u, -252, "192737", 5)
    pen("M-56 -253 L-56 -270 53 -270 53 -251 M0 -363 L0 -325", ink, 2.5)
    for i in range(-48, 52, 10):
        line(i, -270, i, -253, ink, 1.6)
    draw("M-26 0 L-26 -26 Q-18 -47 -3 -28 L-3 0Z", "25222a", ink)
    scrib(-51, -88, 13, 6, 6, 2.5, "524c3430")
    rs()


def rocks(x, y, s, k, r):
    sv(x, y, 0, s)
    for i in range(27):
        u = r.uniform(-210, 210)
        v = r.uniform(-15, 19)
        w = r.uniform(8, 49)
        poly([(u - w, v), (u - w * 0.66, v - w * 0.5), (u + w * 0.2, v - w * 0.82), (u + w, v)], k)
    rs()


def island(day=0):
    k = weather(day)[5]
    draw(
        "M606 401 Q660 395 739 355 L768 348 820 316 852 314 904 291 Q995 273 1040 296 L1126 318 1170 344 1287 365 1299 399Z",
        k,
    )
    r = rn.Random(21)
    for x in [810, 908, 1000, 1110, 1192]:
        rocks(x, 399, 0.58, k, r)
    tower(957, 290, 0.584, day)
    for i in range(16):
        x = r.randint(1050, 1244)
        pine(x, 360, r.randint(8, 22), r.randint(37, 82), k, r)
    draw("M787 360 L787 319 769 321 805 293 859 293 883 325 868 324 868 362Z", k)
    rect(839, 326, 846, 334, "ffc374")
    light(841, 329, 26, 22, "db8034", 0.43)


def gulls(t, day=0, yy=175):
    for j in range(4):
        x = 205 + 36 * t + 68 * j
        y = yy + 15 * sin(j * 6.8 + t * 0.9) + j % 2 * 28 - j * 8
        sv(x, y, -4, 0.64 + 0.16 * sin(j))
        h = -5 + sin(t * 3.1 + j * 0.68) * 9
        pen(f"M-21 {h} Q-10 {h - 4} 0 1 Q8 {h - 7} 17 {h - 1}", weather(day)[5], 2.1)
        rs()


def bridge():
    g = "131c29"
    draw(
        "M-12 273 L405 289 410 306 477 312 432 327 344 336 87 329 -9 350Z M1291 290 L863 294 795 325 839 333 891 327 1290 341Z",
        g,
    )
    for x in [22, 302, 930, 1224]:
        draw(
            f"M{x - 65} 311 L{x + 64} 309 {x + 32} 342 {x + 23} 522 {x - 27} 520 {x - 33} 344Z",
            lin(x - 50, 0, x + 40, 0, g, "283441", g),
        )
        rect(x - 48, 483, x + 44, 531, g)
        pen(f"M{x + 39} 336 L{x + 26} 502 M{x - 33} 349 L{x + 23} 362", "324150", 2)
    for j in list(range(0, 410, 40)) + list(range(875, 1300, 40)):
        y = 274 + j * 0.037 if j < 500 else 293
        line(j, y, j + 1, y - 22, g, 4)
        line(j - 1, y - 21, j + 41, y - 20, g, 4)
        line(j + 3, y - 10, j + 39, y - 10, g, 2)
    draw("M293 318 L381 319 604 480 616 535 560 512Z M890 308 L846 353 707 404 737 371Z", g)
    pen(
        "M353 297 Q379 405 671 493 M371 298 Q639 648 833 308 M868 301 Q807 390 746 373 M767 367 L690 434 650 435 M455 324 L467 363 M398 290 L463 290 485 305",
        g,
        3,
    )
    for x in range(430, 608, 31):
        y = 316 + (x - 385) * 0.8
        line(x, y, x + 18, y - 25, g, 3)
        line(x + 18, y - 25, x + 50, y + 2, g, 3)
    light(645, 405, 403, 136, "839398", 0.21)


def reed(x, y, h, k, r):
    sv(x, y, r.uniform(-20, 17), h / 100)
    for i in range(6):
        w = r.uniform(-53, 42)
        a = r.uniform(41, 107)
        draw(f"M0 0 Q{w * 0.36} {-a * 0.69} {w} {-a} Q{w * 0.42} {-a * 0.56} 6 0Z", k)
    rs()


def field(y, k, seed=12, h=72):
    r = rn.Random(seed)
    for i in range(85):
        x = r.uniform(-20, 1300)
        reed(x, y + r.uniform(-4, 15), h * r.uniform(0.34, 1.56), k, r)
    rect(-30, y + 14, W + 20, 795, k)


def boat(x, y, s):
    sv(x, y, 0, s)
    draw("M-174 -23 Q0 -11 181 -34 L161 11 Q78 20 -152 14Z", "121e2c", ink, 2.1)
    draw("M-162 3 Q19 10 167 1 L161 13 -151 14Z", "732f28")
    draw(
        "M-137 -22 L-132 -60 -72 -65 -61 -93 20 -92 47 -69 91 -62 93 -27Z",
        lin(-64, -84, 39, -24, "b28d69", "485456"),
        ink,
        2,
    )
    draw("M-123 -63 L-126 -108 -98 -108 -93 -62Z M-62 -98 L41 -99 38 -91 -65 -91Z", "162733", ink)
    rect(-124, -99, -98, -88, "9b4c37")
    for j in range(8):
        rect(-119 + j * 27, -53, -103 + j * 27, -36, "ffc376" if j not in (2, 6) else "252c35")
        if j not in (2, 6):
            light(-110 + j * 27, -45, 31, 26, "ff9148", 0.39)
    for j in range(4):
        rect(-54 + j * 20, -87, -41 + j * 20, -72, "ffd595")
    pen(
        "M-25 -94 L-24 -153 M-41 -122 L-9 -122 M-25 -133 L-113 -68 M-23 -144 L110 -42 M-22 -146 L-22 -112",
        "182331",
        1.8,
    )
    light(-24, -146, 12, 12, "ffad66", 1)
    for j in range(4):
        el(-135 + j * 75, -17, 8, 11, None, "111723", 4)
    for j in range(4):
        line(86 + j * 21, -25, 86 + j * 21, -41, ink, 1.7)
    line(86, -41, 151, -41, ink, 2)
    pen("M-189 9 Q-52 17 130 11 L181 6 M-213 15 L-138 18 M156 11 L203 8", "dfd0a6", 2)
    rs()


def house(x, y, s, k, day=False):
    sv(x, y, 0, s)
    draw(
        "M-146 -142 L-143 -1 144 4 150 -154 56 -231Z",
        lin(-60, -200, 25, -20, "484048", k, "38414a"),
        ink,
        2,
    )
    draw(
        "M-157 -124 L-84 -227 68 -241 171 -131 148 -127 64 -213 -12 -126Z M-74 -215 L-74 -260 -47 -257 -47 -218Z",
        "101823",
        ink,
        2,
    )
    for i in range(-119, -2, 9):
        line(-141, i, 138, i + 2, "88201f27", 1.54)
        line(-141, i - 2, 138, i, "505d6e73", 0.9)
    for xx in [-92, -37, 74]:
        yy = -179 if xx == 74 else -98
        rect(xx - 21, yy - 5, xx + 21, yy + 58, "13202c")
        rect(xx - 16, yy, xx + 16, yy + 53, "62828c" if day else "283746")
        line(xx, yy, xx, yy + 54, "171b2a", 3)
        line(xx - 17, yy + 22, xx + 16, yy + 22, "131f29", 3)
        line(xx - 25, yy + 58, xx + 21, yy + 58, "727674", 3)
    rect(43, -106, 103, 0, "101620")
    rect(50, -101, 96, -3, "29232d")
    for i in range(4):
        rect(54 + i * 10, -94, 60 + i * 10, -69, "3f5157")
    el(87, -49, 3, 3, "cc934e")
    pen("M17 0 L18 -112 116 -115 119 0 M3 -109 L112 -118", "101823", 5)
    rect(32, 0, 110, 9, "64534a")
    rect(27, 8, 117, 15, "332d33")
    rs()


def arrival():
    sea(1, 331, 216)
    t = "162331"
    r = rn.Random(9)
    draw(
        "M0 473 L221 425 386 348 Q613 242 833 265 L1035 222 1296 123 1292 687 0 744Z",
        lin(0, 296, 0, 660, "22313a", "142229", "0e1720"),
    )
    for i in range(44):
        x = r.randrange(380, 1301)
        pine(
            x,
            318 + r.randrange(-43, 40),
            r.uniform(13, 62),
            r.uniform(60, 300) * (0.64 + abs(x - 717) / 850),
            t,
            r,
        )
    house(725, 348, 1.12, "26303b")
    draw(
        "M0 565 Q520 553 675 458 L546 446 Q590 388 777 348 L823 349 Q665 408 710 418 L844 432 Q940 482 1230 720 L-10 733Z",
        lin(634, 347, 679, 650, "a78664", "67575a", "31323c"),
    )
    for i in range(190):
        x = r.uniform(-40, W)
        y = r.uniform(457, 709)
        line(x, y, x + r.uniform(2, 77), y - r.uniform(-1, 4), "324e3734", r.uniform(1, 5))
    for j in range(10):
        x = 311 + j * 42
        y = 450 - 9 * j
        line(x, y, x - 5, y - 63, t, 7)
        line(x - 4, y - 56, x + 40, y - 66, t, 5)
    for x in [133, 976, 1167]:
        branch(x, 620, -0.14, 345, 20, "101923", r, 5)
    for i in range(56):
        x = r.choice([r.uniform(0, 285), r.uniform(845, 1300)])
        reed(x, 519, r.uniform(18, 161), "121d24", r)
    field(685, "0d141b", 32, 68)
    pen(
        "M0 134 Q360 200 552 132 M1124 86 Q812 187 551 135 M552 109 L546 350 M531 124 L575 117",
        t,
        3.8,
    )


def room():
    # Entry, stairs, photos, and the unused phone stay in a single frame
    r = rn.Random(43)
    rect(0, 0, W, H, lin(0, 5, 0, 660, "101422", "2c2d37", "362c2c"))
    rect(0, 113, 1280, 508, rad(842, 275, 614, "966146", "654332", "312931", "141825"))
    for j in range(0, 1280, 18):
        line(j, 108, j + 2, 456, "283c1e19", 3)
        for i in range(6):
            yy = 130 + i * 48
            poly([(j, yy), (j + 4, yy + 6), (j, yy + 12), (j - 4, yy + 6)], "22402d26")
    for i in range(85):
        x = r.uniform(40, 1190)
        y = r.uniform(108, 412)
        el(x, y, r.uniform(1, 12), r.uniform(3, 59), "10351b16", bl=3)
    rect(0, 389, 1280, 510, lin(0, 383, 0, 522, "442c26", "211a22"))
    for x in range(0, W, 30):
        line(x, 392, x, 513, "191322", 2.2)
        line(x + 4, 395, x + 4, 510, "5b3e31", 2)
    for y in [103, 116, 384, 394, 489, 509]:
        line(1, y, 1280, y, "161523", 9)
        line(-1, y - 4, 1281, y - 4, "684734", 1.9)
    rect(0, 511, 1280, 722, rad(778, 513, 619, "8e5c41", "483033", "151521"))
    for j in range(14):
        y = 512 + j * j * 2.35
        line(0, y, 1280, y + 1, "97201921", 1.5)
        for i in range(12):
            x = r.randint(0, 1164)
            line(x, y - 4, x + r.randint(10, 79), y - 6, "417c573e", 1)
    for i in range(-4, 6):
        line(611 + i * 96, 510, 602 + 211 * i, 730, "55231c22", 1.8)
    draw("M404 536 L782 536 931 642 302 645Z", "592f2f", "1e1721", 3)
    pen("M411 546 L778 546 887 626 340 627Z", "9f6641", 4)
    for i in range(20):
        x = 368 + i * 27
        line(x, 640, x - 3, 650, "aa7b51", 2)
    # stair vanishing off to the left
    rect(0, 109, 298, 508, "111524")
    draw("M-33 197 L7 175 385 484 385 517 -39 540Z", "28232c", ink)
    for i in range(10):
        x = 282 - i * 33
        y = 488 - i * 28
        rect(x, y, x + 87, y + 29, "38292c")
        rect(x - 3, y - 3, x + 93, y + 6, "77513d")
        line(x, y + 5, x + 91, y + 6, "201822", 3)
        line(x + 6, y, x + 7, y - 104, "15141f", 8)
        line(x + 10, y - 4, x + 11, y - 95, "5d3d34", 2)
    pen("M-13 128 L307 396 M-6 239 L313 510", "100f18", 14)
    pen("M-7 121 L308 386", "765345", 3)
    rect(292, 355, 315, 515, "1e1922")
    el(304, 354, 15, 19, "4b3029", ink, 2)
    # front door and small window
    rect(395, 136, 626, 516, "171724")
    for x in [397, 614]:
        rect(x, 140, x + 12, 513, "543325")
        line(x + 7, 146, x + 7, 506, "332324", 3)
    rect(411, 150, 610, 509, "0d1421")
    pen("M383 143 L639 141 M390 131 L634 130", "161620", 11)
    rect(1012, 132, 1215, 407, "1a1921")
    rect(1023, 145, 1204, 393, lin(0, 140, 0, 393, "142334", "435363", "203040"))
    for i in range(7):
        pine(1025 + 29 * i, 389, 29, r.randint(53, 138), "172330", r)
    for x in [1084, 1146]:
        line(x, 145, x, 397, "161420", 7)
    for y in [218, 304]:
        line(1024, y, 1204, y, "161523", 8)
    rect(1002, 390, 1233, 408, "332327")
    for j in [-1, 1]:
        sv(1111, 128, 0, j, 1)
        draw(
            "M27 1 Q23 136 89 189 Q55 205 52 296 L130 286 125 3Z",
            lin(40, 0, 121, 0, "443039", "261e2b", "161821"),
            ink,
        )
        pen("M55 0 Q52 111 101 187 M82 291 Q68 258 104 185 M110 0 L111 160", "724739", 2)
        rs()
    # sight line to photographs and lamp
    for xx, yy, z, a, k in [
        (750, 247, 0.47, -4, 1),
        (893, 207, 0.28, 4, 0),
        (892, 312, 0.30, -3, 2),
        (691, 340, 0.18, 6, 0),
    ]:
        frame(xx, yy, z, a, k)
    pen("M969 0 L969 180", "1b161d", 3)
    light(967, 221, 295, 281, "ffa451", 0.36)
    light(965, 219, 92, 102, "ffac41", 0.76)
    el(968, 209, 13, 22, "ffe3a2")
    draw(
        "M914 205 Q930 174 959 173 L962 161 974 161 976 175 Q1000 178 1019 204Z",
        lin(925, 169, 1002, 203, "3d302a", "815031", "2b1f26"),
        ink,
    )
    pen("M918 206 L1016 205", "ffd783", 3)
    for j in [52, 1194]:
        rect(j, 2, j + 63, 720, "0f111c")
    draw("M-10 0 L1290 0 1290 64 890 79 0 43Z", "0a111c")


def frame(x, y, s, a, k):
    sv(x, y, a, s)
    rect(-132, -111, 146, 119, "70140d18", 6)
    rect(-142, -122, 141, 120, "2d1f24")
    rect(-136, -116, 136, 114, "875034")
    rect(-129, -108, 129, 109, "3b2627")
    rect(-120, -101, 120, 101, "ddae77")
    rect(-106, -87, 106, 87, lin(0, -85, 0, 82, "887159", "edc989", "88654d"))
    sv()
    clip(-106, -87, 106, 87)
    if k == 1:
        family_photo()
    elif k == 2:
        boat(-4, 46, 0.7)
    else:
        tower(19, 80, 0.44, 0)
        draw("M-120 69 L36 29 120 65 120 94 -120 93Z", "574641")
    rect(-107, -88, 107, 88, "3aaf7d4d")
    draw("M-120 -88 L-41 -88 -84 90 -130 90Z M-29 -88 L-11 -88 -66 88 -72 88Z", "23ffefc2")
    pen("M92 -87 L86 -28 95 -8 91 19 96 87 M-104 -42 L-81 -45 -68 -39", "6aeed39c", 1)
    rs()
    rs()


def door(q, t):
    # Door leaf hinges on the right, handle emerges from shadow on the left
    if q > 0.01:
        sv()
        clip(410, 149, 607 - 181 * (1 - q), 508)
        rect(412, 150, 609, 510, lin(0, 150, 0, 510, "161e33", "405b74", "1d2636"))
        for j in range(4):
            pine(418 + 54 * j, 470, 52, 221, "111c2a", rn.Random(98 + j))
        rect(412, 477, 608, 509, "35404a")
        rs()
        poly(
            [(420, 509), (426 + 180 * q, 509), (425 + 314 * q, 607), (348, 607)],
            lin(0, 511, 0, 597, al("4c7cb4", 0.33 * q), "001c3443"),
        )
    sv(605, 150, 0, max(0.035, 1 - 0.94 * q), 1)
    rect(-191, 0, 3, 360, lin(-184, 0, 0, 0, "422a28", "613c2c", "301f21"))
    for u in [-170, -86]:
        rect(u, 147, u + 70, 333, "302026")
        rect(u + 5, 152, u + 65, 327, "512f26")
        pen(f"M{u + 4} 327 L{u + 65} 327 {u + 65} 151", "794f3b", 2.7)
    rect(-173, 14, -14, 128, "211a22")
    for j in range(4):
        x = -166 + j * 39
        rect(x, 21, x + 30, 121, lin(0, 24, 0, 120, "1c2837", "3b4c59", "263442"))
    rect(-183, 164, -161, 214, "25202b")
    el(-172, 183, 11, 11, "c28a4b", ink, 1.8)
    rs()


def telephone(x, y, s=1):
    sv(x, y, 0, s)
    draw("M-45 0 L-39 -21 -24 -34 -21 -50 28 -50 29 -35 42 -26 49 1Z", "1a1921", "110f19", 1.8)
    el(5, -21, 23, 14, "79624b", ink, 1.7)
    el(5, -21, 10, 7, "211b23")
    for j in range(10):
        el(5 + 17 * cos(j * 0.57), -21 + 9 * sin(j * 0.57), 3, 2, ink)
    draw(
        "M-54 -39 Q-57 -62 -40 -65 L39 -64 Q56 -62 56 -39 L36 -34 26 -51 -25 -51 -32 -37Z",
        "111620",
        ink,
    )
    pen("M-49 -56 Q-44 -64 29 -60 M-40 -5 L21 -4", "7d6455", 1.8)
    for j in range(19):
        el(-46 - j * 0.7, -44 + j * 2.1, 4, 2.8, None, "0e0e15", 1.6)
    rs()


def desk():
    draw("M857 424 L1169 413 1201 453 855 454Z", "9e704d", ink, 2.8)
    for x in [868, 1153]:
        rect(x, 454, x + 22, 553, "261c22")
        line(x + 2, 456, x + 3, 551, "5e3a30", 3)
    rect(853, 450, 1201, 481, "4e3029")
    rect(850, 450, 1210, 457, "2c2023")
    telephone(950, 440, 1)
    for i in range(4):
        rect(
            1033 + i * 5,
            427 - i * 11,
            1123 + i * 2,
            435 - i * 11,
            ["593829", "3e3330", "694431", "573535"][i],
        )
    pen("M978 433 Q993 441 984 459 Q969 491 1002 517 L1018 519", "140f16", 3.3)
    rect(1012, 515, 1025, 523, "15111a")
    draw(
        "M0 542 L94 519 152 559 181 706 0 720Z M1196 432 L1230 234 1280 262 1280 720 1162 731Z",
        "0c101b",
        bl=5,
    )


def flash(t):
    if not 39 < t < 66:
        return
    q = sm(39, 40.5, t) * sm(66, 63, t)
    for j, k in enumerate(["365bff", "f02c27"]):
        h = q * (0.035 + 0.965 * (0.5 + 0.5 * cos((t - 40) * 4.75 + pi * j)) ** 2.5)
        light(525, 244, 512, 406, k, 0.38 * h)
        light(1114, 270, 391, 374, k, 0.63 * h)
        light(1127, 493, 235, 40, k, 0.37 * h)
        if t < 48.8 or t > 64:
            light(511, 213, 103, 83, k, 0.65 * h)
        light(608, 559, 431, 119, k, 0.28 * h)


def shore(day=3):
    sea(day, 393, 411)
    r = rn.Random(34)
    draw(
        "M-3 553 L218 499 315 517 508 451 676 455 788 391 939 385 1143 337 1308 360 1334 741 -6 750Z",
        lin(0, 387, 0, 735, "755951", "36303a", "151c29"),
    )
    tower(957, 398, 1.02, day)
    draw(
        "M-16 597 Q182 539 480 524 L652 524 Q773 531 798 484 L763 482 Q880 418 1021 395 L1067 394 Q862 460 867 469 L923 479 Q807 609 30 688Z",
        lin(0, 399, 0, 635, "edb779", "ca8961", "564455"),
    )
    for i in range(72):
        x = r.uniform(53, 1280)
        y = 569 - 0.146 * x + r.uniform(-4, 33)
        reed(x, y, abs(sin(x / 67)) * r.uniform(11, 57), "49383b", r)
    for i in range(7):
        x = 1071 + i * 33
        y = 398 - i * 6
        line(x, y, x - 5, y - 48, "30212c", 5)
        line(x - 4, y - 42, x + 30, y - 48, "34232a", 3)
    smallgrave(880, 445, 0.271)
    field(685, "1d1b28", 36, 78)
    for i in range(74):
        x = r.uniform(-20, 1311)
        reed(x, 741, r.uniform(58, 151), "121722", r)


def flower(x, y, z, a=0):
    sv(x, y, a, z)
    pen("M0 5 Q6 27 -3 64", "454c33", 2.1)
    draw("M1 43 Q-13 31 -15 21 Q0 25 1 43Z M0 50 Q5 33 16 31 Q13 42 0 50Z", "606139")
    for j in range(8):
        sv(0, 0, j * 45)
        el(0, 8, 3.8, 7, "fff3d4", "844537", 0.56)
        rs()
    el(0, 0, 5.1, 5.1, "d98939")
    rs()


def smallgrave(x, y, z):
    sv(x, y, -1.7, z)
    r = rn.Random(99)
    el(25, 17, 185, 20, "7540242b", bl=5)
    draw(
        "M-100 -8 L-103 -165 C-90 -230 74 -229 95 -178 L100 -4Z",
        lin(-90, -209, 65, 0, "d6b87d", "9a8474", "826558"),
        "392932",
        3,
    )
    draw("M-101 -4 L-105 -170 Q-89 -210 -14 -213 C-80 -193 -84 -182 -87 -155 L-85 -4Z", "5f4846")
    brush("M-81 -168 Q-29 -228 80 -183 L88 -44 M85 -151 L85 -122", "f0ca84", 3.3)
    pen("M-75 -14 L-79 -153 Q-11 -220 80 -164 L82 -14", "684c41", 2)
    for i in range(102):
        dx = r.randrange(-92, 85)
        dy = r.randrange(-178, -19)
        line(
            dx,
            dy,
            dx + r.randint(-2, 3),
            dy + r.randint(0, 8),
            r.choice(["33736153", "29f2c280"]),
            r.uniform(0.7, 3.3),
        )
    brush("M-26 -164 Q-12 -169 0 -155 Q9 -169 27 -168 M-11 -158 Q-4 -159 0 -154", "4b3732", 3.7)
    text("LENA", 0, -110, 35, "ffe4a8", "georgia")
    text("LENA", -1, -111, 35, "3b2c2d", "georgia")
    text("1991 – 1997", 0, -78, 18, "392b2c")
    pen("M-23 -62 L23 -62", "584339", 1.33)
    draw("M-118 -18 L111 -20 134 -3 132 15 -121 18Z", "5f4b47", "483234", 2)
    pen("M-117 -11 L120 -15", "c69761", 3)
    draw("M-109 16 L123 10 203 71 -47 78Z", "473831", "6b5041", 4)
    for i in range(32):
        u = r.uniform(-64, 176)
        v = 29 + r.uniform(-4, 33)
        reed(u, v, r.uniform(18, 65), r.choice(["40442e", "5a5434", "655339"]), r)
    for i in range(17):
        flower(r.uniform(-87, 138), r.uniform(-32, 31), r.uniform(0.49, 0.84), r.uniform(-35, 35))
    rs()


def graveview():
    sea(3, 355, 456)
    r = rn.Random(343)
    draw(
        "M911 -35 L1333 -27 1339 635 831 547Z",
        lin(882, 0, 1302, 0, "f0b879", "a76c56", "513d40"),
        ink,
        3,
    )
    draw("M902 -2 L1300 -7 1293 86 891 71Z", lin(959, 30, 1256, 20, "9e4735", "512834"))
    for i in range(2, 15):
        y = i * 34
        line(910 - y * 0.13, y, 1285, y + 22, "64362325", 2.3)
        for j in range(3):
            x = 930 + 145 * j + (i % 2 * 72)
            line(x, y + (x - 910) * 0.052, x - 5, y + 36 + (x - 911) * 0.052, "44352021", 1.7)
    draw(
        "M-9 540 Q520 440 1283 464 L1302 780 -6 750Z",
        lin(0, 460, 0, 710, "d49c63", "745346", "342634"),
    )
    for i in range(150):
        x = r.uniform(-12, 1302)
        reed(x, 549, r.uniform(21, 83), "674431", r)
    smallgrave(817, 536, 1.36)
    field(685, "251e27", 27, 58)
    for j in range(41):
        x = r.choice([r.uniform(0, 265), r.uniform(1091, 1311)])
        reed(x, 742, r.uniform(86, 175), "151825", r)


def quiet():
    sea(3, 378, 942)
    r = rn.Random(418)
    draw("M0 56 L95 -40 200 548 0 555Z", lin(0, 0, 200, 0, "2b2132", "94594a", "f2af68"))
    draw("M1 478 L382 531 1280 564 1280 723 0 729Z", lin(0, 500, 0, 720, "684844", "272335"))
    for i in range(50):
        x = r.uniform(0, 1203)
        reed(x, 588, r.uniform(35, 91), "544044", r)
    for x in [-51, 141, 329, 509, 733, 928, 1139]:
        w = 235
        poly(
            [
                (x, 502),
                (x + 18, 479),
                (x + w - 7, 475),
                (x + w, 513),
                (x + w - 17, 605),
                (x - 2, 619),
            ],
            lin(0, 481, 0, 611, "a26c50", "6c463c", "412e38"),
            ink,
            2,
        )
        line(x + 24, 484, x + w - 14, 480, "e69f6b", 4)
        for j in range(20):
            xx = r.uniform(x + 14, x + w - 25)
            y = r.uniform(516, 588)
            line(xx, y, xx + 9, y - 4, "49382326", 1.3)
    field(701, "151927", 54, 69)
    for i in range(33):
        x = r.choice([r.uniform(-16, 359), r.uniform(923, 1298)])
        reed(x, 746, r.uniform(84, 248), "181822", r)


def city():
    r = rn.Random(27)
    rect(-20, -10, 1310, 740, lin(0, 0, 0, 603, "55889e", "f7d197", "e4956c"))
    light(351, 190, 360, 360, "ffdb8d", 0.63)
    el(351, 190, 47, 47, "fff0bf")
    for j in range(41):
        x = r.randrange(-163, 1310)
        y = r.randrange(0, 322)
        w = r.randrange(45, 235)
        el(x, y, w, r.uniform(3, 19), "46ffedc9", bl=4)
        line(x - w * 0.81, y + 9, x + w, y + 7, "67feefcd", 2)
    for j, k in enumerate(["ae7f70", "836567", "544d59"]):
        for i in range(-1, 15):
            x = i * 112 - j * 36
            y = r.randint(153 + 75 * j, 318 + 85 * j)
            if 180 < x < 490:
                y += 88
            rect(x, y, x + 118, 710, k)
            rect(x + 12, y - 17, x + 73, y + 1, k)
            line(x + 50, y, x + 51, y - r.randrange(21, 83), k, 3)
            if j == 1:
                rect(x + 2, y, x + 32, 640, "725963")
            for a in range(4):
                for b in range(7):
                    v = y + b * 36 + 14
                    u = x + 13 + a * 24
                    rect(
                        u,
                        v,
                        u + 12,
                        v + 19,
                        r.choice(["70ffd592", "61302c40", "6bf9a652", "60ffdfb8"]),
                    )
    light(419, 292, 693, 414, "ffdc9c", 0.4)


def bookpile(x, y, z):
    sv(x, y, 0, z)
    for j, k in enumerate(["663331", "465552", "9c663e", "35404a", "ba8352"]):
        a = 6 * sin(4 * j)
        b = -j * 13
        rect(a - 3, b - 4, a + 110, b + 11, k)
        rect(a + 11, b - 2, a + 110, b + 8, "b09e7c")
        line(a + 13, b + 2, a + 106, b + 2, "735847", 1.3)
    rs()


def office():
    r = rn.Random(763)
    city()
    for x in [46, 319, 607, 931, 1223]:
        rect(x, 0, x + 23, 591, "242430")
        line(x + 22, 0, x + 22, 581, "9f6244", 4)
    for i in range(13):
        y = 15 + i * 29
        if i < 4:
            rect(0, y, 1280, y + 13, "af332939")
        else:
            line(30, y, 1161, y, "6f51404a", 1)
    rect(0, 426, W, 441, "513739")
    rect(0, 434, W, 571, "2f2732")
    rect(0, 491, W, 733, lin(0, 488, 0, 733, "865e50", "402937", "1c1c29"))
    for i in range(-3, 6):
        line(611 + i * 142, 491, 550 + i * 361, 736, "362230", 2)
    rect(1056, 1, 1284, 603, "241e29")
    for i in range(4):
        y = 97 + i * 127
        for j in range(9):
            x = 1070 + 22 * j
            u = r.randrange(58, 103)
            rect(x, y - u, x + 20, y, r.choice(["75402e", "454048", "86533b", "405353", "c28d61"]))
            rect(x + 3, y - u + 7, x + 17, y - u + 21, "c69463")
            line(x + 4, y - 8, x + 17, y - 8, "dfa566", 1.8)
        rect(1049, y, 1281, y + 18, "5d3c32")
    # small working model and rolls on the sill
    for j in range(2):
        sv(129 + 86 * j, 433, 0, 0.4)
        house(0, 0, 1, "b88250", True)
        rs()
    draw("M240 725 L203 544 219 414 820 423 902 489 886 517 326 526 341 727Z", "30212a", ink)
    draw(
        "M204 505 L233 425 826 423 917 504Z",
        lin(0, 423, 0, 532, "946444", "bc8859", "704737"),
        ink,
        3,
    )
    rect(205, 500, 914, 533, "724133")
    rect(209, 500, 913, 507, "ca8051")
    rect(852, 526, 893, 731, "342531")
    for j in range(3):
        sv(480 - j * 14, 466 + j * 4, 2 * j - 4)
        draw("M-110 -13 L132 -33 308 1 -117 20Z", "ead5ab", "75554b", 1.4)
        for a in range(3):
            u = a * 36
            pen(
                f"M{u - 47} -6 L{u + 26} -12 {u + 91} -8 {u + 15} 0Z M{u + 65} -2 L{u + 154} -7",
                "655246",
                1,
            )
        rs()
    bookpile(106, 507, 1.67)
    # adjustable brass lamp
    pen("M338 461 L240 262 407 154 M354 458 L255 269 404 170", "17202b", 8)
    for x, y in [(247, 263), (402, 161)]:
        el(x, y, 12, 12, "aa6c3e", "281d27", 3)
    el(342, 462, 64, 15, "2e2f30", ink, 3)
    draw("M375 226 Q365 111 457 140 L517 189Z", "384b4a", ink, 3)
    pen("M378 227 L516 189", "ffe9ac", 5)
    poly(
        [(381, 227), (512, 190), (679, 473), (333, 476)],
        lin(412, 200, 600, 475, "7dffdd85", "05ffd893"),
    )
    light(436, 225, 164, 103, "ffbb55", 0.43)
    light(565, 459, 255, 41, "ffdb87", 0.47)
    frame(615, 379, 0.39, 5, 1)
    sv(-85, -20)
    draw("M968 582 L1002 304 Q1043 274 1077 314 L1052 580 910 612 847 583Z", "46252a", ink, 4)
    rect(839, 575, 1048, 601, "31242d")
    rect(1001, 586, 1021, 735, "251d28")
    rect(851, 600, 868, 729, "281c28")
    rs()
    draw("M-41 -20 L107 -34 39 761 -57 733Z", "171724", bl=5)


def suit(x, y, z, t, d=-1, write=False, relax=False):
    # A two-button jacket over a linen shirt with the same burnt orange as his old scarf.
    sv(x, y, 0, d * z, z)
    legs(0, 0, 1)
    lift = sm(179.67, 181, t) * sm(185, 184, t) if write else 1
    angle = 7 - 9 * lift if write else -4
    sv(0, 0, angle)
    draw(
        "M-48 -94 L-18 -110 25 -103 42 -87 35 -63 33 -14 73 -6 70 17 10 18 -45 15 Q-58 3 -48 -94Z",
        lin(-43, -47, 30, 0, "152131", "374258", "293349"),
        ink,
        2.4,
    )
    draw("M-22 -107 L21 -109 29 -94 19 -28Z", "f5e1bc", ink, 1.5)
    draw("M5 -96 L18 -95 13 -81 23 -56 18 -29 9 -51 9 -80Z", "a34730", ink, 1.3)
    draw("M-22 -113 L9 -98 5 -86 -25 -101Z M15 -109 L10 -98 22 -87 24 -105Z", "fff3d4", ink, 1.45)
    draw(
        "M-39 -92 L-21 -114 16 -38 -20 -65 -13 -71Z M22 -106 L40 -92 31 -78 38 -71 18 -35Z",
        "4b5864",
        ink,
        1.85,
    )
    pen("M-21 -107 L16 -34 20 -13 M-39 -27 L-44 13 3 14 M33 -51 L33 -22", "101927", 1.34)
    for yy in [-30, -12]:
        el(11, yy, 2.3, 2.3, "aa8e66", ink, 1)
    scrib(-42, -3, 9, -2, 10, 2.3)
    head(
        5,
        -132,
        (16 - 21 * lift if write else 11 + 9 * sm(188.6, 190.6, t)),
        0.975,
        3 if relax or lift > 0.6 else 0,
        (t % 6.9 < 0.19) or (relax and t > 190.1),
    )
    if write:
        phase = min(t, 179.75) * 5.8
        m = 5 * sin(phase)
        hx = 110 + m - lift * 17
        hy = -70 + 2 * sin(phase * 1.35) - lift * 15
        sleeve(-27, -82, 20, -28, hx - 7, hy, "334055", 1.02)
        sv(hx - 6, hy, -3)
        rect(-7, -8, 2, 7, "e8d8c1")
        rs()
        finger(hx, hy, -21, 0.89)
        sv(hx, hy, 8 * sin(phase))
        pen("M18 10 L-9 -32", "292437", 2.93)
        pen("M17 8 L19 12", "daa457", 1.72)
        rs()
    else:
        sleeve(-26, -86, -18, -29, 56, -8, "364258", 1.04)
        finger(61, -7, 4, 0.91)
        draw("M-2 -59 L12 -54 0 -54Z", "f4daac")
    rs()
    rs()


def woman(x, y, z, t):
    # Dark wavy hair, drop earrings, rolled sleeves and a sage-green dress.
    sv(x, y, 0, z, z)
    q = sm(187, 190, t)
    for j in [-1, 1]:
        kx = 39 + 18 * j
        limb(kx, 6, kx - 5, 57, 11, 7, "b07960", 1.9)
        sv(kx - 4, 56, 1, 0.85)
        shoe(0, 0, 0, "692d2b")
        rs()
    draw(
        "M-38 -78 Q-35 -92 4 -100 L32 -83 Q41 -57 25 -29 Q67 -29 77 -7 L84 29 -36 38 Q-42 9 -30 -26Z",
        lin(-41, 1, 81, -76, "214240", "426859", "a7ae77"),
        ink,
        2.3,
    )
    pen(
        "M-30 -27 Q0 -21 29 -30 M-34 -21 Q-10 -16 29 -23 M11 -17 Q-7 -1 -4 33 M32 -19 Q48 -9 48 30 M-23 23 L-3 -12",
        "293936",
        2,
    )
    draw("M-16 -96 L1 -119 14 -115 15 -98 20 -94 5 -63Z", "c58b65", ink)
    draw(
        "M-19 -100 L6 -65 -14 -72 -11 -78 -31 -89Z M18 -97 L6 -65 22 -76 17 -80 27 -89Z",
        "f4d197",
        ink,
        1.5,
    )
    sv(-4 - 19 * q, -128, -11 - 14 * q)
    draw(
        "M-35 -11 Q-43 -45 0 -46 C55 -46 38 -4 45 12 L50 40 -32 51 Q-25 34 -35 -11Z",
        "362027",
        ink,
        2,
    )
    draw("M-17 -20 Q2 -37 23 -22 L30 -3 37 7 28 8 Q27 25 14 29 L-6 22 -21 8Z", "e2a577", ink, 2)
    eye(18, -2, -2, int(q > 0.27 or t < 185.4), 1)
    pen("M27 8 L23 7 M10 10 Q16 18 26 13", "83372c", 1.6)
    el(10, 6, 6, 2.8, "65a33b2c")
    draw(
        "M-17 1 C-39 24 -4 25 -22 43 Q-6 52 -31 62 Q-21 45 -44 46 C-63 39 -44 19 -53 16 Q-65 3 -47 -20 Q-41 -53 -4 -52 Q27 -58 39 -21 Q23 -12 7 -33 Q4 -8 -17 1Z",
        lin(-9, -47, -30, 43, "523333", "302029", "1c1926"),
        ink,
        2.1,
    )
    draw("M-13 2 Q-25 -9 -24 6 Q-21 15 -14 11", "cf8b64", ink, 1.3)
    el(-18, 14, 2.3, 3, "ffdc83")
    el(-18, 20, 2.1, 3.8, "fff3be", "613f31", 1)
    brush(
        "M-45 26 Q-28 33 -42 38 M-41 -13 Q-40 -41 -4 -42 M-43 13 Q-57 -7 -29 -16 M-31 -26 Q-23 -37 5 -39 M18 -43 Q23 -29 36 -26",
        "b88f5240",
        1.54,
    )
    rs()
    sleeve(-25, -75, -16, -23, 41, -9, "598370", 0.91)
    finger(49, -8, 1, 0.82)
    pen("M-14 -14 L-9 -31 M-8 -13 L-4 -28", "f2ce90", 3)
    rs()


def garden():
    r = rn.Random(23)
    city()
    rect(0, 408, 1280, 720, lin(0, 408, 0, 686, "bb8a69", "604558", "392336"))
    for j in range(280):
        x = r.uniform(0, 1260)
        y = r.uniform(418, 582)
        line(x, y, x + r.uniform(12, 104), y + 1, "54f4ab69", r.uniform(1, 3))
    light(338, 411, 262, 161, "ffba5d", 0.42)
    rect(0, 536, W, 731, lin(0, 534, 0, 708, "7c6140", "342e37"))
    for x in range(22, 1280, 52):
        line(x, 469, x, 554, "43303a", 4)
    line(0, 464, 1281, 464, "332533", 7)
    line(0, 477, 1281, 477, "47303b", 3)
    for x in [121, 1186]:
        branch(x, 622, 0.15 * (-1 if x > 400 else 1), 307, 31, "2d232b", r, 5)
    for j in range(145):
        x = r.uniform(-43, 1317)
        y = r.uniform(-34, 43) + 0.0004 * (x - 670) ** 2
        el(
            x,
            y,
            r.uniform(29, 109),
            r.uniform(12, 54),
            r.choice(["9e593432", "ce874733", "8d1c2329", "a8ad5d2f"]),
            bl=3,
        )
    for j in range(600):
        x = r.uniform(-43, 1317)
        y = r.uniform(-30, 121) + 0.00048 * (x - 660) ** 2
        sv(x, y, x * 12)
        el(
            0,
            0,
            r.uniform(4, 17),
            r.uniform(1.7, 7),
            r.choice(["d887482b", "db3b252b", "aaeb9a3e", "cf723025"]),
        )
        rs()
    # bench at the river
    el(685, 641, 372, 31, "69140f1b", bl=8)
    for x in [431, 965]:
        line(x, 429, x - 22, 636, "25232b", 17)
        line(x, 532, x + 32, 641, "1e1e2c", 19)
    for y in range(412, 540, 27):
        rect(369, y, 1029, y + 22, "4b2e2c")
        rect(369, y, 1028, y + 5, "85513a")
        for x in [427, 968]:
            el(x, y + 11, 3.5, 3.5, "201b25")
    draw("M348 527 L1034 524 1048 558 349 560Z", "815032", ink, 2.4)
    line(352, 559, 1046, 557, "281923", 12)
    field(718, "191922", 43, 42)
    for j in range(35):
        x = r.choice([r.uniform(0, 265), r.uniform(992, 1278)])
        reed(x, 727, r.uniform(78, 185), "211e23", r)


def floor(x, y, z):
    el(x, y, 95 * z, 8 * z, "73100e16", bl=4)


def valise():
    sv(727, 532, -1, 0.78)
    draw("M-51 -60 L40 -64 43 2 -49 3Z", "653f2d", ink, 2.6)
    pen("M-18 -62 Q-21 -87 10 -68 L14 -62 M-29 -59 L-26 2 M23 -61 L26 -2", "2a1c24", 4)
    rs()


def railing():
    # The banister is in front of the actor.
    for i in range(10):
        x = 282 - i * 33
        y = 488 - i * 28
        line(x + 6, y, x + 7, y - 104, "15141f", 8)
        line(x + 10, y - 4, x + 11, y - 95, "5d3d34", 2)
    pen("M-13 128 L307 396 M-6 239 L313 510", "100f18", 14)
    pen("M-7 121 L308 386", "765345", 3)
    rect(292, 355, 315, 515, "1e1922")
    el(304, 354, 15, 19, "4b3029", ink, 2)
    rect(48, 28, 114, 548, "10121d")
    line(113, 64, 113, 548, "291f29", 3.4)


def paperboat(x, y, z):
    sv(x, y, 0, z)
    draw("M-49 -9 L-16 -7 0 -45 15 -7 51 -17 29 10 -32 10Z", "c5b18a", ink, 2)
    draw("M-42 -7 L-14 -4 0 -22 14 -6 46 -14 28 8 -31 8Z", "947555")
    pen("M-46 -10 L0 4 46 -15 M1 -39 L2 -2", "62453a", 1.8)
    rs()


def attic():
    r = rn.Random(34)
    # The low attic ceiling frames an empty nursery. A little warmth comes up from the landing.
    rect(0, 0, 1280, 720, lin(0, 40, 0, 720, "080f1c", "242b39", "0f1422"))
    rect(50, 36, 1250, 491, rad(707, 272, 567, "506574", "263443", "141e30", "111524"))
    for i in range(28):
        x = 57 + i * 45
        line(x, 87, x, 488, "35463d46", 2)
        for j in range(8):
            y = 98 + j * 42
            sv(x + 11 + (j % 2) * 18, y, i % 3 * 20)
            draw("M0 -7 L2 -2 6 0 1 1 0 7 -2 1 -6 0 -2 -1Z", "35689999")
            rs()
    rect(5, 413, 1263, 490, lin(0, 413, 0, 489, "25202b", "151825"))
    for i in range(16, 1231, 25):
        line(i, 418, i + 2, 488, "483a3b", 1.74)
    for y in [414, 486]:
        line(1, y, 1255, y, "14131e", 8)
        line(13, y - 4, 1211, y - 4, "49383b", 1.82)
    # Floorboards and rug in perspective
    rect(0, 490, 1280, 720, rad(694, 516, 694, "60514a", "392e33", "131624"))
    for j in range(-9, 10):
        line(600 + 67 * j, 491, 596 + 144 * j, 730, "78211821", 2.2)
    for i in range(117):
        x = r.randrange(30, 1246)
        y = r.randrange(494, 717)
        line(x, y, x + (x - 601) * 0.068, y + r.uniform(2, 38), "555e4640", 1.2)
    draw("M429 517 L833 521 1044 653 281 650Z", "503039", "201925", 3)
    pen("M434 527 L823 530 992 638 316 633Z", "9f634b", 4)
    pen("M454 537 L822 540 963 632 358 622Z", "916448", 1.65)
    for x in range(295, 1030, 11):
        line(x, 650, x - 3, 657, "835a48", 2)
    # Door to the landing
    rect(130, 123, 333, 507, "100f19")
    rect(143, 135, 320, 500, lin(0, 125, 0, 500, "131320", "2f2530", "876047"))
    for x in range(144, 321, 24):
        line(x, 343, x + 1, 489, "452d2e", 3.2)
        line(x, 443, x + 1, 491, "261b25", 5)
    pen("M142 341 L319 341 M141 435 L305 435", "251924", 7)
    rect(284, 146, 306, 482, "34232a")
    draw("M124 127 L168 108 164 529 126 502Z", "2f242c", ink, 2)
    line(316, 139, 318, 504, "7b4d38", 4)
    rect(133, 488, 321, 503, "6e4534")
    draw("M123 498 L316 495 560 618 174 590Z", lin(202, 486, 264, 609, "96ca7641", "00be6c36"))
    light(237, 363, 235, 283, "ef8e47", 0.24)
    # Gable and exposed timber
    draw(
        "M0 0 L1280 0 1280 291 1253 278 906 70 421 76 22 223 0 213Z",
        lin(0, 0, 0, 242, "0c101b", "271e27"),
    )
    for i in range(8):
        line(-20, 47 + i * 24, 431, 21 + i * 6, "110f1b", 2)
        line(927 + i * 14, 2, 1299, 165 + i * 19, "101220", 2)
    pen("M-3 241 L423 67 906 62 1297 307 M480 65 L470 2 M865 63 L890 0", "0b1019", 23)
    pen("M14 249 L424 80 905 74 1249 291", "60403a", 2)
    # The sea through a small, deep-set window
    rect(567, 114, 804, 397, "131b2b")
    rect(582, 127, 788, 383, lin(0, 125, 0, 381, "1f3450", "668597", "425977"))
    light(697, 258, 123, 119, "b6dadd", 0.38)
    el(666, 204, 27, 27, "fff0cd")
    light(666, 204, 80, 74, "f9d99a", 0.41)
    rect(582, 307, 788, 380, "385064")
    for j in range(37):
        x = r.uniform(595, 747)
        y = r.randint(314, 375)
        line(x, y, x + 21, y - 2, "8b89a5ac", 1.4)
    for x in [641, 712]:
        line(x, 125, x + 2, 382, "182534", 6)
    for y in [210, 312]:
        line(582, y, 790, y, "152232", 8)
    rect(558, 382, 825, 401, "211d26")
    line(558, 383, 821, 383, "7e6a56", 3.5)
    for sg in (-1, 1):
        sv(687, 111, 0, sg, 1)
        draw(
            "M51 0 L138 0 134 306 88 311 Q73 217 95 181 Q59 131 51 0Z",
            lin(52, 0, 136, 18, "50414c", "704855", "281f31"),
            ink,
            2.1,
        )
        brush(
            "M79 0 Q85 128 111 184 M96 307 Q94 219 117 183 M118 4 L123 302 M96 192 L139 204 M63 32 L82 111",
            "9a5855",
            1.9,
        )
        rs()
    light(673, 292, 351, 306, "8fcce2", 0.24)
    light(702, 504, 307, 60, "a6cfd1", 0.33)
    # Model ferry on the sill and an abandoned kite
    boat(690, 373, 0.355)
    paperboat(605, 374, 0.48)
    kite(418, 228, 1.08, -17, 0)
    pen("M399 206 L414 155 434 122 M909 27 L914 194 M916 39 L908 114", "161c28", 1.7)
    for x, y, z in [(374, 325, 0.74), (485, 285, 0.96), (895, 260, 0.87)]:
        sv(x, y, 6 * sin(x), z)
        rect(-32, -42, 36, 45, "ab9270")
        rect(-19, -50, 10, -37, "856849")
        if x > 600:
            kite(0, -12, 0.4, 14)
        else:
            tower(-2, 33, 0.19, 3)
        rs()
    # Child's iron bed and rumpled duvet
    draw("M889 390 Q925 354 1120 364 L1279 438 1265 523 865 468Z", "334153", ink, 2)
    draw("M903 362 L1023 345 Q1065 366 1024 390 L908 395 Q873 383 903 362Z", "888680", ink, 2)
    draw(
        "M918 389 L1118 361 1268 435 1259 551 Q1142 529 1102 501 L898 430Z",
        lin(1049, 364, 982, 526, "667677", "323d4d", "192435"),
        ink,
        2,
    )
    pen(
        "M969 387 L1107 439 1101 475 M1048 384 L1169 440 1181 514 M964 423 L1047 435 1141 426 M1129 472 L1278 495",
        "968172",
        2,
    )
    for x in [883, 936, 993, 1042, 1092]:
        y = 429 + (x - 882) * 0.33
        line(x, y, x, y - 80, "1d1b25", 6)
    pen(
        "M882 494 L882 338 Q905 300 946 334 L1095 398 1095 552 M886 428 L1095 498 1268 520",
        "171823",
        9,
    )
    for x, y in [(882, 337), (1094, 396)]:
        el(x, y, 8, 10, "85634c", ink, 2)
    # A nightstand at the far wall
    rect(353, 408, 459, 489, "29232d")
    for j in range(2):
        rect(358, 418 + j * 28, 453, 442 + j * 28, "483137")
        el(406, 431 + j * 28, 3.8, 3.4, "977250")
    rect(348, 404, 464, 414, "281b22")
    bookpile(365, 396, 0.7)
    for x, y in [(428, 514), (467, 499), (963, 558), (895, 547)]:
        sv(x, y, 13 * cos(x), 0.87)
        rect(-12, -19, 10, 4, "77543c")
        rect(-8, -16, 6, -3, "bb9159")
        rs()
    paperboat(715, 593, 0.73)
    paperboat(827, 560, 0.43)
    # Bent rafters and old clothes framing the action
    draw(
        "M0 0 L123 0 116 551 192 578 222 749 -4 748Z M1188 -16 L1324 -12 1307 765 1086 731 1150 652Z",
        "090f19",
        bl=3,
    )
    pen("M17 91 Q68 172 111 179 M1131 -30 L1222 461", "181523", 20)
    rect(0, 0, 1280, 720, "31041326")


def bedpost():
    # Hide the child's entrance, leave her a clear route to the door
    draw(
        "M1036 555 L1036 320 1073 308 1100 217 1198 210 1233 328 1228 651 1053 603Z",
        lin(1024, 325, 1210, 313, "2f2732", "131622", "0c111b"),
        ink,
        2.4,
    )
    pen("M1041 327 L1107 322 1221 339 M1108 319 L1124 578 M1044 339 L1056 541", "493436", 3)
    rect(1031, 557, 1228, 588, "171622")
    el(1104, 409, 4, 6, "896349")
    draw(
        "M1108 330 L1133 329 Q1172 462 1210 502 L1182 495 1161 511 1171 492 1144 488Z",
        "211c28",
        ink,
        2,
    )
    draw("M98 123 L160 122 162 521 132 579 92 581Z", "14131f", ink, 2)
    pen("M158 151 L158 511", "815945", 1.5)
    draw(
        "M-10 558 Q87 500 215 602 L286 734 -27 741Z M1072 593 L1090 520 1320 542 1281 732 987 730Z",
        "0a0f1b",
        bl=4,
    )


def runlegs(phase):
    # Nine exposure cycle, points relative to the coat. Front foot stays down through push-off.
    for j in [-1, 1]:
        t = (phase + (0.5 if j < 0 else 0)) % 1
        fx = key(
            t,
            0,
            64,
            0.1,
            37,
            0.23,
            -7,
            0.36,
            -57,
            0.44,
            -75,
            0.59,
            -89,
            0.7,
            -62,
            0.83,
            -9,
            0.96,
            56,
            1,
            64,
        )
        fy = key(
            t,
            0,
            87,
            0.09,
            93,
            0.22,
            90,
            0.33,
            88,
            0.43,
            73,
            0.59,
            31,
            0.7,
            28,
            0.84,
            57,
            0.95,
            82,
            1,
            87,
        )
        a = key(t, 0, -13, 0.14, 0, 0.26, 0, 0.47, 48, 0.66, 67, 0.83, 19, 0.97, -15, 1, -13)
        kx = key(
            t, 0, 43, 0.12, 37, 0.25, 17, 0.4, -20, 0.55, -29, 0.66, -9, 0.81, 33, 0.93, 55, 1, 43
        )
        ky = key(t, 0, 33, 0.16, 39, 0.33, 52, 0.51, 43, 0.66, 41, 0.79, 22, 0.95, 21, 1, 33)
        k = "222331" if j < 0 else "303445"
        limb(11 * j, -4, kx, ky, 15, 12, k)
        limb(kx, ky, fx, fy, 12, 8.5, k)
        el(kx, ky, 11, 11, k)
        sv(fx, fy, a, 0.9)
        shoe(0, 0, 0, "2b2329")
        rs()


def dawnsea(t):
    # Dawn is an exterior, with the sun masked by the unbroken horizon.
    a = sm(102.92, 109.48, t)
    r = rn.Random(322)
    x = 660 + 24 * a
    y = 437 - 132 * a

    def tint(s, d, q=a):
        return "".join(
            "%02x" % int((1 - q) * int(s[i : i + 2], 16) + q * int(d[i : i + 2], 16))
            for i in (0, 2, 4)
        )

    rect(
        -3,
        -8,
        1290,
        742,
        lin(
            0,
            0,
            0,
            413,
            tint("142039", "607d95"),
            tint("3f4b65", "f5aa7d"),
            tint("b07572", "ffdf9a"),
        ),
    )
    light(x, 382, 595, 361, "ffb869", 0.22 + 0.42 * a)
    light(x, y, 237, 182, "ffba66", 0.21 + 0.53 * a)
    el(x, y, 51, 51, "fff6cb")
    light(x, y, 121, 119, "fff9c1", 0.33 + 0.21 * a)
    for i in range(60):
        ux = r.uniform(-228, 1333) + a * 24
        uy = r.uniform(12, 338)
        w = r.uniform(26, 316)
        sv(ux, uy, -1.8, w / 185, r.uniform(0.36, 1.03))
        draw(
            "M-174 4 Q-105 -6 -20 -6 Q41 -20 112 -1 L190 3 82 7 125 10 -147 8Z",
            al(tint("29304a", "a16569"), r.uniform(0.08, 0.27)),
        )
        line(-151, 9, 90, 8, "58ffc899", r.uniform(0.61, 2.1))
        rs()
    draw(
        "M-13 391 L-14 324 119 345 208 337 Q271 323 362 365 L440 384 504 395Z M821 388 L936 371 1003 363 1072 325 1139 322 1304 265 1303 406Z",
        tint("2f394c", "916d75"),
    )
    rect(
        0,
        387,
        1284,
        734,
        lin(
            0,
            387,
            0,
            730,
            tint("6e626b", "e9b478"),
            tint("273f55", "778189"),
            tint("19233a", "2e4657"),
        ),
    )
    light(x, 399, 176, 68, "ffe68c", 0.66 * a)
    line(0, 388, 1280, 388, "fed698", 1.55)
    for j in range(569):
        ux = r.uniform(-3, 1278) + sin(j + t * 1.22) * 6
        uy = r.uniform(391, 736)
        d = (uy - 391) / 351
        w = r.uniform(1, 34 + 63 * d)
        line(
            ux,
            uy,
            ux + w,
            uy + d * r.uniform(-2, 3),
            al(r.choice(["262a3c", "dcaa85", "151e35", "fbdfaa"]), r.uniform(0.055, 0.435)),
            0.8 + 2.4 * d,
        )
    for j in range(131):
        uy = r.uniform(388, 694)
        ux = x + r.gauss(0, 12 + (uy - 348) * 0.176) + 5 * sin(t * 4.3 + j)
        w = r.uniform(7, 51)
        line(
            ux - w * 0.5,
            uy,
            ux + w * 0.5,
            uy - 0.4,
            al("fff2ab", (0.15 + 0.73 * a) * (0.67 + 0.33 * sin(t * 2.54 + j))),
            r.uniform(1, 3.8),
        )
    # No lamp, no other lighting cues in this shot.
    gulls(t - 103, 3, 203)
    draw(
        "M0 531 L93 588 254 618 379 713 514 745 -19 745Z M892 741 L995 670 1079 620 1200 609 1304 537 1303 722Z",
        "172231",
    )
    for j in range(60):
        u = r.choice([r.uniform(7, 337), r.uniform(1009, 1293)])
        reed(u, 731, r.uniform(58, 194), "0e1b29", r)


def boy(x, y, z, t=0, direction=1, walk=0, phase=0, ang=0, lift=0, pose=0):
    # A boy with a wide pullover, bare shins and a lopsided cowlick
    sv(x, y, 0, z * direction, z)
    sv(0, -82 + walk * 5 * cos(phase * 4 * pi))
    for j in [-1, 1]:
        k = phase + (j + 1) * 0.25
        toe = j * 16 * (1 - walk) + walk * 33 * cos(k * twopi)
        bend = walk * max(0, sin(k * twopi))
        knee = toe * 0.44 + j * 10 + 12 + 10 * bend
        y1 = 72 - 33 * bend
        limb(knee - 1, 31, toe, y1, 8.5, 6.8, "cb8c61")
        limb(knee * 0.19 + j * 8, 1, knee, 35 - 9 * bend, 15, 12, "384048")
        pen(f"M{toe - 7} {y1 - 10} L{toe + 7} {y1 - 9}", "e8c89c", 5)
        sv(toe, y1, 22 * bend, 0.71)
        shoe(0, 0, 0)
        rs()
    sv(0, 0, walk * 8)
    draw("M-34 -72 Q-38 -21 -28 -6 L-36 9 Q-13 22 32 9 Q26 -44 29 -65 L9 -78Z", "617e80", ink, 2.4)
    for j in [-46, -35, -24]:
        pen(f"M-32 {j} Q2 {j + 7} 26 {j - 2}", "254050", 6)
        pen(f"M-30 {j + 1} Q0 {j + 9} 28 {j + 1}", "dca66c", 1)
    sv(5, -105, ang)
    draw(
        "M-32 -11 Q-31 -37 6 -33 Q31 -31 31 -6 L37 3 32 7 Q31 28 11 30 L3 36 -21 27 -29 14Z",
        "dfac7b",
        ink,
        2.1,
    )
    el(10, 9, 10, 5, "5dca6042")
    brush("M13 -10 Q22 -14 27 -10 M13 0 Q19 -4 24 -1 M28 6 L34 5", ink, 2)
    if not (pose or walk):
        el(21, -1, 1.55, 2, ink)
    draw("M10 10 Q16 16 28 10 Q18 28 10 10Z", "74302a", ink)
    draw(
        "M-27 21 L-44 24 -37 12 -46 15 Q-41 0 -43 -21 L-51 -19 Q-36 -33 -14 -40 L-19 -52 -5 -44 5 -58 8 -45 Q40 -49 48 -22 L36 -25 44 -15 29 -17 30 -12 7 -19 11 -10 -10 -14 -15 8 -23 2Z",
        lin(-7, -44, -12, 6, "553633", "211e27"),
        ink,
        2.4,
    )
    brush(
        "M-47 -7 Q-31 -38 -3 -33 M-33 -12 Q-20 -33 17 -38 M-16 -46 L-8 -40 M26 -37 Q37 -36 38 -23",
        "955233",
        1.45,
    )
    brush("M-34 -9 L-41 19 M-16 -40 Q13 -48 40 -35 M-15 -28 L-19 -14 M2 -40 L6 -48", ink, 1.6)
    draw("M-18 2 Q-32 -9 -30 6 Q-25 16 -18 13", "cb956b", ink, 1.7)
    rs()
    draw("M-33 -80 Q-4 -73 22 -83 L32 -67 Q18 -55 -32 -65Z", "b74926", ink, 2)
    sv(-27, -72, 10 * walk * sin(t * 9))
    draw("M0 0 L-31 -4 -49 -2 -47 1 -58 4 -34 11 -2 9Z", "a53e26", ink, 1.8)
    rs()
    pen("M-26 -76 Q-9 -69 27 -77", "f4ad53", 2.2)
    hx = -19 + walk * 41 * sin(twopi * phase) + 77 * lift
    hy = 5 - 6 * walk - 99 * lift
    finger(hx, hy, 67 - 115 * lift, 0.74)
    sleeve(
        -24,
        -54,
        -30 + 41 * lift + walk * 16 * sin(twopi * phase),
        -23 - 23 * lift,
        hx - 2,
        hy - 3,
        "547277",
        0.77,
    )
    rs()
    rs()
    rs()


def kite(x, y, z, rot=0, t=0):
    sv(x, y, rot, z)
    q = 10 * sin(t * 2.15)
    pen(f"M0 54 Q{29 + q} 78 -9 112 Q-21 124 {q} 141", "722b2e", 1.6)
    for j, (xx, yy) in enumerate([(9 + q * 0.5, 74), (-5, 107), (q, 139)]):
        sv(xx, yy, 22 * sin(t * 1.6 + j))
        draw("M-12 -6 L13 5 10 -7 -12 5Z", "b03429", "702b25", 0.95)
        rs()
    draw("M0 -46 L39 -8 0 56 -39 -8Z", "bd342a", "672125", 2.3)
    draw("M0 -44 L37 -8 0 -7Z M-36 -7 L0 -7 0 53Z", "ffb343")
    pen("M-42 -9 L41 -7 M0 -51 L1 58", "72252b", 1.6)
    rs()


def family_photo():
    # siblings look up to a kite
    tower(-75, 47, 0.26, 3)
    pen("M-109 52 L110 49", "795b41", 2)
    boy(-35, 79, 0.65, 3, 1, ang=-12, lift=0.9, pose=1)
    girl(36, 76, 0.41, 3, 1, ang=-21, wave=0.98)
    pen("M0 -21 Q42 -19 74 -60", "4c362c", 0.97)
    kite(76, -63, 0.367, -16)


def dreamsky(close=False):
    # Blank paper edges; floating transparent strips of gouache rather than an inked night sky.
    r = rn.Random(323)
    rect(0, 0, 1280, 720, lin(0, 10, 0, 720, "99ccce", "f8ecd0", "fff2bf", "efab66"))
    light(570, 243, 367, 328, "fffdd2", 0.96)
    el(533, 231, 76, 76, "fcffdf")
    for j in range(73):
        x = r.uniform(-91, 1300)
        y = r.uniform(12, 303)
        w = r.uniform(1, 182)
        el(x, y, w, r.uniform(4, 29), "4dfff4da", bl=6)
        line(x, y, x + 2 * w, y - 7, "7bfffbda", 2)
    draw(
        "M0 394 L0 320 Q185 281 324 343 Q399 317 565 349 Q717 298 868 316 Q955 260 1110 304 L1300 272 1300 383Z",
        "9a89aeb0",
    )
    rect(0, 359, 1281, 573, lin(0, 355, 0, 534, "9ad3c6", "4aa4a5", "eee4ab"))
    for i in range(500):
        y = r.uniform(363, 525)
        x = r.uniform(0, 1224)
        line(
            x,
            y,
            x + r.uniform(2, 69),
            y - r.uniform(-4, 3),
            r.choice(["b6fffce0", "768cd6c7", "607ebfb2"]),
            r.uniform(0.8, 5.1),
        )
    if not close:
        tower(1043, 401, 1.016, 3)
        draw("M791 447 L927 389 1017 378 Q1130 400 1233 322 L1287 290 1296 480Z", "638d71")
        for j in range(14):
            pine(1155 + 11 * j, 407, r.uniform(11, 26), r.uniform(36, 116), "6f9379", r)
    draw(
        "M-13 421 Q359 527 741 468 Q1018 399 1297 403 L1303 748 -13 742Z",
        lin(0, 410, 0, 725, "bbbd64", "e6cf73", "d3974c"),
    )
    for i in range(304):
        x = r.uniform(-40, 1332)
        y = r.uniform(536, 757)
        reed(x, y, r.uniform(15, 77), r.choice(["85fff8b6", "847a904a", "9acaa544", "65e08942"]), r)
        if i % 7 == 0:
            flower(x, y - 38, r.uniform(0.36, 1.26), r.uniform(-60, -11))
    for j in range(22):
        x = r.choice([r.uniform(-15, 217), r.uniform(1097, 1329)])
        flower(x, r.uniform(529, 772), r.uniform(1.11, 2.7), r.uniform(-50, 15))


@lru_cache(None)
def edgeprint():
    X, Y = np.meshgrid(np.linspace(-1, 1, W, dtype="f"), np.linspace(-1, 1, H, dtype="f"))
    n = fbm((H, W), 812, [(91, 0.06), (20, 0.022), (7, 0.025), (2, 0.015)])
    edge = np.clip((X * X * 0.64 + Y * Y * 0.59 + n - 0.36) * 1.16, 0, 0.91)
    return edge[:, :, None]


def dreamprint(a):
    b = cv2.convertScaleAbs(a)
    cloud = cv2.resize(cv2.GaussianBlur(cv2.resize(b, (320, 180)), (0, 0), 3.7), (W, H))
    deep = cv2.addWeighted(b, 0.69, cloud, 0.31, 9).astype("f")
    white = np.array([203, 239, 254], dtype="f")
    return deep + (white - deep) * np.minimum(1, edgeprint() * 1.34)
