# V12.10 — Suspension Dynamics Alpha

Base: V12.9 Transmission Alpha. Produção V12.7 não modificada.

| Parâmetro | Intervalo | Padrão |
| --- | --- | --- |
| Molas dianteiras/traseiras | 1–20 | 10/10 |
| Barras estabilizadoras dianteira/traseira | 1–15 | 8/8 |
| Altura nominal dianteira | 20–50 mm | 35 mm |
| Altura nominal traseira | 30–80 mm | 55 mm |
| Amortecimento compressão/extensão | 1–10 | 5/5 |

`src/physics/suspension-setup.js`: modelo relativo por eixo, fatores limitados de aderência, resposta de guinada e efeitos em curvas, zebras e fora da pista. Ajustes visuais de mola/amortecimento e inclinação. Altura nominal modifica somente a aproximação aerodinâmica; não há deslocamento físico do assoalho nem simulação de contato de quatro rodas, batentes ou bottoming. A calibração padrão retorna fatores 1, preservando a referência V12.9. A física dos adversários não recebe o setup do jogador. Configurações antigas recebem valores padrão para os novos campos. F10 inclui fatores medidos. Protocolo online 12.10; não misturar clientes de versões diferentes.

## Validação
- `npm test`: 30 scripts aprovados; teste de suspensão cobre 360 combinações neutras, limites, simetria, efeitos por eixo e contratos de integração estática.
- `python3 tests/online-server.py`: aprovado, servidor HTTP/WS real com duas salas e sincronização de largada.
- Gameplay WebGL, calibração de tempos de volta, aparência e desempenho no NUC não validados. Vite não instalado neste ambiente.

## Commits sugeridos
- feat(physics): add bounded axle suspension and ride-height tuning
- feat(garage): expose eight suspension setup parameters
- feat(render): connect suspension settings to visual articulation
- test(setup): cover neutral suspension, roughness and axle effects
- docs: record suspension alpha and validation limits
