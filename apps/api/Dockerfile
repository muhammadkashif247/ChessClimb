# syntax=docker/dockerfile:1

# Stage 1: Rust release binaries (api and import_puzzles). The build context is the repo root, and
# include_str! reads ../../data from apps/api, so the layout is kept: /src/apps/api and /src/data.
FROM rust:1-bookworm AS build
WORKDIR /src
COPY apps/api apps/api
COPY data data
WORKDIR /src/apps/api
RUN cargo build --release --bins

# Stage 2: small runtime image.
FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build --chmod=755 /src/apps/api/target/release/api /usr/local/bin/api
COPY --from=build --chmod=755 /src/apps/api/target/release/import_puzzles /usr/local/bin/import_puzzles
COPY --from=build /src/apps/api/migrations /app/migrations
# Unprivileged user; the binaries and migrations are world-readable and executable.
RUN useradd -r -u 10001 app
ENV BIND_ADDR=0.0.0.0:8080
WORKDIR /app
USER app
EXPOSE 8080
HEALTHCHECK CMD curl -fsS http://localhost:8080/healthz || exit 1
CMD ["api"]
