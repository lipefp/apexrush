# 3. Telas, fluxos e navegação

## Mapa de navegação
```
Inicialização → PADDOCK ─┬─ Equipes ─ Circuitos ─ Garagem ─ Sessão (HUD) ─ Resultados ─┐
                         ├─ Campeonato                                                   │
                         ├─ Multiplayer (experimental)                                   │
                         └─ Configurações  ←──────── Pausa (Configurações/HUD/Controles)  │
          ↑──────────────────────────── retorno ao paddock ───────────────────────────────┘
```
Barra superior persistente: Paddock · Equipes · Circuitos · Garagem · Campeonato · Multiplayer · Config. Ação principal: **Iniciar fim de semana**.

## Fluxos
- **Treino/Classificação**: Garagem (setup) → "Sair dos boxes" → HUD sem largada → saída pelos boxes → Resultados (tempos/setores).
- **Corrida**: Garagem → "Ir para o grid" → HUD com 4 estados (preparação · grid · luzes 1–5 · apagou) vindos da sessão → Resultados.
- **Pit stop**: `X` → pedido (composto, confirmação, danos) → durante (tempo, 4 rodas, reparo) → concluído (novo composto, estado do carro).
- **Pausa**: `P/Esc` → Continuar · Configurações · Ajustar HUD · Remapear · Reiniciar · Retornar (com confirmação). Sem blur; escurecimento 45%.
- **Rádio**: `B` → categorias Carro/Corrida/Pista → pergunta → resposta temporária (6 s).

## Especificação por tela
Formato: Objetivo · Hierarquia · Componentes · Interações · Responsivo · Estados · Dados · Desempenho.

### Paddock (`ui/screens/Paddock`)
- **Objetivo**: situar o jogador e iniciar o fim de semana. **Hierarquia**: nome da equipe → próximo evento → CTA → secundários → trilha do fim de semana.
- **Componentes**: nav, CTA primário, botões secundários, Trilha. **Interações**: CTA → Equipes; arrastar a câmera 3D permanece do motor.
- **Responsivo**: painel à esquerda ≤ 36% da largura; cena livre. **Estados**: Multiplayer = EXPERIMENTAL. **Dados**: equipe, circuito e sessão selecionados. **Desempenho**: sem DOM animado; a cena é o único elemento vivo.

### Equipes (`Teams`)
- **Objetivo**: escolher garagem; a câmera percorre o pit lane. **Hierarquia**: carro/câmera (protagonistas) → nome+overall → abas → atributos → pilotos → patrocinador → confirmar.
- **Componentes**: abas de equipe, barras de atributo, linhas de piloto, mapa do pit lane (marcador da câmera). **Interações**: A/D ou setas; clique na aba; Confirmar.
- **Estados**: atributos indisponíveis = hachura + "ler do motor" (só Aurora tem valores no protótipo; não inventei atributos). **Dados**: `teams[]` (id, nome, cor, overall, motor, aero, confiabilidade, estratégia, pilotos, patrocinador). **Desempenho**: troca de equipe atualiza ~30 nós.

### Circuitos (`Circuits`)
- **Objetivo**: escolher pista de forma compacta. **Hierarquia**: traçado → nome → extensão/curvas/dificuldade/voltas/melhor local → voltas, clima, horário.
- **Componentes**: lista de 10, mapa SVG, grade de dados, seletores segmentados. **Interações**: ↑↓, clique; segmentados.
- **Estados**: dado ausente → `—`; melhor tempo local → `—` (sem recordes inventados). **Dados**: polilinha do traçado do jogo (`track.centerline`), metadados. **Desempenho**: 1 `<path>` por pista; **sem cena 3D por circuito**. *O traçado do protótipo é procedural (DEMO).*

### Garagem + monitor de engenharia (`Garage`)
- **Objetivo**: preparar o carro dentro do cockpit, olhando o monitor físico. **Hierarquia**: sessão → setup (4 ajustes + composto) → comportamento estimado → ação.
- **Monitor**: moldura de plástico escuro com alça, 2 hastes até o assoalho, LED de status e marca da equipe — **textura de UI atualizada sob demanda** (`CanvasTexture`/HTML→textura só ao mudar valor) ou plano com `CSS3DObject`.
- **Ajustes (dados reais)**: asa diant./tras. 1–11 · pressão 19–26 psi · balanço de freio 45–60% · composto S/M/H/I/W. Cada um com explicação curta de impacto.
- **Visualizações**: equilíbrio aero (frente/trás), carga total, posição do balanço de freio e da pressão na faixa; tendência aerodinâmica. São **indicativas** (marcadas), derivadas só dos valores de setup.
- **Conceito futuro (desabilitado)**: suspensão, diferencial, combustível.
- **Estados**: "Treino/Classificação: saída pelos boxes" × "Corrida: grid + largada" — rótulo do botão muda. **Volante 3D**: placeholder, intocado.

