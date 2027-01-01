"""The eleven places of the game.

Each function fills a Stage. x runs to the right and y to the back when the room is seen from its south wall, all in
metres, with the middle of the room at the origin. Windows look north, east or west, because the sun never stands south.
"""

import math

import numpy as np

from . import kit, kit_home as home, kit_work as work
from .mesh import box, join, picture, sheet
from .stage import Lamp, Opening, Piece, Room, Stage

BUILDERS = {}

# The core of the game can put evidence into these.
SEARCHABLE = ("VillaStudy", "Apartment", "JewelryStore", "Warehouse", "CorporateOffice", "SuspectResidence", "StorageUnit")


def place(function):
    BUILDERS["".join(part.title() for part in function.__name__.split("_"))] = function
    return function


# ---------------------------------------------------------------------------------------------------------------------
# Shared by several places
# ---------------------------------------------------------------------------------------------------------------------

def _window(room, opening, panes=2, frame="WoodPainted", stone="MarbleWhite", curtain=None, rail="Brass", blinds=None, sheer=False, rows=1, use=None, wall=0.22, drop=None):
    """Fills an opening with a window, the rain outside it, and curtains or blinds inside."""
    stage = room.stage
    piece = kit.window(opening.width, opening.height, frame, panes, rows, wall, opening.sill, stone)
    room.fill(piece, opening, name="Window", use=use)
    pane = kit.rain_pane(opening.width - 0.14, opening.height - 0.14)
    x, y, _ = room.place(opening.side, opening.at, -(wall * 0.42 + 0.014))
    stage.data["rain"].append(stage.put(pane, x, y, room.SIDES[opening.side], opening.sill + opening.height / 2, name="Rain")["name"])
    top = opening.sill + opening.height + 0.16
    if curtain:
        length = top - (drop if drop is not None else 0.03)
        room.on(kit.curtain_rail(opening.width + 0.9, rail), opening.side, opening.at, top + 0.02, name="Rail")
        for k, side in enumerate((-1, 1)):
            room.on(kit.curtain(0.62, round(length, 2), curtain, 7, 1 + k), opening.side, opening.at + side * (opening.width / 2 + 0.12), top, gap=0.115, name="Curtain")
        if sheer:
            room.on(kit.curtain(round(opening.width * 0.96, 2), round(length, 2), "CurtainSheer", 11, 5), opening.side, opening.at, top, gap=0.062, name="Curtain")
    if blinds is not None:
        room.on(kit.blinds(opening.width - 0.02, opening.height * blinds, "PlasticLight"), opening.side, opening.at, opening.sill + opening.height - 0.01, gap=0.05, name="Blinds")


def _city(stage, sides, near=14.0, level=0.0, seed=1, ground="AsphaltWet", lamps=True, count=5):
    """Houses on the other side of the street. level is the height of the street below the floor of the room."""
    rng = np.random.default_rng(seed)
    turns = {"N": 0.0, "E": -90.0, "S": 180.0, "W": 90.0}
    vector = {"N": (0, 1), "E": (1, 0), "S": (0, -1), "W": (-1, 0)}
    for side in sides:
        vx, vy = vector[side]
        turn = turns[side]
        along = (vy, -vx)
        x = -count * 7.5
        while x < count * 7.5:
            w = float(rng.choice([9.6, 12.0, 14.4, 16.8]))
            h = float(rng.choice([14.4, 16.8, 21.6, 28.8]))
            d = 10.0
            far = near + d / 2 + float(rng.uniform(0, 2.5))
            middle = x + w / 2
            stage.put(work.house(w, d, h, int(rng.integers(4))), vx * far + along[0] * middle, vy * far + along[1] * middle, turn, level, name="House")
            x += w + (0.0 if rng.random() < 0.7 else 3.5)
        width, depth = count * 15.0 + 10, near + 2.0
        at = 3.6 + depth / 2
        road = sheet(width, depth, ground).turn(z=turn).move(vx * at, vy * at, level - 0.01)
        stage.static(road, "Street", solid=False, sound="FootstepConcrete")
        if lamps:
            for k, x in enumerate((-9.0, 1.6, 12.0)):
                at = near * 0.72
                stage.put(work.street_lamp(6.0), vx * at + along[0] * x, vy * at + along[1] * x, turn, level, name="StreetLamp", lamps=(k == 1))


def _scatter(stage, thing, x, y, z=0.0, turn=0.0, name="Thing", solid=False, **options):
    """Small things without any anchors."""
    piece = thing if isinstance(thing, Piece) else Piece(thing, solid=solid)
    return stage.put(piece, x, y, turn, z, name=name, **options)


def _bin(stage, x, y, mat="SteelBlack", r=0.16, h=0.36):
    return stage.put(kit.trash_bin(mat, r, h), x, y, name="Bin")


def _exit(stage, room, opening, prompt="مغادرة المكان"):
    """The door leads to the map."""
    x, y, _ = room.place(opening.side, opening.at, 0.06)
    turned = opening.side in "EW"
    stage.workstation("Map", prompt, (x, y, opening.height / 2), (0.3, opening.width, opening.height) if turned else (opening.width, 0.3, opening.height), room.place(opening.side, opening.at + opening.width * 0.36, 0.1, 1.06))
    inward = {"N": (0, -1, 0), "E": (-1, 0, 0), "S": (0, 1, 0), "W": (1, 0, 0)}[opening.side]
    sx, sy, _ = room.place(opening.side, opening.at, 0.75)
    stage.mark("spawn", (sx, sy, 0.0), inward)


# ---------------------------------------------------------------------------------------------------------------------
# Scenes of crimes and homes
# ---------------------------------------------------------------------------------------------------------------------

@place
def villa_study(s):
    """A study with panelled walls, tall windows and a heavy desk."""
    w, d, h = 7.6, 6.0, 3.3
    windows = [Opening("E", 1.75, 1.3, 2.05, 0.7), Opening("E", 4.25, 1.3, 2.05, 0.7)]
    entry = Opening("S", 1.2, 1.0, 2.16)
    room = Room(s, w, d, h, "FloorHerringbone", "Wallpaper", openings=windows + [entry], dado=(0.95, "WoodWalnut"), skirting=kit.skirt("WoodWalnut", 0.14), cornice=kit.crown(s=0.14), outer="PlasterWarm")
    for i, o in enumerate(windows):
        _window(room, o, curtain="CurtainWine", use=None if i == 0 else False, rows=2)
    door = kit.door(1.0, 2.16, "panel", "WoodWalnut", "Brass")
    room.fill(door, entry, name="Door")
    _exit(s, room, entry)

    # The desk stands with its back to the room, the chair before the windows.
    desk = s.put(kit.desk(), 1.75, 0.0, 90, name="Desk")
    s.put(kit.office_chair("LeatherBrown", "WoodWalnut"), 2.72, 0.05, 72, name="Chair")
    (lx, ly, lz), _, _ = desk["Lamp"]
    s.put(kit.desk_lamp(), lx, ly, 90, lz, name="DeskLamp")
    (ex, ey, ez), _, _ = desk["Extra"]
    _scatter(s, kit.pen_cup(), ex, ey - 0.06, ez, name="PenCup")
    s.put(kit.visitor_chair("LeatherBrown", "Brass"), 0.62, 0.95, -100, name="Guest")

    room.against(kit.cupboard(1.1, 2.1), "N", 0.75, name="Cupboard")
    room.against(kit.bookcase(1.1, 2.35, 0.34, "WoodWalnut", 6, ((3, 0), (3, 1)), 1), "N", 1.95, name="Bookcase")
    room.against(kit.bookcase(1.1, 2.35, 0.34, "WoodWalnut", 6, ((3, 1),), 2), "N", 3.08, name="Bookcase")
    room.against(kit.sideboard(1.7, 0.84, anchors=True), "N", 4.75, name="Sideboard")
    for option, name in (("a", "PaintingDesert"), ("b", "PaintingHarbour")):
        room.on(kit.painting(name, 1.25, 0.84), "N", 4.75, 1.82, name="Painting", group=("picture", option))
    _scatter(s, kit.vase("PorcelainBlue", 0.32), 1.0, 2.76, 0.84, name="Vase")
    room.against(kit.safe(), "N", 6.4, name="Safe")
    room.on(kit.clock(0.17, "WoodWalnut"), "N", 6.4, 2.1, name="Clock")

    s.put(kit.rug(2.4, 1.6, corner=(1, -1)), -1.75, -0.15, 90, name="Rug")
    s.put(kit.sofa(2.0, 0.9, "LeatherGreen", "WoodWalnut", 3, ("CushionMustard", "CushionTeal")), -3.2, -0.15, 90, name="Sofa")
    s.put(kit.coffee_table(1.15, 0.6), -1.95, -0.15, 90, name="Table")
    s.put(kit.armchair("LeatherBrown"), -2.0, -2.15, 172, name="Armchair", use={"UnderFurniture": 1})
    s.put(kit.floor_lamp(), -3.35, 1.45, name="FloorLamp")
    s.put(kit.plant(1.5, 3), -3.35, -2.55, name="Plant")
    s.put(kit.plant(1.15, 8, "Brass"), 3.35, 2.55, name="Plant")
    _bin(s, 2.35, 1.25, "LeatherBlack")
    _bin(s, -3.42, -1.6, "Brass")
    room.on(kit.painting("PaintingLetters", 0.9, 0.62), "W", 3.0, 1.85, name="Painting")
    room.on(kit.painting("Certificate", 0.5, 0.38, "WoodBlack", 0.04), "S", 2.3, 1.75, name="Certificate")
    for along in (1.35, 4.65):
        room.on(kit.wall_lamp(), "W", along, 1.95, name="WallLamp", evening=True)
    _scatter(s, kit.chandelier(0.5), -0.6, 0.1, h, name="Chandelier", evening=True)

    room.point("WallSurface", "S", 3.35, 1.5)
    room.point("WallSurface", "S", 4.45, 1.5)
    room.corner("N", False)
    for x, y in ((0.35, -2.35), (3.05, -1.7), (-0.35, 1.75), (1.75, 1.75)):
        s.point("FloorOpen", (x, y, 0.0))
    s.point("Body", (0.05, -0.55, 0.0), front=(0, -1, 0))
    _city(s, "E", 26.0, -0.4, 3, count=4)

    s.view((3.2, -2.6, 1.65), (-1.2, 1.6, 1.0), 24)
    s.view((-3.1, 2.3, 1.5), (2.2, -0.6, 0.8), 26)
    s.probe((-w / 2, -d / 2, 0), (w / 2, d / 2, h))
    s.loop("RainWindow", room.place("E", 3.0, 0.2, 1.6), 0.9, 1.0, 9)
    s.loop("RoomTone", (0, 0, 1.5), 0.35, 2, 14)
    s.loop("CityNight", room.place("E", 3.0, -1.0, 1.6), 0.3, 1.5, 12)
    s.set(haze=0.4, reverb=0.28, exposure=-0.6, reflection=0.17)


