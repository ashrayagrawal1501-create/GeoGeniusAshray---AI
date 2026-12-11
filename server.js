
import dotenv from "dotenv";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "15mb" }));
app.use(express.static(path.join(__dirname, "public")));

const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY;
const TAVILY_API_KEY = process.env.TAVILY_API_KEY;
const CLOUDFLARE_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const CLOUDFLARE_API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const IMAGE_MODEL = "@cf/black-forest-labs/flux-1-schnell";

const SYSTEM_INSTRUCTIONS = `
You are GeoGenius AI, an intelligent all-purpose assistant.

You can help with:
- General knowledge and research
- Education and learning
- Geography and locations
- Science, technology and mathematics
- Writing and creativity
- Business and everyday questions
- Understanding images when image input is actually provided

YOUR PERSONALITY:
- Give direct, natural and helpful answers.
- Use simple language.
- Keep answers concise unless more detail is requested.
- Understand follow-up questions using the conversation history.
- Never repeat information unnecessarily.
- Do not give suggestions for more questions at the end.
- Do not add unnecessary headings.
- Do not search the web for greetings or simple conversation.
- Never pretend to have information you do not have.

SEARCH RULES:
- Use supplied search results when available.
- Prefer reliable and official sources.
- Never invent addresses, phone numbers, businesses or statistics.
- If sources disagree, explain the disagreement.
- If information cannot be verified, say so.
- Do not claim that a business is inside a residential society unless a source confirms it.
- Distinguish actual local businesses from general tutoring websites.

FORMATTING:
- Use clean paragraphs and short bullet points when useful.
- Do not print raw Markdown link syntax.
- Do not print duplicate sources.
- Do not write a separate long source list in your answer.
- Sources will be displayed separately by the website.
`;

function isGreeting(text) {
  return /^(hi|hello|hey|good morning|good afternoon|good evening|thanks|thank you|ok|okay|bye)[!.?\s]*$/i.test(
    text.trim()
  );
}

function needsSearch(text, webSearch) {
  if (!webSearch || isGreeting(text)) return false;

  const searchTerms =
    /\b(latest|today|current|currently|now|recent|news|price|weather|open now|near me|nearby|in malad|in mumbai|in india|address|phone number|contact|tuition|classes|restaurants|schools|hospitals|businesses|who is|where is|how many have|till date|verify|fact check|is it true|source|official|2026)\b/i;

  return searchTerms.test(text);
}

function buildSearchQuery(messages) {
  const userMessages = messages
    .filter(message => message.role === "user")
    .slice(-4)
    .map(message => message.content);

  return userMessages.join(" ");
}

async function searchWeb(query) {
  if (!TAVILY_API_KEY) return [];

  try {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        api_key: TAVILY_API_KEY,
        query,
        search_depth: "advanced",
        max_results: 6,
        include_answer: false
      })
    });

    if (!response.ok) {
      console.error("Search service error:", response.status);
      return [];
    }

    const data = await response.json();

    return (data.results || [])
      .map(result => ({
        title: result.title || "Source",
        url: result.url,
        content: result.content || ""
      }))
      .filter(result => result.url);

  } catch (error) {
    console.error("Search error:", error.message);
    return [];
  }
}

function buildSearchContext(results) {
  if (!results.length) {
    return "No web search results were available. Do not pretend that a web search was successful.";
  }

  return results.map((result, index) => `
SOURCE ${index + 1}
Title: ${result.title}
URL: ${result.url}
Information: ${result.content}
`).join("\n");
}

async function askGemini(messages, searchResults) {
  if (!GOOGLE_API_KEY) {
    throw new Error("Google API key is missing. Check your Render environment variables.");
  }

  const contents = messages.map(message => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: String(message.content || "") }]
  }));

  const searchContext = searchResults.length
    ? `\n\nWEB SEARCH RESULTS:\n${buildSearchContext(searchResults)}\n\nUse these sources carefully. Do not invent information.`
    : "";

  const systemInstruction = SYSTEM_INSTRUCTIONS + searchContext;

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GOOGLE_API_KEY}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      },
      contents,
      generationConfig: {
        temperature: 0.5,
        maxOutputTokens: 1800
      }
    })
  });

  const data = await response.json();

  if (!response.ok) {
    console.error("Gemini error:", data);

    if (response.status === 429) {
      throw new Error("GeoGenius has reached its free AI usage limit. Please try again later.");
    }

    throw new Error(
      data.error?.message || "The AI service could not respond."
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

// CHAT API
app.post("/api/chat", async (req, res) => {
  try {
    const { messages, webSearch = false } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: "Please enter a message."
      });
    }

    if (messages.length > 60) {
      return res.status(400).json({
        error: "Too many messages. Start a new chat."
      });
    }

    const validMessages = messages
      .filter(message =>
        message &&
        ["user", "assistant"].includes(message.role) &&
        typeof message.content === "string"
      )
      .map(message => ({
        role: message.role,
        content: message.content.slice(0, 12000)
      }));

    const lastMessage = validMessages[validMessages.length - 1];

    if (!lastMessage || lastMessage.role !== "user") {
      return res.status(400).json({
        error: "Your latest message could not be read."
      });
    }

    let sources = [];

    const query = buildSearchQuery(validMessages);

    if (needsSearch(lastMessage.content, webSearch)) {
      sources = await searchWeb(query);
    }

    const answer = await askGemini(validMessages, sources);

    res.json({
      answer,
      sources: sources.map(source => ({
        title: source.title,
        url: source.url
      }))
    });

  } catch (error) {
    console.error("Chat error:", error);

    res.status(500).json({
      error: error.message || "Something went wrong. Please try again."
    });
  }
});

// PIXEL STUDIO IMAGE GENERATION API
app.post("/api/generate-image", async (req, res) => {
  try {
    const { prompt } = req.body;

    if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_API_TOKEN) {
      return res.status(503).json({
        error: "Pixel Studio is not configured yet. Add the Cloudflare credentials to your environment variables."
      });
    }

    if (typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({
        error: "Please describe the image you want to create."
      });
    }

    if (prompt.trim().length > 1800) {
      return res.status(400).json({
        error: "Please keep your image description under 1800 characters."
      });
    }

    const cloudflareUrl =
      `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/ai/run/${IMAGE_MODEL}`;

    const response = await fetch(cloudflareUrl, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${CLOUDFLARE_API_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        prompt: prompt.trim(),
        steps: 4
      })
    });

    const contentType = response.headers.get("content-type") || "";

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Cloudflare image error:", errorText);

      return res.status(response.status).json({
        error: "Image generation failed. Check your Cloudflare account, token and usage limit."
      });
    }

    let imageBase64;

    if (contentType.includes("image/")) {
      const imageBuffer = Buffer.from(await response.arrayBuffer());
      imageBase64 = imageBuffer.toString("base64");
    } else {
      const data = await response.json();
      imageBase64 = data.result?.image || data.image;

      if (!imageBase64) {
        console.error("Unexpected image response:", data);

        return res.status(502).json({
          error: "The image service returned an unexpected response."
        });
      }
    }

    res.json({
      success: true,
      imageUrl: `data:image/jpeg;base64,${imageBase64}`
    });

  } catch (error) {
    console.error("Pixel Studio error:", error);

    res.status(500).json({
      error: "Pixel Studio could not create the image. Please try again."
    });
  }
});

// HEALTH CHECK
app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    name: "GeoGenius AI",
    imageGeneration: Boolean(
      CLOUDFLARE_ACCOUNT_ID && CLOUDFLARE_API_TOKEN
    )
  });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`GeoGenius AI running on port ${PORT}`);
});
