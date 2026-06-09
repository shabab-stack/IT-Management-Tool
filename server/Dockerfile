# IT Management Tool — API server
FROM node:20-slim

# Build tools for native modules (bcrypt) in case a prebuilt binary isn't available
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 make g++ \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies first (better layer caching)
COPY package*.json ./
RUN npm install --omit=dev

# App source
COPY . .

ENV NODE_ENV=production
EXPOSE 3000

# Migrations + admin seed run via the compose command before the server starts.
CMD ["node", "src/server.js"]
