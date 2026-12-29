"""Pictures that appear once: papers, screens, labels, paintings and the traces that a crime leaves behind."""

import math
import random

import numpy as np

from .. import paths
from .ink import Ink
from .noise import blur, cells, mix, ramp, rgb, scratches, smooth, spectral
from .write import mask_map, normal_from_height, occlusion_from_height, picture

PICTURES = {}


def drawn(function):
    PICTURES[function.__name__] = function
    return function


def save(name, base, rough=0.8, height=None, width=0.2, metal=0.0, alpha=None, glow=None, quality=90):
    """Writes the maps of one picture. height is in millimetres and width is the width of the picture in metres."""
    folder = paths.folder("Textures", "Pictures")
    base = np.asarray(base)
    if alpha is not None:
        picture(folder / f"{name}_Base.png", np.dstack([base[..., :3], alpha]))
    else:
        picture(folder / f"{name}_Base.jpg", base[..., :3], quality)
    if glow is not None:
        picture(folder / f"{name}_Glow.jpg", np.asarray(glow)[..., :3], quality)
    occlusion = 1.0
    if height is not None:
        height = np.asarray(height, dtype=float)
        picture(folder / f"{name}_Normal.png", normal_from_height(_even(height), width) * 0.5 + 0.5)
        occlusion = occlusion_from_height(height, width)
    if np.ndim(rough) or np.ndim(metal) or height is not None:
        shape = base.shape[:2]
        full = [np.broadcast_to(np.asarray(c, dtype=float), shape) for c in (metal, occlusion, 1 - np.asarray(rough))]
        picture(folder / f"{name}_Mask.png", mask_map(*full))


def _even(height):
    """Keeps the wrap of the normal filter from drawing a line at the border."""
    height = height.copy()
    for i in (0, -1):
        inner = 1 if i == 0 else -2
        height[i, :] = height[inner, :]
        height[:, i] = height[:, inner]
    return height


def _noise(height, width, seed, low, high, slope):
    size = 1 << math.ceil(math.log2(max(height, width)))
    return spectral(size, np.random.default_rng(seed), low, high, slope)[:height, :width]


def paper(ink, seed=1, tone=0xEFEBE0, creases=(), age=0.35, crumple=0.0):
    """Lays a drawing on paper. Returns colour, height in millimetres and roughness."""
    h, w = ink.height, ink.width
    fibre = _noise(h, w, seed, 20, 400, 0.4)
    cloud = _noise(h, w, seed + 1, 1, 6, 1.2)
    base = np.ones((h, w, 3)) * rgb(tone) * (1 + 0.012 * fibre + 0.018 * cloud)[..., None]
    y, x = np.mgrid[0:h, 0:w]
    border = np.minimum(np.minimum(x, w - 1 - x) / w, np.minimum(y, h - 1 - y) / h)
    base = mix(base, base * rgb(0xD9C49A), age * (1 - smooth(border, 0, 0.09)) * 0.8)
    height = 0.01 * fibre + 0.35 * cloud
    for along_y, place, depth in creases:
        distance = (y / h - place) * h if along_y else (x / w - place) * w
        fold = np.exp(-np.abs(distance) / (0.012 * w))
        height += depth * fold
        base = base * (1 - 0.1 * np.exp(-np.abs(distance) / 2.2))[..., None]
    if crumple:
        # Flat facets that meet in sharp folds.
        rng = np.random.default_rng(seed + 2)
        size = 1 << math.ceil(math.log2(max(h, w)))
        field = np.zeros((size, size))
        for count, weight in ((26, 1.0), (90, 0.45)):
            d1, d2, _ = cells(size, count, rng)
            field += weight * (d2 - d1) / size * 12
        field = field[:h, :w]
        height += crumple * field
        edge = np.exp(-np.abs(field - blur(field, 2.5)) * -40)
        base = base * np.clip(1.02 - 0.05 * np.clip(edge - 1, 0, 1.5), 0.8, 1.05)[..., None]
    drawing = ink.pixels()
    return mix(base, drawing[..., :3], drawing[..., 3]), height, np.full((h, w), 0.86)


# ---------------------------------------------------------------------------------------------------------------------
# Papers
# ---------------------------------------------------------------------------------------------------------------------

LETTER = ("إشارة إلى الموضوع أعلاه، وبناءً على ما ورد في محضر الاجتماع الأخير، نود إفادتكم بأنه تمت مراجعة جميع البنود المالية والإدارية "
          "المتعلقة بالمشروع، وتبيّن وجود فروقات في بعض القيود المسجلة خلال الربع الأخير من العام.")
CLAUSE = ("يلتزم الطرف الثاني بتوريد كامل الكمية المتفق عليها خلال المدة المحددة في هذا العقد، وفي حال التأخير يحق للطرف الأول المطالبة "
          "بالتعويض وفقاً للأحكام المبينة في الملحق المرفق.")


@drawn
def DocumentPage():
    ink = Ink(1024, 1448)
    ink.rect(60, 56, 904, 4, 0x2F3E5C)
    ink.text("مؤسسة الأفق للخدمات التجارية", 960, 112, 38, "bold", 0x2F3E5C)
    ink.text("قسم الشؤون المالية والإدارية", 960, 152, 25, "plain", 0x55565A)
    ink.circle(140, 118, 46, 0x2F3E5C, stroke=5)
    ink.line([(112, 132), (140, 92), (168, 132)], 0x2F3E5C, 6)
    ink.rect(60, 182, 904, 2, 0x9AA0AA)
    ink.text("الرقم: ٤٤٧ / م ش", 960, 232, 25)
    ink.text("التاريخ: ١٢ / ٣", 960, 270, 25)
    ink.text("الموضوع: مراجعة الحسابات الختامية", 512, 344, 32, "bold", align="center")
    ink.text("تحية طيبة وبعد،", 940, 412, 27, "book")
    y = ink.paragraph(LETTER, 940, 466, 26, 850)
    rows = ("البند", "المبلغ المسجل", "المبلغ الفعلي", "الفرق"), ("التوريدات", "١٨٤٬٥٠٠", "١٥٢٬٣٠٠", "٣٢٬٢٠٠"), (
        "الصيانة", "٤٦٬٧٥٠", "٤٦٬٧٥٠", "٠"), ("النقل", "٧٣٬٩٠٠", "٥١٬١٠٠", "٢٢٬٨٠٠"), ("الاستشارات", "٩٨٬٠٠٠", "٦٠٬٠٠٠", "٣٨٬٠٠٠"), ("الإجمالي", "٤٠٣٬١٥٠", "٣١٠٬١٥٠", "٩٣٬٠٠٠")
    y += 6
    for i, row in enumerate(rows):
        if i in (0, len(rows) - 1):
            ink.rect(84, y, 856, 48, 0xDDE1E8 if i == 0 else 0xF0E4D2)
        for j, cell in enumerate(row):
            ink.text(cell, 940 - 214 * j - 107, y + 33, 24, "bold" if i == 0 else "plain", 0xA32A22 if j == 3 and 0 < i and cell != "٠" else 0x222222, "center")
        ink.rect(84, y, 856, 48, 0x7B818C, stroke=1.6)
        y += 48
    table_end = y
    for j in range(1, 4):
        ink.line([(940 - 214 * j, y - 288), (940 - 214 * j, y)], 0x7B818C, 1.6)
    y = ink.paragraph("نأمل الاطلاع والتوجيه باتخاذ ما ترونه مناسباً بشأن ما ورد أعلاه، مع التأكيد على سرية المعلومات الواردة في هذا الخطاب وعدم تداولها خارج نطاق القسم.", 940, y + 54, 26, 850)
    ink.text("وتفضلوا بقبول فائق الاحترام", 512, y + 26, 28, "book", align="center")
    ink.text("مدير الشؤون المالية", 330, y + 96, 26, "bold", align="center")
    ink.signature(400, y + 146, 62, seed=4)
    ink.stamp(740, y + 126, 88, "مؤسسة الأفق", ["قسم", "المالية"])
    # A circle in red pen around the difference.
    ink.oval(88, table_end - 58, 206, 74, 0xB3261E, 0.85, stroke=5, turn=-4)
    ink.rect(60, 1392, 904, 2, 0x9AA0AA)
    ink.text("صفحة ١ من ٣", 512, 1424, 20, "plain", 0x77777A, "center")
    base, height, rough = paper(ink, 11, creases=((True, 0.33, 0.35), (True, 0.66, -0.35)))
    save("DocumentPage", base, rough, height, 0.21)


@drawn
def DocumentPageText():
    """The pages below the first one."""
    ink = Ink(724, 1024)
    y = 90
    for block in range(4):
        y = ink.paragraph((LETTER, CLAUSE)[block % 2] + " " + CLAUSE, 660, y, 18.5, 598) + 26
    base, height, rough = paper(ink, 12)
    save("DocumentPageText", base, 0.86)


@drawn
def ContractPage():
    ink = Ink(1024, 1448)
    ink.rect(40, 40, 944, 1368, 0x6E5A34, stroke=3)
    ink.rect(50, 50, 924, 1348, 0x6E5A34, stroke=1.2)
    ink.text("عقد اتفاق وتنازل", 512, 136, 50, "bold", 0x2A2416, "center")
    ink.rect(372, 162, 280, 3, 0x6E5A34)
    y = ink.paragraph("تم الاتفاق في هذا اليوم بين كل من الطرف الأول والطرف الثاني وهما بكامل الأهلية المعتبرة شرعاً وقانوناً على ما يلي:", 940, 226, 26, 856)
    for number, clause in zip(("أولاً", "ثانياً", "ثالثاً", "رابعاً"), (
            "يتنازل الطرف الأول عن كامل حصته في الشركة، والبالغة أربعين بالمائة، مقابل المبلغ المتفق عليه بين الطرفين.",
            CLAUSE,
            "يقر الطرفان بسرية هذا العقد، ويلتزمان بعدم الإفصاح عن محتواه لأي جهة كانت إلا بموافقة خطية مسبقة.",
            "حرر هذا العقد من نسختين بيد كل طرف نسخة للعمل بموجبها عند الحاجة، ويسري من تاريخ التوقيع عليه.")):
        ink.text(number + ":", 940, y + 14, 27, "bold", 0x2A2416)
        y = ink.paragraph(clause, 850, y + 14, 25, 766) + 8
    ink.line([(90, y + 16), (934, y + 16)], 0x8C7C5C, 1.5)
    for right, name, seed in ((900, "الطرف الأول", 9), (450, "الطرف الثاني", 14)):
        ink.text(name, right, y + 66, 27, "bold")
        ink.text("الاسم: ........................", right, y + 116, 23)
        ink.text("التوقيع:", right, y + 170, 23)
        ink.signature(right - 110, y + 168, 74, 0x14204E if seed == 9 else 0x2A2A2E, seed)
    ink.stamp(512, min(1290, y + 250), 100, "كاتب العدل", ["صودق", "عليه"], 0x9A2A2A, 9)
    base, height, rough = paper(ink, 21, 0xF1EBDA, age=0.5)
    save("ContractPage", base, rough, height, 0.21)


