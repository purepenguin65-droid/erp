from __future__ import annotations

import re
from typing import Any

import pandas as pd

from models.schemas import ValidationErrorItem, ValidationResult

MAX_ERRORS_PER_FILE = 50
MAX_ERRORS_TOTAL = 200

TABLE_FILES: dict[str, str] = {
    "customers": "customers.csv",
    "products": "products.csv",
    "sales_orders": "sales_orders.csv",
    "sales_order_items": "sales_order_items.csv",
}

TABLE_SCHEMAS: dict[str, dict[str, Any]] = {
    "customers": {
        "required_columns": [
            "customer_id",
            "customer_name",
            "customer_type",
            "city",
            "phone",
            "email",
            "join_date",
            "tier",
        ],
        "pk": "customer_id",
        "enums": {
            "customer_type": {"개인", "대리점", "법인"},
            "tier": {"휴면", "VIP", "일반"},
        },
        "date_columns": ["join_date"],
        "email_columns": ["email"],
    },
    "products": {
        "required_columns": [
            "product_id",
            "product_name",
            "category",
            "brand",
            "unit_cost_krw",
            "unit_price_krw",
            "stock_qty",
            "status",
        ],
        "pk": "product_id",
        "enums": {
            "status": {"판매중", "단종", "품절"},
        },
        "non_negative": ["unit_cost_krw", "unit_price_krw", "stock_qty"],
    },
    "sales_orders": {
        "required_columns": [
            "order_no",
            "customer_id",
            "order_date",
            "status",
            "channel",
            "payment_method",
            "total_amount_krw",
        ],
        "pk": "order_no",
        "enums": {
            "status": {"취소", "반품", "배송중", "주문접수", "배송완료", "결제완료"},
            "channel": {"전화", "매장", "온라인", "영업사원"},
            "payment_method": {"여신", "현금", "카드", "계좌이체"},
        },
        "date_columns": ["order_date"],
        "non_negative": ["total_amount_krw"],
    },
    "sales_order_items": {
        "required_columns": [
            "order_item_id",
            "order_no",
            "product_id",
            "qty",
            "unit_price_krw",
            "discount_pct",
            "amount_krw",
        ],
        "pk": "order_item_id",
        "non_negative": ["unit_price_krw", "amount_krw"],
    },
}

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _format_value(val: Any) -> str:
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return "(비어 있음)"
    text = str(val).strip()
    return text if text else "(비어 있음)"


def _err(
    table: str,
    message: str,
    row: int | None = None,
    column: str | None = None,
    severity: str = "error",
    value: Any = None,
) -> ValidationErrorItem:
    formatted_value = _format_value(value) if value is not None else None
    return ValidationErrorItem(
        table=table,
        file=TABLE_FILES.get(table, f"{table}.csv"),
        row=row,
        column=column,
        value=formatted_value,
        message=message,
        severity=severity,
    )


def _check_columns(df: pd.DataFrame, table: str, schema: dict[str, Any]) -> list[ValidationErrorItem]:
    errors: list[ValidationErrorItem] = []
    missing = [c for c in schema["required_columns"] if c not in df.columns]
    if missing:
        errors.append(
            _err(
                table,
                f"필수 컬럼 누락: {', '.join(missing)}",
                column=None,
                value=", ".join(missing),
            )
        )
    return errors


def _check_nulls(df: pd.DataFrame, table: str, columns: list[str]) -> list[ValidationErrorItem]:
    errors: list[ValidationErrorItem] = []
    for col in columns:
        if col not in df.columns:
            continue
        null_rows = df[df[col].isna() | (df[col].astype(str).str.strip() == "")]
        for idx in null_rows.index:
            errors.append(
                _err(
                    table,
                    f"'{col}' 값이 비어 있습니다.",
                    row=int(idx) + 2,
                    column=col,
                    value="(비어 있음)",
                )
            )
    return errors


