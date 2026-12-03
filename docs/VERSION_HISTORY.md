# VERSION_HISTORY — Apex Rush

Este documento reúne o histórico de versões do projeto, incluindo a fase
anterior ao que está verificado em `docs/CHANGELOG.md`.

**Importante sobre a numeração:** o último commit registrado no GitHub antes
desta atualização foi a **V40 — Individual Tyre Wear**. Durante o
desenvolvimento a numeração foi reorganizada, e a versão atual **V12.13 —
Multiplayer & Engine Foundation Alpha** é posterior à V40, não uma regressão. A mudança de
esquema de versionamento reflete uma nova etapa do projeto (migração para
Vite/ES Modules, assets externos, física em passo fixo), não uma perda de
trabalho.

## O que é verificado vs. relatado

- `docs/CHANGELOG.md` (V10.1 → V12.13): texto técnico original presente nos
  READMEs de cada snapshot entregue, verbatim. Cada entrada já documenta o
  que mudou, o que foi testado e o que ficou pendente.
- Este arquivo, para a fase V5.5 → V6.12 e V7.0 → V9.x: relato do autor
  (Felipe) sobre o desenvolvimento nesse período. Não há, neste ambiente,
  os snapshots/HTML individuais dessas versões para conferir diff a diff —
  por isso esta seção é descritiva, não um changelog técnico linha a linha.
  Quando esses arquivos estiverem disponíveis, esta seção deve ser
  substituída por entradas verificadas.

## Fase 1 — Modelos 3D, física visual e interface (V5.5–V6.12)

| Versão | Principais alterações (relato) |
|---|---|
| V5.5 | Correção da suspensão e transferência visual de peso na aceleração e frenagem. |
| V5.6 | Rodas independentes, suspensão articulada, asas ajustáveis, DRS modular, restauração do FOV. |
| V5.7 | Identidade das seis equipes, pilotos, pinturas, patrocinadores e capacetes. |
| V5.8 | Correção da HUD, menu de pausa, acesso ao cockpit, integração do Race Control. |
| V5.9 | Reformulação dos menus e integração inicial do Claude Design. |
| V5.10 | Revisões intermediárias da interface. |
| V6.0 | Experiência de paddock e seleção de equipes. |
| V6.1 | Ambientação das garagens. |
| V6.2 | Reformulação da HUD, menus e comandos de box. |
| V6.3 | Modularização dos carros, pilotos e mecânicos. |
| V6.4 | Acabamento dos carros e posicionamento do piloto. |
| V6.5 | Otimização estrutural e desempenho. |
| V6.6–V6.7 | Revisões intermediárias de estabilidade e modelos. |
| V6.8–V6.10 | Refinamento dos danos, desprendimento de componentes e efeitos de colisão. |
| V6.11 | Correção dos pneus, suspensão duplicada e simplificação visual do céu. |
| V6.12 | Desprendimento integral das asas, reparos e diagnóstico de danos. |

## Fase 2 — Arquitetura e motor gráfico (V7.0–V11.0)

| Versão | Principais alterações (relato) |
|---|---|
| V7.0 | Migração do HTML único para Vite, ES Modules, CSS separado, assets externos, scheduler centralizado. |
| V10.0 RC1 | Física em passo fixo de 120 Hz, interpolação visual, clima progressivo, LOD, Docker. |
| V10.1–V10.6 | Ver `docs/CHANGELOG.md` — conteúdo verificado a partir daqui. |
| V10.7–V11.0 | Otimização de texturas, geometria, materiais, iluminação e diagnóstico de GPU. |

A V10.0 consolidou etapas intermediárias da V7.0; não há versões V8/V9
independentes a reconstruir — o autor confirma que esses números foram
pulados, não perdidos.

## Fase 3 e 4 — ver `docs/CHANGELOG.md`

A partir da V11.1 o conteúdo técnico de cada versão está verificado e
documentado em `docs/CHANGELOG.md` (extraído dos READMEs reais de cada
entrega): materiais PBR, iluminação HDRI, animações Mixamo, volante,
retrovisores, danos estruturais, IA competitiva, ciclo de vida de sessão,
na V12.7 o multiplayer por salas, na V12.8 o setup do carro (asas por
eixo, pressão máxima de freio, freio-motor), na V12.9 o diferencial em
aceleração/desaceleração, na V12.10 a suspensão por eixo (molas,
barras, altura nominal e amortecimento), na V12.10.1 a classificação em
etapas (Q1/Q2/Q3, volta inválida, intervalos), na V12.11, as pressões
frias individuais por pneu, cambagem e divergência/convergência e, na
V12.12, a garagem de engenharia (presets, biblioteca local de setups e
reaproveitamento do plano climático entre os intervalos de classificação)
e, na V12.13, as regras de setup fixo/livre na sala, a identificação de
pilotos e a classificação centralizada no servidor, além da extração da
categoria de física e do catálogo de traçados para módulos próprios.

## Evolução em números (relato do autor, não medição controlada)

- HTML original: ~51,27 MB → HTML pós-modularização (V7.0): ~12 KB (assets
  passam a carregar separadamente).
- Física: passo fixo de 120 Hz.
- Volante: 332.248 triângulos (original) → 211.359 (V11.6) → 167.442
  (V12.5) — redução de ~49,6%, citada também em `docs/CHANGELOG.md`.