@drawn
def LedgerPages():
    ink = Ink(1400, 1000)
    r = random.Random(6)
    for page in (0, 700):
        for row in range(24):
            ink.line([(page + 40, 130 + row * 35), (page + 660, 130 + row * 35)], 0x8FB0C4, 1.4, 0.8)
        for column in (150, 270, 400, 660, 40):
            ink.line([(page + column, 100), (page + column, 960)], 0xC27A74, 1.6, 0.8)
        for x, title in ((655, "البيان"), (390, "مدين"), (262, "دائن"), (142, "الرصيد")):
            ink.text(title, page + x - 4, 122, 20, "bold", 0x4A4A4A)
        for row in range(22):
            y = 156 + row * 35
            if r.random() < 0.08:
                continue
            ink.handwriting(r.choice(("توريد بضاعة", "أجور نقل", "دفعة نقدية", "صيانة", "سداد فاتورة", "سلفة", "إيجار المستودع", "مصاريف متفرقة")), page + 646, y, 25, slope=-0.4)
            ink.handwriting(_digits(r.randrange(200, 9900) * 10), page + (392 if r.random() < 0.6 else 262), y, 24, slope=-0.4)
            ink.handwriting(_digits(r.randrange(10000, 99000)), page + 140, y, 23, slope=-0.4)
    ink.handwriting("خارج السجل", 1000, 850, 44, 0xA3241C, slope=-7)
    ink.oval(790, 798, 226, 74, 0xA3241C, 0.8, stroke=4, turn=-6)
    base, height, rough = paper(ink, 31, 0xEFE8D3, age=0.6)
    y, x = np.mgrid[0:1000, 0:1400]
    gutter = np.exp(-np.abs(x - 700) / 26)
    save("LedgerPages", base * (1 - 0.45 * gutter)[..., None], rough, height, 0.42)


def _digits(number):
    return "".join("٠١٢٣٤٥٦٧٨٩"[int(d)] for d in str(number))


@drawn
def Receipt():
    ink = Ink(400, 1040)
    g = 0x3A3A44
    ink.text("محطة المدار للوقود", 200, 74, 32, "bold", g, "center")
    ink.text("وخدمات السيارات", 200, 108, 22, "plain", g, "center")
    ink.text("فرع الطريق الساحلي", 200, 140, 20, "plain", g, "center")
    ink.line([(24, 164), (376, 164)], g, 2)
    ink.text("رقم الفاتورة", 372, 204, 21, "plain", g)
    ink.text("٠٠٨٨٤١٢", 28, 204, 21, "plain", g, "left")
    ink.text("الوقت", 372, 238, 21, "plain", g)
    ink.text("٢٣:٤٧", 28, 238, 23, "bold", g, "left")
    ink.line([(24, 262), (376, 262)], g, 2)
    y = 306
    for name, price in (("وقود ممتاز", "٨٥٫٠٠"), ("شريط لاصق", "١٢٫٥٠"), ("قفازات عمل", "١٨٫٠٠"), ("مياه", "٢٫٠٠")):
        ink.text(name, 372, y, 23, "plain", g)
        ink.text(price, 28, y, 23, "plain", g, "left")
        y += 38
    ink.line([(24, y - 8), (376, y - 8)], g, 2)
    ink.text("الإجمالي", 372, y + 40, 30, "bold", g)
    ink.text("١١٧٫٥٠", 28, y + 40, 32, "bold", g, "left")
    ink.text("نقداً", 372, y + 80, 22, "plain", g)
    ink.text("شكراً لزيارتكم", 200, y + 142, 24, "plain", g, "center")
    ink.barcode(56, y + 172, 288, 92, g)
    ink.squares(130, y + 300, 140, g)
    base, height, rough = paper(ink, 41, 0xF2F1EC, age=0.1)
    x = np.linspace(0, 1, 400)[None, :]
    fade = _noise(1040, 400, 42, 1, 6, 1.2)
    save("Receipt", mix(base, rgb(0xF2F1EC) * np.ones_like(base), np.clip(0.18 + 0.12 * fade, 0, 0.5) * (1 + 0 * x)), 0.6, height, 0.08)


@drawn
def Note():
    """A page torn from a pad and crumpled. Its outline is ragged."""
    ink = Ink(1000, 760)
    for row in range(10):
        ink.line([(0, 118 + row * 66), (1000, 118 + row * 66)], 0x86A6C0, 2, 0.6)
    lines = ("لن أسكت بعد اليوم", "إما أن تعيد المبلغ كاملاً", "قبل يوم الخميس", "أو سيعرف الجميع ما فعلت")
    for i, line in enumerate(lines):
        ink.handwriting(line, 930, 180 + i * 132, 92, 0x1B1D33, slope=-2.5, width=850)
    base, height, rough = paper(ink, 51, 0xEFE9D2, crumple=5.0, age=0.2)
    h, w = 760, 1000
    y, x = np.mgrid[0:h, 0:w]
    rag = _noise(h, w, 52, 3, 200, 0.95)
    left = x - 26 - 14 * rag
    bottom = (h - 34 - 20 * _noise(h, w, 53, 2, 160, 1.0) - 60 * smooth(x / w, 0.45, 0.9)) - y
    alpha = smooth(np.minimum(np.minimum(left, bottom), np.minimum(w - 6 - x, y - 6)), -0.8, 0.8)
    rim = 1 - smooth(np.minimum(left, bottom), 0, 9)
    save("Note", mix(base, rgb(0xFBF8EE) * np.ones_like(base), rim), rough, height, 0.15, alpha=alpha)


@drawn
def EnvelopeFront():
    ink = Ink(1024, 724)
    ink.text("خاص وسري", 940, 120, 58, "bold", 0x9E2A20)
    ink.rect(664, 54, 292, 92, 0x9E2A20, stroke=6)
    ink.handwriting("يسلم باليد", 640, 360, 74, 0x1C1C22, "center")
    ink.handwriting("السيد المدير العام", 640, 470, 84, 0x1C1C22, "center")
    ink.stamp(210, 560, 96, "البريد", ["وارد", "٢٢٧"], 0x2E3E74, 14)
    base, height, rough = paper(ink, 61, 0xC9A877, age=0.3)
    fibre = _noise(724, 1024, 62, 40, 500, 0.3)
    save("EnvelopeFront", base * (1 + 0.03 * fibre)[..., None], rough, height + 0.03 * fibre, 0.32)


@drawn
def CashNote():
    """Money of a country that does not exist."""
    ink = Ink(1024, 440)
    ink.gradient(0, 0, 1024, 440, 0xC4D2BE, 0x9FB79F, across=True)
    for i in range(44):
        points = [(x, 220 + math.sin(x / 90 + i * 0.35) * (36 + i * 4.2)) for x in range(0, 1025, 16)]
        ink.line(points, 0x4E7B66, 1.1, 0.4, smooth=True)
    ink.rect(22, 22, 980, 396, 0x2E5A48, stroke=5)
    ink.rect(34, 34, 956, 372, 0x2E5A48, stroke=1.6)
    ink.circle(300, 220, 128, 0xDDE5D3)
    for k in range(24):
        a = k * math.pi / 12
        ink.oval(300 + math.cos(a) * 90 - 26, 220 + math.sin(a) * 90 - 26, 52, 52, 0x2E5A48, 0.8, stroke=1.6)
    ink.circle(300, 220, 66, 0x7FA28C)
    # A falcon in the medallion.
    ink.line([(262, 262), (274, 214), (300, 176), (326, 182), (336, 196), (322, 204), (330, 236), (318, 276), (296, 284)], 0x24483A, closed=True, fill=True)
    ink.circle(316, 192, 4, 0xDDE5D3)
    ink.text("مئتا دينار", 760, 214, 74, "bold", 0x24483A, "center")
    ink.text("المصرف المركزي", 760, 110, 40, "bold", 0x24483A, "center")
    ink.text("٢٠٠", 950, 372, 78, "bold", 0x24483A)
    ink.text("٢٠٠", 74, 116, 60, "bold", 0x24483A, "left")
    ink.text("أ ٤٤١٧٠٢٣", 560, 344, 32, "bold", 0x8C2E26, "center")
    ink.rect(512, 36, 10, 368, 0xB8BDB8)
    save("CashNote", ink.pixels(), 0.72, quality=88)


@drawn
def CashSide():
    """The edge of a bundle: a hundred thin sheets."""
    rng = np.random.default_rng(71)
    line = np.repeat(rng.normal(0, 1, (128, 1)), 512, axis=1) + 0.4 * _noise(128, 512, 72, 2, 200, 0.7)
    save("CashSide", ramp(0.5 + 0.17 * line, 0x72836F, 0xB3BEA9, 0xDDE0D2), 0.85, 0.05 * line, 0.156)


@drawn
def PillLabel():
    ink = Ink(1024, 420, 0xF2F1EC)
    ink.rect(0, 0, 1024, 74, 0x2C6A8A)
    ink.text("صيدلية الواحة", 990, 52, 40, "bold", 0xFFFFFF)
    ink.text("يصرف بوصفة طبية فقط", 36, 50, 28, "plain", 0xFFFFFF, "left")
    ink.text("أقراص مهدئة ١٠ ملغم", 990, 142, 46, "bold", 0x1E2A33)
    ink.text("قرص واحد عند النوم. لا تتجاوز الجرعة المحددة.", 990, 200, 32, "plain", 0x33383D)
    ink.text("العدد: ٣٠ قرصاً", 990, 252, 30, "plain", 0x33383D)
    ink.text("تاريخ الصرف: ٠٤ / ٠٣", 990, 300, 30, "plain", 0x33383D)
    ink.rect(610, 330, 384, 56, 0xC8402F, radius=6)
    ink.text("قد يسبب النعاس", 802, 370, 32, "bold", 0xFFFFFF, "center")
    ink.barcode(50, 250, 300, 120)
    save("PillLabel", ink.pixels(), 0.45)