@place
def apartment(s):
    """A flat whose living room, kitchen and work corner share one space."""
    w, d, h = 8.8, 6.6, 2.75
    glass = Opening("E", 2.1, 2.3, 1.75, 0.6)
    entry = Opening("S", 7.6, 0.94, 2.1)
    room = Room(s, w, d, h, "FloorOak", "PlasterWarm", openings=[glass, entry], skirting=kit.skirt("WoodPainted", 0.09), accents={"N": "PlasterBlue"}, outer="PlasterGray")
    _window(room, glass, 3, curtain="CurtainGray", rail="SteelBlack", sheer=False)
    room.fill(kit.door(0.94, 2.1, "panel", "WoodPainted", "Chrome"), entry, name="Door")
    _exit(s, room, entry)

    # Kitchen along the west wall.
    room.against(home.kitchen(3.0), "W", 4.75, name="Kitchen")
    room.against(home.fridge(), "W", 2.87, name="Fridge")
    _scatter(s, home.microwave(), *room.place("W", 2.87, 0.36)[:2], 1.86, 90, name="Microwave")
    table = s.put(kit.dining_table(1.4, 0.82), -1.75, 1.75, 90, name="Dining")
    for x, y, turn in ((-0.98, 1.35, 82), (-0.96, 2.1, 97), (-2.53, 1.75, -94)):
        s.put(kit.chair("WoodOak", "CushionTeal"), x, y, turn, name="DiningChair")
    _scatter(s, home.fruit_bowl(), -1.75, 1.75, 0.75, name="Fruit")

    # Living room around the television.
    room.against(kit.sideboard(1.7, 0.5, 0.42, "WoodWalnut"), "N", 6.6, name="TvBoard")
    x, y, _ = room.place("N", 6.6, 0.24)
    s.put(home.television(1.24), x, y, 0, 0.5, name="Television")
    s.put(kit.rug(2.4, 1.6, corner=(-1, 1)), 2.2, 1.1, name="Rug")
    s.put(kit.coffee_table(1.1, 0.6, 0.4, "WoodOak"), 2.2, 1.2, 180, name="Table")
    s.put(kit.sofa(2.1, 0.92, "SofaGray"), 2.2, -0.45, 180, name="Sofa")
    s.put(kit.armchair("SofaBeige", "WoodOak"), 0.35, 0.95, 98, name="Armchair", use={"UnderFurniture": 1})
    s.put(kit.floor_lamp("SteelBlack", 1.55), 3.75, -0.5, name="FloorLamp")

    # Work corner and storage.
    desk = room.against(kit.office_desk(1.5, 0.7), "E", 5.3, name="Desk")
    s.put(kit.office_chair("LeatherBlack", high=False), 3.05, -1.85, 74, name="Chair")
    (lx, ly, lz), _, _ = desk["Lamp"]
    s.put(kit.office_lamp(), lx, ly, -90, lz, name="DeskLamp")
    room.against(kit.bookcase(0.9, 2.0, 0.32, "WoodOak", 5, ((2, 0), (2, 1), (3, 0)), 4), "S", 2.35, name="Bookcase")
    room.against(kit.cupboard(1.1, 2.05, 0.52, "WoodPainted", "Chrome"), "S", 3.5, name="Cupboard")
    room.against(kit.safe(0.46, 0.44, 0.52, 0.46, "WoodPainted"), "S", 4.6, name="Safe")
    room.on(home.mirror(), "S", 6.45, 1.3, name="Mirror")
    s.put(home.coat_stand(), -4.05, -2.95, name="CoatStand")
    room.against(home.shoe_rack(), "W", 1.0, name="ShoeRack")
    _bin(s, -3.42, -0.93, "SteelBrushed", 0.175, 0.42)
    _bin(s, 2.77, -3.05, "SteelBlack")
    s.put(kit.plant(1.4, 5, "Porcelain"), 4.02, 2.92, name="Plant")
    room.on(kit.painting("PaintingHarbour", 1.0, 0.68, "WoodBlack", 0.03), "N", 4.2, 1.65, name="Painting", group=("picture", "a"))
    room.on(kit.painting("PaintingDesert", 1.0, 0.68, "WoodOak", 0.03), "N", 4.2, 1.65, name="Painting", group=("picture", "b"))
    room.on(kit.clock(0.15), "S", 5.5, 2.05, name="Clock")
    _scatter(s, kit.pendant(0.75, 0.2, "SteelBlack", 1100), -1.75, 1.75, h, name="Pendant")
    for x, y in ((-3.2, -2.0), (0.6, -2.1), (1.9, 1.5)):
        _scatter(s, kit.downlight(700), x, y, h, name="Downlight", evening=True)

    room.point("WallSurface", "W", 1.75, 1.55)
    room.point("WallSurface", "N", 2.95, 1.5)
    room.corner("S", False)
    for x, y in ((-2.6, -1.7), (0.45, -2.15), (-0.55, 2.7), (-2.2, 0.15)):
        s.point("FloorOpen", (x, y, 0.0))
    s.point("Body", (-0.75, -0.75, 0.0))
    _city(s, "E", 17.0, -9.0, 5)

    s.view((-3.3, -2.6, 1.6), (1.8, 0.9, 0.9), 22)
    s.view((3.9, -2.9, 1.7), (-2.2, 1.6, 0.8), 22)
    s.probe((-w / 2, -d / 2, 0), (w / 2, d / 2, h))
    s.loop("RainWindow", room.place("E", 2.1, 0.2, 1.5), 0.9, 1.0, 9)
    s.loop("FridgeHum", room.place("W", 2.87, 0.4, 0.4), 0.45, 0.6, 5)
    s.loop("CityNight", room.place("E", 2.1, -1.0, 1.6), 0.45, 1.5, 12)
    s.loop("RoomTone", (0, 0, 1.4), 0.3, 2, 14)
    s.tint("RoomWallN", "PlasterBlue", [0x7E8E99, 0x8D8478, 0x74836F, 0x9A7F74])
    s.tint("Sofa", "SofaGray", [0x8E9298, 0x6B86A6, 0xC9B79C, 0x7B8F7E])
    s.set(haze=0.3, reverb=0.25, exposure=-0.5, reflection=0.26)


