FROM node:20-slim
WORKDIR /app
COPY package.json server.js ./
COPY public ./public
RUN mkdir -p /app/data /app/uploads
ENV PORT=3000
ENV DATA_ROOT=/app
EXPOSE 3000
CMD ["node", "server.js"]
