import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import {
  downloadReportFile,
  generateReport,
  getErrorMessage,
  getLatestReport,
} from "../api/client";
import EmptyState from "../components/EmptyState";
import type { UploadStatus } from "../types";

type OutletContext = {
  status: UploadStatus | null;
};

export default function Report() {
  const { status } = useOutletContext<OutletContext>();
  const [content, setContent] = useState<string>("");
  const [generatedAt, setGeneratedAt] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!status?.validated || !status.has_report) return;
    getLatestReport()
      .then((r) => {
        setContent(r.content);
        setGeneratedAt(r.generated_at);
      })
      .catch(() => {});
  }, [status?.validated, status?.has_report]);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await generateReport();
      setContent(result.content);
      setGeneratedAt(result.generated_at);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async (format: "md" | "pdf" | "docx") => {
    try {
      const blob = await downloadReportFile(format);
      const ext = format === "docx" ? "docx" : format;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `경영분석보고서_${new Date().toISOString().slice(0, 10)}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (!status?.validated) {
    return (
      <EmptyState
        title="분석보고서를 생성할 수 없습니다"
        message="먼저 데이터입력에서 CSV 4개를 업로드하고 유효성 검사를 완료해 주세요."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">분석보고서</h2>
          <p className="text-slate-500 mt-1">
            Gemini AI가 ERP 데이터를 분석하여 경영분석보고서를 생성합니다.
          </p>
          {generatedAt && (
            <p className="text-xs text-slate-400 mt-2">
              생성 시각: {new Date(generatedAt).toLocaleString("ko-KR")}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          {content && (
            <>
              <button
                onClick={handleCopy}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium hover:bg-slate-100"
              >
                {copied ? "복사됨" : "복사"}
              </button>
              <button
                onClick={() => handleDownload("md")}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium hover:bg-slate-100"
              >
                Markdown
              </button>
              <button
                onClick={() => handleDownload("pdf")}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium hover:bg-slate-100"
              >
                PDF
              </button>
              <button
                onClick={() => handleDownload("docx")}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium hover:bg-slate-100"
              >
                Word
              </button>
            </>
          )}
          <button
            onClick={handleGenerate}
            disabled={loading}
            className="px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "생성 중..." : content ? "보고서 재생성" : "보고서 생성"}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-sm">
          {error}
        </div>
      )}

      {loading && (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <div className="inline-block w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-500 mt-4">Gemini가 경영분석보고서를 작성하고 있습니다...</p>
        </div>
      )}

      {!loading && !content && (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center shadow-sm">
          <p className="text-slate-500">보고서 생성 버튼을 클릭하여 AI 경영분석보고서를 만드세요.</p>
        </div>
      )}

      {!loading && content && (
        <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-sm markdown-body">
          <ReactMarkdown>{content}</ReactMarkdown>
        </div>
      )}
    </div>
  );
}
