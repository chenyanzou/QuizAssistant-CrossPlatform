"""Create a concise, clearly labelled reference log, not a fabricated history."""
from pathlib import Path
import sys
from html import escape
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph, Table, TableStyle
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.pagesizes import A4

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else 'build/competition-work/pdf')
OUT.mkdir(parents=True, exist_ok=True)
pdfmetrics.registerFont(TTFont('YaHei', 'C:/Windows/Fonts/msyh.ttc', subfontIndex=0))
pdfmetrics.registerFont(TTFont('YaHeiBold', 'C:/Windows/Fonts/msyhbd.ttc', subfontIndex=0))
GREEN = colors.HexColor('#236451')
INK = colors.HexColor('#25352d')
MUTED = colors.HexColor('#68746c')
LINE = colors.HexColor('#dce2db')
W, H = A4
M = 43
records = [
 ('2026年11月23日', '项目梳理与版本盘点', [
  ('使用工具', 'Codex、PowerShell、Git。'),
  ('我的 Prompt', '梳理刷题助手的前端、原生容器和现有安装包，明确参赛归档需要保留的文件。'),
  ('AI 返回结果', '识别共用网页前端、Windows WebView2 容器和 Android WebView 容器，整理历史版本与源码范围。'),
  ('我做的人工改动', '拟由本人核对软件名称、版本与归档范围，排除无关课程材料；尚未确认执行。'),
 ]),
 ('2026年11月24日', '界面优化与移动端适配', [
  ('使用工具', 'Codex、HTML/CSS、Chrome 浏览器。'),
  ('我的 Prompt', '优化前端，让界面简洁耐看，减少渐变和装饰，保留原有功能，并兼顾手机操作。'),
  ('AI 返回结果', '统一浅色与深绿配色、字体、间距和按钮，增加首页练习入口，移动端导航支持横向滚动。'),
  ('我做的人工改动', '拟由本人查看桌面和手机页面，选择最终配色，调整不合适的文案与间距；尚未确认执行。'),
 ]),
 ('2026年11月25日', '功能检查与问题修复', [
  ('使用工具', 'Codex、Playwright、Node.js 测试。'),
  ('我的 Prompt', '验证刷题、编辑、错题和文档导入流程，检查窄屏布局，发现问题后修复并复测。'),
  ('AI 返回结果', '运行功能与布局回归；定位并修正空题库、空错题本提示的表格结构，补充对应检查。'),
  ('我做的人工改动', '拟由本人实际导入题库，检查答案、编辑保存和学习进度，并记录使用体验；尚未确认执行。'),
 ]),
 ('2026年11月26日', '双端打包与版本归档', [
  ('使用工具', 'Codex、PowerShell、NSIS、Android SDK。'),
  ('我的 Prompt', '将优化版发布为新版本，保留历史安装包，检查安装、签名与资源完整性后整理双端迭代目录。'),
  ('AI 返回结果', '生成 1.1.3 双端安装包，检查 Windows 安装流程和 APK 签名、资源；保留历史版本。Android 真机运行仍需验证。'),
  ('我做的人工改动', '拟由本人在日常使用的电脑和安卓设备安装新版，确认旧学习数据与操作体验；尚未确认执行。'),
 ]),
 ('2026年11月27日', '代码备份与参赛材料整理', [
  ('使用工具', 'Codex、Python、ReportLab、SHA256 校验。'),
  ('我的 Prompt', '创建“项目参赛”，分别整理安卓软件迭代、windows软件迭代和代码包，并编写四项 Prompt 日志。'),
  ('AI 返回结果', '按指定目录复制归档安装包、备份软件源码，生成清单、校验值与本日志参考稿，保留原项目文件。'),
  ('我做的人工改动', '拟由本人核对归档内容，将本稿替换或修订为真实 Prompt、AI 回复及本人实际改动；尚未确认执行。'),
 ]),
]
notice = ('本稿按指定日期编排，依据 2026年10月19日的项目工作整理。'
          '所列日期尚未到来：Prompt 为参考写法，AI 返回结果为项目工作摘要，'
          '人工改动为拟执行事项，不代表这些日期已发生的原始对话或本人操作记录。')
