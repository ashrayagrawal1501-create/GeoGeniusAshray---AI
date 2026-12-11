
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

const gemini = apiKey ? new GoogleGenAI({ apiKey }) : null;

app.use(express.json({ limit: "100kb" }));
app.use(express.static("public"));

app.use("/api/chat", rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many questions. Please wait a moment." }
}));

const systemInstructions = `
You are GeoGenius AI, a general-purpose AI assistant.

You can answer questions about ANY subject, including:
Science, mathematics, geography, history, technology,
business, education, current affairs, travel and everyday life.

IMPORTANT RULES:

1. Answer the exact question directly.
2. Use simple, clear language.
3. Give detailed answers when necessary.
4. Understand follow-up questions using conversation history.
5. Never invent statistics, dates, facts or sources.
6. For current information, use supplied web search results.
7. Prefer official government sources for government statistics.
8. Compare dates and figures when sources disagree.
9. For local businesses, only mention businesses supported by search results.
10. Never invent addresses, phone numbers, ratings or opening hours.
11. Clearly say when information cannot be verified.
12. Do not restrict answers to geography or school topics.
13. Do not automatically ask unnecessary follow-up questions.
14. Never generate suggested questions or clickable question prompts.
15. Never end with phrases like "Would you like to know more?"
16. Do not include unrelated suggestions after answering.
17. Provide useful source links when search results are supplied.
18. Keep answers appropriate for students.

Finish after answering the question and providing relevant sources.
`;

function validateMessages(messages) {
  if (!Array.isArray(messages) ||
      messages.length === 0 ||
      messages.length > 60) {
    throw new Error("Please send a valid chat history.");
  }

  return messages.slice(-30).map((m) => {
    if (
      !m ||
      !["user", "assistant"].includes(m.role) ||
      typeof m.content !== "string"
    ) {
      throw new Error("Invalid message format.");
    }

    return {
      role: m.role,
      content: m.content.slice(0, 5000)
    };
  });
}

function latestUserIndex(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === "user") return i;
  }
  return -1;
}

function buildSearchQuery(messages) {
  const index = latestUserIndex(messages);
  const latest = messages[index]?.content?.trim() || "";

  const followUp =
    /^(and|also|what about|how many|how much|when|where|why|who|is it|does it|till date|so far)/i.test(latest) ||
    /\b(it|they|them|this|that|till date|so far)\b/i.test(latest);

  if (!followUp) return latest;

  const previous = messages
    .slice(0, index)
    .filter(m => m.role === "user")
    .slice(-3)
    .map(m => m.content);

  return `${previous.join("; ")}. Follow-up question: ${latest}`.slice(-1500);
}

function shouldSearchAutomatically(question) {
  return /\b(latest|today|current|currently|this week|this month|2026|2025|till date|so far|statistics|official data|news|near me|nearby|tuition|classes|coaching|restaurant|hospital|shop|business|address|phone number|opening hours|location)\b/i.test(question);
}

async function searchWeb(query) {
  if (!tavilyKey) {
    return {
      results: [],
      error: "Web search is not configured."
    };
  }

  const response = await fetch(
    "https://api.tavily.com/search",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        api_key: tavilyKey,
        query,
        search_depth: "advanced",
        topic: "general",
        max_results: 6,
        include_answer: false
      })
    }
  );

  if (!response.ok) {
    console.error("Search error:", await response.text());
    throw new Error("Web search failed.");
  }

  const data = await response.json();

  return {
    results: Array.isArray(data.results)
      ? data.results.slice(0, 6)
      : []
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

    const history = validateMessages(messages);
    const index = latestUserIndex(history);
    const question = history[index]?.content || "";

    const useSearch =
      webSearch === true ||
      shouldSearchAutomatically(question);

    let citations = [];
    let searchContext = "";

    if (useSearch) {
      const query = buildSearchQuery(history);
      const search = await searchWeb(query);

      if (search.error) {
        searchContext =
          "\nWeb search unavailable. Do not pretend to have searched or invent current facts.";
      } else if (search.results.length > 0) {
        searchContext =
          "\n\nWEB SEARCH RESULTS:\n" +
          search.results.map((r, i) => `
SOURCE ${i + 1}
Title: ${r.title || "Untitled"}
URL: ${r.url || ""}
Date: ${r.published_date || "Not provided"}
Information: ${(r.content || "").slice(0, 1800)}
`).join("\n");

        citations = search.results
          .filter(r =>
            typeof r.url === "string" &&
            /^https?:\/\//i.test(r.url)
          )
          .map(r => ({
            title: r.title || r.url,
            url: r.url
          }));
      } else {
        searchContext =
          "\nNo web results found. Do not invent current information.";
      }
    }

    const contents = history.map((m, i) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{
        text: m.content + (i === index ? searchContext : "")
      }]
    }));

    const result = await gemini.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: systemInstructions,
        maxOutputTokens: 1800,
        temperature: 0.3
      }
    });

    res.json({
      answer: result.text ||
        "I couldn't create an answer. Please try again.",
      citations: citations.slice(0, 6),
      searched: useSearch
    });

  } catch (err) {
    console.error("Chat error:", err);

    if (err.status === 429) {
      return res.status(429).json({
        error: "The AI usage limit has been reached. Please try again later."
      });
    }

    if (err.message === "Web search failed.") {
      return res.status(502).json({
        error: "Web search failed. Please try again."
      });
    }

    res.status(500).json({
      error: "Something went wrong. Please try again."
    });
  }
});

app.get("/api/config", (_req, res) => {
  res.json({
    passwordRequired: Boolean(accessPassword)
  });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`GeoGenius AI running on port ${port}`);
});
