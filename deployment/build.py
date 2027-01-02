import json
import os
import re
from sys import argv
from time import sleep
from typing import Tuple
from jinja2 import Environment
from markdown import markdown
from rcssmin import cssmin
from rjsmin import jsmin
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

import images
import translate
from common import abort, file_hash, log, INDEX_URL, INDEX_ES_URL, BLOG_URL, SITEMAP_URL, STRINGS_URL, \
    PROJECTS_FILE_NAME, POSTS_DIR_NAME, TEMPLATES_DIR_NAME, ASSETS_DIR_NAME, DEFAULT_BASE_PATH, \
    SCRIPT_URL, STYLE_URL, SKILLS_FILE_NAME, VERBOSE_INFO, VERBOSE_WARNING, set_log_level

JINJA_ENV = Environment(
    loader=Environment().from_string(""),
    trim_blocks=True,
    lstrip_blocks=True
)
def Template(path: str):
    return JINJA_ENV.from_string(path)

def minify(content: str, minifier: callable) -> str:
    """
    Takes the comments and the spaces out of the generated CSS and JS. The names stay, so it can still be read in the
    browser. Not in live mode, where the code is as it was written
    """
    return content if "--live" in argv else minifier(content)

def build_blog_post(template: str, content: str, asset_hashes: callable, picture: callable):
    """
    Build a blog post from a template and content
    - template: post template (in HTML with Jinja2)
    - content: content of the blog post (in Markdown)
    - asset_hashes: callable to compute the function to compute the dictionary of hashes for the assets
    - picture: callable (url, variant) to get the lighter version of a picture (see images.py)
    """
    # Get the metadata from the markdown comment
    metadata, content = extract_metadata(content)
    metadata = process_metadata(metadata)
    if metadata.get("thumbnail"):
        metadata["thumbnail"] = picture(metadata["thumbnail"], "thumb")
    metadata["content"] = parse_content(content, picture)
    # Return the rendered template
    return Template(template).render(
        post=metadata,
        hashes=asset_hashes(),
        header_pictures=header_pictures(picture)
    ), metadata

def extract_metadata(content: str) -> Tuple[dict, str]:
    """
    Get the metadata from the markdown comment
    """
    metadata = {}
    if not content.startswith("<!--"):
        return metadata, content
    comment = content.split("-->", maxsplit=1)[0][4:].strip()
    for line in comment.split("\n"):
        if ":" not in line:
            continue
        key, value = line.split(":", maxsplit=1)
        metadata[key.strip().lower()] = value.strip()
    content = content.split("-->", maxsplit=1)[1].strip()

    public = metadata["public"] if "public" in metadata else "true"
    metadata["public"] = public.lower() in ["true", "yes", "1"]
    # Posts are hidden from search engines unless they say "index: true"
    metadata["index"] = metadata.get("index", "false").lower() in ["true", "yes", "1"]

    # Get the thumbnail from the first image, if any
    if "thumbnail" not in metadata:
        images = find_image_urls(content)
        if len(images) > 0:
            metadata["thumbnail"] = images[0]
        
    # Filter empty lines at the beginning or the end
    while content.startswith("\n") or content.startswith(" "):
        content = content[1:]
    while content.endswith("\n") or content.endswith(" "):
        content = content[:-1]
    return metadata, content

def parse_content(content: str, picture: callable) -> str:
    """
    Parse the Markdown content to HTML. The pictures are replaced by their lighter versions
    """
    # Convert the content from Markdown to HTML
    content = markdown(content)
    # Add target blank to all links so that they open in a new tab
    # TODO: only do this for external links
    content = re.sub(r"<a([^>]+)>", r'<a\1 target="_blank">', content)
    # If there is any h1, increase all the heading levels by one
    if "<h1>" in content:
        for i in range(6, 0, -1):
            content = content.replace(f"<h{i}>", f"<h{i+1}>")
            content = content.replace(f"</h{i}>", f"</h{i+1}>")
    content = re.sub(r'(<img[^>]+src=")([^"]+)', lambda m: m[1] + picture(m[2], "view"), content)
    # Replace all iframes tags' src with data-lazy-src
    content = re.sub(r'<iframe([^>]+)src=\\?"([^\\]+)\\?"([^>]+)>', r'<iframe\1data-lazy-src="\2"\3>', content)
    # Replace all img tags' src with data-lazy-src
    content = re.sub(r'<img([^>]+)src=\\?"([^\\]+)\\?"([^>]+)>', r'<img\1data-lazy-src="\2"\3>', content)
    return content

