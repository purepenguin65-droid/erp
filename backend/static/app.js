const UPLOAD_CONFIG = [
  { key: "customers", label: "고객 (customers.csv)", desc: "customer_id, customer_name, customer_type, city, tier 등" },
  { key: "products", label: "상품 (products.csv)", desc: "product_id, product_name, category, brand, unit_price_krw 등" },
  { key: "sales_orders", label: "주문 (sales_orders.csv)", desc: "order_no, customer_id, order_date, channel, total_amount_krw 등" },
  { key: "sales_order_items", label: "주문상세 (sales_order_items.csv)", desc: "order_item_id, order_no, product_id, qty, amount_krw 등" },
];

const RAW_TABS = [
  { key: "customers", label: "고객" },
  { key: "products", label: "상품" },
  { key: "sales_orders", label: "주문" },
  { key: "sales_order_items", label: "주문상세" },
];

const CHART_COLORS = ["#2563eb", "#7c3aed", "#0891b2", "#059669", "#d97706", "#dc2626", "#6366f1", "#0d9488", "#ca8a04", "#be185d"];

const TABLE_LABELS = {
  customers: "고객",
  products: "상품",
  sales_orders: "주문",
  sales_order_items: "주문상세",
};

const TABLE_FILES = {
  customers: "customers.csv",
  products: "products.csv",
  sales_orders: "sales_orders.csv",
  sales_order_items: "sales_order_items.csv",
};

const FILE_ORDER = ["customers.csv", "products.csv", "sales_orders.csv", "sales_order_items.csv"];

let lastValidationResult = null;

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function tableLabel(name) {
  return TABLE_LABELS[name] || name;
}

let appStatus = null;
let chartInstances = [];
let rawState = { tab: "customers", page: 1, search: "" };
let reportContent = "";
let geminiConfigured = null;

async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = typeof data.detail === "string" ? data.detail : "요청 처리 중 오류가 발생했습니다.";
    throw new Error(msg);
  }
  return data;
}

function setReportDownloadButtons(visible) {
  ["btn-copy", "btn-download-md", "btn-download-pdf", "btn-download-docx"].forEach((id) => {
    document.getElementById(id).classList.toggle("hidden", !visible);
  });
}

