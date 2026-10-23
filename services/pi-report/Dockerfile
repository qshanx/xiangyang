FROM public.ecr.aws/docker/library/node:22.22.3-bookworm-slim@sha256:e21fc383b50d5347dc7a9f1cae45b8f4e2f0d39f7ade28e4eef7d2934522b752 AS office
ARG TARGETARCH
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
RUN case "$TARGETARCH" in \
      amd64) arch=x64; hash=e54d3c1d248372365f0634aac56d6f1918bd04d6e71afc792ad50e075f56cfe9 ;; \
      arm64) arch=arm64; hash=bc06deaa0ad931f5208717a40b94018dc44cdff0d8eefa842c4f4daf89fb35a8 ;; \
      *) exit 1 ;; esac && \
    curl --fail --location --retry 3 "https://github.com/iOfficeAI/OfficeCLI/releases/download/v1.0.152/officecli-linux-$arch" -o /officecli && \
    echo "$hash  /officecli" | sha256sum -c - && chmod 755 /officecli

FROM public.ecr.aws/docker/library/node:22.22.3-bookworm-slim@sha256:e21fc383b50d5347dc7a9f1cae45b8f4e2f0d39f7ade28e4eef7d2934522b752 AS build
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY backend/src/learning-core/learning-report ./src/learning-core/learning-report
RUN ./node_modules/.bin/tsc --target ES2022 --module commonjs --moduleResolution node --strictNullChecks --skipLibCheck --esModuleInterop --rootDir src/learning-core/learning-report --outDir report-lib src/learning-core/learning-report/adapters/report-docx-writer.ts src/learning-core/learning-report/implementation/report-prompts.ts
RUN npm prune --omit=dev --ignore-scripts --no-audit --no-fund
WORKDIR /app/pi
COPY services/pi-report/package.json services/pi-report/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund

FROM public.ecr.aws/docker/library/node:22.22.3-bookworm-slim@sha256:e21fc383b50d5347dc7a9f1cae45b8f4e2f0d39f7ade28e4eef7d2934522b752
WORKDIR /app/pi
COPY --from=office /officecli /usr/local/bin/officecli
ENV DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1
RUN apt-get update && apt-get install -y --no-install-recommends libssl3 && rm -rf /var/lib/apt/lists/*
RUN officecli --version
COPY --from=build /app/backend/node_modules /app/backend/node_modules
COPY --from=build /app/backend/report-lib /app/backend/report-lib
COPY --from=build /app/pi/node_modules ./node_modules
COPY services/pi-report/*.mjs services/pi-report/package.json ./
ENV NODE_ENV=production PI_TELEMETRY=0 PI_OFFLINE=1
USER 1000:1000
ENTRYPOINT ["node", "task-runner.mjs"]
