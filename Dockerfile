FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm test && npm run build
FROM python:3.13-slim
WORKDIR /app
COPY server/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt && useradd -r -u 10001 apex
COPY server/rooms.py server/race-config.json ./server/
COPY --from=build /app/dist ./dist
USER apex
ENV HOST=0.0.0.0 PORT=4173 PYTHONUNBUFFERED=1
EXPOSE 4173
CMD ["python","server/rooms.py"]