def find_image_urls(content: str) -> list:
    """
    Find all image URLs in the content
    """
    youtube_urls = find_youtube_urls(content)
    youtube_thumbnails = [get_youtube_thumbnail(url) for url in youtube_urls]
    return [
        url[0] if url[0] else url[1].replace(")", "") for url in
        re.findall(r'<img[^>]*src="([^"]+)"[^>]*>|!\[[^\]]*\]\(([^"\)\s]+)[^)]*\)', content)
    ] + youtube_thumbnails

def find_youtube_urls(content: str) -> list:
    """
    Find all iframe URLs in the content that are YouTube videos
    """
    return [
        url for url in
        re.findall(r'<iframe[^>]*src="([^"]+)"[^>]*>', content)
        if "youtube" in url
    ]

def get_youtube_thumbnail(youtube_url: str) -> str:
    """
    Get the thumbnail of a YouTube video
    """
    youtube_id = youtube_url.split("/")
    if len(youtube_id) < 2:
        youtube_id = youtube_id[0].split("=")
    if len(youtube_id) < 2:
        return None
    youtube_id = youtube_id[-1]
    return f"https://img.youtube.com/vi/{youtube_id}/maxresdefault.jpg"


def urlify(title: str) -> str:
    """
    Convert a title to a URL
    Replaces any spaces and non-alphanumeric characters with a dash
    """
    return re.sub(r"\s+", "-",
        re.sub(r"[^a-z0-9]", " ", title.lower()).strip()
    )

def idify(title_or_url: str) -> str:
    """
    Convert a title or URL to an ID
    Replaces any spaces and non-alphanumeric characters with an underscore
    """
    return urlify(title_or_url).replace("-", "_")

def process_metadata(metadata: dict) -> dict:
    """
    Process the metadata
    """
    assert "title" in metadata, "The title is required"
    if "url" not in metadata:
        metadata["url"] = urlify(metadata["title"])
    if "tag" in metadata:
        metadata["tag"] = process_tag(metadata["tag"])
    return metadata

def process_tag(tag: str) -> dict:
    """
    Process a tag
    """
    return {
        "name": tag,
        "id": idify(tag),
        "url": urlify(tag)
    }

def build_blog_posts(template_path: str, content_path: str, output_path: str, asset_hashes: callable, picture: callable):
    """
    Build all blog posts from a template and content
    - template: path to the template (HTML with Jinja2)
    - content: path to the Markdown files
    - output_path: route to the build folder
    - asset_hashes: callable to compute the dictionary of hashes for the assets
    - picture: callable (url, variant) to get the lighter version of a picture (see images.py)
    """
    if not os.path.exists(content_path) or not os.path.isdir(content_path):
        abort("The content path doesn't exist or isn't a directory")
    if not os.path.exists(template_path) or not os.path.isfile(template_path):
        abort("The template path doesn't exist or isn't a file")
    if not os.path.exists(output_path) or not os.path.isdir(output_path):
        os.mkdir(output_path)
    template = open(template_path, "r").read()
    posts = []
    for filename in os.listdir(content_path):
        if not filename.endswith(".md"):
            log(f"Skipping {filename} (not a Markdown file)")
            continue
        with open(os.path.join(content_path, filename), "r") as f:
            content = f.read()
        rendered, metadata = build_blog_post(template, content, asset_hashes, picture)
        if "public" not in metadata or metadata["public"]:
            posts.append(metadata)
            with open(os.path.join(output_path, f"{metadata['url']}.html"), "w") as f:
                f.write(rendered)
            log(f"Built {metadata['url']}")
        else:
            log(f"Skipped {metadata['url']} (set as not public)")
    return posts

