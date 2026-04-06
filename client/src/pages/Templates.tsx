import { useState } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  ArrowLeft, Plus, Trash2, ChevronRight, BookOpen,
  Check, X, Loader2, Search, ChevronDown, Utensils,
  Coffee, Sun, Moon, Apple, Zap,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

const MEAL_TYPES = [
  { id: "breakfast", label: "Завтрак",  icon: Coffee, color: "#F59E0B" },
  { id: "lunch",     label: "Обед",     icon: Sun,    color: "#3B82F6" },
  { id: "dinner",    label: "Ужин",     icon: Moon,   color: "#8B5CF6" },
  { id: "snack",     label: "Перекус",  icon: Apple,  color: "#10B981" },
];

interface FoodItem {
  id?: number;
  name: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
}

interface TemplateItem {
  id?: number;
  foodName: string;
  foodId?: number | null;
  amount: number;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
}

interface MealTemplate {
  id: number;
  name: string;
  mealType: string;
  totalCalories: number;
  totalProtein: number;
  totalFat: number;
  totalCarbs: number;
  usageCount: number;
  createdAt: string;
  items: TemplateItem[];
}

function calcMacros(food: FoodItem, amount: number) {
  const f = amount / 100;
  return {
    calories: Math.round(food.calories * f * 10) / 10,
    protein:  Math.round(food.protein  * f * 10) / 10,
    fat:      Math.round(food.fat      * f * 10) / 10,
    carbs:    Math.round(food.carbs    * f * 10) / 10,
  };
}

function getMealType(id: string) {
  return MEAL_TYPES.find(m => m.id === id) || MEAL_TYPES[0];
}

