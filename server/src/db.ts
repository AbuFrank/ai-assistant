import fs from "fs";
import path from "path";
import Database from "better-sqlite3";

const DATA_DIR = path.join(__dirname, "../data");
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, "assistant.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// Default num_ctx (in tokens) for conversations that don't set their own.
// Baked into the column default so it also applies to existing rows migrated below.
const DEFAULT_NUM_CTX = Number(process.env.DEFAULT_NUM_CTX || 32768);

db.exec(`
  CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    model TEXT NOT NULL,
    system_prompt TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    num_ctx INTEGER NOT NULL DEFAULT ${DEFAULT_NUM_CTX},
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user','assistant')),
    content TEXT NOT NULL,
    summarized INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id);
`);

// Migrate DBs created before num_ctx existed (CREATE TABLE IF NOT EXISTS above
// won't add it to an already-existing conversations table).
const conversationColumns = db.prepare(`PRAGMA table_info(conversations)`).all() as { name: string }[];
if (!conversationColumns.some((c) => c.name === "num_ctx")) {
  db.exec(`ALTER TABLE conversations ADD COLUMN num_ctx INTEGER NOT NULL DEFAULT ${DEFAULT_NUM_CTX}`);
}

export interface Conversation {
  id: number;
  name: string;
  model: string;
  system_prompt: string;
  summary: string;
  num_ctx: number;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: number;
  conversation_id: number;
  role: "user" | "assistant";
  content: string;
  summarized: number;
  created_at: string;
}

const stmts = {
  listConversations: db.prepare(
    `SELECT id, name, model, updated_at, created_at FROM conversations ORDER BY updated_at DESC`
  ),
  getConversation: db.prepare(`SELECT * FROM conversations WHERE id = ?`),
  insertConversation: db.prepare(
    `INSERT INTO conversations (name, model, system_prompt, num_ctx) VALUES (@name, @model, @systemPrompt, @numCtx)`
  ),
  deleteConversation: db.prepare(`DELETE FROM conversations WHERE id = ?`),
  touchConversation: db.prepare(
    `UPDATE conversations SET updated_at = datetime('now') WHERE id = ?`
  ),
  setSummary: db.prepare(
    `UPDATE conversations SET summary = ?, updated_at = datetime('now') WHERE id = ?`
  ),
  getAllMessages: db.prepare(
    `SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC`
  ),
  getActiveMessages: db.prepare(
    `SELECT * FROM messages WHERE conversation_id = ? AND summarized = 0 ORDER BY id ASC`
  ),
  insertMessage: db.prepare(
    `INSERT INTO messages (conversation_id, role, content) VALUES (@conversationId, @role, @content)`
  ),
  resetActiveMessages: db.prepare(
    `UPDATE messages SET summarized = 1 WHERE conversation_id = ? AND summarized = 0`
  ),
};

export function listConversations(): Omit<Conversation, "system_prompt" | "summary">[] {
  return stmts.listConversations.all() as Omit<Conversation, "system_prompt" | "summary">[];
}

export function getConversation(id: number): Conversation | undefined {
  return stmts.getConversation.get(id) as Conversation | undefined;
}

export function createConversation(
  name: string,
  model: string,
  systemPrompt: string,
  numCtx: number = DEFAULT_NUM_CTX
): Conversation {
  const info = stmts.insertConversation.run({ name, model, systemPrompt, numCtx });
  return getConversation(Number(info.lastInsertRowid))!;
}

export function updateConversation(
  id: number,
  fields: { name?: string; model?: string; systemPrompt?: string; numCtx?: number }
): Conversation | undefined {
  const existing = getConversation(id);
  if (!existing) return undefined;

  const name = fields.name ?? existing.name;
  const model = fields.model ?? existing.model;
  const systemPrompt = fields.systemPrompt ?? existing.system_prompt;
  const numCtx = fields.numCtx ?? existing.num_ctx;

  db.prepare(
    `UPDATE conversations SET name = ?, model = ?, system_prompt = ?, num_ctx = ?, updated_at = datetime('now') WHERE id = ?`
  ).run(name, model, systemPrompt, numCtx, id);

  return getConversation(id);
}

export function deleteConversation(id: number): void {
  stmts.deleteConversation.run(id);
}

export function touchConversation(id: number): void {
  stmts.touchConversation.run(id);
}

export function setSummary(id: number, summary: string): void {
  stmts.setSummary.run(summary, id);
}

export function getAllMessages(conversationId: number): Message[] {
  return stmts.getAllMessages.all(conversationId) as Message[];
}

export function getActiveMessages(conversationId: number): Message[] {
  return stmts.getActiveMessages.all(conversationId) as Message[];
}

export function addMessage(conversationId: number, role: "user" | "assistant", content: string): Message {
  const info = stmts.insertMessage.run({ conversationId, role, content });
  touchConversation(conversationId);
  return db.prepare(`SELECT * FROM messages WHERE id = ?`).get(info.lastInsertRowid) as Message;
}

export function resetConversationContext(conversationId: number): void {
  stmts.resetActiveMessages.run(conversationId);
  stmts.setSummary.run("", conversationId);
}

export function markSummarized(ids: number[]): void {
  if (ids.length === 0) return;
  const placeholders = ids.map(() => "?").join(",");
  db.prepare(`UPDATE messages SET summarized = 1 WHERE id IN (${placeholders})`).run(...ids);
}

export default db;
