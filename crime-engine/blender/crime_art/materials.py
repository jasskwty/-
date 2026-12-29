"""Every material of the game, described once.

Blender builds its nodes from this table for previews and bakes. The project builder in Unity reads the same table from
Art/materials.json and makes an HDRP material of the same name, so a surface looks the same in both programs.
"""

import json
from dataclasses import asdict, dataclass
from typing import Optional

from . import paths
from .textures.surfaces import REGISTRY


@dataclass
class Material:
    surface: Optional[str] = None      # A repeating surface. Texture coordinates are metres.
    picture: Optional[str] = None      # A single picture. Texture coordinates run from 0 to 1.
    folder: str = "Pictures"           # Where the single picture lies: Pictures, Baked or People.
    tint: int = 0xFFFFFF
    kind: str = "lit"                  # lit, glass, cutout, fade
    metal: Optional[float] = None      # Replaces the metal channel.
    smooth: tuple = (0.0, 1.0)         # The smoothness channel is spread over this range.
    normal: float = 1.0
    tile: Optional[float] = None       # Width of the picture in metres when it differs from the surface.
    alpha: float = 1.0
    glow: float = 0.0                  # Nits.
    glow_color: Optional[int] = None
    double: bool = False               # Both sides are visible.
    coat: float = 0.0                  # Clear lacquer.
    thin: bool = True                  # Glass without refraction.
    detail: Optional[str] = None       # A repeating picture <name>_Detail with light and normals for close views.
    repeat: float = 1.0                # How often the detail repeats over the picture.
    subsurface: Optional[str] = None   # Name of the diffusion profile.
    relief: bool = False               # Uses the height map.
    reactive: bool = False             # Only visible under ultraviolet light.
    order: int = 0                     # Sorting of see-through surfaces.


