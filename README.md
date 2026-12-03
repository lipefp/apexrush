# Apex Rush V12.10 — Suspension Dynamics Alpha

Jogo de corrida (F26 modular, física em passo fixo, IA competitiva) com
multiplayer por salas privadas, construído em Vite + ES Modules.

## Rodando o projeto

- Offline, Linux: `bash start-linux.sh` — Windows: `start-windows.bat`.
- Modo CDN (sem build): `npm run cdn`.
- Multiplayer local/produção: `docker compose up -d --build` (ver
  [docs/ONLINE-LINUX.md](docs/ONLINE-LINUX.md) para Docker Compose, proxy
  reverso e execução sem Docker).

## Estado atual (V12.10)

Setup do carro com dezesseis parâmetros validados (asas por eixo, pressão
dos pneus, balanço de freio, pressão máxima de freio, freio-motor,
diferencial em aceleração/desaceleração e agora oito ajustes de suspensão
por eixo — molas, barras, altura nominal e amortecimento), aero
independente por eixo e protocolo online em 12.10 — clientes 12.9/12.8/12.7
precisam recarregar. Sem validação autoritativa do setup no servidor ou
colisão entre jogadores online ainda. Ver
[`docs/SETUP-V12.10.md`](docs/SETUP-V12.10.md) para o detalhe desta entrega e
[`docs/SPRINT-2026-12-02-a-09.md`](docs/SPRINT-2026-12-02-a-09.md) para o
planejamento da semana.

## Documentação

- [`docs/VERSION_HISTORY.md`](docs/VERSION_HISTORY.md) — de onde viemos
  (V5.x em diante), por que a numeração mudou de V40 para V12.x, roadmap e
  o que é relato do autor vs. verificado.
- [`docs/CHANGELOG.md`](docs/CHANGELOG.md) — changelog técnico verificado,
  versão por versão, da V10.1 até a V12.7, com o que cada entrega mudou,
  testou e deixou pendente.
- [`docs/SETUP-V12.10.md`](docs/SETUP-V12.10.md) — suspensão (V12.10).
- [`docs/SETUP-V12.9.md`](docs/SETUP-V12.9.md) — diferencial (V12.9).
- [`docs/SETUP-V12.8.md`](docs/SETUP-V12.8.md) — setup do carro (V12.8).
- [`docs/ONLINE-LINUX.md`](docs/ONLINE-LINUX.md) — deploy do multiplayer.
- `docs/design/` — especificações originais do Design System.