def _check_duplicates(df: pd.DataFrame, table: str, pk: str) -> list[ValidationErrorItem]:
    if pk not in df.columns:
        return []
    dupes = df[df.duplicated(subset=[pk], keep=False)]
    errors: list[ValidationErrorItem] = []
    for idx in dupes.index:
        val = df.at[idx, pk]
        errors.append(
            _err(
                table,
                f"중복 PK '{pk}': {val}",
                row=int(idx) + 2,
                column=pk,
                value=val,
            )
        )
    return errors


def _check_enums(df: pd.DataFrame, table: str, enums: dict[str, set[str]]) -> list[ValidationErrorItem]:
    errors: list[ValidationErrorItem] = []
    for col, allowed in enums.items():
        if col not in df.columns:
            continue
        invalid = df[~df[col].isin(allowed) & df[col].notna()]
        for idx in invalid.index:
            val = df.at[idx, col]
            errors.append(
                _err(
                    table,
                    f"'{col}' 허용값 위반 (허용: {', '.join(sorted(allowed))})",
                    row=int(idx) + 2,
                    column=col,
                    value=val,
                )
            )
    return errors


def _check_dates(df: pd.DataFrame, table: str, date_columns: list[str]) -> list[ValidationErrorItem]:
    errors: list[ValidationErrorItem] = []
    for col in date_columns:
        if col not in df.columns:
            continue
        parsed = pd.to_datetime(df[col], errors="coerce")
        invalid = df[parsed.isna() & df[col].notna()]
        for idx in invalid.index:
            val = df.at[idx, col]
            errors.append(
                _err(
                    table,
                    f"'{col}' 날짜 형식 오류",
                    row=int(idx) + 2,
                    column=col,
                    value=val,
                )
            )
    return errors


def _check_emails(df: pd.DataFrame, table: str, email_columns: list[str]) -> list[ValidationErrorItem]:
    errors: list[ValidationErrorItem] = []
    for col in email_columns:
        if col not in df.columns:
            continue
        for idx, val in df[col].dropna().items():
            if not EMAIL_PATTERN.match(str(val).strip()):
                errors.append(
                    _err(
                        table,
                        f"'{col}' 이메일 형식 오류",
                        row=int(idx) + 2,
                        column=col,
                        value=val,
                    )
                )
    return errors


def _check_non_negative(
    df: pd.DataFrame, table: str, columns: list[str]
) -> list[ValidationErrorItem]:
    errors: list[ValidationErrorItem] = []
    for col in columns:
        if col not in df.columns:
            continue
        numeric = pd.to_numeric(df[col], errors="coerce")
        invalid = df[(numeric < 0) | numeric.isna()]
        for idx in invalid.index:
            val = df.at[idx, col]
            errors.append(
                _err(
                    table,
                    f"'{col}' 0 이상 숫자여야 합니다",
                    row=int(idx) + 2,
                    column=col,
                    value=val,
                )
            )
    return errors


def _check_item_qty_discount(df: pd.DataFrame, table: str) -> list[ValidationErrorItem]:
    errors: list[ValidationErrorItem] = []
    if "qty" not in df.columns:
        return errors
    qty = pd.to_numeric(df["qty"], errors="coerce")
    bad_qty = df[(qty <= 0) | qty.isna()]
    for idx in bad_qty.index:
        val = df.at[idx, "qty"]
        errors.append(
            _err(
                table,
                "'qty'는 0보다 커야 합니다",
                row=int(idx) + 2,
                column="qty",
                value=val,
            )
        )

    if "discount_pct" in df.columns:
        disc = pd.to_numeric(df["discount_pct"], errors="coerce")
        bad_disc = df[(disc < 0) | (disc > 100) | disc.isna()]
        for idx in bad_disc.index:
            val = df.at[idx, "discount_pct"]
            errors.append(
                _err(
                    table,
                    "'discount_pct'는 0~100이어야 합니다",
                    row=int(idx) + 2,
                    column="discount_pct",
                    value=val,
                )
            )
    return errors


