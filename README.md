# AI Dev Kit

After dabbling with the librechat framework for a while I decided to try my hand at a custom UI frontend with a barebones ollama ai framework. 

Uses Vite.js for the frontend and a docker container for the AI server.

Current features include:

- Ability to change models during runtime
- Ability to change system prompt during runtime
- Quick startup and teardown
- Simple but clean UI using [Tailwind css](https://tailwindcss.com/) and [shadcn](https://ui.shadcn.com/) components

Notes:

- Storage is a WIP, so be sure to save any work before refreshing the UI or shutting down the server.
- There is also no working memory, so it's recommended to copy and paste the output into the prompt for concept permanence. Adding the option to do this automatically is on my TODOs.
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