@drawn
def CrateLabel():
    ink = Ink(900, 620, 0xEFE9DA)
    ink.rect(16, 16, 868, 588, 0x23272B, stroke=8)
    ink.text("بضاعة عابرة", 850, 120, 76, "bold", 0x23272B)
    ink.text("قطع غيار", 850, 200, 52, "plain", 0x23272B)
    ink.line([(30, 236), (870, 236)], 0x23272B, 5)
    ink.text("رقم الشحنة", 850, 300, 36, "plain", 0x23272B)
    ink.text("٧٧٢٠-٤", 850, 370, 64, "bold", 0x23272B)
    ink.text("الوزن ٤٨ كغم", 850, 440, 40, "plain", 0x23272B)
    ink.barcode(60, 280, 330, 150, seed=9)
    ink.squares(70, 456, 124, seed=8)
    ink.text("يحفظ بعيداً عن الرطوبة", 850, 560, 40, "bold", 0xA3312A)
    base = ink.pixels()[..., :3]
    dirt = smooth(_noise(620, 900, 81, 1, 60, 1.1), 0.4, 2.6)
    save("CrateLabel", mix(base, rgb(0x6A5A45) * np.ones_like(base), 0.5 * dirt), 0.8)


@drawn
def CartonPrint():
    """The side of a cardboard box, printed in one colour."""
    ink = Ink(768, 768)
    ink.text("قابل للكسر", 384, 300, 104, "bold", 0x5B2A20, "center", 0.85)
    ink.line([(300, 380), (300, 480), (340, 520), (340, 600), (290, 620), (478, 620), (428, 600), (428, 520), (468, 480), (468, 380)], 0x5B2A20, 12, 0.85, closed=True)
    ink.line([(380, 384), (400, 430), (372, 456), (396, 500)], 0x5B2A20, 9, 0.85)
    for x in (150, 618):
        ink.line([(x, 620), (x, 420)], 0x5B2A20, 14, 0.85)
        ink.line([(x - 44, 474), (x, 414), (x + 44, 474)], 0x5B2A20, 14, 0.85)
    data = ink.pixels()
    worn = smooth(_noise(768, 768, 91, 4, 300, 0.6), -1.7, -0.4)
    save("CartonPrint", data[..., :3], 0.86, alpha=data[..., 3] * worn)


@drawn
def AccessCard():
    ink = Ink(1012, 638, 0xF4F5F6)
    ink.gradient(0, 0, 1012, 190, 0x1F4C6B, 0x2E7C93, across=True)
    ink.text("بطاقة دخول", 960, 122, 70, "bold", 0xFFFFFF)
    ink.circle(120, 95, 52, 0xFFFFFF, stroke=8)
    ink.line([(88, 112), (120, 66), (152, 112)], 0xFFFFFF, 9)
    ink.gradient(60, 236, 250, 320, 0xC5CDD4, 0x9AA6B0, radius=14)
    ink.circle(185, 352, 58, 0x5C6A76)
    ink.oval(92, 426, 186, 190, 0x5C6A76)
    ink.rect(60, 556, 250, 82, 0xF4F5F6)
    ink.text("المستوى: صلاحية كاملة", 950, 300, 46, "bold", 0x23303A)
    ink.text("القسم: الأرشيف والمستودعات", 950, 372, 40, "plain", 0x3E4A54)
    ink.text("الرقم: ٠٠٣١٧٥", 950, 440, 40, "plain", 0x3E4A54)
    ink.barcode(560, 490, 390, 96, seed=12)
    base = ink.pixels()[..., :3]
    marks = scratches(1024, np.random.default_rng(13), 120, 0.2)[:638, :1012]
    save("AccessCard", mix(base, np.ones_like(base), 0.25 * marks), 0.28 + 0.3 * marks)


@drawn
def PhotoPair():
    """A framed photograph: two people seen from behind at the sea, late in the day."""
    ink = Ink(1000, 760)
    ink.gradient(0, 0, 1000, 420, 0x4B5C86, 0xF0A766)
    ink.gradient(0, 420, 1000, 180, 0xC98458, 0x3C4562)
    ink.gradient(0, 590, 1000, 170, 0x7D6450, 0x4A3A30)
    ink.circle(640, 392, 150, 0xFFD9A0, 0.35, blur=60)
    ink.circle(640, 392, 40, 0xFFF1D2, blur=4)
    r = random.Random(4)
    for _ in range(240):
        y = r.uniform(424, 592)
        spread = 40 + (y - 424) * 1.1
        x = 640 + r.gauss(0, spread)
        ink.line([(x - r.uniform(8, 40), y), (x + r.uniform(8, 40), y)], 0xFFDDAE, r.uniform(1, 3), r.uniform(0.15, 0.6))
    ink.oval(250, 556, 520, 30, 0x2A2320, 0.4, blur=14)

    def person(x, height, robe, shade, head, lean):
        """Seen from behind: a long garment that falls in folds, round shoulders and a covered head."""
        def at(u, v):
            return x + u * height + lean * v * height, 716 - v * height

        robe_line = [at(*q) for q in ((-0.15, 0.0), (-0.165, 0.3), (-0.17, 0.55), (-0.19, 0.7), (-0.15, 0.8), (-0.06, 0.85), (0.06, 0.85),
                                      (0.15, 0.8), (0.19, 0.7), (0.17, 0.55), (0.165, 0.3), (0.15, 0.0))]
        ink.line(_closed(robe_line, 6), robe, closed=True, fill=True)
        for u in (-0.09, -0.03, 0.05, 0.11):
            ink.line([at(u, 0.02), at(u * 0.9, 0.3), at(u * 1.1, 0.6)], shade, 7, 0.5, smooth=True, blur=2.5)
        ink.line([at(0.16, 0.1), at(0.17, 0.5), at(0.16, 0.76)], 0xFFC98C, 5, 0.55, smooth=True, blur=2)
        ink.line(_closed([at(*q) for q in ((-0.105, 0.7), (-0.1, 0.86), (-0.075, 0.97), (0.0, 1.01), (0.075, 0.97), (0.1, 0.86), (0.105, 0.7), (0.0, 0.66))], 6), head, closed=True, fill=True)
        ink.line([at(0.09, 0.74), at(0.085, 0.9), at(0.05, 0.98)], 0xFFD9A6, 4, 0.6, smooth=True, blur=1.6)

    person(415, 372, 0xD2C9B8, 0x9C907C, 0xE4DDCF, 0.012)
    person(548, 340, 0x2A2932, 0x121118, 0x32313C, -0.014)
    data = ink.pixels()[..., :3]
    y, x = np.mgrid[0:760, 0:1000]
    vignette = 1 - 0.4 * smooth(np.hypot((x - 500) / 700, (y - 380) / 560), 0.55, 1.2)
    grain = _noise(760, 1000, 14, 100, 500, 0.0)
    save("PhotoPair", data * vignette[..., None] * (1 + 0.025 * grain)[..., None], 0.35)


@drawn
def AwardPlate():
    """An engraved brass plate."""
    w, h = 900, 700
    ink = Ink(w, h)
    ink.rect(26, 26, w - 52, h - 52, 0xFFFFFF, stroke=6, radius=18)
    ink.rect(40, 40, w - 80, h - 80, 0xFFFFFF, stroke=2, radius=12)
    ink.text("درع التميز", 450, 230, 150, "hand", 0xFFFFFF, "center")
    ink.text("يقدم إلى", 450, 330, 46, "plain", 0xFFFFFF, "center")
    ink.text("رجل الأعمال للعام", 450, 420, 66, "bold", 0xFFFFFF, "center")
    ink.text("تقديراً لإسهاماته في تنمية التجارة", 450, 510, 44, "plain", 0xFFFFFF, "center")
    ink.line([(300, 560), (600, 560)], 0xFFFFFF, 4)
    ink.text("غرفة التجارة", 450, 624, 42, "bold", 0xFFFFFF, "center")
    line = ink.pixels()[..., 3]
    brushed = _noise(h, w, 101, 2, 400, 0.3)
    base = mix(rgb(0xCDA85E) * np.ones((h, w, 3)) * (1 + 0.03 * brushed)[..., None], rgb(0x3A2A12) * np.ones((h, w, 3)), 0.85 * line)
    save("AwardPlate", base, 0.28 + 0.4 * line + 0.03 * brushed, -0.5 * blur(line, 1.2), 0.12, metal=1 - 0.7 * line)


@drawn
def BurnerKeys():
    ink = Ink(480, 560, 0x1A1B1E)
    for i, key in enumerate("١٢٣٤٥٦٧٨٩*٠#"):
        x, y = 12 + i % 3 * 156, 12 + i // 3 * 136
        ink.gradient(x, y, 144, 118, 0x3C3F45, 0x26282C, radius=26)
        ink.text(key, x + 72, y + 80, 62, "bold", 0xE8EAEC, "center")
    base = ink.pixels()[..., :3]
    save("BurnerKeys", base, 0.4, 0.8 * smooth(blur(base.mean(-1), 2), 0.1, 0.16), 0.04)


@drawn
def LockerNumbers():
    """Number plates of lockers and steel shelves, four by four."""
    ink = Ink(1024, 512, 0xD8D5C8)
    for i in range(16):
        x, y = i % 4 * 256, i // 4 * 128
        ink.rect(x + 8, y + 8, 240, 112, 0x2A2E33, stroke=5, radius=10)
        ink.text(_digits(i + 21), x + 128, y + 96, 92, "bold", 0x2A2E33, "center")
    save("LockerNumbers", ink.pixels(), 0.5)


@drawn
def CaseFiles():
    """Spines of file folders in an archive."""
    ink = Ink(1536, 768)
    r = random.Random(77)
    tones = (0x3A4A5C, 0x6E2F2A, 0x4A5A48, 0x8A7A5A, 0x2E3238, 0x5A4A3A)
    for i in range(12):
        x = i * 128
        ink.rect(x, 0, 128, 768, r.choice(tones))
        ink.rect(x + 124, 0, 4, 768, 0x15161A, 0.8)
        ink.rect(x + 16, 90, 94, 330, 0xEFEBDD, radius=4)
        ink.canvas.save()
        ink.canvas.translate(x + 78, 255)
        ink.canvas.rotate(90)
        ink.text(r.choice(("قضية رقم ", "محفوظات ", "تقارير ")) + _digits(r.randrange(100, 999)), 0, 0, 44, "bold", 0x23262B, "center", width=310)
        ink.canvas.restore()
        ink.circle(x + 63, 600, 26, 0x9A9DA1, stroke=8)
        ink.circle(x + 63, 600, 18, 0x101113)
    save("CaseFiles", ink.pixels(), 0.6)


