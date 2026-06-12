export interface ValidationErrorItem {
  table: string;
  file: string;
  row: number | null;
  column: string | null;
  value: string | null;
  message: string;
  severity: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationErrorItem[];
  warnings: ValidationErrorItem[];
  summary: Record<string, number>;
  error_count_by_file: Record<string, number>;
  truncated: boolean;
}

export interface TableStatus {
  uploaded: boolean;
  row_count: number;
  uploaded_at: string | null;
}

export interface UploadStatus {
  tables: Record<string, TableStatus>;
  all_uploaded: boolean;
  validated: boolean;
  validation_result: ValidationResult | null;
  has_report: boolean;
  report_generated_at: string | null;
}

export interface ChartItem {
  name: string;
  value: number;
}

export interface DashboardSummary {
  kpis: {
    total_revenue: number;
    order_count: number;
    avg_order_value: number;
    active_customers: number;
    total_profit: number;
    profit_margin_pct: number;
  };
  charts: {
    monthly_revenue: ChartItem[];
    channel_revenue: ChartItem[];
    payment_revenue: ChartItem[];
    category_revenue: ChartItem[];
    status_distribution: ChartItem[];
    tier_revenue: ChartItem[];
    top_products: ChartItem[];
    city_revenue: ChartItem[];
  };
}

export interface DataPage {
  columns: string[];
  rows: Record<string, unknown>[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ReportResponse {
  content: string;
  generated_at: string;
}
