# Apex Rush V12.7 — Online Rooms Alpha

Jogo de corrida (F26 modular, física em passo fixo, IA competitiva) com
multiplayer por salas privadas, construído em Vite + ES Modules.

## Rodando o projeto

- Offline, Linux: `bash start-linux.sh` — Windows: `start-windows.bat`.
- Modo CDN (sem build): `npm run cdn`.
- Multiplayer local/produção: `docker compose up -d --build` (ver
  [docs/ONLINE-LINUX.md](docs/ONLINE-LINUX.md) para Docker Compose, proxy
  reverso e execução sem Docker).

## Estado atual (V12.7)

Salas de dois pilotos, link de convite, pista validada e largada
sincronizada. A física continua local; sem anticheat, colisão entre
humanos, IA online ou reconexão. Não houve teste de gameplay WebGL ou de
implantação no servidor externo. Hospedado em teste inicial em
`apexrush.duckdns.org` (Oracle Cloud + Caddy).

## Documentação

- [`docs/VERSION_HISTORY.md`](docs/VERSION_HISTORY.md) — de onde viemos
  (V5.x em diante), por que a numeração mudou de V40 para V12.x, roadmap e
  o que é relato do autor vs. verificado.
- [`docs/CHANGELOG.md`](docs/CHANGELOG.md) — changelog técnico verificado,
  versão por versão, da V10.1 até a V12.7, com o que cada entrega mudou,
  testou e deixou pendente.
- [`docs/ONLINE-LINUX.md`](docs/ONLINE-LINUX.md) — deploy do multiplayer.
- `docs/design/` — especificações originais do Design System.
