import axios from "axios";
import type {
  DashboardSummary,
  DataPage,
  ReportResponse,
  UploadStatus,
  ValidationResult,
} from "../types";

const api = axios.create({
  baseURL: "/api",
});

export async function getUploadStatus(): Promise<UploadStatus> {
  const { data } = await api.get<UploadStatus>("/upload/status");
  return data;
}

export async function uploadTable(table: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  const { data } = await api.post(`/upload/${table}`, form);
  return data;
}

export async function loadSampleData() {
  const { data } = await api.post("/upload/sample");
  return data;
}

export async function validateData(): Promise<ValidationResult> {
  const { data } = await api.post<ValidationResult>("/validate");
  return data;
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const { data } = await api.get<DashboardSummary>("/dashboard/summary");
  return data;
}

export async function getTableData(
  table: string,
  page = 1,
  search = ""
): Promise<DataPage> {
  const { data } = await api.get<DataPage>(`/data/${table}`, {
    params: { page, search, page_size: 50 },
  });
  return data;
}

export async function generateReport(): Promise<ReportResponse> {
  const { data } = await api.post<ReportResponse>("/report/generate");
  return data;
}

export async function getLatestReport(): Promise<ReportResponse> {
  const { data } = await api.get<ReportResponse>("/report/latest");
  return data;
}

export async function downloadReportFile(format: "md" | "pdf" | "docx"): Promise<Blob> {
  const { data } = await api.get<Blob>(`/report/download/${format}`, {
    responseType: "blob",
  });
  return data;
}

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) return detail.map((d) => d.msg).join(", ");
  }
  if (error instanceof Error) return error.message;
  return "알 수 없는 오류가 발생했습니다.";
}
