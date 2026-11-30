FROM node:20-bookworm-slim

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY . .

RUN test -x node_modules/.bin/vite && test -x node_modules/.bin/eslint

EXPOSE 5173

CMD ["npm", "run", "dev"]
