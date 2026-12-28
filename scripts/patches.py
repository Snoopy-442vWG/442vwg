"""Make an embroidered name patch for each roster entry whose unit has a patch template.

Reads site/data/roster.json (written by discord/sync.mjs) and discord/config.json.
Writes site/patches/<id>.webp and adds a "patch" path to each entry in site/data/roster.json.
Run by the GitHub Actions workflow after the Discord sync. The patch files are made fresh on
every deploy and are never committed.
"""
import hashlib, json, os, sys
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CFG = json.load(open(os.path.join(ROOT, 'discord', 'config.json'), encoding='utf-8'))
ROSTER = os.path.join(ROOT, 'site', 'data', 'roster.json')
OUT = os.path.join(ROOT, 'site', 'patches')
FONT = os.path.join(ROOT, 'patches', 'fonts', 'Oswald-Bold.ttf')
WIDTH = 720
OUTLINES = {}  # pixel width of the patch images on the website


def noise(h, w, scale, seed):
    n = np.random.default_rng(seed).random((h // scale + 2, w // scale + 2)).astype(np.float32)
    return cv2.resize(n, (w, h), interpolation=cv2.INTER_CUBIC)


def stitches(h, w, angle, period, length, seed):
    """Straight satin stitches at one angle, 0..1."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    a = np.deg2rad(angle)
    u = x * np.cos(a) + y * np.sin(a)
    v = -x * np.sin(a) + y * np.cos(a)
    off = np.random.default_rng(seed).random(4096).astype(np.float32) * length
    seg = (v + off[np.floor(u / period).astype(np.int64) % 4096]) % length / length
    thread = np.sin(np.pi * (u % period) / period) ** 0.7
    ends = np.clip(np.minimum(seg, 1 - seg) * 9, 0, 1) ** 0.5
    return np.clip(thread * (0.55 + 0.45 * ends) * (0.85 + 0.3 * noise(h, w, 9, seed + 7)), 0, 1.2)


def embroider(base, mask, color, period=6.0, edge=7.0, length=34, seed=1, shadow=True):
    """Stitch a flat shape (mask 0..1) onto base (float BGR 0..1) in color (BGR 0..1)."""
    h, w = mask.shape
    out = base * (1 - 0.75 * np.roll(np.roll(cv2.GaussianBlur(mask, (0, 0), 5), 6, 0), 4, 1))[..., None] if shadow else base.copy()
    hard = (mask > 0.5).astype(np.uint8)
    height = np.sin(np.clip(cv2.distanceTransform(hard, cv2.DIST_L2, 5) / edge, 0, 1) * np.pi / 2)
    height = cv2.GaussianBlur(height, (0, 0), 1.6)
    gy, gx = np.gradient(height * edge * 1.4)
    n = np.dstack([-gx, -gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    L = np.array([-0.5, -0.65, 0.58]); L /= np.linalg.norm(L)
    lam = np.clip((n * L).sum(2), 0, 1) / L[2]
    # thread direction runs across each stroke, slightly slanted
    d = cv2.GaussianBlur(cv2.distanceTransform(hard, cv2.DIST_L2, 5), (0, 0), 2)
    dy, dx = np.gradient(d)
    jxx, jyy, jxy = (cv2.GaussianBlur(z, (0, 0), 6) for z in (dx * dx, dy * dy, dx * dy))
    f = 0.5 * np.arctan2(2 * jxy, jxx - jyy) + np.deg2rad(18)
    st = np.zeros((h, w), np.float32); ws = np.zeros((h, w), np.float32)
    for k in range(12):
        th = k * np.pi / 12
        wk = np.cos(f - th) ** 48 + 1e-6
        st += wk * stitches(h, w, np.rad2deg(th) + 90, period, length, seed + k); ws += wk
    st /= ws
    tone = (0.32 + 0.85 * st) * (0.6 + 0.4 * lam) * (0.72 + 0.28 * height)
    spec = (np.clip(lam - 1.0, 0, 1) * 0.6 + 0.16 * st ** 3) * st
    c = np.array(color, np.float32)[None, None, :]
    col = np.clip(c * tone[..., None] + spec[..., None] * (0.55 + 0.45 * c), 0, 1)
    a = mask[..., None]
    return out * (1 - a) + col * a


def name_mask(text, w, h):
    """Callsign drawn as large as fits in a w x h box, smooth edges."""
    s = 4
    for size in range(400, 30, -4):
        font = ImageFont.truetype(FONT, size * s)
        l, t, r, b = font.getbbox(text)
        if r - l <= w * s and b - t <= h * s:
            break
    img = Image.new('L', (w * s, h * s), 0)
    ImageDraw.Draw(img).text(((w * s - (l + r)) / 2, (h * s - (t + b)) / 2), text, font=font, fill=255)
    return np.asarray(img.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255


def outline_mask(path, height):
    """Aircraft top-down outline as a smooth mask of the given height."""
    a = cv2.imread(os.path.join(ROOT, path), cv2.IMREAD_UNCHANGED)
    a = (a[..., 3] if a.shape[2] == 4 else cv2.cvtColor(a, cv2.COLOR_BGR2GRAY)).astype(np.float32) / 255
    w = max(1, round(a.shape[1] * height / a.shape[0]))
    big = cv2.resize(a, (w * 4, height * 4), interpolation=cv2.INTER_CUBIC)
    big = (cv2.GaussianBlur(big, (0, 0), 3) > 0.5).astype(np.float32)
    return cv2.resize(big, (w, height), interpolation=cv2.INTER_AREA)


def aircraft_row(paths, box):
    """All outlines side by side, as large as fits in the box, centred."""
    x0, y0, x1, y1 = box
    W, H = x1 - x0, y1 - y0
    gap = 60
    probe = [outline_mask(p, 100) for p in paths]
    ratio = sum(m.shape[1] for m in probe) / 100
    h = int(min(H, (W - gap * (len(paths) - 1)) / ratio, 380 if len(paths) == 1 else 300))
    ms = [outline_mask(p, h) for p in paths]
    total = sum(m.shape[1] for m in ms) + gap * (len(ms) - 1)
    out = np.zeros((H, W), np.float32)
    x, y = (W - total) // 2, (H - h) // 2
    for m in ms:
        out[y:y + h, x:x + m.shape[1]] = np.maximum(out[y:y + h, x:x + m.shape[1]], m)
        x += m.shape[1] + gap
    return out


def make(tpl, spec, callsign, path, outlines=()):
    x0, y0, x1, y1 = spec['nameBox']
    pad = 24
    X0, Y0, X1, Y1 = max(0, x0 - pad), max(0, y0 - pad), min(tpl.shape[1], x1 + pad), min(tpl.shape[0], y1 + pad)
    img = tpl.copy()
    crop = img[Y0:Y1, X0:X1, :3].astype(np.float32) / 255
    m = np.zeros(crop.shape[:2], np.float32)
    m[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] = name_mask(callsign.upper(), x1 - x0, y1 - y0)
    r, g, b = spec.get('color', [232, 10, 12])
    seed = int(hashlib.sha1(callsign.encode()).hexdigest()[:6], 16)
    crop = embroider(crop, m, (b / 255, g / 255, r / 255), seed=seed)
    img[Y0:Y1, X0:X1, :3] = (np.clip(crop, 0, 1) * 255).astype(np.uint8)
    if outlines and spec.get('aircraftBox'):
        # Wing Command tags: every airframe the member flies, stitched above the name.
        ax0, ay0, ax1, ay1 = spec['aircraftBox']
        area = img[ay0:ay1, ax0:ax1, :3].astype(np.float32) / 255
        am = aircraft_row(outlines, spec['aircraftBox'])
        er, eg, eb = spec.get('aircraftEdge', [245, 245, 247])
        ring = cv2.GaussianBlur(cv2.dilate((am > 0.5).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))).astype(np.float32), (0, 0), 1.0)
        area = embroider(area, ring, (eb / 255, eg / 255, er / 255), period=5, edge=4, length=14, seed=seed + 3)
        area = embroider(area, am, (b / 255, g / 255, r / 255), edge=6, length=40, seed=seed + 4, shadow=False)
        img[ay0:ay1, ax0:ax1, :3] = (np.clip(area, 0, 1) * 255).astype(np.uint8)
    rgba = cv2.cvtColor(img, cv2.COLOR_BGRA2RGBA)
    im = Image.fromarray(rgba)
    im = im.resize((WIDTH, round(im.height * WIDTH / im.width)), Image.LANCZOS)
    im.save(path, 'WEBP', quality=86, method=5)
    return im.size


def main():
    data = json.load(open(ROSTER, encoding='utf-8'))
    specs = {u['unit']: u['patch'] for u in CFG['units'] if u.get('patch')}
    wc = CFG.get('wingCommand') or {}
    if wc.get('patch'):
        specs[wc['unit']] = wc['patch']
    OUTLINES.update({u['aircraft']: u['outline'] for u in CFG['units'] if u.get('outline')})
    os.makedirs(OUT, exist_ok=True)
    tpls, made = {}, 0
    for m in data.get('members', []):
        spec = specs.get(m.get('unit'))
        m.pop('patch', None)
        if not spec or not m.get('callsign'):
            continue
        # A role patch (for example Command Team) replaces the squadron patch for that member.
        labels = [x.strip() for x in str(m.get('status') or '').split('·')]
        variant = next((v for v in spec.get('variants', []) if v.get('status') in labels), None)
        if variant:
            spec = {**spec, **variant}
        path = spec['template']
        if path not in tpls:
            t = cv2.imread(os.path.join(ROOT, path), cv2.IMREAD_UNCHANGED)
            if t is None:
                sys.exit(f"Patch template not found: {path}")
            if t.shape[2] == 3:
                t = cv2.cvtColor(t, cv2.COLOR_BGR2BGRA)
            tpls[path] = t
        outlines = [OUTLINES[a] for a in m.get('airframes', []) if a in OUTLINES]
        key = f"{m['unit']}|{m['callsign']}|{path}" + ('|' + ','.join(outlines) if outlines else '')
        pid = hashlib.sha1(key.encode()).hexdigest()[:12]
        name = f'{pid}.webp'
        w, h = make(tpls[path], spec, m['callsign'], os.path.join(OUT, name), outlines)
        m['patch'] = f'patches/{name}'; m['pw'] = w; m['ph'] = h
        made += 1
    json.dump(data, open(ROSTER, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'{made} name patches made.')


if __name__ == '__main__':
    main()