@place
def suspect_residence(s):
    """One room to live and sleep in, in an old building."""
    w, d, h = 7.4, 6.0, 2.7
    glass = Opening("W", 3.9, 1.5, 1.5, 0.85)
    entry = Opening("S", 1.3, 0.92, 2.08)
    room = Room(s, w, d, h, "FloorOak", "PlasterGreen", openings=[glass, entry], skirting=kit.skirt("WoodPainted", 0.1), accents={"N": "PlasterOld"}, outer="Brick")
    _window(room, glass, 2, curtain="CurtainGray", rail="Brass", frame="WoodPainted")
    room.fill(kit.door(0.92, 2.08, "panel", "WoodPine", "Brass"), entry, name="Door")
    _exit(s, room, entry)

    room.against(home.bed(1.5, 2.0, "WoodPine", "CushionTeal"), "N", 2.15, name="Bed", use={"UnderFurniture": 2})
    left = room.against(home.nightstand("WoodPine"), "N", 1.02, name="Nightstand")
    right = room.against(home.nightstand("WoodPine"), "N", 3.28, name="Nightstand")
    (lx, ly, lz), _, _ = left["Lamp"]
    s.put(kit.table_lamp("PorcelainBlue"), lx, ly, 0, lz, name="TableLamp")
    room.against(kit.cupboard(1.15, 2.0, 0.55, "WoodPine", "Brass"), "N", 4.45, name="Wardrobe")
    room.against(kit.safe(0.44, 0.42, 0.46, 0.4, "WoodPine"), "N", 5.45, name="Safe")
    room.on(kit.clock(0.15, "Brass"), "N", 5.45, 1.9, name="Clock")

    # Kitchen corner in the east.
    room.against(home.kitchen(2.4, "WoodGray", "MarbleWhite", seed=5), "E", 1.95, name="Kitchen")
    room.against(home.fridge("SteelWhite"), "E", 3.55, name="Fridge")

    # Table to work at, books and an old armchair.
    table = room.against(kit.office_desk(1.5, 0.7, 0.74, "WoodPine", "SteelBlack", "PlasticBeige"), "S", 4.45, name="Desk", use={"DeskTop": 4, "Computer": 1})
    s.put(kit.chair("WoodPine", "ClothRed"), -0.72, -1.95, 174, name="Chair")
    (lx, ly, lz), _, _ = table["Lamp"]
    s.put(kit.office_lamp("LacquerRed"), lx, ly, 180, lz, name="DeskLamp")
    room.against(kit.bookcase(0.9, 1.9, 0.3, "WoodPine", 5, ((2, 0), (2, 1), (3, 1)), 7), "S", 3.05, name="Bookcase")
    s.put(kit.rug(2.2, 1.45, corner=(1, -1)), 0.9, -0.55, name="Rug")
    s.put(kit.armchair("LeatherTan", "WoodPine"), -2.95, -1.05, 112, name="Armchair")
    s.put(kit.side_table(0.24, 0.52, "WoodPine", "SteelBlack"), -2.95, -0.22, name="SideTable")
    s.put(kit.floor_lamp("SteelBlack", 1.5, 520), -3.35, -1.75, name="FloorLamp")
    room.against(kit.radiator(1.1, 0.55), "W", 3.9, name="Radiator")
    _bin(s, 1.36, -2.76, "PlasticGray")
    _bin(s, 3.4, -1.12, "PlasticGray", 0.17, 0.4)
    s.put(home.coat_stand("WoodPine"), 3.3, -2.6, name="CoatStand")
    room.on(kit.painting("PaintingLetters", 0.8, 0.55, "WoodPine", 0.035), "S", 4.45, 1.75, name="Painting", group=("picture", "a"))
    room.on(kit.painting("PaintingHarbour", 0.8, 0.55, "WoodBlack", 0.03), "S", 4.45, 1.75, name="Painting", group=("picture", "b"))
    _scatter(s, kit.pendant(0.7, 0.19, "LampShade", 900, 2800, 140, 0.8), 0.6, -0.4, h, name="Pendant")

    room.point("WallSurface", "W", 1.95, 1.55)
    room.point("WallSurface", "S", 6.5, 1.5)
    room.corner("S", True)
    for x, y in ((2.2, -1.9), (-2.35, 0.55), (0.85, 1.35), (-2.28, -2.45)):
        s.point("FloorOpen", (x, y, 0.0))
    s.point("Body", (-0.95, -0.55, 0.0))
    _city(s, "W", 13.0, -6.0, 7)

    s.view((3.0, -2.5, 1.6), (-1.6, 1.4, 0.8), 22)
    s.view((-3.3, -2.5, 1.5), (2.0, 1.2, 0.9), 24)
    s.probe((-w / 2, -d / 2, 0), (w / 2, d / 2, h))
    s.loop("RainWindow", room.place("W", 3.9, 0.2, 1.5), 0.9, 1.0, 9)
    s.loop("FridgeHum", room.place("E", 3.55, 0.4, 0.4), 0.55, 0.6, 5)
    s.loop("CityNight", room.place("W", 3.9, -1.0, 1.6), 0.5, 1.5, 12)
    s.loop("RoomTone", (0, 0, 1.4), 0.3, 2, 14)
    s.tint("RoomWallE", "PlasterGreen", [0x8D9A8A, 0x9C9282, 0x8496A0, 0xA58F86])
    s.tint("RoomWallS", "PlasterGreen", [0x8D9A8A, 0x9C9282, 0x8496A0, 0xA58F86])
    s.tint("RoomWallW", "PlasterGreen", [0x8D9A8A, 0x9C9282, 0x8496A0, 0xA58F86])
    s.set(haze=0.35, reverb=0.3, exposure=-0.5, reflection=0.31)


@place
def jewelry_store(s):
    """A jeweller's shop at night: lit glass, dark walls and a wet street outside."""
    w, d, h = 9.6, 7.4, 3.1
    left, entry, right = Opening("S", 7.65, 3.1, 2.7, 0.0), Opening("S", 4.8, 1.05, 2.4), Opening("S", 1.95, 3.1, 2.7, 0.0)
    back = Opening("N", 7.6, 0.9, 2.1)
    room = Room(s, w, d, h, "MarbleWhite", "PlasterPetrol", openings=[left, entry, right, back], skirting=kit.skirt("LacquerBlack", 0.1), cornice=kit.crown("Brass", 0.05), ceiling="PlasterDark", outer="MarbleDark")
    room.fill(home.shop_window(3.1, 2.7), left, name="ShopWindow", use={"WindowFrame": 1})
    room.fill(home.shop_window(3.1, 2.7), right, name="ShopWindow", use=False)
    room.fill(home.glass_door(1.05, 2.4), entry, name="Door")
    room.fill(kit.door(0.9, 2.1, "steel", "SteelBlack", "Chrome"), back, name="BackDoor", use=False)
    _exit(s, room, entry, "الخروج إلى الشارع")

    # Three glass counters in a row. The till stands on the middle one.
    for i, x in enumerate((-2.95, -1.35, 0.25)):
        s.put(home.display_counter(1.55, 0.56, 1.0, "WoodWalnut", "Brass", 1 + i), x, 0.55, name="Showcase", use={"Counter": 1} if i != 1 else False)
    _scatter(s, home.cash_register(), -1.7, 0.6, 1.0, 180, name="Till")
    _scatter(s, home.card_terminal(), -1.15, 0.45, 1.0, 14, name="CardTerminal")
    s.put(home.stool("Brass", "VelvetBlue", 0.68), -1.35, 1.35, name="Stool")
    for i, along in enumerate((1.0, 2.35, 3.7)):
        room.against(home.showcase(1.25, 2.3, 0.36, "WoodWalnut", "Brass", 2 + i, ((1, i % 2),)), "N", along, name="Vitrine")
    room.against(home.showcase(1.25, 2.3, 0.36, "WoodWalnut", "Brass", 7, ()), "W", 5.6, name="Vitrine")

    # Seats for customers.
    s.put(kit.rug(2.2, 1.45, corner=(1, -1)), -2.7, -1.65, name="Rug")
    s.put(kit.sofa(1.55, 0.86, "VelvetBlue", "Brass", 2, ()), -4.34, -1.6, 90, name="Sofa")
    s.put(kit.armchair("VelvetBlue", "Brass"), -1.75, -0.95, -52, name="Armchair", use={"UnderFurniture": 1})
    s.put(kit.coffee_table(1.0, 0.55, 0.42, "WoodWalnut", True), -3.05, -1.65, 90, name="Table")

    # Office corner behind a glass wall.
    s.put(work.partition(1.9, 3.08, None, "SteelBlack", (0.9, 1.5), 2), 3.85, -0.25, 0, name="GlassWall")
    desk = room.against(kit.desk(1.55, 0.78, 0.76, "WoodWalnut", "LeatherBlack", "Brass"), "E", 2.55, name="Desk")
    s.put(kit.office_chair("LeatherBlack", high=False), 3.55, 1.05, 82, name="Chair")
    (lx, ly, lz), _, _ = desk["Lamp"]
    s.put(kit.desk_lamp("Brass", "LacquerBlack"), lx, ly, -90, lz, name="DeskLamp")
    room.against(kit.safe(0.56, 0.52, 0.72, 0.36, "WoodWalnut"), "E", 0.55, name="Safe")
    room.against(kit.cupboard(1.12, 2.1, 0.52, "WoodWalnut", "Brass"), "N", 5.6, name="Cupboard")
    _bin(s, 2.55, 0.55, "Brass")
    _bin(s, 1.35, 0.6, "SteelBlack")
    s.put(kit.plant(1.45, 6, "LacquerBlack"), 4.3, -3.15, name="Plant")
    room.on(kit.clock(0.16, "Brass"), "E", 4.6, 2.05, name="Clock")
    for side, along in (("W", 1.15), ("W", 3.0), ("W", 4.75), ("N", 4.75), ("E", 1.35)):
        room.on(kit.wall_lamp(), side, along, 1.95, name="WallLamp")

    # The displays in the window.
    for o, shift, count, seed in ((left, -0.97, 3, 0), (right, 0.0, 6, 3)):
        x, y, _ = room.place("S", o.at, 0.42)
        wide = 0.4 * count + 0.02
        podium = [box(wide, 0.42, 0.55, "LacquerBlack", 0.006), sheet(wide - 0.04, 0.38, "VelvetBlack").move(z=0.5515)]
        for k in range(count):
            tall = (0.3, 0.24, 0.34)[(k + seed) % 3]
            podium.append(home.bust("Gold" if (k + seed) % 3 else "Silver", tall, "VelvetBlack" if k % 2 else "VelvetBlue", (k + seed) % 2).turn(z=180).move((k - (count - 1) / 2) * 0.4, 0.03 * (-1) ** k, 0.552))
        s.put(Piece(join(podium), width=wide, depth=0.42), x + shift, y, 0, name="WindowDisplay")
        for k in (-0.7, 0.7):
            _scatter(s, kit.downlight(620, 3300, 42, 1.2), x + k, y + 0.25, h, name="Downlight")
    for x, y in ((-2.95, 0.55), (-1.35, 0.55), (0.25, 0.55), (-2.8, -1.7), (1.6, -1.6), (3.6, 1.5), (-0.6, -2.0)):
        _scatter(s, kit.downlight(760, 3200, 56, 0.9), x, y, h, name="Downlight")
    sign = picture(3.4, 0.85, "SignShop", 0.08, "LacquerBlack").turn(x=90)
    s.static(sign.move(0, -d / 2 - 0.3, h + 0.15), "Sign", solid=False)
    s.lamp(Lamp((0, -d / 2 - 0.9, h + 0.15), 900, 3000, "Point", size=(0.3, 0), range=8, shadows=False, haze=1.4, color=0xFFC27A))

    s.point("WindowGlass", (-2.05, -3.3, 0.0))
    room.point("WallSurface", "E", 5.95, 1.5)
    room.point("WallSurface", "W", 3.55, 1.5)
    room.corner("N", True)
    for x, y in ((0.4, -1.75), (2.3, -2.55), (3.2, -1.35), (1.75, 2.35)):
        s.point("FloorOpen", (x, y, 0.0))
    s.point("Body", (-2.75, 2.05, 0.0), front=(1, 0, 0))

    # Pavement, kerb and the wet street.
    pavement = box(40, 3.0, 0.14, "ConcreteFloor", 0.01).move(0, -d / 2 - 0.22 - 1.5, -0.15) + box(40, 0.16, 0.16, "ConcreteWall", 0.01).move(0, -d / 2 - 0.22 - 3.06, -0.17)
    s.static(pavement, "Pavement", solid=False)
    for x in (-6, -3, 3, 6):
        s.put(work.bollard(), x, -d / 2 - 2.7, 0, -0.01, name="Bollard")
    _city(s, "S", 15.0, -0.16, 9)

    s.view((3.9, -3.0, 1.6), (-2.2, 1.0, 1.0), 22)
    s.view((-4.2, 3.0, 1.75), (1.6, -2.4, 0.9), 22)
    s.probe((-w / 2, -d / 2, 0), (w / 2, d / 2, h))
    s.loop("RainWindow", room.place("S", 4.8, 0.3, 1.6), 1.0, 1.5, 11)
    s.loop("AirConditioning", (3.0, 2.8, 2.9), 0.4, 1, 9)
    s.loop("CityNight", room.place("S", 4.8, -1.0, 1.6), 0.6, 1.5, 13)
    s.set(haze=0.32, reverb=0.45, exposure=-0.6, reflection=0.28)


