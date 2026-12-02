# 7. Execução local, validação e limitações

## Executar localmente
Os componentes são carregados por `fetch`; **não abra por `file://`**. Sirva a pasta raiz:
```
cd Apex_Rush_Design_System_V1
python3 -m http.server 8080      # ou: npx serve .
```
Abra `http://localhost:8080/Apex%20Rush.dc.html`. Requisitos: navegador Chromium/Firefox/Safari recentes. As fontes (Barlow, Barlow Condensed, IBM Plex Mono) vêm do Google Fonts; offline, cai em fontes do sistema (use `@font-face` local para produção).
`support.js` é o runtime dos Design Components e precisa ficar ao lado de `Apex Rush.dc.html` (e dois níveis acima de `ui/*/*.dc.html`). Todos os caminhos são relativos.

## Edição
- Dados de demonstração e view-model: bloco `<script data-dc-script>` de `Apex Rush.dc.html` (`TEAMS`, `TRACKS`, `DRV`, `RC`, `SETS`, `renderVals()`).
- Telas: `ui/screens/*.dc.html` · HUD: `ui/hud/*.dc.html` · tokens: `ui/theme/tokens.css` · ícones/diagramas: `assets/svg/`.
- Para portar ao jogo: `docs/04-integracao.md`.

## Relatório de validação
| Item | Resultado |
|---|---|
| Telas de menu (Paddock, Equipes, Circuitos, Garagem, Campeonato, Config) | Verificadas por captura no preview do Claude Design |
| HUD: cockpit, T-Cam, perseguição, MFD (Danos, Clima), rádio, pit, pausa | Verificadas por captura |
| MFD Pneus/Estratégia/Energia, Resultados, Multiplayer, Design system | Implementadas; **não** inspecionadas visualmente após a refatoração |
| Console | Sem erros no carregamento |
| Layout | Sem `transform: scale`, sem `ResizeObserver`, sem polling de tamanho |
| Teclado na HUD | C, V, ◂▸, B (↑↓◂▸ Enter), X, P/Esc implementados |
| Tamanhos testados | Apenas o tamanho do preview (≈924×540 e maiores). 1366×768, 1600×900, 2560×1440 e ultrawide **não** foram medidos em navegador real |
| Desempenho | Não medido no jogo; orçamento definido em `04-integracao.md` |

## Limitações conhecidas
1. **Dados de demonstração**: traçados dos circuitos (procedurais), extensões/curvas, telemetria, tower, resultados, previsão do tempo e atributos de equipes (exceto Aurora, dos prints) são fictícios e marcados na tela.
2. **Cena 3D, volante e carro** são placeholders; os fundos de Paddock/Equipes/Circuitos são recortes de capturas do jogo atual. A prévia de Equipes mostra sempre a Aurora.
3. **Escala**: a UI é proporcional ao menor eixo da janela; abaixo de ~1366×650 o texto pequeno fica em ~8–9 px (ver proposta 1 em `06-propostas-extras.md`).
4. **Ultrawide**: painéis ancoram nas bordas e as tabelas têm largura máxima; o centro fica livre, sem composição específica.
5. **Painel PROTÓTIPO** e o `setInterval` de demonstração (4 Hz) existem só no protótipo e devem ser removidos na integração.
6. **Pontuação** na tela de resultados usa tabela de demonstração; o sistema real de pontos do jogo não foi informado.
7. **Nenhum asset 3D** foi produzido: `05-assets-3d.md` é especificação.
8. `Apex Rush v1.dc.html` é a versão anterior (palco escalado por transform); mantida só para comparação.
9. Funcionalidades ainda ausentes no motor (combustível real, retrovisores, multiplayer autoritativo, modo energético) aparecem como indisponíveis/experimentais.
