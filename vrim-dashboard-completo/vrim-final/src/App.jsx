import { useState, useEffect, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

// ─── CONFIGURACIÓN ───────────────────────────────────────────────────────────
const SHEET_ID = "1ZNnKbzZBRWCjW8koubnxlSww0ff8xd36";
const META_SHEET = "Meta";
const GOOGLE_SHEET = "Google";
const REFRESH_INTERVAL = 120000;

function csvToObjects(csv) {
  const lines = csv.trim().split("\n");
  const headers = lines[0].split(",").map(h => h.trim().replace(/"/g, ""));
  return lines.slice(1).filter(l => l.trim()).map(line => {
    const values = line.split(",").map(v => v.trim().replace(/"/g, ""));
    return Object.fromEntries(headers.map((h, i) => [h, values[i] || "0"]));
  });
}

async function fetchSheet(sheetName) {
  const url = `https://opensheet.elk.sh/${SHEET_ID}/${encodeURIComponent(sheetName)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("No se pudo cargar la hoja");
  const json = await res.json();
  return json;
}

function parseNum(v) { return parseFloat(String(v).replace(/[^0-9.-]/g, "")) || 0; }
function fmt(n) {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return Math.round(n).toString();
}
function fmtMXN(n) { return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(n); }

const COLORS = {
  meta: "#1877F2", google: "#EA4335", accent: "#F5A623",
  bg: "#0A0F1E", surface: "#111827", surface2: "#1A2236",
  border: "#1E2D45", text: "#E8EDF5", muted: "#6B7A99",
};

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: COLORS.surface2, border: `1px solid ${COLORS.border}`, borderRadius: 10, padding: "10px 16px", fontSize: 12 }}>
      <p style={{ color: COLORS.muted, marginBottom: 6 }}>{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color, margin: "2px 0" }}>
          <span style={{ fontWeight: 700 }}>{p.name}: </span>{typeof p.value === "number" ? p.value.toLocaleString("es-MX") : p.value}
        </p>
      ))}
    </div>
  );
};

export default function Dashboard() {
  const [metaData, setMetaData] = useState([]);
  const [googleData, setGoogleData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(new Date());
  const [error, setError] = useState(null);
  const [activeMetric, setActiveMetric] = useState("inversion");
  const [platformFilter, setPlatformFilter] = useState("ambas");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [quickRange, setQuickRange] = useState("todo");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [meta, google] = await Promise.all([fetchSheet(META_SHEET), fetchSheet(GOOGLE_SHEET)]);
      const parse = r => ({
        ...r,
        inversion: parseNum(r.inversion), impresiones: parseNum(r.impresiones),
        alcance: parseNum(r.alcance), clics: parseNum(r.clics),
        conversiones: parseNum(r.conversiones), cpm: parseNum(r.cpm),
        cpc: parseNum(r.cpc), cpa: parseNum(r.cpa), roas: parseNum(r.roas)
      });
      setMetaData(meta.map(parse));
      setGoogleData(google.map(parse));
      setLastUpdate(new Date());
    } catch (e) {
      setError("Error cargando datos. Verifica el Sheet ID y que esté publicado.");
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); const t = setInterval(loadData, REFRESH_INTERVAL); return () => clearInterval(t); }, [loadData]);

  const applyQuickRange = (range) => {
    setQuickRange(range);
    const today = new Date();
    const fmt = d => d.toISOString().slice(0, 10);
    if (range === "todo") { setDateFrom(""); setDateTo(""); return; }
    if (range === "7d") { const d = new Date(today); d.setDate(d.getDate() - 6); setDateFrom(fmt(d)); setDateTo(fmt(today)); return; }
    if (range === "14d") { const d = new Date(today); d.setDate(d.getDate() - 13); setDateFrom(fmt(d)); setDateTo(fmt(today)); return; }
    if (range === "30d") { const d = new Date(today); d.setDate(d.getDate() - 29); setDateFrom(fmt(d)); setDateTo(fmt(today)); return; }
    if (range === "mes") { const d = new Date(today.getFullYear(), today.getMonth(), 1); setDateFrom(fmt(d)); setDateTo(fmt(today)); return; }
  };

  const filterByDate = (arr) => {
    if (!dateFrom && !dateTo) return arr;
    return arr.filter(r => (!dateFrom || r.fecha >= dateFrom) && (!dateTo || r.fecha <= dateTo));
  };

  const filteredMeta = filterByDate(metaData);
  const filteredGoogle = filterByDate(googleData);

  const sum = (arr, key) => arr.reduce((a, r) => a + parseNum(r[key]), 0);
  const avg = (arr, key) => arr.length ? sum(arr, key) / arr.length : 0;

  const mt = { inversion: sum(filteredMeta, "inversion"), impresiones: sum(filteredMeta, "impresiones"), alcance: sum(filteredMeta, "alcance"), clics: sum(filteredMeta, "clics"), conversiones: sum(filteredMeta, "conversiones"), ctr: sum(filteredMeta, "clics") / (sum(filteredMeta, "impresiones") || 1) * 100, cpm: avg(filteredMeta, "cpm"), cpc: avg(filteredMeta, "cpc"), cpa: avg(filteredMeta, "cpa"), roas: avg(filteredMeta, "roas") };
  const gt = { inversion: sum(filteredGoogle, "inversion"), impresiones: sum(filteredGoogle, "impresiones"), alcance: sum(filteredGoogle, "alcance"), clics: sum(filteredGoogle, "clics"), conversiones: sum(filteredGoogle, "conversiones"), ctr: sum(filteredGoogle, "clics") / (sum(filteredGoogle, "impresiones") || 1) * 100, cpm: avg(filteredGoogle, "cpm"), cpc: avg(filteredGoogle, "cpc"), cpa: avg(filteredGoogle, "cpa"), roas: avg(filteredGoogle, "roas") };
  const total = { inversion: mt.inversion + gt.inversion, impresiones: mt.impresiones + gt.impresiones, clics: mt.clics + gt.clics, conversiones: mt.conversiones + gt.conversiones, roas: (mt.roas + gt.roas) / 2 };

  const dates = [...new Set([...filteredMeta.map(r => r.fecha), ...filteredGoogle.map(r => r.fecha)])].sort();
  const trendData = dates.map(fecha => ({
    fecha: fecha.slice(5),
    Meta: filteredMeta.filter(r => r.fecha === fecha).reduce((a, r) => a + parseNum(r[activeMetric]), 0) || null,
    Google: filteredGoogle.filter(r => r.fecha === fecha).reduce((a, r) => a + parseNum(r[activeMetric]), 0) || null,
  }));

  const getCampaigns = () => {
    const buildCamp = (arr, platform) => {
      const grouped = {};
      arr.forEach(r => {
        const k = `${platform}__${r.campaña}`;
        if (!grouped[k]) grouped[k] = { platform, campaña: r.campaña, inversion: 0, impresiones: 0, clics: 0, conversiones: 0, roas_sum: 0, count: 0 };
        grouped[k].inversion += parseNum(r.inversion); grouped[k].impresiones += parseNum(r.impresiones);
        grouped[k].clics += parseNum(r.clics); grouped[k].conversiones += parseNum(r.conversiones);
        grouped[k].roas_sum += parseNum(r.roas); grouped[k].count++;
      });
      return Object.values(grouped).map(c => ({ ...c, ctr: c.clics / (c.impresiones || 1) * 100, cpa: c.inversion / (c.conversiones || 1), roas: c.roas_sum / c.count }));
    };
    return [
      ...(platformFilter !== "google" ? buildCamp(filteredMeta, "Meta") : []),
      ...(platformFilter !== "meta" ? buildCamp(filteredGoogle, "Google") : [])
    ].sort((a, b) => b.inversion - a.inversion);
  };

  const campaigns = getCampaigns();
  const trendMetrics = [{ key: "inversion", label: "Inversión" }, { key: "impresiones", label: "Impresiones" }, { key: "clics", label: "Clics" }, { key: "conversiones", label: "Conversiones" }, { key: "roas", label: "ROAS" }];

  return (
    <div style={{ minHeight: "100vh", background: COLORS.bg, color: COLORS.text, fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif", padding: "0 0 60px" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&family=Syne:wght@700;800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        .kpi-card { background: ${COLORS.surface}; border: 1px solid ${COLORS.border}; border-radius: 14px; padding: 20px; }
        .pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 20px; font-size: 11px; font-weight: 600; }
        .btn { border: none; cursor: pointer; font-family: inherit; font-size: 13px; font-weight: 600; border-radius: 8px; padding: 7px 16px; transition: all 0.15s; }
        .btn-inactive { background: ${COLORS.surface2}; color: ${COLORS.muted}; border: 1px solid ${COLORS.border}; }
        .btn-inactive:hover { color: ${COLORS.text}; }
        .btn-active-meta { background: ${COLORS.meta}22; color: ${COLORS.meta}; border: 1px solid ${COLORS.meta}44; }
        .btn-active-google { background: ${COLORS.google}22; color: ${COLORS.google}; border: 1px solid ${COLORS.google}44; }
        .btn-active-both { background: ${COLORS.accent}22; color: ${COLORS.accent}; border: 1px solid ${COLORS.accent}44; }
        .metric-tab { border: none; cursor: pointer; font-family: inherit; font-size: 12px; font-weight: 500; padding: 6px 14px; border-radius: 20px; transition: all 0.15s; }
        .metric-tab-active { background: ${COLORS.accent}; color: #000; }
        .metric-tab-inactive { background: transparent; color: ${COLORS.muted}; border: 1px solid ${COLORS.border}; }
        .qbtn { border: 1px solid ${COLORS.border}; background: ${COLORS.surface2}; color: ${COLORS.muted}; font-size: 12px; padding: 5px 14px; border-radius: 20px; cursor: pointer; font-family: inherit; transition: all 0.15s; }
        .qbtn.active { background: ${COLORS.accent}; color: #000; border-color: ${COLORS.accent}; }
        input[type="date"] { background: ${COLORS.surface2}; border: 1px solid ${COLORS.border}; border-radius: 8px; color: ${COLORS.text}; font-family: inherit; font-size: 13px; padding: 6px 12px; outline: none; }
        input[type="date"]::-webkit-calendar-picker-indicator { filter: invert(0.6); cursor: pointer; }
        table { width: 100%; border-collapse: collapse; }
        th { font-size: 11px; font-weight: 600; color: ${COLORS.muted}; letter-spacing: 0.08em; text-transform: uppercase; padding: 10px 14px; text-align: left; border-bottom: 1px solid ${COLORS.border}; }
        td { font-size: 13px; padding: 12px 14px; border-bottom: 1px solid ${COLORS.border}18; }
        tr:hover td { background: ${COLORS.surface2}; }
        @keyframes spin { to { transform: rotate(360deg); } }
        .spin { animation: spin 1s linear infinite; display: inline-block; }
      `}</style>

      {/* Header */}
      <div style={{ background: COLORS.surface, borderBottom: `1px solid ${COLORS.border}`, padding: "18px 32px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div>
            <h1 style={{ fontFamily: "'Syne', sans-serif", fontSize: 20, fontWeight: 800, color: COLORS.text }}>Campaña de <span style={{ color: COLORS.accent }}>Suscripción Directa</span></h1>
            <p style={{ fontSize: 12, color: COLORS.muted, marginTop: 2 }}>Meta Ads + Google Ads · Vista consolidada</p>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 12, color: COLORS.muted }}>{loading ? <span><span className="spin">⟳</span> Actualizando…</span> : `Actualizado ${lastUpdate.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}`}</span>
          <button className="btn btn-inactive" onClick={loadData} disabled={loading}>⟳ Refrescar</button>
        </div>
      </div>

      <div style={{ maxWidth: 1280, margin: "0 auto", padding: "28px 32px" }}>

        {error && <div style={{ background: "#FF4D4F18", border: "1px solid #FF4D4F44", borderRadius: 10, padding: "12px 16px", marginBottom: 24, color: "#FF4D4F", fontSize: 13 }}>⚠ {error}</div>}

        {/* Platform pills + date filter */}
        <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
          <span className="pill" style={{ background: `${COLORS.meta}18`, color: COLORS.meta, border: `1px solid ${COLORS.meta}33` }}><span style={{ width: 6, height: 6, borderRadius: "50%", background: COLORS.meta, display: "inline-block" }} />Meta Ads</span>
          <span className="pill" style={{ background: `${COLORS.google}18`, color: COLORS.google, border: `1px solid ${COLORS.google}33` }}><span style={{ width: 6, height: 6, borderRadius: "50%", background: COLORS.google, display: "inline-block" }} />Google Ads</span>
        </div>

        {/* Date filter */}
        <div style={{ background: COLORS.surface, border: `1px solid ${COLORS.border}`, borderRadius: 14, padding: "14px 20px", marginBottom: 28, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: COLORS.muted, textTransform: "uppercase", letterSpacing: "0.06em" }}>Período</span>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {[["todo", "Todo"], ["7d", "7 días"], ["14d", "14 días"], ["30d", "30 días"], ["mes", "Este mes"]].map(([val, label]) => (
              <button key={val} className={`qbtn${quickRange === val ? " active" : ""}`} onClick={() => applyQuickRange(val)}>{label}</button>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto", flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, color: COLORS.muted }}>Del</span>
            <input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setQuickRange("custom"); }} />
            <span style={{ fontSize: 12, color: COLORS.muted }}>al</span>
            <input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setQuickRange("custom"); }} />
            {(dateFrom || dateTo) && <button className="btn btn-inactive" style={{ fontSize: 12, padding: "5px 12px" }} onClick={() => { setDateFrom(""); setDateTo(""); setQuickRange("todo"); }}>✕</button>}
          </div>
        </div>

        {/* KPI Cards */}
        {loading && metaData.length === 0 ? (
          <div style={{ textAlign: "center", padding: "60px 0", color: COLORS.muted }}>
            <span className="spin" style={{ fontSize: 24 }}>⟳</span>
            <p style={{ marginTop: 12 }}>Cargando datos del Sheet…</p>
          </div>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 32 }}>
              {[
                { label: "Inversión Total", value: fmtMXN(total.inversion), sub: `Meta ${fmtMXN(mt.inversion)} · Google ${fmtMXN(gt.inversion)}`, color: COLORS.accent },
                { label: "Impresiones", value: fmt(total.impresiones), sub: `Meta ${fmt(mt.impresiones)} · Google ${fmt(gt.impresiones)}`, color: "#64B5F6" },
                { label: "Clics Totales", value: fmt(total.clics), sub: `CTR Meta ${mt.ctr.toFixed(2)}% · Google ${gt.ctr.toFixed(2)}%`, color: "#81C784" },
                { label: "Conversiones", value: total.conversiones.toFixed(0), sub: `Meta ${mt.conversiones.toFixed(0)} · Google ${gt.conversiones.toFixed(0)}`, color: "#CE93D8" },
                { label: "ROAS Promedio", value: `${total.roas.toFixed(1)}x`, sub: `Meta ${mt.roas.toFixed(1)}x · Google ${gt.roas.toFixed(1)}x`, color: total.roas >= 2 ? "#81C784" : total.roas >= 1 ? "#FFD54F" : "#EF9A9A" },
              ].map((kpi, i) => (
                <div className="kpi-card" key={i}>
                  <p style={{ fontSize: 11, color: COLORS.muted, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 10 }}>{kpi.label}</p>
                  <p style={{ fontSize: 28, fontFamily: "'Syne', sans-serif", fontWeight: 800, color: kpi.color, letterSpacing: "-0.02em" }}>{kpi.value}</p>
                  <p style={{ fontSize: 11, color: COLORS.muted, marginTop: 6 }}>{kpi.sub}</p>
                </div>
              ))}
            </div>

            {/* Trend Chart */}
            <div style={{ background: COLORS.surface, border: `1px solid ${COLORS.border}`, borderRadius: 16, padding: "24px 28px", marginBottom: 28 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
                <h2 style={{ fontFamily: "'Syne', sans-serif", fontSize: 16, fontWeight: 700 }}>Tendencia por días</h2>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {trendMetrics.map(m => (
                    <button key={m.key} className={`metric-tab ${activeMetric === m.key ? "metric-tab-active" : "metric-tab-inactive"}`} onClick={() => setActiveMetric(m.key)}>{m.label}</button>
                  ))}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={trendData} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={COLORS.border} />
                  <XAxis dataKey="fecha" tick={{ fill: COLORS.muted, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: COLORS.muted, fontSize: 11 }} axisLine={false} tickLine={false} width={50} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12, color: COLORS.muted, paddingTop: 12 }} />
                  <Line type="monotone" dataKey="Meta" stroke={COLORS.meta} strokeWidth={2.5} dot={{ fill: COLORS.meta, r: 3 }} activeDot={{ r: 6 }} connectNulls />
                  <Line type="monotone" dataKey="Google" stroke={COLORS.google} strokeWidth={2.5} dot={{ fill: COLORS.google, r: 3 }} activeDot={{ r: 6 }} connectNulls strokeDasharray="4 4" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Campaigns Table */}
            <div style={{ background: COLORS.surface, border: `1px solid ${COLORS.border}`, borderRadius: 16, overflow: "hidden" }}>
              <div style={{ padding: "20px 24px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, borderBottom: `1px solid ${COLORS.border}` }}>
                <h2 style={{ fontFamily: "'Syne', sans-serif", fontSize: 16, fontWeight: 700 }}>Desglose por campaña</h2>
                <div style={{ display: "flex", gap: 8 }}>
                  {[["ambas", "Ambas"], ["meta", "Meta"], ["google", "Google"]].map(([val, label]) => (
                    <button key={val} className={`btn ${platformFilter === val ? (val === "meta" ? "btn-active-meta" : val === "google" ? "btn-active-google" : "btn-active-both") : "btn-inactive"}`} onClick={() => setPlatformFilter(val)}>{label}</button>
                  ))}
                </div>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table>
                  <thead>
                    <tr><th>Plataforma</th><th>Campaña</th><th>Inversión</th><th>Impresiones</th><th>Clics</th><th>CTR</th><th>Conversiones</th><th>CPA</th><th>ROAS</th></tr>
                  </thead>
                  <tbody>
                    {campaigns.length === 0 ? (
                      <tr><td colSpan={9} style={{ textAlign: "center", color: COLORS.muted, padding: "40px 0" }}>Sin datos para el período seleccionado</td></tr>
                    ) : campaigns.map((c, i) => (
                      <tr key={i}>
                        <td><span className="pill" style={{ background: c.platform === "Meta" ? `${COLORS.meta}18` : `${COLORS.google}18`, color: c.platform === "Meta" ? COLORS.meta : COLORS.google, border: `1px solid ${c.platform === "Meta" ? COLORS.meta : COLORS.google}33` }}>{c.platform}</span></td>
                        <td style={{ fontWeight: 500 }}>{c.campaña}</td>
                        <td style={{ color: COLORS.accent, fontWeight: 600 }}>{fmtMXN(c.inversion)}</td>
                        <td>{fmt(c.impresiones)}</td>
                        <td>{fmt(c.clics)}</td>
                        <td>{c.ctr.toFixed(2)}%</td>
                        <td>{c.conversiones.toFixed(0)}</td>
                        <td>{fmtMXN(c.cpa)}</td>
                        <td><span style={{ color: c.roas >= 2 ? "#81C784" : c.roas >= 1 ? "#FFD54F" : "#EF9A9A", fontWeight: 700 }}>{c.roas.toFixed(1)}x</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
