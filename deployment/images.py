"""
Lighter versions of the pictures of the projects, the blog posts and the header.

A picture is referenced by its original ("/assets/portfolio/cv.jpeg"). From each original the build makes, next to it, up
to two WebP files:
- "thumb": for the cards of the grids;
- "view": sharper and bigger, for the project window, the posts, the full-screen viewer and the header.
The name of the file has a hash of the original and of the settings (<name>.<hash>.<variant>.webp), so an original
that does not change keeps its URL (and what the visitors have in their cache), and one that changes gets a new one.
The generated files are not in the repository (.gitignore) and the originals are not published (publish.py).
"""
import io
import os
from hashlib import sha1

from PIL import Image, ImageOps

from common import ASSETS_DIR_NAME, VERBOSE_INFO, VERBOSE_WARNING, log

# The folders with pictures that get versions (with "/"), and the single pictures of other folders
PROCESSED_DIRS = [ASSETS_DIR_NAME + "/portfolio", ASSETS_DIR_NAME + "/blog"]
HEADER_PICTURE = ASSETS_DIR_NAME + "/img/bg.jpg"
PORTRAIT = ASSETS_DIR_NAME + "/img/jbruned_leaning.webp"
PROCESSED_FILES = [HEADER_PICTURE, PORTRAIT]
PUBLISHED_ORIGINALS = [PORTRAIT]    # used as they are too
VERSION_DIRS = PROCESSED_DIRS + [os.path.dirname(file) for file in PROCESSED_FILES]
PICTURE_EXTENSIONS = (".png", ".jpg", ".jpeg", ".webp")   # (the blog folder has other things, such as a PDF)
# Most originals are JPEGs already, so a WebP made from them adds a second round of artifacts: the quality is high
VARIANTS = {
    "thumb": {"width": 800, "quality": 90},    # a card is at most about 380 px wide: 800 is sharp on a 2x screen
    "view": {"width": 2400, "quality": 90},
    "phone": {"width": 800, "quality": 88},     # the portrait on phones
    "phone_header": {"width": 1324, "quality": 85, "crop": 1324},    # the centre of the header picture (see style.css)
}
LOSSLESS_TOLERANCE = 1.5   # a PNG (a screenshot, flat colours) is kept lossless if that is not much bigger than lossy
VERSION = "4"   # change it to make all the versions again (a new way to make them)
GENERATED_SUFFIXES = tuple(f".{variant}.webp" for variant in VARIANTS)


def is_generated(file: str) -> bool:
    return file.endswith(GENERATED_SUFFIXES)


def is_original(path: str) -> bool:
    """A picture that is only there to make its versions: it is not published"""
    return has_versions(path) and os.path.normpath(path).replace(os.sep, "/") not in PUBLISHED_ORIGINALS


def has_versions(path: str) -> bool:
    """A picture from which versions are made (and not one of them)"""
    path = os.path.normpath(path).replace(os.sep, "/")
    return path in PROCESSED_FILES or (
        os.path.dirname(path) in PROCESSED_DIRS and path.lower().endswith(PICTURE_EXTENSIONS) and not is_generated(path)
    )


def is_version(path: str) -> bool:
    """A generated file of a folder with versions"""
    folder, name = os.path.split(os.path.normpath(path).replace(os.sep, "/"))
    return folder in VERSION_DIRS and is_generated(name)


def _digest(source: str, variant: str) -> str:
    settings = VARIANTS[variant]
    with open(source, "rb") as f:
        content = f.read()
    crop = f":{settings['crop']}" if "crop" in settings else ""
    return sha1(content + f"{VERSION}:{variant}:{settings['width']}:{settings['quality']}{crop}".encode()).hexdigest()[:10]


def _make(source: str, target: str, variant: str):
    settings = VARIANTS[variant]
    with Image.open(source) as image:
        image = ImageOps.exif_transpose(image)
        if image.mode not in ("RGB", "RGBA"):
            image = image.convert("RGBA" if "transparency" in image.info or image.mode in ("P", "LA") else "RGB")
        if image.width > settings.get("crop", image.width):     # the sides out
            left = (image.width - settings["crop"]) // 2
            image = image.crop((left, 0, left + settings["crop"], image.height))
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
    The URL of the version of a picture (url: "/assets/<folder>/<name>.<ext>", see has_versions).
    It is made if it does not exist yet. If it is not there (or it has no versions) the URL is returned as it is.
    `used` gets the generated file, so that the ones that are not used any more can be removed (remove_unused).
    """
    folder, name = os.path.split(url.lstrip("/"))
    if not has_versions(url.lstrip("/")):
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
    """Removes the versions that were made before and that nothing uses now"""
    for folder in VERSION_DIRS:
        folder = os.path.join(base_path, *folder.split("/"))
        for file in os.listdir(folder) if os.path.isdir(folder) else []:
            path = os.path.abspath(os.path.join(folder, file))
            if is_generated(file) and path not in used:
                os.remove(path)
                log(f"Removed {file} (not used)", VERBOSE_INFO)
