# AI Dev Kit

After dabbling with the librechat framework for a while I decided to try my hand at a custom UI frontend with a barebones ollama ai framework. 

Uses Vite.js for the frontend and a docker container for the AI server.

Current features include:

- Ability to change models during runtime
- Ability to change system prompt during runtime
- Ability to change a conversation's context size (`num_ctx`) during runtime, within a server-enforced VRAM guardrail
- Multiple named conversations, each with their own history, model, system prompt, and context size
- Persistent memory: conversation history is sent to the model every turn and survives server restarts (SQLite, stored in `server/data/`)
- Long conversations auto-summarize older turns into a running memory once they approach the model's usable context, so history doesn't get silently truncated
- Changing a conversation's system prompt resets its active context (old turns are excluded from future prompts and marked in the UI with a "context reset" divider) so a new persona isn't biased by turns written under the old one
- Assistant display name is configurable via `frontend/.env`
- Quick startup and teardown
- Simple but clean UI using [Tailwind css](https://tailwindcss.com/) and [shadcn](https://ui.shadcn.com/) components

Notes:

- Conversation memory tuning lives in `server/.env`: `CONTEXT_CHAR_BUDGET` (rough char budget before older turns get summarized, ~4 chars/token) and `KEEP_RECENT_MESSAGES` (turns always kept verbatim). The effective budget for a given conversation is also capped to 75% of its own `num_ctx` (in chars), whichever is smaller — so a conversation with a small context size summarizes sooner rather than silently overflowing.
- Each conversation has its own `num_ctx` (context window, in tokens) sent to Ollama on every request — editable per-conversation in the UI. `server/.env` sets the guardrails around it: `DEFAULT_NUM_CTX` (what new conversations get if unset, default 32768) and `MAX_NUM_CTX` (hard ceiling any conversation can be set to, default 131072) so a conversation can't accidentally be configured to overrun your GPU's VRAM. `MAX_NUM_CTX` is a blunt, model-agnostic ceiling, not a real VRAM calculation — a large model at `MAX_NUM_CTX` can still OOM; lower it to match your card and typical model size, and use `docker exec ollama_assistant ollama ps` to check actual VRAM residency after changing it. Previously `num_ctx` wasn't sent to Ollama at all, so every model silently used Ollama's own default context (commonly 2048–4096 tokens) no matter how big the `CONTEXT_CHAR_BUDGET` was set.
- `MODEL` / `SYSTEM_PROMPT` in `server/.env` are optional defaults used only when creating a conversation without explicit values — each conversation ultimately needs its own model and system prompt before you can send messages to it, and the UI will prompt for them if missing.
- `VITE_ASSISTANT_NAME` in `frontend/.env` sets the assistant's display name in the UI (defaults to "Assistant").
- `server/data/assistant.db` is the source of truth for all conversations; back it up by copying that one file, or run `npm run db:dump` (from `server/`, on the host) to get a readable `server/data/dump.txt` SQL dump.
- This is all done on a Manjaro Linux distro and has not been tested on Ubuntu.
- The gpu accelerator is setup for Nvidia

## Basic requirements

```bash
docker
docker-compose
# for nvidia gpus
nvidia-container-toolkit
```

## Configure docker to "see" nvidia gpu (one time setup)

```bash
sudo nvidia-ctk runtime configure --runtime=docker
sudo systemctl restart docker
# test successful configuration
docker run --rm --gpus all ubuntu nvidia-smi
```

## Installation

Copy `server/.env.example` to `server/.env` and `frontend/.env.example` to `frontend/.env`, then fill in values as needed (both have optional defaults).

```bash
docker compose up -d --build
cd frontend && npm run dev
```

## Docker health checks

```bash
# Test gpu
sudo docker compose exec ollama_assistant ls /usr/local/cuda*
```

## Docker Management Commands

```bash
# Start everything
docker compose up -d

# View logs (follow mode)
docker compose logs -f <container>

# Stop everything
docker compose down

# Rebuild with latest code
docker compose up -d --force-recreate --build

# Cache cleanup
docker builder prune

# assistant_server keeps its own node_modules in a named volume (server_node_modules)
# so native deps like better-sqlite3 don't get shadowed by the host's build. After
# changing server/package.json, drop just that volume so it rebuilds (leaves the
# ollama_assistant volume and server/data sqlite file untouched):
docker compose down assistant_server && docker volume rm assistant_server_node_modules && docker compose up -d --build

# View running containers
docker-compose ps
```

## Adding models

```bash
# pull a model into the docker container
docker exec -it ollama_assistant ollama pull <model>

# even better symlink from a global system model

# verify the model exists
docker exec -it ollama_assistant ollama list

# or more directly
docker exec -it ollama_assistant ls -la /root/.ollama/models/

# rm models
docker exec -it ollama_assistant ollama rm <model1> <model2>
```

## Verifying available models

"Listed" isn't the same as "loadable" — a model can show up below and still fail to load (mid-pull, VRAM contention, etc, especially since `OLLAMA_MAX_LOADED_MODELS=1` means switching models evicts whatever was loaded before). In increasing order of certainty:

- **Listed**: `curl http://localhost:3031/models` (what populates the UI dropdown) or `docker exec ollama_assistant ollama list` — confirms the manifest exists, not that it'll actually load.
- **Loads**: `docker exec ollama_assistant ollama run <model> "test"` — actually loads it into GPU and generates, catching load failures before you rely on it mid-conversation.
- **Loaded right now**: `docker exec ollama_assistant ollama ps` — shows what's actually resident in VRAM at this moment.
- **If a load fails**: `docker compose logs ollama_assistant --tail=100` has the full llama.cpp load trace (layer offload counts, VRAM buffer sizes, the actual CUDA/gguf error) — much more detail than the generic error the app surfaces.
- **All models at once**: `./scripts/check-models.sh [num_ctx]` loads every model `ollama list` knows about (one at a time, since `OLLAMA_MAX_LOADED_MODELS=1`) and reports pass/fail plus the `ollama ps` line for each — the fastest way to catch an unsupported architecture (e.g. after pulling a model newer than your Ollama version) across your whole library instead of one at a time.

## Verifying which model is actually in use

- **UI**: the "Model" dropdown above the chat shows the active conversation's current model.
- **Per-response**: `POST /conversations/:id/messages` returns `{content, model, summarized}` — `model` is exactly what produced that reply.
- **API**: `curl http://localhost:3031/conversations/<id>` returns the conversation's `model` field directly.
- **Server logs**: each turn logs `Chosen model ==>  <name>` — `docker compose logs -f assistant_server`.
- **Any conversation edit**: changing model, name, system prompt, or `num_ctx` (e.g. via the dropdown) logs `Conversation <id> updated ==>  <diff>` immediately, without needing to send a message first.
- **Ollama itself** (ground truth): `docker exec -it ollama_assistant ollama ps` shows what's actually loaded and running in GPU memory right now.

## Adding a quick startup script to zbash

Replace text inside of `<>` with the actual path.

```zsh
assistant() {
  cd ~/<path/to/ai-assistant/>
  if [[ "$1" == "true" ]]; then
    code .
  fi
  docker compose up -d --build && docker compose logs -f assistant_server
}
stopassistant() {
  cd ~/<path/to/ai-assistant/>
  docker compose down
}
```

run `assistant` in terminal to startup or `assistant true` to automatically open your IDE (using vscode currently)

run `stopassistant` to shutdown the server

You will still need to start and stop the UI separately. Adding this to the bash commands is on my TODOs.
