import { useState, useEffect, useRef, useCallback } from "react";
import { LineChart, Line, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";

// ── Palette & tokens ────────────────────────────────────────────
const C = {
  bg: "#060d08",
  panel: "rgba(11,35,20,0.72)",
  border: "rgba(52,211,106,0.12)",
  green: "#22c55e",
  lime: "#84cc16",
  amber: "#f59e0b",
  red: "#ef4444",
  teal: "#14b8a6",
  text: "#d1fae5",
  muted: "#6b7280",
};

// ── Mock data generators ─────────────────────────────────────────
function genTimeSeries(n = 24) {
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return Array.from({ length: n }, (_, i) => {
    const base = i / n;
    const drought = i > 14 ? (i - 14) / 10 : 0;
    return {
      month: months[i % 12] + (i >= 12 ? " '25" : " '24"),
      ndvi: +(0.72 - drought * 0.28 + (Math.random() - 0.5) * 0.04).toFixed(3),
      rainfall: +(250 - drought * 130 + (Math.random() - 0.5) * 20).toFixed(1),
      baseline_rainfall: 250,
      temp: +(28 + drought * 6 + (Math.random() - 0.5) * 1).toFixed(1),
      baseline_temp: 28,
      hotspots: Math.floor(drought * 8 + Math.random() * 2),
    };
  });
}

const TIME_DATA = genTimeSeries(24);
const CURRENT = TIME_DATA[TIME_DATA.length - 1];

// ── Peatland zones ───────────────────────────────────────────────
const ZONES = [
  { id: "A", name: "Narathiwat Peat Basin",  lat: 6.42,  lng: 101.82, risk: 88, ndvi: 0.32, rain: -58, temp: 35.2, hotspots: 8 },
  { id: "B", name: "Pattani Coastal Peat",   lat: 6.87,  lng: 101.25, risk: 72, ndvi: 0.41, rain: -47, temp: 33.8, hotspots: 5 },
  { id: "C", name: "Yala Southern Reserve",  lat: 6.55,  lng: 101.48, risk: 61, ndvi: 0.48, rain: -38, temp: 32.1, hotspots: 3 },
  { id: "D", name: "Satun Mangrove Peat",    lat: 6.62,  lng: 100.07, risk: 34, ndvi: 0.58, rain: -18, temp: 30.4, hotspots: 1 },
  { id: "E", name: "Songkhla Inland Peat",   lat: 7.19,  lng: 100.60, risk: 47, ndvi: 0.51, rain: -29, temp: 31.7, hotspots: 2 },
  { id: "F", name: "Trang Peat Swamp",       lat: 7.56,  lng: 99.61,  risk: 24, ndvi: 0.65, rain: -8,  temp: 29.3, hotspots: 0 },
];

function riskColor(r) {
  if (r >= 70) return C.red;
  if (r >= 45) return C.amber;
  return C.green;
}
function riskLabel(r) {
  if (r >= 70) return "HIGH";
  if (r >= 45) return "MEDIUM";
  return "LOW";
}

// ── SVG Map Component ─────────────────────────────────────────────
function PeatMap({ selectedZone, onSelectZone, layers }) {
  const svgRef = useRef(null);
  const [tooltip, setTooltip] = useState(null);
  const [time, setTime] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTime(t => t + 1), 60);
    return () => clearInterval(id);
  }, []);

  // Convert lat/lng → SVG coords (simple linear mapping for Thailand southern region)
  function toXY(lat, lng) {
    const x = ((lng - 99.0) / (102.5 - 99.0)) * 560 + 40;
    const y = ((8.5 - lat) / (8.5 - 5.8)) * 400 + 30;
    return [x, y];
  }

  // Peatland boundary polygon (approximate southern Thailand)
  const boundary = [
    [99.5, 8.0],[100.2, 7.8],[100.8, 7.5],[101.0, 7.2],[101.5, 7.0],
    [101.9, 6.8],[102.1, 6.5],[102.0, 6.2],[101.7, 5.9],[101.2, 5.8],
    [100.7, 6.0],[100.2, 6.3],[99.8, 6.7],[99.4, 7.2],[99.3, 7.6],[99.5, 8.0]
  ].map(([lng, lat]) => toXY(lat, lng).join(",")).join(" ");

  return (
    <div style={{ position: "relative", width: "100%", height: 460, background: "radial-gradient(ellipse at 30% 40%, #0a2015 0%, #060d08 70%)", borderRadius: 16, overflow: "hidden", border: `1px solid ${C.border}` }}>
      {/* Grid lines */}
      <svg width="100%" height="100%" style={{ position: "absolute", opacity: 0.06 }}>
        {Array.from({length: 12}, (_,i) => <line key={i} x1={i*53} y1={0} x2={i*53} y2={460} stroke={C.green} strokeWidth={0.5}/>)}
        {Array.from({length: 9}, (_,i) => <line key={i} x1={0} y1={i*56} x2={640} y2={i*56} stroke={C.green} strokeWidth={0.5}/>)}
      </svg>

      <svg ref={svgRef} viewBox="0 0 640 460" style={{ width: "100%", height: "100%", position: "absolute" }}>
        {/* Glow defs */}
        <defs>
          <radialGradient id="hotGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ef4444" stopOpacity="0.8"/>
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0"/>
          </radialGradient>
          <radialGradient id="amberGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.6"/>
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0"/>
          </radialGradient>
          <radialGradient id="greenGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#22c55e" stopOpacity="0.5"/>
            <stop offset="100%" stopColor="#22c55e" stopOpacity="0"/>
          </radialGradient>
          <filter id="blur4"><feGaussianBlur stdDeviation="4"/></filter>
          <filter id="blur8"><feGaussianBlur stdDeviation="8"/></filter>
          <filter id="blur16"><feGaussianBlur stdDeviation="16"/></filter>
        </defs>

        {/* Peatland region fill */}
        {layers.vegetation && (
          <polygon points={boundary} fill="rgba(34,197,94,0.06)" stroke="rgba(34,197,94,0.3)" strokeWidth={1.5} strokeDasharray="6 3"/>
        )}

        {/* Heat blobs for fire risk layer */}
        {layers.fireRisk && ZONES.map(z => {
          const [x, y] = toXY(z.lat, z.lng);
          const r = 40 + z.risk * 0.5;
          const gradId = z.risk >= 70 ? "hotGlow" : z.risk >= 45 ? "amberGlow" : "greenGlow";
          return (
            <ellipse key={z.id} cx={x} cy={y} rx={r} ry={r * 0.75}
              fill={`url(#${gradId})`} filter="url(#blur8)"
              opacity={0.6 + Math.sin(time * 0.08 + z.risk) * 0.15}/>
          );
        })}

        {/* Hotspot markers */}
        {layers.hotspots && ZONES.filter(z => z.hotspots > 0).map(z => {
          const [x, y] = toXY(z.lat, z.lng);
          return (
            <g key={z.id}>
              {Array.from({length: Math.min(z.hotspots, 5)}, (_, hi) => {
                const ox = (hi - 2) * 12 + Math.sin(hi * 1.3) * 6;
                const oy = Math.cos(hi * 0.9) * 8 - 18;
                const pulse = Math.sin(time * 0.12 + hi * 0.7);
                return (
                  <g key={hi}>
                    <circle cx={x+ox} cy={y+oy} r={5 + pulse * 2} fill={C.red} opacity={0.15} filter="url(#blur4)"/>
                    <circle cx={x+ox} cy={y+oy} r={3} fill={C.red} opacity={0.9}/>
                    <circle cx={x+ox} cy={y+oy} r={1.5} fill="#fff" opacity={0.8}/>
                  </g>
                );
              })}
            </g>
          );
        })}

        {/* Zone circles */}
        {ZONES.map(z => {
          const [x, y] = toXY(z.lat, z.lng);
          const col = riskColor(z.risk);
          const sel = selectedZone?.id === z.id;
          const pulse = Math.sin(time * 0.1 + z.risk * 0.05);
          return (
            <g key={z.id} style={{ cursor: "pointer" }}
              onClick={() => onSelectZone(z)}
              onMouseEnter={e => setTooltip({ z, x: e.clientX, y: e.clientY })}
              onMouseLeave={() => setTooltip(null)}>
              {sel && <circle cx={x} cy={y} r={22 + pulse * 3} fill={col} opacity={0.2}/>}
              <circle cx={x} cy={y} r={sel ? 14 : 11} fill={col} opacity={0.18}/>
              <circle cx={x} cy={y} r={sel ? 9 : 7} fill={col} opacity={0.85}
                stroke={sel ? "#fff" : col} strokeWidth={sel ? 2 : 1}/>
              <circle cx={x} cy={y} r={3} fill="#fff" opacity={0.9}/>
              <text x={x+14} y={y-8} fill={col} fontSize={10} fontWeight="700" fontFamily="monospace">{z.id}</text>
              <text x={x+14} y={y+4} fill="rgba(255,255,255,0.6)" fontSize={8} fontFamily="monospace">{z.risk}%</text>
            </g>
          );
        })}

        {/* Hornbill SVGs 🐦 */}
        {[
          { x: 180, y: 90, s: 1.1 },
          { x: 430, y: 200, s: 0.85 },
          { x: 310, y: 330, s: 0.95 },
        ].map((b, i) => {
          const flap = Math.sin(time * 0.15 + i * 1.2) * 6;
          const drift = Math.sin(time * 0.04 + i * 2) * 8;
          return (
            <g key={i} transform={`translate(${b.x + drift}, ${b.y}) scale(${b.s})`} opacity={0.75}>
              {/* Body */}
              <ellipse cx={0} cy={0} rx={14} ry={7} fill="#1a2e1a" stroke={C.green} strokeWidth={0.8}/>
              {/* Beak + casque */}
              <path d={`M 14,0 Q 24,-4 28,-2 Q 26,2 22,3 Q 18,4 14,2 Z`} fill={C.amber}/>
              <path d={`M 14,-3 Q 20,-8 26,-5 Q 24,-2 18,-2 Z`} fill={C.amber} opacity={0.7}/>
              {/* Eye */}
              <circle cx={10} cy={-2} r={2.5} fill="#fff"/>
              <circle cx={10.5} cy={-2} r={1.2} fill="#111"/>
              {/* Wings */}
              <path d={`M -2,0 Q -14,${-12 + flap} -20,${-5 + flap * 0.5} Q -12,2 -2,2 Z`} fill={C.green} opacity={0.7}/>
              <path d={`M -2,0 Q -10,${8 - flap * 0.6} -16,${4 - flap * 0.3} Q -8,0 -2,1 Z`} fill="#164e22" opacity={0.8}/>
              {/* Tail */}
              <path d={`M -14,0 Q -24,3 -22,7 Q -18,4 -14,2 Z`} fill="#0f3318"/>
            </g>
          );
        })}

        {/* Floating tree icons */}
        {[
          [85, 160],[200, 380],[500, 110],[560, 320],[140, 300],[450, 370],
        ].map(([tx, ty], i) => {
          const sway = Math.sin(time * 0.06 + i) * 1.5;
          const scale = 0.6 + (i % 3) * 0.15;
          return (
            <g key={i} transform={`translate(${tx}, ${ty}) rotate(${sway}) scale(${scale})`} opacity={0.35}>
              <rect x={-2} y={8} width={4} height={10} fill="#2d5a27"/>
              <polygon points="0,-18 -10,6 10,6" fill="#2d7a27"/>
              <polygon points="0,-10 -8,10 8,10" fill="#3a9e32" opacity={0.8}/>
            </g>
          );
        })}

        {/* Map label */}
        <text x={20} y={440} fill="rgba(255,255,255,0.2)" fontSize={9} fontFamily="monospace">
          Southern Thailand Peatlands · 5.8°N–8.5°N, 99°E–102.5°E
        </text>
      </svg>

      {/* Tooltip */}
      {tooltip && (
        <div style={{
          position: "fixed", left: tooltip.x + 14, top: tooltip.y - 10,
          background: "rgba(6,13,8,0.95)", border: `1px solid ${riskColor(tooltip.z.risk)}`,
          borderRadius: 10, padding: "10px 14px", zIndex: 999, pointerEvents: "none",
          backdropFilter: "blur(12px)", minWidth: 160,
        }}>
          <div style={{ color: riskColor(tooltip.z.risk), fontWeight: 700, fontSize: 12, marginBottom: 6 }}>Zone {tooltip.z.id}</div>
          <div style={{ color: C.text, fontSize: 11, lineHeight: 1.8 }}>
            <div>Risk Score: <b style={{color: riskColor(tooltip.z.risk)}}>{tooltip.z.risk}</b></div>
            <div>NDVI: <b>{tooltip.z.ndvi}</b></div>
            <div>Rain Δ: <b>{tooltip.z.rain}%</b></div>
            <div>Temp: <b>{tooltip.z.temp}°C</b></div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Glassmorphism card ────────────────────────────────────────────
function GlassCard({ children, style = {}, glow }) {
  return (
    <div style={{
      background: C.panel, backdropFilter: "blur(20px)",
      border: `1px solid ${glow ? glow + "44" : C.border}`,
      borderRadius: 16, padding: "18px 20px",
      boxShadow: glow ? `0 0 24px ${glow}18, inset 0 1px 0 rgba(255,255,255,0.05)` : "inset 0 1px 0 rgba(255,255,255,0.04)",
      ...style
    }}>
      {children}
    </div>
  );
}

// ── Metric card ───────────────────────────────────────────────────
function MetricCard({ icon, label, value, sub, color }) {
  return (
    <GlassCard glow={color} style={{ flex: 1, minWidth: 140 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
        <span style={{ fontSize: 22 }}>{icon}</span>
        <span style={{ color: C.muted, fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 600 }}>{label}</span>
      </div>
      <div style={{ color, fontSize: 28, fontWeight: 800, letterSpacing: "-0.02em", fontFamily: "monospace" }}>{value}</div>
      <div style={{ color: C.muted, fontSize: 11, marginTop: 4 }}>{sub}</div>
    </GlassCard>
  );
}

// ── Custom chart tooltip ──────────────────────────────────────────
function ChartTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "rgba(6,13,8,0.95)", border: `1px solid ${C.border}`, borderRadius: 8, padding: "8px 12px", fontSize: 11 }}>
      <div style={{ color: C.green, marginBottom: 4, fontWeight: 700 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color || C.text }}>{p.name}: <b>{p.value}</b></div>
      ))}
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────
export default function PeatGuardAI() {
  const [selectedZone, setSelectedZone] = useState(ZONES[0]);
  const [layers, setLayers] = useState({ fireRisk: true, hotspots: true, vegetation: true });
  const [hornbillMode, setHornbillMode] = useState(false);
  const [showCarbon, setShowCarbon] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 3000);
    return () => clearInterval(id);
  }, []);

  const z = selectedZone || ZONES[0];
  const riskCol = riskColor(z.risk);

  // AI explanation factors
  const factors = [
    { icon: "🌿", label: "Vegetation Dryness (NDVI)", val: z.ndvi, base: 0.72, delta: (((z.ndvi - 0.72) / 0.72) * 100).toFixed(0), msg: "indicates vegetation dryness", unit: "" },
    { icon: "🌧️", label: "Drought Index (Rainfall Δ)", val: z.rain, base: 0, delta: z.rain, msg: "drought stress detected", unit: "%" },
    { icon: "🌡️", label: "Thermal Anomaly", val: z.temp, base: 28, delta: (z.temp - 28).toFixed(1), msg: "above baseline temperature", unit: "°C" },
    { icon: "🔥", label: "Hotspot Persistence", val: z.hotspots, base: 0, delta: z.hotspots, msg: "hotspot events recorded", unit: " events" },
  ];

  const totalCarbon = z.risk * 12.4; // tons CO₂e per km² (mock)

  return (
    <div style={{
      minHeight: "100vh", background: C.bg, color: C.text,
      fontFamily: "'Poppins', 'Segoe UI', sans-serif",
      backgroundImage: "radial-gradient(ellipse at 0% 0%, rgba(11,61,46,0.3) 0%, transparent 50%), radial-gradient(ellipse at 100% 100%, rgba(80,10,10,0.2) 0%, transparent 50%)",
    }}>
      {/* Header */}
      <header style={{
        borderBottom: `1px solid ${C.border}`, padding: "14px 28px",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        background: "rgba(6,13,8,0.8)", backdropFilter: "blur(20px)",
        position: "sticky", top: 0, zIndex: 100,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ width: 38, height: 38, borderRadius: "50%", background: `conic-gradient(from 0deg, ${C.green}, ${C.amber}, ${C.red}, ${C.green})`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>🌿</div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 17, letterSpacing: "-0.01em" }}>PeatGuard <span style={{ color: C.green }}>AI</span></div>
            <div style={{ color: C.muted, fontSize: 10, letterSpacing: "0.12em" }}>PEAT FIRE RISK MONITORING · SOUTHERN THAILAND</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {/* Live indicator */}
          <div style={{ display: "flex", alignItems: "center", gap: 6, background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.3)", borderRadius: 20, padding: "4px 12px" }}>
            <div style={{ width: 7, height: 7, borderRadius: "50%", background: C.green, boxShadow: `0 0 8px ${C.green}`, animation: "pulse 1.5s infinite" }}/>
            <span style={{ fontSize: 11, color: C.green, fontWeight: 600 }}>LIVE</span>
          </div>
          <button onClick={() => setHornbillMode(h => !h)} style={{
            background: hornbillMode ? "rgba(84,196,84,0.2)" : "rgba(255,255,255,0.04)",
            border: `1px solid ${hornbillMode ? C.green : C.border}`,
            color: hornbillMode ? C.green : C.muted, borderRadius: 8, padding: "6px 14px", fontSize: 11, cursor: "pointer", fontWeight: 600,
          }}>🐦 Hornbill Mode</button>
          <button onClick={() => setShowCarbon(c => !c)} style={{
            background: showCarbon ? "rgba(20,184,166,0.2)" : "rgba(255,255,255,0.04)",
            border: `1px solid ${showCarbon ? C.teal : C.border}`,
            color: showCarbon ? C.teal : C.muted, borderRadius: 8, padding: "6px 14px", fontSize: 11, cursor: "pointer", fontWeight: 600,
          }}>🌍 Carbon Panel</button>
          <button onClick={() => alert("📄 Generating PDF report... (mock)")} style={{
            background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.3)",
            color: C.amber, borderRadius: 8, padding: "6px 14px", fontSize: 11, cursor: "pointer", fontWeight: 600,
          }}>⬇️ Export PDF</button>
        </div>
      </header>

      <div style={{ padding: "20px 28px", maxWidth: 1400, margin: "0 auto" }}>

        {/* Summary Cards */}
        <div style={{ display: "flex", gap: 14, marginBottom: 20, flexWrap: "wrap" }}>
          <MetricCard icon="🔥" label="Fire Risk Level" value={riskLabel(z.risk)} sub={`Score: ${z.risk}/100 · Zone ${z.id}`} color={riskCol}/>
          <MetricCard icon="🌍" label="Carbon Loss Risk" value={`${totalCarbon.toFixed(0)} t`} sub="CO₂e/km² projected" color={C.amber}/>
          <MetricCard icon="🐦" label="Biodiversity Risk" value={z.risk >= 70 ? "CRITICAL" : z.risk >= 45 ? "ELEVATED" : "LOW"} sub="Hornbill habitat pressure" color={z.risk >= 70 ? C.red : z.risk >= 45 ? C.amber : C.green}/>
          <MetricCard icon="🚨" label="Active Alerts" value={ZONES.filter(x => x.risk >= 45).length} sub={`${ZONES.filter(x => x.risk >= 70).length} critical zones`} color={C.red}/>
        </div>

        {/* Alerts */}
        <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
          {ZONES.filter(z => z.risk >= 45).map(z => (
            <div key={z.id} style={{
              background: z.risk >= 70 ? "rgba(239,68,68,0.1)" : "rgba(245,158,11,0.1)",
              border: `1px solid ${z.risk >= 70 ? C.red : C.amber}44`,
              borderRadius: 8, padding: "7px 14px", fontSize: 11, display: "flex", alignItems: "center", gap: 7,
              color: z.risk >= 70 ? C.red : C.amber,
            }}>
              <span>{z.risk >= 70 ? "🔥" : "⚠️"}</span>
              <span><b>Zone {z.id}</b> — {z.risk >= 70 ? "CRITICAL" : "WARNING"}: {z.name} · Risk {z.risk}%</span>
            </div>
          ))}
        </div>

        {/* Main grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 18, marginBottom: 18 }}>
          {/* Map */}
          <div>
            <GlassCard style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ padding: "14px 18px", borderBottom: `1px solid ${C.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>🗺️ Peatland Fire Risk Map</div>
                <div style={{ display: "flex", gap: 8 }}>
                  {Object.entries(layers).map(([key, on]) => (
                    <button key={key} onClick={() => setLayers(l => ({ ...l, [key]: !l[key] }))} style={{
                      background: on ? "rgba(34,197,94,0.15)" : "rgba(255,255,255,0.03)",
                      border: `1px solid ${on ? C.green + "55" : C.border}`,
                      color: on ? C.green : C.muted, borderRadius: 6, padding: "4px 10px", fontSize: 10, cursor: "pointer", fontWeight: 600,
                      textTransform: "capitalize",
                    }}>
                      {key === "fireRisk" ? "🔥 Fire Risk" : key === "hotspots" ? "🔴 Hotspots" : "🌿 Vegetation"}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ padding: 14 }}>
                <PeatMap selectedZone={selectedZone} onSelectZone={setSelectedZone} layers={layers}/>
              </div>
            </GlassCard>
          </div>

          {/* Right panel */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* Zone list */}
            <GlassCard>
              <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 12, color: C.green, letterSpacing: "0.08em" }}>MONITORING ZONES</div>
              {ZONES.map(zone => (
                <div key={zone.id} onClick={() => setSelectedZone(zone)} style={{
                  display: "flex", alignItems: "center", gap: 10, padding: "9px 10px", borderRadius: 8, cursor: "pointer",
                  background: selectedZone?.id === zone.id ? `${riskColor(zone.risk)}11` : "transparent",
                  border: `1px solid ${selectedZone?.id === zone.id ? riskColor(zone.risk) + "44" : "transparent"}`,
                  marginBottom: 5, transition: "all 0.2s",
                }}>
                  <div style={{ width: 10, height: 10, borderRadius: "50%", background: riskColor(zone.risk), flexShrink: 0, boxShadow: `0 0 6px ${riskColor(zone.risk)}` }}/>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{zone.name}</div>
                    <div style={{ fontSize: 10, color: C.muted }}>Risk: {zone.risk} · {zone.hotspots} hotspots</div>
                  </div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: riskColor(zone.risk), fontFamily: "monospace" }}>{zone.risk}</div>
                </div>
              ))}
            </GlassCard>

            {/* AI Explanation */}
            <GlassCard glow={riskCol}>
              <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 10, color: riskCol, letterSpacing: "0.08em" }}>🤖 AI RISK EXPLANATION · Zone {z.id}</div>
              <div style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <span style={{ fontSize: 11, color: C.muted }}>Risk Score</span>
                  <span style={{ fontSize: 11, color: riskCol, fontWeight: 700 }}>{z.risk}/100</span>
                </div>
                <div style={{ background: "rgba(255,255,255,0.05)", borderRadius: 4, overflow: "hidden", height: 6 }}>
                  <div style={{ height: "100%", width: `${z.risk}%`, background: `linear-gradient(90deg, ${C.green}, ${C.amber}, ${riskCol})`, borderRadius: 4, transition: "width 0.6s" }}/>
                </div>
              </div>
              {factors.map((f, i) => {
                const pct = Math.abs(parseFloat(f.delta));
                const bad = parseFloat(f.delta) < 0 || (f.label.includes("Thermal") && parseFloat(f.delta) > 0) || (f.label.includes("Hotspot") && f.val > 0);
                return (
                  <div key={i} style={{ marginBottom: 10, padding: "8px 10px", background: bad ? "rgba(239,68,68,0.06)" : "rgba(34,197,94,0.06)", borderRadius: 8, borderLeft: `3px solid ${bad ? C.red : C.green}` }}>
                    <div style={{ fontSize: 11, color: bad ? C.red : C.green, fontWeight: 600, marginBottom: 3 }}>
                      {f.icon} {f.label}
                    </div>
                    <div style={{ fontSize: 10, color: C.muted }}>
                      {f.delta}{f.unit} — {f.msg}
                    </div>
                  </div>
                );
              })}
            </GlassCard>
          </div>
        </div>

        {/* Carbon panel */}
        {showCarbon && (
          <GlassCard glow={C.teal} style={{ marginBottom: 18 }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: C.teal, marginBottom: 14 }}>🌍 Carbon & Ecosystem Impact Estimation</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14 }}>
              {[
                { label: "CO₂ Release Risk", val: `${totalCarbon.toFixed(0)} t/km²`, icon: "💨" },
                { label: "Peat Depth (est.)", val: "3.2 m", icon: "🪨" },
                { label: "Carbon Stock", val: "1,420 t C/ha", icon: "🌑" },
                { label: "Burn Recovery Time", val: "50–200 yrs", icon: "♻️" },
              ].map((c, i) => (
                <div key={i} style={{ background: "rgba(20,184,166,0.08)", borderRadius: 10, padding: 14, textAlign: "center" }}>
                  <div style={{ fontSize: 24, marginBottom: 6 }}>{c.icon}</div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: C.teal }}>{c.val}</div>
                  <div style={{ fontSize: 10, color: C.muted, marginTop: 4 }}>{c.label}</div>
                </div>
              ))}
            </div>
          </GlassCard>
        )}

        {/* Charts grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, marginBottom: 18 }}>
          {/* NDVI */}
          <GlassCard>
            <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 14, color: C.green }}>🌿 NDVI TREND (Vegetation Health)</div>
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={TIME_DATA} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="ndviGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={C.green} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={C.green} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)"/>
                <XAxis dataKey="month" tick={{ fill: C.muted, fontSize: 9 }} interval={3}/>
                <YAxis tick={{ fill: C.muted, fontSize: 9 }} domain={[0.2, 0.85]}/>
                <Tooltip content={<ChartTip/>}/>
                <ReferenceLine y={0.72} stroke={C.green} strokeDasharray="4 2" opacity={0.5} label={{ value: "baseline", fill: C.muted, fontSize: 8 }}/>
                <Area type="monotone" dataKey="ndvi" stroke={C.green} strokeWidth={2} fill="url(#ndviGrad)" name="NDVI"/>
              </AreaChart>
            </ResponsiveContainer>
          </GlassCard>

          {/* Rainfall */}
          <GlassCard>
            <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 14, color: C.teal }}>🌧️ RAINFALL vs BASELINE (mm)</div>
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={TIME_DATA} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="rainGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={C.teal} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={C.teal} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)"/>
                <XAxis dataKey="month" tick={{ fill: C.muted, fontSize: 9 }} interval={3}/>
                <YAxis tick={{ fill: C.muted, fontSize: 9 }}/>
                <Tooltip content={<ChartTip/>}/>
                <Area type="monotone" dataKey="baseline_rainfall" stroke={C.teal} strokeWidth={1} fill="none" strokeDasharray="4 2" name="Baseline" opacity={0.5}/>
                <Area type="monotone" dataKey="rainfall" stroke={C.teal} strokeWidth={2} fill="url(#rainGrad)" name="Rainfall"/>
              </AreaChart>
            </ResponsiveContainer>
          </GlassCard>

          {/* Temperature */}
          <GlassCard>
            <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 14, color: C.amber }}>🌡️ TEMPERATURE TREND (°C)</div>
            <ResponsiveContainer width="100%" height={160}>
              <LineChart data={TIME_DATA} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)"/>
                <XAxis dataKey="month" tick={{ fill: C.muted, fontSize: 9 }} interval={3}/>
                <YAxis tick={{ fill: C.muted, fontSize: 9 }} domain={[25, 38]}/>
                <Tooltip content={<ChartTip/>}/>
                <ReferenceLine y={28} stroke={C.amber} strokeDasharray="4 2" opacity={0.5} label={{ value: "baseline", fill: C.muted, fontSize: 8 }}/>
                <Line type="monotone" dataKey="temp" stroke={C.amber} strokeWidth={2} dot={false} name="Temp (°C)"/>
                <Line type="monotone" dataKey="baseline_temp" stroke={C.amber} strokeDasharray="4 2" strokeWidth={1} dot={false} name="Baseline" opacity={0.4}/>
              </LineChart>
            </ResponsiveContainer>
          </GlassCard>

          {/* Hotspots */}
          <GlassCard>
            <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 14, color: C.red }}>🔥 HOTSPOT FREQUENCY (events/month)</div>
            <ResponsiveContainer width="100%" height={160}>
              <BarChart data={TIME_DATA} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="hotGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={C.red} stopOpacity={0.9}/>
                    <stop offset="100%" stopColor={C.amber} stopOpacity={0.6}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)"/>
                <XAxis dataKey="month" tick={{ fill: C.muted, fontSize: 9 }} interval={3}/>
                <YAxis tick={{ fill: C.muted, fontSize: 9 }}/>
                <Tooltip content={<ChartTip/>}/>
                <Bar dataKey="hotspots" fill="url(#hotGrad)" name="Hotspots" radius={[3, 3, 0, 0]}/>
              </BarChart>
            </ResponsiveContainer>
          </GlassCard>
        </div>

        {/* Baseline comparison table */}
        <GlassCard>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 14, color: C.text }}>📊 Baseline vs Current Comparison · Zone {z.id}</div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr>
                {["Variable", "Baseline", "Current", "Anomaly", "Risk Factor"].map(h => (
                  <th key={h} style={{ textAlign: "left", padding: "8px 12px", color: C.muted, fontSize: 10, letterSpacing: "0.1em", borderBottom: `1px solid ${C.border}`, fontWeight: 700 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { var: "NDVI", base: "0.72", cur: z.ndvi.toFixed(2), anom: `${(((z.ndvi - 0.72) / 0.72) * 100).toFixed(0)}%`, bad: z.ndvi < 0.72 },
                { var: "Rainfall", base: "250 mm", cur: `${(250 + z.rain * 2.5).toFixed(0)} mm`, anom: `${z.rain}%`, bad: z.rain < 0 },
                { var: "Temperature", base: "28°C", cur: `${z.temp}°C`, anom: `+${(z.temp - 28).toFixed(1)}°C`, bad: z.temp > 28 },
                { var: "Hotspot Events", base: "0", cur: `${z.hotspots}`, anom: `+${z.hotspots}`, bad: z.hotspots > 0 },
              ].map((row, i) => (
                <tr key={i} style={{ borderBottom: `1px solid rgba(255,255,255,0.03)` }}>
                  <td style={{ padding: "10px 12px", color: C.text, fontWeight: 600 }}>{row.var}</td>
                  <td style={{ padding: "10px 12px", color: C.muted, fontFamily: "monospace" }}>{row.base}</td>
                  <td style={{ padding: "10px 12px", color: C.text, fontFamily: "monospace" }}>{row.cur}</td>
                  <td style={{ padding: "10px 12px", color: row.bad ? C.red : C.green, fontWeight: 700, fontFamily: "monospace" }}>{row.anom}</td>
                  <td style={{ padding: "10px 12px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <div style={{ flex: 1, height: 4, background: "rgba(255,255,255,0.06)", borderRadius: 2, overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${Math.min(100, Math.abs(parseFloat(row.anom)) * 1.5)}%`, background: row.bad ? C.red : C.green, borderRadius: 2 }}/>
                      </div>
                      <span style={{ fontSize: 10, color: row.bad ? C.red : C.green, minWidth: 50 }}>{row.bad ? "⚠️ Risk" : "✅ OK"}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </GlassCard>

        {/* Hornbill habitat */}
        {hornbillMode && (
          <GlassCard glow={C.lime} style={{ marginTop: 18 }}>
            <div style={{ fontWeight: 700, fontSize: 13, color: C.lime, marginBottom: 14 }}>🐦 Hornbill Habitat Mode — Great Hornbill (Buceros bicornis)</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
              {[
                { icon: "🌳", label: "Nesting Tree Loss", val: `${(z.risk * 0.3).toFixed(0)}%`, desc: "Old-growth cavity trees at risk" },
                { icon: "🍎", label: "Food Source Stress", val: z.risk >= 70 ? "Critical" : "Moderate", desc: "Fig tree phenology disrupted by drought" },
                { icon: "🗺️", label: "Habitat Connectivity", val: z.risk >= 70 ? "Fragmented" : "Partially intact", desc: "Corridor between forest patches" },
              ].map((h, i) => (
                <div key={i} style={{ background: "rgba(132,204,22,0.06)", borderRadius: 10, padding: 14 }}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>{h.icon}</div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: C.lime }}>{h.val}</div>
                  <div style={{ fontSize: 11, color: C.text, marginTop: 4 }}>{h.label}</div>
                  <div style={{ fontSize: 10, color: C.muted, marginTop: 4 }}>{h.desc}</div>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 14, padding: 12, background: "rgba(132,204,22,0.06)", borderRadius: 10, fontSize: 11, color: C.muted, lineHeight: 1.7 }}>
              🐦 <b style={{ color: C.lime }}>Great Hornbill</b> populations in southern Thailand depend on large-diameter trees within peat swamp forests. Peat fires destroy nesting cavities and reduce fruiting tree density — threatening this flagship species and indicating broader ecosystem collapse. Fire risk above <b style={{ color: C.red }}>70%</b> correlates with critical habitat loss.
            </div>
          </GlassCard>
        )}

        {/* Footer */}
        <div style={{ textAlign: "center", padding: "24px 0 8px", color: C.muted, fontSize: 10, letterSpacing: "0.08em" }}>
          PEATGUARD AI · SIMULATED DATA FOR DEMONSTRATION · Southern Thailand Peatland Monitoring System · v2.1.0
        </div>
      </div>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;600;700;800&display=swap');
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 6px; } ::-webkit-scrollbar-track { background: #060d08; } ::-webkit-scrollbar-thumb { background: #1a3320; border-radius: 3px; }
        @keyframes pulse { 0%,100%{opacity:1;box-shadow:0 0 8px #22c55e} 50%{opacity:0.5;box-shadow:0 0 20px #22c55e} }
      `}</style>
    </div>
  );
}
