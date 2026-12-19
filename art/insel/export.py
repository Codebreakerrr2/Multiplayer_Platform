"""Rebuild the portable illustrations, animation cells and metadata."""

from pathlib import Path
import json
import cv2
import numpy as np
import skia as sk
import zeichnung as z

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "public/art/insel"
SIZE = 384
PX, PY = 192, 340
cv2.setNumThreads(2)


def render(w, h, paint, scene=False):
    surface = sk.Surface(w, h)
    z.c = surface.getCanvas()
    z.c.clear(sk.ColorTRANSPARENT)
    paint()
    assert z.c.getSaveCount() == 1, "Unmatched save/restore"
    image = surface.makeImageSnapshot()
    z.c = None
    if scene:
        image = z.patina(image, 823, 0.94, 0.63, 0.61)
    a = image.toarray(
        colorType=sk.ColorType.kBGRA_8888_ColorType, alphaType=sk.AlphaType.kUnpremul_AlphaType
    )
    if scene:
        x, y = np.meshgrid(np.linspace(-1, 1, w), np.linspace(-1, 1, h))
        vignette = 1.02 - 0.23 * (x**2 + y**2) ** 1.39
        noise = z.fbm((h, w), 50, [(125, 0.032), (38, 0.018), (8, 0.024), (3, 0.031), (1, 0.029)])
        a = np.clip(a[:, :, :3] * (vignette + noise)[:, :, None], 0, 255).astype("uint8")
    else:
        # Keep anti-aliased edges in straight alpha. Texture stays pinned to each cel.
        grain = z.fbm((h, w), 989, [(22, 3), (7, 1.3), (2, 2), (1, 3.8)])
        a[:, :, :3] = np.clip(a[:, :, :3].astype("f") + grain[:, :, None], 0, 255)
        a[a[:, :, 3] == 0] = 0
    return a


def save(rel, im):
    p = ART / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    opt = (
        [cv2.IMWRITE_WEBP_QUALITY, 90] if p.suffix == ".webp" else [cv2.IMWRITE_PNG_COMPRESSION, 6]
    )
    if not cv2.imwrite(str(p), im, opt):
        raise IOError(p)


