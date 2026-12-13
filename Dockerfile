FROM node:24-alpine AS build
WORKDIR /arena
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json index.html ./
COPY src src
COPY tests tests
COPY public public
RUN npm run build
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /arena/dist /usr/share/nginx/html
EXPOSE 80