@place
def warehouse(s):
    """A high hall with racks. Light falls from above through the dust."""
    w, d, h = 19.0, 13.0, 6.0
    entry, gate = Opening("S", 5.2, 1.0, 2.12), Opening("S", 10.6, 3.6, 3.7)
    high = [Opening("N", x, 2.6, 0.95, 4.65) for x in (3.2, 7.3, 11.4, 15.6)]
    low = Opening("E", 9.9, 1.5, 1.1, 1.1)
    room = Room(s, w, d, h, "ConcreteFloor", "ConcreteWall", openings=[entry, gate, low] + high, ceiling="SteelGalvanized", outer="ConcreteWall", sound="FootstepConcrete", accents={"E": "BlockPainted", "W": "Brick"})
    for o in high:
        room.fill(kit.window(o.width, o.height, "SteelBlack", 4, 1, 0.22, 0.0, "ConcreteWall"), o, name="HighWindow", use=False)
    _window(room, low, 2, "SteelBlack", "ConcreteWall")
    room.fill(kit.door(1.0, 2.12, "steel", "SteelBlue", "Chrome", casing="SteelBlack"), entry, name="Door")
    room.fill(work.shutter(3.6, 3.7), gate, name="Gate", use=False)
    _exit(s, room, entry)
    for y in (-3.2, 0.6, 4.4):
        _scatter(s, work.truss(19.0), 0, y, h, name="Truss")
    for x in (-3.4, 3.6):
        s.put(work.column(6.0), x, -3.0, name="Column")

    # Racks.
    room.against(work.pallet_rack(3, 2.7, 1.0, 4.4, (0.16, 1.75, 3.2), 3), "N", 5.0, name="Rack")
    s.put(work.pallet_rack(3, 2.7, 1.0, 4.4, (0.16, 1.75, 3.2), 8, ((1, 0, 0), (1, 0, 1))), -4.55, 1.75, name="Rack")
    _scatter(s, work.duct(17.0, 0.22), 0, 5.6, 5.3, name="Duct")
    _scatter(s, work.cable_tray(17.0), 0, -5.9, 4.6, name="CableTray")

    # Packing and work places in the east.
    s.put(work.packing_counter(), 4.4, 2.6, 0, name="Packing")
    s.put(kit.rug(1.9, 1.2, "RubberMat", "RubberMat", 0.012, (-1, -1), "طرف البساط المطاطي"), 4.4, 1.45, name="Mat")
    room.against(work.workbench(), "E", 5.6, name="Workbench")
    room.on(work.tool_board(), "E", 5.6, 1.62, name="Tools")
    s.put(kit.office_chair("LeatherBlack", high=False), 7.95, 1.75, 118, name="Chair")
    room.against(work.steel_cabinet(), "E", 7.55, name="Cabinet")
    room.against(work.metal_shelf(1.3, 0.48, 2.05, 5, ((2, 0), (2, 1), (3, 0)), 3), "E", 3.6, name="Shelf")
    room.against(work.metal_shelf(1.3, 0.48, 2.05, 5, ((2, 1),), 5), "E", 2.2, name="Shelf", use={"UnderFurniture": 1})
    room.against(kit.safe(0.5, 0.48, 0.6, 0.42, "SteelBlack"), "N", 18.3, name="Safe")
    s.put(kit.armchair("LeatherBlack", "SteelBlack"), 8.75, -5.2, -118, name="Armchair", use={"SeatCushion": 1})
    _bin(s, 6.0, 2.75, "SteelScratched", 0.2, 0.5)
    _bin(s, 7.55, -5.95, "SteelBlue", 0.2, 0.5)

    # Goods, vehicles and things that lie about.
    for x, y, turn, use in ((1.0, 5.55, 4, None), (2.35, 5.6, -3, None), (-8.55, -3.0, 86, None)):
        s.put(work.crate(1.0, 0.72, 0.66), x, y, turn, name="Crate", use=use)
    s.put(work.crate(0.8, 0.6, 0.5), -8.5, -4.2, 95, name="Crate", use=False)
    s.put(work.forklift(), 1.35, -3.9, 152, name="Forklift")
    s.put(work.pallet_truck(), -7.35, -1.35, 24, name="PalletTruck")
    for x, y, turn, seed in ((-5.6, -5.45, 3, 1), (-7.1, -5.4, -4, 2)):
        s.put(work.pallet(), x, y, turn, name="Pallet")
        _scatter(s, work.carton_load(1.1, 0.74, 1.1, seed, seed == 2), x, y, 0.145, turn, name="Load", solid=True)
    for x, y, m in ((6.1, -5.9, "SteelBlue"), (6.75, -5.95, "SteelRed"), (6.4, -5.3, "SteelBlue")):
        s.put(work.barrel(m), x, y, 20, name="Barrel")
    room.against(work.ladder(3.0), "W", 9.2, name="Ladder")
    room.against(work.extinguisher(), "S", 4.3, name="Extinguisher")
    room.on(kit.clock(0.2), "E", 9.0, 2.9, name="Clock")
    room.on(work.pinned("Warning", 0.8, 0.28, "SteelBlack"), "S", 6.4, 1.9, name="WarningSign")
    lines = [sheet(11.6, 0.1, "PaintYellow").move(-3.3, y, 0.002) for y in (0.85, -2.05)]
    s.static(join(lines) + sheet(3.0, 5.2, "TireMarks", unit=True).move(-0.9, -3.4, 0.0015), "FloorLines", solid=False, shadow=False)

    for x in (-6.2, 0.0, 6.2):
        for y in (-3.2, 3.6):
            _scatter(s, work.high_bay(0.55, 6200, 4300, 110, 1.8, (7.0, 0.7) if (x, y) == (0.0, -3.2) else None), x, y, h - 0.9, name="HighBay")
    room.on(work.bulkhead(), "S", 5.2, 2.55, name="WallLamp")
    _scatter(s, kit.neon(1.2, 1.2, 2, 2400, 4600, haze=0.6, cone=110), 8.75, 0.9, 3.75, 90, name="Neon")
    s.static(tube_rods(((8.75, 0.47, 3.75), (8.75, 0.47, 5.1)), ((8.75, 1.33, 3.75), (8.75, 1.33, 5.1))), "NeonRods", solid=False)

    room.point("WallSurface", "S", 2.9, 1.5)
    room.point("WallSurface", "W", 5.6, 1.5)
    room.corner("S", False, 3.1)
    for x, y in ((3.2, -1.2), (-1.35, -1.0), (6.6, -2.4), (-5.4, -3.3)):
        s.point("FloorOpen", (x, y, 0.0))
    s.point("Body", (0.8, 0.6, 0.0))
    _city(s, "NE", 24.0, 0.0, 11, "ConcreteWet")

    s.view((8.6, -5.6, 1.75), (-3.0, 1.0, 1.4), 22)
    s.view((-8.6, -0.6, 1.9), (4.5, 0.4, 1.0), 24)
    s.probe((-w / 2, -d / 2, 0), (w / 2, d / 2, h))
    s.loop("RainRoof", (0, 0, 5.8), 1.0, 5.0, 22)
    s.loop("NeonHum", (8.75, 0.9, 2.55), 0.35, 0.6, 5)
    s.loop("RoomTone", (0, 0, 2.5), 0.4, 4, 24)
    s.set(haze=0.7, reverb=0.85, exposure=-0.5, reflection=0.1)


