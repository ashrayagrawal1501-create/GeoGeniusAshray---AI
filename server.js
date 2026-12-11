import "dotenv/config";
import express from "express";
import rateLimit from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";

const app = express();
const port = process.env.PORT || 3000;
const apiKey = process.env.GOOGLE_API_KEY;
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const accessPassword = process.env.ACCESS_PASSWORD || "";

app.use(express.json({ limit: "30kb" }));
app.use(express.static("public"));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many questions in a short time. Please wait a moment." }
});
app.use("/api/chat", limiter);

if (!apiKey) {
  console.warn("GOOGLE_API_KEY is not set. Add it to your .env file.");
}
const gemini = apiKey ? new GoogleGenAI({ apiKey }) : null;

const chapterNotes = `
CLASSROOM REFERENCE: INDUSTRIAL LOCATION (Grade 8)
Industries are not located randomly. Their locations are influenced by:
1. Raw materials: Industries using heavy or bulky materials may locate near their source to reduce transport costs and keep a steady supply. Example: a steel plant near iron ore and coal.
2. Labour: industries need workers, skilled or unskilled. Places with enough suitably skilled and affordable workers may attract industries.
3. Transport: roads, railways, ports and airports move raw materials and finished products. Easy transport access is useful.
4. Market: industries may locate near large markets or places with high demand to reduce distribution costs and deliver faster.
5. Government policies: tax benefits, subsidies, infrastructure support, special economic zones and industrial parks can attract industries.
6. Power and energy: factories need reliable electricity, fuel or other energy sources, including renewable energy.
These factors work together. A technology company may prefer skilled workers and advanced infrastructure; a manufacturing plant may prefer access to raw materials and transport.
DEVELOPED AND DEVELOPING COUNTRIES
Countries are often compared using industrialisation, income and quality of life.
Developed countries generally have advanced industries, stronger economies, higher living standards, a well-developed tertiary sector, efficient technology and infrastructure, and high literacy.
Developing countries are still working towards higher industrialisation and development. Some rely more on primary industries such as agriculture and may face challenges including poverty, unemployment and limited infrastructure.
Developed countries tend to have a larger share of secondary and tertiary industries; developing countries may depend more on primary industries. This can affect income, jobs and quality of life. Global economic inequality remains.
`;

const systemInstructions = `
You are GeoGenius AI, a friendly and accurate classroom learning assistant for middle-school students.
Use clear, age-appropriate language suitable for Grade 8. Explain ideas simply, give a short example, and use headings or bullets when helpful.
The main classroom topic is Industrial Location and Developed vs Developing Countries. Use the reference notes below when relevant, but you may also answer general school questions.
When web search is enabled, use it for current facts or when the student asks to search the web. Cite sources using the citations returned by the platform; never invent sources.
If unsure, say so and suggest how to verify. Do not pretend every answer comes from the chapter.
Do not ask students for personal information. Keep answers respectful and educational.
REFERENCE NOTES:
${chapterNotes}
`;

app.post("/api/chat", async (req, res) => {
  try {
    if (!gemini) return res.status(503).json({ error: "The AI connection is not configured yet. Ask the site owner or teacher to finish setup." });

    const { messages, webSearch, password } = req.body || {};
    if (accessPassword && password !== accessPassword) {
      return res.status(401).json({ error: "Incorrect classroom password." });
    }
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 20) {
      return res.status(400).json({ error: "Please send a valid chat message." });
    }

    const cleanMessages = messages.slice(-12).map((m) => {
      if (!m || !["user", "assistant"].includes(m.role) || typeof m.content !== "string") {
        throw new Error("Invalid message format.");
      }
      return { role: m.role, content: m.content.slice(0, 4000) };
    });

    const contents = cleanMessages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }]
    }));
    const config = { systemInstruction: systemInstructions, maxOutputTokens: 900 };
    if (webSearch) config.tools = [{ googleSearch: {} }];

    const response = await gemini.models.generateContent({ model, contents, config });
    const answer = response.text || "I couldn't create an answer. Please try asking in a different way.";
    const citations = [];
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    for (const chunk of chunks) {
      const web = chunk.web;
      if (web?.uri) citations.push({ title: web.title || web.uri, url: web.uri });
    }
    res.json({ answer, citations: citations.slice(0, 8) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Something went wrong while answering. Please try again." });
  }
});

app.get("/api/config", (_req, res) => {
  res.json({ passwordRequired: Boolean(accessPassword) });
});

app.listen(port, () => console.log(`GeoGenius AI running at http://localhost:${port}`));