def sheet(name, label, draw, frames=1, fps=0, anchor=(PX, PY), facing=1, kind="sprites"):
    cols = min(4, frames)
    rows = (frames + cols - 1) // cols
    out = np.zeros((rows * SIZE, cols * SIZE, 4), "uint8")
    for index in range(frames):

        def draw_at_origin():
            z.sv(*anchor)
            draw(index / frames)
            z.rs()

        a = render(SIZE, SIZE, draw_at_origin)
        y, x = np.nonzero(a[:, :, 3])
        if len(x) == 0 or min(x.min(), y.min(), SIZE - 1 - x.max(), SIZE - 1 - y.max()) < 4:
            raise ValueError(
                f"Bad crop for {name} frame {index}: {x.min()}, {y.min()} – {x.max()}, {y.max()}"
            )
        sy, sx = (index // cols) * SIZE, (index % cols) * SIZE
        out[sy : sy + SIZE, sx : sx + SIZE] = a
    file = f"{kind}/{name}.png"
    save(file, out)
    return dict(
        name=name,
        label=label,
        file=file,
        frames=frames,
        fps=fps,
        columns=cols,
        anchor=list(anchor),
        facing=facing,
    )


def idle(t):
    z.man(0, 0, 1, 0.4 + t * 3.1, angle=6 + 2 * np.sin(t * np.pi * 2), mood=1)


def walk(t):
    z.man(0, 0, 1, 1 + t, walk=1, phase=t)


def case(t):
    z.man(0, 0, 1, 1 + t, walk=1, phase=t, bag=1)


def recoil(t):
    f = z.key(t, 0, 0, 0.24, 1, 0.46, 0.7, 0.84, 0)
    z.man(
        0,
        0,
        1,
        t,
        angle=11 - 22 * f,
        mood=2,
        arm=(-33 + 26 * f, -42 - 14 * f, -19 + 72 * f, 2 - 84 * f),
    )


def police(t):
    z.cop(0, -118, 1, 51 + t)


def daylight():
    z.dawnsea(108.14)


def hall():
    z.room()
    z.door(0, 0)
    z.valise()


def landing():
    z.sea(0, 389, 308)
    z.island()
    z.waves(2.4)


def morning():
    z.sea(3, 389, 308)
    z.island(3)
    z.waves(2.4, 3)


def ruins():
    z.sea(2, 393, 494)
    z.bridge()
    z.waves(76, 2, 519)


def rail():
    z.railing()
    z.desk()


def main():
    sheets = [
        sheet("bruder-stand", "Bruder · Still", idle, 8, 2),
        sheet("bruder-gehen", "Bruder · Gehen", walk, 12, 12),
        sheet("bruder-koffer", "Bruder · Koffer", case, 12, 12),
        sheet("bruder-schreck", "Bruder · Schreck", recoil, 8, 8),
        sheet(
            "lena-lauf",
            "Lena · Flucht",
            lambda p: z.girl(0, 0, 0.64, p, 1, 1, p, ang=-8, shade=1, running=True),
            12,
            30,
        ),
        sheet(
            "lena",
            "Lena · Sonne",
            lambda p: z.girl(0, 0, 0.64, p * 3, ang=-11, wave=0.5 + 0.38 * np.sin(p * 2 * np.pi)),
            8,
            4,
        ),
        sheet("junge", "Bruder · Kind", lambda p: z.boy(0, 0, 0.87, p, 1, 1, p, ang=-5), 12, 12),
        sheet("polizei", "Polizist", police, 4, 5),
        sheet("anzug", "Bruder · Arbeit", lambda p: z.suit(0, -69, 1, 174 + p, 1, True), 8, 8),
        sheet("partnerin", "Partnerin · Sitzen", lambda p: z.woman(0, -70, 1, 188 + p)),
    ]
    props = []
    for n, label, func, anchor in [
        ("turm", "Leuchtturm", lambda p: z.tower(0, 0, 0.93, 3), (192, 359)),
        ("faehre", "Fähre", lambda p: z.boat(0, 0, 0.84), (192, 225)),
        ("drachen", "Drache", lambda p: z.kite(0, 0, 1.8, 0, 0), (192, 108)),
        ("haus", "Haus", lambda p: z.house(0, 0, 1, "4e3830", True), (192, 318)),
        ("telefon", "Telefon", lambda p: z.telephone(0, 0, 2.44), (192, 273)),
        ("papierboot", "Papierschiff", lambda p: z.paperboat(0, 0, 3.04), (192, 266)),
        ("foto", "Foto", lambda p: z.frame(0, 0, 1.04, -3, 1), (192, 192)),
    ]:
        props.append(sheet(n, label, func, anchor=anchor, kind="objekte"))
    scenes = []
    for n, label, func, y, fg in [
        ("dachzimmer", "Dachzimmer", z.attic, 558, z.bedpost),
        ("kueste", "Küste", z.shore, 583, None),
        ("flur", "Flur", hall, 540, rail),
        ("am-haus", "Am Haus", z.arrival, 548, None),
        ("ufer", "Am Turm", z.graveview, 592, None),
        ("erinnerung", "Erinnerung", z.dreamsky, 571, None),
        ("buero", "Büro", z.office, 658, None),
        ("park", "Am Fluss", z.garden, 645, None),
        ("morgen", "Morgen", daylight, 660, None),
        ("abend", "Auf See", landing, 590, None),
        ("bruecke", "Brücke", ruins, 614, None),
        ("meer", "Überfahrt", morning, 595, None),
    ]:
        im = render(1280, 720, func, True)
        if n == "erinnerung":
            im = np.clip(z.dreamprint(im), 0, 255).astype("uint8")
        bg = f"szenen/{n}.webp"
        save(bg, im)
        layer = None
        if fg:
            layer = f"szenen/{n}-vorn.png"
            save(layer, render(1280, 720, fg))
        scenes.append(dict(name=n, label=label, file=bg, foreground=layer, footY=y))
    meta = dict(
        version=1, cellSize=SIZE, stage=[1280, 720], sprites=sheets, props=props, scenes=scenes
    )
    (ART / "atlas.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", "utf8")
    print(len(sheets), "characters and cycles,", len(props), "props,", len(scenes), "scenes")


if __name__ == "__main__":
    main()
