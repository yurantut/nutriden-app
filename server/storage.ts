import { drizzle } from "drizzle-orm/better-sqlite3";
import Database from "better-sqlite3";
import { eq, desc, between, and, like, sql } from "drizzle-orm";
import * as schema from "@shared/schema";
import {
  userProfile, foods, mealSessions, mealEntries, dailySummaries,
  mealTemplates, templateItems,
  type UserProfile, type InsertUserProfile,
  type Food, type InsertFood,
  type MealSession, type InsertMealSession,
  type MealEntry, type InsertMealEntry,
  type DailySummary,
  type MealTemplate, type InsertMealTemplate,
  type TemplateItem, type InsertTemplateItem,
} from "@shared/schema";

const sqlite = new Database("nutrition.db");
export const db = drizzle(sqlite, { schema });

// Run migrations
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS user_profile (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL DEFAULT 'Пользователь',
    weight REAL NOT NULL DEFAULT 96,
    height REAL NOT NULL DEFAULT 183,
    age INTEGER NOT NULL DEFAULT 46,
    activity_level REAL NOT NULL DEFAULT 2.1,
    goal_calories REAL NOT NULL DEFAULT 3200,
    goal_protein REAL NOT NULL DEFAULT 192,
    goal_fat REAL NOT NULL DEFAULT 87,
    goal_carbs REAL NOT NULL DEFAULT 165,
    meal_reminder_enabled INTEGER NOT NULL DEFAULT 1,
    protein_reminder_enabled INTEGER NOT NULL DEFAULT 1,
    meal_times TEXT NOT NULL DEFAULT '["08:00","12:00","15:00","19:00"]'
  );

  CREATE TABLE IF NOT EXISTS foods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_en TEXT,
    calories REAL NOT NULL DEFAULT 0,
    protein REAL NOT NULL DEFAULT 0,
    fat REAL NOT NULL DEFAULT 0,
    carbs REAL NOT NULL DEFAULT 0,
    is_custom INTEGER NOT NULL DEFAULT 1,
    barcode TEXT
  );

  CREATE TABLE IF NOT EXISTS meal_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    meal_type TEXT NOT NULL,
    time TEXT NOT NULL,
    total_calories REAL NOT NULL DEFAULT 0,
    total_protein REAL NOT NULL DEFAULT 0,
    total_fat REAL NOT NULL DEFAULT 0,
    total_carbs REAL NOT NULL DEFAULT 0,
    notes TEXT
  );

  CREATE TABLE IF NOT EXISTS meal_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    meal_session_id INTEGER NOT NULL,
    food_id INTEGER,
    food_name TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 100,
    calories REAL NOT NULL DEFAULT 0,
    protein REAL NOT NULL DEFAULT 0,
    fat REAL NOT NULL DEFAULT 0,
    carbs REAL NOT NULL DEFAULT 0,
    input_method TEXT NOT NULL DEFAULT 'manual'
  );

  CREATE TABLE IF NOT EXISTS meal_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    meal_type TEXT NOT NULL DEFAULT 'breakfast',
    total_calories REAL NOT NULL DEFAULT 0,
    total_protein REAL NOT NULL DEFAULT 0,
    total_fat REAL NOT NULL DEFAULT 0,
    total_carbs REAL NOT NULL DEFAULT 0,
    usage_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT '2026-01-01'
  );

  CREATE TABLE IF NOT EXISTS template_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_id INTEGER NOT NULL,
    food_name TEXT NOT NULL,
    food_id INTEGER,
    amount REAL NOT NULL DEFAULT 100,
    calories REAL NOT NULL DEFAULT 0,
    protein REAL NOT NULL DEFAULT 0,
    fat REAL NOT NULL DEFAULT 0,
    carbs REAL NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS daily_summaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL UNIQUE,
    total_calories REAL NOT NULL DEFAULT 0,
    total_protein REAL NOT NULL DEFAULT 0,
    total_fat REAL NOT NULL DEFAULT 0,
    total_carbs REAL NOT NULL DEFAULT 0,
    meals_count INTEGER NOT NULL DEFAULT 0
  );
