"use client";

import * as React from "react";

type Unit = "cm" | "in";

const TOPS_ROWS = [
  { size: "XS", chestCm: 96, lengthCm: 66, shoulderCm: 44 },
  { size: "S", chestCm: 102, lengthCm: 68, shoulderCm: 46 },
  { size: "M", chestCm: 108, lengthCm: 71, shoulderCm: 48 },
  { size: "L", chestCm: 114, lengthCm: 73, shoulderCm: 50 },
  { size: "XL", chestCm: 120, lengthCm: 76, shoulderCm: 52 },
  { size: "XXL", chestCm: 126, lengthCm: 78, shoulderCm: 54 },
] as const;

const BOTTOMS_ROWS = [
  { size: "28", waistCm: 74, inseamCm: 77, thighCm: 62 },
  { size: "30", waistCm: 79, inseamCm: 78, thighCm: 65 },
  { size: "32", waistCm: 84, inseamCm: 79, thighCm: 68 },
  { size: "34", waistCm: 89, inseamCm: 80, thighCm: 71 },
  { size: "36", waistCm: 94, inseamCm: 81, thighCm: 74 },
] as const;

function fmt(cm: number, unit: Unit): string {
  return unit === "cm" ? `${cm} cm` : `${(cm / 2.54).toFixed(1)}"`;
}

export function SizeGuideView() {
  const [unit, setUnit] = React.useState<Unit>("cm");
  const [chestCm, setChestCm] = React.useState(102);
  const [preference, setPreference] = React.useState<"regular" | "relaxed" | "baggy">("relaxed");

  const effectiveChest =
    preference === "baggy" ? chestCm + 4 : preference === "relaxed" ? chestCm + 2 : chestCm;
  const recommendedTop =
    TOPS_ROWS.find((row) => row.chestCm >= effectiveChest + 6)?.size ?? "XXL";

  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <header className="flex flex-col items-center gap-2 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          Sizing &amp; Fit
        </p>
        <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Garment Size Guide</h1>
        <div className="mt-3 inline-flex rounded-full border border-border bg-card p-1 text-xs">
          {(["cm", "in"] as const).map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => setUnit(u)}
              className={`rounded-full px-4 py-1 uppercase ${
                unit === u ? "bg-foreground font-medium text-background" : "text-muted-foreground"
              }`}
            >
              {u}
            </button>
          ))}
        </div>
      </header>

      {/* Size Recommendation Helper */}
      <div className="mt-10 rounded-3xl border border-border bg-card p-6">
        <h2 className="text-base font-medium">Quick Top Size Helper</h2>
        <div className="mt-4 grid items-end gap-4 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs">
            <span>Body Chest ({unit})</span>
            <input
              type="number"
              min={76}
              max={135}
              value={unit === "cm" ? chestCm : Math.round(chestCm / 2.54)}
              onChange={(e) => {
                const raw = Number(e.target.value) || 96;
                setChestCm(unit === "cm" ? raw : Math.round(raw * 2.54));
              }}
              className="h-10 rounded-full border border-border bg-background px-4 text-sm"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span>Preferred Fit</span>
            <select
              value={preference}
              onChange={(e) => setPreference(e.target.value as typeof preference)}
              className="h-10 rounded-full border border-border bg-background px-4 text-sm"
            >
              <option value="regular">Regular</option>
              <option value="relaxed">Relaxed</option>
              <option value="baggy">Baggy / Oversized</option>
            </select>
          </label>
          <div className="rounded-2xl border border-border bg-background p-3 text-xs">
            <span className="text-muted-foreground">Suggested starting size:</span>
            <p className="mt-0.5 text-lg font-medium text-foreground">{recommendedTop}</p>
          </div>
        </div>
      </div>

      {/* Tops Table */}
      <div className="mt-10 overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            <tr>
              <th className="p-4">Top Size</th>
              <th className="p-4">Garment Chest</th>
              <th className="p-4">Length</th>
              <th className="p-4">Shoulder</th>
            </tr>
          </thead>
          <tbody>
            {TOPS_ROWS.map((row) => (
              <tr key={row.size} className="border-b border-border/60 last:border-0">
                <td className="p-4 font-medium">{row.size}</td>
                <td className="p-4">{fmt(row.chestCm, unit)}</td>
                <td className="p-4">{fmt(row.lengthCm, unit)}</td>
                <td className="p-4">{fmt(row.shoulderCm, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Bottoms Table */}
      <div className="mt-8 overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-border text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
            <tr>
              <th className="p-4">Denim / Jean Size</th>
              <th className="p-4">Waist</th>
              <th className="p-4">Inseam</th>
              <th className="p-4">Thigh (Baggy / Wide)</th>
            </tr>
          </thead>
          <tbody>
            {BOTTOMS_ROWS.map((row) => (
              <tr key={row.size} className="border-b border-border/60 last:border-0">
                <td className="p-4 font-medium">{row.size}</td>
                <td className="p-4">{fmt(row.waistCm, unit)}</td>
                <td className="p-4">{fmt(row.inseamCm, unit)}</td>
                <td className="p-4">{fmt(row.thighCm, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

