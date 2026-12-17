# Backend de 1Scrum (server/: Express + Socket.io). Se construye en la VM con deploy/vm/docker-compose.yml.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY server ./server
USER node
EXPOSE 3001
# la VM tiene ~500 MB de RAM compartidos con LSS y Valdoria: heap acotado
CMD ["node", "--max-old-space-size=96", "server/index.js"]
