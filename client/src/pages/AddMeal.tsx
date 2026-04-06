import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import {
  ArrowLeft, Mic, MicOff, Camera, Search, Plus, X, Check,
  Loader2, ChevronDown, RotateCcw, ZoomIn
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

const MEAL_TYPES = [
  { id: "breakfast", label: "Завтрак" },
  { id: "lunch",     label: "Обед"    },
  { id: "dinner",    label: "Ужин"    },
  { id: "snack",     label: "Перекус" },
];

interface FoodItem {
  id?: number;
  name: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  estimatedAmount?: number;
  isCustom?: boolean;
  barcode?: string;
}

interface SelectedEntry { food: FoodItem; amount: number; }

function calcMacros(food: FoodItem, amount: number) {
  const f = amount / 100;
  return {
    calories: food.calories * f,
    protein:  food.protein  * f,
    fat:      food.fat      * f,
    carbs:    food.carbs    * f,
  };
}

// ─── Camera flow states ────────────────────────────────────────────────
type CameraStep =
  | "idle"          // до открытия камеры
  | "live"          // видоискатель активен
  | "captured"      // фото сделано, показываем превью
  | "searching"     // ищем в Open Food Facts по введённому запросу
  | "results";      // список результатов для выбора

export function AddMeal() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [mealType, setMealType] = useState("breakfast");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEntries, setSelectedEntries] = useState<SelectedEntry[]>([]);
  const [mode, setMode] = useState<"search" | "voice" | "camera">("search");
  const [showTypeMenu, setShowTypeMenu] = useState(false);

  // Voice
  const [isRecording, setIsRecording] = useState(false);
  const [voiceText, setVoiceText] = useState("");
  const recognitionRef = useRef<any>(null);

  // Camera smart flow
  const [cameraStep, setCameraStep] = useState<CameraStep>("idle");
  const [capturedDataUrl, setCapturedDataUrl] = useState<string>("");
  const [cameraQuery, setCameraQuery] = useState("");
  const [cameraResults, setCameraResults] = useState<FoodItem[]>([]);
  const [cameraSearching, setCameraSearching] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const today = new Date().toISOString().split("T")[0];
  const now   = new Date().toTimeString().slice(0, 5);

  // ── Search local foods ──────────────────────────────────────────────
  const { data: localFoods = [] } = useQuery<FoodItem[]>({
    queryKey: ["/api/foods/search", searchQuery],
    queryFn: () =>
      apiRequest("GET", `/api/foods/search?q=${encodeURIComponent(searchQuery)}`).then(r => r.json()),
    enabled: mode === "search",
  });

  const { data: offFoods = [], isFetching: offLoading } = useQuery<FoodItem[]>({
    queryKey: ["/api/foods/openfood", searchQuery],
    queryFn: () =>
      apiRequest("GET", `/api/foods/openfood?q=${encodeURIComponent(searchQuery)}`).then(r => r.json()),
    enabled: mode === "search" && searchQuery.length > 2,
  });

  // Frequent foods from user history (for camera hints)
  const { data: frequentFoods = [] } = useQuery<(FoodItem & { count: number })[]>({
    queryKey: ["/api/foods/frequent"],
    queryFn: () =>
      apiRequest("GET", "/api/foods/frequent?limit=12").then(r => r.json()),
  });

  const allFoods: FoodItem[] = [
    ...localFoods,
    ...offFoods.filter(off =>
      !localFoods.some(l => l.name.toLowerCase() === off.name.toLowerCase())
    ),
  ];

  // ── Save session ────────────────────────────────────────────────────
  const saveMutation = useMutation({
    mutationFn: async () => {
      const session = await apiRequest("POST", "/api/meals/session", {
        date: today, mealType, time: now,
        totalCalories: 0, totalProtein: 0, totalFat: 0, totalCarbs: 0,
      }).then(r => r.json());

      for (const entry of selectedEntries) {
        const macros = calcMacros(entry.food, entry.amount);
        await apiRequest("POST", "/api/meals/entry", {
          mealSessionId: session.id,
          foodName: entry.food.name,
          foodId: entry.food.id || null,
          amount: entry.amount,
          calories: macros.calories,
          protein:  macros.protein,
          fat:      macros.fat,
          carbs:    macros.carbs,
          inputMethod: mode,
        });
      }
      return session;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["/api/meals/date"] });
      qc.invalidateQueries({ queryKey: ["/api/stats/daily"] });
      qc.invalidateQueries({ queryKey: ["/api/ai/recommendations"] });
      toast({ title: "Приём пищи сохранён ✓" });
      navigate("/");
    },
    onError: (e: any) => toast({ title: "Ошибка", description: e.message, variant: "destructive" }),
  });

  function addEntry(food: FoodItem, amount = food.estimatedAmount || 100) {
    setSelectedEntries(prev => [...prev, { food, amount }]);
    setSearchQuery("");
  }
  function updateAmount(i: number, amount: number) {
    setSelectedEntries(prev => prev.map((e, idx) => idx === i ? { ...e, amount } : e));
  }
  function removeEntry(i: number) {
    setSelectedEntries(prev => prev.filter((_, idx) => idx !== i));
  }

  // ── Voice ───────────────────────────────────────────────────────────
  function startVoice() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      toast({ title: "Голосовой ввод недоступен", description: "Safari 14.5+ или Chrome" });
      return;
    }
    const rec = new SR();
    rec.lang = "ru-RU";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e: any) => {
      const t = Array.from(e.results).map((r: any) => r[0].transcript).join(" ");
      setVoiceText(t);
    };
    rec.onerror = () => setIsRecording(false);
    rec.onend   = () => setIsRecording(false);
    rec.start();
    recognitionRef.current = rec;
    setIsRecording(true);
    setVoiceText("");
  }

  function stopVoice() {
    recognitionRef.current?.stop();
    setIsRecording(false);
  }

  function applyVoiceText() {
    if (!voiceText.trim()) return;
    // Переключаемся в поиск с текстом из голоса
    setMode("search");
    setSearchQuery(voiceText.trim());
    setVoiceText("");
    toast({ title: "Ищем по голосовому тексту..." });
  }

  // ── Camera flow ─────────────────────────────────────────────────────
  async function openCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraStep("live");
    } catch {
      toast({ title: "Камера недоступна", description: "Разрешите доступ в настройках Safari" });
    }
  }

  function closeCamera() {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setCameraStep("idle");
    setCapturedDataUrl("");
    setCameraQuery("");
    setCameraResults([]);
  }

  function capturePhoto() {
    if (!videoRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width  = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext("2d")!.drawImage(videoRef.current, 0, 0);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    // Stop stream — we have the frame
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setCapturedDataUrl(dataUrl);
    setCameraStep("captured");
    setCameraQuery("");
  }

  function retakePhoto() {
    setCapturedDataUrl("");
    setCameraResults([]);
    setCameraQuery("");
    openCamera();
  }

  async function searchByNameDirect(q: string) {
    if (!q.trim()) return;
    setCameraQuery(q);
    setCameraSearching(true);
    setCameraStep("searching");
    try {
      const [local, off] = await Promise.all([
        apiRequest("GET", `/api/foods/search?q=${encodeURIComponent(q)}`).then(r => r.json()),
        apiRequest("GET", `/api/foods/openfood?q=${encodeURIComponent(q)}`).then(r => r.json()),
      ]);
      const merged: FoodItem[] = [
        ...local,
        ...(off as FoodItem[]).filter((o: FoodItem) =>
          !local.some((l: FoodItem) => l.name.toLowerCase() === o.name.toLowerCase())
        ),
      ];
      setCameraResults(merged);
      setCameraStep(merged.length > 0 ? "results" : "captured");
      if (merged.length === 0) toast({ title: "Ничего не найдено", description: "Попробуйте другое название" });
    } catch {
      toast({ title: "Ошибка поиска", variant: "destructive" });
      setCameraStep("captured");
    } finally {
      setCameraSearching(false);
    }
  }

  async function searchByName() {
    const q = cameraQuery.trim();
    if (!q) return;
    setCameraSearching(true);
    setCameraStep("searching");
    try {
      // Search local first, then Open Food Facts in parallel
      const [local, off] = await Promise.all([
        apiRequest("GET", `/api/foods/search?q=${encodeURIComponent(q)}`).then(r => r.json()),
        apiRequest("GET", `/api/foods/openfood?q=${encodeURIComponent(q)}`).then(r => r.json()),
      ]);
      const merged: FoodItem[] = [
        ...local,
        ...(off as FoodItem[]).filter((o: FoodItem) =>
          !local.some((l: FoodItem) => l.name.toLowerCase() === o.name.toLowerCase())
        ),
      ];
      setCameraResults(merged);
      setCameraStep("results");
      if (merged.length === 0) {
        toast({ title: "Ничего не найдено", description: "Попробуйте другое название" });
        setCameraStep("captured");
      }
    } catch {
      toast({ title: "Ошибка поиска", variant: "destructive" });
      setCameraStep("captured");
    } finally {
      setCameraSearching(false);
    }
  }

  function selectCameraFood(food: FoodItem) {
    addEntry(food);
    toast({ title: `${food.name} добавлен` });
    // Reset camera flow, allow adding more
    setCameraResults([]);
    setCameraQuery("");
    setCapturedDataUrl("");
    setCameraStep("idle");
    setMode("search");
  }

  const totals = selectedEntries.reduce((acc, e) => {
    const m = calcMacros(e.food, e.amount);
    return {
      calories: acc.calories + m.calories,
      protein:  acc.protein  + m.protein,
      fat:      acc.fat      + m.fat,
      carbs:    acc.carbs    + m.carbs,
    };
  }, { calories: 0, protein: 0, fat: 0, carbs: 0 });

  return (
    <div className="flex flex-col min-h-full bg-background">

      {/* ── Header ── */}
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
        <h1 className="font-semibold text-base flex-1">Добавить приём пищи</h1>
        {selectedEntries.length > 0 && (
          <Button
            size="sm"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            data-testid="button-save-meal"
          >
            {saveMutation.isPending
              ? <Loader2 size={16} className="animate-spin" />
              : <Check size={16} />}
            Сохранить
          </Button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">

        {/* ── Meal type ── */}
        <div className="px-4 pt-4 pb-2">
          <div className="relative">
            <button
              onClick={() => setShowTypeMenu(!showTypeMenu)}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-border bg-card text-sm font-medium"
              data-testid="button-meal-type"
            >
              <span>{MEAL_TYPES.find(m => m.id === mealType)?.label}</span>
              <ChevronDown size={16} className="text-muted-foreground" />
            </button>
            {showTypeMenu && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-xl shadow-lg z-10 overflow-hidden">
                {MEAL_TYPES.map(t => (
                  <button
                    key={t.id}
                    onClick={() => { setMealType(t.id); setShowTypeMenu(false); }}
                    className={`w-full text-left px-4 py-3 text-sm hover:bg-muted transition-colors ${
                      mealType === t.id ? "text-primary font-semibold" : ""
                    }`}
                    data-testid={`option-meal-${t.id}`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── Mode switcher ── */}
        <div className="px-4 py-2">
          <div className="flex gap-2 p-1 bg-muted rounded-xl">
            {[
              { id: "search", label: "Поиск",  icon: Search },
              { id: "voice",  label: "Голос",  icon: Mic    },
              { id: "camera", label: "Камера", icon: Camera },
            ].map(m => (
              <button
                key={m.id}
                onClick={() => {
                  setMode(m.id as any);
                  if (m.id !== "camera") closeCamera();
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-all ${
                  mode === m.id
                    ? "bg-background shadow text-primary"
                    : "text-muted-foreground"
                }`}
                data-testid={`button-mode-${m.id}`}
              >
                <m.icon size={14} />
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* ══════════════════════════════════════════════════
            РЕЖИМ: ПОИСК
        ══════════════════════════════════════════════════ */}
        {mode === "search" && (
          <div className="px-4 space-y-3">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Поиск продукта..."
                className="pl-9"
                data-testid="input-food-search"
              />
            </div>

            {/* Ручной ввод */}
            <Card className="border-dashed border-primary/40">
              <CardContent className="p-3">
                <ManualFoodEntry onAdd={addEntry} />
              </CardContent>
            </Card>

            {offLoading && (
              <div className="flex items-center gap-2 py-2 text-muted-foreground text-sm">
                <Loader2 size={14} className="animate-spin" /> Поиск в базе...
              </div>
            )}
            <div className="space-y-1.5">
              {allFoods.map((food, i) => (
                <FoodCard key={i} food={food} onAdd={addEntry} />
              ))}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════
            РЕЖИМ: ГОЛОС
        ══════════════════════════════════════════════════ */}
        {mode === "voice" && (
          <div className="px-4 py-4 flex flex-col items-center gap-4">
            <p className="text-sm text-muted-foreground text-center">
              Скажите, что вы съели:<br />
              <span className="text-foreground font-medium">«Куриная грудка 200 грамм и греческий йогурт»</span>
            </p>

            <button
              onClick={isRecording ? stopVoice : startVoice}
              className={`w-24 h-24 rounded-full flex items-center justify-center shadow-lg transition-all ${
                isRecording ? "bg-destructive voice-pulse" : "bg-primary"
              }`}
              data-testid="button-voice-record"
            >
              {isRecording
                ? <MicOff size={36} className="text-white" />
                : <Mic    size={36} className="text-white" />}
            </button>
            <p className="text-xs text-muted-foreground">
              {isRecording ? "Говорите... нажмите снова чтобы остановить" : "Нажмите для записи"}
            </p>

            {voiceText && (
              <Card className="w-full">
                <CardContent className="p-3 space-y-3">
                  <p className="text-xs text-muted-foreground">Распознано:</p>
                  <p className="text-sm font-medium">"{voiceText}"</p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      onClick={() => setVoiceText("")}
                    >
                      Очистить
                    </Button>
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={applyVoiceText}
                      data-testid="button-voice-search"
                    >
                      <Search size={14} className="mr-1" /> Найти в базе
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════
            РЕЖИМ: КАМЕРА — умный поиск
        ══════════════════════════════════════════════════ */}
        {mode === "camera" && (
          <div className="px-4 py-4 space-y-4">

            {/* ── IDLE: кнопка открыть камеру ── */}
            {cameraStep === "idle" && (
              <div className="flex flex-col items-center gap-4 py-4">
                <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
                  <Camera size={36} className="text-primary" />
                </div>
                <div className="text-center space-y-1">
                  <p className="font-semibold text-sm">Умная камера</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Сфотографируйте блюдо → назовите его →<br />
                    БЖУ подтянутся из базы Open Food Facts
                  </p>
                </div>
                <Button onClick={openCamera} className="gap-2 w-full max-w-xs" data-testid="button-open-camera">
                  <Camera size={16} /> Открыть камеру
                </Button>
              </div>
            )}

            {/* ── LIVE: видоискатель ── */}
            {cameraStep === "live" && (
              <div className="space-y-3">
                <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3]">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  {/* Угловые рамки */}
                  <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute top-3 left-3 w-7 h-7 border-t-2 border-l-2 border-white/70 rounded-tl-lg" />
                    <div className="absolute top-3 right-3 w-7 h-7 border-t-2 border-r-2 border-white/70 rounded-tr-lg" />
                    <div className="absolute bottom-3 left-3 w-7 h-7 border-b-2 border-l-2 border-white/70 rounded-bl-lg" />
                    <div className="absolute bottom-3 right-3 w-7 h-7 border-b-2 border-r-2 border-white/70 rounded-br-lg" />
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-white/60 text-xs bg-black/30 px-3 py-1 rounded-full">
                        Наведите на блюдо
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex gap-3">
                  <Button variant="outline" onClick={closeCamera} className="flex-1" data-testid="button-close-camera">
                    Отмена
                  </Button>
                  <Button onClick={capturePhoto} className="flex-1 gap-2" data-testid="button-capture-photo">
                    <Camera size={16} /> Сфотографировать
                  </Button>
                </div>
              </div>
            )}

            {/* ── CAPTURED: превью + ввод названия ── */}
            {cameraStep === "captured" && capturedDataUrl && (
              <div className="space-y-3">
                {/* Превью фото */}
                <div className="relative rounded-2xl overflow-hidden aspect-[4/3] bg-black">
                  <img
                    src={capturedDataUrl}
                    alt="Фото блюда"
                    className="w-full h-full object-cover"
                  />
                  <button
                    onClick={retakePhoto}
                    className="absolute top-3 right-3 bg-black/50 text-white rounded-full p-2 backdrop-blur-sm"
                    data-testid="button-retake"
                  >
                    <RotateCcw size={16} />
                  </button>
                  <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-3">
                    <p className="text-white text-xs">Фото сделано — введите название блюда</p>
                  </div>
                </div>

                {/* Поле ввода названия */}
                <div className="space-y-2">
                  <p className="text-sm font-semibold">Как называется блюдо?</p>
                  <p className="text-xs text-muted-foreground">
                    Введите название на русском или английском — найдём БЖУ в базе
                  </p>
                  <div className="flex gap-2">
                    <Input
                      value={cameraQuery}
                      onChange={e => setCameraQuery(e.target.value)}
                      placeholder="Например: куриная грудка"
                      className="flex-1"
                      onKeyDown={e => e.key === "Enter" && searchByName()}
                      autoFocus
                      data-testid="input-camera-query"
                    />
                    <Button
                      onClick={searchByName}
                      disabled={!cameraQuery.trim()}
                      data-testid="button-camera-search"
                    >
                      <Search size={16} />
                    </Button>
                  </div>
                </div>

                {/* Быстрые подсказки из истории */}
                {frequentFoods.length > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">
                      {frequentFoods.some(f => f.count > 0) ? "Из вашего рациона:" : "Популярные продукты:"}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {frequentFoods.map((food, i) => (
                        <button
                          key={i}
                          onClick={() => searchByNameDirect(food.name)}
                          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                            cameraQuery === food.name
                              ? "bg-primary text-white"
                              : "bg-muted hover:bg-primary/10 hover:text-primary"
                          }`}
                          data-testid={`hint-${i}`}
                        >
                          {food.count > 0 && (
                            <span className="w-4 h-4 rounded-full bg-primary/20 text-primary text-[9px] flex items-center justify-center font-bold flex-shrink-0">
                              {food.count > 9 ? "9+" : food.count}
                            </span>
                          )}
                          {food.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── SEARCHING ── */}
            {cameraStep === "searching" && (
              <div className="flex flex-col items-center gap-4 py-8">
                {capturedDataUrl && (
                  <div className="w-20 h-20 rounded-xl overflow-hidden">
                    <img src={capturedDataUrl} alt="" className="w-full h-full object-cover" />
                  </div>
                )}
                <Loader2 size={28} className="animate-spin text-primary" />
                <p className="text-sm text-muted-foreground">Ищем «{cameraQuery}» в базе...</p>
              </div>
            )}

            {/* ── RESULTS: список для выбора ── */}
            {cameraStep === "results" && (
              <div className="space-y-3">
                {/* Мини-превью фото */}
                <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-xl">
                  {capturedDataUrl && (
                    <img
                      src={capturedDataUrl}
                      alt=""
                      className="w-14 h-14 rounded-lg object-cover flex-shrink-0"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold">Результаты для «{cameraQuery}»</p>
                    <p className="text-xs text-muted-foreground">Найдено {cameraResults.length} вариантов — выберите подходящий</p>
                  </div>
                  <button
                    onClick={() => { setCameraStep("captured"); setCameraResults([]); }}
                    className="text-muted-foreground hover:text-foreground p-1"
                    data-testid="button-back-to-captured"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="space-y-1.5 max-h-80 overflow-y-auto">
                  {cameraResults.map((food, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-3 p-3 rounded-xl bg-card border border-border hover:border-primary/40 active:scale-[0.98] transition-all cursor-pointer"
                      onClick={() => selectCameraFood(food)}
                      data-testid={`camera-result-${i}`}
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
                          <span className="badge-carbs text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                            У {food.carbs}г
                          </span>
                        </div>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                        <Plus size={16} />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Поиск снова */}
                <button
                  onClick={() => { setCameraStep("captured"); setCameraResults([]); }}
                  className="w-full text-sm text-primary font-medium py-2 rounded-xl hover:bg-primary/5 transition-colors"
                  data-testid="button-search-again"
                >
                  Уточнить название и найти снова
                </button>
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════
            ВЫБРАННЫЕ БЛЮДА
        ══════════════════════════════════════════════════ */}
        {selectedEntries.length > 0 && (
          <div className="px-4 py-3 border-t border-border mt-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              Добавлено ({selectedEntries.length})
            </p>
            <div className="space-y-2 mb-3">
              {selectedEntries.map((entry, i) => {
                const m = calcMacros(entry.food, entry.amount);
                return (
                  <Card key={i} className="bg-accent/30">
                    <CardContent className="p-3">
                      <div className="flex items-center gap-2 mb-2">
                        <p className="font-medium text-sm flex-1 truncate">{entry.food.name}</p>
                        <button
                          onClick={() => removeEntry(i)}
                          className="text-muted-foreground hover:text-destructive"
                          data-testid={`button-remove-entry-${i}`}
                        >
                          <X size={14} />
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          value={entry.amount}
                          onChange={e => updateAmount(i, Number(e.target.value))}
                          className="w-20 h-7 text-xs text-center"
                          min={1}
                          data-testid={`input-amount-${i}`}
                        />
                        <span className="text-xs text-muted-foreground">г</span>
                        <div className="flex gap-1.5 ml-auto flex-wrap">
                          <span className="badge-cal text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                            {Math.round(m.calories)} ккал
                          </span>
                          <span className="badge-protein text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                            Б {m.protein.toFixed(1)}г
                          </span>
                          <span className="badge-fat text-[10px] px-1.5 py-0.5 rounded-full font-medium">
                            Ж {m.fat.toFixed(1)}г
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Итого */}
            <Card className="bg-primary/5 border-primary/20">
              <CardContent className="p-3 flex justify-between items-center">
                <div>
                  <p className="text-xs text-muted-foreground">Итого</p>
                  <p className="font-bold text-primary">{Math.round(totals.calories)} ккал</p>
                </div>
                <div className="flex gap-3 text-xs">
                  <span>Б <b>{totals.protein.toFixed(0)}г</b></span>
                  <span>Ж <b>{totals.fat.toFixed(0)}г</b></span>
                  <span>У <b>{totals.carbs.toFixed(0)}г</b></span>
                </div>
              </CardContent>
            </Card>

            <Button
              className="w-full mt-3"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
              data-testid="button-save-bottom"
            >
              {saveMutation.isPending && <Loader2 size={16} className="animate-spin mr-2" />}
              Сохранить приём пищи
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── FoodCard ────────────────────────────────────────────────────────────────
function FoodCard({ food, onAdd }: { food: FoodItem; onAdd: (f: FoodItem) => void }) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-xl bg-card border border-border hover:border-primary/40 transition-colors">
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
        onClick={() => onAdd(food)}
        className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary hover:text-white transition-colors flex-shrink-0"
        data-testid={`button-add-food-${food.name}`}
      >
        <Plus size={16} />
      </button>
    </div>
  );
}

// ─── ManualFoodEntry ─────────────────────────────────────────────────────────
function ManualFoodEntry({ onAdd }: { onAdd: (f: FoodItem) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [name,     setName]     = useState("");
  const [calories, setCalories] = useState("");
  const [protein,  setProtein]  = useState("");
  const [fat,      setFat]      = useState("");
  const [carbs,    setCarbs]    = useState("");

  function handleAdd() {
    if (!name || !calories) return;
    onAdd({
      name,
      calories: parseFloat(calories) || 0,
      protein:  parseFloat(protein)  || 0,
      fat:      parseFloat(fat)      || 0,
      carbs:    parseFloat(carbs)    || 0,
    });
    setName(""); setCalories(""); setProtein(""); setFat(""); setCarbs("");
    setExpanded(false);
  }

  if (!expanded) {
    return (
      <button
        onClick={() => setExpanded(true)}
        className="w-full text-sm text-primary font-medium flex items-center gap-2"
        data-testid="button-manual-entry"
      >
        <Plus size={14} /> Ввести вручную
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground">Ручной ввод (на 100 г)</p>
      <Input
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="Название блюда *"
        className="h-9 text-sm"
        data-testid="input-manual-name"
      />
      <div className="grid grid-cols-2 gap-2">
        <Input value={calories} onChange={e => setCalories(e.target.value)} type="number" placeholder="Ккал *"       className="h-9 text-sm" data-testid="input-manual-calories" />
        <Input value={protein}  onChange={e => setProtein(e.target.value)}  type="number" placeholder="Белок, г"     className="h-9 text-sm" data-testid="input-manual-protein"  />
        <Input value={fat}      onChange={e => setFat(e.target.value)}      type="number" placeholder="Жиры, г"      className="h-9 text-sm" data-testid="input-manual-fat"      />
        <Input value={carbs}    onChange={e => setCarbs(e.target.value)}    type="number" placeholder="Углеводы, г"  className="h-9 text-sm" data-testid="input-manual-carbs"    />
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => setExpanded(false)} className="flex-1" data-testid="button-manual-cancel">Отмена</Button>
        <Button size="sm" onClick={handleAdd} disabled={!name || !calories} className="flex-1"  data-testid="button-manual-add">Добавить</Button>
      </div>
    </div>
  );
}
