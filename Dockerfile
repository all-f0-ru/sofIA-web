FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci && npm install --no-audit --no-fund next@14 pg@8
COPY . .
RUN npm run build
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "start"]