async function downloadReport(format) {
  if (!reportContent) {
    showAlert("report-message", "먼저 보고서를 생성해 주세요.", "error");
    return;
  }

  const labels = { md: "Markdown", pdf: "PDF", docx: "Word" };
  showAlert("report-message", `${labels[format] || format} 파일을 준비하고 있습니다...`, "info");

  try {
    const res = await fetch(`/api/report/download/${format}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(typeof data.detail === "string" ? data.detail : "다운로드에 실패했습니다.");
    }

    const blob = await res.blob();
    const date = new Date().toISOString().slice(0, 10);
    const ext = format === "docx" ? "docx" : format;
    const filename = `경영분석보고서_${date}.${ext}`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    showAlert("report-message", `${labels[format] || format} 다운로드가 완료되었습니다.`, "success");
  } catch (err) {
    showAlert("report-message", err.message, "error");
  }
}

function formatKrw(n) {
  return `${Number(n).toLocaleString()}원`;
}

function showAlert(containerId, message, type = "info") {
  const el = document.getElementById(containerId);
  if (!message) { el.innerHTML = ""; return; }
  el.innerHTML = `<div class="alert alert-${type}">${message}</div>`;
}

function formatRow(row) {
  return row != null && row !== "" ? `${row}행` : "-";
}

function errorFile(err) {
  return err.file || TABLE_FILES[err.table] || err.table;
}

function formatErrorLocation(err) {
  const file = errorFile(err);
  const row = formatRow(err.row);
  const col = err.column ? `[${err.column}]` : "";
  const val = err.value ? `"${err.value}"` : "";
  return `${file} ${row} ${col} ${val}`.replace(/\s+/g, " ").trim();
}

function formatErrorPreview(errors, limit = 5) {
  if (!errors.length) return "";
  const lines = errors.slice(0, limit).map((e) => {
    const kind = e.severity === "warning" ? "[경고]" : "[오류]";
    return `• ${kind} ${formatErrorLocation(e)} — ${e.message}`;
  });
  const listed = errors.length;
  if (listed > limit) {
    lines.push(`… 외 ${listed - limit}건`);
  }
  return lines.map((line) => escapeHtml(line)).join("<br>");
}

function renderErrorTableRows(errors, showFile = true) {
  return errors.map((e) => {
    const fileCell = showFile
      ? `<td>${escapeHtml(errorFile(e))}</td>`
      : "";
    return `<tr>${fileCell}
      <td>${formatRow(e.row)}</td>
      <td>${escapeHtml(e.column ?? "-")}</td>
      <td>${escapeHtml(e.value ?? "-")}</td>
      <td>${escapeHtml(e.message)}</td>
    </tr>`;
  }).join("");
}

function renderErrorTableHeader(showFile = true) {
  const fileCol = showFile ? "<th>파일</th>" : "";
  return `<tr>${fileCol}<th>행</th><th>컬럼</th><th>문제 값</th><th>오류 내용</th></tr>`;
}

function getErrorCountForTable(tableKey) {
  const file = TABLE_FILES[tableKey];
  if (!lastValidationResult?.error_count_by_file || !file) return 0;
  return lastValidationResult.error_count_by_file[file] || 0;
}

function groupErrorsByFile(errors) {
  const groups = {};
  FILE_ORDER.forEach((f) => { groups[f] = []; });
  errors.forEach((e) => {
    const file = e.file || TABLE_FILES[e.table] || e.table;
    if (!groups[file]) groups[file] = [];
    groups[file].push(e);
  });
  return groups;
}

function renderErrorTableRowsGrouped(errors) {
  return renderErrorTableRows(errors, false);
}

function renderWarningTableRows(warnings) {
  return warnings.map((w) => `<tr>
    <td>${escapeHtml(errorFile(w))}</td>
    <td>${formatRow(w.row)}</td>
    <td>${escapeHtml(w.column ?? "-")}</td>
    <td>${escapeHtml(w.value ?? "-")}</td>
    <td>${escapeHtml(w.message)}</td>
  </tr>`).join("");
}

function renderValidationErrorPanel(title, message, errors = null) {
  let body = message
    ? `<div class="validation-panel-body">${message}</div>`
    : "";
  if (errors && errors.length) {
    body += `<div class="validation-table"><table>
      <thead>${renderErrorTableHeader(true)}</thead>
      <tbody>${renderErrorTableRows(errors, true)}</tbody>
    </table></div>`;
  }
  return `<div class="card validation-panel" style="margin-top:16px;padding:0;overflow:hidden">
    <div class="validation-panel-header validation-panel-header-error">${escapeHtml(title)}</div>
    ${body}
  </div>`;
}

function emptyState(title, message) {
  return `<div class="card empty-state"><h3>${title}</h3><p>${message}</p><button class="btn btn-primary" onclick="showPage('input')">데이터입력으로 이동</button></div>`;
}

function destroyCharts() {
  chartInstances.forEach((c) => c.destroy());
  chartInstances = [];
}

let uploadZonesBound = false;

function renderUploadZones() {
  const container = document.getElementById("upload-zones");
  container.innerHTML = UPLOAD_CONFIG.map((cfg) => {
    const tableStatus = appStatus?.tables?.[cfg.key];
    const uploaded = tableStatus?.uploaded;
    const count = tableStatus?.row_count;
    const loadedFilename = tableStatus?.filename;
    const source = tableStatus?.source;
    const sourceLabel = source === "sample" ? "샘플 데이터" : "직접 업로드";
    const errorCount = getErrorCountForTable(cfg.key);
    const hasError = errorCount > 0;
    const fileName = TABLE_FILES[cfg.key];
    return `
      <div class="upload-zone ${uploaded ? "uploaded" : ""} ${hasError ? "has-error" : ""}" data-table="${cfg.key}">
        <div class="upload-header">
          <div>
            <h3>${cfg.label}${hasError ? `<span class="file-error-badge">오류 ${errorCount}건</span>` : ""}</h3>
            <p>${cfg.desc}</p>
            ${uploaded ? `<p class="upload-count">${count.toLocaleString()}행 · ${escapeHtml(loadedFilename || fileName)} · ${sourceLabel}</p>` : ""}
          </div>
          <label class="btn btn-primary" style="cursor:pointer">
            ${uploaded ? "다시 선택" : "CSV 선택"}
            <input type="file" accept=".csv" class="hidden" data-upload="${cfg.key}" style="display:none" />
          </label>
        </div>
      </div>`;
  }).join("");

  if (!uploadZonesBound) {
    container.addEventListener("change", async (e) => {
      const input = e.target;
      if (!input.matches("input[data-upload]")) return;
      const file = input.files?.[0];
      if (!file) return;
      const table = input.dataset.upload;
      try {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch(`/api/upload/${table}`, { method: "POST", body: form });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "업로드 실패");
        showAlert(
          "input-message",
          `${data.message} (서버에서 읽은 행 수: ${Number(data.row_count).toLocaleString()}행)`,
          "info"
        );
        lastValidationResult = null;
        await refreshStatus();
      } catch (err) {
        showAlert("input-message", err.message, "error");
      }
      input.value = "";
    });
    uploadZonesBound = true;
  }
}

function renderValidation(result) {
  const container = document.getElementById("validation-result");
  lastValidationResult = result;
  if (!result) { container.innerHTML = ""; return; }

  const hardErrors = (result.errors || []).filter((e) => e.severity === "error");
  const warnings = result.warnings || [];
  const allIssues = [...hardErrors, ...warnings];
  const countByFile = result.error_count_by_file || {};
  const totalErrors = Object.values(countByFile).reduce((a, b) => a + b, 0);
  const issueCount = totalErrors || allIssues.length;
  const summaryHtml = Object.entries(result.summary || {})
    .map(([k, v]) => `${TABLE_FILES[k] || k}: ${Number(v).toLocaleString()}행`)
    .join(" · ");

  let alertClass = result.valid ? "alert-success" : "alert-error";
  let alertTitle = result.valid
    ? "유효성 검사 통과"
    : `유효성 검사 실패 (총 ${issueCount}건)`;

  let html = `
    <div class="alert ${alertClass}">
      <strong>${alertTitle}</strong>
      <div style="margin-top:8px;font-size:13px">${summaryHtml}</div>
      ${result.truncated ? `<div style="margin-top:8px;font-size:13px">일부 오류만 표시됩니다. 전체 ${issueCount}건 중 상세 ${hardErrors.length}건을 확인할 수 있습니다.</div>` : ""}
      ${!result.valid && allIssues.length ? `<div style="margin-top:10px;font-size:13px;line-height:1.6">${formatErrorPreview(allIssues, 5)}</div>` : ""}
    </div>`;

  if (!result.valid) {
    html += `<div class="file-summary-grid" style="margin-top:16px">`;
    FILE_ORDER.forEach((file) => {
      const cnt = countByFile[file] || 0;
      html += `<div class="card file-summary-card ${cnt > 0 ? "file-summary-error" : "file-summary-ok"}">
        <div class="file-summary-name">${escapeHtml(file)}</div>
        <div class="file-summary-count">${cnt > 0 ? `오류 ${cnt}건` : "오류 없음"}</div>
      </div>`;
    });
    html += `</div>`;
  }

  if (!result.valid && allIssues.length) {
    html += `<div class="card validation-panel" style="margin-top:16px;padding:0;overflow:hidden">
      <div class="validation-panel-header validation-panel-header-error">오류/경고 위치 요약 (${allIssues.length}건 표시)</div>
      <div class="validation-table"><table>
        <thead>${renderErrorTableHeader(true)}</thead>
        <tbody>${renderErrorTableRows(allIssues, true)}</tbody>
      </table></div></div>`;

    const grouped = groupErrorsByFile(allIssues);
    FILE_ORDER.forEach((file) => {
      const fileErrors = grouped[file] || [];
      if (!fileErrors.length) return;
      html += `<div class="card validation-file-group" style="margin-top:16px;padding:0;overflow:hidden">
        <div class="validation-panel-header validation-panel-header-error">${escapeHtml(file)} — 오류 ${countByFile[file] || fileErrors.length}건</div>
        <div class="validation-table"><table>
          <thead>${renderErrorTableHeader(false)}</thead>
          <tbody>${renderErrorTableRowsGrouped(fileErrors)}</tbody>
        </table></div>
      </div>`;
    });
  } else if (!result.valid) {
    html += renderValidationErrorPanel(
      "오류 발생",
      "유효성 검사에 실패했지만 표시할 상세 오류가 없습니다. CSV 형식을 확인해 주세요."
    );
  }

  if (warnings.length) {
    html += `<div class="card validation-panel" style="margin-top:16px;padding:0;overflow:hidden">
      <div class="validation-panel-header validation-panel-header-warning">경고 (${warnings.length}건)</div>
      <div class="validation-table"><table>
        <thead><tr><th>파일</th><th>행</th><th>컬럼</th><th>문제 값</th><th>경고 내용</th></tr></thead>
        <tbody>${renderWarningTableRows(warnings)}</tbody>
      </table></div></div>`;
  }

  container.innerHTML = html;
  renderUploadZones();
  if (!result.valid) {
    container.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function updateStatusBar() {
  const uploaded = appStatus?.all_uploaded;
  const vr = appStatus?.validation_result;
  const validated = appStatus?.validated;

  document.getElementById("status-upload-dot").className = `dot ${uploaded ? "dot-green" : "dot-yellow"}`;
  document.getElementById("status-upload-text").textContent = uploaded ? "업로드 완료" : "업로드 대기";

  let validDot = "dot-gray";
  let validText = "검증 필요";
  if (vr) {
    if (validated) {
      validDot = "dot-green";
      validText = "검증 완료";
    } else {
      validDot = "dot-yellow";
      validText = "검증 실패";
    }
  }
  document.getElementById("status-valid-dot").className = `dot ${validDot}`;
  document.getElementById("status-valid-text").textContent = validText;
  document.getElementById("btn-validate").disabled = !uploaded;
}

async function refreshStatus() {
  appStatus = await api("/upload/status");
  if (appStatus.validation_result) {
    lastValidationResult = appStatus.validation_result;
  }
  updateStatusBar();
  renderUploadZones();
  renderValidation(appStatus.validation_result);
}

function makeChart(canvasId, type, labels, values, title) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return;
  const chart = new Chart(ctx, {
    type,
    data: {
      labels,
      datasets: [{
        label: title,
        data: values,
        backgroundColor: type === "pie" ? CHART_COLORS : "#2563eb",
        borderColor: type === "line" ? "#2563eb" : undefined,
        tension: 0.3,
        borderRadius: type === "bar" ? 4 : 0,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: type === "pie" },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.label || ""}: ${Number(ctx.raw).toLocaleString()}원`,
          },
        },
      },
      scales: type === "pie" ? {} : {
        y: {
          ticks: {
            callback: (v) => v >= 100000000 ? `${(v / 100000000).toFixed(1)}억` : v >= 10000 ? `${Math.round(v / 10000)}만` : v,
          },
        },
      },
    },
  });
  chartInstances.push(chart);
}

