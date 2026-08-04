# AI Dev Kit

After dabbling with the librechat framework for a while I decided to try my hand at a custom UI frontend with a barebones ollama ai framework. 

Uses Vite.js for the frontend and a docker container for the AI server.

Current features include:

- Ability to change models during runtime
- Ability to change system prompt during runtime
- Multiple named conversations, each with their own history, model, and system prompt
- Persistent memory: conversation history is sent to the model every turn and survives server restarts (SQLite, stored in `server/data/`)
- Long conversations auto-summarize older turns into a running memory once they approach the model's usable context, so history doesn't get silently truncated
- Changing a conversation's system prompt resets its active context (old turns are excluded from future prompts and marked in the UI with a "context reset" divider) so a new persona isn't biased by turns written under the old one
- Assistant display name is configurable via `frontend/.env`
- Quick startup and teardown
- Simple but clean UI using [Tailwind css](https://tailwindcss.com/) and [shadcn](https://ui.shadcn.com/) components

Notes:

- Conversation memory tuning lives in `server/.env`: `CONTEXT_CHAR_BUDGET` (rough char budget before older turns get summarized, ~4 chars/token) and `KEEP_RECENT_MESSAGES` (turns always kept verbatim).
- `MODEL` / `SYSTEM_PROMPT` in `server/.env` are optional defaults used only when creating a conversation without explicit values — each conversation ultimately needs its own model and system prompt before you can send messages to it, and the UI will prompt for them if missing.
- `VITE_ASSISTANT_NAME` in `frontend/.env` sets the assistant's display name in the UI (defaults to "Assistant").
- `server/data/assistant.db` is the source of truth for all conversations; back it up by copying that one file, or run `npm run db:dump` (from `server/`, on the host) to get a readable `server/data/dump.txt` SQL dump.
- This is all done on a Manjaro Linux distro and has not been tested on Ubuntu.
- The gpu accelerator is setup for Nvidia

## Basic requirements

```bash
docker
docker-compose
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

## Verifying which model is actually in use

- **UI**: the "Model" dropdown above the chat shows the active conversation's current model.
- **Per-response**: `POST /conversations/:id/messages` returns `{content, model, summarized}` — `model` is exactly what produced that reply.
- **API**: `curl http://localhost:3031/conversations/<id>` returns the conversation's `model` field directly.
- **Server logs**: each turn logs `Chosen model ==>  <name>` — `docker compose logs -f assistant_server`.
- **Ollama itself** (ground truth): `docker exec -it ollama_assistant ollama ps` shows what's actually loaded and running in GPU memory right now.

## Adding a quick startup script to zbash

```zsh
assistant() {
  cd ~/ai/assistant
  if [[ "$1" == "true" ]]; then
    code .
  fi
  docker compose up -d --build && docker compose logs -f assistant_server
}
stopassistant() {
  cd ~/ai/assistant/
  docker compose down
}
```

run `assistant` in terminal to startup or `assistant true` to automatically open your IDE (using vscode currently)

run `stopassistant` to shutdown the server

You will still need to start and stop the UI separately. Adding this to the bash commands is on my TODOs.
