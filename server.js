
require("dotenv").config();

const express = require("express");
const path = require("path");
const multer = require("multer");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public")));

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== "application/pdf") {
      return cb(new Error("Only PDF files are allowed."));
    }
    cb(null, true);
  }
});

const cleanText = (value, maxLength = 100) =>
  String(value || "").trim().slice(0, maxLength);

app.get("/api/health", (req, res) => {
  res.json({ status: "AskSpace is running" });
});

// UPLOAD NOTES TO SUPABASE
app.post("/api/notes/upload", upload.single("file"), async (req, res) => {
  try {
    const url = process.env.SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY;

    if (!url || !secret) {
      return res.status(500).json({
        error: "Supabase environment variables are missing."
      });
    }

    if (!req.file) {
      return res.status(400).json({ error: "Please select a PDF." });
    }

    const grade = cleanText(req.body.grade);
    const subject = cleanText(req.body.subject);

    if (!grade || !subject) {
      return res.status(400).json({
        error: "Please select a grade and subject."
      });
    }

    const safePart = value =>
      value.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 50);

    const originalName = req.file.originalname
      .replace(/\.pdf$/i, "")
      .slice(0, 100);

    const filename =
      `${crypto.randomUUID()}-${safePart(originalName)}.pdf`;

    const filePath =
      `${safePart(grade)}/${safePart(subject)}/${filename}`;

    const encodedPath = filePath
      .split("/")
      .map(encodeURIComponent)
      .join("/");

    const uploadResponse = await fetch(
      `${url}/storage/v1/object/notes/${encodedPath}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secret}`,
          apikey: secret,
          "Content-Type": "application/pdf",
          "x-upsert": "false"
        },
        body: req.file.buffer
      }
    );

    const result = await uploadResponse.json();

    if (!uploadResponse.ok) {
      console.error("Supabase upload error:", result);
      return res.status(500).json({
        error: result.message || "Could not upload the note."
      });
    }

    const publicUrl =
      `${url}/storage/v1/object/public/notes/${encodedPath}`;

    return res.json({
      success: true,
      message: "Note uploaded successfully!",
      name: req.file.originalname,
      grade,
      subject,
      url: publicUrl
    });

  } catch (error) {
    console.error("Upload error:", error);
    return res.status(500).json({
      error: error.message || "Note upload failed."
    });
  }
});

// AI CHAT, QUIZZES AND FLASHCARDS
app.post("/api/chat", async (req, res) => {
  try {
    const apiKey = process.env.GOOGLE_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "Google AI API key is missing."
      });
    }

    const rawMessages = req.body.messages;

    let messages;

    try {
      messages = typeof rawMessages === "string"
        ? JSON.parse(rawMessages || "[]")
        : Array.isArray(rawMessages)
          ? rawMessages
          : [];
    } catch {
      return res.status(400).json({
        error: "The message format is invalid."
      });
    }

    if (!messages.length) {
      return res.status(400).json({
        error: "Please enter a question."
      });
    }

    const grade = cleanText(req.body.grade, 30);
    const board = cleanText(req.body.board, 80);
    const subject = cleanText(req.body.subject, 80);
    const learningMode = cleanText(req.body.learningMode, 60);

    const contents = messages
      .filter(message =>
        message &&
        ["user", "assistant", "model"].includes(message.role)
      )
      .map(message => ({
        role: message.role === "assistant" ? "model" : message.role,
        parts: [{
          text: String(message.content || "").slice(0, 12000)
        }]
      }))
      .filter(message => message.parts[0].text.trim());

    if (!contents.length) {
      return res.status(400).json({
        error: "Please enter a valid question."
      });
    }

    const studentContext = [
      grade ? `Student grade: ${grade}.` : "",
      board ? `School board: ${board}.` : "",
      subject ? `Subject: ${subject}.` : "",
      learningMode ? `Learning activity: ${learningMode}.` : ""
    ].filter(Boolean).join("\n");

    const systemPrompt = `You are AskSpace, a helpful learning assistant for school students.

${studentContext ? `STUDENT CONTEXT:\n${studentContext}\n` : ""}

IMPORTANT LEARNING RULES:
- Match explanations to the student's grade and knowledge level.
- When a school board is provided, use its terminology and curriculum approach where you can.
- Do not claim that a question or topic is officially in a board syllabus unless you can verify it.
- Explain concepts clearly using simple language, headings and examples when useful.
- For mathematics, show steps and check calculations.
- For science and geography, explain facts carefully.
- If you are unsure, say so instead of inventing information.
- Keep answers focused and avoid unnecessary long explanations.
- Never pretend to have read uploaded notes or files unless their actual content is provided.
- Do not invent school information, dates, fees or facts.
- For dangerous topics, give safe, educational explanations only.
- For quizzes, make questions suitable for the student's grade and selected board.
- For flashcards, keep each question and answer short, clear and accurate.`;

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
            parts: [{ text: systemPrompt }]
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

// HANDLE UPLOAD ERRORS
app.use((err, req, res, next) => {
  console.error("Request error:", err);
  res.status(400).json({
    error: err.message || "Upload error."
  });
});

app.listen(PORT, () => {
  console.log(`AskSpace running on port ${PORT}`);
});