def tube_rods(*ends):
    """Thin rods between pairs of points."""
    from .mesh import tube

    return join([tube([a, b], 0.004, "SteelScratched", 6, smooth=False) for a, b in ends])


@place
def storage_unit(s):
    """A rented room full of things that nobody should find."""
    w, d, h = 6.4, 5.4, 2.9
    entry, gate = Opening("S", 1.15, 0.95, 2.1), Opening("S", 4.1, 2.6, 2.4)
    glass = Opening("N", 5.1, 1.1, 0.8, 1.15)
    room = Room(s, w, d, h, "ConcreteFloor", "BlockPainted", openings=[entry, gate, glass], ceiling="ConcreteWall", outer="ConcreteWall", sound="FootstepConcrete")
    _window(room, glass, 2, "SteelBlack", "ConcreteWall")
    room.fill(kit.door(0.95, 2.1, "steel", "SteelGray", "Chrome", casing="SteelBlack"), entry, name="Door")
    room.fill(work.shutter(2.6, 2.4, "SteelOrange"), gate, name="Gate", use=False)
    _exit(s, room, entry)

    room.against(work.metal_shelf(1.3, 0.48, 2.1, 5, ((2, 0), (2, 1), (3, 1)), 11), "W", 4.55, name="Shelf")
    room.against(work.metal_shelf(1.3, 0.48, 2.1, 5, (), 12), "W", 3.15, name="Shelf", use={"UnderFurniture": 1})
    room.against(work.workbench(1.8, 0.7), "E", 1.75, name="Workbench")
    room.on(work.tool_board(1.4, 0.8), "E", 1.75, 1.6, name="Tools")
    room.against(work.steel_cabinet(), "N", 1.95, name="Cabinet")
    room.against(kit.safe(0.46, 0.44, 0.5, 0.4, "SteelBlack"), "N", 3.05, name="Safe")
    s.put(home.stool("SteelBlack", "WoodPine", 0.62), 2.05, 0.35, name="Stool")
    s.put(kit.armchair("SofaBeige", "WoodWalnut"), -2.55, -1.75, 128, name="Armchair", use={"SeatCushion": 1})
    s.put(kit.rug(1.8, 1.2, "RubberMat", "RubberMat", 0.012, (1, 1), "طرف البساط المطاطي"), 0.35, -0.35, name="Mat")
    room.against(work.packing_counter(1.5, 0.62, 0.9), "E", 3.95, name="Counter")
    for x, turn in ((-1.3, 183), (-0.25, 176), (0.8, 181)):
        s.put(work.crate(0.95, 0.62, 0.56), x, -2.22, turn, name="Crate")
    for x, y, z, turn, kind in ((2.75, -2.3, 0.0, 6, (0.5, 0.4, 0.4)), (-2.24, 2.42, 0.0, -4, (0.5, 0.4, 0.4)), (-2.22, 2.43, 0.4, 9, (0.4, 0.3, 0.3))):
        _scatter(s, work.carton(*kind, seed=2), x, y, z, turn, name="Carton", solid=True)
    _bin(s, -2.95, -0.75, "SteelScratched", 0.18, 0.44)
    _bin(s, 2.95, -0.23, "PlasticGray", 0.17, 0.42)
    room.on(kit.clock(0.16), "S", 2.35, 2.2, name="Clock")
    _scatter(s, kit.neon(1.2, 0.35, 2, 3000, 4500, (5.0, 0.8), True, True, 1.6, cone=128), 0.2, 0.2, h, 0, name="Neon")
    _scatter(s, work.duct(6.2, 0.13), 0, 2.45, 2.65, name="Duct")
    _scatter(s, kit.pendant(0.5, 0.15, "SteelBlack", 420, 2700, 100, 1.4), 2.7, 0.95, h, name="Pendant")

    room.point("WallSurface", "W", 1.35, 1.55)
    room.point("WallSurface", "S", 5.95, 1.6)
    room.corner("N", False)
    for x, y in ((-1.35, 0.9), (0.4, 1.45), (1.55, 1.75), (-1.35, -0.95)):
        s.point("FloorOpen", (x, y, 0.0))
    s.point("Body", (0.35, 0.35, 0.0))
    _city(s, "N", 14.0, 0.0, 13, "ConcreteWet")

    s.view((2.6, -2.2, 1.7), (-1.8, 1.4, 0.9), 20)
    s.view((-2.7, 0.2, 1.6), (2.2, 0.2, 0.9), 20)
    s.probe((-w / 2, -d / 2, 0), (w / 2, d / 2, h))
    s.loop("NeonHum", (0.2, 0.2, 2.45), 0.6, 0.6, 7)
    s.loop("RainRoof", (0, 0, 2.8), 0.7, 2.0, 12)
    s.loop("RoomTone", (0, 0, 1.4), 0.4, 2, 14)
    s.set(haze=0.65, reverb=0.7, exposure=-0.6, reflection=0.15)


