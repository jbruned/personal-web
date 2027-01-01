"""
Translates the pages at build time. The HTML has the texts in English, in the elements with data-string="<name>", and
strings.js has the Spanish ones: the same that the browser does when the language is switched, without running JS
"""
import re
from ast import literal_eval
from html.parser import HTMLParser

VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
JS_TOKENS = re.compile(r"""(?P<string>"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(?P<skip>\s+|//[^\n]*|/\*.*?\*/)"""
                       r"""|(?P<name>\w+)|(?P<sign>.)""", re.S)

def read_strings(js: str, start: str) -> dict:
    """
    Read the strings of an object of a JS file: { name: "text", other: 'a' + "b", ... }
    - js: content of the file
    - start: the code that goes right before the first string of the object
    """
    assert js.count(start) == 1, f"'{start}' is not in the strings file (or more than once)"
    strings, name, expected = {}, None, "name"
    for token in JS_TOKENS.finditer(js, js.index(start) + len(start)):
        kind, value = token.lastgroup, token.group()
        if kind == "skip":
            continue
        if expected in ("name", "sign") and value == "}":
            return strings
        if expected == "name" and kind == "name":
            name, expected = value, ":"
            strings[name] = ""
        elif expected == ":" and value == ":":
            expected = "string"
        elif expected == "string" and kind == "string":
            strings[name] += literal_eval(value)
            expected = "sign"
        elif expected == "sign" and value in "+,":
            expected = "string" if value == "+" else "name"
        else:
            raise ValueError(f"Only plain texts can be translated: unexpected {value} in '{name}'")
    raise ValueError(f"The strings after '{start}' have no end")

class _Finder(HTMLParser):
    """Finds where the content of each element with data-string starts and ends"""
    def __init__(self, html: str):
        super().__init__(convert_charrefs=False)
        self.lines = [0] + [m.end() for m in re.finditer("\n", html)]
        self.open, self.found = [], []
        self.feed(html)
        self.close()

    def position(self) -> int:
        line, column = self.getpos()
        return self.lines[line - 1] + column

    def handle_starttag(self, tag, attrs):
        if tag not in VOID_TAGS:
            self.open.append((tag, dict(attrs).get("data-string"), self.position() + len(self.get_starttag_text())))

    def handle_startendtag(self, tag, attrs):   # <br/>: nothing inside
        pass

    def handle_endtag(self, tag):
        if tag not in (name for name, *_ in self.open):     # closes nothing: browsers ignore it too
            return
        while self.open:
            name, string, start = self.open.pop()
            if name == tag:
                if string:
                    self.found.append((start, self.position(), string))
                return

def page_strings(html: str) -> dict:
    """
    The texts that a page has, by the name of the string
    """
    return {name: html[start:end] for start, end, name in _Finder(html).found}

def translate_page(html: str, strings: dict) -> str:
    """
    Put the strings in a page. The ones that are not in the dictionary stay as they are
    """
    out, position = [], 0
    for start, end, name in sorted(_Finder(html).found):
        if name in strings and start >= position:
            out += [html[position:start], strings[name]]
            position = end
    return "".join(out) + html[position:]

def translate_data(data, strings: dict):
    """
    The same for the texts that go into the template ({"string_id": "...", "static_value": "..."}), for its attributes
    """
    if isinstance(data, list):
        return [translate_data(item, strings) for item in data]
    if not isinstance(data, dict):
        return data
    if "string_id" in data:
        return {**data, "static_value": strings.get(data["string_id"], data["static_value"])}
    return {key: translate_data(value, strings) for key, value in data.items()}
