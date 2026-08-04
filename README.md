# AI Dev Kit

After dabbling with the librechat framework for a while I decided to try my hand at a custom UI frontend with a barebones ollama ai framework. 

Uses Vite.js for the frontend and a docker container for the AI server.

Current features include:

- Ability to change models during runtime
- Ability to change system prompt during runtime
- Multiple named conversations, each with their own history, model, and system prompt
- Persistent memory: conversation history is sent to the model every turn and survives server restarts (SQLite, stored in `server/data/`)
- Long conversations auto-summarize older turns into a running memory once they approach the model's usable context, so history doesn't get silently truncated
- Quick startup and teardown
- Simple but clean UI using [Tailwind css](https://tailwindcss.com/) and [shadcn](https://ui.shadcn.com/) components

Notes:

- Conversation memory tuning lives in `server/.env`: `CONTEXT_CHAR_BUDGET` (rough char budget before older turns get summarized, ~4 chars/token) and `KEEP_RECENT_MESSAGES` (turns always kept verbatim).
- `server/data/assistant.db` is the source of truth for all conversations; back it up by copying that one file.
- This is all done on a Manjaro Linux distro and has not been tested on Ubuntu.
- The gpu accelerator is setup for Nvidia

## Basic requirements

```bash
docker
docker-compose
```

## Installation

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