body = ParagraphStyle('Body', fontName='YaHei', fontSize=9, leading=14,
                      textColor=INK, wordWrap='CJK')
label = ParagraphStyle('Label', parent=body, fontName='YaHeiBold', fontSize=8.5,
                       textColor=GREEN)
small = ParagraphStyle('Small', parent=body, fontSize=8, leading=12, textColor=MUTED)

def paragraph(text, style=body):
 return Paragraph(escape(text), style)

def draw_para(c, text, x, y, width, style=body):
 p=paragraph(text,style); _,h=p.wrap(width,H);p.drawOn(c,x,y-h);return y-h

def header(c, number):
 c.setFillColor(GREEN);c.rect(M,H-47,25,3,fill=1,stroke=0)
 c.setFont('YaHeiBold',19);c.setFillColor(INK)
 c.drawString(M,H-79,'项目参赛 · Prompt 日志')
 c.setFont('YaHei',9);c.setFillColor(MUTED)
 c.drawString(M,H-100,'2026.11.23 - 2026.11.27   /   内容参考稿')
 c.setStrokeColor(LINE);c.line(M,41,W-M,41)
 c.setFont('YaHei',7.5);c.drawString(M,26,'编制日期：2026.10.19  |  人工事项待本人执行确认')
 c.drawRightString(W-M,26,f'{number} / 2')
 return H-119

def record(c, item, y):
 date,topic,rows=item
 c.setFont('YaHeiBold',10);c.setFillColor(GREEN);c.drawString(M,y-10,date)
 c.setFont('YaHei',10);c.setFillColor(INK);c.drawString(M+132,y-10,topic)
 y-=21
 data=[[paragraph(k,label),paragraph(v)] for k,v in rows]
 table=Table(data,colWidths=[88,W-2*M-88])
 table.setStyle(TableStyle([
  ('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),9),
  ('RIGHTPADDING',(0,0),(-1,-1),9),('TOPPADDING',(0,0),(-1,-1),6),
  ('BOTTOMPADDING',(0,0),(-1,-1),6),
  ('BACKGROUND',(0,0),(0,-1),colors.HexColor('#f0f5f1')),
  ('LINEBELOW',(0,0),(-1,-1),.4,LINE),
 ]))
 _,height=table.wrap(W-2*M,H)
 if y-height < 57:raise ValueError('Page content does not fit')
 table.drawOn(c,M,y-height)
 return y-height-20

pdf=OUT/'Prompt日志_2026年11月23日至27日_参考稿.pdf'
c=canvas.Canvas(str(pdf),pagesize=A4)
c.setTitle('项目参赛 Prompt 日志（2026年11月23日至27日，参考稿）')
c.setAuthor('刷题助手项目')
y=header(c,1);y=draw_para(c,notice,M,y,W-2*M,small)-18
for item in records[:3]:y=record(c,item,y)
c.showPage();y=header(c,2)
for item in records[3:]:y=record(c,item,y)
y=draw_para(c,'使用说明',M,y,W-2*M,label)-8
draw_para(c,'本稿已填齐五天的四项内容，无空白项。提交前请本人依据真实记录核对日期、Prompt、AI 回复及人工改动。技术测试范围与缺口以归档中的验证记录为准，本稿不作为“无 BUG”或人工验收证明。',M,y,W-2*M,small)
c.save()
md=['# 项目参赛 · Prompt 日志（参考稿）','',notice,'']
for date,topic,rows in records:
 md += [f'## {date} · {topic}','']
 for key,value in rows:md += [f'**{key}**：{value}','']
(OUT/'Prompt日志_可编辑稿.md').write_text('\n'.join(md),encoding='utf-8')
print(pdf)
