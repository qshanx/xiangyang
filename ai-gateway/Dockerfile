ARG NODE_BASE_IMAGE=node:22-alpine
FROM ${NODE_BASE_IMAGE}

WORKDIR /app
ENV NODE_ENV=production

COPY package.json ./
RUN npm install --omit=dev --ignore-scripts

COPY server.mjs verify.mjs transcription.spec.mjs coach-agent.spec.mjs ./
RUN npm test

USER node
EXPOSE 3107
CMD ["node", "server.mjs"]
