FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir /app/data && chown node:node /app/data
COPY package.json server.js networks.js ./
COPY public ./public
USER node
ENV HOST=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node","server.js"]