// ─────────────────────────────────────────────────────────────
// Main Page
// ─────────────────────────────────────────────────────────────
export function Templates() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [view, setView] = useState<"list" | "create">("list");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const { data: templates = [], isLoading } = useQuery<MealTemplate[]>({
    queryKey: ["/api/templates"],
    queryFn: () => apiRequest("GET", "/api/templates").then(r => r.json()),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/templates/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/templates"] });
      toast({ title: "Шаблон удалён" });
    },
  });

  const applyMutation = useMutation({
    mutationFn: ({ id, mealType }: { id: number; mealType: string }) =>
      apiRequest("POST", `/api/templates/${id}/apply`, {
        date: new Date().toISOString().split("T")[0],
        mealType,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/meals/date"] });
      qc.invalidateQueries({ queryKey: ["/api/stats/daily"] });
      qc.invalidateQueries({ queryKey: ["/api/ai/recommendations"] });
      qc.invalidateQueries({ queryKey: ["/api/templates"] });
      toast({ title: "Приём пищи добавлен из шаблона ✓" });
      navigate("/");
    },
    onError: (e: any) => toast({ title: "Ошибка", description: e.message, variant: "destructive" }),
  });

  if (view === "create") {
    return (
      <CreateTemplate
        onBack={() => setView("list")}
        onCreated={() => {
          qc.invalidateQueries({ queryKey: ["/api/templates"] });
          setView("list");
        }}
      />
    );
  }

  return (
    <div className="flex flex-col min-h-full bg-background">
      {/* Header */}
      <div
        className="flex items-center gap-3 px-4 py-4 border-b border-border"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 16px)" }}
      >
        <button
          onClick={() => navigate("/")}
          className="p-2 -ml-2 rounded-xl hover:bg-muted"
          data-testid="button-back"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <h1 className="font-semibold text-base">Мои шаблоны</h1>
          <p className="text-xs text-muted-foreground">Наборы блюд для быстрого добавления</p>
        </div>
        <Button size="sm" onClick={() => setView("create")} className="gap-1.5" data-testid="button-create-template">
          <Plus size={14} /> Создать
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        {isLoading && (
          <div className="flex justify-center py-12">
            <Loader2 size={24} className="animate-spin text-primary" />
          </div>
        )}

        {!isLoading && templates.length === 0 && (
          <EmptyState onCreate={() => setView("create")} />
        )}

        {templates.length > 0 && (
          <div className="space-y-3">
            {/* Quick-apply hint */}
            <p className="text-xs text-muted-foreground px-1">
              Нажмите «Добавить» чтобы применить шаблон к сегодняшнему дню одним касанием.
            </p>

            {templates.map(t => {
              const mt = getMealType(t.mealType);
              const Icon = mt.icon;
              const isExpanded = expandedId === t.id;

              return (
                <Card key={t.id} className="overflow-hidden">
                  <CardContent className="p-0">
                    {/* Header row */}
                    <div
                      className="flex items-center gap-3 p-4 cursor-pointer"
                      onClick={() => setExpandedId(isExpanded ? null : t.id)}
                      data-testid={`template-${t.id}`}
                    >
                      {/* Icon */}
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ backgroundColor: mt.color + "20" }}
                      >
                        <Icon size={18} style={{ color: mt.color }} />
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm truncate">{t.name}</p>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="text-xs text-muted-foreground">{mt.label}</span>
                          <span className="text-muted-foreground/40">·</span>
                          <span className="text-xs text-muted-foreground">{t.items.length} продукт{t.items.length === 1 ? "" : t.items.length < 5 ? "а" : "ов"}</span>
                          {t.usageCount > 0 && (
                            <>
                              <span className="text-muted-foreground/40">·</span>
                              <span className="text-xs text-primary font-medium">использован {t.usageCount}×</span>
                            </>
                          )}
                        </div>
                        {/* Macro summary */}
                        <div className="flex gap-2 mt-1.5 flex-wrap">
                          <span className="badge-cal text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                            {Math.round(t.totalCalories)} ккал
                          </span>
                          <span className="badge-protein text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                            Б {t.totalProtein.toFixed(0)}г
                          </span>
                          <span className="badge-fat text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                            Ж {t.totalFat.toFixed(0)}г
                          </span>
                          <span className="badge-carbs text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                            У {t.totalCarbs.toFixed(0)}г
                          </span>
                        </div>
                      </div>

                      {/* Chevron */}
                      <ChevronDown
                        size={16}
                        className={`text-muted-foreground transition-transform flex-shrink-0 ${isExpanded ? "rotate-180" : ""}`}
                      />
                    </div>

                    {/* Expanded items */}
                    {isExpanded && (
                      <div className="border-t border-border bg-muted/30 px-4 pb-3">
                        <div className="py-2 space-y-1.5">
                          {t.items.map((item, i) => (
                            <div key={i} className="flex items-center gap-2 py-1.5 border-b border-border/50 last:border-0">
                              <Utensils size={12} className="text-muted-foreground flex-shrink-0" />
                              <span className="text-sm flex-1 truncate">{item.foodName}</span>
                              <span className="text-xs text-muted-foreground">{item.amount}г</span>
                              <span className="badge-cal text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                                {Math.round(item.calories)} ккал
                              </span>
                            </div>
                          ))}
                        </div>

                        {/* Actions */}
                        <div className="flex gap-2 pt-1">
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-destructive hover:text-destructive border-destructive/30 hover:border-destructive/60 flex-shrink-0"
                            onClick={() => deleteMutation.mutate(t.id)}
                            disabled={deleteMutation.isPending}
                            data-testid={`button-delete-template-${t.id}`}
                          >
                            <Trash2 size={14} />
                          </Button>
                          <Button
                            size="sm"
                            className="flex-1 gap-1.5"
                            onClick={() => applyMutation.mutate({ id: t.id, mealType: t.mealType })}
                            disabled={applyMutation.isPending}
                            data-testid={`button-apply-template-${t.id}`}
                          >
                            {applyMutation.isPending
                              ? <Loader2 size={14} className="animate-spin" />
                              : <Zap size={14} />}
                            Добавить сегодня
                          </Button>
                        </div>
                      </div>
                    )}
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

// ─────────────────────────────────────────────────────────────
// Empty State
// ─────────────────────────────────────────────────────────────
function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 py-16 px-4 text-center">
      <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
        <BookOpen size={36} className="text-primary" />
      </div>
      <div className="space-y-1">
        <p className="font-semibold text-base">Шаблоны не созданы</p>
        <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
          Сохраните часто повторяющийся набор блюд — например стандартный завтрак — и добавляйте его одним нажатием
        </p>
      </div>

      {/* Example suggestions */}
      <div className="w-full max-w-xs space-y-2 mt-2">
        <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Примеры шаблонов</p>
        {[
          { icon: "☀️", name: "Завтрак атлета",    desc: "Овсянка + яйца + творог" },
          { icon: "🥗", name: "Обед protein-first", desc: "Куриная грудка + гречка + брокколи" },
          { icon: "🌙", name: "Ужин лёгкий",       desc: "Творог + кефир" },
        ].map((ex, i) => (
          <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-muted/60 text-left">
            <span className="text-xl">{ex.icon}</span>
            <div>
              <p className="text-sm font-medium">{ex.name}</p>
              <p className="text-xs text-muted-foreground">{ex.desc}</p>
            </div>
          </div>
        ))}
      </div>

      <Button onClick={onCreate} className="gap-2 w-full max-w-xs" data-testid="button-create-first-template">
        <Plus size={16} /> Создать первый шаблон
      </Button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Create Template form
// ─────────────────────────────────────────────────────────────
function CreateTemplate({ onBack, onCreated }: { onBack: () => void; onCreated: () => void }) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [mealType, setMealType] = useState("breakfast");
  const [showTypeMenu, setShowTypeMenu] = useState(false);
  const [items, setItems] = useState<(TemplateItem & { _key: number })[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [keySeq, setKeySeq] = useState(0);

  const { data: localFoods = [] } = useQuery<FoodItem[]>({
    queryKey: ["/api/foods/search", searchQuery],
    queryFn: () =>
      apiRequest("GET", `/api/foods/search?q=${encodeURIComponent(searchQuery)}`).then(r => r.json()),
  });

  const { data: offFoods = [], isFetching: offLoading } = useQuery<FoodItem[]>({
    queryKey: ["/api/foods/openfood", searchQuery],
    queryFn: () =>
      apiRequest("GET", `/api/foods/openfood?q=${encodeURIComponent(searchQuery)}`).then(r => r.json()),
    enabled: searchQuery.length > 2,
  });

  const allFoods: FoodItem[] = [
    ...localFoods,
    ...offFoods.filter(off =>
      !localFoods.some(l => l.name.toLowerCase() === off.name.toLowerCase())
    ),
  ];

  const saveMutation = useMutation({
    mutationFn: () =>
      apiRequest("POST", "/api/templates", {
        name: name.trim(),
        mealType,
        items: items.map(({ _key, ...item }) => item),
      }),
    onSuccess: () => {
      toast({ title: `Шаблон «${name}» сохранён ✓` });
      onCreated();
    },
    onError: (e: any) => toast({ title: "Ошибка", description: e.message, variant: "destructive" }),
  });

  function addFood(food: FoodItem, amount = 100) {
    const macros = calcMacros(food, amount);
    setItems(prev => [...prev, {
      _key: keySeq,
      foodName: food.name,
      foodId: food.id || null,
      amount,
      ...macros,
    }]);
    setKeySeq(k => k + 1);
    setSearchQuery("");
  }

  function updateAmount(idx: number, amount: number) {
    setItems(prev => prev.map((item, i) => {
      if (i !== idx) return item;
      const food: FoodItem = { name: item.foodName, calories: item.calories / (item.amount / 100), protein: item.protein / (item.amount / 100), fat: item.fat / (item.amount / 100), carbs: item.carbs / (item.amount / 100) };
      const macros = calcMacros(food, amount);
      return { ...item, amount, ...macros };
    }));
  }

  function removeItem(idx: number) {
    setItems(prev => prev.filter((_, i) => i !== idx));
  }

  const totals = items.reduce((acc, item) => ({
    calories: acc.calories + item.calories,
    protein:  acc.protein  + item.protein,
    fat:      acc.fat      + item.fat,
    carbs:    acc.carbs    + item.carbs,
  }), { calories: 0, protein: 0, fat: 0, carbs: 0 });

  const canSave = name.trim().length > 0 && items.length > 0;

  return (
    <div className="flex flex-col min-h-full bg-background">
      {/* Header */}
      <div
        className="flex items-center gap-3 px-4 py-4 border-b border-border"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 16px)" }}
      >
        <button onClick={onBack} className="p-2 -ml-2 rounded-xl hover:bg-muted" data-testid="button-back-create">
          <ArrowLeft size={20} />
        </button>
        <h1 className="font-semibold text-base flex-1">Новый шаблон</h1>
        <Button
          size="sm"
          onClick={() => saveMutation.mutate()}
          disabled={!canSave || saveMutation.isPending}
          data-testid="button-save-template"
        >
          {saveMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
          Сохранить
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">

        {/* Template name */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Название шаблона
          </label>
          <Input
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Например: Завтрак атлета"
            data-testid="input-template-name"
          />
        </div>

        {/* Meal type */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Тип приёма
          </label>
          <div className="relative">
            <button
              onClick={() => setShowTypeMenu(!showTypeMenu)}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-border bg-card text-sm font-medium"
              data-testid="button-template-meal-type"
            >
              <span className="flex items-center gap-2">
                {(() => {
                  const mt = getMealType(mealType);
                  const Icon = mt.icon;
                  return <><Icon size={16} style={{ color: mt.color }} />{mt.label}</>;
                })()}
              </span>
              <ChevronDown size={16} className="text-muted-foreground" />
            </button>
            {showTypeMenu && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-xl shadow-lg z-10 overflow-hidden">
                {MEAL_TYPES.map(t => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      onClick={() => { setMealType(t.id); setShowTypeMenu(false); }}
                      className={`w-full text-left px-4 py-3 text-sm flex items-center gap-2 hover:bg-muted transition-colors ${mealType === t.id ? "text-primary font-semibold" : ""}`}
                    >
                      <Icon size={16} style={{ color: t.color }} />
                      {t.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Added items */}
        {items.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Состав ({items.length})
              </label>
              {/* Totals */}
              <div className="flex gap-1.5">
                <span className="badge-cal text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                  {Math.round(totals.calories)} ккал
                </span>
                <span className="badge-protein text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                  Б {totals.protein.toFixed(0)}г
                </span>
              </div>
            </div>

            <div className="space-y-2">
              {items.map((item, i) => (
                <Card key={item._key} className="bg-accent/20">
                  <CardContent className="p-3">
                    <div className="flex items-center gap-2 mb-2">
                      <p className="font-medium text-sm flex-1 truncate">{item.foodName}</p>
                      <button
                        onClick={() => removeItem(i)}
                        className="text-muted-foreground hover:text-destructive"
                        data-testid={`button-remove-item-${i}`}
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        value={item.amount}
                        onChange={e => updateAmount(i, Number(e.target.value))}
                        className="w-20 h-7 text-xs text-center"
                        min={1}
                        data-testid={`input-item-amount-${i}`}
                      />
                      <span className="text-xs text-muted-foreground">г</span>
                      <div className="flex gap-1.5 ml-auto">
                        <span className="badge-cal text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                          {Math.round(item.calories)} ккал
                        </span>
                        <span className="badge-protein text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                          Б {item.protein.toFixed(1)}г
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Food search to add */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
            Добавить продукт
          </label>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Поиск продукта..."
              className="pl-9"
              data-testid="input-template-search"
            />
          </div>

          {offLoading && (
            <div className="flex items-center gap-2 text-muted-foreground text-xs py-1">
              <Loader2 size={12} className="animate-spin" /> Поиск в базе...
            </div>
          )}

          {allFoods.length > 0 && (
            <div className="space-y-1.5 max-h-60 overflow-y-auto">
              {allFoods.map((food, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 p-3 rounded-xl bg-card border border-border hover:border-primary/40 transition-colors"
                  data-testid={`search-result-${i}`}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{food.name}</p>
                    <div className="flex gap-1.5 mt-0.5 flex-wrap">
                      <span className="badge-cal text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                        {food.calories} ккал/100г
                      </span>
                      <span className="badge-protein text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                        Б {food.protein}г
                      </span>
                      <span className="badge-fat text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                        Ж {food.fat}г
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => addFood(food)}
                    className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary hover:text-white transition-colors flex-shrink-0"
                    data-testid={`button-add-to-template-${i}`}
                  >
                    <Plus size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Save CTA */}
        {canSave && (
          <Button
            className="w-full gap-2"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            data-testid="button-save-template-bottom"
          >
            {saveMutation.isPending && <Loader2 size={16} className="animate-spin" />}
            Сохранить шаблон «{name}»
          </Button>
        )}
      </div>
    </div>
  );
}
