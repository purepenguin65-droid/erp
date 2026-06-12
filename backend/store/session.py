from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

import pandas as pd


TABLE_NAMES = ("customers", "products", "sales_orders", "sales_order_items")

TABLE_FILES = {
    "customers": "customers.csv",
    "products": "products.csv",
    "sales_orders": "sales_orders.csv",
    "sales_order_items": "sales_order_items.csv",
}


@dataclass
class SessionStore:
    tables: dict[str, pd.DataFrame] = field(default_factory=dict)
    upload_times: dict[str, datetime] = field(default_factory=dict)
    upload_filenames: dict[str, str] = field(default_factory=dict)
    upload_sources: dict[str, str] = field(default_factory=dict)
    validated: bool = False
    validation_result: dict[str, Any] | None = None
    latest_report: str | None = None
    report_generated_at: datetime | None = None

    def reset(self) -> None:
        self.tables.clear()
        self.upload_times.clear()
        self.upload_filenames.clear()
        self.upload_sources.clear()
        self.validated = False
        self.validation_result = None
        self.latest_report = None
        self.report_generated_at = None

    def set_table(
        self,
        name: str,
        df: pd.DataFrame,
        *,
        filename: str | None = None,
        source: str = "upload",
    ) -> None:
        if name not in TABLE_NAMES:
            raise ValueError(f"Unknown table: {name}")
        self.tables[name] = df
        self.upload_times[name] = datetime.now()
        self.upload_filenames[name] = filename or TABLE_FILES.get(name, f"{name}.csv")
        self.upload_sources[name] = source
        self.validated = False
        self.validation_result = None

    def all_uploaded(self) -> bool:
        return all(name in self.tables for name in TABLE_NAMES)

    def require_validated(self) -> None:
        if not self.validated:
            raise ValueError("데이터 검증이 완료되지 않았습니다.")

    def get_status(self) -> dict[str, Any]:
        return {
            "tables": {
                name: {
                    "uploaded": name in self.tables,
                    "row_count": len(self.tables[name]) if name in self.tables else 0,
                    "filename": self.upload_filenames.get(name),
                    "source": self.upload_sources.get(name),
                    "uploaded_at": self.upload_times[name].isoformat()
                    if name in self.upload_times
                    else None,
                }
                for name in TABLE_NAMES
            },
            "all_uploaded": self.all_uploaded(),
            "validated": self.validated,
            "validation_result": self.validation_result,
            "has_report": self.latest_report is not None,
            "report_generated_at": self.report_generated_at.isoformat()
            if self.report_generated_at
            else None,
        }


store = SessionStore()
