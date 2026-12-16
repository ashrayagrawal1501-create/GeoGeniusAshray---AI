
require("dotenv").config();

const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public")));

const GEMINI_MODEL = "gemini-3.5-flash-lite";

app.get("/api/health", (req, res) => {
  res.json({ status: "AskSpace is running" });
});

app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = process.env.GOOGLE_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "Google AI API key is missing. Check Render environment variables."
      });
    }

    const rawMessages = req.body.messages;

    const messages =
      typeof rawMessages === "string"
        ? JSON.parse(rawMessages || "[]")
        : Array.isArray(rawMessages)
          ? rawMessages
          : [];

    if (!messages.length) {
      return res.status(400).json({
        error: "Please enter a question."
      });
    }

    const contents = messages
      .filter(message =>
        ["user", "assistant", "model"].includes(message.role)
      )
      .map(message => ({
        role: message.role === "assistant" ? "model" : message.role,
        parts: [{
          text: String(message.content || "").slice(0, 12000)
        }]
      }));

    if (!contents.length) {
      return res.status(400).json({
        error: "Please enter a valid question."
      });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: `You are AskSpace, a helpful learning assistant for school students.

Explain concepts clearly and accurately at the student's grade level.
Use simple language, headings and examples when useful.
For maths, show the steps and check calculations.
For science and geography, explain facts carefully.
If you are unsure, say so instead of inventing information.
Keep answers focused and avoid unnecessary long explanations.
Never pretend to have read uploaded notes or files unless their content is provided.
Do not invent school information, dates, fees or facts.
For dangerous topics, give safe, educational explanations only.`
            }]
          },
          contents,
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 2048
          }
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", data);

      return res.status(response.status).json({
        error: data.error?.message || "The AI service could not answer."
      });
    }

    const answer = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!answer) {
      return res.status(502).json({
        error: "The AI returned an empty response. Please try again."
      });
    }

    return res.json({ answer });

  } catch (error) {
    console.error("Chat error:", error);

    return res.status(500).json({
      error: "Something went wrong while generating your answer."
    });
  }
});

app.listen(PORT, () => {
  console.log(`AskSpace running on port ${PORT}`);
});
