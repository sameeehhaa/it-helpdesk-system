/**
 * Dashboard charts (Recharts).
 *
 * Palette follows the validated reference: series-1 blue, series-2 orange
 * (CVD ΔE 26.6). Orange is below 3:1 contrast on white, so the two-series
 * trend chart always has a legend, tooltip and a "View as table" option.
 * Single-series charts use one hue; titles name the measure.
 */
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CountItem, DailyCount } from '../../types/admin';

const CHART_COLORS = {
  series1: '#257de0',
  series2: '#f47230',
  grid: '#e7e7e7',
  axis: '#c2c2c2',
  tick: '#666666',
};

const tickStyle = { fill: CHART_COLORS.tick, fontSize: 12 };
const tooltipStyle = {
  contentStyle: { borderRadius: 6, borderColor: '#e2e8f0', fontSize: 13 },
  labelStyle: { color: '#191919', fontWeight: 600 },
};

function shortDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function DailyTrendChart({ data }: { data: DailyCount[] }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button
          type="button"
          onClick={() => setShowTable((value) => !value)}
          className="text-xs font-medium text-blue-700 hover:underline"
          aria-pressed={showTable}
        >
          {showTable ? 'View as chart' : 'View as table'}
        </button>
      </div>
      {showTable ? (
        <div className="max-h-72 overflow-y-auto">
          <table className="min-w-full text-sm">
            <caption className="sr-only">Tickets created and resolved per day</caption>
            <thead className="sticky top-0 bg-white text-left text-xs uppercase text-slate-600">
              <tr>
                <th scope="col" className="py-1 pr-4">Date</th>
                <th scope="col" className="py-1 pr-4 text-right">Created</th>
                <th scope="col" className="py-1 text-right">Resolved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {[...data].reverse().map((row) => (
                <tr key={row.date}>
                  <td className="py-1 pr-4">{shortDate(row.date)}</td>
                  <td className="py-1 pr-4 text-right">{row.created}</td>
                  <td className="py-1 text-right">{row.resolved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-72" role="img" aria-label="Line chart of tickets created and resolved per day over the last 30 days">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
              <CartesianGrid stroke={CHART_COLORS.grid} vertical={false} />
              <XAxis dataKey="date" tickFormatter={shortDate} tick={tickStyle} stroke={CHART_COLORS.axis} minTickGap={24} />
              <YAxis allowDecimals={false} tick={tickStyle} stroke={CHART_COLORS.axis} />
              <Tooltip {...tooltipStyle} labelFormatter={(label) => shortDate(String(label))} />
              <Legend iconType="plainline" wrapperStyle={{ fontSize: 13, color: CHART_COLORS.tick }} />
              <Line type="monotone" dataKey="created" name="Created" stroke={CHART_COLORS.series1} strokeWidth={2} dot={false} activeDot={{ r: 5 }} />
              <Line type="monotone" dataKey="resolved" name="Resolved" stroke={CHART_COLORS.series2} strokeWidth={2} dot={false} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

interface CountBarChartProps {
  data: CountItem[];
  labels: Record<string, string>;
  measure: string;
}

/** Single-series horizontal bar chart (magnitude by category). */
export function CountBarChart({ data, labels, measure }: CountBarChartProps) {
  const rows = data.map((item) => ({ name: labels[item.key] ?? item.key, count: item.count }));
  const height = Math.max(160, rows.length * 36 + 24);
  return (
    <div style={{ height }} role="img" aria-label={`Bar chart: ${measure}. ${rows.map((r) => `${r.name} ${r.count}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 24, bottom: 0, left: 8 }} barCategoryGap={8}>
          <CartesianGrid stroke={CHART_COLORS.grid} horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={tickStyle} stroke={CHART_COLORS.axis} />
          <YAxis type="category" dataKey="name" width={120} tick={tickStyle} stroke={CHART_COLORS.axis} />
          <Tooltip {...tooltipStyle} cursor={{ fill: '#f1f5f9' }} />
          <Bar dataKey="count" name={measure} fill={CHART_COLORS.series1} radius={[0, 4, 4, 0]} maxBarSize={20} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