def date_as_int(date: str) -> str:
    """
    Parse a date in DD_MM_YYYY format to an integer YYYYMMDD
    """
    for i in ["-", "/", " ", "_", "."]:
        date = date.replace(i, "-")
    date = date.split("-")
    is_reversed = len(date[0]) == 4
    if not is_reversed:
        date = date[::-1]
    return int("".join(date))
    # print(f"{date}: {sum([int(x) * 10 ** i for i, x in enumerate(date)])}")
    # return sum([int(x) * 10 ** i for i, x in enumerate(date.split("-"))])

def reverse_date(date: str, separator: str = "-") -> str:
    """
    Parse a date in DD/MM/YYYY format to YYYY-MM-DD
    """
    for i in ["-", "/", " ", "_", "."]:
        date = date.replace(i, "")
    # If the date is already in YYYY_MM_DD format, return it
    if len(date) == 10 and date[4] == "_" and date[7] == "_":
        return date
    return date[4:] + separator + date[2:4] + separator + date[:2]

def build_blog_index(
    index_template_path: str,
    sitemap_template_path: str,
    posts: list,
    index_file: str,
    sitemap_file: str,
    asset_hashes: callable,
    picture: callable
):
    """
    Build the blog index from a template and content
    - index_template_path: path to the template (HTML with Jinja2)
    - sitemap_template_path: path to the sitemap template (XML with Jinja2)
    - posts: list of posts (as returned by build_blog_posts)
    - index_file: path to the output index file
    - sitemap_file: path to the output sitemap file
    - asset_hashes: callable to compute the dictionary of hashes for the assets
    - picture: callable (url, variant) to get the lighter version of a picture (see images.py)
    """
    if not os.path.exists(index_template_path) or not os.path.isfile(index_template_path):
        abort("The template path doesn't exist or isn't a file")
    if len(posts) == 0:
        log("[Warning] No posts found", VERBOSE_WARNING, header=True)
    # Aggregate the tags
    tags = {}
    for post in posts:
        if "tag" not in post:
            continue
        tag = post["tag"]
        if tag["id"] not in tags:
            tags[tag["id"]] = tag
    if len(tags) == 0:
        log("[Warning] No tags found", VERBOSE_WARNING, header=True)
    posts = sorted(posts, key=lambda p: date_as_int(p["date"]), reverse=True)
    # Build the index
    template = open(index_template_path, "r").read()
    with open(index_file, "w") as f:
        f.write(Template(template).render(
            posts=posts,
            tags=list(tags.values()),
            default_thumbnail=header_pictures(picture)["full"],
            header_pictures=header_pictures(picture),
            hashes=asset_hashes()
        ))
    log("Built index")
    # Change the date format to YYYY-MM-DD
    for post in posts:
        post["date"] = reverse_date(post["date"])
    # Build the sitemap
    template = open(sitemap_template_path, "r").read()
    with open(sitemap_file, "w") as f:
        f.write(Template(template).render(posts=[post for post in posts if post["index"]]))
    

DEFAULT_LANG = "en" # Lowercase!

