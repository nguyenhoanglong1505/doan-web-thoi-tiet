FROM node:22-alpine AS frontend-build
WORKDIR /app/Frontend
COPY Frontend/package*.json ./
RUN npm ci
COPY Frontend/ ./
RUN npm run build

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app/Backend
COPY Backend/package*.json ./
RUN npm ci --omit=dev
COPY Backend/ ./
COPY --from=frontend-build /app/Frontend/dist /app/Frontend/dist
EXPOSE 3000
CMD ["node", "src/server.js"]
