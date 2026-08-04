FROM node:22-alpine
WORKDIR /app

# better-sqlite3 needs a compiler toolchain if no prebuilt binary matches musl/node-abi
RUN apk add --no-cache python3 make g++

# 1) Copy ONLY the manifests first for better caching
COPY package*.json ./
RUN echo "MANIFESTS:" && ls -al && echo "--- package.json ---" && sed -n '1,120p' package.json

# 2) Ensure a lockfile exists inside the image, then install deps
#    (works whether you checked in package-lock.json or not)
RUN npm i --package-lock-only && npm ci

# 3) Copy app sources
COPY tsconfig.json ./
COPY src ./src
COPY .env ./
# COPY public ./public

# 4) Build TS → JS
RUN npm run build

ENV NODE_ENV=development
ENV PORT=3031
EXPOSE 3031

# node:22-alpine ships a built-in non-root "node" user (uid 1000). Files above
# were COPYed as root, so hand /app (incl. the sqlite data dir created at
# runtime) to that user before dropping privileges.
RUN mkdir -p data && chown -R node:node /app
USER node

# 5) Start with nodemon for development
CMD ["nodemon", "--watch", "src", "--exec", "node", "dist/server.js"]
