import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { apiRequest } from "@/lib/queryClient";
import { MacroRing, MacroBars } from "@/components/MacroRing";
import { Bell, ChevronRight, Trash2, Utensils, Coffee, Sun, Moon, Apple, BookOpen, Zap, Plus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { format, isToday, parseISO } from "date-fns";
import { ru } from "date-fns/locale";
import { useState } from "react";

const MEAL_TYPES = [
  { id: "breakfast", label: "Завтрак", icon: Coffee, color: "#F59E0B", time: "08:00" },
  { id: "lunch", label: "Обед", icon: Sun, color: "#3B82F6", time: "13:00" },
  { id: "dinner", label: "Ужин", icon: Moon, color: "#8B5CF6", time: "19:00" },
  { id: "snack", label: "Перекус", icon: Apple, color: "#10B981", time: "16:00" },
];

function getMealIcon(type: string) {
  return MEAL_TYPES.find(m => m.id === type) || MEAL_TYPES[0];
}

function todayStr() {
  return new Date().toISOString().split("T")[0];
}

export function Home() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const today = todayStr();

  const { data: profile } = useQuery({
    queryKey: ["/api/profile"],
    queryFn: () => apiRequest("GET", "/api/profile").then(r => r.json()),
  });

  const { data: meals = [], isLoading } = useQuery({
    queryKey: ["/api/meals/date", today],
    queryFn: () => apiRequest("GET", `/api/meals/date/${today}`).then(r => r.json()),
    refetchInterval: 30000,
  });

  const { data: summary } = useQuery({
    queryKey: ["/api/stats/daily", today],
    queryFn: () => apiRequest("GET", `/api/stats/daily/${today}`).then(r => r.json()),
    refetchInterval: 30000,
  });

  // Templates quick-apply
  const { data: templates = [] } = useQuery<any[]>({
    queryKey: ["/api/templates"],
    queryFn: () => apiRequest("GET", "/api/templates").then(r => r.json()),
  });

  const applyTemplateMutation = useMutation({
    mutationFn: (id: number) =>
      apiRequest("POST", `/api/templates/${id}/apply`, { date: today }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/meals/date"] });
      qc.invalidateQueries({ queryKey: ["/api/stats/daily"] });
      qc.invalidateQueries({ queryKey: ["/api/ai/recommendations"] });
      qc.invalidateQueries({ queryKey: ["/api/templates"] });
      toast({ title: "Шаблон применён ✓" });
    },
    onError: (e: any) => toast({ title: "Ошибка", description: e.message, variant: "destructive" }),
  });

  const { data: recs } = useQuery({
    queryKey: ["/api/ai/recommendations", today],
    queryFn: () => apiRequest("GET", `/api/ai/recommendations?date=${today}`).then(r => r.json()),
    refetchInterval: 60000,
  });

  const deleteMealMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/meals/session/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/meals/date"] });
      qc.invalidateQueries({ queryKey: ["/api/stats/daily"] });
      qc.invalidateQueries({ queryKey: ["/api/ai/recommendations"] });
      toast({ title: "Приём пищи удалён" });
    },
  });

  const totalCalories = summary?.totalCalories || 0;
  const totalProtein = summary?.totalProtein || 0;
  const totalFat = summary?.totalFat || 0;
  const totalCarbs = summary?.totalCarbs || 0;

  const goalCal = profile?.goalCalories || 3200;
  const goalProtein = profile?.goalProtein || 192;
  const goalFat = profile?.goalFat || 87;
  const goalCarbs = profile?.goalCarbs || 165;

  const calPct = Math.min(100, (totalCalories / goalCal) * 100);
  const remaining = Math.max(0, goalCal - totalCalories);

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? "Доброе утро" : hour < 18 ? "Добрый день" : "Добрый вечер";

  return (
    <div className="flex flex-col min-h-full">
      {/* Header */}
      <div className="bg-primary px-5 pt-4 pb-6" style={{ paddingTop: "calc(env(safe-area-inset-top) + 16px)" }}>
        <div className="flex justify-between items-start mb-5">
          <div>
            <p className="text-primary-foreground/70 text-sm">{greeting}</p>
            <h1 className="text-xl font-bold text-primary-foreground">
              {profile?.name || "Пользователь"} 👋
            </h1>
            <p className="text-primary-foreground/60 text-xs mt-0.5">
              {format(now, "EEEE, d MMMM", { locale: ru })}
            </p>
          </div>
          <button
            onClick={() => navigate("/profile")}
            className="w-10 h-10 rounded-full bg-primary-foreground/20 flex items-center justify-center"
            data-testid="button-profile"
          >
            <Bell size={18} className="text-primary-foreground" />
          </button>
        </div>

        {/* Main calorie ring */}
        <div className="flex items-center gap-5">
          <div className="relative">
            <svg width={110} height={110} style={{ transform: "rotate(-90deg)" }}>
              <circle cx={55} cy={55} r={46} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth={10} />
              <circle
                cx={55} cy={55} r={46}
                fill="none"
                stroke="white"
                strokeWidth={10}
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 46}
                strokeDashoffset={2 * Math.PI * 46 * (1 - calPct / 100)}
                style={{ transition: "stroke-dashoffset 0.8s cubic-bezier(0.34,1.56,0.64,1)" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold text-white leading-none">{Math.round(totalCalories)}</span>
              <span className="text-white/70 text-[10px] leading-tight">из {goalCal}</span>
              <span className="text-white/60 text-[9px]">ккал</span>
            </div>
          </div>

          <div className="flex-1 space-y-3">
            <div>
              <p className="text-white/60 text-[10px] mb-1">Осталось</p>
              <p className="text-2xl font-bold text-white">{Math.round(remaining)} <span className="text-sm font-normal text-white/70">ккал</span></p>
            </div>
            <div className="flex gap-3">
              {[
                { label: "Б", value: totalProtein, goal: goalProtein, color: "#93C5FD" },
                { label: "Ж", value: totalFat, goal: goalFat, color: "#FCD34D" },
                { label: "У", value: totalCarbs, goal: goalCarbs, color: "#C4B5FD" },
              ].map(m => (
                <div key={m.label} className="flex flex-col">
                  <span className="text-white/60 text-[9px]">{m.label}</span>
                  <span className="text-sm font-bold" style={{ color: m.color }}>{Math.round(m.value)}г</span>
                  <span className="text-white/40 text-[9px]">/{m.goal}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Recommendations */}
      {recs?.recommendations && recs.recommendations.length > 0 && (
        <div className="mx-4 -mt-2 mb-2">
          <Card className="border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800">
            <CardContent className="p-3">
              {recs.recommendations.slice(0, 2).map((rec: string, i: number) => (
                <p key={i} className="text-xs text-amber-800 dark:text-amber-300 flex gap-2">
                  <span>💡</span>
                  <span>{rec}</span>
                </p>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Templates quick-apply strip */}
      <div className="px-4 mt-3">
        <div className="flex justify-between items-center mb-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Мои шаблоны</p>
          <button
            onClick={() => navigate("/templates")}
            className="text-xs text-primary font-medium flex items-center gap-1"
            data-testid="button-manage-templates"
          >
            Управление <ChevronRight size={12} />
          </button>
        </div>
        {templates.length === 0 ? (
          <button
            onClick={() => navigate("/templates")}
            className="w-full flex items-center gap-3 p-3 rounded-xl border border-dashed border-border hover:border-primary/40 hover:bg-primary/5 transition-colors"
            data-testid="button-create-template-home"
          >
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
              <Plus size={16} className="text-primary" />
            </div>
            <div className="text-left">
              <p className="text-sm font-medium text-primary">Создать шаблон</p>
              <p className="text-xs text-muted-foreground">Завтрак, обед, ужин — одним касанием</p>
            </div>
          </button>
        ) : (
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            {templates.slice(0, 6).map((t: any) => {
              const MEAL_ICONS: Record<string, any> = { breakfast: Coffee, lunch: Sun, dinner: Moon, snack: Apple };
              const MEAL_COLORS: Record<string, string> = { breakfast: "#F59E0B", lunch: "#3B82F6", dinner: "#8B5CF6", snack: "#10B981" };
              const Icon = MEAL_ICONS[t.mealType] || Coffee;
              const color = MEAL_COLORS[t.mealType] || "#10B981";
              return (
                <div key={t.id} className="flex-shrink-0 flex flex-col items-center gap-1.5 p-3 rounded-xl border border-border bg-card min-w-[88px] max-w-[88px]">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: color + "20" }}>
                    <Icon size={16} style={{ color }} />
                  </div>
                  <p className="text-xs font-medium text-center leading-tight line-clamp-2 w-full">{t.name}</p>
                  <p className="text-[10px] text-muted-foreground">{Math.round(t.totalCalories)} ккал</p>
                  <button
                    onClick={() => applyTemplateMutation.mutate(t.id)}
                    disabled={applyTemplateMutation.isPending}
                    className="w-full flex items-center justify-center gap-1 py-1 rounded-lg bg-primary/10 text-primary text-[11px] font-semibold hover:bg-primary hover:text-white transition-colors"
                    data-testid={`button-quick-apply-${t.id}`}
                  >
                    <Zap size={10} /> Добавить
                  </button>
                </div>
              );
            })}
            {/* + Create new */}
            <div className="flex-shrink-0 flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border border-dashed border-border min-w-[88px] max-w-[88px]">
              <button
                onClick={() => navigate("/templates")}
                className="flex flex-col items-center gap-1 text-primary"
                data-testid="button-add-template-strip"
              >
                <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Plus size={16} className="text-primary" />
                </div>
                <p className="text-[11px] font-medium">Новый</p>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Macros detail */}
      <div className="px-4 mt-3 mb-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wide">Прогресс БЖУ</p>
            <MacroBars
              protein={totalProtein} proteinGoal={goalProtein}
              fat={totalFat} fatGoal={goalFat}
              carbs={totalCarbs} carbsGoal={goalCarbs}
              calories={totalCalories} caloriesGoal={goalCal}
            />
          </CardContent>
        </Card>
      </div>

      {/* Meals list */}
      <div className="px-4 pb-4">
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-semibold text-base">Приёмы пищи</h2>
          <button
            onClick={() => navigate("/add")}
            className="text-primary text-sm font-medium"
            data-testid="button-add-meal"
          >
            + Добавить
          </button>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2].map(i => (
              <div key={i} className="h-20 rounded-xl bg-muted animate-pulse" />
            ))}
          </div>
        ) : meals.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="p-8 flex flex-col items-center text-center gap-2">
              <Utensils size={32} className="text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">Нет записей за сегодня</p>
              <Button
                size="sm"
                onClick={() => navigate("/add")}
                data-testid="button-first-meal"
              >
                Добавить первый приём
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-2">
            {meals.map((meal: any) => {
              const mType = getMealIcon(meal.mealType);
              const MealIcon = mType.icon;
              return (
                <Card key={meal.id} className="meal-card overflow-hidden">
                  <CardContent className="p-0">
                    <div className="flex items-center gap-3 p-3">
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                        style={{ backgroundColor: mType.color + "20" }}
                      >
                        <MealIcon size={18} style={{ color: mType.color }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-sm">{mType.label}</p>
                          <span className="text-muted-foreground text-xs">{meal.time}</span>
                        </div>
                        <p className="text-xs text-muted-foreground truncate">
                          {meal.entries?.map((e: any) => e.foodName).join(", ") || ""}
                        </p>
                        <div className="flex gap-2 mt-1">
                          <span className="badge-cal text-[10px] font-medium px-1.5 py-0.5 rounded-full">
                            {Math.round(meal.totalCalories)} ккал
                          </span>
                          <span className="badge-protein text-[10px] font-medium px-1.5 py-0.5 rounded-full">
                            Б {Math.round(meal.totalProtein)}г
                          </span>
                          <span className="badge-fat text-[10px] font-medium px-1.5 py-0.5 rounded-full">
                            Ж {Math.round(meal.totalFat)}г
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => deleteMealMutation.mutate(meal.id)}
                        className="p-2 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                        data-testid={`button-delete-meal-${meal.id}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