async function loadDashboard() {
  const container = document.getElementById("dashboard-content");
  if (!appStatus?.validated) {
    container.innerHTML = emptyState("대시보드를 표시할 수 없습니다", "먼저 데이터입력에서 CSV 4개를 업로드하고 유효성 검사를 완료해 주세요.");
    return;
  }

  container.innerHTML = `<div class="loading"><div class="spinner"></div><p style="margin-top:16px">대시보드 로딩 중...</p></div>`;

  try {
    const data = await api("/dashboard/summary");
    const { kpis, charts } = data;
    destroyCharts();

    container.innerHTML = `
      <div class="grid-6" style="margin-bottom:24px">
        <div class="card kpi-card"><div class="kpi-title">총 매출</div><div class="kpi-value">${formatKrw(kpis.total_revenue)}</div><div class="kpi-sub">취소·반품 제외</div></div>
        <div class="card kpi-card"><div class="kpi-title">주문 건수</div><div class="kpi-value">${kpis.order_count.toLocaleString()}</div></div>
        <div class="card kpi-card"><div class="kpi-title">평균 객단가</div><div class="kpi-value">${formatKrw(kpis.avg_order_value)}</div></div>
        <div class="card kpi-card"><div class="kpi-title">활성 고객</div><div class="kpi-value">${kpis.active_customers.toLocaleString()}</div></div>
        <div class="card kpi-card"><div class="kpi-title">총 이익(추정)</div><div class="kpi-value">${formatKrw(kpis.total_profit)}</div></div>
        <div class="card kpi-card"><div class="kpi-title">이익률</div><div class="kpi-value">${kpis.profit_margin_pct}%</div></div>
      </div>
      <div class="grid-2">
        ${chartCard("chart-monthly", "월별 매출 추이")}
        ${chartCard("chart-channel", "채널별 매출")}
        ${chartCard("chart-payment", "결제수단별 매출")}
        ${chartCard("chart-category", "카테고리별 매출")}
        ${chartCard("chart-status", "주문 상태 분포")}
        ${chartCard("chart-tier", "고객 등급별 매출")}
        ${chartCard("chart-top", "TOP 10 상품")}
        ${chartCard("chart-city", "지역별 매출")}
      </div>`;

    const chartDefs = [
      ["chart-monthly", "line", charts.monthly_revenue],
      ["chart-channel", "pie", charts.channel_revenue],
      ["chart-payment", "bar", charts.payment_revenue],
      ["chart-category", "bar", charts.category_revenue],
      ["chart-status", "pie", charts.status_distribution],
      ["chart-tier", "bar", charts.tier_revenue],
      ["chart-top", "bar", charts.top_products],
      ["chart-city", "bar", charts.city_revenue],
    ];

    chartDefs.forEach(([id, type, items]) => {
      makeChart(id, type, items.map((i) => i.name), items.map((i) => i.value), "매출");
    });
  } catch (err) {
    container.innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
}

function chartCard(id, title) {
  return `<div class="card chart-card"><h3>${title}</h3><div class="chart-wrap"><canvas id="${id}"></canvas></div></div>`;
}

async function loadRawData() {
  const container = document.getElementById("raw-content");
  if (!appStatus?.validated) {
    container.innerHTML = emptyState("원본데이터를 표시할 수 없습니다", "먼저 데이터입력에서 CSV 4개를 업로드하고 유효성 검사를 완료해 주세요.");
    return;
  }

  container.innerHTML = `
    <div class="tabs">${RAW_TABS.map((t) => `<button class="tab-btn ${rawState.tab === t.key ? "active" : ""}" data-tab="${t.key}">${t.label}</button>`).join("")}</div>
    <form class="search-row" id="raw-search-form">
      <input type="text" id="raw-search-input" placeholder="검색어 입력..." value="${rawState.search}" />
      <button type="submit" class="btn btn-dark">검색</button>
    </form>
    <div id="raw-table"><div class="loading"><div class="spinner"></div></div></div>`;

  container.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      rawState.tab = btn.dataset.tab;
      rawState.page = 1;
      rawState.search = "";
      loadRawData();
    });
  });

  document.getElementById("raw-search-form").addEventListener("submit", (e) => {
    e.preventDefault();
    rawState.search = document.getElementById("raw-search-input").value;
    rawState.page = 1;
    fetchRawTable();
  });

  await fetchRawTable();
}

