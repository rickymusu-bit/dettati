FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY shared ./shared
ENV PORT=8787
EXPOSE 8787
USER node
CMD ["node", "server/index.mjs"]
