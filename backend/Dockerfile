FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
# Includes the Prisma CLI, which applies the migrations.
RUN npm ci
COPY prisma.config.ts ./
COPY src ./src
USER node
CMD ["node", "./src/server.ts"]
