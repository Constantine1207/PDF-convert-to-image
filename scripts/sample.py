"""Recreate web/sample.pdf with ReportLab (only needed to redesign the example)."""
from pathlib import Path
from math import cos, sin, tau
from reportlab.lib.colors import HexColor
from reportlab.pdfgen.canvas import Canvas

path = Path(__file__).resolve().parents[1] / "web/sample.pdf"
pdf = Canvas(str(path), pageCompression=0, invariant=True)
pdf.setTitle("PDF Image Studio - calibration drawings")
for number, (width, height) in enumerate([(595.28, 841.89), (420, 297)], 1):
    pdf.setPageSize((width, height))
    pdf.saveState()
    pdf.scale(width/595.28, width/595.28)
    h = height * 595.28 / width
    pdf.setStrokeColor(HexColor('#315b51'))
    pdf.setFillColor(HexColor('#173d32'))
    pdf.rect(22, 22, 551, h-44)
    pdf.setFont("Helvetica-Bold", 21)
    pdf.drawString(42, h-60, "FLANGE / FRONT VIEW" if number == 1 else "LINE WEIGHT STUDY")
    pdf.setFont("Helvetica", 10)
    pdf.drawString(42, h-79, "PDF IMAGE STUDIO   /   VECTOR SAMPLE")
    pdf.line(22, h-95, 573, h-95)
    if number == 1:
        x, y = 297, h/2
        pdf.setLineWidth(1.6)
        for radius in (174, 162, 72, 62):
            pdf.circle(x, y, radius)
        for i in range(8):
            angle = tau*i/8
            pdf.circle(x+135*cos(angle), y+135*sin(angle), 14)
        pdf.setLineWidth(.5)
        pdf.setDash(5, 4)
        pdf.circle(x, y, 135)
        pdf.line(x-205, y, x+205, y)
        pdf.line(x, y-205, x, y+205)
        pdf.setDash([])
    else:
        for i, weight in enumerate([.25, .5, 1, 2, 4]):
            y = h-140-i*35
            pdf.setLineWidth(weight)
            pdf.line(130, y, 525, y)
            pdf.drawString(48, y-3, f"{weight:.2f} pt")
    pdf.setLineWidth(.8)
    pdf.line(22, 55, 573, 55)
    pdf.drawString(42, 35, "REFERENCE DRAWING")
    pdf.drawRightString(553, 35, f"SHEET  0{number} / 02")
    pdf.restoreState()
    pdf.showPage()
pdf.save()
# Keep the uncompressed vector fixture ASCII so it also works with text-only clients.
data = path.read_bytes()
path.write_bytes(bytes(c if c < 128 else 88 for c in data))
