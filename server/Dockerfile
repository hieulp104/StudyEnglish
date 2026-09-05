FROM node:22-alpine

WORKDIR /app

# Cài dependency trước, tách khỏi mã nguồn: sửa server.mjs thì Docker vẫn
# dùng lại lớp node_modules đã cache, build lại chỉ mất vài giây.
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY server.mjs ./

ENV NODE_ENV=production
EXPOSE 3100
CMD ["node", "server.mjs"]
