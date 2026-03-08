import { pgTable, text, varchar, serial, timestamp, jsonb, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { sql } from "drizzle-orm";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export const executiveLogs = pgTable("executive_logs", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  category: text("category").notNull(),
  content: jsonb("content"),
  rawInput: text("raw_input").notNull(),
});

export const insertExecutiveLogSchema = createInsertSchema(executiveLogs).omit({
  id: true,
  createdAt: true,
});

export type InsertExecutiveLog = z.infer<typeof insertExecutiveLogSchema>;
export type ExecutiveLog = typeof executiveLogs.$inferSelect;

export const categoryEnum = z.enum(["schedule", "news", "resell", "memo", "basketball"]);
export type Category = z.infer<typeof categoryEnum>;

export const classificationResultSchema = z.object({
  category: categoryEnum,
  details: z.record(z.any()).optional(),
  summary: z.string().optional(),
});

export type ClassificationResult = z.infer<typeof classificationResultSchema>;

export const resellItems = pgTable("resell_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  itemName: text("item_name").notNull(),
  quantity: integer("quantity").default(1).notNull(),
  purchasePriceUsd: text("purchase_price_usd").notNull(), // Changed to text to support floats from client
  purchasePriceKrw: integer("purchase_price_krw").notNull(),
  targetSellPriceKrw: integer("target_sell_price_krw").notNull(),
  status: text("status").default("hold").notNull(),
  purchaseDate: timestamp("purchase_date").default(sql`CURRENT_TIMESTAMP`).notNull(),
  isSold: boolean("is_sold").default(false).notNull(),
  soldPriceKrw: integer("sold_price_krw"),
  notes: text("notes"),
  imageUrl: text("image_url"),
});

export const insertResellItemSchema = createInsertSchema(resellItems, {
  purchaseDate: z.coerce.date(),
  purchasePriceUsd: z.coerce.string(),
}).omit({
  id: true,
  createdAt: true,
});

export type InsertResellItem = z.infer<typeof insertResellItemSchema>;
export type ResellItem = typeof resellItems.$inferSelect;

// Basketball Training Sessions
export const basketballSessions = pgTable("basketball_sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  category: text("category").notNull(), // shooting, ballhandling, dribble, passing, defense
  sessionName: text("session_name").notNull(),
  stats: jsonb("stats"), // Array of {type, made, attempts}
  accuracy: integer("accuracy"), // Overall percentage
  condition: text("condition"), // Good, Bad, Normal
  tags: text("tags").array(),
  feedback: text("feedback"),
  rawInput: text("raw_input"),
});

export const insertBasketballSessionSchema = createInsertSchema(basketballSessions).omit({
  id: true,
  createdAt: true,
});

export type InsertBasketballSession = z.infer<typeof insertBasketballSessionSchema>;
export type BasketballSession = typeof basketballSessions.$inferSelect;

// Basketball stat parsing result schema
export const basketballStatSchema = z.object({
  type: z.enum(["3PT", "2PT", "FT", "LAYUP", "MIDRANGE"]),
  made: z.number(),
  attempts: z.number(),
});

export const basketballParseResultSchema = z.object({
  category: z.enum(["shooting", "ballhandling", "dribble", "passing", "defense"]),
  sessionName: z.string(),
  stats: z.array(basketballStatSchema),
  condition: z.enum(["Good", "Bad", "Normal"]),
  tags: z.array(z.string()),
  feedback: z.string(),
});

export type BasketballStat = z.infer<typeof basketballStatSchema>;
export type BasketballParseResult = z.infer<typeof basketballParseResultSchema>;

// Memos
export const memos = pgTable("memos", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  title: text("title").notNull(),
  content: text("content"),
  imageUrl: text("image_url"),
  status: text("status").default("pending").notNull(), // pending, done
});

export const insertMemoSchema = createInsertSchema(memos).omit({
  id: true,
  createdAt: true,
});

export type InsertMemo = z.infer<typeof insertMemoSchema>;
export type Memo = typeof memos.$inferSelect;

// Schedules
export const scheduleCategories = pgTable("schedule_categories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  color: text("color").notNull().default("#3b82f6"), // Default blue
});

export const schedules = pgTable("schedules", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  startTime: timestamp("start_time").notNull(),
  endTime: timestamp("end_time").notNull(),
  categoryId: varchar("category_id").references(() => scheduleCategories.id, { onDelete: 'set null' }),
});

export const insertScheduleCategorySchema = createInsertSchema(scheduleCategories).omit({ id: true });
export const insertScheduleSchema = createInsertSchema(schedules, {
  startTime: z.coerce.date(),
  endTime: z.coerce.date(),
}).omit({
  id: true,
  createdAt: true,
});

export type ScheduleCategory = typeof scheduleCategories.$inferSelect;
export type InsertScheduleCategory = z.infer<typeof insertScheduleCategorySchema>;
export type InsertSchedule = z.infer<typeof insertScheduleSchema>;
export type Schedule = typeof schedules.$inferSelect;
