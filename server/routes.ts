import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import OpenAI from "openai";
import { classificationResultSchema, insertResellItemSchema, basketballParseResultSchema } from "@shared/schema";
import { supabase } from "./supabase";
import express from "express";
import multer from "multer";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  ...(process.env.AI_INTEGRATIONS_OPENAI_BASE_URL
    ? { baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL }
    : {}),
});

const USD_TO_KRW = 1350;

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Use express.json({limit: '50mb'}) to handle base64 images
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  app.post("/api/uploads/supabase", async (req, res) => {
    try {
      const { name, contentType, base64Data } = req.body;
      if (!base64Data) return res.status(400).json({ error: "No data provided" });

      const buffer = Buffer.from(base64Data, 'base64');
      const fileName = `${Date.now()}-${name}`;
      
      const { data, error } = await supabase.storage
        .from('images')
        .upload(fileName, buffer, {
          contentType,
          upsert: true
        });

      if (error) throw error;

      const { data: { publicUrl } } = supabase.storage
        .from('images')
        .getPublicUrl(fileName);

      res.json({ uploadURL: publicUrl, publicUrl });
    } catch (error) {
      console.error("Supabase upload error:", error);
      res.status(500).json({ error: "Failed to upload to Supabase" });
    }
  });

  // Handle Uppy's XHRUpload (multipart/form-data)
  const upload = multer({ storage: multer.memoryStorage() });

  app.post("/api/uploads/supabase-uppy", upload.single('file'), async (req: any, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: "No file provided" });

      const fileName = `${Date.now()}-${req.file.originalname}`;
      const { data, error } = await supabase.storage
        .from('images')
        .upload(fileName, req.file.buffer, {
          contentType: req.file.mimetype,
          upsert: true
        });

      if (error) throw error;

      const { data: { publicUrl } } = supabase.storage
        .from('images')
        .getPublicUrl(fileName);

      res.json({ uploadURL: publicUrl, publicUrl });
    } catch (error) {
      console.error("Supabase uppy upload error:", error);
      res.status(500).json({ error: "Failed to upload to Supabase" });
    }
  });

  app.post("/api/agent", async (req, res) => {
    try {
      const { input, lang = "ko" } = req.body;

      if (!input || typeof input !== "string" || input.trim().length === 0) {
        return res.status(400).json({ error: "Input is required" });
      }

    const now = new Date();
    const kstOffset = 9 * 60 * 60 * 1000;
    const kstDate = new Date(now.getTime() + kstOffset);
    const kstString = kstDate.toISOString().replace('Z', '+09:00');

    const systemPrompt = `You are an AI assistant for "Executive OS", a personal productivity system. Your task is to classify user input into one of five categories and extract relevant details.

Current Time (KST): ${kstString}
Exchange Rate Hint: Assume 1 USD = ${USD_TO_KRW} KRW for conversion unless specified.

Language Requirement:
You MUST respond in ${lang === "ko" ? "Korean (한국어)" : "English"}. All fields in the JSON response (summary, and values in details) should be in ${lang === "ko" ? "Korean" : "English"}.

Categories:
1. "schedule" - Calendar events, meetings, appointments, reminders.
   - Extract: title, startTime (ISO string), endTime (ISO string), description
[Date Calculation Rules - STRICT]
1. Base Time: All calculations are based on Current Time (KST): ${kstString}
2. Day-of-Week Consistency (CRITICAL): 
   - If the user mentions a specific day of the week (e.g., "Friday", "금요일"), the output startTime MUST fall on that exact day of the week.
   - NEVER return a date that corresponds to a Tuesday if the user asked for a Friday.

3. Relative Terms Logic:
   - "오늘" (Today): Current date in KST.
   - "내일" (Tomorrow): Current date + 1 day.
   - "이번주 [요일]" (This [Weekday]): The upcoming [Weekday] within the next 6 days.
   - "다음주 [요일]" (Next [Weekday]): 
     - First, find the upcoming Monday that starts the *next* calendar week.
     - Then, select the [Weekday] within that week.
     - Example: If today is Jan 10 (Sat), "다음주 금요일" is NOT Jan 16 (This Fri), it is Jan 23 (Next Fri).

4. Self-Correction:
   - Before outputting, check: Does the calculated date's weekday match the user's requested weekday? If not, recalculate.
   - For "한시간 후", add exactly 1 hour to Current Time (KST).
   - If only a start time is mentioned, set endTime to 1 hour after startTime by default.
   - IMPORTANT: Parse dates like "1월 10일" as the upcoming occurrence of that date. If no year is specified, assume the current or next year.
   - If the user says "몇월 몇일 무슨 일정 있어", create a schedule entry.
2. "news" - News, current events, market updates.
3. "resell" - Items specifically intended for resale or marketplace activities for profit.
   - IMPORTANT: If the user mentions "구매리스트" (Purchase List), "장바구니" (Shopping Cart), or general personal items without clear resale profit intent, classify it as "memo".
   - Extract: itemName, priceUsd (number only), priceKrw (number only, optional), quantity (default 1), intent ("purchase" or "sale")
   - When a price in KRW is provided, include it in "priceKrw" and calculate the USD equivalent in "priceUsd".
   - Set intent to "purchase" if the user bought/acquired an item (e.g., "구입", "샀어", "구매").
   - Set intent to "sale" if the user is listing/selling an item (e.g., "판매", "팔거야").
   - For "resell" summary, use this exact pattern: "구매한 날짜 [오늘 날짜], 구매수량 [수량]개, [천단위 콤마가 포함된 한화 금액]원(약 $[달러 금액]). resell 목록에 저장하겠습니다."
   - IMPORTANT: In "details", always include "itemName" (string), "priceUsd" (number), "priceKrw" (number), "quantity" (number), "intent" (string)
4. "memo" - Notes, thoughts, ideas, purchase lists, shopping carts.
   - Extract: title, content
   - "title": Create a short, concise summary of the input (max 5-8 words). If the input is long, summarize the main point.
   - "content": The full original user input.
   - Example: Input "Buy milk and eggs and call John", Title: "Grocery list & Call John"
   - IMPORTANT: Do NOT include "Title:" or any other prefixes in the "title" or "content" fields. Just the raw text.
5. "basketball" - Basketball training records, tips, techniques, or shooting practice.
   - Triggered by: shooting stats (3점, 자유투, 2점, FT, 3PT), basketball drills, training sessions, technical tips.
   - Extract: Include the raw input text in "rawInput" field.
   - For "basketball" summary, acknowledge the training record or tip.

You MUST respond with valid JSON in this exact format:
{
  "category": "schedule" | "news" | "resell" | "memo" | "basketball",
  "details": { ... relevant extracted information ... },
  "summary": "A brief summary following the patterns above if applicable"
}

Be concise and helpful. Always return valid JSON.`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: [
              { type: "text", text: input.trim() },
              ...(req.body.imageUrl ? [{ type: "image_url", image_url: { url: req.body.imageUrl } }] : [])
            ] as any
          },
        ],
        response_format: { type: "json_object" },
        max_completion_tokens: 1500,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        return res.status(500).json({ error: "No response from AI" });
      }

      let parsedResult;
      try {
        // Clean up common AI markdown artifacts and parse
        const cleanContent = content.replace(/```json\n?|\n?```/g, "").trim();
        parsedResult = JSON.parse(cleanContent);
      } catch (parseError) {
        console.error("AI JSON Parse Error:", parseError, "Content:", content);
        return res.status(500).json({ error: "Invalid AI response format" });
      }

      const validationResult = classificationResultSchema.safeParse(parsedResult);
      if (!validationResult.success) {
        return res.status(500).json({ 
          error: "AI response validation failed",
          details: validationResult.error.errors 
        });
      }

      const result = validationResult.data;

      // Log to Supabase only (executive_logs)
      try {
        await supabase.from('executive_logs').insert([
          {
            category: result.category,
            content: result.details || {},
            raw_input: input.trim(),
          }
        ]);
      } catch (supabaseError) {
        console.error("Supabase logging error:", supabaseError);
      }

      res.json({
        success: true,
        result,
      });
    } catch (error) {
      console.error("Agent API error:", error);
      res.status(500).json({ 
        error: "Failed to process request",
        message: error instanceof Error ? error.message : "Unknown error"
      });
    }
  });

  app.get("/api/logs", async (_req, res) => {
    try {
      const { data, error } = await supabase
        .from('executive_logs')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      res.json(data || []);
    } catch (error) {
      console.error("Error fetching logs:", error);
      res.status(500).json({ error: "Failed to fetch logs" });
    }
  });

  app.get("/api/logs/:category", async (req, res) => {
    try {
      const { category } = req.params;
      const { data, error } = await supabase
        .from('executive_logs')
        .select('*')
        .eq('category', category)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      res.json(data || []);
    } catch (error) {
      console.error("Error fetching logs by category:", error);
      res.status(500).json({ error: "Failed to fetch logs" });
    }
  });

  // Resell Items API - ALL FROM SUPABASE
  app.get("/api/resell", async (_req, res) => {
    try {
      const { data, error } = await supabase
        .from('resell_posts')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      const items = (data || []).map((item: any) => ({
        id: item.id,
        createdAt: item.created_at,
        itemName: item.item_name,
        quantity: item.quantity,
        purchasePriceUsd: String(item.purchase_price_usd),
        purchasePriceKrw: item.purchase_price_krw,
        targetSellPriceKrw: item.target_sell_price_krw,
        status: item.status || "hold",
        purchaseDate: item.purchase_date,
        isSold: item.is_sold || false,
        soldPriceKrw: item.sold_price_krw,
        notes: item.notes,
        imageUrl: item.image_url,
      }));
      
      res.json(items);
    } catch (error) {
      console.error("Error fetching resell items:", error);
      res.status(500).json({ error: "Failed to fetch resell items" });
    }
  });

  app.post("/api/resell", async (req, res) => {
    try {
      const parseResult = insertResellItemSchema.safeParse(req.body);
      if (!parseResult.success) {
        return res.status(400).json({ error: "Invalid resell item data", details: parseResult.error.errors });
      }

      const itemData = parseResult.data;
      const insertPayload: any = {
        item_name: itemData.itemName,
        quantity: itemData.quantity,
        purchase_price_usd: parseFloat(itemData.purchasePriceUsd),
        purchase_price_krw: itemData.purchasePriceKrw,
        target_sell_price_krw: itemData.targetSellPriceKrw,
        status: itemData.status || "hold",
        purchase_date: itemData.purchaseDate || new Date().toISOString(),
        is_sold: itemData.isSold || false,
        notes: itemData.notes || "",
      };

      if ((itemData as any).imageUrl) {
        insertPayload.image_url = (itemData as any).imageUrl;
      }

      const { data, error } = await supabase.from('resell_posts').insert([insertPayload]).select().single();

      if (error) throw error;

      const item = {
        id: data.id,
        createdAt: data.created_at,
        itemName: data.item_name,
        quantity: data.quantity,
        purchasePriceUsd: String(data.purchase_price_usd),
        purchasePriceKrw: data.purchase_price_krw,
        targetSellPriceKrw: data.target_sell_price_krw,
        status: data.status,
        purchaseDate: data.purchase_date,
        isSold: data.is_sold,
        soldPriceKrw: data.sold_price_krw,
        notes: data.notes,
        imageUrl: data.image_url,
      };

      res.json(item);
    } catch (error) {
      console.error("Error creating resell item:", error);
      res.status(500).json({ error: "Failed to create resell item", message: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  app.patch("/api/resell/:id/status", async (req, res) => {
    try {
      const id = req.params.id;
      const { status } = req.body;

      if (!status || !["hold", "selling", "sold"].includes(status)) {
        return res.status(400).json({ error: "Invalid status" });
      }

      const { data, error } = await supabase
        .from('resell_posts')
        .update({ 
          status: status,
          is_sold: status === 'sold'
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Item not found" });

      const item = {
        id: data.id,
        createdAt: data.created_at,
        itemName: data.item_name,
        quantity: data.quantity,
        purchasePriceUsd: String(data.purchase_price_usd),
        purchasePriceKrw: data.purchase_price_krw,
        targetSellPriceKrw: data.target_sell_price_krw,
        status: data.status,
        purchaseDate: data.purchase_date,
        isSold: data.is_sold,
        soldPriceKrw: data.sold_price_krw,
        notes: data.notes,
        imageUrl: data.image_url,
      };

      res.json(item);
    } catch (error) {
      console.error("Error updating resell item status:", error);
      res.status(500).json({ error: "Failed to update resell item" });
    }
  });

  app.patch("/api/resell/:id/notes", async (req, res) => {
    try {
      const id = req.params.id;
      const { notes } = req.body;

      const { data, error } = await supabase
        .from('resell_posts')
        .update({ notes: notes })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Item not found" });

      const item = {
        id: data.id,
        createdAt: data.created_at,
        itemName: data.item_name,
        quantity: data.quantity,
        purchasePriceUsd: String(data.purchase_price_usd),
        purchasePriceKrw: data.purchase_price_krw,
        targetSellPriceKrw: data.target_sell_price_krw,
        status: data.status,
        purchaseDate: data.purchase_date,
        isSold: data.is_sold,
        soldPriceKrw: data.sold_price_krw,
        notes: data.notes,
        imageUrl: data.image_url,
      };

      res.json(item);
    } catch (error) {
      console.error("Error updating resell item notes:", error);
      res.status(500).json({ error: "Failed to update notes" });
    }
  });

  app.patch("/api/resell/:id", async (req, res) => {
    try {
      const id = req.params.id;
      
      const updateData: any = {};
      if (req.body.itemName) updateData.item_name = req.body.itemName;
      if (req.body.quantity) updateData.quantity = req.body.quantity;
      if (req.body.purchasePriceUsd) updateData.purchase_price_usd = parseFloat(req.body.purchasePriceUsd);
      if (req.body.purchasePriceKrw) updateData.purchase_price_krw = req.body.purchasePriceKrw;
      if (req.body.targetSellPriceKrw) updateData.target_sell_price_krw = req.body.targetSellPriceKrw;
      if (req.body.notes !== undefined) updateData.notes = req.body.notes;
      if (req.body.imageUrl !== undefined) updateData.image_url = req.body.imageUrl;
      if (req.body.status) {
        updateData.status = req.body.status;
        updateData.is_sold = req.body.status === 'sold';
      }

      const { data, error } = await supabase
        .from('resell_posts')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Item not found" });

      const item = {
        id: data.id,
        createdAt: data.created_at,
        itemName: data.item_name,
        quantity: data.quantity,
        purchasePriceUsd: String(data.purchase_price_usd),
        purchasePriceKrw: data.purchase_price_krw,
        targetSellPriceKrw: data.target_sell_price_krw,
        status: data.status,
        purchaseDate: data.purchase_date,
        isSold: data.is_sold,
        soldPriceKrw: data.sold_price_krw,
        notes: data.notes,
        imageUrl: data.image_url,
      };

      res.json(item);
    } catch (error) {
      console.error("Error updating resell item:", error);
      res.status(500).json({ error: "Failed to update resell item" });
    }
  });

  app.delete("/api/resell/:id", async (req, res) => {
    try {
      const id = req.params.id;
      
      const { error } = await supabase
        .from('resell_posts')
        .delete()
        .eq('id', id);

      if (error) throw error;

      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting resell item:", error);
      res.status(500).json({ error: "Failed to delete resell item" });
    }
  });

  // ===== SCHEDULES API =====

  app.get("/api/schedule-categories", async (_req, res) => {
    try {
      const { data, error } = await supabase
        .from('schedule_categories')
        .select('*')
        .order('name', { ascending: true });
      
      if (error) throw error;
      res.json(data || []);
    } catch (error) {
      console.error("Error fetching schedule categories:", error);
      res.status(500).json({ error: "Failed to fetch categories" });
    }
  });

  app.post("/api/schedule-categories", async (req, res) => {
    try {
      const { name, color } = req.body;
      const { data, error } = await supabase.from('schedule_categories').insert([
        { name, color: color || "#3b82f6" }
      ]).select().single();

      if (error) throw error;
      res.json(data);
    } catch (error) {
      console.error("Error creating schedule category:", error);
      res.status(500).json({ error: "Failed to create category" });
    }
  });

  app.patch("/api/schedule-categories/:id", async (req, res) => {
    try {
      const id = req.params.id;
      const { name, color } = req.body;
      
      const updateData: any = {};
      if (name !== undefined) updateData.name = name;
      if (color !== undefined) updateData.color = color;

      const { data, error } = await supabase
        .from('schedule_categories')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Category not found" });

      res.json(data);
    } catch (error) {
      console.error("Error updating schedule category:", error);
      res.status(500).json({ error: "Failed to update category" });
    }
  });

  app.get("/api/schedules", async (_req, res) => {
    try {
      const { data, error } = await supabase
        .from('schedules')
        .select(`
          *,
          schedule_categories (
            id,
            name,
            color
          )
        `)
        .order('start_time', { ascending: true });
      
      if (error) throw error;
      
      const items = (data || []).map((item: any) => ({
        id: item.id,
        createdAt: item.created_at,
        title: item.title,
        description: item.description,
        startTime: item.start_time,
        endTime: item.end_time,
        categoryId: item.category_id,
        category: item.schedule_categories
      }));
      
      res.json(items);
    } catch (error) {
      console.error("Error fetching schedules:", error);
      res.status(500).json({ error: "Failed to fetch schedules" });
    }
  });

  app.post("/api/schedules", async (req, res) => {
    try {
      const { title, description, startTime, endTime, categoryId } = req.body;
      
      const { data, error } = await supabase.from('schedules').insert([
        {
          title,
          description,
          start_time: startTime,
          end_time: endTime,
          category_id: categoryId,
        }
      ]).select().single();

      if (error) throw error;
      res.json(data);
    } catch (error) {
      console.error("Error creating schedule:", error);
      res.status(500).json({ error: "Failed to create schedule" });
    }
  });

  app.patch("/api/schedules/:id", async (req, res) => {
    try {
      const id = req.params.id;
      const { title, description, startTime, endTime, categoryId } = req.body;
      
      const updateData: any = {};
      if (title !== undefined) updateData.title = title;
      if (description !== undefined) updateData.description = description;
      if (startTime !== undefined) updateData.start_time = startTime;
      if (endTime !== undefined) updateData.end_time = endTime;
      if (categoryId !== undefined) updateData.category_id = categoryId;

      const { data, error } = await supabase
        .from('schedules')
        .update(updateData)
        .eq('id', id)
        .select(`
          *,
          schedule_categories (
            id,
            name,
            color
          )
        `)
        .single();

      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Schedule not found" });

      const item = {
        id: data.id,
        createdAt: data.created_at,
        title: data.title,
        description: data.description,
        startTime: data.start_time,
        endTime: data.end_time,
        categoryId: data.category_id,
        category: data.schedule_categories
      };

      res.json(item);
    } catch (error) {
      console.error("Error updating schedule:", error);
      res.status(500).json({ error: "Failed to update schedule" });
    }
  });

  app.delete("/api/schedules/:id", async (req, res) => {
    try {
      const id = req.params.id;
      const { error } = await supabase
        .from('schedules')
        .delete()
        .eq('id', id);

      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting schedule:", error);
      res.status(500).json({ error: "Failed to delete schedule" });
    }
  });

  app.post("/api/process-intent", async (req, res) => {
    try {
      const { text, currentKstTime } = req.body;
      
      if (!text || typeof text !== "string") {
        return res.status(400).json({ error: "Text input is required" });
      }

      const systemPrompt = `You are an AI assistant for "Executive OS", a personal productivity system. Your task is to extract schedule details from user input.
      
      Current Time (KST): ${currentKstTime || new Date().toISOString()}
      
      Extract:
      - title: Short title of the event
      - startTime: ISO string
      - endTime: ISO string (default to 1 hour after startTime if not specified)
      - description: Optional additional details
      - categoryId: Optional (leave null if unsure)
      
      Return ONLY valid JSON:
      {
        "category": "schedule",
        "details": {
          "title": "...",
          "startTime": "...",
          "endTime": "...",
          "description": "...",
          "categoryId": null
        }
      }`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text }
        ],
        response_format: { type: "json_object" }
      });

      const content = response.choices[0]?.message?.content;
      if (!content) throw new Error("No response from AI");

      res.json(JSON.parse(content));
    } catch (error) {
      console.error("Process intent error:", error);
      res.status(500).json({ error: "Failed to process intent" });
    }
  });
  app.post("/api/basketball/parse", async (req, res) => {
    try {
      const { input } = req.body;
      
      if (!input || typeof input !== "string" || input.trim().length === 0) {
        return res.status(400).json({ error: "Input is required" });
      }

      const systemPrompt = `You are an NBA-level basketball data analyst. Parse the user's natural language input about their basketball training session and extract structured data.

IMPORTANT: You must respond with valid JSON in this exact format:
{
  "category": "shooting" | "ballhandling" | "dribble" | "passing" | "defense",
  "sessionName": "A descriptive name for this session (e.g., 'Morning Shootaround', 'Free Throw Practice')",
  "stats": [
    { "type": "3PT" | "2PT" | "FT" | "LAYUP" | "MIDRANGE", "made": number, "attempts": number }
  ],
  "condition": "Good" | "Bad" | "Normal",
  "tags": ["any relevant tags like equipment, injury, weather"],
  "feedback": "One professional coaching tip based on the stats (in Korean)"
}

Category Rules:
- "shooting": Any shot practice (3PT, 2PT, FT, layups, midrange)
- "ballhandling": Ball control, handling drills
- "dribble": Dribbling drills, crossovers
- "passing": Passing drills, assists practice
- "defense": Defensive drills, footwork

Condition Rules:
- Accuracy >= 70%: "Good"
- Accuracy < 40%: "Bad"
- Otherwise: "Normal"

Feedback should be encouraging and professional, written in Korean.

Example input: "오늘 3점 30개 던져서 3개 들어감. 컨디션 별로임."
Example output: {
  "category": "shooting",
  "sessionName": "3점 슛 연습",
  "stats": [{ "type": "3PT", "made": 3, "attempts": 30 }],
  "condition": "Bad",
  "tags": ["#Cold"],
  "feedback": "성공률이 10%로 낮습니다. 릴리즈 포인트를 점검하고, 골밑 슛부터 시작해서 감각을 올려보세요."
}`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: input.trim() },
        ],
        response_format: { type: "json_object" },
        max_completion_tokens: 500,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        return res.status(500).json({ error: "No response from AI" });
      }

      let parsedResult;
      try {
        // Clean up common AI markdown artifacts and parse
        const cleanContent = content.replace(/```json\n?|\n?```/g, "").trim();
        parsedResult = JSON.parse(cleanContent);
      } catch (parseError) {
        console.error("AI JSON Parse Error:", parseError, "Content:", content);
        return res.status(500).json({ error: "Invalid AI response format" });
      }

      // Validate and coerce the AI response
      const validationResult = basketballParseResultSchema.safeParse(parsedResult);
      if (!validationResult.success) {
        console.error("Basketball parse validation failed:", validationResult.error.errors);
        // Attempt to fix common issues and provide defaults
        const fixedResult = {
          category: parsedResult.category || "shooting",
          sessionName: parsedResult.sessionName || "Training Session",
          stats: Array.isArray(parsedResult.stats) 
            ? parsedResult.stats.map((s: any) => ({
                type: s.type || "3PT",
                made: Number(s.made) || 0,
                attempts: Number(s.attempts) || 0,
              }))
            : [],
          condition: ["Good", "Bad", "Normal"].includes(parsedResult.condition) 
            ? parsedResult.condition 
            : "Normal",
          tags: Array.isArray(parsedResult.tags) ? parsedResult.tags : [],
          feedback: parsedResult.feedback || "",
        };
        return res.json({ success: true, result: fixedResult });
      }

      res.json({ success: true, result: validationResult.data });
    } catch (error) {
      console.error("Basketball parse error:", error);
      res.status(500).json({ error: "Failed to parse basketball input" });
    }
  });

  // Get all basketball sessions
  app.get("/api/basketball", async (_req, res) => {
    try {
      const { data, error } = await supabase
        .from('basketball_sessions')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      const sessions = (data || []).map((item: any) => ({
        id: item.id,
        createdAt: item.created_at,
        category: item.category,
        sessionName: item.session_name,
        stats: item.stats,
        accuracy: item.accuracy,
        condition: item.condition,
        tags: item.tags,
        feedback: item.feedback,
        rawInput: item.raw_input,
      }));
      
      res.json(sessions);
    } catch (error) {
      console.error("Error fetching basketball sessions:", error);
      res.status(500).json({ error: "Failed to fetch basketball sessions" });
    }
  });

  // Get basketball sessions by category
  app.get("/api/basketball/:category", async (req, res) => {
    try {
      const { category } = req.params;
      const { data, error } = await supabase
        .from('basketball_sessions')
        .select('*')
        .eq('category', category)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      const sessions = (data || []).map((item: any) => ({
        id: item.id,
        createdAt: item.created_at,
        category: item.category,
        sessionName: item.session_name,
        stats: item.stats,
        accuracy: item.accuracy,
        condition: item.condition,
        tags: item.tags,
        feedback: item.feedback,
        rawInput: item.raw_input,
      }));
      
      res.json(sessions);
    } catch (error) {
      console.error("Error fetching basketball sessions by category:", error);
      res.status(500).json({ error: "Failed to fetch basketball sessions" });
    }
  });

  // Create basketball session
  app.post("/api/basketball", async (req, res) => {
    try {
      const { category, sessionName, stats, accuracy, condition, tags, feedback, rawInput } = req.body;
      
      const { data, error } = await supabase.from('basketball_sessions').insert([
        {
          category,
          session_name: sessionName,
          stats,
          accuracy,
          condition,
          tags,
          feedback,
          raw_input: rawInput,
        }
      ]).select().single();

      if (error) throw error;

      const session = {
        id: data.id,
        createdAt: data.created_at,
        category: data.category,
        sessionName: data.session_name,
        stats: data.stats,
        accuracy: data.accuracy,
        condition: data.condition,
        tags: data.tags,
        feedback: data.feedback,
        rawInput: data.raw_input,
      };

      res.json(session);
    } catch (error) {
      console.error("Error creating basketball session:", error);
      res.status(500).json({ error: "Failed to create basketball session" });
    }
  });

  // Delete basketball session
  app.delete("/api/basketball/:id", async (req, res) => {
    try {
      const id = req.params.id;
      
      const { error } = await supabase
        .from('basketball_sessions')
        .delete()
        .eq('id', id);

      if (error) throw error;

      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting basketball session:", error);
      res.status(500).json({ error: "Failed to delete basketball session" });
    }
  });

  // ===== MEMOS API =====

  // Get all memos
  // ===== AI MEMO REFINE API =====
  app.post("/api/memos/refine", async (req, res) => {
    try {
      const { content } = req.body;
      if (!content) return res.status(400).json({ error: "Content is required" });

      const systemPrompt = `You are a text formatter. Your ONLY goal is to apply Markdown formatting to the user's text to make it readable, while keeping the original wording 100% intact.

Rules:
1. **STRICTLY VERBATIM**: Do NOT change, add, or delete a single word. Do NOT summarize or rewrite sentences. Keep the user's original tone and phrasing exactly as is.
2. **Formatting Only**:
   - Identify implicit sections or topics and insert line breaks (\n\n) to separate them.
   - Detect sentences that act as titles, headers, or key emphasis points and wrap them in **Bold** (e.g., **Title**).
3. **Output**: Return the exact original text, but with the added line breaks and bold markers.`;

      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: content },
        ],
        max_completion_tokens: 1000,
      });

      const refinedContent = response.choices[0]?.message?.content;
      res.json({ refinedContent });
    } catch (error) {
      console.error("Memo refine error:", error);
      res.status(500).json({ error: "Failed to refine memo" });
    }
  });

  app.get("/api/memos", async (_req, res) => {
    try {
      const { data, error } = await supabase
        .from('memos')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      const memos = (data || []).map((item: any) => ({
        id: item.id,
        createdAt: item.created_at,
        title: item.title,
        content: item.content,
        imageUrl: item.image_url,
        status: item.status || "pending",
      }));
      
      res.json(memos);
    } catch (error) {
      console.error("Error fetching memos:", error);
      res.status(500).json({ error: "Failed to fetch memos" });
    }
  });

  // Create memo
  app.post("/api/memos", async (req, res) => {
    try {
      const { title, content, imageUrl, status } = req.body;
      
      const { data, error } = await supabase.from('memos').insert([
        {
          title,
          content,
          image_url: imageUrl,
          status: status || "pending",
        }
      ]).select().single();

      if (error) throw error;

      const memo = {
        id: data.id,
        createdAt: data.created_at,
        title: data.title,
        content: data.content,
        imageUrl: data.image_url,
        status: data.status,
      };

      res.json(memo);
    } catch (error) {
      console.error("Error creating memo:", error);
      res.status(500).json({ error: "Failed to create memo" });
    }
  });

  // Update memo
  app.patch("/api/memos/:id", async (req, res) => {
    try {
      const id = req.params.id;
      const updateData: any = {};
      
      if (req.body.title !== undefined) updateData.title = req.body.title;
      if (req.body.content !== undefined) updateData.content = req.body.content;
      if (req.body.imageUrl !== undefined) updateData.image_url = req.body.imageUrl;
      if (req.body.status !== undefined) updateData.status = req.body.status;

      const { data, error } = await supabase
        .from('memos')
        .update(updateData)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Memo not found" });

      const memo = {
        id: data.id,
        createdAt: data.created_at,
        title: data.title,
        content: data.content,
        imageUrl: data.image_url,
        status: data.status,
      };

      res.json(memo);
    } catch (error) {
      console.error("Error updating memo:", error);
      res.status(500).json({ error: "Failed to update memo" });
    }
  });

  // Update memo status
  app.patch("/api/memos/:id/status", async (req, res) => {
    try {
      const id = req.params.id;
      const { status } = req.body;

      if (!status || !["pending", "done"].includes(status)) {
        return res.status(400).json({ error: "Invalid status" });
      }

      const { data, error } = await supabase
        .from('memos')
        .update({ status })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      if (!data) return res.status(404).json({ error: "Memo not found" });

      const memo = {
        id: data.id,
        createdAt: data.created_at,
        title: data.title,
        content: data.content,
        imageUrl: data.image_url,
        status: data.status,
      };

      res.json(memo);
    } catch (error) {
      console.error("Error updating memo status:", error);
      res.status(500).json({ error: "Failed to update memo status" });
    }
  });

  // Delete memo
  app.delete("/api/memos/:id", async (req, res) => {
    try {
      const id = req.params.id;
      
      const { error } = await supabase
        .from('memos')
        .delete()
        .eq('id', id);

      if (error) throw error;

      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting memo:", error);
      res.status(500).json({ error: "Failed to delete memo" });
    }
  });

  return httpServer;
}
