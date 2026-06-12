import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { getDashboardSummary, getErrorMessage } from "../api/client";
import ChartPanel from "../components/ChartPanel";
import EmptyState from "../components/EmptyState";
import KpiCard from "../components/KpiCard";
import type { DashboardSummary, UploadStatus } from "../types";

type OutletContext = {
  status: UploadStatus | null;
};

function formatKrw(value: number) {
  return `${value.toLocaleString()}원`;
}

export default function Dashboard() {
  const { status } = useOutletContext<OutletContext>();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!status?.validated) return;
    setLoading(true);
    getDashboardSummary()
      .then(setData)
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [status?.validated]);

  if (!status?.validated) {
    return (
      <EmptyState
        title="대시보드를 표시할 수 없습니다"
        message="먼저 데이터입력에서 CSV 4개를 업로드하고 유효성 검사를 완료해 주세요."
      />
    );
  }

  if (loading) {
    return <div className="text-center py-20 text-slate-500">대시보드 로딩 중...</div>;
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const { kpis, charts } = data;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">경영 대시보드</h2>
        <p className="text-slate-500 mt-1">검증된 ERP 데이터 기반 핵심 경영 지표</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard title="총 매출" value={formatKrw(kpis.total_revenue)} subtitle="취소 주문 제외" />
        <KpiCard title="주문 건수" value={kpis.order_count.toLocaleString()} />
        <KpiCard title="평균 객단가" value={formatKrw(kpis.avg_order_value)} />
        <KpiCard title="활성 고객" value={kpis.active_customers.toLocaleString()} />
        <KpiCard title="총 이익(추정)" value={formatKrw(kpis.total_profit)} />
        <KpiCard title="이익률" value={`${kpis.profit_margin_pct}%`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartPanel title="월별 매출 추이" data={charts.monthly_revenue} type="line" />
        <ChartPanel title="채널별 매출" data={charts.channel_revenue} type="pie" />
        <ChartPanel title="결제수단별 매출" data={charts.payment_revenue} type="bar" />
        <ChartPanel title="카테고리별 매출" data={charts.category_revenue} type="bar" />
        <ChartPanel title="주문 상태 분포" data={charts.status_distribution} type="pie" />
        <ChartPanel title="고객 등급별 매출" data={charts.tier_revenue} type="bar" />
        <ChartPanel title="TOP 10 상품" data={charts.top_products} type="bar" height={360} />
        <ChartPanel title="지역별 매출" data={charts.city_revenue} type="bar" height={360} />
      </div>
    </div>
  );
}
