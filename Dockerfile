FROM node:22-bookworm-slim

WORKDIR /app
ENV HOME=/tmp

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .

# The GitHub Actions runner invokes the container with its own UID so the
# generated _site directory remains uploadable. Styles are generated into this
# directory during the build and must therefore be writable by that UID.
RUN chmod -R a+rwX /app/theme/assets

CMD ["npm", "run", "build"]
