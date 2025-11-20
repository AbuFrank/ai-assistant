FROM node:20-alpine
WORKDIR /app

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

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nextjs -u 1001

# Switch to non-root user
USER nextjs

# 5) Start with nodemon for development
CMD ["nodemon", "--watch", "src", "--exec", "node", "dist/server.js"]
