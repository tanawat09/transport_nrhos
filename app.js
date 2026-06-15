const data = window.HOSPITAL_DATA;

const state = {
  month: "all",
  quarter: "all",
  group: "all",
  dept: "all",
  trendMode: "volume",
  compareMetric: "netMargin"
};

const colors = {
  blue: "#1f6fb2",
  teal: "#087f8c",
  green: "#23845f",
  amber: "#c47a11",
  red: "#c43c3c",
  violet: "#6556b3",
  gray: "#64748b"
};

const deptById = new Map(data.Dim_Department.map((d) => [d.dept_id, d]));
const calByMonth = new Map(data.Calendar.map((m) => [m.month_id, m]));
const targets = new Map(data.KPI_Targets.map((k) => [k.kpi_code, k]));

function byId(id) {
  return document.getElementById(id);
}

function n(value) {
  return Number(value || 0);
}

function fmt(value, digits = 0) {
  if (!Number.isFinite(value)) return "-";
  return new Intl.NumberFormat("th-TH", { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
}

function money(value) {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${fmt(value / 1_000_000, 1)} ลบ.`;
  return `${fmt(value, 0)} บาท`;
}

function pct(value, digits = 1) {
  if (!Number.isFinite(value)) return "-";
  return `${fmt(value, digits)}%`;
}

function avg(values) {
  const clean = values.filter((v) => Number.isFinite(v));
  return clean.length ? clean.reduce((a, b) => a + b, 0) / clean.length : NaN;
}

function weightedAvg(rows, valueKey, weightKey) {
  let numerator = 0;
  let denominator = 0;
  rows.forEach((r) => {
    const value = Number(r[valueKey]);
    const weight = Number(r[weightKey]);
    if (Number.isFinite(value) && Number.isFinite(weight) && weight > 0) {
      numerator += value * weight;
      denominator += weight;
    }
  });
  return denominator ? numerator / denominator : NaN;
}

function passFilters(row) {
  const dept = deptById.get(row.dept_id);
  const cal = calByMonth.get(row.month_id);
  if (state.month !== "all" && row.month_id !== state.month) return false;
  if (state.quarter !== "all" && cal?.quarter !== state.quarter) return false;
  if (state.group !== "all" && dept?.service_group !== state.group) return false;
  if (state.dept !== "all" && row.dept_id !== state.dept) return false;
  return true;
}

function filtered(table) {
  return table.filter(passFilters);
}

function monthAllowed(monthId) {
  if (state.quarter !== "all" && calByMonth.get(monthId)?.quarter !== state.quarter) return false;
  return true;
}

function summarize(serviceRows, financeRows, qualityRows) {
  const deptMonths = new Set(serviceRows.map((r) => `${r.dept_id}|${r.month_id}`));
  let bedDays = 0;
  serviceRows.forEach((r) => {
    const dept = deptById.get(r.dept_id);
    const cal = calByMonth.get(r.month_id);
    bedDays += n(dept?.bed_capacity) * n(cal?.days_in_month);
  });

  const opd = sum(serviceRows, "opd_visits");
  const er = sum(serviceRows, "er_visits");
  const admissions = sum(serviceRows, "ipd_admissions");
  const discharges = sum(serviceRows, "discharges");
  const inpatientDays = sum(serviceRows, "inpatient_days");
  const revenue = sum(financeRows, "gross_revenue_baht");
  const expense = sum(financeRows, "total_expense_baht");
  const claims = sum(financeRows, "reimbursement_claims_baht");
  const ar = sum(financeRows, "ar_outstanding_baht");
  const incidents = sum(qualityRows, "incident_events");
  const readmit = sum(qualityRows, "readmissions_30d");
  const deaths = sum(qualityRows, "deaths");
  const encounters = opd + er + admissions;

  return {
    deptMonths,
    opd,
    er,
    admissions,
    discharges,
    inpatientDays,
    revenue,
    expense,
    netMargin: revenue - expense,
    arRatio: claims ? (ar / claims) * 100 : NaN,
    occupancy: bedDays ? (inpatientDays / bedDays) * 100 : NaN,
    alos: discharges ? inpatientDays / discharges : NaN,
    wait: weightedAvg(serviceRows, "avg_wait_min", "opd_visits"),
    erLos: weightedAvg(serviceRows, "avg_er_los_min", "er_visits"),
    dischargeNoon: weightedAvg(serviceRows, "discharge_before_noon_pct", "discharges"),
    satisfaction: avg(qualityRows.map((r) => Number(r.patient_satisfaction_score)).filter(Number.isFinite)),
    incidents,
    incidentRate: encounters ? (incidents / encounters) * 1000 : NaN,
    readmissionRate: discharges ? (readmit / discharges) * 100 : NaN,
    mortalityRate: discharges ? (deaths / discharges) * 100 : NaN
  };
}

function sum(rows, key) {
  return rows.reduce((total, row) => total + n(row[key]), 0);
}

function rag(code, value) {
  const target = targets.get(code);
  if (!target || target.target_value === null || !Number.isFinite(value)) {
    return { label: "Info", className: "blue", color: colors.blue };
  }
  if (target.direction === "higher") {
    const t = Number(target.target_value);
    if (value >= t) return { label: "G", className: "green", color: colors.green };
    if (value >= t * 0.9) return { label: "A", className: "amber", color: colors.amber };
    return { label: "R", className: "red", color: colors.red };
  }
  if (target.direction === "lower") {
    const t = Number(target.target_value);
    if (value <= t) return { label: "G", className: "green", color: colors.green };
    if (value <= t * 1.1) return { label: "A", className: "amber", color: colors.amber };
    return { label: "R", className: "red", color: colors.red };
  }
  if (target.direction === "range") {
    const [low, high] = String(target.target_value).split("-").map(Number);
    if (value >= low && value <= high) return { label: "G", className: "green", color: colors.green };
    if (value >= low - 10 && value <= high + 10) return { label: "A", className: "amber", color: colors.amber };
    return { label: "R", className: "red", color: colors.red };
  }
  return { label: "Info", className: "blue", color: colors.blue };
}

function populateFilters() {
  const monthFilter = byId("monthFilter");
  monthFilter.innerHTML = `<option value="all">ทุกเดือน</option>` + data.Calendar
    .map((m) => `<option value="${m.month_id}">${m.month_name_th} ${m.month_id.slice(0, 4)}</option>`)
    .join("");

  byId("quarterFilter").innerHTML = `<option value="all">ทุกไตรมาส</option>` + [...new Set(data.Calendar.map((m) => m.quarter))]
    .map((q) => `<option value="${q}">${q}</option>`)
    .join("");

  byId("groupFilter").innerHTML = `<option value="all">ทุกกลุ่มบริการ</option>` + [...new Set(data.Dim_Department.map((d) => d.service_group))]
    .map((g) => `<option value="${g}">${g}</option>`)
    .join("");

  refreshDeptOptions();
}

function refreshDeptOptions() {
  const depts = data.Dim_Department.filter((d) => state.group === "all" || d.service_group === state.group);
  byId("deptFilter").innerHTML = `<option value="all">ทุกแผนก</option>` + depts
    .map((d) => `<option value="${d.dept_id}">${d.department_name_th}</option>`)
    .join("");
  if (state.dept !== "all" && !depts.some((d) => d.dept_id === state.dept)) state.dept = "all";
  byId("deptFilter").value = state.dept;
}

function currentSummary() {
  return summarize(filtered(data.Fact_Service), filtered(data.Fact_Finance), filtered(data.Fact_Quality));
}

function render() {
  const summary = currentSummary();
  renderKpis(summary);
  renderRag(summary);
  renderTrend();
  renderCompare();
  renderInsights(summary);
  renderTable();
}

function renderKpis(s) {
  const cards = [
    ["OPD Visits", fmt(s.opd), "KPI01", "ผู้ป่วยนอกทั้งหมด"],
    ["ER Visits", fmt(s.er), "KPI02", "ผู้ป่วยฉุกเฉิน"],
    ["Occupancy", pct(s.occupancy), "KPI05", "เป้าหมาย 80-90%"],
    ["Avg Wait", `${fmt(s.wait, 1)} นาที`, "KPI03", "OPD/คลินิก"],
    ["Net Margin", money(s.netMargin), "KPI08", "รายได้ - ค่าใช้จ่าย"],
    ["Satisfaction", fmt(s.satisfaction, 1), "KPI10", "คะแนนเฉลี่ย 0-100"]
  ];
  byId("kpiGrid").innerHTML = cards.map(([title, value, code, foot]) => {
    const r = rag(code, code === "KPI08" ? s.netMargin : code === "KPI05" ? s.occupancy : code === "KPI03" ? s.wait : code === "KPI10" ? s.satisfaction : NaN);
    return `
      <article class="kpi-card">
        <div>
          <div class="kpi-title">${title}</div>
          <div class="kpi-value">${value}</div>
        </div>
        <div class="kpi-foot">
          <span>${foot}</span>
          <span class="rag-pill ${r.className}">${r.label}</span>
        </div>
      </article>
    `;
  }).join("");
}

function renderRag(s) {
  const items = [
    ["KPI03", "เวลารอเฉลี่ย OPD", s.wait, `${fmt(s.wait, 1)} นาที`, "เป้าหมายไม่เกิน 60 นาที"],
    ["KPI04", "ระยะเวลาอยู่ใน ER", s.erLos, `${fmt(s.erLos, 1)} นาที`, "เป้าหมายไม่เกิน 240 นาที"],
    ["KPI05", "อัตราครองเตียง", s.occupancy, pct(s.occupancy), "เป้าหมาย 80-90%"],
    ["KPI06", "วันนอนเฉลี่ย", s.alos, `${fmt(s.alos, 1)} วัน`, "เป้าหมายไม่เกิน 5 วัน"],
    ["KPI07", "จำหน่ายก่อนเที่ยง", s.dischargeNoon, pct(s.dischargeNoon), "เป้าหมายอย่างน้อย 35%"],
    ["KPI09", "AR Outstanding Ratio", s.arRatio, pct(s.arRatio), "เป้าหมายไม่เกิน 12%"],
    ["KPI10", "ความพึงพอใจ", s.satisfaction, fmt(s.satisfaction, 1), "เป้าหมายอย่างน้อย 85"],
    ["KPI11", "Incident Rate", s.incidentRate, `${fmt(s.incidentRate, 2)} /1,000`, "เป้าหมายไม่เกิน 2"],
    ["KPI12", "Readmission 30 วัน", s.readmissionRate, pct(s.readmissionRate), "เป้าหมายไม่เกิน 8%"]
  ];
  byId("ragList").innerHTML = items.map(([code, name, value, display, detail]) => {
    const r = rag(code, value);
    return `
      <div class="rag-item">
        <div>
          <div class="rag-name">${name}</div>
          <div class="rag-detail">${display} | ${detail}</div>
        </div>
        <span class="rag-pill ${r.className}">${r.label}</span>
      </div>
    `;
  }).join("");
}

function trendRowsByMonth() {
  return data.Calendar.filter((m) => monthAllowed(m.month_id)).map((m) => {
    const serviceRows = data.Fact_Service.filter((r) => r.month_id === m.month_id && passFiltersNoMonth(r));
    const financeRows = data.Fact_Finance.filter((r) => r.month_id === m.month_id && passFiltersNoMonth(r));
    const qualityRows = data.Fact_Quality.filter((r) => r.month_id === m.month_id && passFiltersNoMonth(r));
    return { month: m.month_name_th, monthId: m.month_id, ...summarize(serviceRows, financeRows, qualityRows) };
  });
}

function passFiltersNoMonth(row) {
  const dept = deptById.get(row.dept_id);
  const cal = calByMonth.get(row.month_id);
  if (state.month !== "all" && row.month_id !== state.month) return false;
  if (state.quarter !== "all" && cal?.quarter !== state.quarter) return false;
  if (state.group !== "all" && dept?.service_group !== state.group) return false;
  if (state.dept !== "all" && row.dept_id !== state.dept) return false;
  return true;
}

function renderTrend() {
  const rows = trendRowsByMonth();
  const seriesByMode = {
    volume: [
      { key: "opd", label: "OPD", color: colors.blue },
      { key: "er", label: "ER", color: colors.red },
      { key: "admissions", label: "Admit", color: colors.teal }
    ],
    finance: [
      { key: "revenue", label: "Revenue", color: colors.blue, scale: 1_000_000 },
      { key: "expense", label: "Expense", color: colors.amber, scale: 1_000_000 },
      { key: "netMargin", label: "Margin", color: colors.green, scale: 1_000_000 }
    ],
    quality: [
      { key: "satisfaction", label: "Satisfaction", color: colors.green },
      { key: "wait", label: "Wait", color: colors.amber },
      { key: "incidentRate", label: "Incident", color: colors.red }
    ]
  };
  lineChart(byId("trendChart"), rows, seriesByMode[state.trendMode]);
}

function deptSummaries() {
  return data.Dim_Department
    .filter((d) => state.group === "all" || d.service_group === state.group)
    .filter((d) => state.dept === "all" || d.dept_id === state.dept)
    .map((dept) => {
      const localFilter = (r) => r.dept_id === dept.dept_id && (state.month === "all" || r.month_id === state.month) && (state.quarter === "all" || calByMonth.get(r.month_id)?.quarter === state.quarter);
      return { dept, ...summarize(data.Fact_Service.filter(localFilter), data.Fact_Finance.filter(localFilter), data.Fact_Quality.filter(localFilter)) };
    });
}

function renderCompare() {
  const metricMap = {
    netMargin: ["กำไรสุทธิ", (d) => d.netMargin, money],
    occupancy: ["อัตราครองเตียง", (d) => d.occupancy, pct],
    wait: ["เวลารอ OPD", (d) => d.wait, (v) => `${fmt(v, 1)} นาที`],
    satisfaction: ["ความพึงพอใจ", (d) => d.satisfaction, (v) => fmt(v, 1)],
    incidentRate: ["Incident rate", (d) => d.incidentRate, (v) => `${fmt(v, 2)} /1,000`]
  };
  const [label, getter, formatter] = metricMap[state.compareMetric];
  byId("compareCaption").textContent = `จัดอันดับแผนกตาม ${label}`;
  const rows = deptSummaries()
    .map((d) => ({ label: d.dept.department_name_th, value: getter(d), raw: d }))
    .filter((d) => Number.isFinite(d.value))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
    .slice(0, 8);
  barChart(byId("barChart"), rows, formatter, state.compareMetric === "netMargin" ? colors.green : colors.blue);
}

function renderInsights(s) {
  const rows = deptSummaries();
  const worstWait = rows.filter((r) => Number.isFinite(r.wait)).sort((a, b) => b.wait - a.wait)[0];
  const worstMargin = rows.sort((a, b) => a.netMargin - b.netMargin)[0];
  const highOcc = rows.filter((r) => Number.isFinite(r.occupancy)).sort((a, b) => b.occupancy - a.occupancy)[0];
  const qualityRisk = rows.filter((r) => Number.isFinite(r.incidentRate)).sort((a, b) => b.incidentRate - a.incidentRate)[0];
  const items = [
    {
      title: s.netMargin >= 0 ? "สถานะการเงินยังเป็นบวก" : "ผลการเงินติดลบ",
      text: `Net margin ${money(s.netMargin)} และ AR ratio ${pct(s.arRatio)} ควรติดตามการเคลมและค่าใช้จ่ายกลุ่มที่ margin ต่ำ`
    },
    {
      title: highOcc ? `เตียงหนาแน่นสุด: ${highOcc.dept.department_name_th}` : "อัตราครองเตียง",
      text: highOcc ? `Occupancy ${pct(highOcc.occupancy)} เทียบเป้าหมาย 80-90% ใช้ประกอบการจัดเตียงและ discharge planning` : "ไม่มีข้อมูลเตียงในตัวกรองนี้"
    },
    {
      title: worstWait ? `คอขวดเวลารอ: ${worstWait.dept.department_name_th}` : "เวลารอ",
      text: worstWait ? `เวลารอเฉลี่ย ${fmt(worstWait.wait, 1)} นาที เทียบเป้าหมายไม่เกิน 60 นาที` : "ไม่มีข้อมูลเวลารอ OPD ในตัวกรองนี้"
    },
    {
      title: qualityRisk ? `ความเสี่ยงคุณภาพ: ${qualityRisk.dept.department_name_th}` : "คุณภาพบริการ",
      text: qualityRisk ? `Incident rate ${fmt(qualityRisk.incidentRate, 2)} ต่อ 1,000 encounters และ satisfaction ${fmt(qualityRisk.satisfaction, 1)}` : "ไม่มีข้อมูลคุณภาพในตัวกรองนี้"
    }
  ];
  if (worstMargin) {
    items.push({
      title: `แผนก margin ต่ำสุด: ${worstMargin.dept.department_name_th}`,
      text: `Net margin ${money(worstMargin.netMargin)} ควรวิเคราะห์ drug/supply cost และ denied claims เพิ่ม`
    });
  }
  byId("insights").innerHTML = items.slice(0, 5).map((i) => `<div class="insight"><strong>${i.title}</strong><p>${i.text}</p></div>`).join("");
}

function renderTable() {
  const rows = deptSummaries().sort((a, b) => b.netMargin - a.netMargin);
  byId("deptTable").innerHTML = rows.map((r) => {
    const status = worstRag([
      rag("KPI05", r.occupancy),
      rag("KPI03", r.wait),
      rag("KPI10", r.satisfaction),
      rag("KPI11", r.incidentRate)
    ]);
    return `
      <tr>
        <td>${r.dept.department_name_th}</td>
        <td>${fmt(r.opd)}</td>
        <td>${pct(r.occupancy)}</td>
        <td>${fmt(r.wait, 1)}</td>
        <td>${money(r.netMargin)}</td>
        <td>${fmt(r.satisfaction, 1)}</td>
        <td><span class="rag-pill ${status.className}">${status.label}</span></td>
      </tr>
    `;
  }).join("");
}

function worstRag(items) {
  if (items.some((r) => r.label === "R")) return { label: "R", className: "red" };
  if (items.some((r) => r.label === "A")) return { label: "A", className: "amber" };
  return { label: "G", className: "green" };
}

function lineChart(container, rows, series) {
  const width = 900;
  const height = 300;
  const pad = { top: 28, right: 24, bottom: 42, left: 58 };
  const points = [];
  series.forEach((s) => rows.forEach((r, index) => {
    const value = Number(r[s.key]);
    if (Number.isFinite(value)) points.push({ value: value / (s.scale || 1), index });
  }));
  const max = Math.max(...points.map((p) => p.value), 1);
  const min = Math.min(...points.map((p) => p.value), 0);
  const span = max - min || 1;
  const x = (i) => pad.left + (i * (width - pad.left - pad.right)) / Math.max(rows.length - 1, 1);
  const y = (v) => height - pad.bottom - ((v - min) / span) * (height - pad.top - pad.bottom);
  const grid = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const gy = pad.top + t * (height - pad.top - pad.bottom);
    const value = max - t * span;
    return `<line class="grid-line" x1="${pad.left}" y1="${gy}" x2="${width - pad.right}" y2="${gy}"></line><text class="axis" x="8" y="${gy + 4}">${fmt(value, max < 100 ? 1 : 0)}</text>`;
  }).join("");
  const paths = series.map((s) => {
    const coords = rows.map((r, i) => {
      const value = Number(r[s.key]);
      if (!Number.isFinite(value)) return null;
      return `${x(i)},${y(value / (s.scale || 1))}`;
    }).filter(Boolean);
    return `<path class="line" d="M${coords.join(" L")}" stroke="${s.color}"></path>`;
  }).join("");
  const labels = rows.map((r, i) => `<text class="axis" x="${x(i)}" y="${height - 14}" text-anchor="middle">${r.month}</text>`).join("");
  const legend = series.map((s, i) => `<g transform="translate(${pad.left + i * 120},12)"><circle r="5" fill="${s.color}"></circle><text class="chart-label" x="10" y="4">${s.label}</text></g>`).join("");
  container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="trend chart">${grid}${paths}${labels}${legend}</svg>`;
}

function barChart(container, rows, formatter, fill) {
  const width = 520;
  const height = 300;
  const pad = { top: 12, right: 18, bottom: 18, left: 130 };
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1);
  const barH = Math.min(24, (height - pad.top - pad.bottom) / Math.max(rows.length, 1) - 8);
  const gap = 8;
  const zeroX = pad.left;
  const scale = (v) => (Math.abs(v) / max) * (width - pad.left - pad.right - 86);
  const bars = rows.map((r, i) => {
    const y = pad.top + i * (barH + gap);
    const w = scale(r.value);
    const color = r.value < 0 ? colors.red : fill;
    return `
      <text class="axis" x="0" y="${y + barH * 0.7}">${r.label}</text>
      <rect class="bar" x="${zeroX}" y="${y}" width="${w}" height="${barH}" fill="${color}"></rect>
      <text class="axis" x="${zeroX + w + 8}" y="${y + barH * 0.7}">${formatter(r.value)}</text>
    `;
  }).join("");
  container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="comparison bar chart">${bars}</svg>`;
}

function wireEvents() {
  ["monthFilter", "quarterFilter", "groupFilter", "deptFilter", "compareMetric"].forEach((id) => {
    byId(id).addEventListener("change", (event) => {
      const key = id.replace("Filter", "").replace("compareMetric", "compareMetric");
      state[key] = event.target.value;
      if (id === "groupFilter") refreshDeptOptions();
      render();
    });
  });
  byId("trendMode").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-mode]");
    if (!button) return;
    state.trendMode = button.dataset.mode;
    byId("trendMode").querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === button));
    renderTrend();
  });
  byId("resetFilters").addEventListener("click", () => {
    state.month = "all";
    state.quarter = "all";
    state.group = "all";
    state.dept = "all";
    state.compareMetric = "netMargin";
    byId("monthFilter").value = "all";
    byId("quarterFilter").value = "all";
    byId("groupFilter").value = "all";
    byId("compareMetric").value = "netMargin";
    refreshDeptOptions();
    render();
  });
}

populateFilters();
wireEvents();
render();
