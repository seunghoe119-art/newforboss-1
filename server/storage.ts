import { type User, type InsertUser, type ExecutiveLog, type InsertExecutiveLog, type ResellItem, type InsertResellItem, users, executiveLogs, resellItems } from "@shared/schema";
import { db } from "./db";
import { eq, desc } from "drizzle-orm";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  createExecutiveLog(log: InsertExecutiveLog): Promise<ExecutiveLog>;
  getExecutiveLogs(): Promise<ExecutiveLog[]>;
  getExecutiveLogsByCategory(category: string): Promise<ExecutiveLog[]>;
  createResellItem(item: InsertResellItem): Promise<ResellItem>;
  getResellItems(): Promise<ResellItem[]>;
  updateResellItemStatus(id: string, status: string): Promise<ResellItem | undefined>;
  updateResellItemNotes(id: string, notes: string): Promise<ResellItem | undefined>;
  updateResellItem(id: string, item: Partial<InsertResellItem>): Promise<ResellItem | undefined>;
  deleteResellItem(id: string): Promise<boolean>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async createExecutiveLog(insertLog: InsertExecutiveLog): Promise<ExecutiveLog> {
    const [log] = await db.insert(executiveLogs).values(insertLog).returning();
    return log;
  }

  async getExecutiveLogs(): Promise<ExecutiveLog[]> {
    return db.select().from(executiveLogs).orderBy(desc(executiveLogs.createdAt));
  }

  async getExecutiveLogsByCategory(category: string): Promise<ExecutiveLog[]> {
    return db.select().from(executiveLogs).where(eq(executiveLogs.category, category)).orderBy(desc(executiveLogs.createdAt));
  }

  async createResellItem(insertItem: InsertResellItem): Promise<ResellItem> {
    const [item] = await db.insert(resellItems).values(insertItem).returning();
    return item;
  }

  async getResellItems(): Promise<ResellItem[]> {
    return db.select().from(resellItems).orderBy(desc(resellItems.createdAt));
  }

  async updateResellItemStatus(id: string, status: string): Promise<ResellItem | undefined> {
    const [item] = await db
      .update(resellItems)
      .set({ status, isSold: status === "sold" })
      .where(eq(resellItems.id, id))
      .returning();
    return item;
  }

  async updateResellItemNotes(id: string, notes: string): Promise<ResellItem | undefined> {
    const [item] = await db.update(resellItems).set({ notes }).where(eq(resellItems.id, id)).returning();
    return item;
  }

  async updateResellItem(id: string, item: Partial<InsertResellItem>): Promise<ResellItem | undefined> {
    const [updated] = await db
      .update(resellItems)
      .set(item)
      .where(eq(resellItems.id, id))
      .returning();
    return updated;
  }

  async deleteResellItem(id: string): Promise<boolean> {
    const result = await db.delete(resellItems).where(eq(resellItems.id, id)).returning();
    return result.length > 0;
  }
}

export const storage = new DatabaseStorage();
