import React, { useEffect, useState } from "react";

export default function App() {
  const [kpi, setKpi] = useState(null);
  const [forecast, setForecast] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    fetch("/api/kpi")
      .then((r) => r.json())
      .then(setKpi)
      .catch((e) => setErr(String(e)));
    fetch("/api/forecast")
      .then((r) => r.json())
      .then(setForecast)
      .catch(() => {});
  }, []);

  return (
    <main
      style={{
        fontFamily: "system-ui, sans-serif",
        maxWidth: 720,
        margin: "48px auto",
        padding: "0 16px",
      }}
    >
      <h1 style={{ marginBottom: 4 }}>skyCmd Clone</h1>
      <p style={{ color: "#666", marginTop: 0 }}>
        Occupancy across communities — data from Postgres, forecast from Python.
      </p>

      {err && <p style={{ color: "crimson" }}>Error: {err}</p>}

      <h2>Occupancy</h2>
      {!kpi && <p>Loading…</p>}
      {kpi && kpi.communities.length === 0 && (
        <p style={{ color: "#999" }}>No data (DATABASE_URL not set).</p>
      )}
      {kpi && kpi.communities.length > 0 && (
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "2px solid #ddd" }}>
              <th style={{ padding: 8 }}>Community</th>
              <th style={{ padding: 8 }}>Occupied</th>
              <th style={{ padding: 8 }}>Total</th>
              <th style={{ padding: 8 }}>Occupancy</th>
            </tr>
          </thead>
          <tbody>
            {kpi.communities.map((c) => (
              <tr key={c.name} style={{ borderBottom: "1px solid #eee" }}>
                <td style={{ padding: 8 }}>{c.name}</td>
                <td style={{ padding: 8 }}>{c.occupiedBeds}</td>
                <td style={{ padding: 8 }}>{c.totalBeds}</td>
                <td
                  style={{
                    padding: 8,
                    fontWeight: 600,
                    color: c.occupancyPct < 85 ? "crimson" : "green",
                  }}
                >
                  {c.occupancyPct}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Forecast (next 3 months)</h2>
      {forecast?.forecast ? (
        <p style={{ fontSize: 20 }}>
          {forecast.forecast.map((f) => `${f}%`).join("  →  ")}
        </p>
      ) : (
        <p style={{ color: "#999" }}>Python forecast unavailable.</p>
      )}
    </main>
  );
}
