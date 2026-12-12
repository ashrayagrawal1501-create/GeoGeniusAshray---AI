
require("dotenv").config();

const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "20mb" }));
app.use(express.static(path.join(__dirname, "public")));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 }
});

const GEMINI_API_KEY = process.env.GOOGLE_API_KEY;
const TAVILY_API_KEY = process.env.TAVILY_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

const SYSTEM_INSTRUCTIONS = `
You are AskSpace AI, a helpful universal AI assistant.

Your job is to answer questions about any general topic, including:
education, science, technology, history, geography, travel,
maps, locations, transport, businesses, research and everyday life.

RULES:
1. Answer the user's actual question directly.
2. Use clear, natural and helpful language.
3. Keep simple questions concise.
4. Explain difficult topics with examples when useful.
5. Use the supplied web search results when available.
6. Never invent facts, locations, prices, opening hours or sources.
7. If information is uncertain, clearly say so.
8. Distinguish verified facts from estimates.
9. Do not claim to have opened a map or website unless you actually have.
10. If sources disagree, explain the disagreement.
11. Do not invent citations or URLs.
12. Be respectful and helpful.
`;

async function searchWeb(query) {
  if (!TAVILY_API_KEY) return [];

  try {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: TAVILY_API_KEY,
        query,
        search_depth: "advanced",
        max_results: 6,
        include_answer: false
      })
    });

    if (!response.ok) {
      throw new Error("Web search request failed");
    }

    const data = await response.json();

    return (data.results || []).map(result => ({
      title: result.title || "Source",
      url: result.url,
      content: result.content || ""
    }));
  } catch (error) {
    console.error("Search error:", error.message);
    return [];
  }
}

async function askGemini(messages, sources, file) {
  if (!GEMINI_API_KEY) {
    throw new Error("AI API key is missing. Check your Render environment variables.");
  }

  const contents = messages.map(message => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: String(message.content || "") }]
  }));

  const lastMessage = contents[contents.length - 1];

  if (sources.length) {
    const sourceContext = sources.map((source, index) =>
      `Source ${index + 1}: ${source.title}\nURL: ${source.url}\nInformation: ${source.content}`
    ).join("\n\n");

    lastMessage.parts[0].text +=
      "\n\nWEB SEARCH RESULTS:\n" + sourceContext +
      "\nUse these results carefully. Do not invent facts or citations.";
  }

  if (file) {
    const mimeType = file.mimetype;

    if (mimeType.startsWith("image/") || mimeType === "application/pdf") {
      lastMessage.parts.push({
        inline_data: {
          mime_type: mimeType,
          data: file.buffer.toString("base64")
        }
      });
    } else if (mimeType === "text/plain") {
      lastMessage.parts[0].text +=
        "\n\nUPLOADED TEXT FILE:\n" + file.buffer.toString("utf8");
    } else {
      throw new Error("Currently supported uploads are images, PDFs and TXT files.");
    }
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_INSTRUCTIONS }]
        },
        contents,
        generationConfig: {
          temperature: 0.6,
          maxOutputTokens: 4096
        }
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error("Gemini error:", data);
    throw new Error(
      data.error?.message || "The AI service could not generate an answer."
    );
  }

  const answer = data.candidates?.[0]?.content?.parts
    ?.map(part => part.text || "")
    .join("")
    .trim();

  if (!answer) {
    throw new Error("The AI returned an empty answer. Please try again.");
  }

  return answer;
}

app.post("/api/chat", upload.single("file"), async (req, res) => {
  try {
    const messages = JSON.parse(req.body.messages || "[]");
    const webSearch = req.body.webSearch === "true";

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Please enter a message." });
    }

    const validMessages = messages
      .filter(message =>
        ["user", "assistant"].includes(message.role) &&
        typeof message.content === "string"
      )
      .slice(-20);

    if (!validMessages.length) {
      return res.status(400).json({ error: "Invalid conversation." });
    }

    const latestQuestion = validMessages
      .filter(message => message.role === "user")
      .at(-1)?.content || "";

    let sources = [];

    if (webSearch && latestQuestion) {
      sources = await searchWeb(latestQuestion);
    }

    const answer = await askGemini(
      validMessages,
      sources,
      req.file
    );

    res.json({ answer, sources });

  } catch (error) {
    console.error("Chat error:", error);

    res.status(500).json({
      error: error.message || "Something went wrong."
    });
  }
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    name: "AskSpace AI"
  });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`AskSpace AI running on port ${PORT}`);
});
