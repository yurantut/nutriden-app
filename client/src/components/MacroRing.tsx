interface MacroRingProps {
  value: number;
  max: number;
  color: string;
  size?: number;
  strokeWidth?: number;
  label?: string;
  unit?: string;
}

export function MacroRing({
  value,
  max,
  color,
  size = 80,
  strokeWidth = 8,
  label,
  unit = "г",
}: MacroRingProps) {
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const pct = Math.min(1, value / Math.max(max, 1));
  const offset = circumference * (1 - pct);

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
          {/* Track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            opacity={0.15}
          />
          {/* Fill */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: "stroke-dashoffset 0.7s cubic-bezier(0.34,1.56,0.64,1)" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-sm font-bold leading-none" style={{ color }}>
            {Math.round(value)}
          </span>
          <span className="text-[9px] text-muted-foreground">{unit}</span>
        </div>
      </div>
      {label && (
        <span className="text-[10px] text-muted-foreground font-medium">{label}</span>
      )}
    </div>
  );
}

interface MacroBarsProps {
  protein: number; proteinGoal: number;
  fat: number; fatGoal: number;
  carbs: number; carbsGoal: number;
  calories: number; caloriesGoal: number;
}

export function MacroBars({ protein, proteinGoal, fat, fatGoal, carbs, carbsGoal, calories, caloriesGoal }: MacroBarsProps) {
  const bars = [
    { label: "Белок", value: protein, goal: proteinGoal, color: "#3B82F6", bg: "#DBEAFE" },
    { label: "Жиры", value: fat, goal: fatGoal, color: "#F59E0B", bg: "#FEF3C7" },
    { label: "Углеводы", value: carbs, goal: carbsGoal, color: "#A855F7", bg: "#F3E8FF" },
  ];

  return (
    <div className="space-y-3">
      {bars.map((b) => {
        const pct = Math.min(100, (b.value / Math.max(b.goal, 1)) * 100);
        const over = b.value > b.goal;
        return (
          <div key={b.label}>
            <div className="flex justify-between items-center mb-1">
              <span className="text-xs font-medium text-muted-foreground">{b.label}</span>
              <span className="text-xs font-semibold" style={{ color: b.color }}>
                {Math.round(b.value)} / {b.goal} г
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: b.bg }}>
              <div
                className="h-full rounded-full progress-fill"
                style={{
                  width: `${pct}%`,
                  backgroundColor: over ? "#EF4444" : b.color,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