def process_project(project: dict, picture: callable) -> dict:
    """
    Process a project's metadata. The pictures are replaced by their lighter versions (see images.py)
    """
    if "show" in project and not project["show"]:
        log(f"Skipping project {project['id']} (set as not shown)", VERBOSE_WARNING)
        return None
    if "id" not in project:
        log("Skipping project (no ID)", VERBOSE_WARNING)
        return None
    for required_attr in ["cat_id", "media", "strings"]:
        if required_attr not in project or project[required_attr] is None:
            log(f"Skipping project {project['id']} (no {required_attr})", VERBOSE_WARNING)
            return None
    if "thumbnail" not in project:
        if "youtube" in project["media"]:
            project["thumbnail"] = get_youtube_thumbnail(project["media"])
        else:
            project["thumbnail"] = project["media"]
    project["is_media_iframe"] = "youtube" in project["media"]
    project["thumbnail"] = picture(project["thumbnail"], "thumb")
    if not project["is_media_iframe"]:
        project["media"] = picture(project["media"], "view")
    project["media"] = project["media"].replace("youtube.com/embed", "youtube-nocookie.com/embed")
    # The default language goes first: what it does not have is taken from the next one
    langs = sorted(project["strings"], key=lambda lang: lang.lower() != DEFAULT_LANG)
    strings = {
        key: {} for key in project["strings"]
    }
    for lang in langs:
        for attr in ["title", "html", "category", "btn_text"]:
            if attr in project["strings"][lang]:
                string_id = project["id"] + "_" + attr
                strings[lang][string_id] = project["strings"][lang][attr]
                if attr not in project:
                    project[attr] = {
                        "string_id": string_id,
                        "static_value": project["strings"][lang][attr]
                    }
    for required_attr in ["title", "html"]:
        if required_attr not in project:
            log(f"Skipping project {project['id']} (no {required_attr} string in any language)", VERBOSE_WARNING)
            return None
    project["strings"] = strings
    return project

def get_static_string(string: dict, name: str) -> dict:
    """
    Get the static dict from a JSON object with format {"lang": "value"}
    Returns a dict with format {"string_id": "...", "static_value": "..."}
    """
    string = {
        lang.lower(): value for lang, value in string.items()
    }
    static_value = string.get(DEFAULT_LANG) or next(iter(string.values()), None)
    if static_value is None:
        abort(f"String {name} has no value in any language")
    return {
        "string_id": idify(name),
        "static_value": static_value
    }
    

def header_pictures(picture: callable) -> dict:
    """
    The URLs of the picture of the header: whole, and the part of it that phones show
    """
    url = f"/{images.HEADER_PICTURE}"
    return {"full": picture(url, "view"), "phone": picture(url, "phone_header")}

