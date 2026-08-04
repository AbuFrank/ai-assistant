import {
  Conversation,
  Message,
  getActiveMessages,
  markSummarized,
  setSummary,
} from "./db";

const OLLAMA_URL = process.env.OLLAMA_URL || "http://ollama_assistant:11434";
const CONTEXT_CHAR_BUDGET = Number(process.env.CONTEXT_CHAR_BUDGET || 393216);
const KEEP_RECENT_MESSAGES = Number(process.env.KEEP_RECENT_MESSAGES || 8);

// Rough chars-per-token estimate for English text, and the fraction of a
// conversation's num_ctx we'll actually let history fill — the rest is
// headroom for the model's response plus prompt/template overhead.
const CHARS_PER_TOKEN = 4;
const CONTEXT_SAFETY_FRACTION = 0.75;

const SUMMARY_INSTRUCTION =
  "You maintain a running memory summary for an ongoing roleplay/creative-writing conversation. " +
  "Fold the new turns into the existing summary, preserving established names, facts, relationships, " +
  "and plot state. Be concise. Respond with only the updated summary text, no preamble.";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export class UpstreamError extends Error {}

export async function callOllamaChat(
  model: string,
  messages: ChatMessage[],
  numCtx: number
): Promise<string> {
  const response = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      options: { temperature: 0.9, top_p: 0.9, num_ctx: numCtx },
    }),
  });

  if (!response.ok) {
    throw new UpstreamError(await response.text());
  }

  const data = await response.json();
  return data.message?.content ?? "";
}

function systemMessageFor(conversation: Conversation, summary: string): ChatMessage {
  const content = summary
    ? `${conversation.system_prompt}\n\n## Memory so far\n${summary}`
    : conversation.system_prompt;
  return { role: "system", content };
}

function toChatMessage(message: Message): ChatMessage {
  return { role: message.role, content: message.content };
}

async function summarizeOldMessages(conversation: Conversation, toSummarize: Message[]): Promise<string> {
  const transcript = toSummarize
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n\n");

  const prompt = `Existing memory summary:\n${conversation.summary || "(none yet)"}\n\nNew conversation turns to fold in:\n${transcript}\n\nRespond with only the updated memory summary.`;

  const updated = await callOllamaChat(
    conversation.model,
    [
      { role: "system", content: SUMMARY_INSTRUCTION },
      { role: "user", content: prompt },
    ],
    conversation.num_ctx
  );

  return updated.trim();
}

export async function buildContext(
  conversation: Conversation,
  newUserText: string
): Promise<{ messages: ChatMessage[]; summarizedThisTurn: boolean }> {
  let active = getActiveMessages(conversation.id);
  let summary = conversation.summary;

  const estimatedChars =
    conversation.system_prompt.length +
    summary.length +
    active.reduce((sum, m) => sum + m.content.length, 0) +
    newUserText.length;

  const excessCount = active.length - KEEP_RECENT_MESSAGES;
  let summarizedThisTurn = false;

  // Never let the budget assume more room than this conversation's actual
  // num_ctx provides — otherwise a conversation with a small num_ctx would
  // keep accumulating history well past what Ollama can actually see,
  // and older turns would get silently dropped instead of summarized.
  const effectiveBudget = Math.min(
    CONTEXT_CHAR_BUDGET,
    conversation.num_ctx * CHARS_PER_TOKEN * CONTEXT_SAFETY_FRACTION
  );

  if (estimatedChars > effectiveBudget && excessCount > 0) {
    const toSummarize = active.slice(0, excessCount);
    const toKeep = active.slice(excessCount);

    summary = await summarizeOldMessages(conversation, toSummarize);
    setSummary(conversation.id, summary);
    markSummarized(toSummarize.map((m) => m.id));

    active = toKeep;
    summarizedThisTurn = true;
  }

  const messages: ChatMessage[] = [
    systemMessageFor(conversation, summary),
    ...active.map(toChatMessage),
    { role: "user", content: newUserText },
  ];

  return { messages, summarizedThisTurn };
}
