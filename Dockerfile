FROM node:22-bookworm-slim AS frontend
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY scripts/build.mjs scripts/build.mjs
COPY web/src/ web/src/
COPY web/index.html web/style.css web/qualivern-hero.jpg web/favicon.svg web/
ARG CAREER_CANONICAL_ORIGIN=https://qualivern.onrender.com
ENV CAREER_CANONICAL_ORIGIN=$CAREER_CANONICAL_ORIGIN
RUN npm run build

FROM eclipse-temurin:17-jdk-jammy AS backend
WORKDIR /build
COPY lib/ lib/
COPY src/ src/
RUN mkdir classes && javac --release 17 -encoding UTF-8 -cp 'lib/*' -d classes src/*.java

FROM eclipse-temurin:17-jre-jammy
RUN apt-get update && apt-get install -y --no-install-recommends fontconfig fonts-dejavu-core && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /home/career && chown 1000:1000 /home/career
WORKDIR /app
COPY --from=backend /build/classes/ classes/
COPY --from=backend /build/lib/ lib/
COPY --from=frontend /build/web/index.html /build/web/style.css /build/web/app.js /build/web/workspace.js /build/web/react-runtime.js /build/web/qualivern-hero.jpg /build/web/favicon.svg web/
COPY --from=frontend /build/web/public/ web/public/
USER 1000:1000
ENV HOME=/home/career PORT=10000 JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=55.0 -XX:InitialRAMPercentage=10.0 -XX:+ExitOnOutOfMemoryError -Djava.awt.headless=true -Duser.home=/home/career -Dfile.encoding=UTF-8"
EXPOSE 10000
ENTRYPOINT ["java", "-cp", "classes:lib/*", "WebMain"]
