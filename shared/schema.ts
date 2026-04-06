import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// User profile & settings
export const userProfile = sqliteTable("user_profile", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().default("Пользователь"),
  weight: real("weight").notNull().default(96),
  height: real("height").notNull().default(183),
  age: integer("age").notNull().default(46),
  activityLevel: real("activity_level").notNull().default(2.1),
  goalCalories: real("goal_calories").notNull().default(3200),
  goalProtein: real("goal_protein").notNull().default(192),
  goalFat: real("goal_fat").notNull().default(87),
  goalCarbs: real("goal_carbs").notNull().default(165),
  mealReminderEnabled: integer("meal_reminder_enabled", { mode: "boolean" }).notNull().default(true),
  proteinReminderEnabled: integer("protein_reminder_enabled", { mode: "boolean" }).notNull().default(true),
  mealTimes: text("meal_times").notNull().default('["08:00","12:00","15:00","19:00"]'),
});

export const insertUserProfileSchema = createInsertSchema(userProfile).omit({ id: true });
export type InsertUserProfile = z.infer<typeof insertUserProfileSchema>;
export type UserProfile = typeof userProfile.$inferSelect;

// Food products (custom + from API)
export const foods = sqliteTable("foods", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  nameEn: text("name_en"),
  calories: real("calories").notNull().default(0),   // per 100g
  protein: real("protein").notNull().default(0),     // per 100g
  fat: real("fat").notNull().default(0),             // per 100g
  carbs: real("carbs").notNull().default(0),         // per 100g
  isCustom: integer("is_custom", { mode: "boolean" }).notNull().default(true),
  barcode: text("barcode"),
});

export const insertFoodSchema = createInsertSchema(foods).omit({ id: true });
export type InsertFood = z.infer<typeof insertFoodSchema>;
export type Food = typeof foods.$inferSelect;

// Meal sessions (breakfast, lunch, dinner, snack)
export const mealSessions = sqliteTable("meal_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(), // YYYY-MM-DD
  mealType: text("meal_type").notNull(), // breakfast | lunch | dinner | snack
  time: text("time").notNull(), // HH:MM
  totalCalories: real("total_calories").notNull().default(0),
  totalProtein: real("total_protein").notNull().default(0),
  totalFat: real("total_fat").notNull().default(0),
  totalCarbs: real("total_carbs").notNull().default(0),
  notes: text("notes"),
});

export const insertMealSessionSchema = createInsertSchema(mealSessions).omit({ id: true });
export type InsertMealSession = z.infer<typeof insertMealSessionSchema>;
export type MealSession = typeof mealSessions.$inferSelect;

// Individual food entries within a meal
export const mealEntries = sqliteTable("meal_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  mealSessionId: integer("meal_session_id").notNull(),
  foodId: integer("food_id"),
  foodName: text("food_name").notNull(),
  amount: real("amount").notNull().default(100), // grams
  calories: real("calories").notNull().default(0),
  protein: real("protein").notNull().default(0),
  fat: real("fat").notNull().default(0),
  carbs: real("carbs").notNull().default(0),
  inputMethod: text("input_method").notNull().default("manual"), // manual | voice | camera
});

export const insertMealEntrySchema = createInsertSchema(mealEntries).omit({ id: true });
export type InsertMealEntry = z.infer<typeof insertMealEntrySchema>;
export type MealEntry = typeof mealEntries.$inferSelect;

// Meal templates (saved sets of foods for quick re-use)
export const mealTemplates = sqliteTable("meal_templates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),              // e.g. "Стандартный завтрак"
  mealType: text("meal_type").notNull().default("breakfast"), // breakfast|lunch|dinner|snack
  totalCalories: real("total_calories").notNull().default(0),
  totalProtein:  real("total_protein").notNull().default(0),
  totalFat:      real("total_fat").notNull().default(0),
  totalCarbs:    real("total_carbs").notNull().default(0),
  usageCount:    integer("usage_count").notNull().default(0),
  createdAt:     text("created_at").notNull().default("2026-01-01"),
});

export const insertMealTemplateSchema = createInsertSchema(mealTemplates).omit({ id: true });
export type InsertMealTemplate = z.infer<typeof insertMealTemplateSchema>;
export type MealTemplate = typeof mealTemplates.$inferSelect;

// Items inside a meal template
export const templateItems = sqliteTable("template_items", {
  id:          integer("id").primaryKey({ autoIncrement: true }),
  templateId:  integer("template_id").notNull(),
  foodName:    text("food_name").notNull(),
  foodId:      integer("food_id"),
  amount:      real("amount").notNull().default(100),   // grams
  calories:    real("calories").notNull().default(0),   // per total amount
  protein:     real("protein").notNull().default(0),
  fat:         real("fat").notNull().default(0),
  carbs:       real("carbs").notNull().default(0),
});

export const insertTemplateItemSchema = createInsertSchema(templateItems).omit({ id: true });
export type InsertTemplateItem = z.infer<typeof insertTemplateItemSchema>;
export type TemplateItem = typeof templateItems.$inferSelect;

// Daily summaries (cached for performance)
export const dailySummaries = sqliteTable("daily_summaries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull().unique(),
  totalCalories: real("total_calories").notNull().default(0),
  totalProtein: real("total_protein").notNull().default(0),
  totalFat: real("total_fat").notNull().default(0),
  totalCarbs: real("total_carbs").notNull().default(0),
  mealsCount: integer("meals_count").notNull().default(0),
});

export const insertDailySummarySchema = createInsertSchema(dailySummaries).omit({ id: true });
export type InsertDailySummary = z.infer<typeof insertDailySummarySchema>;
export type DailySummary = typeof dailySummaries.$inferSelect;