@drawn
def WatchFace():
    ink = Ink(512, 512, 0x10161F)
    for ring in range(0, 230, 3):
        ink.circle(256, 256, ring, 0x1D2938, 0.6, stroke=1)
    for i in range(60):
        a = math.radians(i * 6)
        inner = 206 if i % 5 else 176
        ink.line([(256 + math.sin(a) * inner, 256 - math.cos(a) * inner), (256 + math.sin(a) * 226, 256 - math.cos(a) * 226)], 0xDDE2E6, 9 if i % 5 == 0 else 2.4)
    ink.text("المدار", 256, 158, 34, "bold", 0xDDE2E6, "center")
    ink.text("آلي", 256, 366, 24, "plain", 0xB9C2CA, "center")
    ink.rect(352, 236, 54, 40, 0xEDEDE8, radius=3)
    ink.text("١٢", 379, 268, 30, "bold", 0x15181B, "center")
    for angle, length, width in ((306, 116, 15), (57, 172, 10)):
        a = math.radians(angle)
        ink.line([(256 - math.sin(a) * 24, 256 + math.cos(a) * 24), (256 + math.sin(a) * length, 256 - math.cos(a) * length)], 0xE8EAEC, width)
    ink.line([(256 + 32, 256 + 36), (256 - 130, 256 - 146)], 0xC43A2C, 4)
    ink.circle(256, 256, 11, 0xE8EAEC)
    save("WatchFace", ink.pixels(), 0.3)


