interface DataTableProps {
  columns: string[];
  rows: Record<string, unknown>[];
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
}

export default function DataTable({
  columns,
  rows,
  page,
  totalPages,
  total,
  onPageChange,
}: DataTableProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 sticky top-0">
            <tr>
              {columns.map((col) => (
                <th key={col} className="px-4 py-3 text-left font-medium text-slate-700 whitespace-nowrap">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-t border-slate-100 hover:bg-slate-50">
                {columns.map((col) => (
                  <td key={col} className="px-4 py-2 whitespace-nowrap">
                    {row[col] != null ? String(row[col]) : ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50">
        <span className="text-sm text-slate-500">총 {total.toLocaleString()}행</span>
        <div className="flex items-center gap-2">
          <button
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="px-3 py-1 text-sm rounded border border-slate-300 disabled:opacity-40 hover:bg-white"
          >
            이전
          </button>
          <span className="text-sm text-slate-600">
            {page} / {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="px-3 py-1 text-sm rounded border border-slate-300 disabled:opacity-40 hover:bg-white"
          >
            다음
          </button>
        </div>
      </div>
    </div>
  );
}
