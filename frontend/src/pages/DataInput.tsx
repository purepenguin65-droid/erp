import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  getErrorMessage,
  getUploadStatus,
  loadSampleData,
  uploadTable,
  validateData,
} from "../api/client";
import UploadZone from "../components/UploadZone";
import ValidationResults from "../components/ValidationResults";
import type { UploadStatus, ValidationResult } from "../types";

const UPLOAD_CONFIG = [
  { key: "customers", label: "고객 (customers.csv)", description: "customer_id, customer_name, customer_type, city, tier 등" },
  { key: "products", label: "상품 (products.csv)", description: "product_id, product_name, category, brand, unit_price_krw 등" },
  { key: "sales_orders", label: "주문 (sales_orders.csv)", description: "order_no, customer_id, order_date, channel, total_amount_krw 등" },
  { key: "sales_order_items", label: "주문상세 (sales_order_items.csv)", description: "order_item_id, order_no, product_id, qty, amount_krw 등" },
];

type OutletContext = {
  refreshStatus?: () => Promise<void>;
};

export default function DataInput() {
  const { refreshStatus } = useOutletContext<OutletContext>();
  const [status, setStatus] = useState<UploadStatus | null>(null);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [loadingTable, setLoadingTable] = useState<string | null>(null);
  const [validating, setValidating] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    const s = await getUploadStatus();
    setStatus(s);
    if (s.validation_result) setValidation(s.validation_result);
    await refreshStatus?.();
  };

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  const handleUpload = async (table: string, file: File) => {
    setLoadingTable(table);
    setError(null);
    setMessage(null);
    try {
      const result = await uploadTable(table, file);
      setMessage(result.message);
      await refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoadingTable(null);
    }
  };

  const handleValidate = async () => {
    setValidating(true);
    setError(null);
    try {
      const result = await validateData();
      setValidation(result);
      await refresh();
      if (!result.valid) {
        const hard = result.errors.filter((e) => e.severity === "error");
        const total = Object.values(result.error_count_by_file || {}).reduce((a, b) => a + b, 0);
        const preview = hard.slice(0, 3).map((e) =>
          `${e.file || e.table} ${e.row != null ? `${e.row}행` : ""} ${e.message}`.trim()
        ).join(" / ");
        setError(`유효성 검사 실패 (${total}건) — ${preview}${hard.length > 3 ? " …" : ""}`);
      }
    } catch (err) {
      setError(getErrorMessage(err));
      setValidation(null);
    } finally {
      setValidating(false);
    }
  };

  const handleLoadSample = async () => {
    setLoadingSample(true);
    setError(null);
    try {
      await loadSampleData();
      setMessage("샘플 데이터 4개 파일을 불러왔습니다.");
      await refresh();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoadingSample(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">데이터입력</h2>
          <p className="text-slate-500 mt-1">
            ERP CSV 4개 파일을 업로드한 후 유효성 검사를 실행하세요.
          </p>
        </div>
        <button
          onClick={handleLoadSample}
          disabled={loadingSample}
          className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium hover:bg-slate-100 disabled:opacity-50"
        >
          {loadingSample ? "불러오는 중..." : "샘플 데이터 불러오기"}
        </button>
      </div>

      {message && (
        <div className="bg-blue-50 border border-blue-200 text-blue-800 rounded-lg px-4 py-3 text-sm">
          {message}
        </div>
      )}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm">
          {error}
        </div>
      )}

      <div className="grid gap-4">
        {UPLOAD_CONFIG.map((cfg) => (
          <UploadZone
            key={cfg.key}
            label={cfg.label}
            description={cfg.description}
            uploaded={status?.tables[cfg.key]?.uploaded ?? false}
            rowCount={status?.tables[cfg.key]?.row_count}
            loading={loadingTable === cfg.key}
            onUpload={(file) => handleUpload(cfg.key, file)}
          />
        ))}
      </div>

      <div className="flex justify-end">
        <button
          onClick={handleValidate}
          disabled={!status?.all_uploaded || validating}
          className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {validating ? "검증 중..." : "유효성 검사 실행"}
        </button>
      </div>

      {validation && (
        <ValidationResults
          valid={validation.valid}
          errors={validation.errors}
          warnings={validation.warnings}
          summary={validation.summary}
          error_count_by_file={validation.error_count_by_file}
          truncated={validation.truncated}
        />
      )}
    </div>
  );
}
