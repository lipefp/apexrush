# V12.9 — Transmission Alpha | 2026-12-02

Base: V12.8 Setup Foundation Alpha. Produção continua em V12.7.

## Mudanças
- Dois novos parâmetros: `dp` (bloqueio em aceleração, 10–100%, padrão 50%) e `dc` (bloqueio em desaceleração, 10–100%, padrão 40%).
- `src/physics/differential.js`: modelo relativo simcade de diferencial autoblocante, sem torque/velocidade angular por roda. Em curva, maior bloqueio em aceleração aumenta moderadamente a força de tração relativa e reduz a rotação e a capacidade lateral traseira; maior bloqueio em desaceleração reduz a rotação e aumenta a estabilidade lateral traseira. Não é uma calibração real de diferencial. Efeitos suavizados pelos pedais, esterçamento, carga lateral e velocidade. Sem efeito direto em marcha a ré, parado ou reta sem carga lateral. Os fatores neutros são exatamente 1.
- Integração no `stepPlayer`, em guinada, força motriz e aderência traseira; não altera a caixa automática, as relações de marcha ou os comandos Q/E. A IA não recebe esse novo setup.
- Garagem principal e fallback com os dois sliders e descrições. Persistência em `apex_cfg`, defaults e validação para saves antigos; F10 expõe os parâmetros e os fatores calculados no último passo físico.
- Servidor e cliente passam ao protocolo 12.9. Não misturar versões. O servidor ainda não é autoritativo sobre setup ou física. Não houve alterações nos assets públicos, renderização, circuitos, colisões ou IA.

## Validação
- `npm test`: 29 scripts aprovados. Teste adicional de 1.260 condições neutras e 2.520 combinações extremas, verificando limites, simetria, marcha a ré, reta sem carga lateral e efeitos qualitativos de ambos os ajustes. Testes estáticos de integração e UI; não constituem homologação física em corrida.
- `python3 tests/online-server.py`: HTTP/WebSocket, salas independentes, largada, snapshots e finalização aprovados.
- `node --check src/game.js`: aprovado.
- `npm run build`: não executado com sucesso, pois Vite não está instalado neste ambiente. Pendente instalar dependências, compilar e testar WebGL, desempenho e balanceamento no NUC. Multiplayer completo em navegador não homologado.

## Commits sugeridos (conferir diffs reais)
- `feat(physics): add bounded power and coast differential tuning`
- `feat(garage): expose differential settings and persist legacy-safe defaults`
- `feat(diagnostics): report differential factors and bump protocol to 12.9`
- `test(setup): verify differential bounds and neutral calibration`
- `docs: record V12.9 transmission alpha and validation limits`