def build_index(index_template: str, index_file: str, index_es_file: str, asset_hashes: callable, picture: callable,
                projects_json: str, skills_json: str,
                strings_template: str, strings_file: str,
                script_template: str, script_file: str,
                style_template: str, style_file: str,
                blog_templates: list):
    """
    Build the home page from a template, in English (as it is written) and in Spanish
    - index_template: path to the template (HTML with Jinja2)
    - index_file: path to the output index file, in English
    - index_es_file: path to the output index file in Spanish
    - asset_hashes: callable to compute the dictionary of hashes
    - picture: callable (url, variant) to get the lighter version of a picture (see images.py)
    - projects_json: path to the projects JSON file
    - skills_json: path to the skills JSON file
    - strings_template: path to the file with the texts that are not in the templates
    - strings_file: path to the output strings file
    - script_template: path to the script template (JS with Jinja2)
    - script_file: path to the output script file
    - style_template: path to the style template (CSS with Jinja2)
    - style_file: path to the output style file
    - blog_templates: paths to the templates of the blog, to check that their texts are translated
    """
    for required_file in [index_template, projects_json, skills_json, strings_template]:
        if not os.path.exists(index_template) or not os.path.isfile(index_template):
            abort(f"{required_file} path doesn't exist or isn't a file")
    # Read the projects
    with open(projects_json, "r") as f:
        projects = json.loads(f.read())
    projects = [process_project(project, picture) for project in projects]
    projects = [project for project in projects if project is not None]
    string_translations = {}
    for project in projects:
        for lang in project["strings"]:
            # Add the string translations to the global dictionary
            if lang not in string_translations:
                string_translations[lang] = {}
            string_translations[lang].update(project["strings"][lang])
        del project["strings"]
    # Read the skills
    with open(skills_json, "r") as f:
        skills = json.loads(f.read())
    sect_id = 0
    skill_id = 0
    for section in skills:
        sect_id += 1
        static_string = get_static_string(section["title"], f"skills_{sect_id}")
        for lang, value in section["title"].items():
            string_translations[lang][static_string["string_id"]] = value
        section["title"] = static_string
        for skill in section["skills"]:
            skill_id += 1
            static_string = get_static_string(skill["name"], f"skill_{skill_id}")
            for lang, value in skill["name"].items():
                string_translations[lang][static_string["string_id"]] = value
            skill["name"] = static_string
            if "level" in skill and skill["level"] is not None:
                static_string = get_static_string(skill["level"], f"skill_{skill_id}_level")
                for lang, value in skill["level"].items():
                    string_translations[lang][static_string["string_id"]] = value
                skill["level"] = static_string
    strings_js = open(strings_template, "r").read()
    generated = {lang.lower(): strings for lang, strings in string_translations.items()}
    script_strings = {lang: translate.read_strings(strings_js, f"const SCRIPT_{lang.upper()} = {{") for lang in ["en", "es"]}
    strings_es = {**generated["es"], **translate.read_strings(strings_js, "const ES = {"), **script_strings["es"]}
    index_template = open(index_template, "r").read()
    def index(lang: str) -> str:
        strings = strings_es if lang == "es" else {}
        return translate.translate_page(Template(index_template).render(
            lang=lang,
            description=script_strings[lang]["description"],
            projects=translate.translate_data(projects, strings),
            skills=translate.translate_data(skills, strings),
            hashes=asset_hashes(),
            header_pictures=header_pictures(picture),
            portrait_phone=picture(f"/{images.PORTRAIT}", "phone")
        ), strings)
    page_strings = translate.page_strings(index("en"))
    for html in [open(template, "r").read() for template in blog_templates]:
        page_strings.update(translate.page_strings(html))
    missing = [name for name in page_strings if name not in strings_es and "{{" not in name]
    if missing:
        log(f"[Warning] Texts without Spanish (they stay in English): {', '.join(missing)}", VERBOSE_WARNING, header=True)
    # Build the strings file: all the Spanish, and of the English only what is not in the pages
    # (and role_short, whose size is measured in both languages)
    script_strings["en"]["role_short"] = page_strings["role_short"]
    with open(strings_file, "w") as f:
        f.write("".join(f"export const {name} = {json.dumps(strings, ensure_ascii=False, separators=(',', ':'))};\n"
                        for name, strings in (("ES", strings_es), ("EN", script_strings["en"]))))
    # Build the script and style files (update imports' hashes)
    script_template = open(script_template, "r").read()
    with open(script_file, "w") as f:
        f.write(minify(Template(script_template).render(hashes=asset_hashes()), jsmin))
    style_template = open(style_template, "r").read()
    with open(style_file, "w") as f:
        f.write(minify(Template(style_template).render(
            header_pictures=header_pictures(picture)
        ), cssmin))
    # Build the index files
    for lang, file in (("en", index_file), ("es", index_es_file)):
        with open(file, "w") as f:
            f.write(index(lang))
    log("Built index")

