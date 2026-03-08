import { OpenAI } from "openai";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

const USD_TO_KRW = 1400;

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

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
        {
          role: "user",
          content: [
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

    const cleanContent = content.replace(/```json\n?|\n?```/g, "").trim();
    const result = JSON.parse(cleanContent);

    return res.json({
      success: true,
      result,
    });
  } catch (error: any) {
    console.error("Vercel Serverless Agent API error:", error);
    return res.status(500).json({
      error: "Failed to process request",
      message: error.message
    });
  }
}
