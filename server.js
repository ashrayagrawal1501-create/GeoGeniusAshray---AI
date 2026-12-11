
import "dotenv/config";
import express from "express";
import rateLimit from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";

const app = express();
const port = process.env.PORT || 3000;
const apiKey = process.env.GOOGLE_API_KEY;
const tavilyKey = process.env.TAVILY_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const accessPassword = process.env.ACCESS_PASSWORD || "";

app.use(express.json({ limit: "50kb" }));
app.use(express.static("public"));

app.use("/api/chat", rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many questions. Please wait a moment." }
}));

const gemini = apiKey ? new GoogleGenAI({ apiKey }) : null;

const systemInstructions = `
You are GeoGenius AI, a helpful general-purpose assistant for students.

Answer questions about ANY topic, not only geography.
Use clear, age-appropriate language.
Understand follow-up questions using conversation history.
Never invent statistics, business names, addresses, phone numbers, ratings, dates or sources.
For government statistics, prefer official government sources.
If sources disagree, explain the disagreement and dates.
If no reliable figure is available, say so clearly.
For local searches, recommend only businesses actually found in search results.
Do not claim to have searched if no search results were supplied.
Clearly distinguish confirmed facts from estimates.
Keep answers direct and useful.
Do not use LaTeX.
`;

function cleanHistory(messages) {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 40) {
    throw new Error("Please send a valid chat message.");
  }

  return messages.slice(-30).map((m) => {
    if (!m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string") {
      throw new Error("Invalid message format.");
    }

    return {
      role: m.role,
      content: m.content.slice(0, 4000)
    };
  });
}

function makeSearchQuery(history) {
  const lastUserIndex = history.map(m => m.role).lastIndexOf("user");
  const question = history[lastUserIndex]?.content?.trim() || "";

  const followUp =
    /^(and |also |what about|how many|how much|when|where|why|who|is it|does it|till date|so far|what is its|what are its|can you tell)/i.test(question)
    || /\b(it|they|them|this|that|those|these|till date|so far)\b/i.test(question);

  if (!followUp) return question;

  const prior = history.slice(0, lastUserIndex).slice(-4)
    .map(m => `${m.role}: ${m.content}`)
    .join("\n");

  return `${prior}\nLatest question: ${question}`.slice(-1800);
}

async function searchWeb(query) {
  if (!tavilyKey) {
    throw new Error("Web search is not configured. Check TAVILY_API_KEY in Render.");
  }

  const response = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: tavilyKey,
      query,
      search_depth: "advanced",
      topic: "general",
      max_results: 6,
      include_answer: false
    })
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error("Tavily error:", detail);
    throw new Error("Web search failed. Please try again.");
  }

  const data = await response.json();
  const results = (data.results || []).slice(0, 6);

  return {
    context: results.map((r, i) =>
      `SOURCE ${i + 1}
Title: ${r.title || "Untitled"}
URL: ${r.url}
Content: ${(r.content || "").slice(0, 1800)}
Published date: ${r.published_date || "Not provided"}`
    ).join("\n\n"),

    citations: results.map(r => ({
      title: r.title || r.url,
      url: r.url
    }))
  };
}

app.post("/api/chat", async (req, res) => {
  try {
    if (!gemini) {
      return res.status(503).json({
        error: "AI is not configured. Check GOOGLE_API_KEY in Render."
      });
    }

    const { messages, webSearch, password } = req.body || {};

    if (accessPassword && password !== accessPassword) {
      return res.status(401).json({
        error: "Incorrect classroom password."
      });
    }

    const history = cleanHistory(messages);
    const latestIndex = history.map(m => m.role).lastIndexOf("user");

    let searchContext = "";
    let citations = [];

    if (webSearch === true) {
      const query = makeSearchQuery(history);
      const search = await searchWeb(query);

      searchContext = search.context
        ? `\n\nWEB SEARCH RESULTS:\n${search.context}`
        : "\n\nWEB SEARCH RETURNED NO RESULTS. Do not guess current facts.";

      citations = search.citations;
    }

    const contents = history.map((m, index) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{
        text: m.content + (index === latestIndex ? searchContext : "")
      }]
    }));

    const response = await gemini.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: systemInstructions,
        maxOutputTokens: 1600,
        temperature: 0.3
      }
    });

    res.json({
      answer: response.text || "I couldn't create an answer. Please try again.",
      citations: citations.slice(0, 6)
    });

  } catch (err) {
    console.error("Chat error:", err);

    if (err.message?.includes("Web search")) {
      return res.status(502).json({ error: err.message });
    }

    if (err.status === 429) {
      return res.status(429).json({
        error: "The AI usage limit has been reached. Please try again later."
      });
    }

    if (
      err.message === "Please send a valid chat message." ||
      err.message === "Invalid message format."
    ) {
      return res.status(400).json({ error: err.message });
    }

    res.status(500).json({
      error: "Something went wrong. Please try again."
    });
  }
});

app.get("/api/config", (_req, res) => {
  res.json({ passwordRequired: Boolean(accessPassword) });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`GeoGenius AI running on port ${port}`);
});
