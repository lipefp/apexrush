# Apex Rush V12.13 — Multiplayer & Engine Foundation Alpha

Jogo de corrida (F26 modular, física em passo fixo, IA competitiva) com
multiplayer por salas privadas, construído em Vite + ES Modules.

## Rodando o projeto

- Offline, Linux: `bash start-linux.sh` — Windows: `start-windows.bat`.
- Modo CDN (sem build): `npm run cdn`.
- Multiplayer local/produção: `docker compose up -d --build` (ver
  [docs/ONLINE-LINUX.md](docs/ONLINE-LINUX.md) para Docker Compose, proxy
  reverso e execução sem Docker).

## Estado atual (V12.13)

Multiplayer com setup fixo (24 parâmetros equalizados, balanço de freio
bloqueado em corrida) ou livre (setup individual validado no servidor e
aplicado na largada), identificação de pilotos com nomes duplicados
diferenciados e cores próprias na HUD, e classificação de corrida
centralizada no servidor (posição e distância relativa em metros, com
resultado final imutável a partir do primeiro reporte de cada cliente).
Categoria de física (Fórmula) e catálogo dos dez traçados oficiais
extraídos para módulos próprios, consumidos pelo cliente e por um
contrato compartilhado (`server/race-config.json`) com o servidor.
Protocolo online em 12.13 — clientes de versões anteriores precisam
recarregar. Ver [`docs/ENGINE-V12.13.md`](docs/ENGINE-V12.13.md) para o
detalhe desta entrega,
[`docs/ENGINEERING-V12.12.md`](docs/ENGINEERING-V12.12.md) para a garagem,
[`docs/SETUP-V12.11.md`](docs/SETUP-V12.11.md) para os pneus e
[`docs/QUALIFYING-V12.10.1.md`](docs/QUALIFYING-V12.10.1.md) para as regras
de classificação por etapas.

## Documentação

- [`docs/VERSION_HISTORY.md`](docs/VERSION_HISTORY.md) — de onde viemos
  (V5.x em diante), por que a numeração mudou de V40 para V12.x, roadmap e
  o que é relato do autor vs. verificado.
- [`docs/CHANGELOG.md`](docs/CHANGELOG.md) — changelog técnico verificado,
  versão por versão, da V10.1 até a V12.13, com o que cada entrega mudou,
  testou e deixou pendente.
- [`docs/ENGINE-V12.13.md`](docs/ENGINE-V12.13.md) — multiplayer e fundação
  de motor (V12.13).
- [`docs/ENGINEERING-V12.12.md`](docs/ENGINEERING-V12.12.md) — garagem de
  engenharia (V12.12).
- [`docs/SETUP-V12.11.md`](docs/SETUP-V12.11.md) — pneus (V12.11).
- [`docs/QUALIFYING-V12.10.1.md`](docs/QUALIFYING-V12.10.1.md) — classificação (V12.10.1).
- [`docs/SETUP-V12.10.md`](docs/SETUP-V12.10.md) — suspensão (V12.10).
- [`docs/SETUP-V12.9.md`](docs/SETUP-V12.9.md) — diferencial (V12.9).
- [`docs/SETUP-V12.8.md`](docs/SETUP-V12.8.md) — setup do carro (V12.8).
- [`docs/ONLINE-LINUX.md`](docs/ONLINE-LINUX.md) — deploy do multiplayer.
- `docs/design/` — especificações originais do Design System.
