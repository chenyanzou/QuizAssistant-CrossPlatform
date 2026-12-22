from pathlib import Path
from io import BytesIO
from docx import Document
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
from PIL import Image, ImageDraw, ImageFont

out = Path('build/package/fixtures')
out.mkdir(parents=True, exist_ok=True)
document = Document()
document.add_paragraph('计算机学习资料：内存存储当前运行的程序和数据。')
table = document.add_table(rows=2, cols=2)
table.cell(0, 0).text = '存储器'
table.cell(0, 1).text = '用途'
table.cell(1, 0).text = '内存 RAM'
table.cell(1, 1).text = '运行中程序与数据'
document.save(out / 'learning.docx')
pdf = canvas.Canvas(str(out / 'text.pdf'))
pdf.drawString(40, 790, 'Computer study material: RAM stores currently running programs and data.')
pdf.showPage()
pdf.drawString(40, 790, 'Disk stores files persistently. CPU executes instructions.')
pdf.save()
image = Image.new('RGB', (1200, 700), 'white')
draw = ImageDraw.Draw(image)
font = ImageFont.truetype('C:/Windows/Fonts/arial.ttf', 36)
draw.text((40, 40), 'Scanned study material\nRAM stores running programs and data.\nCPU executes instructions.', font=font, fill='black', spacing=20)
pdf = canvas.Canvas(str(out / 'scan.pdf'))
pdf.drawImage(ImageReader(image), 40, 300, width=520, height=303)
pdf.save()
print('DOCX, text PDF and scanned PDF fixtures created')
