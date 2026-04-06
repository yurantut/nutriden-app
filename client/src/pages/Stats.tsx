import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { format, subDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfQuarter, endOfQuarter, subMonths, startOfYear, endOfYear } from "date-fns";
import { ru } from "date-fns/locale";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";
import { Card, CardContent } from "@/components/ui/card";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

const PERIODS = [
  { id: "week", label: "Неделя" },
  { id: "month", label: "Месяц" },
  { id: "quarter", label: "Квартал" },
  { id: "half", label: "Полгода" },
  { id: "year", label: "Год" },
];

function getDateRange(period: string): { start: string; end: string; label: string } {
  const now = new Date();
  const fmt = (d: Date) => d.toISOString().split("T")[0];
  switch (period) {
    case "week": return { start: fmt(startOfWeek(now, { weekStartsOn: 1 })), end: fmt(endOfWeek(now, { weekStartsOn: 1 })), label: `Неделя ${format(now, "d MMM", { locale: ru })}` };
    case "month": return { start: fmt(startOfMonth(now)), end: fmt(endOfMonth(now)), label: format(now, "LLLL yyyy", { locale: ru }) };
    case "quarter": return { start: fmt(startOfQuarter(now)), end: fmt(endOfQuarter(now)), label: `Q${Math.ceil((now.getMonth() + 1) / 3)} ${now.getFullYear()}` };
    case "half": return { start: fmt(subMonths(now, 6)), end: fmt(now), label: "Последние 6 месяцев" };
    case "year": return { start: fmt(startOfYear(now)), end: fmt(endOfYear(now)), label: String(now.getFullYear()) };
    default: return { start: fmt(subDays(now, 6)), end: fmt(now), label: "Неделя" };
  }
}

