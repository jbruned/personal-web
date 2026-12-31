"""
Lighter versions of the pictures of the projects.

A picture of a project is referenced by its original ("/assets/portfolio/cv.jpeg"). From each original the build makes,
next to it, two WebP files:
- "thumb": for the cards of the grid;
- "view": sharper and bigger, for the project window and its zoom.
The name of the file has a hash of the original and of the settings (<name>.<hash>.<variant>.webp), so an original
that does not change keeps its URL (and what the visitors have in their cache), and one that changes gets a new one.
The generated files are not in the repository (.gitignore) and the originals are not published (publish.py).
"""
import io
import os
from hashlib import sha1

from PIL import Image, ImageOps

from common import ASSETS_DIR_NAME, VERBOSE_INFO, VERBOSE_WARNING, log

PROCESSED_DIRS = [ASSETS_DIR_NAME + "/portfolio"]   # the folders with pictures that get versions (with "/")
# Most originals are JPEGs already, so a WebP made from them adds a second round of artifacts: the quality is high
VARIANTS = {
    "thumb": {"width": 800, "quality": 90},    # a card is at most about 380 px wide: 800 is sharp on a 2x screen
    "view": {"width": 2400, "quality": 90},
}
LOSSLESS_TOLERANCE = 1.5   # a PNG (a screenshot, flat colours) is kept lossless if that is not much bigger than lossy
VERSION = "4"   # change it to make all the versions again (a new way to make them)
GENERATED_SUFFIXES = tuple(f".{variant}.webp" for variant in VARIANTS)


def is_generated(file: str) -> bool:
    return file.endswith(GENERATED_SUFFIXES)


def is_original(path: str) -> bool:
    """A file of a folder with versions that is not one of them (the originals are not published)"""
    folder, name = os.path.split(os.path.normpath(path).replace(os.sep, "/"))
    return folder in PROCESSED_DIRS and not is_generated(name)


def is_version(path: str) -> bool:
    """A generated file of a folder with versions"""
    folder, name = os.path.split(os.path.normpath(path).replace(os.sep, "/"))
    return folder in PROCESSED_DIRS and is_generated(name)


def _digest(source: str, variant: str) -> str:
    settings = VARIANTS[variant]
    with open(source, "rb") as f:
        content = f.read()
    return sha1(content + f"{VERSION}:{variant}:{settings['width']}:{settings['quality']}".encode()).hexdigest()[:10]


def _make(source: str, target: str, variant: str):
    settings = VARIANTS[variant]
    with Image.open(source) as image:
        image = ImageOps.exif_transpose(image)
        if image.mode not in ("RGB", "RGBA"):
            image = image.convert("RGBA" if "transparency" in image.info or image.mode in ("P", "LA") else "RGB")
        if image.width > settings["width"]:
            image = image.resize((settings["width"], round(image.height * settings["width"] / image.width)), Image.LANCZOS)
        encoded = io.BytesIO()
        image.save(encoded, "WEBP", quality=settings["quality"], method=6)
        if source.lower().endswith(".png"):
            lossless = io.BytesIO()
            image.save(lossless, "WEBP", lossless=True, method=6)
            if lossless.tell() <= encoded.tell() * LOSSLESS_TOLERANCE:
                encoded = lossless
    with open(target, "wb") as f:
        f.write(encoded.getvalue())


def version_url(url: str, variant: str, base_path: str, used: set) -> str:
    """
    The URL of the version of a picture (url: "/assets/<folder>/<name>.<ext>", a picture in a folder of PROCESSED_DIRS).
    It is made if it does not exist yet. If it is not there (or in another folder) the URL is returned as it is.
    `used` gets the generated file, so that the ones that are not used any more can be removed (remove_unused).
    """
    folder, name = os.path.split(url.lstrip("/"))
    if folder not in PROCESSED_DIRS:
        return url
    source = os.path.join(base_path, *folder.split("/"), name)
    if not os.path.isfile(source):
        log(f"No picture at {source} for {url}: used as it is", VERBOSE_WARNING)
        return url
    file_name = f"{os.path.splitext(name)[0]}.{_digest(source, variant)}.{variant}.webp"
    target = os.path.join(base_path, *folder.split("/"), file_name)
    used.add(os.path.abspath(target))
    if not os.path.exists(target):
        _make(source, target, variant)
        log(f"Made {file_name} ({os.path.getsize(target) // 1024} KB)", VERBOSE_INFO)
    return f"/{folder}/{file_name}"


def remove_unused(base_path: str, used: set):
    """Removes the versions that were made before and that no project uses now"""
    for folder in PROCESSED_DIRS:
        folder = os.path.join(base_path, *folder.split("/"))
        for file in os.listdir(folder) if os.path.isdir(folder) else []:
            path = os.path.abspath(os.path.join(folder, file))
            if is_generated(file) and path not in used:
                os.remove(path)
                log(f"Removed {file} (not used)", VERBOSE_INFO)
