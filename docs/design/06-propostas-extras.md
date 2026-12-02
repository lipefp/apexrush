# 6. Propostas fora do briefing

Separadas do protótipo; **nada abaixo está implementado**.

| # | Proposta | Benefício | Custo técnico | Risco |
|---|---|---|---|---|
| 1 | **Modo compacto da UI** (< 1366×700): altera o fator do `rem` e remove a linha secundária da torre | Texto legível em janelas baixas de navegador | Baixo: 2 tokens + 1 *media query* | Baixo |
| 2 | **Auto-ocultar da HUD** em retas longas, mostrando só o essencial (ERS/posição) | Pista mais limpa | Baixo: flag no snapshot + `opacity` | Baixo |
| 3 | **Replay de volta com sobreposição de delta** na tela de resultados | Aprendizado, rejogabilidade | Alto: depende de gravação de telemetria | Médio |
| 4 | **Telemetria comparativa** (volta atual × melhor) no MFD, gráfico de velocidade por distância | Valor para jogadores competitivos | Médio: buffer de ~600 amostras/volta; 1 `<canvas>` 2D desenhado a 5 Hz | Médio |
| 5 | **Perfis de HUD por câmera salvos** com pré-visualização | Personalização rápida | Baixo: `localStorage` + 3 presets | Baixo |
| 6 | **Rádio por voz sintetizada** (opcional) | Acessibilidade e imersão | Médio: TTS do navegador; sem avatar | Baixo |
| 7 | **Modo daltônico completo** (paleta alternativa de compostos/bandeiras) | Acessibilidade | Baixo: troca de tokens | Baixo |
| 8 | **Câmera de paddock reativa ao clima/horário** na seleção de circuito | Imersão | Médio: reuso da cena existente com ajuste de luz | Médio |
| 9 | **Guia de setup comparativo** (anterior × atual) na garagem | Menos tentativa e erro | Baixo: guardar último setup | Baixo |
| 10 | **Biblioteca de ícones SVG como `<symbol>` embutido** em 1 arquivo | 1 requisição, estilizável | Baixo | Baixo |

Recomendação de ordem: 1 → 7 → 5 → 9 → 4.
