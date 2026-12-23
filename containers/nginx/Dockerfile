FROM docker.io/library/nginx:1.31.11-alpine3.24@sha256:fce2b71d84902b403d4049ba71a7d04131a6f22e9d3229bca6bbd9e9bb367b3e

# Keep the security fixes in one layer for disconnected release preparation.
RUN apk add --no-cache --upgrade \
      busybox=1.37.0-r35 busybox-binsh=1.37.0-r35 ssl_client=1.37.0-r35 \
      zlib=1.4-r0 \
  && chown 101:101 /etc/nginx/conf.d /etc/nginx/conf.d/default.conf /run /var/cache/nginx

# Match the production Quadlet identity even outside the read-only deployment.
USER 101:101