@place
def corporate_office(s):
    """The floor of a firm: a manager's room behind glass and desks in front of it."""
    w, d, h = 11.0, 7.4, 2.85
    panes = [Opening("E", 1.75, 2.4, 1.85, 0.75), Opening("E", 5.2, 2.4, 1.85, 0.75), Opening("N", 2.2, 2.4, 1.85, 0.75)]
    entry = Opening("S", 7.6, 1.0, 2.14)
    room = Room(s, w, d, h, "CarpetOffice", "PlasterGray", openings=panes + [entry], ceiling="CeilingTile", skirting=kit.skirt("PlasticBlack", 0.07, 0.01), sound="FootstepCarpet", accents={"W": "PlasterDark"}, outer="PlasterGray")
    for i, o in enumerate(panes):
        _window(room, o, 3, "SteelBlack", "MarbleDark", blinds=(0.42, 0.85, 0.3)[i], use=None if i == 0 else False)
    room.fill(kit.door(1.0, 2.14, "glass", "WoodWalnut", "Chrome"), entry, name="Door")
    _exit(s, room, entry)
    _scatter(s, work.ceiling_grid(w, d), 0, 0, h, name="CeilingGrid")

    # Manager's room in the east behind a glass wall with an open passage.
    s.put(work.partition(4.6, h, None, "SteelBlack", (0.75, 1.45), 4), 1.0, 1.4, 90, name="GlassWall")
    desk = s.put(kit.office_desk(1.7, 0.82, 0.74, "WoodWalnut", "SteelBlack", "PlasticBlack"), 3.7, 0.75, 90, name="Desk")
    s.put(kit.office_chair("LeatherBlack"), 4.62, 0.8, 84, name="Chair")
    (lx, ly, lz), _, _ = desk["Lamp"]
    s.put(kit.office_lamp(), lx, ly, 90, lz, name="DeskLamp")
    s.put(kit.visitor_chair(), 2.55, 0.3, -82, name="Guest")
    room.against(kit.bookcase(1.1, 2.1, 0.34, "WoodWalnut", 6, ((3, 0), (3, 1), (2, 0)), 3, "CaseFiles", 12, closed=0), "N", 7.4, name="Bookcase")
    room.against(kit.cupboard(1.12, 2.1, 0.52, "WoodWalnut", "Chrome", False), "N", 8.6, name="Cupboard")
    room.against(kit.safe(0.48, 0.46, 0.55, 0.45, "WoodWalnut"), "N", 9.6, name="Safe")
    s.put(kit.sofa(1.9, 0.86, "LeatherBlack", "SteelBlack", 3, ()), 4.25, -2.35, -90, name="Sofa")
    s.put(kit.rug(1.9, 1.3, "CarpetPlain", "FabricLinen", 0.01, (-1, 1)), 2.9, -2.3, name="Rug")
    s.put(kit.coffee_table(1.05, 0.55, 0.4, "WoodWalnut", True), 2.92, -2.35, 90, name="Table")
    s.put(kit.plant(1.5, 9, "LacquerBlack"), 5.1, -0.85, name="Plant")
    _bin(s, 4.65, 1.95, "SteelBlack")

    # Desks of the staff in the west.
    for k, (x, y, turn) in enumerate(((-3.3, 1.45, 180), (-3.3, 0.6, 0))):
        s.put(kit.office_desk(), x, y, turn, name="StaffDesk", use=False)
        side = 1 if turn else -1
        _scatter(s, kit.monitor("DeskScreen" if k else "LaptopScreen"), x, y - 0.2 * side, 0.74, turn, name="Monitor")
        _scatter(s, kit.keyboard(), x - 0.05, y + 0.12 * side, 0.74, turn, name="Keyboard")
        _scatter(s, kit.paper_stack(k + 2), x + 0.55, y + 0.1 * side, 0.74, turn + 8, name="Papers")
        _scatter(s, kit.mug(("PorcelainBlue", "Porcelain")[k]), x - 0.45, y + 0.15 * side, 0.74, 40, name="Mug")
        s.put(kit.office_chair("LeatherBlack", high=False), x + 0.1, y + 0.78 * side, turn + 172, name="StaffChair")
    room.against(kit.sideboard(1.9, 0.86, 0.46, "WoodPainted", "Chrome", anchors=True), "W", 2.2, name="Pantry")
    x, y, _ = room.place("W", 2.95, 0.25)
    _scatter(s, work.coffee_machine(), x, y, 0.86, 90, name="CoffeeMachine")
    room.against(work.water_dispenser(), "W", 3.5, name="WaterDispenser")
    room.against(work.filing_cabinet(4, "SteelGray"), "W", 5.6, name="FilingCabinet")
    room.against(work.filing_cabinet(4, "SteelGray"), "W", 6.08, name="FilingCabinet")
    room.against(work.copier(), "N", 4.4, name="Copier")
    room.on(work.whiteboard(1.6, 1.0), "S", 9.6, 1.55, name="Whiteboard")
    room.on(kit.clock(0.16, "Chrome"), "S", 6.35, 2.2, name="Clock")
    _bin(s, -4.45, -0.5, "PlasticBlack")
    s.put(kit.armchair("LeatherBlack", "SteelBlack"), 0.45, -3.2, 172, name="Armchair", use={"UnderFurniture": 1})
    for x, y, on in ((-3.6, 2.1, True), (-3.6, -1.5, True), (-0.6, 2.1, False), (-0.6, -1.5, True), (3.0, 1.5, True), (3.3, -2.1, True)):
        _scatter(s, kit.panel_light(1.2, 0.3, 2300 if on else 1500, 4000), x, y, h, 0, name="Panel")

    room.point("WallSurface", "W", 4.35, 1.5)
    room.point("WallSurface", "S", 4.7, 1.55)
    room.corner("S", True)
    for x, y in ((-0.75, -2.5), (-1.0, 1.3), (1.95, 1.75), (-3.0, -2.55)):
        s.point("FloorOpen", (x, y, 0.0))
    s.point("Body", (-0.65, -0.75, 0.0))
    _city(s, "NE", 22.0, -30.0, 15, count=6)

    s.view((-5.0, -3.2, 1.7), (2.4, 1.2, 0.9), 20)
    s.view((5.0, -3.2, 1.7), (-1.0, 1.6, 0.9), 20)
    s.probe((-w / 2, -d / 2, 0), (1.0, d / 2, h))
    s.probe((1.0, -d / 2, 0), (w / 2, d / 2, h))
    s.loop("AirConditioning", (0, 0, 2.8), 0.5, 2, 13)
    s.loop("OfficeMurmur", (-3, 0, 1.4), 0.3, 1.5, 10)
    s.loop("RainWindow", room.place("E", 3.4, 0.2, 1.5), 0.7, 1.0, 9)
    s.set(haze=0.2, reverb=0.25, exposure=-0.4, reflection=0.16)


# ---------------------------------------------------------------------------------------------------------------------
# Where the detective works
# ---------------------------------------------------------------------------------------------------------------------

@place
def headquarters(s):
    """The office of the detectives late in the evening."""
    w, d, h = 11.0, 8.0, 3.3
    panes = [Opening("E", 2.1, 2.1, 1.9, 0.8), Opening("E", 5.4, 2.1, 1.9, 0.8)]
    entry = Opening("S", 2.0, 1.05, 2.16)
    room = Room(s, w, d, h, "FloorOak", "PlasterBlue", openings=panes + [entry], skirting=kit.skirt("WoodBlack", 0.12), accents={"N": "Brick"}, outer="Brick", ceiling="PlasterCeiling")
    for i, o in enumerate(panes):
        _window(room, o, 2, "SteelBlack", "ConcreteWall", blinds=(0.96, 0.7)[i], rows=2)
    room.fill(kit.door(1.05, 2.16, "glass", "WoodWalnut", "Brass", plate=3), entry, name="Door")
    _exit(s, room, entry, "خريطة المدينة")

    # The board fills the north wall.
    room.on(work.evidence_wall(3.4, 1.55), "N", 4.6, 1.62, name="Board")
    s.workstation("Board", "لوحة الأدلة", room.place("N", 4.6, 0.08, 1.62), (3.4, 0.2, 1.6), room.place("N", 4.6, 0.05, 1.45))
    for along in (3.4, 5.8):
        x, y, _ = room.place("N", along, 1.05)
        _scatter(s, kit.pendant(0.55, 0.16, "SteelBlack", 1500, 3700, 82, 1.0), x, y, h, name="BoardLamp")
    room.on(work.pinned("CityPlan", 1.5, 1.08), "W", 5.6, 1.6, name="CityPlan")
    room.on(work.pinned("NoticeBoardPapers", 1.2, 0.85, "WoodOak"), "W", 3.4, 1.65, name="Notices")

    # Two pairs of desks.
    for x, y, turn, k in ((-2.7, -0.35, 0, 0), (-2.7, -1.21, 180, 1), (1.4, -0.35, 0, 2), (1.4, -1.21, 180, 3)):
        side = -1 if turn else 1
        y_ = y + (0.43 if side > 0 else 0.0)
        desk = s.put(kit.desk(1.7, 0.82, 0.76, "WoodOak", None, "SteelBrushed"), x, y_, turn + 180, name="Desk", use=False)
        _scatter(s, kit.monitor(("DeskScreen", "LaptopScreen", "LabScreen", "DeskScreen")[k], 0.52, 0.31), x + 0.25, y_ - 0.12 * side, 0.76, turn + 180 + 6, name="Monitor")
        _scatter(s, kit.keyboard(), x + 0.22, y_ + 0.17 * side, 0.76, turn + 180, name="Keyboard")
        _scatter(s, kit.folder_stack(k + 1, 4 + k), x - 0.55, y_ + 0.1 * side, 0.76, turn + 12 * k, name="Files")
        _scatter(s, kit.mug(("PorcelainBlue", "Porcelain", "LacquerRed", "Porcelain")[k]), x - 0.2, y_ + 0.24 * side, 0.76, 50 * k, name="Mug")
        s.put(kit.office_chair("LeatherBlack", high=k % 2 == 0), x + 0.15, y_ + 0.92 * side, turn - 10 + 14 * k, name="Chair")
        if k in (0, 3):
            s.put(kit.desk_lamp("Brass", "LacquerGreen"), x - 0.62, y_ - 0.2 * side, turn + 180, 0.76, name="DeskLamp")
    _scatter(s, kit.desk_phone(), -2.02, 0.2, 0.76, 160, name="Phone")

    # The case file waits on the table under the window.
    s.put(kit.dining_table(1.6, 0.8, 0.76, "WoodWalnut"), 4.35, 0.15, 90, name="CaseTable")
    _scatter(s, kit.folder_stack(3, 7), 4.35, 0.35, 0.76, 96, name="Files")
    _scatter(s, kit.paper_stack(4, 4), 4.35, -0.12, 0.76, 80, name="Papers")
    s.put(kit.desk_lamp("Brass", "LacquerGreen"), 4.6, 0.62, 90, 0.76, name="DeskLamp")
    s.workstation("Indictment", "ملف الاتهام", (4.35, 0.1, 0.86), (0.8, 1.5, 0.35))

    room.against(work.lockers(4), "S", 6.0, name="Lockers")
    for along in (7.35, 7.83, 8.31):
        room.against(work.filing_cabinet(4, "SteelGray"), "S", along, name="FilingCabinet")
    room.against(kit.bookcase(1.1, 2.2, 0.36, "WoodOak", 6, (), 6, "CaseFiles", 12), "S", 9.35, name="Files")
    room.against(kit.sideboard(1.3, 0.86, 0.46, "WoodOak", "SteelBrushed"), "W", 1.6, name="Pantry")
    x, y, _ = room.place("W", 1.85, 0.25)
    _scatter(s, work.coffee_machine(), x, y, 0.86, 90, name="CoffeeMachine")
    room.against(work.water_dispenser(), "W", 0.5, name="WaterDispenser")
    s.put(home.coat_stand("WoodBlack"), 4.95, -3.45, name="CoatStand")
    s.put(work.flag(), -5.05, 3.5, name="Flag")
    s.put(kit.plant(1.4, 4, "SteelBlack"), 5.0, 3.5, name="Plant")
    room.on(kit.clock(0.19, "SteelBlack"), "S", 3.3, 2.45, name="Clock")
    _scatter(s, kit.trash_bin("SteelBlack"), -4.0, 0.1, name="Bin", use=False)
    for x, y in ((-2.7, -0.75), (1.4, -0.75)):
        _scatter(s, kit.pendant(0.9, 0.24, "SteelBlack", 2300, 3500, 126, 1.3), x, y, h, name="Pendant")
    _scatter(s, kit.pendant(0.7, 0.2, "SteelBlack", 900, 3300, 122, 1.0), -4.4, -2.4, h, name="Pendant")
    _scatter(s, kit.pendant(0.8, 0.2, "SteelBlack", 1300, 3300, 118, 1.0), 4.3, 0.15, h, name="Pendant")

    _city(s, "E", 16.0, -7.0, 17)
    s.view((-4.9, -3.4, 1.7), (1.6, 2.6, 1.3), 22)
    s.view((4.6, 2.9, 1.6), (-2.2, -0.9, 0.9), 22)
    s.probe((-w / 2, -d / 2, 0), (w / 2, d / 2, h))
    s.loop("OfficeMurmur", (-3.5, -1, 1.4), 0.55, 1.5, 12)
    s.loop("RainWindow", room.place("E", 3.75, 0.2, 1.6), 0.9, 1.2, 10)
    s.loop("AirConditioning", (0, 0, 3.2), 0.3, 2, 13)
    s.loop("CityNight", room.place("E", 3.75, -1.0, 1.6), 0.4, 1.5, 12)
    s.set(haze=0.5, reverb=0.35, exposure=-0.7, reflection=0.19)


