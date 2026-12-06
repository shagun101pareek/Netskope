"use client";

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function AnalyticsChart({
  distribution,
  color = "var(--color-signal)",
  colors,
}: {
  distribution: { label: string; count: number }[];
  color?: string;
  colors?: string[];
}) {
  return (
    <div className="mt-4 h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={distribution} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="3 4" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--color-muted)" }} tickLine={false} axisLine={{ stroke: "var(--color-line)" }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--color-muted)" }} tickLine={false} axisLine={false} />
          <Tooltip
            cursor={{ fill: "rgb(255 255 255 / 0.04)" }}
            contentStyle={{ background: "var(--color-raised)", border: "1px solid var(--color-line-strong)", borderRadius: 8, fontSize: 12 }}
            labelStyle={{ color: "var(--color-soft)" }}
            itemStyle={{ color: "var(--color-ink)" }}
          />
          <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={44}>
            {distribution.map((item, index) => (
              <Cell key={item.label} fill={colors?.[index] ?? color} fillOpacity={0.85} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
