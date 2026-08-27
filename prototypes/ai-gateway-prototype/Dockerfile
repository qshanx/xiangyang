FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package.json ./
RUN npm install --omit=dev --ignore-scripts

COPY server.mjs verify.mjs ./
RUN npm test

USER node
EXPOSE 3107
CMD ["node", "server.mjs"]
