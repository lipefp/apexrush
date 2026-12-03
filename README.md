# Apex Rush V12.12 — Engineering Garage Alpha

Jogo de corrida (F26 modular, física em passo fixo, IA competitiva) com
multiplayer por salas privadas, construído em Vite + ES Modules.

## Rodando o projeto

- Offline, Linux: `bash start-linux.sh` — Windows: `start-windows.bat`.
- Modo CDN (sem build): `npm run cdn`.
- Multiplayer local/produção: `docker compose up -d --build` (ver
  [docs/ONLINE-LINUX.md](docs/ONLINE-LINUX.md) para Docker Compose, proxy
  reverso e execução sem Docker).

## Estado atual (V12.12)

Setup do carro com vinte e quatro parâmetros validados (asas por eixo,
quatro pressões frias independentes, cambagem e divergência/convergência
por eixo, balanço de freio, pressão máxima de freio, freio-motor,
diferencial em aceleração/desaceleração e oito ajustes de suspensão por
eixo — molas, barras, altura nominal e amortecimento), agora com seis
presets gerais, recomendação por circuito, biblioteca local de até 100
setups (salvar/carregar/renomear/duplicar/excluir/comparar, exportação e
importação em JSON validado) e plano climático preparado antes da sessão
e reaproveitado, com previsão e evolução do clima durante os intervalos de
classificação (controles de garagem acessíveis entre Q1/Q2/Q3). Protocolo
online em 12.12 — clientes 12.11/12.10/12.9/12.8/12.7 precisam recarregar.
Sem validação autoritativa do setup no servidor ou colisão entre jogadores
online ainda. Ver
[`docs/ENGINEERING-V12.12.md`](docs/ENGINEERING-V12.12.md) para o detalhe
desta entrega,
[`docs/SETUP-V12.11.md`](docs/SETUP-V12.11.md) para os pneus,
[`docs/QUALIFYING-V12.10.1.md`](docs/QUALIFYING-V12.10.1.md) para as regras
de classificação e
[`docs/SPRINT-2026-12-02-a-09.md`](docs/SPRINT-2026-12-02-a-09.md) para o
planejamento da semana.

## Documentação

- [`docs/VERSION_HISTORY.md`](docs/VERSION_HISTORY.md) — de onde viemos
  (V5.x em diante), por que a numeração mudou de V40 para V12.x, roadmap e
  o que é relato do autor vs. verificado.
- [`docs/CHANGELOG.md`](docs/CHANGELOG.md) — changelog técnico verificado,
  versão por versão, da V10.1 até a V12.12, com o que cada entrega mudou,
  testou e deixou pendente.
- [`docs/ENGINEERING-V12.12.md`](docs/ENGINEERING-V12.12.md) — garagem de
  engenharia (V12.12).
- [`docs/SETUP-V12.11.md`](docs/SETUP-V12.11.md) — pneus (V12.11).
- [`docs/QUALIFYING-V12.10.1.md`](docs/QUALIFYING-V12.10.1.md) — classificação (V12.10.1).
- [`docs/SETUP-V12.10.md`](docs/SETUP-V12.10.md) — suspensão (V12.10).
- [`docs/SETUP-V12.9.md`](docs/SETUP-V12.9.md) — diferencial (V12.9).
- [`docs/SETUP-V12.8.md`](docs/SETUP-V12.8.md) — setup do carro (V12.8).
- [`docs/ONLINE-LINUX.md`](docs/ONLINE-LINUX.md) — deploy do multiplayer.
- `docs/design/` — especificações originais do Design System.