def build(BASE_PATH: str):
    """
    Run the build process
    """
    # Local directories
    POSTS_FOLDER = os.path.join(BASE_PATH, "posts")
    TEMPLATES_FOLDER = os.path.join(BASE_PATH, "templates")
    OUTPUT_FOLDER = os.path.join(BASE_PATH)
    ASSETS_PATH = os.path.join(BASE_PATH, "assets")
    # Local template filenames
    POST_TEMPLATE = "post.html"
    BLOG_TEMPLATE = "blog.html"
    SITEMAP_TEMPLATE = "sitemap.xml"
    INDEX_TEMPLATE = "index.html"
    STRINGS_TEMPLATE = "strings.js"
    SCRIPT_TEMPLATE = "script.js"
    STYLE_TEMPLATE = "style.css"
    # Local assets filenames and hashes
    asset_paths = {
        'icon': os.path.join(ASSETS_PATH, 'img', 'favicon.ico'),
        'style': os.path.join(ASSETS_PATH, 'style.css'),
        'script': os.path.join(ASSETS_PATH, 'script.js'),
        'strings': os.path.join(ASSETS_PATH, 'strings.js'),
        'icons_font': os.path.join(ASSETS_PATH, 'fonts', 'jbruned-icons.css'),
        'print_css': os.path.join(ASSETS_PATH, 'print.css')
    }
    def asset_hashes():
        return {
            name: file_hash(path)
            for name, path in asset_paths.items()
            if os.path.exists(path)
        }
    used_pictures = set()
    def picture(url: str, variant: str) -> str:
        return images.version_url(url, variant, BASE_PATH, used_pictures)
    # Build
    log("Building index...", header=True)
    build_index(
        os.path.join(TEMPLATES_FOLDER, INDEX_TEMPLATE),
        os.path.join(OUTPUT_FOLDER, INDEX_URL),
        os.path.join(OUTPUT_FOLDER, INDEX_ES_URL),
        asset_hashes,
        picture,
        os.path.join(BASE_PATH, PROJECTS_FILE_NAME),
        os.path.join(BASE_PATH, SKILLS_FILE_NAME),
        os.path.join(TEMPLATES_FOLDER, STRINGS_TEMPLATE),
        os.path.join(OUTPUT_FOLDER, STRINGS_URL),
        os.path.join(TEMPLATES_FOLDER, SCRIPT_TEMPLATE),
        os.path.join(OUTPUT_FOLDER, SCRIPT_URL),
        os.path.join(TEMPLATES_FOLDER, STYLE_TEMPLATE),
        os.path.join(OUTPUT_FOLDER, STYLE_URL),
        [os.path.join(TEMPLATES_FOLDER, BLOG_TEMPLATE), os.path.join(TEMPLATES_FOLDER, POST_TEMPLATE)]
    )
    log("Building blog posts...", header=True)
    posts = build_blog_posts(
        os.path.join(TEMPLATES_FOLDER, POST_TEMPLATE),
        POSTS_FOLDER,
        os.path.join(OUTPUT_FOLDER, BLOG_URL),
        asset_hashes,
        picture
    )
    log("Building blog index...", header=True)
    build_blog_index(
        os.path.join(TEMPLATES_FOLDER, BLOG_TEMPLATE),
        os.path.join(TEMPLATES_FOLDER, SITEMAP_TEMPLATE),
        posts,
        os.path.join(OUTPUT_FOLDER, f"{BLOG_URL}.html"),
        os.path.join(OUTPUT_FOLDER, SITEMAP_URL),
        asset_hashes,
        picture
    )
    images.remove_unused(BASE_PATH, used_pictures)
    log("Done!", header=True)

if __name__ == "__main__":
    build(argv[1] if len(argv) > 1 and argv[1] != "--live" else DEFAULT_BASE_PATH)
    if "--live" in argv:
        # Live mode (watch for changes and rebuild)
        class MyHandler(FileSystemEventHandler):
            def on_modified(self, event):
                if event.is_directory:
                    return
                if STRINGS_URL in event.src_path or SCRIPT_URL in event.src_path or STYLE_URL in event.src_path:
                    return
                log(f'\n=> REBUILDING ({event.event_type} {event.src_path})', header=True, verbose=VERBOSE_INFO)
                build(DEFAULT_BASE_PATH)
        observer = Observer()
        for dir in [POSTS_DIR_NAME, TEMPLATES_DIR_NAME, ASSETS_DIR_NAME, PROJECTS_FILE_NAME, SKILLS_FILE_NAME]:
            path = os.path.join(DEFAULT_BASE_PATH, dir)
            observer.schedule(
                MyHandler(),
                path,
                recursive=True
            )
        log("Watching for changes...", header=True)
        set_log_level(VERBOSE_WARNING)
        observer.start()
        try:
            while True:
                sleep(1)
        except KeyboardInterrupt:
            observer.stop()
        observer.join()
