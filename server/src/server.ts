import { NextFunction, Request, Response } from "express";

require('dotenv/config');

const cors = require('cors');
const express = require("express");
const path = require("path");

import * as db from "./db";
import { buildContext, callOllamaChat, UpstreamError } from "./memory";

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
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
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
  console.warn('No default MODEL/SYSTEM_PROMPT set in .env — each conversation must set its own before sending messages.');
}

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

function serializeConversation(conversation: db.Conversation) {
  return {
    id: conversation.id,
    name: conversation.name,
    model: conversation.model,
    systemPrompt: conversation.system_prompt,
    summary: conversation.summary,
    createdAt: conversation.created_at,
    updatedAt: conversation.updated_at,
  };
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

// List conversations (summary view, most recently updated first)
app.get("/conversations", (_req: Request, res: Response) => {
  res.json({ conversations: db.listConversations() });
});

// Create a conversation, defaulting to the .env model/system prompt
app.post("/conversations", (req: Request, res: Response) => {
  try {
    const { name, model, systemPrompt } = req.body ?? {};

    const conversation = db.createConversation(
      typeof name === "string" && name.trim() ? name.trim() : "New Conversation",
      typeof model === "string" && model.trim() ? model.trim() : (CHOSEN_MODEL || ""),
      typeof systemPrompt === "string" && systemPrompt.trim() ? systemPrompt : (SYSTEM_PROMPT || "")
    );

    res.status(201).json({ ...serializeConversation(conversation), messages: [] });
  } catch (error) {
    console.error('Create conversation error:', error);
    res.status(500).json({ error: "Server error", detail: String(error) });
  }
});

// Full conversation detail, including summarized (folded-into-memory) messages
app.get("/conversations/:id", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const conversation = db.getConversation(id);

  if (!conversation) {
    return res.status(404).json({ error: "Conversation not found" });
  }

  res.json({
    ...serializeConversation(conversation),
    messages: db.getAllMessages(id),
  });
});

// Rename / change model / change system prompt
app.patch("/conversations/:id", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const { name, model, systemPrompt } = req.body ?? {};

  const existing = db.getConversation(id);
  if (!existing) {
    return res.status(404).json({ error: "Conversation not found" });
  }

  db.updateConversation(id, { name, model, systemPrompt });

  // A changed system prompt starts a fresh context: old turns and the memory
  // summary were shaped by the old persona and would otherwise anchor the
  // model against the new one.
  if (typeof systemPrompt === "string" && systemPrompt !== existing.system_prompt) {
    db.resetConversationContext(id);
  }

  res.json(serializeConversation(db.getConversation(id)!));
});

app.delete("/conversations/:id", (req: Request, res: Response) => {
  const id = Number(req.params.id);

  if (!db.getConversation(id)) {
    return res.status(404).json({ error: "Conversation not found" });
  }

  db.deleteConversation(id);
  res.json({ success: true });
});

// Send a message: persists it, assembles history + memory summary, calls the model
app.post("/conversations/:id/messages", async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { text, model } = req.body ?? {};

    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "Missing text" });
    }

    const conversation = db.getConversation(id);
    if (!conversation) {
      return res.status(404).json({ error: "Conversation not found" });
    }

    const chosenModel = (typeof model === "string" && model.trim()) || conversation.model;

    if (!chosenModel || !conversation.system_prompt.trim()) {
      return res.status(400).json({
        error: "MISSING_CONFIG",
        detail: "Set a model and system prompt for this conversation before sending messages.",
      });
    }

    if (chosenModel !== conversation.model) {
      db.updateConversation(id, { model: chosenModel });
    }

    db.addMessage(id, "user", text);

    const { messages, summarizedThisTurn } = await buildContext(
      { ...conversation, model: chosenModel },
      text
    );

    console.log('Chosen model ==> ', chosenModel);

    const content = await callOllamaChat(chosenModel, messages);
    db.addMessage(id, "assistant", content);

    return res.json({ content, model: chosenModel, summarized: summarizedThisTurn });
  } catch (error) {
    if (error instanceof UpstreamError) {
      console.error('Message endpoint upstream error:', error.message);
      return res.status(502).json({ error: "Upstream error", detail: error.message });
    }

    console.error('Message endpoint error:', error);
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
