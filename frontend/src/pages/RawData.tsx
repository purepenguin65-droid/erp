import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { getErrorMessage, getTableData } from "../api/client";
import DataTable from "../components/DataTable";
import EmptyState from "../components/EmptyState";
import type { DataPage, UploadStatus } from "../types";

const TABS = [
  { key: "customers", label: "고객" },
  { key: "products", label: "상품" },
  { key: "sales_orders", label: "주문" },
  { key: "sales_order_items", label: "주문상세" },
];

type OutletContext = {
  status: UploadStatus | null;
};

export default function RawData() {
  const { status } = useOutletContext<OutletContext>();
  const [activeTab, setActiveTab] = useState("customers");
  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<DataPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!status?.validated) return;
    setLoading(true);
    setError(null);
    getTableData(activeTab, page, search)
      .then(setData)
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [status?.validated, activeTab, page, search]);

  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    setPage(1);
    setSearch("");
    setSearchInput("");
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput);
  };

  if (!status?.validated) {
    return (
      <EmptyState
        title="원본데이터를 표시할 수 없습니다"
        message="먼저 데이터입력에서 CSV 4개를 업로드하고 유효성 검사를 완료해 주세요."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">원본데이터</h2>
        <p className="text-slate-500 mt-1">업로드된 ERP CSV 데이터를 조회합니다.</p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-1">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => handleTabChange(tab.key)}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${
              activeTab === tab.key
                ? "bg-white text-blue-600 border border-b-0 border-slate-200 -mb-px"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          type="text"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="검색어 입력..."
          className="flex-1 max-w-md px-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          type="submit"
          className="px-4 py-2 bg-slate-800 text-white rounded-lg text-sm font-medium hover:bg-slate-900"
        >
          검색
        </button>
      </form>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm">
          {error}
        </div>
      )}

      {loading && <div className="text-center py-12 text-slate-500">데이터 로딩 중...</div>}

      {!loading && data && (
        <DataTable
          columns={data.columns}
          rows={data.rows}
          page={data.page}
          totalPages={data.total_pages}
          total={data.total}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}