### HUD de corrida (`ui/hud/*`)
Hierarquia: essencial (posição, volta, tempo, bandeiras, marcha, velocidade, ERS, DRS) → secundária (torre, gaps, delta, melhor volta, setores, composto, minimapa) → sob demanda (MFD, rádio, pit).
Posições (desenho 1920×1080, margem 40): torre e delta à esquerda-topo · sessão+Race Control no topo central · minimapa+pausa no topo direito · rádio embaixo à esquerda · MFD à direita (painel 540×660) · telemetria embaixo (T-Cam centro, Perseguição direita). **Centro livre.**
| Câmera | Mostra | Não mostra |
|---|---|---|
| Cockpit | torre 6 linhas, sessão, Race Control, minimapa, rádio/MFD sob demanda | velocidade/marcha/RPM (já no volante 3D); FOV 58° preservado |
| T-Cam | + painel horizontal: marcha, km/h, RPM, ERS, DRS, 4 pneus; torre 8 linhas, delta e setores | — |
| Perseguição | + cluster inferior direito (km/h, marcha, ERS, DRS, pneus); torre 10 linhas | cluster não cobre carro/rodas |
**Torre por modo**: Corrida = posição, equipe, TLA, intervalo, pneu, estado (PIT/VR/OUT) · Treino = melhor tempo · Classificação = tempo e posição, **sem diferença por distância**.
**Race Control**: chip compacto sempre; notificação 4,5 s para ocorrência; sete estados (pista livre, amarela, SC, limites, penalidade, final, quadriculada). Nunca sobrepõe torre, minimapa ou rádio.
**Largada**: luzes refletem `session.startState` (0–5 + apagou); sem contagem própria.

### MFD (`HudMfd`)
Abas: Pneus · Danos · Estratégia · Energia · Clima. `V` abre/fecha; `◂ ▸` troca; `Esc` fecha. 
- **Pneus**: diagrama superior, 4 cartões (°C, desgaste %, **vida restante %**, pressão relativa, condição). Desgaste ≠ vida restante, explicado no rodapé.
- **Danos**: silhueta técnica original, 9 peças, 5 estados (— L M G ✕) = símbolo + contorno + texto; asa perdida = contorno tracejado e ✕.
- **Estratégia**: composto atual/próximo, solicitar box, condição, avisos, recomendação **sem combustível**.
- **Energia**: ERS, estado (recuperando/neutro/implantando), DRS (fechado/disponível/aberto); "modo energético" desabilitado enquanto não suportado.
- **Clima**: condição, intensidade, umidade da pista, previsão em 4 passos, composto recomendado, transição gradual explícita.

### Rádio (`HudRadio`)
`B` abre; três categorias (Carro · Corrida · Pista) reduzem a lista a ≤ 5 itens; `Enter` pergunta; resposta em cartão discreto 6 s. "Combustível" visível e **INDISPONÍVEL**. Sem avatar nem locutor.

### Resultados (`Results`) · Campeonato (`Champ`)
Resultados muda por sessão (Corrida: posição, tempo, melhor volta, penalidades, pontos · Treino: melhores tempos, setores, ritmo, voltas · Classificação: posição, melhor tempo, diferença). Campeonato: Pilotos/Equipes/Calendário, próxima etapa, **estado vazio** "Sem resultados anteriores" (pontuação 0). Dados de demonstração marcados.

### Configurações (`Settings`)
9 categorias: Gráficos, Áudio, Gameplay, Assistências, Controles, Câmeras, HUD (por câmera), Acessibilidade, Diagnóstico (benchmark V10.1). Controles mostram o mapeamento **atual, sem alterações**. FOV do cockpit: informativo 58°.

### Estados alternativos
Carregando (`⋯`), erro (`✕` + borda), indisponível (hachura), vazio (borda tracejada + explicação), confirmação de abandono (modal estreito, botão destrutivo contornado), multiplayer sem salas.

## Responsividade
Ver `README.md`. Resoluções-alvo: 1920×1080 (referência), 2560×1440 (escala 1,33), 1600×900 (0,83), 1366×768 (0,71), ultrawide (ancoragem lateral; tabelas limitadas a 1792 px de desenho). Nenhum painel ultrapassa a viewport: todos ancorados a bordas com `overflow: hidden/auto`.