@place
def interrogation_room(s):
    """A bare room, one lamp above the table, rain and light from the street behind the blinds."""
    w, d, h = 5.6, 4.6, 2.9
    pane = Opening("E", 1.7, 1.5, 1.35, 1.0)
    entry = Opening("S", 1.05, 0.96, 2.1)
    room = Room(s, w, d, h, "ConcreteFloor", "PlasterDark", openings=[pane, entry], dado=(1.15, "BlockGreen"), ceiling="ConcreteWall", outer="ConcreteWall", sound="FootstepConcrete")
    _window(room, pane, 2, "SteelBlack", "ConcreteWall", blinds=0.98)
    room.fill(kit.door(0.96, 2.1, "steel", "SteelGray", "Chrome", casing="SteelBlack", plate=0), entry, name="Door")
    _exit(s, room, entry, "مغادرة غرفة التحقيق")

    s.put(work.interview_table(), -0.35, 0.15, name="Table")
    s.put(work.steel_chair(), -0.35, 1.0, 0, name="SuspectChair")
    s.put(work.steel_chair(), -0.35, -0.72, 180, name="DetectiveChair")
    s.put(work.steel_chair(), 1.85, 1.75, -28, name="SpareChair")
    s.mark("suspectSeat", (-0.35, 1.0, 0.0), (0, -1, 0))
    s.mark("detectiveSeat", (-0.35, -0.72, 0.0), (0, 1, 0))
    s.mark("tableTop", (-0.35, 0.15, 0.745), (0, 1, 0))
    _scatter(s, work.recorder(), -0.83, 0.2, 0.745, 24, name="Recorder")
    _scatter(s, kit.folder_stack(2, 3), 0.1, -0.02, 0.745, 172, name="Files")
    _scatter(s, kit.trash_bin("SteelBlack", 0.14, 0.3), 2.5, -0.55, name="Bin", use=False)

    room.on(work.one_way_mirror(2.1, 1.05), "W", 2.45, 1.52, name="Mirror")
    for along in (0.75, 2.05, 3.35):
        room.on(work.foam_wall(1.2, 1.0), "N", along, 1.85, name="Acoustic")
    room.on(kit.clock(0.17, "SteelBlack"), "N", 4.55, 2.45, name="Clock")
    x, y, _ = room.place("N", 0.3, 0.3)
    _scatter(s, work.watch_camera(), x, y, h, 32, name="WatchCamera")
    room.against(kit.radiator(1.2, 0.5), "E", 1.7, name="Radiator")
    room.against(work.wall_table(), "S", 3.5, name="PhoneTable")
    x, y, _ = room.place("S", 3.5, 0.26)
    _scatter(s, kit.desk_phone(), x, y, 0.86, 180, name="Phone")
    _scatter(s, kit.folder_stack(4, 5), x - 0.42, y, 0.86, 170, name="Files")
    s.workstation("Summons", "استدعاء شخص للتحقيق", (x, y, 1.0), (1.2, 0.5, 0.5), (x, y + 0.05, 0.93))
    room.on(work.pinned("NoticeBoardPapers", 0.9, 0.62, "SteelBlack"), "S", 3.5, 1.62, name="Notices")

    _scatter(s, kit.neon(1.2, 0.72, 2, 2700, 4100, (8.0, 0.75), True, True, 2.0, cone=116), -0.35, 0.15, h, 0, name="Neon")
    # Light from the street comes in through the blinds.
    x, y, _ = room.place("E", 1.7, -2.6)
    s.lamp(Lamp((x, y + 0.3, 3.5), 14000, 2300, "Spot", (-1.0, -0.12, -0.52), size=(0.12, 0), angle=46, inner=60, range=14, haze=2.6, evening=True))

    _city(s, "E", 14.0, -3.6, 19)
    s.view((1.9, -1.75, 1.35), (-0.9, 0.95, 0.95), 26)
    s.view((-2.35, -1.8, 1.7), (0.9, 1.1, 0.95), 24)
    s.view((2.1, 1.5, 1.2), (-0.7, -0.3, 0.85), 28)
    s.probe((-w / 2, -d / 2, 0), (w / 2, d / 2, h))
    s.loop("RainWindow", room.place("E", 1.7, 0.15, 1.6), 1.0, 0.9, 9)
    s.loop("NeonHum", (-0.35, 0.15, 2.05), 0.75, 0.5, 6)
    s.loop("RoomTone", (0, 0, 1.4), 0.4, 2, 12)
    s.set(haze=0.85, reverb=0.55, exposure=-0.8, reflection=0.11)


