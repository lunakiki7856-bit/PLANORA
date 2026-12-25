FROM node:22-slim AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm install --include=dev
COPY web/ ./
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
COPY server/package*.json server/
RUN npm install --omit=dev --prefix server
COPY server/ server/
COPY --from=web /app/web/dist web/dist
USER node
EXPOSE 3000
CMD ["npm", "start"]
