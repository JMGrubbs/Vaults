# Stage 1: Build the Vite app
FROM node:20-bookworm-slim AS frontend-build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ARG VITE_AUTH_SERVICE_BACKEND_URL
ENV VITE_BACKEND_URL=${VITE_AUTH_SERVICE_BACKEND_URL}
RUN npm run lint && npm run build

# Stage 2: Serve with Nginx on port 5173
FROM nginx:alpine
COPY --from=frontend-build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 5173
CMD ["nginx", "-g", "daemon off;"]