def _check_amount_calculation(df: pd.DataFrame, table: str) -> list[ValidationErrorItem]:
    errors: list[ValidationErrorItem] = []
    required = {"qty", "unit_price_krw", "discount_pct", "amount_krw"}
    if not required.issubset(df.columns):
        return errors

    qty = pd.to_numeric(df["qty"], errors="coerce")
    price = pd.to_numeric(df["unit_price_krw"], errors="coerce")
    disc = pd.to_numeric(df["discount_pct"], errors="coerce")
    amount = pd.to_numeric(df["amount_krw"], errors="coerce")
    expected = (qty * price * (1 - disc / 100)).round(0)
    diff = (amount - expected).abs()
    mismatch = df[diff > 1]
    for idx in mismatch.index:
        val = df.at[idx, "amount_krw"]
        errors.append(
            _err(
                table,
                f"금액 불일치 (계산값={int(expected.at[idx])})",
                row=int(idx) + 2,
                column="amount_krw",
                value=val,
                severity="error",
            )
        )
    return errors


def _check_order_totals(tables: dict[str, pd.DataFrame]) -> list[ValidationErrorItem]:
    orders = tables.get("sales_orders")
    items = tables.get("sales_order_items")
    if orders is None or items is None:
        return []

    items_copy = items.copy()
    items_copy["amount_krw"] = pd.to_numeric(items_copy["amount_krw"], errors="coerce").fillna(0)
    item_totals = items_copy.groupby(items_copy["order_no"].astype(str))["amount_krw"].sum()

    errors: list[ValidationErrorItem] = []
    for idx, row in orders.iterrows():
        order_no = str(row["order_no"])
        total = pd.to_numeric(row["total_amount_krw"], errors="coerce")
        if pd.isna(total):
            continue
        if order_no not in item_totals.index:
            errors.append(
                _err(
                    "sales_orders",
                    "주문에 해당하는 품목 상세가 없습니다 (sales_order_items.csv)",
                    row=int(idx) + 2,
                    column="order_no",
                    value=order_no,
                )
            )
            continue
        calc_total = item_totals[order_no]
        if abs(total - calc_total) > 1:
            errors.append(
                _err(
                    "sales_orders",
                    f"주문 총액과 품목 합계 불일치 (품목합계={int(calc_total)}원)",
                    row=int(idx) + 2,
                    column="total_amount_krw",
                    value=row["total_amount_krw"],
                )
            )
    return errors


def _check_referential_integrity(tables: dict[str, pd.DataFrame]) -> list[ValidationErrorItem]:
    errors: list[ValidationErrorItem] = []
    customers = tables.get("customers")
    products = tables.get("products")
    orders = tables.get("sales_orders")
    items = tables.get("sales_order_items")

    if orders is not None and customers is not None:
        valid_ids = set(customers["customer_id"].astype(str))
        for idx, cid in orders["customer_id"].items():
            if str(cid) not in valid_ids:
                errors.append(
                    _err(
                        "sales_orders",
                        "존재하지 않는 customer_id (customers.csv에 없음)",
                        row=int(idx) + 2,
                        column="customer_id",
                        value=cid,
                    )
                )

    if items is not None and orders is not None:
        valid_orders = set(orders["order_no"].astype(str))
        for idx, ono in items["order_no"].items():
            if str(ono) not in valid_orders:
                errors.append(
                    _err(
                        "sales_order_items",
                        "존재하지 않는 order_no (sales_orders.csv에 없음)",
                        row=int(idx) + 2,
                        column="order_no",
                        value=ono,
                    )
                )

    if items is not None and products is not None:
        valid_products = set(products["product_id"].astype(str))
        for idx, pid in items["product_id"].items():
            if str(pid) not in valid_products:
                errors.append(
                    _err(
                        "sales_order_items",
                        "존재하지 않는 product_id (products.csv에 없음)",
                        row=int(idx) + 2,
                        column="product_id",
                        value=pid,
                    )
                )

    return errors


