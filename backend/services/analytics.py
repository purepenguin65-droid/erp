from __future__ import annotations

from typing import Any

import pandas as pd


def _safe_int(val: Any) -> int:
    try:
        return int(val)
    except (TypeError, ValueError):
        return 0


def _safe_float(val: Any) -> float:
    try:
        return float(val)
    except (TypeError, ValueError):
        return 0.0


def _group_sum(df: pd.DataFrame, group_col: str, value_col: str, top_n: int = 10) -> list[dict]:
    if df.empty or group_col not in df.columns:
        return []
    grouped = (
        df.groupby(group_col, dropna=False)[value_col]
        .sum()
        .sort_values(ascending=False)
        .head(top_n)
    )
    return [{"name": str(k), "value": _safe_int(v)} for k, v in grouped.items()]


def build_dashboard_summary(tables: dict[str, pd.DataFrame]) -> dict[str, Any]:
    customers = tables["customers"].copy()
    products = tables["products"].copy()
    orders = tables["sales_orders"].copy()
    items = tables["sales_order_items"].copy()

    orders["order_date"] = pd.to_datetime(orders["order_date"], errors="coerce")
    orders["total_amount_krw"] = pd.to_numeric(orders["total_amount_krw"], errors="coerce").fillna(0)
    valid_orders = orders[~orders["status"].isin(["취소", "반품"])].copy()

    total_revenue = _safe_int(valid_orders["total_amount_krw"].sum())
    order_count = len(valid_orders)
    avg_order_value = _safe_int(total_revenue / order_count) if order_count else 0
    active_customers = valid_orders["customer_id"].nunique()

    items["qty"] = pd.to_numeric(items["qty"], errors="coerce").fillna(0)
    items["amount_krw"] = pd.to_numeric(items["amount_krw"], errors="coerce").fillna(0)
    products["unit_cost_krw"] = pd.to_numeric(products["unit_cost_krw"], errors="coerce").fillna(0)

    valid_order_nos = set(valid_orders["order_no"].astype(str))
    valid_items = items[items["order_no"].astype(str).isin(valid_order_nos)].copy()
    merged_items = valid_items.merge(
        products[["product_id", "unit_cost_krw", "product_name", "category"]],
        on="product_id",
        how="left",
    )
    merged_items["cost_total"] = merged_items["unit_cost_krw"] * merged_items["qty"]
    total_profit = _safe_int(
        merged_items["amount_krw"].sum() - merged_items["cost_total"].sum()
    )

    monthly = (
        valid_orders.dropna(subset=["order_date"])
        .assign(month=lambda d: d["order_date"].dt.to_period("M").astype(str))
        .groupby("month")["total_amount_krw"]
        .sum()
        .sort_index()
    )
    monthly_revenue = [
        {"name": m, "value": _safe_int(v)} for m, v in monthly.items()
    ]

    channel_revenue = _group_sum(valid_orders, "channel", "total_amount_krw")
    payment_revenue = _group_sum(valid_orders, "payment_method", "total_amount_krw")
    status_dist = _group_sum(orders, "status", "total_amount_krw", top_n=20)

    order_customer = valid_orders.merge(
        customers[["customer_id", "tier", "city"]], on="customer_id", how="left"
    )
    tier_revenue = _group_sum(order_customer, "tier", "total_amount_krw")
    city_revenue = _group_sum(order_customer, "city", "total_amount_krw")

    item_product = valid_items.merge(
        products[["product_id", "product_name", "category"]], on="product_id", how="left"
    )
    category_revenue = _group_sum(item_product, "category", "amount_krw")
    top_products = (
        item_product.groupby("product_name")["amount_krw"]
        .sum()
        .sort_values(ascending=False)
        .head(10)
    )
    top_products_chart = [
        {"name": str(k), "value": _safe_int(v)} for k, v in top_products.items()
    ]

    return {
        "kpis": {
            "total_revenue": total_revenue,
            "order_count": order_count,
            "avg_order_value": avg_order_value,
            "active_customers": int(active_customers),
            "total_profit": total_profit,
            "profit_margin_pct": round(
                (total_profit / total_revenue * 100) if total_revenue else 0, 1
            ),
        },
        "charts": {
            "monthly_revenue": monthly_revenue,
            "channel_revenue": channel_revenue,
            "payment_revenue": payment_revenue,
            "category_revenue": category_revenue,
            "status_distribution": status_dist,
            "tier_revenue": tier_revenue,
            "top_products": top_products_chart,
            "city_revenue": city_revenue,
        },
    }


def build_report_context(tables: dict[str, pd.DataFrame]) -> dict[str, Any]:
    summary = build_dashboard_summary(tables)
    customers = tables["customers"]
    products = tables["products"]
    orders = tables["sales_orders"]

    return {
        "summary": summary,
        "data_overview": {
            "customer_count": len(customers),
            "product_count": len(products),
            "order_count": len(orders),
            "item_count": len(tables["sales_order_items"]),
        },
    }
