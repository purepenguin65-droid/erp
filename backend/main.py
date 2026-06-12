from __future__ import annotations

import math
from pathlib import Path
from urllib.parse import quote

import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

from config import gemini_configured, load_env
from models.schemas import (
    DashboardSummary,
    DataPage,
    ReportResponse,
    UploadStatus,
    ValidationErrorItem,
    ValidationResult,
)
from services.analytics import build_dashboard_summary
from services.csv_io import read_csv_bytes
from services.export_report import export_docx, export_pdf
from services.report import generate_report
from services.validator import TABLE_FILES, validate_all
from store.session import TABLE_NAMES, store

ROOT_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = Path(__file__).resolve().parent / "static"
load_env()

app = FastAPI(title="ERP Analysis API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

SAMPLE_DIR = ROOT_DIR
TABLE_LABELS = {
    "customers": "고객",
    "products": "상품",
    "sales_orders": "주문",
    "sales_order_items": "주문상세",
}


def _read_csv(content: bytes) -> tuple[pd.DataFrame, bool]:
    return read_csv_bytes(content)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "gemini_configured": gemini_configured(),
        "env_path": str(ROOT_DIR / ".env"),
    }


@app.get("/api/report/status")
def report_status():
    configured = gemini_configured()
    return {
        "configured": configured,
        "message": "Gemini API 키가 설정되어 있습니다."
        if configured
        else f".env 파일({ROOT_DIR / '.env'})에 GEMINI_API_KEY를 설정해 주세요.",
    }


@app.get("/")
def serve_index():
    return FileResponse(STATIC_DIR / "index.html")


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/api/upload/status", response_model=UploadStatus)
def upload_status():
    status = store.get_status()
    vr = status.get("validation_result")
    if vr and isinstance(vr, dict):
        status["validation_result"] = ValidationResult(**vr)
    status["gemini_configured"] = gemini_configured()
    return UploadStatus(**status)


@app.post("/api/upload/sample")
def load_sample_data():
    sample_files = {
        "customers": "customers.csv",
        "products": "products.csv",
        "sales_orders": "sales_orders.csv",
        "sales_order_items": "sales_order_items.csv",
    }
    for table, filename in sample_files.items():
        path = SAMPLE_DIR / filename
        if not path.exists():
            raise HTTPException(status_code=404, detail=f"샘플 파일 없음: {filename}")
        with path.open("rb") as handle:
            df, _ = read_csv_bytes(handle.read())
        store.set_table(table, df, filename=filename, source="sample")

    counts = ", ".join(
        f"{TABLE_FILES[t]} {len(store.tables[t]):,}행"
        for t in TABLE_NAMES
    )
    return {
        "message": f"프로젝트 샘플 데이터를 불러왔습니다. ({counts})",
        "status": store.get_status(),
    }


@app.post("/api/upload/{table}")
async def upload_table(table: str, file: UploadFile = File(...)):
    if table not in TABLE_NAMES:
        raise HTTPException(status_code=400, detail=f"Unknown table: {table}")

    content = await file.read()
    try:
        df, had_malformed_newlines = _read_csv(content)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"CSV 파싱 오류: {exc}") from exc

    store.set_table(table, df, filename=file.filename or TABLE_FILES[table], source="upload")
    message = f"{TABLE_LABELS.get(table, table)} {len(df):,}행 업로드 완료 ({file.filename or TABLE_FILES[table]})"
    if had_malformed_newlines:
        message += " · 줄바꿈 형식(\\r\\r\\n)이 감지되어 정상화했습니다. Excel 행 번호보다 데이터 행 수가 적을 수 있습니다."
    return {
        "table": table,
        "row_count": len(df),
        "filename": file.filename or TABLE_FILES[table],
        "malformed_newlines": had_malformed_newlines,
        "columns": list(df.columns),
        "message": message,
    }