async function fetchRawTable() {
  const tableEl = document.getElementById("raw-table");
  try {
    const params = new URLSearchParams({ page: rawState.page, search: rawState.search, page_size: 50 });
    const data = await api(`/data/${rawState.tab}?${params}`);
    tableEl.innerHTML = `
      <div class="card" style="padding:0;overflow:hidden">
        <div class="table-wrap"><table>
          <thead><tr>${data.columns.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
          <tbody>${data.rows.map((row) => `<tr>${data.columns.map((c) => `<td>${row[c] ?? ""}</td>`).join("")}</tr>`).join("")}</tbody>
        </table></div>
        <div class="table-footer">
          <span>총 ${data.total.toLocaleString()}행</span>
          <div class="pagination">
            <button class="btn btn-secondary" id="raw-prev" ${data.page <= 1 ? "disabled" : ""}>이전</button>
            <span>${data.page} / ${data.total_pages}</span>
            <button class="btn btn-secondary" id="raw-next" ${data.page >= data.total_pages ? "disabled" : ""}>다음</button>
          </div>
        </div>
      </div>`;

    document.getElementById("raw-prev")?.addEventListener("click", () => { rawState.page--; fetchRawTable(); });
    document.getElementById("raw-next")?.addEventListener("click", () => { rawState.page++; fetchRawTable(); });
  } catch (err) {
    tableEl.innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
}

async function resolveGeminiConfigured() {
  if (typeof appStatus?.gemini_configured === "boolean") {
    return appStatus.gemini_configured;
  }
  try {
    const res = await fetch("/api/health");
    const data = await res.json().catch(() => ({}));
    if (res.ok && typeof data.gemini_configured === "boolean") {
      return data.gemini_configured;
    }
  } catch (_) {}
  return null;
}

async function loadReport() {
  const container = document.getElementById("report-content");
  if (!appStatus?.validated) {
    container.innerHTML = emptyState("분석보고서를 생성할 수 없습니다", "먼저 데이터입력에서 CSV 4개를 업로드하고 유효성 검사를 완료해 주세요.");
    document.getElementById("btn-copy").classList.add("hidden");
    setReportDownloadButtons(false);
    return;
  }

  geminiConfigured = await resolveGeminiConfigured();
  if (geminiConfigured === false) {
    showAlert(
      "report-message",
      ".env 파일에 GEMINI_API_KEY를 설정한 뒤 서버를 재시작하고 다시 시도해 주세요.",
      "error"
    );
    document.getElementById("btn-generate").disabled = true;
  } else {
    showAlert("report-message", "", "info");
    document.getElementById("btn-generate").disabled = false;
  }

  if (appStatus.has_report && !reportContent) {
    try {
      const data = await api("/report/latest");
      reportContent = data.content;
      document.getElementById("report-time").textContent = `생성 시각: ${new Date(data.generated_at).toLocaleString("ko-KR")}`;
    } catch (_) {}
  }

  if (reportContent) {
    container.innerHTML = `<div class="card markdown-body">${marked.parse(reportContent)}</div>`;
    setReportDownloadButtons(true);
    document.getElementById("btn-generate").textContent = "보고서 재생성";
  } else {
    container.innerHTML = `<div class="card empty-state"><p>보고서 생성 버튼을 클릭하여 AI 경영분석보고서를 만드세요.</p></div>`;
    setReportDownloadButtons(false);
    document.getElementById("btn-generate").textContent = "보고서 생성";
  }
}

async function generateReport() {
  if (geminiConfigured === false) {
    showAlert("report-message", ".env에 GEMINI_API_KEY를 설정한 뒤 다시 시도해 주세요.", "error");
    return;
  }

  const btn = document.getElementById("btn-generate");
  btn.disabled = true;
  showAlert("report-message", "", "info");
  document.getElementById("report-content").innerHTML = `<div class="card loading"><div class="spinner"></div><p style="margin-top:16px">Gemini가 경영분석보고서를 작성하고 있습니다...</p></div>`;

  try {
    const data = await api("/report/generate", { method: "POST" });
    reportContent = data.content;
    document.getElementById("report-time").textContent = `생성 시각: ${new Date(data.generated_at).toLocaleString("ko-KR")}`;
    await refreshStatus();
    await loadReport();
  } catch (err) {
    showAlert("report-message", err.message, "error");
    await loadReport();
  } finally {
    btn.disabled = false;
  }
}

function showPage(name) {
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.page === name);
  });
  document.querySelectorAll(".page").forEach((page) => {
    page.classList.remove("active");
  });

  const pageMap = { input: "page-input", dashboard: "page-dashboard", report: "page-report", raw: "page-raw" };
  document.getElementById(pageMap[name]).classList.add("active");

  if (name === "dashboard") loadDashboard();
  if (name === "raw") loadRawData();
  if (name === "report") refreshStatus().then(() => loadReport());
}

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => showPage(btn.dataset.page));
});