@place
def forensics_lab(s):
    """The laboratory, with the room of the medical examiner behind glass."""
    w, d, h = 12.0, 7.8, 3.0
    panes = [Opening("N", 2.3, 2.6, 0.9, 1.9), Opening("N", 5.6, 2.6, 0.9, 1.9)]
    entry = Opening("S", 8.6, 1.05, 2.14)
    room = Room(s, w, d, h, "TileFloor", "Plaster", openings=panes + [entry], ceiling="CeilingTile", skirting=kit.skirt("PlasticGray", 0.08, 0.008), sound="FootstepTile", accents={"E": "TileWhite"}, outer="PlasterGray")
    for i, o in enumerate(panes):
        room.fill(kit.window(o.width, o.height, "SteelBlack", 3, 1, 0.22, 0.0, "MarbleDark"), o, name="HighWindow")
    room.fill(kit.door(1.05, 2.14, "steel", "SteelGray", "Chrome", plate=1), entry, name="Door")
    _exit(s, room, entry, "مغادرة المختبر")
    _scatter(s, work.ceiling_grid(w, d), 0, 0, h, name="CeilingGrid")

    # Benches along the north wall.
    for k, along in enumerate((1.05, 2.9, 4.75, 6.6)):
        room.against(work.lab_bench(1.84, 0.76, 0.9, k == 1), "N", along, name="Bench")
    for along in (1.05, 4.75):
        room.on(work.wall_shelf(1.7, 0.26), "N", along, 1.62, name="WallShelf")
        x, y, _ = room.place("N", along, 0.13)
        _scatter(s, work.reagents(13 if along < 2 else 12, 3), x - 0.72, y, 1.62, name="Reagents")
    top = 0.9
    for thing, along, off, turn in ((work.analyser(), 0.62, 0.42, 0), (work.centrifuge(), 1.6, 0.38, 4), (work.test_tubes(), 3.6, 0.3, 8), (work.microscope(), 4.35, 0.36, -6), (work.microscope(), 4.95, 0.36, 8), (work.comparison_microscope(), 6.75, 0.36, 0), (work.glassware(1), 2.05, 0.3, 0), (work.glassware(2), 5.55, 0.32, 30)):
        x, y, _ = room.place("N", along, off)
        _scatter(s, thing, x, y, top, turn, name="Instrument")
    room.against(work.fume_hood(), "W", 1.2, name="FumeHood")
    room.against(work.lab_fridge(), "W", 2.55, name="SampleFridge")
    room.against(work.lab_fridge(), "W", 3.3, name="SampleFridge")
    room.against(work.drying_cabinet(), "W", 4.15, name="DryingCabinet")

    # The island in the middle with the computer where results are read.
    s.put(work.lab_bench(2.2, 0.85, 0.9, False, knee=True), -1.9, -0.1, 180, name="Island")
    _scatter(s, kit.monitor("LabScreen"), -2.25, -0.18, top, 180 - 8, name="Monitor")
    _scatter(s, kit.monitor("DeskScreen"), -1.62, -0.18, top, 180 + 8, name="Monitor")
    _scatter(s, kit.keyboard(), -1.95, 0.14, top, 180, name="Keyboard")
    _scatter(s, work.test_tubes(), -1.0, 0.05, top, 170, name="Instrument")
    _scatter(s, kit.folder_stack(1, 4), -2.8, 0.05, top, 175, name="Files")
    s.workstation("Laboratory", "طلبات الفحص والتقارير", (-1.95, 0.0, 1.15), (1.5, 0.8, 0.7), (-1.95, 0.2, 0.92))
    s.put(work.lab_stool(), -1.75, 0.78, 20, name="LabStool")
    s.put(work.lab_stool(), -1.3, 2.3, 40, name="LabStool")
    s.put(work.lab_stool(), 0.75, 2.35, 10, name="LabStool")
    room.against(work.steel_cabinet(0.95, 0.46, 1.95, "SteelWhite"), "S", 10.3, name="Cabinet")
    room.on(work.whiteboard(1.6, 1.0), "S", 6.6, 1.55, name="Whiteboard")
    room.on(kit.clock(0.17, "Chrome"), "S", 5.25, 2.25, name="Clock")
    _scatter(s, kit.trash_bin("PlasticYellow", 0.17, 0.42), 0.2, -3.45, name="Bin", use=False)

    # Medical examiner.
    s.put(work.partition(4.7, h, None, "Aluminium", (0.0, 1.35), 4), 2.1, 1.55, 90, name="GlassWall")
    s.put(work.exam_table(), 4.05, 0.55, 0, name="ExamTable")
    _scatter(s, work.surgical_lamp(0.75, 2600), 3.63, 0.55, h, 0, name="SurgicalLamp")
    room.against(work.cold_store(3, 3), "E", 1.95, name="ColdStore")
    room.against(work.lab_bench(1.84, 0.7, 0.9, True, "SteelBrushed"), "N", 10.6, name="Bench")
    x, y, _ = room.place("N", 11.2, 0.35)
    _scatter(s, box(0.42, 0.28, 0.03, "SteelBrushed", 0.006), x, y, top, 4, name="Tray")
    room.against(work.steel_cabinet(0.95, 0.46, 1.95, "SteelWhite"), "E", 6.6, name="Cabinet")
    s.put(work.lab_stool(), 4.9, -1.5, 0, name="LabStool")

    for x, y in ((-4.4, 2.0), (-1.4, 2.0), (-4.4, -1.6), (-1.4, -1.6), (0.9, 0.2)):
        _scatter(s, kit.panel_light(1.2, 0.6, 3000, 5000, 0.4), x, y, h, 0, name="Panel")
    _scatter(s, kit.panel_light(1.2, 0.3, 1100, 5200, 0.4), 4.1, -2.3, h, 0, name="Panel")
    s.lamp(Lamp((-2.0, 0.9, 2.2), 500, 5000, "Spot", (0, -0.4, -1), size=(0.05, 0), angle=70, range=3, shadows=False, haze=0.0))

    _city(s, "N", 18.0, -4.0, 21, lamps=False)
    s.view((1.2, -3.3, 1.65), (-2.6, 1.8, 0.95), 20)
    s.view((5.2, -3.2, 1.7), (-1.0, 1.4, 1.0), 20)
    s.probe((-w / 2, -d / 2, 0), (2.1, d / 2, h))
    s.probe((2.1, -d / 2, 0), (w / 2, d / 2, h))
    s.loop("LabEquipment", (-4.6, 3.2, 1.2), 0.6, 1.0, 9)
    s.loop("FridgeHum", room.place("W", 2.9, 0.4, 0.5), 0.5, 0.7, 6)
    s.loop("AirConditioning", (0, 0, 2.9), 0.5, 2, 14)
    s.set(haze=0.12, reverb=0.5, exposure=-0.3, reflection=0.62)


@place
def prosecutor_office(s):
    """The office of the public prosecutor: dark wood, law books and distance."""
    w, d, h = 8.0, 6.4, 3.5
    panes = [Opening("N", 2.6, 1.4, 2.3, 0.65), Opening("N", 5.4, 1.4, 2.3, 0.65)]
    entry = Opening("S", 6.4, 1.05, 2.2)
    room = Room(s, w, d, h, "FloorHerringbone", "PlasterGreen", openings=panes + [entry], dado=(1.05, "WoodWalnut"), skirting=kit.skirt("WoodWalnut", 0.15), cornice=kit.crown(s=0.17), outer="PlasterWarm")
    for o in panes:
        _window(room, o, 2, "WoodPainted", "MarbleWhite", curtain="CurtainWine", rows=2)
    room.fill(kit.door(1.05, 2.2, "panel", "WoodWalnut", "Brass", plate=2), entry, name="Door")
    _exit(s, room, entry, "مغادرة مكتب النيابة")

    # The prosecutor sits before the windows and looks into the room.
    desk = s.put(kit.desk(2.1, 0.95, 0.77, "WoodWalnut", "LeatherGreen", "Brass"), 0.0, 1.25, 180, name="Desk", use=False)
    s.put(kit.office_chair("LeatherBrown", "WoodWalnut"), 0.0, 2.12, 4, name="Chair")
    (lx, ly, lz), _, _ = desk["Lamp"]
    s.put(kit.desk_lamp(), 0.62, 1.12, 180, lz, name="DeskLamp")
    _scatter(s, work.name_plate(), 0.0, 0.9, 0.77, 0, name="NamePlate")
    _scatter(s, work.scales_of_justice(), -0.72, 1.15, 0.77, 12, name="Scales")
    _scatter(s, kit.folder_stack(5, 6), 0.68, 1.5, 0.77, 8, name="Files")
    _scatter(s, kit.paper_stack(2, 2), -0.05, 1.4, 0.774, 182, name="Papers")
    _scatter(s, kit.pen_cup(), -0.4, 1.0, 0.77, name="PenCup")
    s.workstation("Prosecutor", "تقديم طلب إلى النيابة", (0.0, 1.1, 0.95), (2.1, 0.9, 0.6), (0.0, 0.85, 0.8))
    for x, turn in ((-0.62, 172), (0.62, 188)):
        s.put(kit.visitor_chair("LeatherBrown", "Brass"), x, 0.05, turn, name="Guest")

    for side, along in (("W", 1.05), ("W", 2.25), ("W", 3.45), ("W", 4.65)):
        room.against(kit.bookcase(1.16, 2.6, 0.36, "WoodWalnut", 7, (), int(along * 10), "Books"), side, along, name="Bookcase")
    s.put(kit.rug(2.8, 1.9, corner=(1, -1)), 0.0, -1.0, name="Rug", use=False)
    s.put(kit.sofa(1.9, 0.9, "LeatherBrown", "WoodWalnut", 3, ()), 3.45, -0.7, -90, name="Sofa", use=False)
    s.put(kit.side_table(0.24, 0.55), 3.5, 0.62, name="SideTable", use=False)
    s.put(kit.table_lamp("Brass"), 3.5, 0.62, 0, 0.55, name="TableLamp")
    room.on(kit.painting("PaintingHarbour", 1.3, 0.86), "E", 3.9, 1.95, name="Painting")
    room.on(kit.painting("Certificate", 0.52, 0.4, "WoodBlack", 0.04), "E", 1.6, 1.8, name="Certificate")
    room.on(kit.painting("PaintingLetters", 1.0, 0.68), "S", 3.0, 1.9, name="Painting")
    room.against(kit.sideboard(1.8, 0.86, 0.46), "S", 3.0, name="Sideboard")
    x, y, _ = room.place("S", 3.5, 0.24)
    _scatter(s, kit.vase("PorcelainBlue", 0.34), x, y, 0.86, name="Vase")
    s.put(work.flag(), 1.35, 2.75, 0, name="Flag")
    s.put(work.flag("LeatherGreen", "CushionMustard"), -1.35, 2.75, 0, name="Flag")
    s.put(kit.plant(1.6, 10, "Brass"), 3.5, 2.65, name="Plant")
    room.on(kit.clock(0.18, "Brass"), "S", 5.35, 2.45, name="Clock")
    _scatter(s, kit.chandelier(0.6, 8, 0.42, 2300), 0.0, -0.7, h, name="Chandelier", evening=True)
    for along in (0.75, 5.55):
        room.on(kit.wall_lamp(), "E", along, 2.0, name="WallLamp", evening=True)

    _city(s, "N", 26.0, -8.0, 23)
    s.view((-2.4, -2.7, 1.65), (0.6, 1.6, 1.0), 24)
    s.view((3.2, -2.6, 1.6), (-0.8, 1.5, 1.0), 24)
    s.probe((-w / 2, -d / 2, 0), (w / 2, d / 2, h))
    s.loop("RainWindow", room.place("N", 4.0, 0.2, 1.8), 0.7, 1.2, 10)
    s.loop("RoomTone", (0, 0, 1.6), 0.35, 2, 14)
    s.set(haze=0.4, reverb=0.32, exposure=-0.5, reflection=0.22)


def build(kind):
    stage = Stage(kind, kind in SEARCHABLE)
    BUILDERS[kind](stage)
    return stage