- FPS no NUC de referência: evolução relatada de V11.1 → V11.5.2 → V12.2,
  mas os testes usaram pistas/condições diferentes entre si — **não é um
  benchmark controlado**, segundo o próprio autor.

## Estado atual

**Versão:** V12.13 — Multiplayer & Engine Foundation Alpha (03/12/2026).
Produção segue na V12.7 até as entregas serem homologadas.
**Multiplayer:** salas privadas, convite por link, 1×1, largada
sincronizada, hospedado em `apexrush.duckdns.org` (Oracle Cloud + Caddy).
Protocolo bumped para 12.13 — clientes nas versões anteriores precisam
recarregar. Setup fixo (24 parâmetros equalizados, balanço de freio
bloqueado em corrida) ou livre (setup individual validado no servidor);
identificação de pilotos com nomes duplicados diferenciados; classificação
de corrida (posição e distância relativa) calculada no servidor a partir
dos últimos snapshots, com resultado final imutável a partir do primeiro
reporte de cada cliente.
**Fundação de motor:** categoria de física (Fórmula) e catálogo dos dez
traçados oficiais extraídos para módulos próprios
(`src/categories/formula.js`, `src/categories/registry.js`,
`src/track/catalog.js`), consumidos pelo cliente e por um contrato
compartilhado com o servidor (`server/race-config.json`).
**Setup:** asas por eixo (aero independente), quatro pressões frias
independentes, cambagem e divergência/convergência por eixo, balanço e
pressão máxima de freio, freio-motor, diferencial em aceleração/
desaceleração, suspensão por eixo (molas, barras, altura nominal,
amortecimento) — vinte e quatro parâmetros validados em
`src/physics/setup-engine.js`, `src/physics/tyre-setup.js`,
`src/physics/differential.js` e `src/physics/suspension-setup.js`.
**Classificação (etapas):** Q1/Q2/Q3 com eliminação 12→8→6, volta inválida
por limites de pista/pit lane, bandeirada com limite de retorno, intervalos
entre etapas — `src/core/qualifying.js`.
**Garagem:** seis presets gerais, recomendação por circuito, biblioteca
local de até 100 setups (salvar/carregar/renomear/duplicar/excluir/
comparar, exportação e importação em JSON validado), plano climático
preparado antes da sessão e reaproveitado, controles acessíveis durante
os intervalos de classificação — `src/core/setup-library.js`,
`src/ui/screens/engineering.js`.
**Pendente:** colisão entre jogadores online, reconexão automática,
sincronização completa de danos, anticheat, categoria GT3/GT4 jogável.

## Roadmap

Ver `docs/SPRINT-2026-12-02-a-09.md` para o planejamento diário até
09/12/2026 (candidato a V13.0).

| Versão | Objetivo | Status |
|---|---|---|
| V12.8 | Setup foundation (asas por eixo, freio, freio-motor) | Publicado e testado |
| V12.9 | Transmission — diferencial em aceleração/desaceleração | Publicado e testado |
| V12.10 | Suspension — molas, barras, altura, zebras e contato | Publicado e testado |
| V12.10.1 | Qualifying — Q1/Q2/Q3, volta inválida, intervalos | Publicado e testado |
| V12.11 | Tyre Setup — pressões individuais, cambagem, divergência | Publicado e testado |
| V12.12 | Garage — presets, salvar por circuito, exportar/importar | Publicado e testado |
| V12.13 | Multiplayer & Engine Foundation — setup fixo/livre, identificação, classificação no servidor | Publicado e testado |
| V12.14 | RC — regressão, benchmark NUC, corrida 1×1, rollback | Planejado |
| V13.0 | Primeira Beta (candidata, condicionada aos critérios de aceite) | Planejado |

## Sobre os commits no Git

A sugestão original era recriar um commit por marco (`feat(models): ...`,
`feat(multiplayer): ...` etc.) cobrindo toda a fase V5–V12. Isso não foi
feito dessa forma: commitar mensagens "feat/fix" sem um diff real por trás
seria fabricar histórico. Em vez disso, os commits criados usam snapshots
completos de cada versão, em ordem cronológica, cada um com o estado real
daquele ponto do projeto.

Snapshots completos recebidos e commitados, em ordem: V11.5 Pit Service,
V11.5.2 Cockpit Performance, V11.6 Render Performance, V11.7 Rear View,
V12.0 Stability, V12.1 Frame Pacing, V12.2 Driver Dynamics, V12.3
Racecraft, V12.4 Circuit Budget, V12.5 Cockpit Articulation, V12.6 Session
Lifecycle, V12.7 Online Rooms. Todos os hashes SHA-256 dos pacotes V11.6→
V12.7 foram conferidos contra o manifesto fornecido antes da extração e
do commit. O patch V11.1→V11.5.1 (`.pyz`) não foi aplicado por exigir o
checkout exato da V11.1 (que não está disponível aqui) para validar os
hashes.

A V12.8 é a primeira entrega commitada em granularidade por funcionalidade
em vez de snapshot único: o diff real entre V12.7 e V12.8 foi dividido nos
5 commits sugeridos pelo próprio autor (`feat(physics)`, `feat(garage)`,
`feat(diagnostics)`, `test(setup)`, `docs`), cada um aplicando apenas os
trechos reais correspondentes — sem invenção de conteúdo entre commits.
