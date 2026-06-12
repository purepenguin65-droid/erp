from __future__ import annotations

import io
import re
from pathlib import Path

import markdown
from docx import Document
from docx.shared import Pt
from xhtml2pdf import pisa

REPORT_TITLE = "ERP 경영분석보고서"

KOREAN_FONT_PATHS = (
    Path(r"C:\Windows\Fonts\malgun.ttf"),
    Path(r"C:\Windows\Fonts\malgunsl.ttf"),
    Path("/System/Library/Fonts/AppleSDGothicNeo.ttc"),
    Path("/usr/share/fonts/truetype/nanum/NanumGothic.ttf"),
)


def _find_korean_font() -> Path | None:
    for path in KOREAN_FONT_PATHS:
        if path.exists():
            return path
    return None


def _register_pdf_font() -> str:
    font_path = _find_korean_font()
    if not font_path:
        return "Helvetica"

    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    pdfmetrics.registerFont(TTFont("ReportKorean", str(font_path)))
    return "ReportKorean"


def markdown_to_html(content: str, title: str = REPORT_TITLE) -> str:
    body = markdown.markdown(
        content,
        extensions=["tables", "fenced_code", "nl2br", "sane_lists"],
    )
    font_name = _register_pdf_font()
    return f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8"/>
<style>
@page {{ size: A4; margin: 2cm; }}
body {{ font-family: {font_name}; font-size: 11pt; line-height: 1.6; color: #111827; }}
h1 {{ font-size: 20pt; color: #1e3a8a; margin-bottom: 16px; }}
h2 {{ font-size: 15pt; color: #1e40af; margin-top: 18px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }}
h3 {{ font-size: 13pt; color: #1d4ed8; margin-top: 14px; }}
p {{ margin: 8px 0; }}
table {{ border-collapse: collapse; width: 100%; margin: 12px 0; font-size: 10pt; }}
th, td {{ border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; }}
th {{ background: #f8fafc; }}
ul, ol {{ margin: 8px 0 8px 20px; }}
code {{ background: #f1f5f9; padding: 1px 4px; border-radius: 3px; }}
</style>
</head>
<body>
<h1>{title}</h1>
{body}
</body>
</html>"""


def export_pdf(content: str) -> bytes:
    html = markdown_to_html(content)
    result = io.BytesIO()
    status = pisa.CreatePDF(html, dest=result, encoding="utf-8")
    if status.err:
        raise RuntimeError("PDF 생성 중 오류가 발생했습니다.")
    return result.getvalue()


def _set_docx_korean_font(doc: Document) -> None:
    from docx.oxml.ns import qn

    normal = doc.styles["Normal"]
    normal.font.name = "Malgun Gothic"
    normal.font.size = Pt(11)
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Malgun Gothic")


def _strip_inline_markdown(text: str) -> str:
    text = re.sub(r"`([^`]+)`", r"\1", text)
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"\*(.+?)\*", r"\1", text)
    return text.strip()


def export_docx(content: str) -> bytes:
    doc = Document()
    _set_docx_korean_font(doc)
    doc.add_heading(REPORT_TITLE, level=0)

    for line in content.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.startswith("### "):
            doc.add_heading(_strip_inline_markdown(stripped[4:]), level=3)
        elif stripped.startswith("## "):
            doc.add_heading(_strip_inline_markdown(stripped[3:]), level=2)
        elif stripped.startswith("# "):
            doc.add_heading(_strip_inline_markdown(stripped[2:]), level=1)
        elif stripped.startswith(("- ", "* ")):
            doc.add_paragraph(_strip_inline_markdown(stripped[2:]), style="List Bullet")
        elif re.match(r"^\d+\.\s", stripped):
            doc.add_paragraph(
                _strip_inline_markdown(re.sub(r"^\d+\.\s", "", stripped)),
                style="List Number",
            )
        elif stripped.startswith("|") and stripped.endswith("|"):
            continue
        else:
            doc.add_paragraph(_strip_inline_markdown(stripped))

    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()