document.getElementById("btn-sample").addEventListener("click", async () => {
  try {
    const data = await api("/upload/sample", { method: "POST" });
    showAlert("input-message", data.message, "info");
    await refreshStatus();
  } catch (err) {
    showAlert("input-message", err.message, "error");
  }
});

document.getElementById("btn-validate").addEventListener("click", async () => {
  const resultEl = document.getElementById("validation-result");
  try {
    const res = await fetch("/api/validate", { method: "POST" });
    const result = await res.json().catch(() => ({}));
    if (!res.ok && !result.errors) {
      throw new Error(
        typeof result.detail === "string"
          ? result.detail
          : "검증 요청 처리 중 오류가 발생했습니다."
      );
    }

    renderValidation(result);
    await refreshStatus();
    const hardErrors = (result.errors || []).filter((e) => e.severity === "error");
    const totalErrors = Object.values(result.error_count_by_file || {}).reduce(
      (a, b) => a + b,
      0
    ) || hardErrors.length;

    if (result.valid) {
      showAlert("input-message", "유효성 검사를 통과했습니다.", "success");
    } else {
      const allIssues = [...hardErrors, ...(result.warnings || [])];
      const preview = allIssues.length ? formatErrorPreview(allIssues, 5) : "";
      const total = Object.values(result.error_count_by_file || {}).reduce((a, b) => a + b, 0) || allIssues.length;
      showAlert(
        "input-message",
        `<strong>유효성 검사 실패 (${total}건)</strong>${preview ? `<br><br>${preview}` : ""}`,
        "error"
      );
    }
  } catch (err) {
    showAlert("input-message", escapeHtml(err.message), "error");
    resultEl.innerHTML = renderValidationErrorPanel(
      "검증 실행 오류",
      `<p>${escapeHtml(err.message)}</p><p style="margin-top:8px;color:#64748b">파일·행 정보를 확인하려면 CSV 4개를 모두 업로드한 뒤 유효성 검사를 다시 실행해 주세요.</p>`,
      lastValidationResult?.errors?.filter((e) => e.severity === "error") || null
    );
    resultEl.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

document.getElementById("btn-generate").addEventListener("click", generateReport);

document.getElementById("btn-copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(reportContent);
  document.getElementById("btn-copy").textContent = "복사됨";
  setTimeout(() => { document.getElementById("btn-copy").textContent = "복사"; }, 2000);
});

document.getElementById("btn-download-md").addEventListener("click", () => downloadReport("md"));
document.getElementById("btn-download-pdf").addEventListener("click", () => downloadReport("pdf"));
document.getElementById("btn-download-docx").addEventListener("click", () => downloadReport("docx"));

refreshStatus();