def validate_table(name: str, df: pd.DataFrame) -> tuple[list[ValidationErrorItem], list[ValidationErrorItem]]:
    schema = TABLE_SCHEMAS[name]
    errors: list[ValidationErrorItem] = []
    warnings: list[ValidationErrorItem] = []

    errors.extend(_check_columns(df, name, schema))
    if errors:
        return errors, warnings

    errors.extend(_check_nulls(df, name, schema["required_columns"]))
    errors.extend(_check_duplicates(df, name, schema["pk"]))
    errors.extend(_check_enums(df, name, schema.get("enums", {})))
    errors.extend(_check_dates(df, name, schema.get("date_columns", [])))
    errors.extend(_check_emails(df, name, schema.get("email_columns", [])))
    errors.extend(_check_non_negative(df, name, schema.get("non_negative", [])))

    if name == "sales_order_items":
        errors.extend(_check_item_qty_discount(df, name))
        for item in _check_amount_calculation(df, name):
            errors.append(item)

    return errors, warnings


def _count_errors_by_file(
    errors: list[ValidationErrorItem],
    warnings: list[ValidationErrorItem] | None = None,
) -> dict[str, int]:
    counts: dict[str, int] = {fname: 0 for fname in TABLE_FILES.values()}
    for err in errors + (warnings or []):
        if err.severity in ("error", "warning"):
            counts[err.file] = counts.get(err.file, 0) + 1
    return counts


def _truncate_errors(
    errors: list[ValidationErrorItem],
) -> tuple[list[ValidationErrorItem], bool]:
    hard_errors = [e for e in errors if e.severity == "error"]
    file_counts = _count_errors_by_file(hard_errors)
    needs_truncation = len(hard_errors) > MAX_ERRORS_TOTAL or any(
        count > MAX_ERRORS_PER_FILE for count in file_counts.values()
    )
    if not needs_truncation:
        return hard_errors, False

    shown: list[ValidationErrorItem] = []
    file_shown: dict[str, int] = {}

    for err in hard_errors:
        count = file_shown.get(err.file, 0)
        if count >= MAX_ERRORS_PER_FILE or len(shown) >= MAX_ERRORS_TOTAL:
            continue
        shown.append(err)
        file_shown[err.file] = count + 1

    remaining = len(hard_errors) - len(shown)
    if remaining > 0:
        shown.append(
            _err(
                "customers",
                f"표시되지 않은 오류 {remaining}건이 더 있습니다. CSV 파일을 수정해 주세요.",
                row=None,
                column=None,
                value=None,
            )
        )

    return shown, True


def validate_all(tables: dict[str, pd.DataFrame]) -> ValidationResult:
    all_errors: list[ValidationErrorItem] = []
    all_warnings: list[ValidationErrorItem] = []
    summary: dict[str, int] = {}

    for name in TABLE_SCHEMAS:
        if name not in tables:
            all_errors.append(
                _err(name, "파일이 업로드되지 않았습니다.", value="(미업로드)")
            )
            summary[name] = 0
            continue
        df = tables[name]
        summary[name] = len(df)
        errs, warns = validate_table(name, df)
        all_errors.extend(errs)
        all_warnings.extend(warns)

    if len(tables) == len(TABLE_SCHEMAS):
        ref_errors = _check_referential_integrity(tables)
        all_errors.extend(ref_errors)
        all_errors.extend(_check_order_totals(tables))

    error_count_by_file = _count_errors_by_file(all_errors, all_warnings)
    display_errors, truncated = _truncate_errors(all_errors)
    hard_errors = [e for e in all_errors if e.severity == "error"]

    return ValidationResult(
        valid=len(hard_errors) == 0 and len(all_warnings) == 0 and len(tables) == len(TABLE_SCHEMAS),
        errors=display_errors,
        warnings=all_warnings,
        summary=summary,
        error_count_by_file=error_count_by_file,
        truncated=truncated,
    )