def _clock(hours, minutes, face=0xEFEBDD, ink_color=0x1D1C1A):
    ink = Ink(1024, 1024, face)
    ink.circle(512, 512, 492, 0xD9D2BE, stroke=10)
    for i in range(60):
        a = math.radians(i * 6)
        ink.line([(512 + math.sin(a) * (440 if i % 5 else 424), 512 - math.cos(a) * (440 if i % 5 else 424)), (512 + math.sin(a) * 464, 512 - math.cos(a) * 464)], ink_color, 12 if i % 5 == 0 else 4)
    for i, digit in enumerate(("١٢", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩", "١٠", "١١")):
        a = math.radians(i * 30)
        ink.text(digit, 512 + math.sin(a) * 356, 512 - math.cos(a) * 356 + 36, 100, "bold", ink_color, "center")
    if hours is not None:
        for angle, length, width in (((hours + minutes / 60) * 30, 236, 26), (minutes * 6, 372, 17)):
            a = math.radians(angle)
            ink.line([(512 - math.sin(a) * 60, 512 + math.cos(a) * 60), (512 + math.sin(a) * length, 512 - math.cos(a) * length)], ink_color, width)
        ink.circle(512, 512, 22, 0xA32A22)
    return ink.pixels()


@drawn
def ClockFace():
    """Without hands. The clock on the wall of an office has real ones."""
    save("ClockFace", _clock(None, None), 0.55)


@drawn
def ClockStopped():
    """The hands of a clock that was hit. It shows when."""
    ink = Ink(1024, 1024)
    base = _clock(23, 42)
    r = random.Random(17)
    for _ in range(9):
        a = r.uniform(0, 2 * math.pi)
        x, y, points = 660, 400, [(660, 400)]
        for _ in range(9):
            a += r.uniform(-0.35, 0.35)
            x, y = x + math.cos(a) * r.uniform(30, 80), y + math.sin(a) * r.uniform(30, 80)
            points.append((x, y))
        ink.line(points, 0xFFFFFF, 3.4, 0.9)
        ink.line([(p[0] + 3, p[1] + 3) for p in points], 0x55524A, 2, 0.6)
    crack = ink.pixels()
    save("ClockStopped", mix(base[..., :3], crack[..., :3], crack[..., 3]), 0.25 + 0.4 * crack[..., 3])


@drawn
def MarkerSheet():
    """The numbers of the evidence markers, five in a row."""
    ink = Ink(1280, 1024, 0xE9B81C)
    for i in range(20):
        x, y = i % 5 * 256, i // 5 * 256
        ink.rect(x + 8, y + 8, 240, 240, 0x15161A, stroke=7, radius=8)
        ink.text(_digits(i + 1), x + 128, y + 186, 188, "bold", 0x15161A, "center", width=196)
    save("MarkerSheet", ink.pixels(), 0.45)


# ---------------------------------------------------------------------------------------------------------------------
# Screens and panels
# ---------------------------------------------------------------------------------------------------------------------

@drawn
def PhoneScreen():
    ink = Ink(620, 1344, 0x0E1218)
    ink.text("٢٣:١٨", 580, 58, 30, "bold", 0xFFFFFF)
    ink.rect(40, 34, 58, 26, 0xFFFFFF, radius=7, stroke=3)
    ink.rect(45, 39, 20, 16, 0xE0523F, radius=3)
    ink.text("المكالمات الأخيرة", 580, 150, 50, "bold", 0xFFFFFF)
    y = 200
    for name, time, missed in (("رقم غير مسجل", "٢٣:٠٥", False), ("رقم غير مسجل", "٢٢:٥٨", True), ("رقم غير مسجل", "٢٢:٥٧", True), ("المنزل", "٢٠:٣٠", False),
                               ("المكتب", "١٧:١٢", False), ("رقم محجوب", "١٦:٤٠", False), ("المستودع", "١٤:٠٣", False), ("المنزل", "١١:٢٥", False)):
        ink.circle(546, y + 58, 34, 0x2A323D)
        ink.circle(546, y + 48, 12, 0x8A95A3)
        ink.oval(524, y + 62, 44, 26, 0x8A95A3)
        ink.text(name, 492, y + 54, 34, "bold", 0xF0594A if missed else 0xF2F4F6)
        ink.text("مكالمة فائتة" if missed else "هاتف", 492, y + 92, 25, "plain", 0x8A95A3)
        ink.text(time, 40, y + 70, 28, "plain", 0x8A95A3, "left")
        ink.line([(40, y + 118), (492, y + 118)], 0x262D36, 2)
        y += 122
    ink.rect(210, 1316, 200, 8, 0xFFFFFF, 0.7, radius=4)
    data = ink.pixels()
    save("PhoneScreen", data * 0.25, 0.08, glow=data)


@drawn
def BurnerScreen():
    ink = Ink(320, 256, 0x9DB38A)
    ink.text("رسالة جديدة", 300, 52, 36, "bold", 0x1F2A1A)
    ink.line([(16, 70), (304, 70)], 0x1F2A1A, 3)
    ink.text("تم. تخلص من", 300, 120, 38, "plain", 0x1F2A1A)
    ink.text("الشريحة الليلة", 300, 168, 38, "plain", 0x1F2A1A)
    ink.text("خيارات", 300, 232, 28, "bold", 0x1F2A1A)
    ink.text("رجوع", 20, 232, 28, "bold", 0x1F2A1A, "left")
    data = ink.pixels()
    save("BurnerScreen", data * 0.6, 0.2, glow=data)


@drawn
def LaptopScreen():
    ink = Ink(1440, 900, 0x24384C)
    ink.gradient(0, 0, 1440, 900, 0x1E3448, 0x42627A)
    ink.rect(240, 60, 1100, 690, 0x000000, 0.35, radius=14, blur=22)
    ink.rect(220, 44, 1100, 690, 0xF3F5F7, radius=10)
    ink.rect(220, 44, 1100, 50, 0xDDE3E8, radius=10)
    ink.text("كشف الحوالات - سجل غير معلن", 1290, 80, 27, "bold", 0x2A343D)
    for i, dot in enumerate((0xD9584A, 0xE0B040, 0x57A55A)):
        ink.circle(250 + i * 28, 69, 9, dot)
    r = random.Random(8)
    for j, (x, title) in enumerate(((1290, "التاريخ"), (1080, "المستفيد"), (760, "المبلغ"), (500, "الحالة"))):
        ink.text(title, x, 146, 25, "bold", 0x44525E)
    for row in range(12):
        y = 164 + row * 46
        if row % 2 == 0:
            ink.rect(230, y, 1080, 46, 0xE8EDF1)
        if row == 5:
            ink.rect(230, y, 1080, 46, 0xF4D9A8)
        ink.text(_digits(28 - row) + " / " + _digits(r.randrange(1, 4)), 1290, y + 32, 24, "plain", 0x2A343D)
        ink.text(r.choice(("شركة المرساة", "حساب شخصي", "مكتب صرافة", "شركة الأفق", "جهة خارجية")), 1080, y + 32, 24, "plain", 0x2A343D)
        ink.text(_digits(r.randrange(12, 480) * 500), 760, y + 32, 24, "bold", 0x2A343D)
        ink.text(r.choice(("منفذة", "منفذة", "محذوفة", "معلقة")), 500, y + 32, 24, "plain", 0xA83A2C if r.random() < 0.4 else 0x3F7A4E)
    ink.rect(0, 850, 1440, 50, 0x101A24, 0.85)
    ink.text("٢٣:٢٦", 60, 884, 26, "plain", 0xFFFFFF, "left")
    for i in range(6):
        ink.rect(1380 - i * 56, 858, 36, 36, (0x3B8BC4, 0xE0B040, 0x57A55A, 0xD9584A, 0x8E6BB5, 0xCFD6DC)[i], radius=8)
    data = ink.pixels()
    save("LaptopScreen", data * 0.2, 0.22, glow=data)


@drawn
def DeskScreen():
    """The screen on the desk of a detective: a map, a list and a message."""
    ink = Ink(1280, 720, 0x16202A)
    ink.rect(24, 24, 760, 672, 0x1F2C38, radius=8)
    r = random.Random(2)
    for i in range(16):
        ink.line([(24 + r.random() * 760, 24), (24 + r.random() * 760, 696)], 0x3A5060, r.choice((2, 3, 6)), 0.8)
        ink.line([(24, 24 + r.random() * 672), (784, 24 + r.random() * 672)], 0x3A5060, r.choice((2, 3, 6)), 0.8)
    for x, y in ((300, 260), (520, 420), (210, 520)):
        ink.circle(x, y, 26, 0xE0523F, 0.3)
        ink.circle(x, y, 9, 0xE0523F)
    ink.text("قاعدة بيانات القضايا", 1250, 66, 32, "bold", 0xE7EDF2)
    for i in range(8):
        ink.rect(808, 92 + i * 74, 448, 64, 0x233442, radius=6)
        ink.text(r.choice(("بلاغ جديد", "تقرير فني", "إفادة شاهد", "طلب مذكرة")) + " " + _digits(r.randrange(100, 999)), 1240, 122 + i * 74, 24, "bold", 0xDCE5EC)
        ink.text(r.choice(("قيد المراجعة", "مكتمل", "بانتظار الرد")), 1240, 148 + i * 74, 19, "plain", 0x90A3B2)
        ink.circle(830, 124 + i * 74, 8, r.choice((0x57A55A, 0xE0B040, 0xE0523F)))
    data = ink.pixels()
    save("DeskScreen", data * 0.2, 0.22, glow=data)


@drawn
def LabScreen():
    """Curves of an analysis."""
    ink = Ink(1280, 720, 0x0D1519)
    ink.text("تحليل البصمة الوراثية", 1250, 60, 36, "bold", 0xDDEBEA)
    r = random.Random(3)
    for lane, tone in enumerate((0x4DB6D9, 0x5FCB7A, 0xE6C34A, 0xE0634A)):
        base = 210 + lane * 150
        ink.line([(30, base), (1250, base)], 0x26353B, 2)
        points = [(30, base)]
        for peak in range(9):
            x = 90 + peak * 130 + r.uniform(-34, 34)
            height = r.uniform(24, 118)
            points += [(x - 16, base), (x - 5, base - height * 0.5), (x, base - height), (x + 5, base - height * 0.5), (x + 16, base)]
            ink.rect(x - 18, base + 6, 36, 20, 0x26353B, radius=3)
            ink.text(_digits(r.randrange(8, 32)), x, base + 23, 17, "plain", 0xC9D6D6, "center")
        ink.line(points + [(1250, base)], tone, 2.6)
    data = ink.pixels()
    save("LabScreen", data * 0.2, 0.22, glow=data)


@drawn
def CameraScreen():
    """Four pictures of security cameras."""
    ink = Ink(1024, 640, 0x05070A)
    for i, name in enumerate(("المدخل", "الممر", "المستودع", "الموقف")):
        x, y = i % 2 * 512 + 4, i // 2 * 320 + 4
        ink.gradient(x, y, 504, 312, 0x3E4A4C, 0x1C2425)
        ink.line([(x, y + 312), (x + 180, y + 130), (x + 330, y + 130), (x + 504, y + 312)], 0x59676A, 3, 0.8)
        ink.rect(x + 180, y + 60, 150, 72, 0x6A787A, 0.7)
        ink.rect(x + 238, y + 74, 38, 58, 0x222A2B)
        ink.text(name, x + 490, y + 34, 24, "bold", 0xE6F0EE)
        ink.text("٠٣:١٢:٤٤", x + 16, y + 298, 22, "plain", 0xE6F0EE, "left")
        ink.circle(x + 24, y + 26, 7, 0xE0402F)
    data = ink.pixels()
    noise = _noise(640, 1024, 18, 100, 500, 0.0)
    data[..., :3] *= (0.9 + 0.08 * noise)[..., None]
    save("CameraScreen", data * 0.2, 0.22, glow=np.clip(data, 0, 1))


@drawn
def AlarmFace():
    ink = Ink(640, 840, 0xE4E2DA)
    ink.rect(60, 60, 520, 220, 0x16241C, radius=12)
    ink.text("النظام معطل", 552, 142, 56, "bold", 0x7CF0A0)
    ink.text("آخر رمز ٠٢:١٤", 552, 220, 44, "plain", 0x7CF0A0)
    glow = Ink(640, 840, 0x000000)
    glow.rect(60, 60, 520, 220, 0x0C2A18, radius=12)
    glow.text("النظام معطل", 552, 142, 56, "bold", 0x7CF0A0)
    glow.text("آخر رمز ٠٢:١٤", 552, 220, 44, "plain", 0x7CF0A0)
    for i, key in enumerate("١٢٣٤٥٦٧٨٩*٠#"):
        x, y = 70 + i % 3 * 172, 316 + i // 3 * 122
        ink.rect(x + 3, y + 5, 156, 104, 0x8E8C84, radius=16)
        ink.rect(x, y, 156, 104, 0xF6F5F0, radius=16)
        ink.text(key, x + 78, y + 72, 58, "bold", 0x2A2C2E, "center")
    glow.circle(588, 32, 10, 0xFF4A3A)
    ink.circle(588, 32, 10, 0xC8402F)
    base = ink.pixels()[..., :3]
    worn = np.zeros((840, 640))
    y, x = np.mgrid[0:840, 0:640]
    for i in (0, 4, 6, 10):
        cx, cy = 148 + i % 3 * 172, 368 + i // 3 * 122
        worn = np.maximum(worn, np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / 1900))
    save("AlarmFace", mix(base, base * rgb(0xCBB894), 0.8 * worn), 0.42 - 0.25 * worn, glow=glow.pixels())


# ---------------------------------------------------------------------------------------------------------------------
# Rooms
# ---------------------------------------------------------------------------------------------------------------------

@drawn
def Rug():
    """A knotted carpet with a medallion and three borders."""
    w, h = 1536, 1024
    ink = Ink(w, h, 0x5A1D1E)

    def border(inset, ground, flower, size, step):
        ink.rect(inset, inset, w - 2 * inset, h - 2 * inset, ground, stroke=size)
        for along in range(int(-w), int(2 * w), step):
            for x, y in ((along, inset), (along, h - inset), (inset, along), (w - inset, along)):
                if inset - 2 <= x <= w - inset + 2 and inset - 2 <= y <= h - inset + 2:
                    for k in range(6):
                        a = k * math.pi / 3
                        ink.circle(x + math.cos(a) * size * 0.2, y + math.sin(a) * size * 0.2, size * 0.13, flower)
                    ink.circle(x, y, size * 0.1, 0xC79A55)

    border(24, 0x1E2A44, 0xB99C6B, 30, 48)
    border(82, 0x8A6B3E, 0x5A1D1E, 70, 96)
    border(140, 0x1E2A44, 0xB99C6B, 26, 44)
    r = random.Random(12)
    for gx in range(12):
        for gy in range(8):
            x, y = 210 + gx * 101.5, 206 + gy * 87.5
            if ((x - w / 2) / 430) ** 2 + ((y - h / 2) / 300) ** 2 < 1:
                continue
            petal = r.choice((0xB99C6B, 0x9C4A38, 0x6E8494))
            for k in range(8):
                a = k * math.pi / 4 + (gx + gy) % 2 * math.pi / 8
                ink.oval(x + math.cos(a) * 17 - 9, y + math.sin(a) * 17 - 5, 18, 10, petal, turn=math.degrees(a))
            ink.circle(x, y, 7, 0xE0C58E)
            ink.line([(x + 24, y), (x + 50, y + 24), (x + 78, y)], 0x7E8E62, 4, smooth=True)
    for scale, tone in ((1.0, 0x1E2A44), (0.9, 0xB99C6B), (0.87, 0x742626), (0.6, 0x8A6B3E), (0.56, 0x1E2A44), (0.3, 0xB99C6B), (0.26, 0x742626)):
        points = []
        for k in range(97):
            a = k * math.pi / 48
            wave = 1 + 0.075 * abs(math.cos(a * 8))
            points.append((w / 2 + math.cos(a) * 400 * scale * wave, h / 2 + math.sin(a) * 280 * scale * wave))
        ink.line(points, tone, closed=True, fill=True)
    for ring, count, size, tone in ((0.73, 24, 20, 0xE0C58E), (0.43, 16, 16, 0xB99C6B), (0.13, 8, 11, 0xE0C58E)):
        for k in range(count):
            a = k * 2 * math.pi / count
            x, y = w / 2 + math.cos(a) * 400 * ring, h / 2 + math.sin(a) * 280 * ring
            for j in range(5):
                b = j * 2 * math.pi / 5 + a
                ink.circle(x + math.cos(b) * size * 0.6, y + math.sin(b) * size * 0.6, size * 0.4, tone)
            ink.circle(x, y, size * 0.35, 0x742626)
    base = ink.pixels()[..., :3]
    rng = np.random.default_rng(19)
    y, x = np.mgrid[0:h, 0:w]
    knots = 0.5 + 0.5 * np.sin(x * np.pi / 2.0) * np.sin(y * np.pi / 2.0)
    stripe = np.repeat(rng.normal(0, 1, (h // 4, 1)), 4, axis=0)
    wear = _noise(h, w, 20, 1, 14, 1.2)
    tone = 0.84 + 0.2 * knots + 0.035 * stripe + 0.04 * wear
    save("Rug", np.clip(base * tone[..., None] * (1 + 0.05 * _noise(h, w, 21, 100, 700, 0.0))[..., None], 0, 1), 0.95, 0.5 * knots + 0.3 * wear, 2.4, quality=88)


@drawn
def Books():
    """Sixteen spines side by side. Every book of a shelf takes one of them."""
    ink = Ink(1536, 1024)
    r = random.Random(31)
    tones = (0x5A2A22, 0x23395A, 0x2E4A38, 0x8A6A3A, 0x3A3438, 0x7A3A2A, 0x1E2A34, 0x9A8A6A, 0x4A2A4A, 0x2A4A56, 0x6A5A4A, 0x882E26, 0xC2B490, 0x33506A, 0x45523A, 0x20201F)
    titles = ("لسان العرب", "تاريخ المدن", "أصول المحاكمات", "الطب الشرعي", "علم الأدلة", "ديوان الشعر", "القانون المدني", "فن التحقيق",
              "المحاسبة", "رحلات بعيدة", "الاقتصاد", "علم النفس", "المعجم الوسيط", "إدارة الأعمال", "الهندسة", "مذكرات")
    for i in range(16):
        x = i * 96
        ink.rect(x, 0, 96, 1024, tones[i])
        gold = 0xD9BE7A if i not in (7, 12) else 0x3A2E20
        style = r.randrange(3)
        for y in (70, 90, 934, 954) if style else (56, 200, 760, 968):
            ink.rect(x + 6, y, 84, 5, gold, 0.9)
        if style == 2:
            ink.rect(x + 10, 250, 76, 470, 0x14130F, 0.4)
        ink.canvas.save()
        ink.canvas.translate(x + 64, 480)
        ink.canvas.rotate(90)
        ink.text(titles[i], 0, 0, 62, "bold", gold, "center", width=430)
        ink.canvas.restore()
        ink.text(_digits(i + 1), x + 48, 880, 40, "bold", gold, "center")
    base = ink.pixels()[..., :3]
    fibre = _noise(1024, 1536, 32, 60, 500, 0.2)
    x = np.arange(1536)[None, :] % 96 / 96
    rub = smooth(np.abs(x - 0.5), 0.38, 0.5) * (0.6 + 0.4 * _noise(1024, 1536, 33, 4, 100, 0.8))
    base = mix(base * (1 + 0.05 * fibre)[..., None], rgb(0xB9A88A) * np.ones_like(base), np.clip(0.3 * rub, 0, 0.5))
    save("Books", base, 0.62, 0.02 * fibre, 0.6)


@drawn
def PaintingDesert():
    w, h = 1200, 800
    ink = Ink(w, h)
    ink.gradient(0, 0, w, 480, 0x2E4668, 0xE9A15E)
    ink.circle(850, 330, 56, 0xFBE0AE, 0.95, blur=5)
    r = random.Random(5)
    for layer, (tone, level) in enumerate(((0xB06E48, 440), (0x8E4E34, 520), (0x5E3226, 620), (0x33201E, 716))):
        points = [(0, h)]
        phase = r.uniform(0, 6)
        for x in range(0, w + 1, 20):
            points.append((x, level + math.sin(x / 170 + phase) * 34 + math.sin(x / 61 + phase * 2) * 9))
        ink.line(points + [(w, h)], tone, closed=True, fill=True)
    for i in range(6):
        x = 260 + i * 74
        y = 596 + math.sin(i) * 6
        ink.line([(x, y), (x + 8, y - 34), (x + 26, y - 40), (x + 40, y - 30), (x + 52, y - 52), (x + 58, y - 50), (x + 50, y - 26), (x + 46, y)], 0x231413, closed=True, fill=True)
    _canvas("PaintingDesert", ink)


@drawn
def PaintingLetters():
    """Large strokes of ink around one word."""
    w, h = 900, 1200
    ink = Ink(w, h, 0xE9E1CC)
    r = random.Random(9)
    for i in range(9):
        x, y = r.uniform(150, 750), r.uniform(200, 1000)
        ink.oval(x - 200, y - 90, 400, 180, r.choice((0x1E4A5A, 0xB8863A, 0x7A2A22)), 0.13, turn=r.uniform(-50, 50), blur=26)
    ink.text("الحقيقة", 470, 700, 330, "hand", 0x16181C, "center", turn=-8, width=760)
    ink.text("تظهر ولو بعد حين", 450, 900, 76, "hand", 0x7A2A22, "center")
    ink.rect(640, 1030, 74, 74, 0xA8322A)
    ink.text("خط", 677, 1084, 48, "hand", 0xF0E6D0, "center")
    _canvas("PaintingLetters", ink, 0.7)


@drawn
def PaintingHarbour():
    w, h = 1200, 900
    ink = Ink(w, h)
    ink.gradient(0, 0, w, 460, 0x5E7484, 0xC9C2AE)
    ink.gradient(0, 460, w, 440, 0x7E9296, 0x2E4450)
    r = random.Random(14)
    for i in range(26):
        x = i * 48 - 10
        height = r.uniform(40, 150)
        ink.rect(x, 462 - height, 52, height, r.choice((0xB9A98C, 0x9C8D76, 0xCBBFA6, 0x8A7E70)))
        for k in range(int(height // 30)):
            ink.rect(x + 12, 474 - height + k * 28, 9, 13, 0x4A443C, 0.7)
            ink.rect(x + 30, 474 - height + k * 28, 9, 13, 0x4A443C, 0.7)
    for x, y, s in ((300, 620, 1.0), (720, 570, 0.7), (900, 720, 1.3)):
        ink.line([(x - 110 * s, y), (x + 120 * s, y - 14 * s), (x + 80 * s, y + 34 * s), (x - 70 * s, y + 36 * s)], 0x4A2E22, closed=True, fill=True)
        ink.line([(x, y), (x + 6 * s, y - 190 * s)], 0x33241C, 6 * s)
        ink.line([(x + 6 * s, y - 186 * s), (x + 104 * s, y - 24 * s), (x + 4 * s, y - 20 * s)], 0xE6DCC6, closed=True, fill=True)
        ink.line([(x - 60 * s, y + 60 * s), (x + 90 * s, y + 66 * s)], 0xD9D2BE, 5, 0.4)
    _canvas("PaintingHarbour", ink)


def _canvas(name, ink, loose=5.0):
    """Oil on canvas: strokes follow the picture and the weave shows through."""
    data = ink.pixels()[..., :3]
    h, w = data.shape[:2]
    size = 1 << math.ceil(math.log2(max(h, w)))
    rng = np.random.default_rng(len(name) * 31)
    dx = spectral(size, rng, 6, 90, 0.7)[:h, :w] * loose
    dy = spectral(size, rng, 6, 90, 0.7)[:h, :w] * loose
    y, x = np.mgrid[0:h, 0:w]
    stroked = data[np.clip(y + dy, 0, h - 1).astype(int), np.clip(x + dx, 0, w - 1).astype(int)]
    brush = spectral(size, rng, 20, 300, 0.5, (5.0, 1.0))[:h, :w]
    weave = np.sin(x * np.pi / 2) * np.sin(y * np.pi / 2)
    save(name, np.clip(stroked * (1 + 0.05 * brush + 0.02 * weave)[..., None], 0, 1), 0.55, 0.1 * brush + 0.05 * weave, w / 1200 * 0.9, quality=88)


@drawn
def Certificate():
    ink = Ink(1024, 740, 0xF1EAD6)
    ink.rect(24, 24, 976, 692, 0x8A6A2E, stroke=10)
    ink.rect(42, 42, 940, 656, 0x8A6A2E, stroke=2.5)
    ink.text("شهادة تقدير", 512, 170, 92, "hand", 0x5A421A, "center")
    ink.text("تمنح إدارة المؤسسة هذه الشهادة", 512, 270, 36, "book", align="center")
    ink.text("تقديراً للجهود المخلصة والتميز في العمل", 512, 330, 36, "book", align="center")
    ink.text("مع أطيب التمنيات بدوام النجاح والتوفيق", 512, 390, 34, "book", align="center")
    ink.signature(330, 560, 70, seed=3)
    ink.text("المدير العام", 256, 640, 28, "bold", align="center")
    ink.circle(790, 560, 74, 0xB8882E)
    for k in range(24):
        a = k * math.pi / 12
        ink.circle(790 + math.cos(a) * 74, 560 + math.sin(a) * 74, 12, 0xB8882E)
    ink.circle(790, 560, 54, 0xE0B95C, stroke=4)
    ink.text("التميز", 790, 574, 38, "bold", 0x5A421A, "center")
    base, height, rough = paper(ink, 23, 0xF1EAD6)
    save("Certificate", base, 0.7)


@drawn
def CityPlan():
    """A plan of the city on the wall of the office. It is the map of the game on paper."""
    from PIL import Image

    source = Image.open(paths.SPRITES / "city_map.png").convert("RGB")
    source.thumbnail((1400, 1400))
    data = np.asarray(source, dtype=float) / 255
    fold = 1 - 0.12 * np.exp(-np.abs(np.arange(data.shape[1]) - data.shape[1] / 2) / 3)[None, :, None]
    save("CityPlan", np.clip(data * 0.9 + 0.05, 0, 1) * fold, 0.6)


@drawn
def NoticeBoardPapers():
    """A row of notices for a cork wall."""
    ink = Ink(1024, 512)
    r = random.Random(44)
    for i, title in enumerate(("تعليمات السلامة", "جدول المناوبات", "إعلان داخلي", "أرقام الطوارئ")):
        x = 14 + i * 254
        ink.rect(x + 5, 18, 234, 470, 0x000000, 0.35, blur=5)
        ink.rect(x, 10, 234, 470, (0xF2F0E8, 0xE8EEF2, 0xF6EDC8, 0xF2E4E0)[i])
        ink.text(title, x + 222, 62, 30, "bold", 0x2A2E34, width=210)
        ink.line([(x + 12, 78), (x + 222, 78)], 0xA3312A, 4)
        for row in range(12):
            length = r.uniform(110, 206)
            ink.line([(x + 220 - length, 112 + row * 29), (x + 220, 112 + row * 29)], 0x55585C, 6, 0.55)
        ink.circle(x + 117, 22, 10, (0xC8402F, 0x2C6A8A, 0x3F7A4E, 0xE0B040)[i])
    data = ink.pixels()
    save("NoticeBoardPapers", data[..., :3], 0.8, alpha=data[..., 3])


@drawn
def SignExit():
    ink = Ink(768, 256, 0x0F6A3C)
    ink.text("مخرج", 700, 176, 150, "bold", 0xF2FFF6)
    ink.line([(260, 128), (96, 128)], 0xF2FFF6, 24)
    ink.line([(154, 66), (90, 128), (154, 190)], 0xF2FFF6, 24)
    data = ink.pixels()
    save("SignExit", data * 0.6, 0.35, glow=data)


@drawn
def SignShop():
    """The sign above the shop window."""
    ink = Ink(2048, 384)
    ink.text("مجوهرات اللؤلؤة", 1024, 260, 230, "bold", 0xFFF0CC, "center")
    data = ink.pixels()
    base = mix(np.ones((384, 2048, 3)) * rgb(0x17120C), data[..., :3], data[..., 3])
    halo = blur(data[..., 3], 14)
    save("SignShop", base, 0.3, glow=np.clip(data[..., 3:4] * rgb(0xFFE2AE) + 0.35 * halo[..., None] * rgb(0xFFB45A), 0, 1))


@drawn
def DoorPlates():
    """Plates for doors, one below the other."""
    ink = Ink(1024, 1024, 0x2B3A44)
    for i, title in enumerate(("غرفة التحقيق", "المختبر الجنائي", "وكيل النيابة", "المباحث الجنائية")):
        ink.rect(0, i * 256, 1024, 256, 0x26343D)
        ink.rect(14, i * 256 + 14, 996, 228, 0xC9A55E, stroke=4)
        ink.text(title, 512, i * 256 + 162, 104, "bold", 0xF2E7C9, "center", width=900)
    save("DoorPlates", ink.pixels(), 0.3)


@drawn
def Warning():
    ink = Ink(768, 512, 0xE8B51E)
    ink.rect(12, 12, 744, 488, 0x15161A, stroke=10, radius=14)
    ink.line([(150, 390), (270, 160), (390, 390)], 0x15161A, 22, closed=True)
    ink.line([(270, 240), (270, 318)], 0x15161A, 24)
    ink.circle(270, 356, 14, 0x15161A)
    ink.text("تنبيه", 716, 210, 110, "bold", 0x15161A)
    ink.text("منطقة رافعات", 716, 310, 62, "bold", 0x15161A)
    ink.text("ارتد الخوذة", 716, 390, 56, "plain", 0x15161A)
    base = ink.pixels()[..., :3]
    dirt = smooth(_noise(512, 768, 71, 1, 80, 1.0), 0.6, 2.6)
    save("Warning", mix(base, rgb(0x6A5A45) * np.ones_like(base), 0.5 * dirt), 0.5)


@drawn
def Facade():
    """Houses across the street. In the evening some windows are lit."""
    w, h = 1024, 1024
    ink, glow = Ink(w, h, 0x4A4742), Ink(w, h, 0x000000)
    r = random.Random(15)
    for row in range(8):
        ink.rect(0, row * 128, w, 7, 0x35322E)
        for column in range(8):
            x, y = column * 128 + 30, row * 128 + 30
            ink.rect(x - 5, y - 5, 78, 82, 0x3A3733)
            ink.rect(x, y, 68, 72, 0x15191E)
            ink.gradient(x, y, 68, 72, 0x2E3A46, 0x12161B)
            if r.random() < 0.34:
                tone = r.choice((0xFFC67A, 0xFFB45E, 0xFFDDAE, 0xCFE0F2))
                level = r.uniform(0.35, 1.0)
                glow.rect(x, y, 68, 72, tone, level * 0.8)
                if r.random() < 0.5:
                    glow.rect(x, y, r.uniform(14, 40), 72, 0x000000, 0.6)
                if r.random() < 0.3:
                    glow.circle(x + 34, y + 44, 12, 0x000000, 0.75)
                    glow.rect(x + 20, y + 54, 28, 20, 0x000000, 0.75)
            for cross in (glow, ink):
                cross.rect(x + 32, y, 4, 72, 0x2A2826)
    base = ink.pixels()[..., :3]
    rain = spectral(1024, np.random.default_rng(16), 2, 80, 0.9, (1.0, 8.0))
    save("Facade", np.clip(base * (1 + 0.12 * rain)[..., None], 0, 1), 0.7, glow=glow.pixels(), quality=88)


@drawn
def Keyboard():
    """Keys seen from above, for keyboards of desks and laptops."""
    ink = Ink(1024, 360, 0x18191C)
    letters = "ضصثقفغعهخحجد", "شسيبلاتنمكطذ", "ئءؤرلاىةوزظ "
    for row in range(5):
        count = 14 if row < 4 else 9
        x = 14.0
        for column in range(count):
            width = (996 / 14) if row < 4 else (380 if column == 3 else (996 - 380) / 8)
            y = 12 + row * 68
            ink.rect(x + 3, y + 3, width - 6, 62, 0x2A2C30, radius=8)
            ink.gradient(x + 6, y + 4, width - 12, 54, 0x3A3D42, 0x303338, radius=7)
            if 1 <= row <= 3 and 1 <= column <= 12:
                ink.text(letters[row - 1][column - 1], x + width / 2, y + 42, 27, "bold", 0xD9DCE0, "center")
            elif row == 0:
                ink.text(_digits(column), x + width / 2, y + 42, 25, "bold", 0xD9DCE0, "center", width=width - 20)
            x += width
    base = ink.pixels()[..., :3]
    gray = base.mean(-1)
    save("Keyboard", base, 0.5, 1.2 * smooth(blur(gray, 1.5), 0.1, 0.17), 0.36)


# ---------------------------------------------------------------------------------------------------------------------
# Traces. Only what differs from the ground is drawn, the rest is transparent.
# ---------------------------------------------------------------------------------------------------------------------

def _ridges(size, seed, spacing=11.0):
    """The lines of a finger: waves whose direction comes from a loop and a delta, sharpened step by step."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size] / size - 0.5
    core = np.arctan2(y + 0.06, x - 0.02)
    delta = np.arctan2(y - 0.27, x + 0.2)
    angle = 0.5 * (core - delta) + np.pi / 2 + 0.05 * spectral(size, rng, 1, 5, 1.0)
    field = rng.standard_normal((size, size))
    bank = []
    fy, fx = np.meshgrid(np.fft.fftfreq(size), np.fft.fftfreq(size), indexing="ij")
    directions = 16
    for k in range(directions):
        a = np.pi * k / directions
        along = fx * np.cos(a) + fy * np.sin(a)
        across = -fx * np.sin(a) + fy * np.cos(a)
        bank.append(np.exp(-((np.abs(across) - 1 / spacing) ** 2) / (2 * 0.018 ** 2) - along ** 2 / (2 * 0.02 ** 2)))
    pick = angle % np.pi / np.pi * directions
    for _ in range(9):
        spectrum = np.fft.fft2(field)
        filtered = np.stack([np.fft.ifft2(spectrum * g).real for g in bank])
        low = np.floor(pick).astype(int) % directions
        share = pick - np.floor(pick)
        rows, columns = np.mgrid[0:size, 0:size]
        field = filtered[low, rows, columns] * (1 - share) + filtered[(low + 1) % directions, rows, columns] * share
        field = np.tanh(field / field.std() * 1.6)
    return field


@drawn
def Fingerprint():
    """Two prints side by side, one of them smeared."""
    size = 512
    y, x = np.mgrid[0:size, 0:size] / size
    alpha = np.zeros((size, size))
    for seed, cx, cy, turn, strength in ((3, 0.3, 0.5, -14, 0.95), (8, 0.69, 0.46, 9, 0.75)):
        ridges = _ridges(size, seed)
        a = math.radians(turn)
        u = ((x - cx) * math.cos(a) + (y - cy) * math.sin(a)) / 0.34 + 0.5
        v = (-(x - cx) * math.sin(a) + (y - cy) * math.cos(a)) / 0.52 + 0.5
        inside = (u > 0) & (u < 1) & (v > 0) & (v < 1)
        value = np.zeros((size, size))
        value[inside] = ridges[(v[inside] * (size - 1)).astype(int), (u[inside] * (size - 1)).astype(int)]
        shape = 1 - smooth(np.hypot((u - 0.5) * 2, (v - 0.5) * 2), 0.72, 0.98)
        contact = smooth(_noise(size, size, seed + 40, 2, 60, 0.9), -1.6, 0.3)
        alpha = np.maximum(alpha, smooth(value, -0.15, 0.55) * shape * contact * strength)
    powder = 0.09 * smooth(_noise(size, size, 60, 2, 250, 0.7), 0.2, 2.5) * (1 - smooth(np.hypot(x - 0.5, y - 0.5), 0.25, 0.5))
    alpha = np.clip(alpha + powder, 0, 1)
    save("Fingerprint", np.ones((size, size, 3)) * rgb(0x1B1C1F), 0.9, alpha=alpha)


@drawn
def Shoeprint():
    """Dust that a wet sole has left, with the pattern of the sole."""
    w, h = 420, 1024
    ink = Ink(w, h, 0x000000)
    outline = [(206, 30), (300, 60), (352, 170), (356, 300), (322, 440), (286, 560), (292, 700), (318, 830), (300, 950), (222, 1000), (140, 984), (100, 900), (104, 760), (122, 620), (96, 470), (64, 320), (66, 170), (120, 60)]
    ink.canvas.save()
    import skia

    path = skia.Path()
    points = _closed(outline)
    path.moveTo(*points[0])
    for p in points[1:]:
        path.lineTo(*p)
    path.close()
    ink.canvas.clipPath(path, doAntiAlias=True)
    for row in range(30):
        y = row * 26 + 20
        if not 520 < y < 690:
            ink.line([(20 + k * 24, y + (12 if k % 2 else 0)) for k in range(17)], 0xFFFFFF, 11)
    ink.rect(120, 760, 190, 14, 0x000000)
    ink.circle(210, 250, 46, 0x000000)
    ink.circle(210, 250, 34, 0xFFFFFF, stroke=9)
    ink.canvas.restore()
    ink.line(points, 0xFFFFFF, 8, 0.8, closed=True)
    mark = ink.pixels()[..., 0]
    contact = smooth(_noise(h, w, 51, 2, 90, 0.9), -1.2, 0.8)
    grain = smooth(_noise(h, w, 52, 60, 500, 0.1), -1.4, 0.4)
    alpha = mark * contact * (0.55 + 0.45 * grain)
    smudge = 0.1 * smooth(blur(mark, 14), 0.1, 0.6) * contact
    save("Shoeprint", np.ones((h, w, 3)) * rgb(0x9C9080), 0.95, -0.35 * mark * contact, 0.115, alpha=np.clip(0.34 * alpha + smudge, 0, 1))


def _closed(points, detail=12):
    p = np.array(points, dtype=float)
    n = len(p)
    result = []
    for i in range(n):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % n], p[(i + 2) % n]
        for step in range(detail):
            t = step / detail
            result.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return result


@drawn
def Toolmark():
    """Where a lever was set: two notches with scored lines, and the paint has burst."""
    w, h = 512, 320
    y, x = np.mgrid[0:h, 0:w].astype(float)
    height = np.zeros((h, w))
    bare = np.zeros((h, w))
    rag = _noise(h, w, 61, 4, 120, 0.8)
    for cx, cy, width, depth_ in ((170, 150, 62, 92), (330, 168, 58, 78)):
        u, v = (x - cx) / width, (y - cy) / depth_
        inside = 1 - smooth(np.maximum(np.abs(u), np.abs(v)) + 0.05 * rag, 0.75, 0.98)
        score = 0.12 * np.sin(x * 0.9 + 3 * np.sin(x * 0.13)) + 0.1 * _noise(h, w, 62, 30, 200, 0.2)
        height -= inside * (1.0 + 0.8 * v + score)
        rim = np.exp(-((np.maximum(np.abs(u), np.abs(v)) - 1.02) ** 2) / 0.012)
        height += 0.35 * rim
        bare = np.maximum(bare, 1 - smooth(np.maximum(np.abs(u), np.abs(v)) + 0.16 * rag, 0.95, 1.05))
    base = mix(np.ones((h, w, 3)) * rgb(0x8F6A44), np.ones((h, w, 3)) * rgb(0x55401F), smooth(-height, 0.3, 1.2))
    save("Toolmark", base * (1 + 0.1 * _noise(h, w, 63, 10, 300, 0.4))[..., None], 0.85, 2.2 * height, 0.05, alpha=bare)


def _reactive(name, strength, tone=0x6FD0FF):
    """Traces that answer ultraviolet light. The room's own lamps never touch them."""
    h, w = strength.shape
    save(name, np.ones((h, w, 3)) * rgb(tone), 0.9, alpha=np.clip(strength, 0, 1))


@drawn
def WipeMarks():
    """Arcs of a cloth that wiped a wall and left its cleaner behind."""
    size = 768
    ink = Ink(size, size)
    r = random.Random(71)
    for sweep in range(7):
        cx, cy, radius = r.uniform(180, 420), r.uniform(560, 900), r.uniform(330, 520)
        start = r.uniform(-1.9, -1.5)
        for thread in range(46):
            rr = radius + thread * 2.6
            points = [(cx + math.cos(start + t * 0.07) * rr, cy + math.sin(start + t * 0.07) * rr) for t in range(15)]
            ink.line(points, 0xFFFFFF, r.uniform(0.6, 2.4), r.uniform(0.05, 0.5), smooth=True)
    data = ink.pixels()[..., 3]
    y, x = np.mgrid[0:size, 0:size] / size
    fade = 1 - smooth(np.hypot(x - 0.5, y - 0.5), 0.3, 0.5)
    _reactive("WipeMarks", data * fade * (0.6 + 0.3 * _noise(size, size, 72, 2, 40, 1.0)))


@drawn
def TraceDrops():
    """A few drops that somebody tried to clean, seen under the lamp."""
    size = 768
    y, x = np.mgrid[0:size, 0:size].astype(float)
    field = np.zeros((size, size))
    r = random.Random(81)
    warp_x, warp_y = _noise(size, size, 82, 6, 26, 1.0) * 2.6, _noise(size, size, 83, 6, 26, 1.0) * 2.6
    for i in range(26):
        t = i / 25
        cx, cy = 150 + 470 * t + r.uniform(-60, 60), 560 - 330 * t + r.uniform(-60, 60)
        radius = r.uniform(5, 26) * (1.25 - 0.6 * t)
        d = np.hypot((x + warp_x - cx) * 0.8, y + warp_y - cy) / radius
        rim = np.exp(-((d - 0.9) ** 2) / 0.02)
        field = np.maximum(field, (1 - smooth(d, 0.9, 1.05)) * 0.55 + 0.6 * rim)
    smear = blur(field, 24)
    _reactive("TraceDrops", 0.95 * field + 0.5 * smear)


@drawn
def Residue():
    """Fine dust with the empty outline of something that stood in it."""
    size = 768
    y, x = np.mgrid[0:size, 0:size] / size
    cloud = smooth(_noise(size, size, 91, 1, 14, 1.2), -1.0, 1.6)
    grain = smooth(_noise(size, size, 92, 100, 384, 0.0), 0.35, 1.6)
    clumps = smooth(_noise(size, size, 93, 14, 120, 0.6), 1.1, 2.2)
    fade = 1 - smooth(np.hypot(x - 0.5, y - 0.5), 0.26, 0.5)
    a = math.radians(17)
    u, v = (x - 0.52) * math.cos(a) + (y - 0.5) * math.sin(a), -(x - 0.52) * math.sin(a) + (y - 0.5) * math.cos(a)
    print_ = 1 - (1 - smooth(np.maximum(np.abs(u) / 0.17, np.abs(v) / 0.11), 0.92, 1.0)) * 0.92
    _reactive("Residue", (0.75 * cloud * grain + 0.6 * clumps) * fade * print_)


@drawn
def TireMarks():
    """Rubber and dust on the floor of a hall, long and faint."""
    w, h = 512, 1024
    y, x = np.mgrid[0:h, 0:w].astype(float)
    alpha = np.zeros((h, w))
    for cx in (150, 370):
        bend = cx + 24 * np.sin(y / 520)
        band = 1 - smooth(np.abs(x - bend), 34, 42)
        tread = 0.65 + 0.35 * np.sign(np.sin((y + np.abs(x - bend) * 1.4) * 0.35))
        alpha = np.maximum(alpha, band * tread)
    alpha *= smooth(_noise(h, w, 95, 1, 60, 0.9), -0.8, 1.4) * smooth(np.minimum(y, h - y) / h, 0, 0.2)
    save("TireMarks", np.ones((h, w, 3)) * rgb(0x141414), 0.7, alpha=0.5 * alpha)


@drawn
def Stains():
    """Dirt in the corners of walls and floors."""
    size = 512
    y, x = np.mgrid[0:size, 0:size] / size
    field = smooth(_noise(size, size, 97, 1, 60, 1.2) - 2.2 * np.hypot(x - 0.5, y - 0.5) * 2 + 1.0, 0.0, 1.8)
    save("Stains", np.ones((size, size, 3)) * rgb(0x3A3126), 0.8, alpha=0.6 * field * (1 - smooth(np.hypot(x - 0.5, y - 0.5), 0.36, 0.5)))


@drawn
def PowderPuff():
    """A wisp of the black powder that falls from the brush."""
    size = 256
    y, x = np.mgrid[0:size, 0:size] / size
    cloud = smooth(_noise(size, size, 98, 2, 24, 1.1), -1.1, 1.5)
    grain = 0.75 + 0.25 * smooth(_noise(size, size, 99, 40, 128, 0.0), -0.5, 1.5)
    fade = (1 - smooth(np.hypot(x - 0.5, y - 0.5), 0.05, 0.47)) ** 1.4
    save("PowderPuff", np.ones((size, size, 3)) * rgb(0x1B1B1D), 0.95, alpha=0.5 * cloud * grain * fade)


RAIN_FRAMES = 8          # In a row and in a column.
RAIN_TILE = 0.45         # Metres that one picture covers.


@drawn
def RainGlass():
    """Drops on a window pane: 64 pictures that repeat in time and at every edge.

    Small drops sit still. Large ones run down a whole number of picture heights per round, pull a trail of beads behind
    them and swallow what lies in their way.
    """
    size, frames = 384, RAIN_FRAMES * RAIN_FRAMES
    rng = np.random.default_rng(12)
    pixel = RAIN_TILE * 1000 / size
    still = [(rng.uniform(0, size), rng.uniform(0, size), rng.uniform(1.0, 2.9) ** 1.25 / pixel, rng.uniform(0, 1)) for _ in range(230)]
    runners = []
    for i in range(7):
        x = (i + rng.uniform(0.2, 0.8)) * size / 7
        runners.append((x, rng.uniform(0, 1), int(rng.integers(1, 3)), rng.uniform(3.2, 4.6) / pixel, rng.uniform(0, 6.28), rng.uniform(4, 9) / pixel))
    reach = 16
    oy, ox = np.mgrid[-reach:reach + 1, -reach:reach + 1]
    sheet = np.zeros((RAIN_FRAMES * size, RAIN_FRAMES * size))

    def way(runner, down):
        """Where a runner is across the pane when it is at a height. It repeats with the pane."""
        x, _, _, _, phase, sway = runner
        turn = 2 * np.pi * down / size
        return x + sway * (np.sin(turn + phase) + 0.45 * np.sin(3 * turn + 2 * phase))

    def drop(field, x, y, r, stretch=1.0):
        ix, iy = int(round(x)), int(round(y))
        dx, dy = ox + ix - x, oy + iy - y
        dy = np.where(dy < 0, dy / stretch, dy)
        cap = np.sqrt(np.clip(1 - (dx * dx + dy * dy) / (r * r), 0, None)) * r * pixel * 0.62
        rows, columns = (oy[:, 0] + iy) % size, (ox[0] + ix) % size
        field[np.ix_(rows, columns)] = np.maximum(field[np.ix_(rows, columns)], cap)

    for frame in range(frames):
        t = frame / frames
        field = np.zeros((size, size))
        # Seconds since a runner last passed a place decide how much of the trail is left.
        passed = {}
        for index, runner in enumerate(runners):
            passed[index] = (runner[1] + runner[2] * t) % 1 * size
        for x, y, r, phase in still:
            grown = r
            for index, runner in enumerate(runners):
                gap = abs((x - way(runner, y) + size / 2) % size - size / 2)
                if gap < runner[3] * 1.3:
                    since = (passed[index] - y) % size / size
                    grown = min(grown, r * smooth(since, 0.35, 1.0))
            if grown > 0.5:
                drop(field, x, y, grown)
        for index, runner in enumerate(runners):
            y = passed[index]
            for bead in range(34):
                spot = (bead + 0.5 + 0.3 * math.sin(bead * 7.3 + index)) * size / 34
                since = (y - spot) % size / size
                r = runner[3] * 0.5 * (1 - since) ** 0.8 * (0.55 + 0.45 * math.sin(bead * 12.9 + index * 5) ** 2)
                if r > 0.5:
                    drop(field, way(runner, spot), spot, r, 1.25)
            drop(field, way(runner, y), y, runner[3], 1.9)
        row, column = divmod(frame, RAIN_FRAMES)
        sheet[row * size:(row + 1) * size, column * size:(column + 1) * size] = blur(field, 0.6)
    wet = smooth(sheet, 0.12, 0.7)
    base = np.ones((*sheet.shape, 3)) * rgb(0xE9F0F4)
    folder = paths.folder("Textures", "Pictures")
    picture(folder / "RainGlass_Base.png", np.round(np.dstack([base, wet]) * 32) / 32)
    picture(folder / "RainGlass_Normal.jpg", normal_from_height(sheet, RAIN_TILE * RAIN_FRAMES) * 0.5 + 0.5, 88)


def build(name):
    PICTURES[name]()
    return name
