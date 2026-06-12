import type { ValidationErrorItem } from "../types";

const TABLE_LABELS: Record<string, string> = {
  customers: "고객",
  products: "상품",
  sales_orders: "주문",
  sales_order_items: "주문상세",
};

const TABLE_FILES: Record<string, string> = {
  customers: "customers.csv",
  products: "products.csv",
  sales_orders: "sales_orders.csv",
  sales_order_items: "sales_order_items.csv",
};

const FILE_ORDER = [
  "customers.csv",
  "products.csv",
  "sales_orders.csv",
  "sales_order_items.csv",
];

interface ValidationResultsProps {
  errors: ValidationErrorItem[];
  warnings: ValidationErrorItem[];
  summary: Record<string, number>;
  error_count_by_file?: Record<string, number>;
  truncated?: boolean;
  valid: boolean;
}

function groupByFile(errors: ValidationErrorItem[]) {
  const groups: Record<string, ValidationErrorItem[]> = {};
  FILE_ORDER.forEach((f) => { groups[f] = []; });
  errors.forEach((e) => {
    const file = e.file || TABLE_FILES[e.table] || e.table;
    if (!groups[file]) groups[file] = [];
    groups[file].push(e);
  });
  return groups;
}

export default function ValidationResults({
  errors,
  warnings,
  summary,
  error_count_by_file = {},
  truncated = false,
  valid,
}: ValidationResultsProps) {
  const hardErrors = errors.filter((e) => e.severity === "error");
  const allIssues = [...hardErrors, ...warnings];
  const totalErrors = Object.values(error_count_by_file).reduce((a, b) => a + b, 0);
  const issueCount = totalErrors || allIssues.length;
  const grouped = groupByFile(allIssues);

  return (
    <div className="space-y-4">
      <div
        className={`rounded-xl p-4 border ${
          valid
            ? "bg-green-50 border-green-200 text-green-800"
            : "bg-red-50 border-red-200 text-red-800"
        }`}
      >
        <p className="font-semibold">
          {valid ? "유효성 검사 통과" : `유효성 검사 실패 (총 ${issueCount}건)`}
        </p>
        <div className="flex flex-wrap gap-4 mt-2 text-sm">
          {Object.entries(summary).map(([table, count]) => (
            <span key={table}>
              {TABLE_FILES[table] || table}: {count.toLocaleString()}행
            </span>
          ))}
        </div>
        {truncated && (
          <p className="mt-2 text-sm">
            일부 오류만 표시됩니다. 전체 {totalErrors}건 중 상세 {hardErrors.length}건을 확인할 수 있습니다.
          </p>
        )}
        {!valid && allIssues.length > 0 && (
          <ul className="mt-3 text-sm space-y-1 list-disc pl-5">
            {allIssues.slice(0, 5).map((err, i) => (
              <li key={i}>
                {err.severity === "warning" ? "[경고] " : "[오류] "}
                {err.file || TABLE_FILES[err.table]} {err.row != null ? `${err.row}행` : ""}
                {err.column ? ` [${err.column}]` : ""}
                {err.value ? ` "${err.value}"` : ""} — {err.message}
              </li>
            ))}
            {issueCount > 5 && <li>… 외 {issueCount - 5}건 (아래 표 참고)</li>}
          </ul>
        )}
      </div>

      {!valid && allIssues.length > 0 && (
        <div className="bg-white rounded-xl border border-red-200 overflow-hidden">
          <div className="px-4 py-3 bg-red-50 border-b border-red-200">
            <h4 className="font-semibold text-red-800">오류/경고 위치 요약</h4>
          </div>
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 sticky top-0">
                <tr>
                  <th className="px-4 py-2 text-left">파일</th>
                  <th className="px-4 py-2 text-left">행</th>
                  <th className="px-4 py-2 text-left">컬럼</th>
                  <th className="px-4 py-2 text-left">문제 값</th>
                  <th className="px-4 py-2 text-left">내용</th>
                </tr>
              </thead>
              <tbody>
                {allIssues.map((err, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-4 py-2">{err.file || TABLE_FILES[err.table] || err.table}</td>
                    <td className="px-4 py-2">{err.row != null ? `${err.row}행` : "-"}</td>
                    <td className="px-4 py-2">{err.column ?? "-"}</td>
                    <td className="px-4 py-2">{err.value ?? "-"}</td>
                    <td className="px-4 py-2">{err.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!valid && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {FILE_ORDER.map((file) => {
            const cnt = error_count_by_file[file] || 0;
            return (
              <div
                key={file}
                className={`rounded-xl border p-3 ${
                  cnt > 0 ? "bg-red-50 border-red-200" : "bg-green-50 border-green-200"
                }`}
              >
                <p className="text-sm font-semibold text-slate-700">{file}</p>
                <p className={`text-xs mt-1 ${cnt > 0 ? "text-red-800 font-medium" : "text-green-800"}`}>
                  {cnt > 0 ? `오류 ${cnt}건` : "오류 없음"}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {FILE_ORDER.map((file) => {
        const fileErrors = grouped[file] || [];
        if (!fileErrors.length) return null;
        return (
          <div key={file} className="bg-white rounded-xl border border-red-200 overflow-hidden">
            <div className="px-4 py-3 bg-red-50 border-b border-red-200">
              <h4 className="font-semibold text-red-800">
                {file} — 오류 {error_count_by_file[file] || fileErrors.length}건
              </h4>
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 sticky top-0">
                  <tr>
                    <th className="px-4 py-2 text-left">행</th>
                    <th className="px-4 py-2 text-left">컬럼</th>
                    <th className="px-4 py-2 text-left">문제 값</th>
                    <th className="px-4 py-2 text-left">오류 내용</th>
                  </tr>
                </thead>
                <tbody>
                  {fileErrors.map((err, i) => (
                    <tr key={i} className="border-t border-slate-100">
                      <td className="px-4 py-2">{err.row != null ? `${err.row}행` : "-"}</td>
                      <td className="px-4 py-2">{err.column ?? "-"}</td>
                      <td className="px-4 py-2">{err.value ?? "-"}</td>
                      <td className="px-4 py-2">{err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}

      {warnings.length > 0 && (
        <div className="bg-white rounded-xl border border-yellow-200 overflow-hidden">
          <div className="px-4 py-3 bg-yellow-50 border-b border-yellow-200">
            <h4 className="font-semibold text-yellow-800">경고 ({warnings.length}건)</h4>
          </div>
          <div className="overflow-x-auto max-h-48">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-2 text-left">파일</th>
                  <th className="px-4 py-2 text-left">행</th>
                  <th className="px-4 py-2 text-left">컬럼</th>
                  <th className="px-4 py-2 text-left">문제 값</th>
                  <th className="px-4 py-2 text-left">경고 내용</th>
                </tr>
              </thead>
              <tbody>
                {warnings.map((w, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-4 py-2">{w.file || TABLE_FILES[w.table] || w.table}</td>
                    <td className="px-4 py-2">{w.row != null ? `${w.row}행` : "-"}</td>
                    <td className="px-4 py-2">{w.column ?? "-"}</td>
                    <td className="px-4 py-2">{w.value ?? "-"}</td>
                    <td className="px-4 py-2">{w.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