`);

// Seed built-in foods if empty
const foodCount = sqlite.prepare("SELECT COUNT(*) as c FROM foods").get() as { c: number };
if (foodCount.c === 0) {
  const builtinFoods = [
    { name: "Куриная грудка (варёная)", nameEn: "Chicken breast boiled", calories: 165, protein: 31, fat: 3.6, carbs: 0 },
    { name: "Яйцо куриное", nameEn: "Chicken egg", calories: 155, protein: 13, fat: 11, carbs: 1.1 },
    { name: "Творог 0%", nameEn: "Cottage cheese 0%", calories: 70, protein: 18, fat: 0.5, carbs: 3 },
    { name: "Овсянка (сухая)", nameEn: "Oatmeal dry", calories: 367, protein: 12, fat: 6.5, carbs: 69 },
    { name: "Гречка (варёная)", nameEn: "Buckwheat cooked", calories: 110, protein: 4, fat: 1, carbs: 21 },
    { name: "Рис (варёный)", nameEn: "Rice cooked", calories: 130, protein: 2.7, fat: 0.3, carbs: 28 },
    { name: "Лосось", nameEn: "Salmon", calories: 208, protein: 20, fat: 13, carbs: 0 },
    { name: "Тунец (консервы)", nameEn: "Tuna canned", calories: 116, protein: 26, fat: 1, carbs: 0 },
    { name: "Говядина (варёная)", nameEn: "Beef boiled", calories: 218, protein: 27, fat: 12, carbs: 0 },
    { name: "Индейка (грудка)", nameEn: "Turkey breast", calories: 150, protein: 29, fat: 3, carbs: 0 },
    { name: "Молоко 1.5%", nameEn: "Milk 1.5%", calories: 44, protein: 3.2, fat: 1.5, carbs: 4.7 },
    { name: "Кефир 1%", nameEn: "Kefir 1%", calories: 40, protein: 3.4, fat: 1, carbs: 4 },
    { name: "Греческий йогурт 0%", nameEn: "Greek yogurt 0%", calories: 59, protein: 10, fat: 0.4, carbs: 3.6 },
    { name: "Брокколи", nameEn: "Broccoli", calories: 34, protein: 2.8, fat: 0.4, carbs: 6.6 },
    { name: "Огурец", nameEn: "Cucumber", calories: 15, protein: 0.7, fat: 0.1, carbs: 3.6 },
    { name: "Помидор", nameEn: "Tomato", calories: 20, protein: 0.9, fat: 0.2, carbs: 3.9 },
    { name: "Банан", nameEn: "Banana", calories: 89, protein: 1.1, fat: 0.3, carbs: 23 },
    { name: "Яблоко", nameEn: "Apple", calories: 52, protein: 0.3, fat: 0.2, carbs: 14 },
    { name: "Миндаль", nameEn: "Almonds", calories: 579, protein: 21, fat: 50, carbs: 22 },
    { name: "Протеиновый коктейль (1 мерная ложка)", nameEn: "Protein shake 1 scoop", calories: 120, protein: 25, fat: 1.5, carbs: 3 },
    { name: "Хлеб цельнозерновой", nameEn: "Whole grain bread", calories: 247, protein: 9, fat: 3.4, carbs: 41 },
    { name: "Оливковое масло", nameEn: "Olive oil", calories: 884, protein: 0, fat: 100, carbs: 0 },
    { name: "Картофель (варёный)", nameEn: "Potato boiled", calories: 86, protein: 1.7, fat: 0.1, carbs: 20 },
    { name: "Свёкла (варёная)", nameEn: "Beet boiled", calories: 44, protein: 1.7, fat: 0.2, carbs: 10 },
    { name: "Морковь (варёная)", nameEn: "Carrot boiled", calories: 35, protein: 0.8, fat: 0.2, carbs: 8.2 },
  ];
  const stmt = sqlite.prepare("INSERT INTO foods (name, name_en, calories, protein, fat, carbs, is_custom) VALUES (?, ?, ?, ?, ?, ?, 0)");
  for (const f of builtinFoods) {
    stmt.run(f.name, f.nameEn, f.calories, f.protein, f.fat, f.carbs);
  }
}

// Seed default user profile if empty
const profileCount = sqlite.prepare("SELECT COUNT(*) as c FROM user_profile").get() as { c: number };
if (profileCount.c === 0) {
  sqlite.prepare("INSERT INTO user_profile (name, weight, height, age, activity_level, goal_calories, goal_protein, goal_fat, goal_carbs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run("Пользователь", 96, 183, 46, 2.1, 3200, 192, 87, 165);
}

export type TemplateWithItems = MealTemplate & { items: TemplateItem[] };

export interface IStorage {
  // Profile
  getProfile(): UserProfile | undefined;
  updateProfile(data: Partial<InsertUserProfile>): UserProfile;

  // Foods
  searchFoods(query: string): Food[];
  addFood(food: InsertFood): Food;
  getFoodById(id: number): Food | undefined;

  // Meal Sessions
  getMealSessionsByDate(date: string): MealSession[];
  createMealSession(session: InsertMealSession): MealSession;
  updateMealSessionTotals(id: number): void;
  deleteMealSession(id: number): void;

  // Meal Entries
  getEntriesBySession(sessionId: number): MealEntry[];
  addMealEntry(entry: InsertMealEntry): MealEntry;
  deleteMealEntry(id: number): void;

  // Frequent foods
  getFrequentFoods(limit?: number): { name: string; count: number; calories: number; protein: number; fat: number; carbs: number }[];

  // Meal Templates
  getTemplates(): TemplateWithItems[];
  getTemplateById(id: number): TemplateWithItems | undefined;
  createTemplate(template: InsertMealTemplate, items: Omit<InsertTemplateItem, 'templateId'>[]): TemplateWithItems;
  deleteTemplate(id: number): void;
  incrementTemplateUsage(id: number): void;

  // Daily summaries
  getDailySummary(date: string): DailySummary | undefined;
  getDailySummariesRange(startDate: string, endDate: string): DailySummary[];
  recalcDailySummary(date: string): DailySummary;
}

export class SqliteStorage implements IStorage {
  getProfile(): UserProfile | undefined {
    return db.select().from(userProfile).get();
  }

  updateProfile(data: Partial<InsertUserProfile>): UserProfile {
    const existing = db.select().from(userProfile).get();
    if (!existing) {
      return db.insert(userProfile).values({ ...data } as any).returning().get();
    }
    return db.update(userProfile).set(data).where(eq(userProfile.id, existing.id)).returning().get();
  }

  searchFoods(query: string): Food[] {
    if (!query || query.trim() === "") {
      return db.select().from(foods).limit(30).all();
    }
    return db.select().from(foods).where(like(foods.name, `%${query}%`)).limit(20).all();
  }

  addFood(food: InsertFood): Food {
    return db.insert(foods).values(food).returning().get();
  }

  getFoodById(id: number): Food | undefined {
    return db.select().from(foods).where(eq(foods.id, id)).get();
  }

  getMealSessionsByDate(date: string): MealSession[] {
    return db.select().from(mealSessions).where(eq(mealSessions.date, date)).all();
  }

  createMealSession(session: InsertMealSession): MealSession {
    return db.insert(mealSessions).values(session).returning().get();
  }

  updateMealSessionTotals(id: number): void {
    const entries = db.select().from(mealEntries).where(eq(mealEntries.mealSessionId, id)).all();
    const totals = entries.reduce((acc, e) => ({
      calories: acc.calories + e.calories,
      protein: acc.protein + e.protein,
      fat: acc.fat + e.fat,
      carbs: acc.carbs + e.carbs,
    }), { calories: 0, protein: 0, fat: 0, carbs: 0 });
    db.update(mealSessions).set({
      totalCalories: totals.calories,
      totalProtein: totals.protein,
      totalFat: totals.fat,
      totalCarbs: totals.carbs,
    }).where(eq(mealSessions.id, id)).run();
  }

  deleteMealSession(id: number): void {
    db.delete(mealEntries).where(eq(mealEntries.mealSessionId, id)).run();
    db.delete(mealSessions).where(eq(mealSessions.id, id)).run();
  }

  getEntriesBySession(sessionId: number): MealEntry[] {
    return db.select().from(mealEntries).where(eq(mealEntries.mealSessionId, sessionId)).all();
  }

  addMealEntry(entry: InsertMealEntry): MealEntry {
    const result = db.insert(mealEntries).values(entry).returning().get();
    this.updateMealSessionTotals(entry.mealSessionId);
    // Update session date for daily summary
    const session = db.select().from(mealSessions).where(eq(mealSessions.id, entry.mealSessionId)).get();
    if (session) this.recalcDailySummary(session.date);
    return result;
  }

  deleteMealEntry(id: number): void {
    const entry = db.select().from(mealEntries).where(eq(mealEntries.id, id)).get();
    if (!entry) return;
    db.delete(mealEntries).where(eq(mealEntries.id, id)).run();
    this.updateMealSessionTotals(entry.mealSessionId);
    const session = db.select().from(mealSessions).where(eq(mealSessions.id, entry.mealSessionId)).get();
    if (session) this.recalcDailySummary(session.date);
  }

  getFrequentFoods(limit = 12): { name: string; count: number; calories: number; protein: number; fat: number; carbs: number }[] {
    const rows = sqlite.prepare(`
      SELECT
        food_name as name,
        COUNT(*) as count,
        AVG(calories / (amount / 100.0)) as calories,
        AVG(protein  / (amount / 100.0)) as protein,
        AVG(fat      / (amount / 100.0)) as fat,
        AVG(carbs    / (amount / 100.0)) as carbs
      FROM meal_entries
      GROUP BY food_name
      ORDER BY count DESC
      LIMIT ?
    `).all(limit) as any[];
    return rows.map(r => ({
      name:     r.name,
      count:    r.count,
      calories: Math.round(r.calories || 0),
      protein:  parseFloat((r.protein  || 0).toFixed(1)),
      fat:      parseFloat((r.fat      || 0).toFixed(1)),
      carbs:    parseFloat((r.carbs    || 0).toFixed(1)),
    }));
  }

  // --- Meal Templates ---
  getTemplates(): TemplateWithItems[] {
    const templates = db.select().from(mealTemplates).orderBy(desc(mealTemplates.usageCount)).all();
    return templates.map(t => ({
      ...t,
      items: db.select().from(templateItems).where(eq(templateItems.templateId, t.id)).all(),
    }));
  }

  getTemplateById(id: number): TemplateWithItems | undefined {
    const t = db.select().from(mealTemplates).where(eq(mealTemplates.id, id)).get();
    if (!t) return undefined;
    return { ...t, items: db.select().from(templateItems).where(eq(templateItems.templateId, id)).all() };
  }

  createTemplate(
    template: InsertMealTemplate,
    items: Omit<InsertTemplateItem, 'templateId'>[]
  ): TemplateWithItems {
    const now = new Date().toISOString().split('T')[0];
    // Compute totals from items
    const totals = items.reduce((acc, item) => ({
      totalCalories: acc.totalCalories + (item.calories || 0),
      totalProtein:  acc.totalProtein  + (item.protein  || 0),
      totalFat:      acc.totalFat      + (item.fat      || 0),
      totalCarbs:    acc.totalCarbs    + (item.carbs    || 0),
    }), { totalCalories: 0, totalProtein: 0, totalFat: 0, totalCarbs: 0 });

    const t = db.insert(mealTemplates).values({
      ...template,
      ...totals,
      createdAt: now,
    }).returning().get();

    const savedItems: TemplateItem[] = items.map(item =>
      db.insert(templateItems).values({ ...item, templateId: t.id }).returning().get()
    );
    return { ...t, items: savedItems };
  }

  deleteTemplate(id: number): void {
    db.delete(templateItems).where(eq(templateItems.templateId, id)).run();
    db.delete(mealTemplates).where(eq(mealTemplates.id, id)).run();
  }

  incrementTemplateUsage(id: number): void {
    db.update(mealTemplates)
      .set({ usageCount: sql`${mealTemplates.usageCount} + 1` })
      .where(eq(mealTemplates.id, id))
      .run();
  }

  getDailySummary(date: string): DailySummary | undefined {
    return db.select().from(dailySummaries).where(eq(dailySummaries.date, date)).get();
  }

  getDailySummariesRange(startDate: string, endDate: string): DailySummary[] {
    return db.select().from(dailySummaries)
      .where(and(
        sql`${dailySummaries.date} >= ${startDate}`,
        sql`${dailySummaries.date} <= ${endDate}`
      ))
      .orderBy(dailySummaries.date)
      .all();
  }

  recalcDailySummary(date: string): DailySummary {
    const sessions = db.select().from(mealSessions).where(eq(mealSessions.date, date)).all();
    const totals = sessions.reduce((acc, s) => ({
      calories: acc.calories + s.totalCalories,
      protein: acc.protein + s.totalProtein,
      fat: acc.fat + s.totalFat,
      carbs: acc.carbs + s.totalCarbs,
    }), { calories: 0, protein: 0, fat: 0, carbs: 0 });

    const existing = db.select().from(dailySummaries).where(eq(dailySummaries.date, date)).get();
    if (existing) {
      return db.update(dailySummaries).set({
        totalCalories: totals.calories,
        totalProtein: totals.protein,
        totalFat: totals.fat,
        totalCarbs: totals.carbs,
        mealsCount: sessions.length,
      }).where(eq(dailySummaries.date, date)).returning().get();
    } else {
      return db.insert(dailySummaries).values({
        date,
        totalCalories: totals.calories,
        totalProtein: totals.protein,
        totalFat: totals.fat,
        totalCarbs: totals.carbs,
        mealsCount: sessions.length,
      }).returning().get();
    }
  }
}

export const storage = new SqliteStorage();
