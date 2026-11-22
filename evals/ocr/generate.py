"""Rebuild synthetic raw documents with Pillow >=10.1 and ReportLab."""
from io import BytesIO
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas

root = Path(__file__).resolve().parent / "fixtures"
root.mkdir(exist_ok=True)
lines = [
    "SYNTHETIC DENIAL NOTICE",
    "Payer: Northwind Health",
    "Claim ID: SYN-4827",
    "Denial date: 2026-11-12",
    "CARC: CO-197",
    "The prior approval could not be matched to the service.",
]
def write_scan(filename, content):
    image = Image.new("L", (1350, 670), "white")
    draw = ImageDraw.Draw(image)
    font = ImageFont.load_default(size=36)
    for index, line in enumerate(content):
        draw.text((54, 55 + index * 85), line, fill=18, font=font)
    # Selectable text would bypass the browser's PDF OCR fallback.
    pdf = Canvas(str(root / filename), pagesize=(675, 335), invariant=True)
    pdf.setTitle("Synthetic remittance scan")
    pdf.drawImage(ImageReader(image), 0, 0, 675, 335)
    pdf.showPage()
    pdf.save()
    return image

clean = write_scan("clean-notice.pdf", lines)
write_scan("trial-notice.pdf", [
    line.replace("SYN-4827", "SYN-5936").replace("2026-11-12", "2026-11-16")
    for line in lines
])

# Blur, skew, downsampling and JPEG compression imitate a faxed photocopy.
degraded = clean.resize((1000,496),Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(0.48))
degraded = degraded.rotate(1.2,Image.Resampling.BICUBIC,expand=True,fillcolor=247)
rand = Random(4827)
noise = ImageDraw.Draw(degraded)
for _ in range(1000):
    noise.point((rand.randrange(degraded.width),rand.randrange(degraded.height)),fill=rand.randrange(155,246))
degraded.save(root / "fax-notice.jpg",quality=54,subsampling=0)

blank = Image.new("L",(720,360),245)
scratch = ImageDraw.Draw(blank)
for _ in range(700):
    scratch.point((rand.randrange(blank.width),rand.randrange(blank.height)),fill=rand.randrange(180,240))
blank.save(root / "unreadable.png")

claim = "\n".join([
    "SYNTHETIC CLAIM SUMMARY", "Claim ID: SYN-4827", "Date of service: 2026-10-30",
    "CPT: 97110", "ICD-10: M25.561", "Billed amount: $485.00",
    "Attached: Service order",
]) + "\n"
for name, contents in {
    "matching": claim,
    "conflicting-date": claim + "Denial date: 2026-11-14\n",
    "different-claim": claim.replace("SYN-4827", "SYN-4828"),
    "trial-claim": claim.replace("SYN-4827", "SYN-5936").replace("2026-10-30", "2026-11-02").replace("$485.00", "$515.00"),
}.items():
    (root / (name + ".txt")).write_bytes(contents.encode())
