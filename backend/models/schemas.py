from __future__ import annotations

from typing import Any

from pydantic import BaseModel


class ValidationErrorItem(BaseModel):
    table: str
    file: str
    row: int | None
    column: str | None
    value: str | None = None
    message: str
    severity: str = "error"


class ValidationResult(BaseModel):
    valid: bool
    errors: list[ValidationErrorItem]
    warnings: list[ValidationErrorItem]
    summary: dict[str, int]
    error_count_by_file: dict[str, int]
    truncated: bool = False


class UploadStatus(BaseModel):
    tables: dict[str, Any]
    all_uploaded: bool
    validated: bool
    validation_result: ValidationResult | None = None
    has_report: bool
    report_generated_at: str | None = None
    gemini_configured: bool = False


class DashboardSummary(BaseModel):
    kpis: dict[str, Any]
    charts: dict[str, Any]


class DataPage(BaseModel):
    columns: list[str]
    rows: list[dict[str, Any]]
    total: int
    page: int
    page_size: int
    total_pages: int


class ReportResponse(BaseModel):
    content: str
    generated_at: str
