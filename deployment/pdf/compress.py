"""
Makes a CV lighter. Chrome stores the pictures of a PDF without loss, which is most of the size of the file: here they are
replaced by JPEGs of the same resolution. The rest of the PDF (text, links, layout) is not touched.
Usage: python compress.py <file.pdf>...
"""
import io
import os
import sys

import fitz     # PyMuPDF
from PIL import Image

QUALITY = 90    # (without chroma subsampling: the screenshots have coloured text)


def compress(path: str):
    before = os.path.getsize(path)
    pdf = fitz.open(path)
    masks = {image[1] for page in pdf for image in page.get_images(full=True)}
    for xref in {image[0] for page in pdf for image in page.get_images(full=True)} - masks:
        if pdf.xref_get_key(xref, "Filter")[1] != "/FlateDecode" or pdf.xref_get_key(xref, "BitsPerComponent")[1] != "8":
            continue
        # The colour space stays as it is (each version of Chrome writes its own), and so does the transparency, which is
        # in another image, the mask
        size = tuple(int(pdf.xref_get_key(xref, key)[1]) for key in ("Width", "Height"))
        pixels = pdf.xref_stream(xref)
        if len(pixels) != size[0] * size[1] * 3:    # not a colour picture
            continue
        picture = Image.frombytes("RGB", size, pixels)
        jpeg = io.BytesIO()
        picture.save(jpeg, "JPEG", quality=QUALITY, subsampling=0, optimize=True)
        if jpeg.tell() >= len(pdf.xref_stream_raw(xref)):
            continue
        pdf.update_stream(xref, jpeg.getvalue(), compress=False)
        pdf.xref_set_key(xref, "Filter", "/DCTDecode")
        pdf.xref_set_key(xref, "DecodeParms", "null")
    pdf.save(path + ".tmp", garbage=1)
    pdf.close()
    os.replace(path + ".tmp", path)
    print(f"{os.path.basename(path)}: {before // 1024} KB -> {os.path.getsize(path) // 1024} KB")


if __name__ == "__main__":
    for file in sys.argv[1:]:
        compress(file)
