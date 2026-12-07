FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node . .
RUN mkdir -p /app/var && chown node:node /app/var
USER node
ENV HOST=0.0.0.0 PORT=3000 DATA_DIR=/app/var
EXPOSE 3000
CMD ["npm","start"]
