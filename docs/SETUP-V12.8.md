# V12.8 — Setup Foundation Alpha | 2026-12-02

Base: V12.7 Online Rooms Alpha. A produção continua em V12.7 até homologação.

## Alterações
- `src/physics/setup-engine.js`: esquema de seis parâmetros, defaults e validação de valores; funções puras.
- Asa dianteira/traseira influenciam separadamente os limites de aderência de cada eixo. O delta de carga cresce com v², limitado a 1,5 vezes o delta de referência a 60 m/s. Trata-se de calibração simcade relativa, não de uma simulação de aerodinâmica medida; o modelo base G0 + G1*v continua intacto.
- Mantido o modelo anterior de arrasto/velocidade máxima, pressão única dos pneus e desgaste.
- Pressão máxima de freio (70–100%, padrão 100%) limita a força solicitada; aderência e ABS continuam limitando a força efetiva. Freio-motor (1–10, padrão 5) multiplica a retenção de motor existente, não a parcela de arrasto.
- Garagem, localStorage e relatório F10 atualizados. Saves antigos recebem defaults para os novos parâmetros.
- Protocolo e servidor 12.8: clientes 12.7 precisam recarregar após implantação; não misturar versões.
- Não há validação autoritativa do setup no servidor, colisões online, diferencial, suspensão dinâmica ou pressões individuais nesta build.

## Testes
- `npm test`: 28 scripts aprovados, incluindo neutralidade dos fatores, limites, 3025 combinações de asas/velocidades, efeito separado por eixo e pressão/freio-motor.
- `python3 tests/online-server.py`: HTTP/WebSocket, duas salas isoladas, largada, snapshots e finalização aprovados (aiohttp disponível no ambiente de teste).
- Pendentes: gameplay WebGL, build Vite, avaliação do balanceamento e desempenho real, corrida multiplayer completa com esta versão.

## Commits sugeridos (usar diffs reais)
1. `feat(physics): add bounded setup engine and independent axle aero`
2. `feat(garage): expose brake pressure and engine braking settings`
3. `feat(diagnostics): report active setup and bump online protocol to 12.8`
4. `test(setup): cover neutral defaults and axle-specific aerodynamic tuning`
5. `docs: record V12.8 setup foundation and validation limits`
