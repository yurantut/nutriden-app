import type { Express } from "express";
import { type Server } from "http";
import { storage } from "./storage";
import { insertMealSessionSchema, insertMealEntrySchema, insertFoodSchema, insertUserProfileSchema, insertMealTemplateSchema, insertTemplateItemSchema } from "@shared/schema";
import { z } from "zod";

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  // --- Profile ---
  app.get("/api/profile", (_req, res) => {
    const profile = storage.getProfile();
    res.json(profile);
  });

  app.patch("/api/profile", (req, res) => {
    try {
      const data = insertUserProfileSchema.partial().parse(req.body);
      const updated = storage.updateProfile(data);
      res.json(updated);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // --- Foods ---
  app.get("/api/foods/search", (req, res) => {
    const query = String(req.query.q || "");
    const results = storage.searchFoods(query);
    res.json(results);
  });

  // --- Frequent / recent foods (from user history) ---
  app.get("/api/foods/frequent", (req, res) => {
    const limit = parseInt(String(req.query.limit || "12"));
    const frequent = storage.getFrequentFoods(limit);

    // If no history yet, return top foods from built-in list
    if (frequent.length === 0) {
      const defaults = storage.searchFoods("").slice(0, limit);
      return res.json(defaults.map(f => ({ ...f, count: 0 })));
    }
    res.json(frequent);
  });

  app.post("/api/foods", (req, res) => {
    try {
      const data = insertFoodSchema.parse(req.body);
      const food = storage.addFood(data);
      res.json(food);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // --- Open Food Facts search ---
  app.get("/api/foods/openfood", async (req, res) => {
    const query = String(req.query.q || "");
    if (!query) return res.json([]);
    try {
      const resp = await fetch(
        `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=10&lc=ru`
      );
      const data = await resp.json() as any;
      const products = (data.products || []).map((p: any) => ({
        name: p.product_name_ru || p.product_name || p.product_name_en || "Продукт",
        calories: parseFloat(p.nutriments?.["energy-kcal_100g"] || p.nutriments?.["energy-kcal"] || 0),
        protein: parseFloat(p.nutriments?.proteins_100g || 0),
        fat: parseFloat(p.nutriments?.fat_100g || 0),
        carbs: parseFloat(p.nutriments?.carbohydrates_100g || 0),
        barcode: p.code,
        isCustom: false,
      })).filter((p: any) => p.calories > 0 || p.protein > 0);
      res.json(products);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // --- AI: Analyze food photo (using GPT-4o vision via Perplexity-compatible API) ---
  app.post("/api/ai/analyze-photo", async (req, res) => {
    const { imageBase64 } = req.body;
    if (!imageBase64) return res.status(400).json({ error: "No image provided" });

    const apiKey = process.env.OPENAI_API_KEY || process.env.VITE_OPENAI_API_KEY;
    if (!apiKey) {
      // Return a structured mock response so the app works even without an API key
      return res.json({
        success: false,
        message: "AI-ключ не настроен. Добавьте OPENAI_API_KEY в переменные окружения.",
        suggestions: []
      });
    }

    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o",
          messages: [{
            role: "user",
            content: [
              {
                type: "text",
                text: "Проанализируй фото блюда и верни ТОЛЬКО JSON массив (без пояснений) с едой на тарелке. Формат каждого элемента: {\"name\": \"Название на русском\", \"estimatedAmount\": число_граммов, \"calories\": ккал_на_100г, \"protein\": г_белка_на_100г, \"fat\": г_жиров_на_100г, \"carbs\": г_углеводов_на_100г}. Если несколько блюд — несколько объектов в массиве. Оценивай БЖУ на 100г. Отвечай ТОЛЬКО массивом JSON, без маркеров кода и без пояснений."
              },
              {
                type: "image_url",
                image_url: { url: `data:image/jpeg;base64,${imageBase64}` }
              }
            ]
          }],
          max_tokens: 800,
        }),
      });

      const data = await response.json() as any;
      const content = data.choices?.[0]?.message?.content || "[]";
      let suggestions = [];
      try {
        // Strip possible markdown code fences
        const clean = content.replace(/```json?\n?/g, "").replace(/```/g, "").trim();
        suggestions = JSON.parse(clean);
      } catch {
        suggestions = [];
      }
      res.json({ success: true, suggestions });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // --- AI: Analyze voice transcript ---
  app.post("/api/ai/analyze-voice", async (req, res) => {
    const { text } = req.body;
    if (!text) return res.status(400).json({ error: "No text provided" });

    const apiKey = process.env.OPENAI_API_KEY || process.env.VITE_OPENAI_API_KEY;
    if (!apiKey) {
      return res.json({
        success: false,
        message: "AI-ключ не настроен",
        suggestions: []
      });
    }

    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{
            role: "system",
            content: "Ты нутрициолог-ассистент. Из текста пользователя извлеки список блюд/продуктов и оцени их БЖУ на 100г. Отвечай ТОЛЬКО JSON массивом без пояснений."
          }, {
            role: "user",
            content: `Текст: "${text}"
Верни JSON массив формата: [{"name": "Название", "estimatedAmount": граммы, "calories": ккал/100г, "protein": г/100г, "fat": г/100г, "carbs": г/100г}]`
          }],
          max_tokens: 600,
        }),
      });

      const data = await response.json() as any;
      const content = data.choices?.[0]?.message?.content || "[]";
      let suggestions = [];
      try {
        const clean = content.replace(/```json?\n?/g, "").replace(/```/g, "").trim();
        suggestions = JSON.parse(clean);
      } catch {
        suggestions = [];
      }
      res.json({ success: true, suggestions });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // --- AI: Daily recommendations ---
  app.get("/api/ai/recommendations", (req, res) => {
    const date = String(req.query.date || new Date().toISOString().split("T")[0]);
    const summary = storage.getDailySummary(date);
    const profile = storage.getProfile();

    if (!profile) return res.json({ recommendations: [] });

    const eaten = summary || { totalProtein: 0, totalFat: 0, totalCarbs: 0, totalCalories: 0, mealsCount: 0 };
    const proteinLeft = Math.max(0, profile.goalProtein - eaten.totalProtein);
    const fatLeft = Math.max(0, profile.goalFat - eaten.totalFat);
    const carbsLeft = Math.max(0, profile.goalCarbs - eaten.totalCarbs);
    const calLeft = Math.max(0, profile.goalCalories - eaten.totalCalories);
    const hour = new Date().getHours();

    const recommendations: string[] = [];

    if (proteinLeft > 30) {
      recommendations.push(`Нужно добрать ${Math.round(proteinLeft)} г белка. Съешьте: куриная грудка ${Math.round(proteinLeft / 0.31)}г, или творог 0% ${Math.round(proteinLeft / 0.18)}г, или тунец ${Math.round(proteinLeft / 0.26)}г.`);
    } else if (proteinLeft > 10) {
      recommendations.push(`Осталось ${Math.round(proteinLeft)} г белка — добавьте стакан кефира или 2 яйца.`);
    } else if (proteinLeft <= 0) {
      recommendations.push(`Норма белка выполнена! (${Math.round(eaten.totalProtein)}/${profile.goalProtein} г)`);
    }

    if (fatLeft > 20) {
      recommendations.push(`Не хватает ${Math.round(fatLeft)} г жиров. Добавьте: ложку оливкового масла или горсть орехов.`);
    }

    if (carbsLeft < 0) {
      recommendations.push(`Углеводы превышены на ${Math.abs(Math.round(carbsLeft))} г — избегайте мучного и сладкого до конца дня.`);
    }

    if (calLeft > 500 && hour < 20) {
      recommendations.push(`До нормы калорий осталось ${Math.round(calLeft)} ккал — не пропускайте приёмы пищи.`);
    }

    if (eaten.mealsCount === 0 && hour > 9) {
      recommendations.push("Вы ещё ничего не ели сегодня — начните с белкового завтрака.");
    }

    if (hour >= 20 && proteinLeft > 15) {
      recommendations.push(`До сна не хватает ${Math.round(proteinLeft)} г белка. Творог перед сном — отличный вариант.`);
    }

    res.json({ recommendations, eaten, profile });
  });

  // --- Meal Sessions ---
  app.get("/api/meals/date/:date", (req, res) => {
    const { date } = req.params;
    const sessions = storage.getMealSessionsByDate(date);
    const withEntries = sessions.map(s => ({
      ...s,
      entries: storage.getEntriesBySession(s.id),
    }));
    res.json(withEntries);
  });

  app.post("/api/meals/session", (req, res) => {
    try {
      const data = insertMealSessionSchema.parse(req.body);
      const session = storage.createMealSession(data);
      res.json(session);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.delete("/api/meals/session/:id", (req, res) => {
    storage.deleteMealSession(Number(req.params.id));
    res.json({ ok: true });
  });

  // --- Meal Entries ---
  app.post("/api/meals/entry", (req, res) => {
    try {
      const data = insertMealEntrySchema.parse(req.body);
      const entry = storage.addMealEntry(data);
      res.json(entry);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  app.delete("/api/meals/entry/:id", (req, res) => {
    storage.deleteMealEntry(Number(req.params.id));
    res.json({ ok: true });
  });

  // --- Meal Templates ---
  // GET all templates
  app.get("/api/templates", (_req, res) => {
    res.json(storage.getTemplates());
  });

  // GET single template
  app.get("/api/templates/:id", (req, res) => {
    const t = storage.getTemplateById(Number(req.params.id));
    if (!t) return res.status(404).json({ error: "Not found" });
    res.json(t);
  });

  // POST create template
  // Body: { name, mealType, items: [{ foodName, foodId?, amount, calories, protein, fat, carbs }] }
  app.post("/api/templates", (req, res) => {
    try {
      const { name, mealType, items } = req.body;
      if (!name || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: "name and items[] required" });
      }
      const template = insertMealTemplateSchema.partial().parse({ name, mealType: mealType || "breakfast" });
      const t = storage.createTemplate(
        { name, mealType: mealType || "breakfast", totalCalories: 0, totalProtein: 0, totalFat: 0, totalCarbs: 0, usageCount: 0, createdAt: "" },
        items
      );
      res.json(t);
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // DELETE template
  app.delete("/api/templates/:id", (req, res) => {
    storage.deleteTemplate(Number(req.params.id));
    res.json({ ok: true });
  });

  // POST apply template → creates a meal session with all entries
  app.post("/api/templates/:id/apply", (req, res) => {
    try {
      const t = storage.getTemplateById(Number(req.params.id));
      if (!t) return res.status(404).json({ error: "Template not found" });

      const today = req.body.date || new Date().toISOString().split("T")[0];
      const now = new Date().toTimeString().slice(0, 5);
      const mealType = req.body.mealType || t.mealType;

      const session = storage.createMealSession({
        date: today, mealType, time: now,
        totalCalories: 0, totalProtein: 0, totalFat: 0, totalCarbs: 0,
      });

      for (const item of t.items) {
        storage.addMealEntry({
          mealSessionId: session.id,
          foodName: item.foodName,
          foodId: item.foodId || null,
          amount: item.amount,
          calories: item.calories,
          protein: item.protein,
          fat: item.fat,
          carbs: item.carbs,
          inputMethod: "manual",
        });
      }

      storage.incrementTemplateUsage(t.id);
      res.json({ ok: true, sessionId: session.id });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // --- Daily summaries ---
  app.get("/api/stats/daily/:date", (req, res) => {
    const summary = storage.getDailySummary(req.params.date) || {
      date: req.params.date, totalCalories: 0, totalProtein: 0, totalFat: 0, totalCarbs: 0, mealsCount: 0,
    };
    res.json(summary);
  });

  app.get("/api/stats/range", (req, res) => {
    const { start, end } = req.query;
    if (!start || !end) return res.status(400).json({ error: "start and end required" });
    const data = storage.getDailySummariesRange(String(start), String(end));
    res.json(data);
  });

  return httpServer;
}
