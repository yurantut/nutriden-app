import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { Bell, BellOff, Calculator, Save, Loader2, ChevronRight } from "lucide-react";

function calcGoals(weight: number, height: number, age: number, activityLevel: number) {
  const bmr = 10 * weight + 6.25 * height - 5 * age + 5;
  const tdee = bmr * activityLevel;
  const goalCalories = Math.round(tdee - 500); // deficit
  const goalProtein = Math.round(weight * 2);
  const goalFat = Math.round((goalCalories * 0.25) / 9);
  const goalCarbs = Math.round((goalCalories - goalProtein * 4 - goalFat * 9) / 4);
  return { goalCalories, goalProtein, goalFat, goalCarbs };
}

export function Profile() {
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: profile, isLoading } = useQuery({
    queryKey: ["/api/profile"],
    queryFn: () => apiRequest("GET", "/api/profile").then(r => r.json()),
  });

  const [name, setName] = useState("");
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  const [age, setAge] = useState("");
  const [goalCalories, setGoalCalories] = useState("");
  const [goalProtein, setGoalProtein] = useState("");
  const [goalFat, setGoalFat] = useState("");
  const [goalCarbs, setGoalCarbs] = useState("");
  const [mealReminder, setMealReminder] = useState(true);
  const [proteinReminder, setProteinReminder] = useState(true);
  const [initialized, setInitialized] = useState(false);

  if (profile && !initialized) {
    setName(profile.name || "");
    setWeight(String(profile.weight || 96));
    setHeight(String(profile.height || 183));
    setAge(String(profile.age || 46));
    setGoalCalories(String(profile.goalCalories || 3200));
    setGoalProtein(String(profile.goalProtein || 192));
    setGoalFat(String(profile.goalFat || 87));
    setGoalCarbs(String(profile.goalCarbs || 165));
    setMealReminder(profile.mealReminderEnabled ?? true);
    setProteinReminder(profile.proteinReminderEnabled ?? true);
    setInitialized(true);
  }

  const saveMutation = useMutation({
    mutationFn: () => apiRequest("PATCH", "/api/profile", {
      name,
      weight: parseFloat(weight),
      height: parseFloat(height),
      age: parseInt(age),
      goalCalories: parseFloat(goalCalories),
      goalProtein: parseFloat(goalProtein),
      goalFat: parseFloat(goalFat),
      goalCarbs: parseFloat(goalCarbs),
      mealReminderEnabled: mealReminder,
      proteinReminderEnabled: proteinReminder,
    }).then(r => r.json()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/profile"] });
      toast({ title: "Профиль сохранён ✓" });
    },
    onError: () => toast({ title: "Ошибка сохранения", variant: "destructive" }),
  });

  function autoCalc() {
    const w = parseFloat(weight);
    const h = parseFloat(height);
    const a = parseInt(age);
    const act = profile?.activityLevel || 2.1;
    if (!w || !h || !a) {
      toast({ title: "Заполните вес, рост и возраст" });
      return;
    }
    const goals = calcGoals(w, h, a, act);
    setGoalCalories(String(goals.goalCalories));
    setGoalProtein(String(goals.goalProtein));
    setGoalFat(String(goals.goalFat));
    setGoalCarbs(String(goals.goalCarbs));
    toast({ title: "Нормы пересчитаны автоматически" });
  }

  async function requestNotifications() {
    if (!("Notification" in window)) {
      toast({ title: "Уведомления не поддерживаются в этом браузере" });
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      toast({ title: "Уведомления разрешены ✓" });
      // Schedule test notification
      new Notification("НутриДень", {
        body: "Уведомления настроены! Вы будете получать напоминания о питании.",
        icon: "/icons/icon-192.png",
      });
    } else {
      toast({ title: "Уведомления отклонены", description: "Разрешите в настройках браузера", variant: "destructive" });
    }
  }

  if (isLoading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="animate-spin text-primary" size={32} />
    </div>
  );

  return (
    <div className="flex flex-col min-h-full bg-background">
      {/* Header */}
      <div className="px-4 py-4 border-b border-border" style={{ paddingTop: "calc(env(safe-area-inset-top) + 16px)" }}>
        <h1 className="font-bold text-xl">Профиль</h1>
        <p className="text-sm text-muted-foreground">Параметры и настройки</p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Personal data */}
        <Card>
          <CardContent className="p-4 space-y-3">
            <p className="text-sm font-semibold">Личные данные</p>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Имя</label>
              <Input value={name} onChange={e => setName(e.target.value)} placeholder="Ваше имя" data-testid="input-name" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Вес (кг)</label>
                <Input value={weight} onChange={e => setWeight(e.target.value)} type="number" data-testid="input-weight" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Рост (см)</label>
                <Input value={height} onChange={e => setHeight(e.target.value)} type="number" data-testid="input-height" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Возраст</label>
                <Input value={age} onChange={e => setAge(e.target.value)} type="number" data-testid="input-age" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Nutrition goals */}
        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="flex justify-between items-center">
              <p className="text-sm font-semibold">Нормы питания</p>
              <button onClick={autoCalc} className="flex items-center gap-1 text-xs text-primary font-medium" data-testid="button-auto-calc">
                <Calculator size={12} /> Авторасчёт
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Калории (ккал)", value: goalCalories, set: setGoalCalories, testId: "input-goal-calories", color: "#22C55E" },
                { label: "Белок (г)", value: goalProtein, set: setGoalProtein, testId: "input-goal-protein", color: "#3B82F6" },
                { label: "Жиры (г)", value: goalFat, set: setGoalFat, testId: "input-goal-fat", color: "#F59E0B" },
                { label: "Углеводы (г)", value: goalCarbs, set: setGoalCarbs, testId: "input-goal-carbs", color: "#A855F7" },
              ].map(f => (
                <div key={f.label}>
                  <label className="text-xs font-medium mb-1 block" style={{ color: f.color }}>{f.label}</label>
                  <Input value={f.value} onChange={e => f.set(e.target.value)} type="number" data-testid={f.testId} />
                </div>
              ))}
            </div>

            {/* Formula info */}
            <div className="bg-blue-50 dark:bg-blue-950/30 rounded-xl p-3 text-xs text-blue-800 dark:text-blue-300 space-y-0.5">
              <p className="font-semibold">Ваши параметры (текущие):</p>
              <p>Вес {profile?.weight}кг · Рост {profile?.height}см · Возраст {profile?.age}л</p>
              <p>Норма белка = {profile?.weight}кг × 2 = <b>{profile?.goalProtein}г/день</b></p>
            </div>
          </CardContent>
        </Card>

        {/* Notifications */}
        <Card>
          <CardContent className="p-4 space-y-4">
            <p className="text-sm font-semibold">Напоминания</p>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-amber-100 dark:bg-amber-950 flex items-center justify-center">
                  <Bell size={16} className="text-amber-600" />
                </div>
                <div>
                  <p className="text-sm font-medium">Приёмы пищи</p>
                  <p className="text-xs text-muted-foreground">Напоминать по расписанию</p>
                </div>
              </div>
              <Switch
                checked={mealReminder}
                onCheckedChange={setMealReminder}
                data-testid="switch-meal-reminder"
              />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-950 flex items-center justify-center">
                  <Bell size={16} className="text-blue-600" />
                </div>
                <div>
                  <p className="text-sm font-medium">Дефицит белка</p>
                  <p className="text-xs text-muted-foreground">Уведомить если не добрал к 20:00</p>
                </div>
              </div>
              <Switch
                checked={proteinReminder}
                onCheckedChange={setProteinReminder}
                data-testid="switch-protein-reminder"
              />
            </div>

            <Button variant="outline" onClick={requestNotifications} className="w-full gap-2 text-sm" data-testid="button-enable-notifications">
              <Bell size={15} /> Разрешить уведомления в браузере
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              На iPhone: Safari → Поделиться → «На экран "Домой"» → потом разрешите уведомления
            </p>
          </CardContent>
        </Card>

        {/* App info */}
        <Card>
          <CardContent className="p-4 space-y-2">
            <p className="text-sm font-semibold">О приложении</p>
            <div className="space-y-2 text-xs text-muted-foreground">
              <div className="flex justify-between">
                <span>Версия</span><span className="font-medium text-foreground">1.0.0</span>
              </div>
              <div className="flex justify-between">
                <span>Режим</span><span className="font-medium text-foreground">PWA (офлайн)</span>
              </div>
              <div className="flex justify-between">
                <span>AI-анализ</span><span className="font-medium text-foreground">GPT-4o Vision</span>
              </div>
              <div className="flex justify-between">
                <span>База продуктов</span><span className="font-medium text-foreground">25 + Open Food Facts</span>
              </div>
            </div>
            <div className="mt-3 p-3 bg-green-50 dark:bg-green-950/30 rounded-xl text-xs text-green-800 dark:text-green-300">
              <p className="font-semibold mb-1">Установить на iPhone:</p>
              <p>1. Откройте в Safari</p>
              <p>2. Нажмите кнопку «Поделиться» (⎙)</p>
              <p>3. Выберите «На экран "Домой"»</p>
              <p>4. Нажмите «Добавить» — приложение готово!</p>
            </div>
          </CardContent>
        </Card>

        {/* Save button */}
        <Button
          className="w-full gap-2"
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          data-testid="button-save-profile"
        >
          {saveMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          Сохранить настройки
        </Button>
      </div>
    </div>
  );
}