function avg(arr: number[]) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function StatCard({ label, value, unit, color, goal, trend }: { label: string; value: number; unit: string; color: string; goal?: number; trend?: number }) {
  const pct = goal ? Math.round((value / goal) * 100) : null;
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground font-medium mb-1">{label}</p>
        <div className="flex items-end gap-1">
          <span className="text-2xl font-bold" style={{ color }}>{Math.round(value)}</span>
          <span className="text-xs text-muted-foreground mb-0.5">{unit}</span>
          {trend !== undefined && trend !== 0 && (
            <span className={`ml-auto flex items-center gap-0.5 text-xs ${trend > 0 ? "text-green-600" : "text-red-500"}`}>
              {trend > 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
              {Math.abs(Math.round(trend))}
            </span>
          )}
        </div>
        {goal && pct !== null && (
          <div className="mt-2">
            <div className="flex justify-between text-[10px] text-muted-foreground mb-1">
              <span>Ср. к норме</span><span>{pct}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, pct)}%`, backgroundColor: color }} />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-xl shadow-lg p-3 text-xs">
      <p className="font-semibold mb-1">{label}</p>
      {payload.map((p: any) => (
        <p key={p.dataKey} style={{ color: p.color }}>
          {p.name}: <b>{Math.round(p.value)}</b>
        </p>
      ))}
    </div>
  );
};

export function Stats() {
  const [period, setPeriod] = useState("week");
  const [metric, setMetric] = useState<"calories" | "protein" | "fat" | "carbs">("protein");
  const range = getDateRange(period);

  const { data: profile } = useQuery({
    queryKey: ["/api/profile"],
    queryFn: () => apiRequest("GET", "/api/profile").then(r => r.json()),
  });

  const { data: summaries = [], isLoading } = useQuery({
    queryKey: ["/api/stats/range", range.start, range.end],
    queryFn: () => apiRequest("GET", `/api/stats/range?start=${range.start}&end=${range.end}`).then(r => r.json()),
  });

  const metricConfig = {
    calories: { key: "totalCalories", label: "Калории", color: "#22C55E", unit: "ккал", goal: profile?.goalCalories },
    protein: { key: "totalProtein", label: "Белок", color: "#3B82F6", unit: "г", goal: profile?.goalProtein },
    fat: { key: "totalFat", label: "Жиры", color: "#F59E0B", unit: "г", goal: profile?.goalFat },
    carbs: { key: "totalCarbs", label: "Углеводы", color: "#A855F7", unit: "г", goal: profile?.goalCarbs },
  }[metric];

  // Chart data
  const chartData = summaries.map((s: any) => ({
    date: format(new Date(s.date), period === "week" ? "EEE" : period === "month" ? "d" : "d MMM", { locale: ru }),
    [metric]: s[metricConfig.key],
  }));

  // Averages
  const vals = summaries.map((s: any) => s[metricConfig.key] as number).filter(Boolean);
  const avgVal = avg(vals);
  const maxVal = vals.length ? Math.max(...vals) : 0;
  const daysOnTrack = summaries.filter((s: any) => {
    const v = s[metricConfig.key];
    const g = metricConfig.goal;
    return g ? v >= g * 0.8 && v <= g * 1.2 : false;
  }).length;

  // All macros averages
  const avgProtein = avg(summaries.map((s: any) => s.totalProtein));
  const avgFat = avg(summaries.map((s: any) => s.totalFat));
  const avgCarbs = avg(summaries.map((s: any) => s.totalCarbs));
  const avgCal = avg(summaries.map((s: any) => s.totalCalories));

  return (
    <div className="flex flex-col min-h-full bg-background">
      {/* Header */}
      <div className="px-4 py-4 border-b border-border" style={{ paddingTop: "calc(env(safe-area-inset-top) + 16px)" }}>
        <h1 className="font-bold text-xl mb-1">Статистика</h1>
        <p className="text-sm text-muted-foreground">{range.label}</p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Period selector */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {PERIODS.map(p => (
            <button
              key={p.id}
              onClick={() => setPeriod(p.id)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                period === p.id ? "bg-primary text-white shadow" : "bg-muted text-muted-foreground"
              }`}
              data-testid={`button-period-${p.id}`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Metric selector */}
        <div className="grid grid-cols-4 gap-1.5">
          {(["protein", "fat", "carbs", "calories"] as const).map(m => {
            const cfg = { protein: { label: "Белок", color: "#3B82F6" }, fat: { label: "Жиры", color: "#F59E0B" }, carbs: { label: "Углеводы", color: "#A855F7" }, calories: { label: "Калории", color: "#22C55E" } }[m];
            return (
              <button
                key={m}
                onClick={() => setMetric(m)}
                className={`py-2 px-1 rounded-xl text-xs font-medium text-center transition-all border ${
                  metric === m ? "border-transparent text-white shadow" : "border-border bg-card text-muted-foreground"
                }`}
                style={metric === m ? { backgroundColor: cfg.color } : {}}
                data-testid={`button-metric-${m}`}
              >
                {cfg.label}
              </button>
            );
          })}
        </div>

        {/* Chart */}
        <Card>
          <CardContent className="p-4">
            <div className="flex justify-between items-center mb-3">
              <p className="text-sm font-semibold">{metricConfig.label} по дням</p>
              {metricConfig.goal && (
                <span className="text-xs text-muted-foreground">Цель: {metricConfig.goal} {metricConfig.unit}</span>
              )}
            </div>
            {isLoading ? (
              <div className="h-40 bg-muted animate-pulse rounded-xl" />
            ) : chartData.length === 0 ? (
              <div className="h-40 flex items-center justify-center text-muted-foreground text-sm">Нет данных за период</div>
            ) : (
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={chartData} barSize={period === "year" ? 6 : 14}>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                  <YAxis hide />
                  <Tooltip content={<CustomTooltip />} />
                  {metricConfig.goal && (
                    <ReferenceLine y={metricConfig.goal} stroke={metricConfig.color} strokeDasharray="4 2" strokeOpacity={0.5} />
                  )}
                  <Bar dataKey={metric} fill={metricConfig.color} radius={[4, 4, 0, 0]} name={metricConfig.label} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Stats cards */}
        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Ср. белок/день" value={avgProtein} unit="г" color="#3B82F6" goal={profile?.goalProtein} />
          <StatCard label="Ср. жиры/день" value={avgFat} unit="г" color="#F59E0B" goal={profile?.goalFat} />
          <StatCard label="Ср. углеводы/день" value={avgCarbs} unit="г" color="#A855F7" goal={profile?.goalCarbs} />
          <StatCard label="Ср. калории/день" value={avgCal} unit="ккал" color="#22C55E" goal={profile?.goalCalories} />
        </div>

        {/* Summary info */}
        <Card>
          <CardContent className="p-4 space-y-3">
            <p className="text-sm font-semibold">Итоги периода</p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Дней с данными</span>
                <span className="font-medium">{summaries.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Норма выполнена</span>
                <span className="font-medium text-green-600">{daysOnTrack} д</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Макс. белок</span>
                <span className="font-medium">{Math.round(Math.max(...summaries.map((s: any) => s.totalProtein), 0))} г</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Сумма белка</span>
                <span className="font-medium">{Math.round(summaries.reduce((a: number, s: any) => a + s.totalProtein, 0))} г</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
