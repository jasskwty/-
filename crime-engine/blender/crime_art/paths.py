"""Where the results go. Everything lands inside the Unity project, next to the code that uses it."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / "unity" / "Assets" / "CrimeEngine" / "Art"
TEXTURES = ART / "Textures"
SPRITES = ROOT / "unity" / "Assets" / "CrimeEngine" / "UI" / "Sprites"
FONTS = ROOT / "unity" / "Assets" / "CrimeEngine" / "UI" / "Fonts"
PREVIEWS = ROOT / "blender" / "previews"


def folder(*parts):
    """A folder inside the art folder, created when missing."""
    path = ART.joinpath(*parts)
    path.mkdir(parents=True, exist_ok=True)
    return path
