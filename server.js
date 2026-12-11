
import "dotenv/config";
import express from "express";
import rateLimit from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";

const app = express();
const port = process.env.PORT || 3000;

const apiKey = process.env.GOOGLE_API_KEY;
const tavilyKey = process.env.TAVILY_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const accessPassword = process.env.ACCESS_PASSWORD || "";

app.use(express.json({ limit: "30kb" }));
app.use(express.static("public"));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many questions. Please wait a moment." }
});

app.use("/api/chat", limiter);

const gemini = apiKey ? new GoogleGenAI({ apiKey }) : null;

const systemInstructions = `
You are GeoGenius AI, a helpful general-purpose AI assistant.

Answer questions about ANY subject or topic.

Rules:
- Give simple, clear and accurate answers.
- Use everyday language.
- Give detailed answers when the question needs detail.
- Avoid unnecessary headings and hashtags.
- Do not show programming code unless asked.
- Answer questions beyond geography.
- Explain difficult words simply.
- Be honest when you don't know something.
- Do not use LaTeX or dollar signs for equations.
- Use normal symbols such as →, + and =.
- When web results are provided, use them for current information.
- Never invent statistics, locations or facts.
`;

app.post("/api/chat", async (req, res) => {
  try {
    if (!gemini) {
      return res.status(503).json({
        error: "The AI connection is not configured."
      });
    }

    const { messages, webSearch, password } = req.body || {};

    if (accessPassword && password !== accessPassword) {
      return res.status(401).json({
        error: "Incorrect classroom password."
      });
    }

    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 20) {
      return res.status(400).json({
        error: "Please send a valid chat message."
      });
    }

    const cleanMessages = messages.slice(-12).map((m) => {
      if (
        !m ||
        !["user", "assistant"].includes(m.role) ||
        typeof m.content !== "string"
      ) {
        throw new Error("Invalid message format.");
      }

      return {
        role: m.role,
        content: m.content.slice(0, 4000)
      };
    });

    let searchContext = "";
    let citations = [];

    if (webSearch) {
      if (!tavilyKey) {
        return res.status(503).json({
          error: "Web search is not configured."
        });
      }

      const latestQuestion = [...cleanMessages]
        .reverse()
        .find((m) => m.role === "user")?.content || "";

      const searchResponse = await fetch(
        "https://api.tavily.com/search",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            api_key: tavilyKey,
            query: latestQuestion,
            search_depth: "basic",
            max_results: 5
          })
        }
      );

      if (!searchResponse.ok) {
        const errorText = await searchResponse.text();
        console.error("Tavily error:", errorText);

        return res.status(502).json({
          error: "Web search failed. Please try again."
        });
      }

      const searchData = await searchResponse.json();
      const results = searchData.results || [];

      searchContext = "\n\nWEB SEARCH RESULTS:\n" +
        results.map((r) =>
          `Title: ${r.title}\nURL: ${r.url}\nInformation: ${r.content}`
        ).join("\n\n");

      citations = results.map((r) => ({
        title: r.title,
        url: r.url
      }));
    }

    const lastUserIndex = cleanMessages
      .map((m) => m.role)
      .lastIndexOf("user");

    const contents = cleanMessages.map((m, index) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{
        text: m.content +
          (index === lastUserIndex ? searchContext : "")
      }]
    }));

    const config = {
      systemInstruction: systemInstructions,
      maxOutputTokens: 1500
    };

    const response = await gemini.models.generateContent({
      model,
      contents,
      config
    });

    const answer = response.text ||
      "I couldn't create an answer. Please try again.";

    res.json({
      answer,
      citations: citations.slice(0, 8)
    });

  } catch (err) {
    console.error("Chat error:", err);

    if (err.status === 429) {
      return res.status(429).json({
        error: "The AI usage limit has been reached. Please try again later."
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
