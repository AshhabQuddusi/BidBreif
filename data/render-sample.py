"""Optional asset rebuild: python data/render-sample.py (requires reportlab)."""
import json
from pathlib import Path
from random import Random

from reportlab.lib.colors import Color, HexColor
from reportlab.lib.pagesizes import letter
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen.canvas import Canvas

root = Path(__file__).resolve().parent.parent
demo = json.loads((root / "data/demo.json").read_text(encoding="utf-8"))[0]
lines = demo["denialText"].splitlines()
artifact = root / "public/samples/authorization-notice.pdf"
page = Canvas(str(artifact), pagesize=letter, invariant=True)
page.setTitle("Northwind Health - synthetic denial notice")
page.setAuthor("Counterfile synthetic data generator")
page.setFillColor(HexColor("#f7f6ef"))
page.rect(0, 0, 612, 792, stroke=0, fill=1)

# Mild photocopy skew and speckle. Keep selectable source text for local PDF parsing.
grain = Random(197)
page.setFillColor(HexColor("#c4c4be"))
for _ in range(1750):
    x, y = grain.uniform(12, 600), grain.uniform(12, 780)
    page.circle(x, y, grain.uniform(0.08, 0.48), stroke=0, fill=1)
page.translate(6, -1)
page.rotate(0.45)
ink = HexColor("#272c2c")
page.setFillColor(ink)
page.setFont("Helvetica-Bold", 21)
page.drawString(48, 713, "Northwind Health")
page.setFont("Courier", 10)
page.drawString(48, 692, "Provider correspondence / claims review")
page.setStrokeColor(ink)
page.line(48, 671, 552, 671)
page.setFont("Helvetica-Bold", 17)
page.drawString(48, 622, "Explanation of benefits")
page.setFont("Courier", 11)
for i, line in enumerate(lines[2:5]):
    page.drawString(48, 580 - i * 23, line)
page.setFillColor(HexColor("#e4e3db"))
page.rect(48, 474, 504, 25, stroke=0, fill=1)
page.setFillColor(ink)
page.setFont("Helvetica-Bold", 10)
page.drawString(57, 483, "ADJUSTMENT DETAIL")
page.setFont("Courier", 11)
page.drawString(48, 447, lines[5])
for i, line in enumerate(simpleSplit(lines[6], "Courier", 11, 490)):
    page.drawString(48, 416 - 17*i, line)
page.saveState()
page.translate(417, 640)
page.rotate(-5)
page.setStrokeColor(HexColor("#72746b"))
page.setFillColor(HexColor("#686b64"))
page.roundRect(0, 0, 124, 24, 3, fill=0)
page.setFont("Courier-Bold", 10)
page.drawCentredString(62, 8, "MAILROOM COPY")
page.restoreState()
page.setStrokeColor(Color(0.57, 0.57, 0.55))
page.line(48, 75, 552, 75)
page.setFont("Courier", 9)
page.drawString(48, 56, "SYNTHETIC TRAINING PACKET")
page.drawRightString(552, 56, "1 / 1")
page.showPage()
page.save()
