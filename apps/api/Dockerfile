# syntax=docker/dockerfile:1

# Stage 1: Stockfish, built from source. Tag sf_19 with the newest sf_* tag as fallback.
FROM debian:bookworm AS stockfish
ARG TARGETARCH
RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates build-essential curl \
    && rm -rf /var/lib/apt/lists/*
RUN set -eux; \
    repo=https://github.com/official-stockfish/Stockfish; \
    if ! git clone --depth 1 --branch sf_19 "$repo" /src/Stockfish; then \
      tag=$(git ls-remote --tags --refs "$repo" 'sf_*' | sed 's#.*/##' | sort -V | tail -1); \
      git clone --depth 1 --branch "$tag" "$repo" /src/Stockfish; \
    fi
RUN set -eux; \
    if [ "${TARGETARCH}" = "arm64" ]; then arch=armv8; else arch=x86-64-avx2; fi; \
    cd /src/Stockfish/src; \
    make -j build ARCH="$arch"; \
    mkdir -p /out; \
    cp stockfish /out/stockfish

# Stage 2: Rust release binaries (api and import_puzzles).
FROM rust:1-bookworm AS build
WORKDIR /app
COPY . .
RUN cargo build --release --bins

# Stage 3: small runtime image.
FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl libstdc++6 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/target/release/api /usr/local/bin/api
COPY --from=build /app/target/release/import_puzzles /usr/local/bin/import_puzzles
COPY --from=stockfish /out/stockfish /usr/local/bin/stockfish
COPY --from=build /app/migrations /app/migrations
ENV BIND_ADDR=0.0.0.0:8080 \
    STOCKFISH_PATH=/usr/local/bin/stockfish
WORKDIR /app
EXPOSE 8080
CMD ["api"]
