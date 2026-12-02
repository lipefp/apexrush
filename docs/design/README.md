# Apex Rush — Pacote de UI/UX (referência visual)

Protótipo de **referência visual e de interação**. Não é um motor: todos os números vêm de dados de demonstração marcados na tela (`DEMO`, `DADOS DE DEMONSTRAÇÃO`, `▨`).

## Abrir
`Apex Rush.dc.html` — entrada. O botão **☰ PROTÓTIPO** (canto inferior direito) abre o painel de controle: troca de telas, câmera, sessão, Race Control, MFD, rádio, pit stop, largada e pausa. Atalhos da HUD: `C` câmera · `V` MFD · `◂ ▸` páginas · `B` rádio (`↑↓ ◂▸ Enter`) · `X` box · `P/Esc` pausa.

`Apex Rush v1.dc.html` — versão anterior (arquivo único, escalada por `transform`). Mantida só para comparação.

## Estrutura de arquivos
```
Apex Rush.dc.html          raiz: estado de demonstração + view-model (v) + navegação
ui/screens/                Paddock, Teams, Circuits, Garage, Results, Champ,
                           Settings, Multiplayer, DesignSystem
ui/hud/                    HudScene, HudStartLights, HudTower, HudSessionBar (+Race Control),
                           HudPitStop, HudMinimap, HudTelemetry (T-Cam/Perseguição),
                           HudRadio, HudMfd (5 páginas), HudPause
ui/theme/tokens.css        tokens de referência para o jogo real
assets/svg/                icons.svg (sprite), car-tyres.svg, car-damage.svg
assets/*-scene.png         cenas do jogo atual, usadas como placeholder do 3D
docs/                      esta documentação
```
Cada componente lê **somente** o objeto `v` (view-model). Em produção, `v` é o snapshot que o motor publica; nenhum componente simula nada.

## Documentos
1. `01-diagnostico-e-direcao-de-arte.md` — diagnóstico, direção, arte dos circuitos
2. `02-design-system.md` — tokens, estados, componentes
3. `03-telas-e-fluxos.md` — mapa de navegação, fluxos, especificação por tela
4. `04-integracao.md` — estrutura `src/ui`, contratos, mapeamento de IDs, desempenho
5. `05-assets-3d.md` — inventário de assets
6. `06-propostas-extras.md` — melhorias fora do briefing, com custo

## Layout responsivo (sem `transform: scale`)
`html { font-size: min(100vw/120, 100vh/67.5) }` e todas as medidas em `rem` (1 rem = 16 px do desenho a 1920×1080). Sem JavaScript de medição, sem `ResizeObserver`, sem polling. Painéis ancoram nas bordas (`left/right/top/bottom`) e o centro usa `calc(50% ± n)`, então ultrawide ganha espaço lateral em vez de barras. Linhas finas (≤4 px) ficam em px para não desaparecer.
**Limite conhecido:** abaixo de ~1366×650 de área útil o texto menor cai para ~8–9 px; o desenho não reflui. Para janelas pequenas, ver `06-propostas-extras.md` (modo compacto).