@app.post("/api/validate", response_model=ValidationResult)
def validate_data():
    if not store.all_uploaded():
        missing = [t for t in TABLE_NAMES if t not in store.tables]
        errors = [
            ValidationErrorItem(
                table=t,
                file=TABLE_FILES[t],
                row=None,
                column=None,
                value="(미업로드)",
                message="파일이 업로드되지 않았습니다.",
            )
            for t in missing
        ]
        count_by_file = {TABLE_FILES[t]: 1 for t in missing}
        for fname in TABLE_FILES.values():
            count_by_file.setdefault(fname, 0)
        result = ValidationResult(
            valid=False,
            errors=errors,
            warnings=[],
            summary={name: 0 for name in TABLE_NAMES},
            error_count_by_file=count_by_file,
            truncated=False,
        )
        store.validation_result = result.model_dump()
        store.validated = False
        return result

    result = validate_all(store.tables)
    store.validation_result = result.model_dump()
    store.validated = result.valid
    return result


@app.get("/api/dashboard/summary", response_model=DashboardSummary)
def dashboard_summary():
    try:
        store.require_validated()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    summary = build_dashboard_summary(store.tables)
    return DashboardSummary(**summary)


@app.get("/api/data/{table}", response_model=DataPage)
def get_table_data(table: str, page: int = 1, page_size: int = 50, search: str = ""):
    if table not in TABLE_NAMES:
        raise HTTPException(status_code=400, detail=f"Unknown table: {table}")

    try:
        store.require_validated()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    df = store.tables[table].copy()
    if search.strip():
        mask = df.astype(str).apply(
            lambda row: row.str.contains(search.strip(), case=False, na=False).any(),
            axis=1,
        )
        df = df[mask]

    total = len(df)
    total_pages = max(1, math.ceil(total / page_size))
    page = max(1, min(page, total_pages))
    start = (page - 1) * page_size
    end = start + page_size
    page_df = df.iloc[start:end]

    rows = page_df.where(pd.notna(page_df), None).to_dict(orient="records")
    for row in rows:
        for k, v in row.items():
            if hasattr(v, "item"):
                try:
                    row[k] = v.item()
                except Exception:
                    row[k] = str(v)

    return DataPage(
        columns=list(store.tables[table].columns),
        rows=rows,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@app.post("/api/report/generate", response_model=ReportResponse)
def create_report():
    try:
        store.require_validated()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    try:
        content = generate_report(store.tables)
    except ValueError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    now = datetime_now()
    store.latest_report = content
    store.report_generated_at = now
    return ReportResponse(content=content, generated_at=now.isoformat())


@app.get("/api/report/latest", response_model=ReportResponse)
def get_latest_report():
    try:
        store.require_validated()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not store.latest_report:
        raise HTTPException(status_code=404, detail="생성된 보고서가 없습니다.")

    return ReportResponse(
        content=store.latest_report,
        generated_at=store.report_generated_at.isoformat()
        if store.report_generated_at
        else "",
    )


REPORT_DOWNLOADS = {
    "md": ("text/markdown; charset=utf-8", ".md", lambda content: content.encode("utf-8")),
    "pdf": ("application/pdf", ".pdf", export_pdf),
    "docx": (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".docx",
        export_docx,
    ),
}


def _report_filename(suffix: str) -> str:
    return f"경영분석보고서_{datetime_now().strftime('%Y%m%d')}{suffix}"


def _download_response(data: bytes, media_type: str, filename: str) -> Response:
    encoded = quote(filename)
    return Response(
        content=data,
        media_type=media_type,
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{encoded}",
        },
    )


@app.get("/api/report/download/{file_format}")
def download_report(file_format: str):
    file_format = file_format.lower()
    if file_format not in REPORT_DOWNLOADS:
        raise HTTPException(status_code=400, detail="지원하지 않는 형식입니다. (md, pdf, docx)")

    try:
        store.require_validated()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if not store.latest_report:
        raise HTTPException(status_code=404, detail="생성된 보고서가 없습니다. 먼저 보고서를 생성해 주세요.")

    media_type, suffix, exporter = REPORT_DOWNLOADS[file_format]
    try:
        data = exporter(store.latest_report)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    return _download_response(data, media_type, _report_filename(suffix))


def datetime_now():
    from datetime import datetime

    return datetime.now()


@app.delete("/api/reset")
def reset_session():
    store.reset()
    return {"message": "세션이 초기화되었습니다."}
