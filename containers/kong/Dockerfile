FROM docker.io/kong/kong-gateway:3.17.0.0-20261221-ubuntu@sha256:456263ee328d31508e81abf62fa4af5a42e65ad87f8ca93ea7557d00992a99a1

# Keep the security fixes in one layer for disconnected release preparation.
USER root
RUN apt-get update \
  && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
       --only-upgrade passwd=1:4.17.4-2ubuntu3.2 login.defs=1:4.17.4-2ubuntu3.2 \
  && rm -rf /var/lib/apt/lists/*
USER kong
