import { NextFunction, Request, Response } from "express";

require('dotenv/config');

const cors = require('cors');
const express = require("express");
const path = require("path");

const app = express();

// testing cors
// app.use((req: Request, res: Response, next: NextFunction) => {
//   console.log('Request received:', req.method, req.url);
//   console.log('Origin header:', req.headers.origin);
//   next();
// });

const corsOptions = {
  origin: ['http://localhost:5173'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));

// Security headers
const CSP = [
  "default-src 'self'",
  "connect-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "style-src 'self'",
  "script-src 'self'",
  "frame-ancestors 'none'"
].join("; ");

app.disable("x-powered-by");
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader("Content-Security-Policy", CSP);
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Permissions-Policy", "microphone=(self), geolocation=(), camera=(), clipboard-read=()");
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});

app.use(express.json({ limit: "1mb" }));
app.use("/", express.static(path.join(__dirname, "../public")));

const PORT = Number(process.env.PORT || 3031);
const OLLAMA_URL =
  process.env.OLLAMA_URL || "http://ollama_assistant:11434";
const CHOSEN_MODEL = process.env.MODEL;
const SYSTEM_PROMPT = process.env.SYSTEM_PROMPT;

if (!CHOSEN_MODEL || !SYSTEM_PROMPT) {
  throw new Error('Must include CHOSEN_MODEL and SYSTEM_PROMPT in .env')
}
let currentSystemPrompt = SYSTEM_PROMPT;

console.log('Starting assistant server...');
console.log('PORT:', PORT);
console.log('OLLAMA_URL:', OLLAMA_URL);
console.log('MODEL:', CHOSEN_MODEL);
console.log('SYSTEM_PROMPT length:', SYSTEM_PROMPT?.length);

// Type definitions
interface ChatChoice {
  message?: {
    content?: string;
  };
}

interface OpenAIChatResp {
  choices?: ChatChoice[];
}

interface OllamaNativeResp {
  message?: {
    content?: string;
  };
}

interface OllamaTagsResponse {
  models?: {
    name?: string;
  };
}

interface OllamaModel {
  name?: string;
}

app.get("/health", (_req: Request, res: Response) => res.json({ ok: true, model: CHOSEN_MODEL }));

// Models endpoint
app.get("/models", async (_req: Request, res: Response) => {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`);

    if (!response.ok) {
      return res.status(502).json({
        error: "Upstream error",
        detail: await response.text()
      });
    }

    const data = await response.json();
    const modelsData = (data.models || []) as OllamaModel[];
    const names = (modelsData || [])
      .map(model => model.name)
      .filter(Boolean);

    res.json({ models: names });
  } catch (error) {
    console.error('Models endpoint error:', error);
    res.status(500).json({
      error: "Server error",
      detail: String(error)
    });
  }
});

// update system prompt from frontend
app.post("/system-prompt", async (req: Request, res: Response) => {
  try {
    const { prompt } = req.body ?? {};

    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({ error: "Missing or invalid prompt" });
    }

    currentSystemPrompt = prompt;
    console.log('System prompt updated:', currentSystemPrompt?.length);

    res.json({ success: true, message: "System prompt updated successfully" });
  } catch (error) {
    console.error('System prompt update error:', error);
    res.status(500).json({
      error: "Server error",
      detail: String(error)
    });
  }
});

// Get initial system prompt
app.get("/system-prompt", (_req: Request, res: Response) => {
  res.json({ prompt: currentSystemPrompt });
});

app.post("/chat", async (req: Request, res: Response) => {
  try {
    const { text, model } = req.body ?? {};

    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "Missing text" });
    }

    const chosenModel = model?.trim() || CHOSEN_MODEL;
    const system = currentSystemPrompt || SYSTEM_PROMPT;
    const messages = [
      { role: "system", content: system },
      { role: "user", content: text }
    ];

    console.log('Chosen model ==> ', chosenModel)

    // Direct native Ollama API call
    const response = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: chosenModel,
        messages: messages,
        stream: false,
        options: { temperature: 0.9, top_p: 0.9 }
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      return res.status(502).json({
        error: "Upstream error",
        detail: errorText
      });
    }

    const data = await response.json();
    const content = data.message?.content ?? "";
    return res.json({ content, model: chosenModel });
  } catch (error) {
    console.error('Chat endpoint error:', error);
    return res.status(500).json({
      error: "Server error",
      detail: String(error)
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Ollama URL: ${OLLAMA_URL}`);
  console.log(`Assistant listening on 0.0.0.0:${PORT}`);
});
