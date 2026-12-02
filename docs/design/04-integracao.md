# 4. Integração técnica

## 4.1 Estrutura sugerida (`src/ui/`)
```
src/ui/
  theme/tokens.css          variáveis (cor, tipografia, espaço) + html{font-size}
  components/               Button, Segmented, Tabs, Bar, TyreBadge, TowerRow, Toggle…
  screens/                  Paddock, Teams, Circuits, Garage, Results, Champ, Settings
  hud/                      HudRoot, Tower, SessionBar, RaceControl, Telemetry, Minimap, PitStop, Pause
  mfd/                      Mfd, PageTyres, PageDamage, PageStrategy, PageEnergy, PageWeather
  radio/                    Radio, questions.js
  garage/                   EngineeringMonitor, SetupPanel, SetupGauges
  race-control/             states.js, RaceControlChip, RaceControlNotice
  adapters/                 gameState → viewModel (único ponto que conhece o motor)
  ui.js                     mount(), update(snapshot), dispose()
```
Mapeamento do protótipo: `ui/screens/*` → `screens/`; `ui/hud/HudMfd` → `mfd/`; `HudRadio` → `radio/`; `HudSessionBar` → `race-control/` + `hud/`.
O `game.js` **não recebe** código de UI; ele só chama `ui.update(snapshot)` e escuta eventos.

## 4.2 Contrato de dados (somente leitura)
`snapshot` (publicado pelo motor, 10 Hz para telemetria, 2 Hz para tabelas):
```
session{ mode:'fp'|'q'|'r', lap, laps, clock, startState:0..5|'out', flag:'green'|'yellow'|'sc'|'chequered'|…,
         penalties[], notices[] }
player{ pos, speedKmh, gear, rpm, ers, drs:'off'|'available'|'on', ersFlow:'harvest'|'neutral'|'deploy',
        lapDelta, bestLap, sectors[3], pit:{requested, phase:'pre'|'in'|'post'|null, nextCompound, progress[4], time} }
tyres[4]{ compound, tempC, wearPct, pressureRel, condition }
damage{ frontWing, rearWing, floor, sideL, sideR, wheel[4] }   // 0..3 + 4 = perdido
grid[]{ pos, team, tla, gap, interval, bestLap, compound, status }
weather{ condition, rainIntensity, trackWetness, forecast[] }
track{ id, name, centerline[], length, turns }                 // traçado real
```
**Eventos** (UI → motor): `ui:pause`, `ui:resume`, `ui:restart`, `ui:quit`, `ui:pitRequest(compound)`, `ui:pitCancel`, `ui:radioAsk(id)`, `ui:setupChange(key,value)`, `ui:teamSelect(id)`, `ui:trackSelect(id)`, `ui:startWeekend`, `ui:settingChange(key,value)`.
Nenhum componente cria simulação. O que o protótipo gera com `setInterval` (velocidade, ERS, delta, posições no minimapa) é **demo** e deve ser removido.

## 4.3 Compatibilidade de IDs existentes
Manter o `id` no elemento raiz do componente novo até a migração explícita:
| ID atual | Componente novo | Observação |
|---|---|---|
| `hud` | `HudRoot` | contêiner `pointer-events:none` |
| `tower` | `hud/Tower` | mesmo ID, linhas filhas novas |
| `dash` | `hud/Telemetry` | T-Cam e Perseguição |
| `map` | `hud/Minimap` | mantém `<svg>`/canvas atual como fonte do traçado |
| `gear`, `spdBig` | campos de `hud/Telemetry` | `textContent` atualizado por `ui.update` |
| `tyrePanel` | `mfd/PageTyres` | abre pela tecla `V` |
| `pitOverlay` | `hud/PitStop` | 3 fases |
| `apxNav` | `screens/Nav` | barra superior |
| `apxPanel` | painéis de `screens/*` | |
| `apxRaceControlHud` | `race-control/RaceControlChip` | |
| `btnPause` | `hud/PauseButton` | |
Camada de compatibilidade: `ui/adapters/legacy-ids.js` cria os `id`s e re-exporta `getElementById` antigo apontando para os novos nós.

## 4.4 Desempenho (requisito central)
Baseline V10.1: média 83,6 FPS, mín. 28,8, P95 20,9 ms, P99 27,8 ms, pico 2.469 draw calls e ~2,68 M triângulos. A UI deve custar **< 0,5 ms/frame** e **0 draw calls extras**.
- **Um scheduler**: `ui.update(snapshot)` chamado pelo loop do jogo; UI não usa `requestAnimationFrame` nem `setInterval` próprios.
- **Frequências**: velocidade/marcha/RPM/ERS 10–15 Hz; torre 2 Hz; delta 5 Hz; minimapa 15 Hz (só `transform` dos pontos); MFD só se aberto; tudo escrito com *dirty-check* (só altera `textContent`/`style` se o valor mudou).
- **Camadas**: ≤ 6 camadas translúcidas simultâneas; sem `backdrop-filter`, sem `filter`, sem sombras grandes, sem blur em tela cheia (pausa = escurecimento 45% opaco).
- **Animação**: apenas `transform`/`opacity`; ≤ 200 ms; sem loops.
- **DOM**: torre 12 linhas fixas reaproveitadas; MFD e rádio montados sob demanda (`mount/dispose`); listeners e timers registrados em `dispose()`.
- **Carga sob demanda**: telas de menu e MFD via `import()` dinâmico; fontes: 3 famílias, `font-display: swap`, subset latino.
- **Escala**: `rem` (CSS puro); nenhum observador de resize.
- **Sem segunda cena Three.js**: monitor de garagem usa 1 `CanvasTexture`/CSS3D atualizada só quando um valor muda.

## 4.5 Ciclo de vida
`mount(root)` → cria nós; `update(snapshot)` → escreve diffs; `show(screen)`/`hide()`; `dispose()` → remove nós, listeners (`AbortController`), timeouts. Cada componente expõe `dispose()`; testes de vazamento: contar listeners após 20 ciclos paddock↔corrida.

## 4.6 Pontos de atenção
- **Volante 3D**: não tocar na geometria; HUD de cockpit não duplica velocidade/marcha/RPM.
- **FOV 58°** do cockpit: nenhum elemento da UI exige alterar o enquadramento.
- **Mapeamento de teclas**: inalterado (documentado em Config › Controles).
- **Não implementado no motor** (marcado na UI): combustível real, retrovisores, multiplayer autoritativo, modo energético.
