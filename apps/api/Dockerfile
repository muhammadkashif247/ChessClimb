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

# Stage 2: Rust release binaries (api and import_puzzles). The build context is the repo root, and
# include_str! reads ../../data from apps/api, so the layout is kept: /src/apps/api and /src/data.
FROM rust:1-bookworm AS build
WORKDIR /src
COPY apps/api apps/api
COPY data data
WORKDIR /src/apps/api
RUN cargo build --release --bins

# Stage 3: small runtime image.
FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl libstdc++6 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build --chmod=755 /src/apps/api/target/release/api /usr/local/bin/api
COPY --from=build --chmod=755 /src/apps/api/target/release/import_puzzles /usr/local/bin/import_puzzles
COPY --from=stockfish --chmod=755 /out/stockfish /usr/local/bin/stockfish
COPY --from=build /src/apps/api/migrations /app/migrations
# Unprivileged user; the binaries and migrations are world-readable and executable.
RUN useradd -r -u 10001 app
ENV BIND_ADDR=0.0.0.0:8080 \
    STOCKFISH_PATH=/usr/local/bin/stockfish
WORKDIR /app
USER app
EXPOSE 8080
HEALTHCHECK CMD curl -fsS http://localhost:8080/healthz || exit 1
CMD ["api"]
