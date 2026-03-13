# Build and run the API (PostgreSQL runs in a separate container via compose)
FROM node:20-alpine

WORKDIR /app

# Install dependencies and build
COPY package.json package-lock.json* ./
RUN npm ci

COPY tsconfig.json ./
COPY jest.config.cjs ./
COPY src ./src
RUN npm run build

# Keep src/ so runtime can read schema.sql (initSchema uses process.cwd() + "src/db/schema.sql")
EXPOSE 3000

CMD ["node", "dist/index.js"]