def _table():
    lit = Material
    m = {name: lit(name) for name in (
        "WoodWalnut", "WoodOak", "WoodPine", "WoodPainted", "FloorOak", "FloorHerringbone", "MarbleWhite", "MarbleDark",
        "Terrazzo", "TileWhite", "TileFloor", "ConcreteFloor", "ConcreteWet", "ConcreteWall", "AsphaltWet", "Brick",
        "BlockPainted", "Plaster", "PlasterOld", "Wallpaper", "CeilingTile", "PanelPerforated", "FabricLinen", "FabricSofa",
        "FabricVelvet", "CarpetOffice", "CarpetPlain", "LeatherBrown", "LeatherBlack", "SteelBrushed", "SteelScratched",
        "SteelPainted", "SteelGalvanized", "Rust", "Brass", "RubberMat", "Cardboard", "Paper", "Foam")}
    for name in ("ConcreteWall", "Brick", "BlockPainted", "TileWhite"):
        m[name].relief = True

    # Walls and wood in other colours.
    m["PlasterWarm"] = lit("Plaster", tint=0xD9CDB8)
    m["PlasterGray"] = lit("Plaster", tint=0x9CA0A3)
    m["PlasterBlue"] = lit("Plaster", tint=0x7E8E99)
    m["PlasterGreen"] = lit("Plaster", tint=0x8D9A8A)
    m["PlasterDark"] = lit("Plaster", tint=0x4A4D52)
    m["PlasterPetrol"] = lit("Plaster", tint=0x4B6A6B)
    m["PlasterCeiling"] = lit("Plaster", tint=0xEFEDE8)
    m["BlockGreen"] = lit("BlockPainted", tint=0x93A595, relief=True)
    m["BlockDark"] = lit("BlockPainted", tint=0x5E676B, relief=True)
    m["WoodBlack"] = lit("WoodPainted", tint=0x1C1B1A, smooth=(0.1, 0.9))
    m["WoodGray"] = lit("WoodPainted", tint=0x8D9094)
    m["WoodCherry"] = lit("WoodWalnut", tint=0xFFB48C)

    # Metal.
    # Large plain sheets of steel must not look stained, so their gloss varies less.
    m["SteelBrushed"] = lit("SteelBrushed", smooth=(0.36, 0.74))
    m["SteelScratched"] = lit("SteelScratched", smooth=(0.34, 0.78))
    m["TableSteel"] = lit("SteelPainted", tint=0x8E9698, tile=1.7, smooth=(0.2, 0.72))
    m["SteelDark"] = lit("SteelScratched", tint=0x4A4C50)
    m["SteelBlack"] = lit("SteelPainted", tint=0x2A2C2E)
    m["SteelGreen"] = lit("SteelPainted", tint=0x5F7468)
    m["SteelBlue"] = lit("SteelPainted", tint=0x44617F)
    m["SteelRed"] = lit("SteelPainted", tint=0xA13A2E)
    m["SteelYellow"] = lit("SteelPainted", tint=0xD9A62B)
    m["SteelOrange"] = lit("SteelPainted", tint=0xC9662B)
    m["SteelWhite"] = lit("PlasticFine", tint=0xF1F1EC, tile=0.07, smooth=(0.15, 1.0))
    m["SteelWorn"] = lit("SteelPainted", tint=0xE4E3DA)
    m["SteelGray"] = lit("PlasticFine", tint=0x9BA2A3, tile=0.07, smooth=(0.1, 0.95))
    m["PaintYellow"] = lit("ConcreteFloor", tint=0xF2B705)
    m["Chrome"] = lit("Smooth", tint=0xE6E8EA, metal=1.0, smooth=(0.2, 1.0))
    m["Gold"] = lit("Smooth", tint=0xF2C368, metal=1.0, smooth=(0.1, 0.98))
    m["Silver"] = lit("SteelScratched", tint=0xF4F2EC, smooth=(0.15, 1.0))
    m["Bronze"] = lit("Brass", tint=0x7E6E60, smooth=(0.0, 0.76))
    m["Copper"] = lit("Brass", tint=0xD98A66)
    m["Aluminium"] = lit("PlasticFine", tint=0xD2D5D9, tile=0.06, metal=1.0, smooth=(0.25, 1.0), normal=0.5)
    m["GunMetal"] = lit("SteelScratched", tint=0x33353A, smooth=(0.0, 0.88))

    # Plastic, rubber, lacquer, porcelain.
    m["PlasticBlack"] = lit("PlasticFine", tint=0x1C1D1F, tile=0.11)
    m["PlasticGray"] = lit("PlasticFine", tint=0x6A6D70, tile=0.11)
    m["PlasticLight"] = lit("PlasticFine", tint=0xD3D1C8, tile=0.11)
    m["PlasticBeige"] = lit("PlasticFine", tint=0xBDB39C, tile=0.11)
    m["PlasticWhite"] = lit("PlasticFine", tint=0xFFFFFF, tile=0.11)
    m["PlasticRed"] = lit("PlasticFine", tint=0xA62A22, tile=0.11)
    m["PlasticYellow"] = lit("PlasticFine", tint=0xE0AC22, tile=0.11)
    m["PlasticOrange"] = lit("PlasticFine", tint=0xD9641E, tile=0.11)
    m["PlasticBlue"] = lit("PlasticFine", tint=0x2C5486, tile=0.11)
    m["PlasticGreen"] = lit("PlasticFine", tint=0x3C6B4A, tile=0.11)
    m["Rubber"] = lit("PlasticFine", tint=0x17181A, tile=0.11, smooth=(0.0, 0.55))
    m["LacquerBlack"] = lit("Smooth", tint=0x0B0B0C, smooth=(0.0, 1.0), coat=1.0)
    m["LacquerRed"] = lit("Smooth", tint=0x7A1218, coat=1.0)
    m["LacquerGreen"] = lit("Smooth", tint=0x0F3D2A, coat=1.0)
    m["Leaf"] = lit("Smooth", tint=0x2F5A34, smooth=(0.0, 0.62), double=True)
    m["LacquerWhite"] = lit("Smooth", tint=0xF2F1EC, coat=1.0)
    m["Porcelain"] = lit("Smooth", tint=0xF5F2EA, coat=1.0)
    m["PorcelainBlue"] = lit("Smooth", tint=0x3A5D78, coat=1.0)
    m["Coffee"] = lit("Smooth", tint=0x1D0F08)
    m["Bristle"] = lit("PlasticFine", tint=0x241F1C, tile=0.11, smooth=(0.0, 0.4))
    m["Wax"] = lit("PlasticFine", tint=0xE8E0C8, tile=0.11)

    # Cloth.
    m["CurtainGray"] = lit("FabricLinen", tint=0x8C939A, double=True)
    m["CurtainWine"] = lit("FabricVelvet", tint=0xFFFFFF, double=True)
    m["CurtainSheer"] = lit("FabricLinen", tint=0xF4F3EE, kind="fade", alpha=0.42, double=True)
    m["SofaGray"] = lit("FabricSofa", tint=0x8E9298)
    m["SofaBeige"] = lit("FabricSofa", tint=0xE6D3B8)
    m["SofaBlue"] = lit("FabricSofa", tint=0x6B86A6)
    m["CushionMustard"] = lit("FabricLinen", tint=0xD29A3C)
    m["CushionTeal"] = lit("FabricLinen", tint=0x4F8583)
    m["ClothWhite"] = lit("FabricCotton", tint=0xF4F3F0, double=True)
    m["ClothGray"] = lit("FabricCotton", tint=0x8F949A, double=True)
    m["ClothBlack"] = lit("FabricWool", tint=0x2A2B2E, double=True)
    m["ClothNavy"] = lit("FabricWool", tint=0x26324A, double=True)
    m["ClothRed"] = lit("FabricCotton", tint=0x8E2F2C, double=True)
    m["VelvetBlack"] = lit("FabricVelvet", tint=0x3A3A44)
    m["VelvetBlue"] = lit("FabricVelvet", tint=0x4A6CFF)
    m["LeatherTan"] = lit("LeatherBrown", tint=0xFFD2A0)
    m["LeatherGreen"] = lit("LeatherBlack", tint=0x5E9C78)
    m["PaperBrown"] = lit("Cardboard", tint=0xD9C4A4)
    m["PaperBlue"] = lit("Paper", tint=0x6E88A8)
    m["PaperRed"] = lit("Paper", tint=0x9A3B34)
    m["PaperGreen"] = lit("Paper", tint=0x5C7D63)
    m["PaperYellow"] = lit("Paper", tint=0xF0D77A)

    # Glass and light.
    m["Glass"] = lit("Smooth", tint=0xF4FAF8, kind="glass", alpha=0.08, smooth=(0.6, 1.0))
    m["GlassSolid"] = lit("Smooth", tint=0xF2F8F6, kind="glass", alpha=0.1, smooth=(0.6, 1.0), thin=False)
    m["GlassAmber"] = lit("Smooth", tint=0xC4661B, kind="glass", alpha=0.55, smooth=(0.6, 1.0))
    m["GlassGreen"] = lit("Smooth", tint=0x3F8A5C, kind="glass", alpha=0.5, smooth=(0.6, 1.0))
    m["GlassSmoked"] = lit("Smooth", tint=0x1A1C1F, kind="glass", alpha=0.7, smooth=(0.6, 1.0))
    m["GlassFrosted"] = lit("Smooth", tint=0xE6EEEC, kind="fade", alpha=0.72, smooth=(0.0, 0.5))
    m["GlassMirror"] = lit("Smooth", tint=0xC9CFD1, metal=1.0, smooth=(0.7, 1.0))
    m["GlassUv"] = lit("Smooth", tint=0x5B2BD6, kind="glass", alpha=0.6, smooth=(0.6, 1.0))
    m["Tea"] = lit("Smooth", tint=0xB4521C, kind="glass", alpha=0.7, smooth=(0.6, 1.0))
    m["Water"] = lit("Smooth", tint=0xE4EEF0, kind="glass", alpha=0.12, smooth=(0.7, 1.0))
    m["PlasticClear"] = lit("PlasticFine", tint=0xF2F5F6, tile=0.11, kind="fade", alpha=0.24, smooth=(0.3, 1.0), double=True)
    m["LampWarm"] = lit("Smooth", tint=0xFFF1DC, glow=5200, glow_color=0xFFC98A)
    m["LampShade"] = lit("FabricLinen", tint=0xEBDDC2, glow=420, glow_color=0xFFC07A, double=True)
    m["LampWhite"] = lit("Smooth", tint=0xF6F8FA, glow=6500, glow_color=0xF2F5FF)
    m["LampNeon"] = lit("Smooth", tint=0xF6F8FA, glow=5200, glow_color=0xD8E8E2)
    m["LampPanel"] = lit("Smooth", tint=0xF6F8FA, glow=1900, glow_color=0xEFF4FF)
    m["LampRed"] = lit("Smooth", tint=0xC01A12, glow=700, glow_color=0xFF2A18)
    m["LampGreen"] = lit("Smooth", tint=0x1E9A46, glow=500, glow_color=0x2BFF6A)
    m["LampBlue"] = lit("Smooth", tint=0x2A56C0, glow=500, glow_color=0x3A7BFF)
    m["LampUv"] = lit("Smooth", tint=0x5A2AC0, glow=900, glow_color=0x6A2AFF)
    m["LampOff"] = lit("Smooth", tint=0xD8D8D2)

    # Papers, labels and paintings.
    for name in ("DocumentPage", "DocumentPageText", "ContractPage", "LedgerPages", "Receipt", "EnvelopeFront", "CashNote", "CashSide",
                 "PillLabel", "CrateLabel", "AccessCard", "PhotoPair", "ClockFace", "ClockStopped", "MarkerSheet", "Rug", "Books",
                 "PaintingDesert", "PaintingLetters", "PaintingHarbour", "Certificate", "CityPlan", "DoorPlates", "Warning", "Keyboard",
                 "AwardPlate", "BurnerKeys", "LockerNumbers", "CaseFiles", "WatchFace"):
        m[name] = lit(picture=name)
    m["Note"] = lit(picture="Note", kind="cutout", double=True)
    m["CartonPrint"] = lit(picture="CartonPrint", kind="fade")
    m["NoticeBoardPapers"] = lit(picture="NoticeBoardPapers", kind="cutout")
    m["Facade"] = lit(picture="Facade", glow=14)

    # Screens. Their light is stated in nits, like that of a real display.
    m["PhoneScreen"] = lit(picture="PhoneScreen", glow=260)
    m["BurnerScreen"] = lit(picture="BurnerScreen", glow=60)
    m["LaptopScreen"] = lit(picture="LaptopScreen", glow=220)
    m["DeskScreen"] = lit(picture="DeskScreen", glow=220)
    m["LabScreen"] = lit(picture="LabScreen", glow=220)
    m["CameraScreen"] = lit(picture="CameraScreen", glow=160)
    m["AlarmFace"] = lit(picture="AlarmFace", glow=90)
    m["SignExit"] = lit(picture="SignExit", glow=180)
    m["SignShop"] = lit(picture="SignShop", glow=900)

    # Rain on a pane. The game shows one of its 64 pictures at a time.
    m["RainGlass"] = lit(picture="RainGlass", kind="glass", smooth=(0.6, 0.97), order=-1)

    # Traces lie on other surfaces and are sorted after them.
    m["Fingerprint"] = lit(picture="Fingerprint", kind="fade", order=5)
    m["Shoeprint"] = lit(picture="Shoeprint", kind="fade", order=4)
    m["Toolmark"] = lit(picture="Toolmark", kind="fade", order=4)
    m["WipeMarks"] = lit(picture="WipeMarks", kind="fade", reactive=True, order=6)
    m["TraceDrops"] = lit(picture="TraceDrops", kind="fade", reactive=True, order=6)
    m["Residue"] = lit(picture="Residue", kind="fade", reactive=True, order=6)
    m["TireMarks"] = lit(picture="TireMarks", kind="fade", order=2)
    m["Stains"] = lit(picture="Stains", kind="fade", order=1)
    m["PowderPuff"] = lit(picture="PowderPuff", kind="fade", order=8)

    # People. The game recognises skin, hair and dyed cloth by these names.
    HAIR = 0x5A4436

    def person(name, picture, **settings):
        m[name] = lit(picture=picture, folder="People", **settings)

    for gender in ("Male", "Female"):
        for variant in range(4):
            person(f"Skin{gender}{variant}", f"Head_{gender}_{variant}", smooth=(0.0, 0.92), subsurface="Skin")
        person(f"SkinHands{gender}", f"Hands_{gender}", smooth=(0.0, 0.92), subsurface="Skin")
        person(f"Lash{gender}", f"Lash_{gender}", kind="cutout", double=True, smooth=(0.0, 0.4))
    for iris in ("Dark", "Brown", "Hazel", "Green"):
        person("Eye" + iris, "Eye_" + iris, subsurface="Eye")
    m["Cornea"] = lit("Smooth", kind="glass", alpha=0.0, smooth=(0.93, 0.985), order=1)
    for brow in ("002", "005", "008", "009", "010", "011", "012"):
        person("HairBrow" + brow, "Brow_" + brow, tint=HAIR, kind="cutout", double=True, smooth=(0.0, 0.42))
    person("HairStrands", "HairStrands", tint=HAIR, smooth=(0.0, 0.62))
    for name in ("HairTail", "HairBob", "HairCurl"):
        person(name, name, tint=HAIR, kind="cutout", double=True, smooth=(0.0, 0.62), order=1)
    person("HairLocks", "Locks", tint=HAIR, kind="cutout", double=True, smooth=(0.0, 0.58), order=1)
    person("Teeth", "Teeth", subsurface="Skin")

    # Clothes. The weave of the cloth is a detail map that repeats over the picture.
    cloth = dict(detail="Weave", repeat=26.0, double=True)
    person("FabricTintSuit", "Suit", **cloth)
    person("SuitShirt", "Suit", detail="Weave", repeat=40.0, double=True)
    person("FabricTintShirt", "Casual", detail="Weave", repeat=34.0, double=True)
    person("Jeans", "Casual", double=True, **{k: v for k, v in cloth.items() if k != "double"})
    person("FabricTintWork", "Work", **cloth)
    person("WorkMetal", "Work", metal=0.6, double=True)
    person("WorkShirt", "Casual", tint=0xB9BDC0, detail="Weave", repeat=34.0, double=True)
    m["FabricTintPlain"] = lit("FabricCotton", double=True)
    m["ButtonPearl"] = lit("PlasticFine", tile=0.11, smooth=(0.5, 0.9))
    m["AbayaTrim"] = lit("FabricVelvet", tint=0x2A2A30, double=True)
    m["Agal"] = lit("FabricVelvet", tint=0x1A1A1C, tile=0.05)
    person("ShoesDress", "ShoesDress")
    person("ShoesWork", "ShoesWork")
    person("Tongue", "Tongue", smooth=(0.0, 0.8), subsurface="Skin")
    return m


MATERIALS = _table()
_RECORDS = paths.ROOT / "blender" / "baked"

for _record in sorted(_RECORDS.glob("*.json")):
    MATERIALS[_record.stem] = Material(**json.loads(_record.read_text(encoding="utf-8")))


def baked(name, folder="Baked", **settings):
    """Registers the material of a model whose maps were baked from a detailed version.

    Models are built in processes of their own, so the settings are kept in a small file for the whole table.
    """
    MATERIALS[name] = Material(picture=name, folder=folder, **settings)
    _RECORDS.mkdir(exist_ok=True)
    (_RECORDS / f"{name}.json").write_text(json.dumps({"picture": name, "folder": folder, **settings}) + "\n", encoding="utf-8")
    return name


def write():
    """Writes the table for the project builder."""
    entries = []
    for name, material in sorted(MATERIALS.items()):
        entry = {"name": name}
        for key, value in asdict(material).items():
            if value is not None and value != Material.__dataclass_fields__[key].default:
                entry[key] = value
        if material.surface:
            entry["tile"] = material.tile or REGISTRY[material.surface][1]
        entries.append(entry)
    (paths.folder() / "materials.json").write_text(json.dumps({"materials": entries}, indent=1) + "\n", encoding="utf-8")
