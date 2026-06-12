import { NavLink, Outlet } from "react-router-dom";
import { useEffect, useState } from "react";
import { getUploadStatus } from "./api/client";
import type { UploadStatus } from "./types";

const navItems = [
  { to: "/", label: "데이터입력", end: true },
  { to: "/dashboard", label: "대시보드" },
  { to: "/report", label: "분석보고서" },
  { to: "/raw-data", label: "원본데이터" },
];

export default function Layout() {
  const [status, setStatus] = useState<UploadStatus | null>(null);

  useEffect(() => {
    const load = () => getUploadStatus().then(setStatus).catch(() => setStatus(null));
    load();
    const interval = setInterval(load, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen flex">
      <aside className="w-64 bg-slate-900 text-white flex flex-col">
        <div className="p-6 border-b border-slate-700">
          <h1 className="text-lg font-bold">ERP 분석</h1>
          <p className="text-slate-400 text-sm mt-1">경영 대시보드 &amp; 보고서</p>
        </div>
        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `block px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-blue-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        {status && (
          <div className="p-4 border-t border-slate-700 text-xs space-y-2">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  status.all_uploaded ? "bg-green-400" : "bg-yellow-400"
                }`}
              />
              <span className="text-slate-300">
                {status.all_uploaded ? "업로드 완료" : "업로드 대기"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  status.validated ? "bg-green-400" : "bg-slate-500"
                }`}
              />
              <span className="text-slate-300">
                {status.validated ? "검증 완료" : "검증 필요"}
              </span>
            </div>
          </div>
        )}
      </aside>
      <main className="flex-1 overflow-auto">
        <header className="bg-white border-b border-slate-200 px-8 py-4">
          <h2 className="text-xl font-semibold text-slate-800">ERP 데이터 분석 시스템</h2>
        </header>
        <div className="p-8">
          <Outlet context={{ status, refreshStatus: () => getUploadStatus().then(setStatus) }} />
        </div>
      </main>
    </div>
  );
}
