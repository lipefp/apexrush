# CHANGELOG — Apex Rush

Histórico técnico verificado, extraído do conteúdo real do README e dos
registros de cada versão (sem reconstrução ou invenção). Ordem cronológica,
da mais antiga para a mais recente.

> Cobre V10.1 até V12.13. Versões anteriores (fase V5.x–V9.x) não têm
> snapshot disponível neste repositório para verificação linha a linha —
> ver `docs/VERSION_HISTORY.md` para o relato do autor sobre essa fase.

---

# Apex Rush V10.6 — Season Alpha

## V10.6 — Circuitos, sessões e campeonato

- Novo módulo `src/ui/screens/season.js` e tema `src/ui/theme/season.css`, inspirados nas telas Circuits, Results, Champ e Settings do design enviado. Nenhuma dependência, timer ou cena gráfica nova.
- Circuitos: traçado derivado do spline existente, extensão e curvas estimadas, voltas da pista selecionada (corrigido), recorde local e condições configuradas. Trocar de pista continua recarregando a página, como nas versões anteriores.
- Resultados: corrida com tempo de chegada incluindo penalidade, pontos indicativos e indicação de adversários em pista; treino/classificação capturados antes do reset ao encerrar no box, com melhor volta, diferenças, setores pessoais e voltas completas. Classificação usa os tempos e a ordem registrados pelo motor. Não há histórico permanente de sessões livres nem substituição do algoritmo de classificação/pontuação do campeonato.
- Campeonato: tabelas e calendário baseados no save existente, nomes associados à equipe da temporada e chave `VOCÊ` para ler a pontuação do jogador, mesmo que a equipe selecionada fora do campeonato seja outra. Pontuação da corrida na tela é indicativa; a tabela do campeonato é a referência persistida.
- Configurações agrupadas, teclas atuais do motor e botões existentes de edição e reset da HUD e F10. Remapeamento permanece no menu de pausa. Créditos dos recursos mantidos.
- Testes: `npm test` passa (17 assets, física isolada, clima, contato, terreno, UI, MFD, garagem e novas telas). Chromium isolado com dados de teste: 5 estados de tela × 4 resoluções (1024×600, 1366×768, 1920×1080, 2560×1440), sem overflow horizontal do painel. Não é teste de gameplay, persistência completa do campeonato, desempenho WebGL ou build Vite. Nenhuma alteração nos coeficientes físicos ou resolução.
- Próxima etapa: refinamento artístico dos circuitos e assets de cenário, com benchmark na GPU integrada.


Integração incremental do Design System V1 sobre a V10.4. Os 17 assets originais e o motor de corrida foram mantidos.

## Novidades
- `src/ui/screens/paddock.js`: tela de entrada com equipe e circuito atuais, resumo de grid e atalhos; seleção de equipes com overall, quatro atributos, pilotos, patrocinador e cores reais. Mantém as seis garagens e o travelling da câmera original.
- `src/ui/screens/garage.js` e `src/ui/theme/garage.css`: monitor de engenharia com duas colunas, controles de asa dianteira/traseira, pressão, balanço de freio e cinco compostos. Indicadores usam os fatores reais de setupGrip/setupTop/setupWear e o índice de carga do motor; são estimativas relativas, não telemetria ou previsão de comportamento físico. Mantém IDs apxV_* e apxDerived e delegação de eventos existentes.
- Sessões de treino, classificação e corrida com ações e informações específicas. Fluxos de spawn/box/grid e largada permanecem no motor anterior.
- Monitor físico 3D mais largo, projeção pelas quatro extremidades e atualização das variáveis CSS somente quando o retângulo arredondado muda. FOV da câmera de garagem alinhado aos 58° do cockpit; roda/volante existente preservado. Projeção HTML aproximada em retângulo, não uma textura renderizada na geometria. Painel possui rolagem em resoluções menores.
- Nenhum timer ou rAF adicional. Evita copiar a transformação do volante em frames externos à garagem. Sem redução dinâmica de resolução.
- O design usa fontes do sistema, sem dependências do runtime do Claude nem dados de demonstração. Não altera física, MFD, rádio, IA, circuitos ou modelos GLB.

## Executar no Windows
Extraia o ZIP, entre na pasta que contém package.json, execute `npm.cmd install` e `npm.cmd run dev`. Acesse o endereço exibido pelo Vite. Alternativa: `npm.cmd run cdn` (precisa de internet para Three.js).

## Validação
`npm test` (inclui teste de telas e contratos de ação). Chromium isolado com adaptador de teste: limites de tela/ausência de overflow horizontal, seleção de sessão e composto, atualização do slider e estimativa em 1920×1080, 1366×768, 1024×600. Não é teste integrado de WebGL, do alinhamento real do monitor, da câmera em movimento ou do FPS. A largura projetada foi simulada no teste DOM. A próxima etapa deve validar visualmente paddock, garagem e saída para cada sessão na máquina de referência.

Pendentes: menus/resultados, direção de arte, tratamento dos assets, memória e validação integrada.

---

# Apex Rush V10.4 — MFD Alpha

Integração incremental do Design System V1 sobre a V10.3. O motor, modelos, física, câmeras e volante não foram substituídos.

## Novidades
- MFD em `src/ui/hud/mfd.js` e `src/ui/theme/mfd.css`: cinco páginas, DOM criado uma vez, campos atualizados apenas quando o painel está aberto (150 ms pelo scheduler existente). A temperatura e desgaste vêm do solver; pressão é relativa e não uma medida de PSI. O SVG dos pneus vem do pacote de design; o diagrama de danos usa peças identificadas por estado real. A perda completa da asa é indicada pelo conjunto desprendido no modelo, não apenas pelo percentual de dano.
- V (ou tecla remapeada de telemetria) abre/fecha o MFD; PageUp/PageDown ou abas mudam a página; Esc fecha. W/A/S/D e os demais controles continuam livres. A telemetria central antiga e os indicadores sintéticos de pneus foram substituídos; freio e balanço permanecem acessíveis na página Energia. F10 continua sendo o diagnóstico técnico.
- B abre rádio, setas esquerda/direita percorrem Carro/Ritmo/Sessão; cima/baixo selecionam perguntas e Enter confirma. X abre estratégia/box como antes. O MFD também escolhe o próximo composto e solicita/cancela a parada pelo mesmo estado do motor. Não há simulação de combustível nesta entrega. Não abre MFD e rádio ao mesmo tempo; fecha em pausa/menu.
- O layout é CSS/DOM, sem novo canvas, rAF ou timer periódico. O antigo radio ainda tem um timeout único de resposta e parte do código de integração no game.js. O antigo identificador tyrePanel permanece como compatibilidade do editor de HUD, mas o novo MFD tem posição própria, sem herdar os ajustes de posição do painel legado.
- Testes: `npm test`; Chromium isolado com dados de teste confirmou as cinco páginas, botões, seleção de composto, solicitação de parada, fechamento, descarte e limites de tela em 1366×768, 1920×1080 e 1024×600. Não representa teste integrado da corrida, teclado real no motor ou ganho de FPS.
- Windows: extraia o ZIP, entre na pasta com package.json, `npm.cmd install` e `npm.cmd run dev`. Alternativa `npm.cmd run cdn`.
- Pendentes: validação de gameplay, paddock/garagem, menus/resultados, assets e direção artística dos circuitos, otimização estrutural do motor. Sem promessa de 60 FPS estáveis até medir.

---

# Apex Rush V10.3 — UI Alpha (primeira integração do design)

- Porta a paleta, a linguagem broadcast angular, o contraste e a torre de classificação do Design System V1 sem importar `support.js` nem a simulação de demonstração.
- Torre modular em `src/ui/hud/tower.js`, chamada pelo loop existente, reutiliza nós de DOM; mantém IDs e campos reais, preferências de visibilidade e nomes de pilotos. Nenhum loop adicional.
- Estilos em `src/ui/theme/`; fontes locais do sistema nesta etapa, sem download externo. SVGs do designer em `public/ui-icons/` disponíveis para próximas etapas, ainda não ligados ao MFD. Documentos originais em `docs/design/` (especificações, não funcionalidades implementadas).
- Física, clima, carros, câmera, volante, circuitos e assets originais preservados. Os módulos de MFD, rádio, monitor e telas completas serão portados separadamente; não incluímos backgrounds nem dados fictícios do protótipo.
- Testes: `npm test`; gameplay WebGL, custo de UI e FPS ainda precisam ser medidos no computador de referência. Não representa conclusão do redesign.
- Windows: extraia, entre na pasta que contém `package.json`, execute `npm.cmd install` e `npm.cmd run dev`. Alternativa: `npm.cmd run cdn`.

---

# Apex Rush V10.2 — Track Alpha

## Mudanças nesta versão

- Asfalto procedural com textura determinística e granulação fina; marcas de borracha integradas à textura opaca, removendo duas faixas transparentes que cobriam o circuito. Pit lane recebe UV em escala métrica e textura sem borracha. Chuva afeta os dois materiais.
- Zebras, brita e pintura deixam de sobrepor as entradas/saídas do pit lane quando há interseção. Não altera limites da pista, curva, elevação física, grip, pneus ou carros.
- Terreno com relevo dividido em setores indexados de até 48 × 48 células (240 m); permite frustum culling por setor. Alturas e diagonais originais preservadas; normais compartilhadas nas costuras. O número total de triângulos não caiu; a vantagem depende dos setores visíveis.
- Arquibancadas e garagens: degraus, pneus empilhados e elementos estáticos repetidos usam InstancedMesh; sombras concentradas nas estruturas grandes. O público, equipes e mecânicos existentes permanecem.
- F10: `circuit` identifica pista/setor e quantidade de blocos do terreno; `benchmark.current.byZone` registra picos por setor ou pit lane. `over25ms` e `over50ms` são acumulados desde o início da sessão; `windowOver25ms` e `windowOver50ms` referem-se à janela dos últimos 3600 quadros. Não confundir os dois.
- Resolução não foi reduzida. Não há medição de FPS nesta entrega: comparar na mesma pista, câmera, resolução, clima e quantidade de carros. Usar F10 após largada e pelo menos uma volta completa. Fechar painel durante a medição.
- Testes unitários do terreno e da textura, integridade dos assets e regressões existentes aprovados; renderização WebGL ainda não validada. Compressão GLB, LOD decimado, novos assets externos e remodelagem artística dos circuitos permanecem pendentes.

## Assets desejados para a etapa de direção de arte

Preferência por recursos com licença explícita de redistribuição comercial (CC0 ou CC BY, incluindo atribuição). GLB em metros, pivôs coerentes, texturas compactas e LODs. Sugestões: asfalto PBR seamless com base color, normal e roughness 1K–2K; barreiras de concreto/Tecpro e guard rails modulares com 2–3 LODs; módulos de arquibancada sem público individual, garagens e mobiliário de box. Para UI, manter o volante e cockpit; referências ou arquivos editáveis de HUD de transmissão, MFD e rádio são úteis, mas não bloqueiam esta versão.

---

# Mudanças V10.1

- Corrige dupla penalização térmica do jogador: temperatura individual é o único fator térmico aplicado à aderência; mantém compostos, desgaste, dano e clima. Curvas calibradas para gameplay, não validadas em corrida.
- Contato visual dos pneus com o terreno calculado a partir da seção da borracha e da matriz de transformação real após animação e danos; aplicado ao jogador e IA próxima com rodas íntegras. O solver continua planar, não é uma simulação física 3D de suspensão.
- F10 inclui `benchmark` (histórico de até 24 sessões com amostras de corrida, FPS médio e pior intervalo, P95/P99 da janela de 3600 quadros, picos de chamadas/geometrias/texturas) e `tyreContact` com temperaturas, pressão, aderência e correção de altura. Conta erros recuperados no loop.
- Testes: mesma pista, resolução, câmera e grid, clima seco. Rode pelo menos 30 s em cada sessão. Reinicie 20 vezes sem recarregar a página; compare primeira/última/maior contagem em `benchmark.previous` e `current`. Exporte F10. Repita em chuva depois. Os valores são medições locais do navegador, não VRAM em bytes nem benchmark controlado automático.
- Não houve build Vite nem gameplay validado nesta entrega. O monólito ainda existe; compressão e decimação offline, descarte e extração de outros sistemas continuam pendentes. Não reduz resolução.

---

# Apex Rush V10.1 — Alpha técnico

Entrega consolidada baseada na V7.0 funcional. O número V10.0 segue a solicitação de pular versões intermediárias; este é um alpha técnico, não um release candidate homologado. Não inclui todos os itens do roadmap original. Three.js/WebGL permanece como motor.

## Executar

Node.js 22 LTS recomendado. Extraia o ZIP, entre na pasta e execute:

```sh
npm install
npm run dev
```

Abra o endereço indicado (geralmente http://localhost:5173). Alternativa sem dependências npm, mas com internet para a CDN Three.js: `npm run cdn`, http://localhost:4173. Não abra o HTML por file://.

## Novidades implementadas

- Núcleo `src/core/fixed-step.js`: acumulador de 60 Hz, dois subpassos de física de 120 Hz, limite de recuperação após travadas, interpolação de posição/ângulo apenas durante a renderização e restauração das coordenadas físicas antes dos demais sistemas. A leitura do gamepad é feita por frame, não por subpasso. Temperatura, ERS e temporizador da classificação passam ao tick fixo, assim como amostragem do ghost. Ainda há rotinas legadas de apresentação e entrada fora do núcleo; não há garantia de determinismo total.
- Clima `src/core/weather.js`: modo seco como padrão para novos jogadores (configurações anteriores respeitadas); modo variável amostra uma previsão por sessão; aviso no rádio 35 s antes de mudança, chuva cresce em 45 s, água na pista aumenta e seca separadamente. Histerese para classificação de pista molhada, aderência proporcional à umidade e rádio com previsão. O reinício repõe o clima inicial da sessão. Uma camada de chuva, com quantidade de partículas proporcional à intensidade. Chuva não é sincronizada entre clientes multiplayer nesta entrega.
- `src/render/batched-lod.js`: geometria distante agrupada por material a partir do GLB original, com compartilhamento de buffers e materiais por equipe. Peças muito pequenas são omitidas neste nível, mas não há decimação geométrica geral. Modelo modular completo volta ao se aproximar; carros danificados continuam completos para preservar peças quebradas. O agrupamento falha de modo seguro, mantendo o modelo original.
- Remoção de luzes pontuais redundantes por carro, menor clonagem de materiais na pintura, reutilização de materiais de pintura pertencentes a cada modelo, eliminação do carregamento do modelo legado não usado. Sem reduzir resolução adaptativamente.
- Dano: HUD consulta sistema real por componente; remoção do detector duplicado de acidentes por queda de velocidade; recuperação visual imediata ao reparar. Sistema de quebra da asa da V6.12 preservado.
- F10: informações sobre ticks, tempo descartado após travadas, clima e lotes de LOD, além de frame time, chamadas e memória.
- 17 assets originais separados, scheduler centralizado, garagens, volante e controles preservados.

## Validar

`npm test` verifica integridade dos 17 assets, sintaxe, scheduler, acumulador com cadências de 30 a 240 Hz usando um solver de teste isolado, pausa e limite de recuperação, e transições meteorológicas. Não mede FPS, não testa o solver completo nem executa WebGL. O acesso ao registro npm estava indisponível no ambiente de criação; build Vite e gameplay não foram verificados.

Teste sugerido: mesma pista, grid, câmera e resolução da V7.0; pressione F10, copie relatório após duas voltas; faça 20 reinícios e compare geometrias/texturas. Teste também uma sessão em clima variável, impactos fortes e reparo no box.

## Produção (opcional, ainda não testada)

`npm run build` gera `dist/`. O Dockerfile multi-stage permite construir uma imagem estática para o VPS:

```sh
docker build -t apex-rush:10.0-rc1 .
docker run --rm -p 8080:80 apex-rush:10.0-rc1
```

O servidor de multiplayer existente não faz parte deste pacote. O Dockerfile não instala TLS nem configura DuckDNS; não é uma implantação automática. O build depende de acesso ao npm. Não há lockfile gerado neste ambiente.

## Ainda pendente para homologar a beta

- Modularização integral do `game.js`, ciclo de vida completo de cena e teste real de vazamentos após reinícios. A troca de circuito ainda recarrega a página.
- Compressão Draco/Meshopt/KTX2, streaming por circuito e benchmark do LOD real; modelo distante agrupado ainda precisa de validação visual.
- Retrovisores funcionais, novos rigs/animações, HDR externo, acabamento dos circuitos e HUD, consumo físico de combustível.
- Sincronização autoritativa de multiplayer, validação de replay e ranking, testes de colisões e de 60 FPS em hardware real.

Não considerar uma versão pública final sem testar essas áreas. O código legado permanece por compatibilidade; não foi substituído integralmente.

---

# Apex Rush V12.13 — Multiplayer & Engine Foundation Alpha

## Rede
- Base: V12.12 Engineering Garage Alpha. Protocolo sobe para 12.13; servidor e os dois clientes precisam da mesma versão.
- Setup fixo: 24 parâmetros equilibrados para ambos os pilotos, balanço de freio bloqueado em corrida. Setup livre: configuração individual validada no servidor e aplicada na largada, balanço de freio ainda ajustável no cockpit. Assistências, equipe e pneus não são equalizados pelo setup fixo. Setup local original é restaurado ao sair da sala.
- Identificação: ID atribuído pelo servidor, nomes duplicados recebem sufixo diferenciador, cores de identificação na HUD. A pintura da equipe não é trocada por uma pintura de rede.
- Classificação calculada pelo servidor a partir dos últimos snapshots — posição e distância relativa em metros, com número de revisão crescente para evitar dados obsoletos. Distância é aproximada, não intervalo de cronometragem preciso. O primeiro resultado reportado por cada cliente fica congelado; ordem final por tempo mais penalidade.
- Física e detecção de chegada continuam locais; o servidor verifica formato e limites, não é anticheat.

## Fundação de motor
- `src/categories/formula.js` e `src/categories/registry.js`: parâmetros de física e compostos da categoria Fórmula extraídos para um módulo próprio, consumido pelo jogo. Nenhum coeficiente foi recalibrado.
- `src/track/catalog.js`: os dez traçados oficiais e seus IDs extraídos para um módulo próprio, na mesma ordem e com as mesmas coordenadas de antes.
- `server/race-config.json`: contrato único de parâmetros de setup e voltas por pista, consumido pelo cliente e pelo servidor.
- `src/net/classification.js`: ordem de corrida e cálculo de distância da rede isolados em funções próprias, compartilhadas entre HUD e tela de resultado.

## Testes
- `npm test`: 34 scripts aprovados, incluindo o novo contrato de categoria/pista e a configuração compartilhada do servidor.
- `python3 tests/online-server.py`: aprovado — setup fixo e livre, validação, identificação e resultado compartilhado com penalidade; tempo final imutável.
- `npm run build`: bloqueado por ausência do Vite no ambiente; não é falha verificada do código.

---

# Apex Rush V12.12 — Engineering Garage Alpha

## Garagem
- Base: V12.11 Tyre Setup Alpha. A calibração neutra e os 24 parâmetros anteriores permanecem; nenhum modelo 3D, resolução ou coeficiente de física foi alterado.
- Seis presets gerais (equilibrado, velocidade máxima, alta carga, tração/frenagem, chuva, preservação dos pneus), pontos de partida não calibrados em pista.
- Recomendação por circuito para os dez traçados existentes, com variantes por condição e sessão; aplica-se por confirmação no botão Aplicar, sem sobrescrever o setup ao navegar.
- Controles agrupados em aerodinâmica, transmissão, freios, pressão coletiva, suspensão e pneus/geometria.
- Biblioteca local de até 100 setups, filtrada por circuito e sessão: salvar, carregar, renomear, duplicar, excluir e comparar com o setup atual. Exportação/importação em JSON v1 com validação estrita dos 24 valores e limite de 12 KB; importar aplica, salvar é ação separada. Sem sincronização em nuvem.

## Clima e classificação
- Plano climático preparado antes de entrar na pista, reaproveitado ao iniciar a sessão; mudar o modo de clima invalida a preparação.
- Previsão em 0/1/3/5/10 minutos e início estimado de Q2/Q3, com intensidade de chuva e água na pista — são projeções do modelo existente, não probabilidades estatísticas nem dados de temperatura, vento ou umidade.
- Clima continua evoluindo nos intervalos de classificação sem avançar a física do carro; monitor compacto mostra previsão, tempos da etapa anterior e permite aplicar preset ou trocar pneus para quem não foi eliminado. Sem parque fechado nem limite de jogos de pneus simulado.
- Escolha manual de pneus respeitada na largada offline molhada: o jogo avisa sobre slicks em vez de trocar automaticamente; a IA continua recebendo pneus adequados.
- Protocolo online em 12.12; não misturar clientes de versões diferentes.

## Testes
- `npm test`: 33 scripts aprovados, incluindo 60 combinações de circuito/sessão/clima, seis presets, validação de importação, persistência, escape de HTML, projeção sem alterar estado e reaproveitamento do sorteio.
- `python3 tests/online-server.py` e `node --check src/game.js`: aprovados.
- Modelo de pista única: sem previsão de fim de semana completo, incerteza probabilística ou clima online sincronizado. No campeonato, a transição automática ainda reinicia o clima.

---

# Apex Rush V12.11 — Tyre Setup Alpha

## Pneus
- Base: V12.10.1 Qualificação. Produção continua em V12.7.
- Quatro pressões frias independentes (`pfl`/`pfr`/`prl`/`prr`, 19–26 psi, passo 0,1). A pressão coletiva antiga passa a definir as quatro de uma vez; o valor exibido é a média arredondada. Saves antigos migram a pressão coletiva para as quatro, sem apagar o restante do setup.
- Cambagem dianteira/traseira (`cf`/`cr`, -3,5 a -1,0°/-2,5 a -0,5°) e divergência/convergência (`tf`/`tr`, 0–0,20°/0–0,30°, passo 0,01°). Padrões: 22 psi, -2,5/-1,5°, 0,05/0,15°.
- `src/physics/tyre-setup.js`: calibração relativa por roda (aderência, desgaste, temperatura, cambagem, divergência), cacheada na troca de setup. Fatores neutros exatamente 1, deslocamentos de temperatura neutros em 0. O comportamento antigo de pressão fora do padrão foi recalibrado de propósito.
- Monitor de engenharia com seção retrátil de pneus (oito controles), persistida no `apex_cfg` existente. F10 informa a pressão fria separada dos multiplicadores de dano, calibração e fatores medidos.
- Regras de Q1/Q2/Q3 e volta inválida mantidas da V12.10.1. Sem mudança em pistas, assets de render ou no controlador de classificação.
- Servidor e cliente passam ao protocolo 12.11. Não misturar clientes/servidor com 12.10 ou 12.7.

## Testes
- `npm test`: 32 scripts aprovados, incluindo o controlador de classificação real com dependências simuladas e os novos testes de setup de pneus (972 combinações, fatores neutros, carga assimétrica, persistência de saves antigos).
- `python3 tests/online-server.py` e `node --check src/game.js`: aprovados.
- Modelo relativo de pista única, não dados reais de pneu nem solver de contato. Ajustes de geometria não giram as rodas renderizadas, a pressão não é simulada termodinamicamente e não há novo solver físico de suspensão. Indicadores da garagem são estimativas, não telemetria.

---

# Apex Rush V12.10.1 — Qualificação (regras e classificação)

## Classificação
- Base: V12.10 Suspension Dynamics Alpha. Produção continua em V12.7.
- Classificação offline por tempo, sem penalidade em segundos por limites de pista: os quatro pneus fora da linha invalidam a volta em curso, assim como a entrada nos boxes. Voltas de saída, incompletas, em sentido inverso ou com tempo fisicamente impossível não são registradas.
- Formato completo de 8/6/5 minutos (Q1/Q2/Q3), curto de 5/4/3 minutos e volta lançada com janela de 4 minutos. 12 → 8 → 6 pilotos; pilotos sem tempo válido ficam atrás dos que têm tempo, com desempate pela ordem inicial.
- Na bandeirada, só voltas já abertas podem terminar, com limite adicional de 240 s; ninguém abre nova volta cronometrada.
- Intervalos de 30 s e 20 s com retorno automático aos boxes, pausa da simulação e botão de adiantamento. Pilotos eliminados ficam no box e não participam da física de tráfego das etapas seguintes.
- HUD identifica etapa, volta de saída, volta anulada e bandeirada. Resultados mostram tempos por etapa e diferença para a etapa final de cada piloto. F10 registra fase e tempos válidos.
- Protocolo online preservado em 12.10: a mudança atua apenas na classificação offline.

## Testes
- `npm test`: 31 scripts aprovados; o teste de classificação cobre funções puras e o controlador extraído do código real com dependências simuladas. Teste HTTP/WebSocket com clientes reais aprovado.
- Retorno automático aos boxes é uma aproximação, não simulação de todas as voltas de retorno. Validação de voltas do treino livre ainda não foi migrada para o novo controlador.

---

# Apex Rush V12.10 — Suspension Dynamics Alpha

## Suspensão
- Base: V12.9 Transmission Alpha. Produção continua em V12.7.
- Oito novos parâmetros: molas dianteira/traseira (`sf`/`sr`, 1–20, padrão 10/10), barras dianteira/traseira (`af`/`ar`, 1–15, padrão 8/8), altura nominal dianteira/traseira (`hf`/`hr`, 20–50/30–80 mm, padrão 35/55) e amortecimento em compressão/extensão (`sc`/`se`, 1–10, padrão 5/5).
- `src/physics/suspension-setup.js`: modelo relativo de suspensão por eixo, sem solver de curso ou força em cada roda. Altura nominal é um fator de referência aerodinâmica aproximado, não altera a altura geométrica real. Fatores neutros são exatamente 1.
- Integração no `stepPlayer` (aderência por eixo, resposta de guinada, balanço de frenagem) e na suspensão visual de cada roda (mola, amortecimento, arfagem e rolagem).
- Garagem com oito novos controles agrupados em um painel retrátil "Suspensão e altura". Persistência em `apex_cfg`, defaults e validação para saves antigos.
- Servidor e cliente passam ao protocolo 12.10. Não misturar versões.

## Testes
- `npm test`: 30 scripts aprovados. Teste adicional de 360 cenários neutros, efeitos limitados por eixo, simetria e proxy de altura/amortecimento.
- `python3 tests/online-server.py` e `node --check src/game.js`: aprovados.

---

# Apex Rush V12.9 — Transmission Alpha

## Diferencial
- Base: V12.8 Setup Foundation Alpha. Produção continua em V12.7.
- Dois novos parâmetros: `dp` (bloqueio em aceleração, 10–100%, padrão 50%) e `dc` (bloqueio em desaceleração, 10–100%, padrão 40%).
- `src/physics/differential.js`: modelo relativo simcade de diferencial autoblocante, sem torque/velocidade angular por roda. Em curva, maior bloqueio em aceleração aumenta moderadamente a força de tração relativa e reduz a rotação e a capacidade lateral traseira; maior bloqueio em desaceleração reduz a rotação e aumenta a estabilidade lateral traseira. Não é uma calibração real de diferencial. Fatores neutros são exatamente 1.
- Integração no `stepPlayer`, em guinada, força motriz e aderência traseira. A IA não recebe esse novo setup.
- Garagem principal e fallback com os dois sliders e descrições. Persistência em `apex_cfg`, defaults e validação para saves antigos; F10 expõe os parâmetros e os fatores calculados no último passo físico.
- Servidor e cliente passam ao protocolo 12.9. Não misturar versões.

## Testes
- `npm test`: 29 scripts aprovados. Teste adicional de 1.260 condições neutras e 2.520 combinações extremas, verificando limites, simetria, marcha a ré, reta sem carga lateral e efeitos qualitativos.
- `python3 tests/online-server.py` e `node --check src/game.js`: aprovados.

---

# Apex Rush V12.8 — Setup Foundation Alpha

## Setup do carro
- Base: V12.7 Online Rooms Alpha. A produção continua em V12.7 até homologação desta entrega.
- `src/physics/setup-engine.js`: esquema de seis parâmetros, defaults e validação de valores; funções puras.
- Asa dianteira/traseira passam a influenciar separadamente os limites de aderência de cada eixo. O delta de carga cresce com v², limitado a 1,5 vezes o delta de referência a 60 m/s — calibração simcade relativa, não simulação de aerodinâmica medida; o modelo base G0 + G1·v continua intacto.
- Mantido o modelo anterior de arrasto/velocidade máxima, pressão única dos pneus e desgaste.
- Pressão máxima de freio (70–100%, padrão 100%) limita a força solicitada ao freio; aderência e ABS continuam limitando a força efetiva. Freio-motor (1–10, padrão 5) multiplica a retenção de motor existente, não a parcela de arrasto.
- Garagem, `localStorage` e relatório F10 atualizados para os dois novos parâmetros. Saves antigos recebem defaults.
- Protocolo e servidor em 12.8: clientes na V12.7 precisam recarregar após a implantação; não misturar versões na mesma sala.
- Pendente nesta build: validação autoritativa do setup no servidor, colisões entre jogadores online, diferencial, suspensão dinâmica, pressões individuais por pneu.

## Testes
- `npm test`: 28 scripts aprovados, incluindo neutralidade dos fatores de setup, limites do schema, 3025 combinações de asas/velocidades, efeito separado por eixo e pressão de freio/freio-motor (`tests/setup-engine.mjs`).
- `python3 tests/online-server.py`: HTTP/WebSocket, duas salas isoladas, largada, snapshots e finalização aprovados.
- Pendente: gameplay WebGL, build Vite, avaliação de balanceamento e desempenho real, corrida multiplayer completa nesta versão.

---

# Apex Rush V12.7 — Online Rooms Alpha

## Multiplayer e servidor Linux
- Consulte [docs/ONLINE-LINUX.md](docs/ONLINE-LINUX.md) para Docker Compose, proxy reverso e execução sem Docker.
- `docker compose up -d --build` hospeda o jogo e o WebSocket de salas no mesmo endereço. O modo `npm run cdn` continua offline/local.
- Salas de dois pilotos, link de convite, pista validada e largada sincronizada. A física continua local; sem anticheat, colisão entre humanos, IA online ou reconexão. Não houve teste de gameplay WebGL ou de implantação no servidor externo.
- Linux offline: `bash start-linux.sh`. Windows offline: `start-windows.bat`.

---

# Apex Rush V12.6 — Session Lifecycle Alpha

## Linux
Extraia em `Apex_Rush_V12_6_Session_Lifecycle_Alpha` e execute `bash start-linux.sh` ou `npm run cdn` (Node.js LTS e internet para a CDN). Acesse http://localhost:4173. Vite: `bash start-linux.sh dev`. Windows: `start-windows.bat`.

## Ciclo de vida
- `src/core/session-lifecycle.js`: escopo por geração da sessão; quatro agendamentos legados (transição da classificação, UI da carreira, objetivos e inicialização de objetivos) são cancelados no reset. Não substitui os temporizadores de boot, transições de menu ou de rede. O callback de classificação continua condicionado ao estado PLAYING, como antes.
- Reset dos indicadores transitórios de box, limitador, duração de serviço e cronometragem de voltas da IA; overlay de pit fechado e alvos de render dos retrovisores descartados. Os retrovisores podem ser alocados novamente quando necessários.
- Botões de restart e menu passam a consultar a função atual, respeitando os wrappers de rede/paddock existentes. Não altera as regras de rede.
- Registro de propriedade explícita com referências compartilhadas contabilizadas e descarte uma única vez quando o último proprietário registrado libera o recurso. Geometrias e texturas do GLB continuam compartilhadas; o registro não é um coletor de todo o heap ou GPU.
- Materiais mutáveis dos discos isolados por modelo (o brilho térmico não contamina os outros carros). Decalques de patrocinador passam a ter geometria, material e textura registrados; descarte na troca de equipe e na substituição de modelos do showroom. Os templates compartilhados permanecem vivos.
- F10: `sessionLifecycle` (geração, pendentes, agendados, executados e cancelados), `resourceLifecycle` (alocações/vínculos, liberações, ativos, descartes bem-sucedidos, erros). O total de recursos ativos inclui recursos permanentes e não mede bytes; não equivale a vazamento. A isolação de materiais pode aumentar a contagem normal de materiais.
- Física, IA, resolução, câmeras, LOD, cockpit e assets inalterados. Ainda há código legado e recursos permanentes fora do registro; não é uma refatoração integral do motor.

## Validação
26 scripts automatizados, incluindo 100 resets simulados, 200 callbacks cancelados, 100 ciclos de isolamento/descarte de materiais, referência compartilhada e integração estática. Teste HTTP local e verificação do ZIP. Não houve homologação WebGL, build Vite ou medição real de FPS/memória. No NUC: repetir corrida/restart/menu 5 vezes no mesmo circuito, copiar F10 após cada sessão, comparar recursos ativos, geometrias, texturas, callbacks pendentes e erros; confirmar freios e overlay de boxes. Não comparar contagens absolutas com versões anteriores como se fossem o mesmo conjunto de recursos rastreados.

---

# Apex Rush V12.5 — Cockpit Articulation Alpha

## Linux
Extraia o ZIP completo em uma nova pasta. Entre em `Apex_Rush_V12_5_Cockpit_Articulation_Alpha` e execute `bash start-linux.sh` ou `npm run cdn`. Node.js LTS e internet para Three.js CDN necessários. Acesse http://localhost:4173. Para Vite local: `bash start-linux.sh dev`. Windows: `start-windows.bat`.

## Cockpit
- Novo GLB do volante: 211.359 → 167.442 triângulos (-20,8% frente à V12.4; -49,6% frente ao original de 332.248). Simplificação offline a partir do original V11.5.2; preserva as 29 malhas, 22 materiais, cinco texturas, transformações e geometria LCD, com os dois vértices inválidos corrigidos. Os detalhes das malhas simplificadas podem mudar; não houve teste visual. Ferramenta e métricas por malha: `tools/optimize-wheel-v125.py` e `docs/wheel-optimization-v125.json`.
- Perfil GPU integrada e Auto com fallback de asfalto leve: desativa o clearcoat de dois materiais do volante, com restauração em qualidade de referência. O Auto continua podendo entrar em modo leve mesmo que a identidade da GPU seja ocultada. Não identifica a GPU física quando o navegador mascara o renderer. A ocultação de conectores traseiros permanece condicionada à vista frontal de cockpit.
- LCD conserva tamanho 768×461 e regiões interativas. Intervalo mínimo de 160 ms no cockpit leve (90 ms no normal), 300 ms na T-Cam leve (200 ms no normal); valores visíveis iguais não provocam redraw/upload. Relógio do LCD mostra décimos; HUD principal conserva precisão de milésimos. Ações do volante forçam atualização. Sem alteração na densidade de pixels do jogo.
- Mãos originais acompanham as empunhaduras; dois segmentos por braço, ombros fixos na referência neutra e cotovelo calculado analiticamente. Pequeno ajuste de alcance se necessário. Não é retargeting Mixamo nem piloto completo com rig; não há teste de interseções com o cockpit. A cabeça e o piloto externo permanecem como na V12.4. Não altera física, direção, FOV, IA, danos ou circuitos.
- F10: `cockpitBudget.lcd.skipped`, `materials` (modo leve, quantidade de materiais e mudanças), `arms` (modo procedural e atualizações). `crewMotion.driver` continua identificando o piloto externo estático.

## Validação
25 scripts automatizados; 5.202 poses analíticas de braços testadas de -1,3 a +1,3 rad, cache LCD e material reversível (mock), integridade real dos índices e atributos do GLB. Cinco texturas e materiais originais binariamente/estruturalmente preservados; somente o GLB do volante mudou entre os 53 assets não JSON. O manifesto também foi atualizado. Teste HTTP local e ZIP íntegro. Não é homologação visual/WebGL nem medição de FPS. Repetir Spa no NUC com Auto FPS, cockpit e T-Cam, mesma resolução, 12 carros, clima seco; verificar luvas, cotovelos, LCD, conectores e `cockpitBudget`. Build Vite não homologado.

---

# Apex Rush V12.4 — Circuit Budget Alpha

## Linux

Extraia o ZIP completo, entre em `Apex_Rush_V12_4_Circuit_Budget_Alpha` e execute `bash start-linux.sh` (CDN, Node.js LTS e internet necessários), ou `npm run cdn`. Acesse http://localhost:4173. Vite: `bash start-linux.sh dev`. Windows: `start-windows.bat`.

## Orçamento geométrico

- Novo LOD indexado do terreno: blocos de até 8×8 células (subdivididos quando necessário) simplificam apenas áreas que admitem um limite conservador de diferença vertical de 0,18 m. Todas as bordas de cada bloco continuam usando os vértices originais; o terreno próximo, faixa protegida da pista e boxes e blocos com relevo mais irregular permanecem detalhados. Não altera o campo de alturas, a aderência ou o traçado físico. Normais e UV originais são compartilhados; o índice alternativo fica no mesmo buffer e a troca usa drawRange, sem adicionar meshes ou passes de renderização. Há um custo adicional de memória de índices.
- Auto FPS ativa o LOD a partir do tier 1: distâncias de 260/200/150 m até a borda do tile; perfil GPU integrada usa 130 m. Retorno à malha completa a 80% da distância; perfis de diagnóstico A/B e qualidade alta mantêm terreno integral. O modo leve manual usa 200 m. As distâncias são parâmetros iniciais de calibração.
- Segundo LOD compartilhado dos carros de IA, com agrupamento de vértices por posição, UV e normal. Reutiliza os materiais do primeiro LOD e mantém o modelo original próximo, o jogador intacto e a proteção para carros danificados. Auto tiers 1–3: 250/200/160 m; integrada: 145 m; histerese de 20%. Não cria novos passes. A representação distante pode perder detalhes finos e necessita validação visual.
- F10: `terrainLOD` informa totais das malhas selecionadas, economia potencial naquele instante, número de tiles simplificados e limite vertical; não é uma medida de triângulos efetivamente enviados à GPU (frustum, sombras e outros passes influenciam). `distanceLOD.farTriangles` e `farActive` informam geometria por carro e contagem ativa. Os piores frames registram os indicadores de terreno. Sem alterações na IA V12.3, física, FOV, resolução, volante ou assets.

## Validação

24 scripts automatizados. Teste sintético de terreno protegido: 22.440 → 7.772 triângulos quando todo o terreno elegível está distante, redução de 65,4%; cobertura, orientação, costuras, proteção, limites de relevo e retorno à malha completa verificados. Segundo LOD testado com buffers simulados. Não é uma medição de Spa, nem de FPS. O gameplay WebGL, aparência de transições e build Vite não foram homologados. Compare a V12.3 e V12.4 no NUC, mesma pista, mesma câmera e perfil. Não há garantia de 60 FPS.

---

# Apex Rush V12.3 — Racecraft Alpha

## Linux

Extraia o ZIP completo, entre em `Apex_Rush_V12_3_Racecraft_Alpha` e execute `bash start-linux.sh` (CDN; Node.js LTS e internet necessários). Acesse http://localhost:4173. Para Vite local, `bash start-linux.sh dev`. Windows: `start-windows.bat`.

## IA competitiva

- Novo módulo `src/ai/racecraft.js`, integrado ao passo fixo de 120 Hz. Uma fotografia de posições, velocidades e estado dos boxes é reutilizada pelos pilotos; a escolha de faixa não é sobrescrita por cada adversário em sequência.
- Ultrapassagem comprometida com uma faixa até concluir ou abortar a tentativa. Avalia espaço dos dois lados e ocupação projetada por terceiros. Defesa moderada, uma vez por aproximação, em corrida; não há defesa deliberada em treino/classificação. Agressividade e racecraft influenciam a decisão; consistência, ritmo, chuva, frenagem e gestão dos pneus preservam os atributos existentes.
- Margens laterais combinadas em disputas próximas, distância longitudinal dependente da velocidade e maior margem na chuva. O limite de tráfego também restringe a aceleração. Neutralização cancela manobras deliberadas; bandeira azul cede espaço. Estratégia de boxes e controle de corrida originais continuam responsáveis pelas regras. Erros aleatórios de frenagem não são iniciados sob safety car ou no pit.
- Reduzida a correção lateral por penetração entre IAs, especialmente em contatos alinhados; a velocidade lateral da IA entra no cálculo de contato com o jogador. Não é um simulador completo de dinâmica de veículos para a IA.
- F10: `racecraft.drivers` informa modo atual, alvo, tentativas, conclusões, defesas, abortos e limite de tráfego em m/s (null = sem limite). Contadores reiniciam com resetRace. Uma tentativa concluída é uma passagem do alvo pelo critério de distância, não necessariamente uma mudança oficial de posição.
- Preservados resolução, FOV, volante, assets, controles, calibração da física do jogador e orçamento gráfico da V12.2. Nenhum novo render pass ou loop de animação.

## Validação

23 scripts automatizados passaram, incluindo 10 mil configurações sintéticas de tráfego, troca de volta, bloqueio por terceiros, defesa única, neutralização, boxes e chuva. Inicializador Linux e servidor HTTP verificados com Node 22. Os testes não substituem uma corrida real: a taxa de ultrapassagens, comportamento em pelotão, relargadas, desempenho e sensação de colisão ainda precisam de validação no NUC. Sem promessa de 60 FPS; build Vite e gameplay WebGL não homologados nesta entrega.

---

# Apex Rush V12.2 — Driver Dynamics Alpha

## Linux (Node.js LTS e npm instalados)

Extraia o ZIP completo e abra a pasta `Apex_Rush_V12_2_Driver_Dynamics_Alpha` no terminal. Execute `bash start-linux.sh` (CDN, internet necessária), abra http://localhost:4173. Alternativa: `bash start-linux.sh dev` instala as dependências se faltarem e inicia Vite, normalmente em http://localhost:5173. `npm run cdn` e `npm run dev` continuam disponíveis. Ctrl+C encerra o servidor. No Windows, use `start-windows.bat`.

## Mudanças de dirigibilidade

- Retirada do multiplicador de direção redundante de até 22% em alta velocidade; a curva progressiva, a rampa do teclado e o limite de guinada pelo grip/velocidade permanecem. A assistência usa a inversa da curva efetiva. A entrada com freio não pode ultrapassar o limite de guinada calculado.
- A aceleração lateral/longitudinal é estimada pela mudança da velocidade no solver a 120 Hz, antes de colisões e limitadores de box, com suavização de 100 ms. O medidor G lê essa estimativa, e desgaste e aquecimento diferenciam os pneus externos e internos de acordo com a aceleração, não com a atualização visual.
- Limite de frenagem considera a diferença térmica e de desgaste dos dois eixos, além do balanço e do limite combinado já existentes. Não aumentamos o grip base, nem modificamos compostos, multiplicadores de chuva, pressão, danos, IA ou as curvas globais de desgaste. Calibração simcade, não um modelo de suspensão ou pneus de engenharia validado com dados reais.
- F10: `drivingDynamics` informa acelerações filtradas/brutas (G), direção, guinada (rad/s) e frenagem solicitada/aplicada (m/s², antes dos demais efeitos longitudinais). O desempenho gráfico da V12.1, FOV, volante, controles, resolução e assets continuam intactos.

## Validação

22 scripts automatizados aprovados. Curva de direção/inversa, limite de guinada, equilíbrio de frenagem, lado externo, e invariância de carga/desgaste no teste isolado a 30–240 Hz. Não são testes completos de condução nem de tempo de volta. A sensação de pilotagem e o desempenho precisam ser comparados em gameplay; o build Vite e o WebGL não foram homologados.

---

# Apex Rush V12.1 — Frame Pacing Alpha

ZIP completo. Extraia a pasta e execute `start-windows.bat` (1 = Vite local, 2 = CDN). Ou use `npm.cmd install` e `npm.cmd run dev` no PowerShell dentro da pasta com package.json. CDN: `npm.cmd run cdn`, http://localhost:4173.

## Mudanças

- Dois canvases decorativos de tela inteira (linhas de velocidade, gotas, vinhetas de carga) são ocultados no modo leve, GPU integrada e Auto a partir do tier 1. Quando ativos, atualizam até ~30 Hz e ficam ocultos quando não há efeito. Chuva 3D, bandeiras, telemetria, aderência e clima continuam funcionando. Perfis A/B não desativam efeitos por tier, para não misturar as variáveis testadas.
- Linha de referência renderiza apenas cerca de 320 m adiante, com fade nos últimos 35 m e costura circular. O perfil ideal de velocidade, curvas, IA e assistência permanecem intactos. O minimapa evita leituras de layout em todos os frames e respeita a configuração global de visibilidade.
- Medidor G atualizado até 10 Hz, altitude até 5 Hz, painel dinâmico até 10 Hz; não desenham quando desativados. O G usa o tempo simulado. Perfil de altitude usa o campo de altura do circuito e fundo pré-renderizado. Painel de cockpit legado, permanentemente oculto, deixou de ser atualizado.
- Auto FPS não aloca targets de bloom quando não os usa; libera targets ao sair da qualidade alta. Resolução, FOV, física, IA, volante, retrovisores, controles e assets preservados.
- F10: `visualBudget` mostra efeitos ativos, triângulos da linha e contadores de atualização, `postTargetsAllocated`; `worstFrames` inclui custo CPU por etapa e efeitos ativos do frame correspondente. Amostra recente registra picos reais acima de 250 ms sem truncar.

## Validação

21 scripts automatizados; cadência e costura testadas isoladamente, sem homologação de gameplay. Ganhos reais de FPS, aparência do traçado e build Vite dependem de validação em navegador com WebGL. Não é beta final. Recomenda-se comparar V12.0 e V12.1 no mesmo hardware, circuito, câmera e perfil. Não alteramos a calibração de grip sem um benchmark comparável.

---

# Apex Rush V12.0 — Stability Alpha

Entrega consolidada a partir da V11.7. Contém todas as etapas anteriores, não é atualizador incremental.

## Windows — executar

1. Extraia o ZIP completo. Abra a pasta `Apex_Rush_V12_0_Stability_Alpha`.
2. Execute `start-windows.bat`. Escolha 1 para instalar dependências e iniciar Vite (recomendado) ou 2 para iniciar o servidor CDN sem instalar dependências npm (internet necessária). Node.js deve estar instalado.
3. Vite: http://localhost:5173 (ou endereço mostrado no terminal). CDN: http://localhost:4173.

Alternativa no PowerShell, dentro da pasta com package.json: `npm.cmd install` e `npm.cmd run dev`; ou `npm.cmd run cdn`. Não abra index.html diretamente. Ctrl+C para desligar o servidor.

## V12.0 — mudanças

- Colisões: módulo `src/physics/structural-damage.js`. Impactos centralizados afetam ambos os lados; impactos laterais usam o eixo de contato quando conhecido, sem atribuir automaticamente toda batida lateral ao eixo dianteiro. Limiares de desprendimento existentes continuam sendo 60%/70% (asas dianteira/traseira); parâmetros de jogo, não dados de ensaio real. DRS desabilitado mecanicamente após a perda da asa traseira. Alerta de falha crítica de suspensão independente de danos anteriores em outras regiões. MFD e F10 consultam o estado mecânico, não a ordem de renderização.
- Reparo: restauração explícita de visibilidade/transformações das peças, pneus e suspensão; cabos temporários removidos e seus materiais/geometrias liberados. `src/render/resource-lifecycle.js` registra recursos exclusivamente pertencentes a um modelo; materiais de pintura próprios reutilizados, descarte no rebind e limpeza de clones de serviço/detritos antes de liberar recursos. Os recursos do GLB compartilhado não são descartados indiscriminadamente. Ainda não é um gerenciamento completo da cena; troca de circuito continua via reload e o game.js permanece parcialmente monolítico.
- Renderização: permite LOD distante para danos superficiais abaixo de 25%, mantém modelo completo para danos estruturais. Nenhum novo loop, nenhuma redução dinâmica de resolução. Aba oculta não executa trabalho de renderização. Retrovisores mantêm modos Auto/desligado/ligado.
- F10: `structuralDamage`, `resourceLifecycle`, `webgl.renderer` (se o navegador permitir), `benchmark.current.worstFrames` (até 12 piores frames com câmera/setor/perfil/tier/sombras/retrovisores). O benchmark associa o intervalo observado ao trabalho do frame anterior, evitando atribuir o custo à câmera recém-selecionada. Contadores de recursos próprios não representam toda a VRAM. Números de grip saudáveis, FOV, controles, resolução e 59 arquivos de assets preservados. A distribuição do dano em colisões foi recalibrada.
- Windows: launcher com escolha Vite/CDN e erro claro de dependências.

## Validação e limites

20 scripts `npm test` aprovados, incluindo extração e execução das funções reais de dano, 1000 casos isolados de impacto, 20 ciclos de reparo e limpeza em mock, histórico de benchmark, testes dos assets anteriores. Testes não são gameplay real. Build Vite e renderização WebGL não homologados neste ambiente. Sem medições de FPS V12.0, sem confirmação de estabilidade de VRAM após 20 reinícios reais. Piloto rigado, IK das mãos, memória integral e refatoração completa do motor ainda pendentes. Licenças de modelos/FBX conforme documentação anterior devem ser verificadas antes de publicar. Technical Alpha, não beta final.

Teste sugerido no Ryzen 5600GT integrado: Red Bull Ring, seco, Auto FPS, retrovisores Auto ou Desligados. Faça uma sessão de 60 s por câmera em condições comparáveis, exporte F10. Teste perda de asa, bloqueio DRS, reparo no box e reinícios. Não apague instalação anterior até confirmar a nova.

---

# V11.7 — Rear View Alpha

Atualização sobre a V11.6: retrovisores funcionais nas duas superfícies reais do F26, com câmeras independentes apontadas para trás e ligeiramente para fora. Não há painel adicional na HUD. Aproximação de câmera, não reflexão óptica planar exata; a própria carroceria do jogador não é desenhada no passe auxiliar.

- F10 → RETROVISORES F26: AUTO, DESLIGADOS, LIGADOS. Preferência local persistente. Auto desliga em Intel UHD/HD detectada ou perfil integrado, nos testes A/B, com tier >= 2 ou sem folga de frame time. Exige 2 s de estabilidade para ligar, e aguarda 10 s após exceder o orçamento enquanto ativo. O perfil manual ligado limita a atualização a 2 Hz por espelho no orçamento reduzido ou 4 Hz por espelho no normal. Não use o modo manual em benchmarks de base sem registrar a escolha.
- Dois targets de 192×64, sem mipmaps e sem MSAA adicional, alocados sob demanda; máximo um passe adicional por frame e oito passes por segundo, alternando os lados. Limite de visibilidade de 160 m. Sombras reutilizadas, sem atualização adicional; carro do jogador temporariamente oculto para evitar feedback da textura e renderizar a cena atrás. Visibilidade, render target e estado de sombras restaurados em finally; a falha desativa os retrovisores, registra erro e mantém o jogo.
- Só roda em cockpit, durante sessão iniciada, fora da câmera de pit, sem pausa ou aba oculta. Modelos sem as duas superfícies nomeadas usam aparência original. Materiais e geometrias do GLB são restaurados ao desligar e recursos próprios liberados ao substituir o modelo. Nenhum novo asset, timer ou loop RAF. A resolução principal, física, FOV, volante e controles permanecem iguais à V11.6.
- F10 → rearMirrors: estado, modo, motivo, superfícies, alocações, quantidade de passes, chamadas e triângulos no último passe, tempo de envio na CPU (não tempo GPU). Contadores globais de renderização incluem os passes extras. Trocar modo reinicia medições e descarta os primeiros 3 s. O histórico do benchmark deve ser exportado separadamente para cada modo.
- Validação: npm test (18 scripts), UV projetada sobre os vértices reais do GLB, orçamento e restauração/descarte em renderizador mock, 20 alternâncias. Projeção nominal das superfícies dentro do FOV de 58°, sem teste de oclusão na cena real. Sem build Vite ou gameplay WebGL confirmado (DNS/CDN indisponível no ambiente). Não há medições de FPS desta atualização. Retrovisores podem ter atraso perceptível, especialmente no modo de orçamento reduzido. Piloto rigado, ciclo de vida integral e danos adicionais continuam pendentes.

## Executar

Na pasta extraída que contém package.json: `npm run cdn` (http://localhost:4173) ou `npm install && npm run dev`. No Windows, `start-windows.bat`.

Para testar no NUC: Red Bull Ring, seco, cockpit, perfil GPU INTEGRADA. Primeiro compare com retrovisores DESLIGADOS; depois LIGADOS no mesmo trecho (60 s cada). Envie os relatórios F10. Auto é a recomendação para jogar.

---

# V11.6 — Render Performance Alpha

Atualização sobre a V11.5.2 para o NUC com Intel UHD 630. Execute `npm run cdn` ou `npm install && npm run dev` na pasta que contém `package.json`. Windows: `start-windows.bat`.

- Volante: 332.248 → 211.359 triângulos; GLB 8.864.692 → 5.639.088 bytes. Quatro malhas simplificadas offline; dois vértices corrompidos reparados no binário. Texturas, materiais, transforms, malhas dos botões e do LCD preservados. `docs/wheel-optimization.json` detalha o deslocamento máximo de vértices; simplificação não equivale a equivalência visual perfeita. A V11.5.2 contém o original anterior para comparação.
- Tela digital: 768×461 pixels físicos, mantendo o espaço lógico de 1024×614 e o hit-test. 8 Hz de atualização no perfil integrado em cockpit, 5 Hz na T-Cam; sem mipmaps. Painel legado oculto e segunda atualização de LEDs removidos.
- Auto reconhece Intel UHD/HD antigas quando a identificação WebGL está disponível. Sem sombras e mapas de normal/rugosidade do asfalto desde o início; perfil GPU INTEGRADA disponível manualmente no F10. Referência restaura sombras/mapas. Resolução do framebuffer não é adaptada.
- Dois conectores posteriores do volante são ocultados somente na visão frontal do cockpit no perfil integrado, restaurados nas demais vistas. LOD com entrada a 55 m no perfil integrado; material distante sem normal map e clearcoat. Redução geométrica mais forte quando Intel UHD/HD detectada na inicialização.
- Pré-compilação adicional no menu após montagem dos modelos, se KHR_parallel_shader_compile estiver disponível. Não bloqueia a entrada em corrida; não cobre todas as variantes futuras de shader.
- F10: `cockpitBudget` informa detecção, status de shaders, uploads de LCD, triângulos do modelo e conectores ocultos.

### Validação
`npm test` aprovado (17 scripts). Inspeção de GLB e comparação com V11.5.2: 57 arquivos de assets anteriores não alterados, um GLB substituído, manifesto atualizado; nenhuma alteração no solver, no FOV ou nos controles. Testes de perfil e compilação usam mocks. Não houve benchmark de gameplay, inspeção visual do volante simplificado nem teste de GPU real neste ambiente.

Teste no NUC: Red Bull Ring, seco, mesmo trecho e mesma resolução, 60 s por câmera com o perfil GPU INTEGRADA. F10 → copiar. Compare P95/P99, GPU, picos e `byCamera`. Primeiro teste o cockpit com direção neutra e esterçamento completo, e verifique a legibilidade e a ausência da linha.

---

# Apex Rush V11.5.1 — Performance Diagnostic Alpha

Base V11.5, sem alteração na física, controles, modelos, assets ou resolução. Resposta ao benchmark da V11.1 no Red Bull Ring (GPU integrada).

- Auto FPS: ao atingir tier 3, desliga sombras dinâmicas e mantém o fallback até nova seleção de qualidade/recarregamento; evita alternar shaders repetidamente. Não muda resolução nem tamanho do shadow map automaticamente. Sombras podem desaparecer também no menu durante o fallback.
- F10 → teste A/B: Referência (sombras + mapas PBR), Sem sombras, Asfalto leve (preserva albedo, retira mapas de normal e roughness da pista e boxes), Ambos, Auto. Os quatro perfis de comparação fixam tier 3, desativam bloom e usam o mesmo orçamento de LOD dentro da qualidade selecionada; selecione Auto FPS antes do teste. Não altera a física do asfalto. Troca de perfil reinicia as amostras de GPU/frame e benchmark, fecha o painel, ignora os primeiros 3 segundos. Históricos anteriores não têm rótulo de perfil: exporte cada relatório separadamente. F10 informa `performanceProfile` com o estado ativo. Removido blur do próprio diagnóstico.
- Protocolo: mesma versão, Red Bull Ring, mesma câmera, resolução, navegador e clima seco. Use Auto FPS nas opções; teste cada perfil em sessão equivalente, percorra o mesmo trecho por 60 s, feche F10 durante o percurso, reabra e copie. Repita o teste se houver alteração de condições. Compare gpuTiming, benchmark.current e frame P99. Não há ganho de FPS validado neste ambiente.
- Teste de perfil unitário e regressões anteriores. Não é diagnóstico definitivo de causa ou beta homologada; ainda exige gameplay real. Esta atualização prioriza performance antes da animação do piloto prevista para V11.6.

## Histórico

# Apex Rush V11.5 — Pit Service Alpha

- Sequência visual de serviço sincronizada ao relógio do solver (3/7/12 s): aproximação, retirada, preparação, instalação, conferência e liberação. Retirada de pneus, aros e porcas do F26, com discos de freio e pinças permanecendo no carro. Reposição usa clones das peças originais com geometria/material compartilhados; não altera a física, nem o composto real antes do término da parada.
- Asas dianteira/traseira com dano acima de 5% recebem substituição visual, inclusive quando já desprendidas. O clone recupera as transformações e visibilidade dos componentes armazenadas pelo sistema de danos. Reparo mecânico continua no fim do pit stop, como anteriormente. Não simula mãos com IK, operação de macacos, mudança de altura do carro ou encaixe exato das ferramentas. A cor do composto continua indicada pelo HUD; os slicks do F26 não possuem faixas coloridas no modelo atual.
- Mecânicos orientados pelo centro das rodas modulares e posicionados pela altura do terreno. Overlay informa a fase. `F10 → pitService` mostra estado, rodas removidas/instaladas visualmente, asas em reparo, serviços concluídos e fallback. Não cria novos timers, rAF ou recursos binários; clones temporários são removidos ao finalizar, reiniciar ou abandonar a sessão. Modelos sem o rig modular usam a parada anterior.
- Testes: todos os anteriores e 20 ciclos de criação/limpeza com scene graph simulado; integridade de todos os assets. Gameplay real, ajuste fino de encaixe das peças e desempenho nos boxes ainda pendentes.
- Linux: `npm run cdn` (http://localhost:4173) ou `npm install` / `npm run dev`. Windows: `start-windows.bat`.

## Histórico V11.4 e anterior

- Cinco animações FBX do usuário convertidas offline para um GLB sem malha nem texturas (624 KB), 53 canais por clip, 52 ossos com compatibilidade verificada com o Y Bot existente. Pre/post-rotations FBX, conversão cm→m e continuidade dos quaternions preservadas. Deslocamento horizontal da raiz removido.
- Pit stop: quatro mecânicos animados nas rodas e dois auxiliares com pneu; aproximação, serviço e saída visuais em função do tempo de parada existente. Ferramenta e pneu acompanham mãos por amostragem. Dois mecânicos estáticos do macaco continuam. Sem mudar tempo de serviço, troca de composto, danos, física, volante, piloto estático, ou controles. Não há IK, sincronização exata da pistola com a porca, troca física das rodas ou animação de reparo da asa.
- Atualização das animações apenas durante a parada, no loop principal, até 30 Hz. Fallback para clips antigos caso o novo GLB falhe ou tenha bindings incompatíveis. F10: `crewMotion` mostra clips reconhecidos, status, papéis animados e fase.
- Driving e SittingIdle incluídos na biblioteca, mas não vinculados ao piloto atual (modelo reparado sem skin). KayKit/RPG/industrial duplicado não incluídos. A licença dos FBX não acompanha o envio: confirmar origem e autorização antes de publicação/redistribuição comercial.
- Testes: integridade binária, correspondência dos ossos, tempos, quaternions e fases, além de testes anteriores. Gameplay WebGL e alinhamento visual de mãos/props ainda precisam de validação. Não é beta homologada.
- Linux: `npm run cdn`, http://localhost:4173, ou `npm install` / `npm run dev`. Windows: `start-windows.bat`.

## Histórico V11.3 e anterior

Integração dos assets ambientais enviados pelo usuário, sobre V11.1. O objetivo é melhorar leitura e aparência sem alterar a física, pista, controles, resolução dinâmica, danos ou interface.

- Racing Kit 1.2 (Kenney, licença CC0 incluída): arquibancadas cobertas com seis módulos de 10 m por localização segura; guard rails e barreiras alternadas em pequenos trechos testados geometricamente. Muros originais e colisões preservados. Fallback procedural quando o asset falha ou o terreno não permite a instalação.
- PinetreeGroup: três variantes de árvore individuais, em substituição a até 32 árvores procedurais nos perfis alpinos (Serra Técnica, Spa e Red Bull Ring). Instâncias por célula, sem sombras projetadas. O atlas RGB não precisa de alpha blend. A licença do GLB não acompanha o envio: confirmar autoria e autorização antes de publicar ou redistribuir comercialmente.
- Belfast Farmhouse: EXR convertido offline para Radiance HDR 512×256 com ganho 2x e limite de intensidade de 100 para controlar reflexos junto da luz direta. PMREM criado uma vez no carregamento. HDR para dia predominantemente seco e showroom; fallback procedural à noite, ao pôr do sol e em pista molhada. Não substitui o céu do circuito. Confirmar a licença do EXR original antes de publicação.
- F10: `environment` indica modo HDR, quantidades de módulos, árvores e triângulos de assets e falhas de carregamento. Contagem de triângulos é de instâncias ambientais, não do que está visível no frame. Sem novo loop de animação ou alteração no solver.
- `npm test`: testes estáticos e unitários. A integração visual, a carga real de GPU e os FPS ainda dependem de gameplay; não é beta homologada.

## Iniciar

Linux: `npm run cdn` e abra http://localhost:4173; ou `npm install` seguido de `npm run dev`. Windows: `start-windows.bat` ou `npm.cmd install` e `npm.cmd run dev`.

## Histórico anterior

### V11.1 — Surface & Audio Alpha

V11.1 adiciona materiais CC0 fornecidos pelo usuário e efeitos sonoros selecionados. Veja `docs/ASSET-CREDITS-V11.1.md`. Mapas PBR carregam antes da cena; fallback procedural em caso de falha. O F10 informa `surfaceMaterial` e `audio.effects`. Sem alteração na física ou geometria dos circuitos. Sons de impacto são aproximações de metal/placa, não gravações de colisões de monopostos. Sem novo loop.

Entrega V11.0 consolidada após V10.6. **Não é beta homologada**: a física, UI, paddock, garagem, MFD, rádio, resultados e campeonato da V10.6 são preservados; o foco é render e assets. Histórico anterior em `docs/CHANGELOG-through-V10.6.md`.

## Windows

Extraia a pasta completa e execute `start-windows.bat` (Node.js LTS instalado). O script entra na pasta correta, instala dependências se necessário e inicia Vite com abertura do navegador. Alternativa manual, no diretório de `package.json`:

```powershell
npm.cmd install
npm.cmd run dev
```

Ou `npm.cmd run cdn` para o servidor de desenvolvimento sem instalação npm, com Internet para carregar Three.js. Não abra index.html diretamente. Use uma pasta nova para não misturar versões.

## V10.7–11.0: alterações reais

- **Circuitos:** mapas procedurais de normal e rugosidade em 512×256; normal suave, albedo existente com marcas de borracha, rugosidade progressiva no molhado e material dielétrico. Textura procedural de concreto das barreiras, paletas de zebras/escape/muros por família de circuito. Remove a segunda faixa branca redundante que não acompanhava a elevação. Normais das faixas recalculadas após ajuste do relevo. Funde faixas opacas estáticas com material e atributos idênticos, preservando cada vértice. O terreno permanece dividido em setores. Não altera traçado, elevação física, aderência nem limites de pista.
- **Assets:** F26: 15.100.680 → 7.054.872 bytes, dois mapas de carbono 4096² reduzidos para 2048² (normal renormalizado); os buffers geométricos e metadados do modelo original são iguais. Volante: 10.858.156 → 8.864.692 bytes, 996.744 índices de uint32 para uint16; todos os valores de índice, atributos geométricos e texturas preservados. Outros 15 arquivos binários idênticos. Total 37.907.098 → 27.867.826 bytes (redução de cerca de 26,5%). As texturas continuam PNG; não é Meshopt/KTX2. Script de preparação offline em `tools/optimize-assets.py` (Pillow, NumPy; opcional, não necessário para jogar) e manifesto atualizado.
- **LOD:** batches distantes agora indexados, com redução por agrupamento espacial de vértices por malha/material/normal/UV, sem alterar o modelo modular próximo. Limite mais baixo no Auto, com histerese; carros danificados mantêm a representação detalhada. Preparação uma vez por carregamento, compartilhada entre adversários, em etapas cedendo a thread ao navegador. Não é decimação offline nem simplificação por erro quadrático. O teste de primitivas em escala aproximada 6x mede 76.128 → 58.285 triângulos; a contagem do modelo já preparado no jogo pode ser diferente e aparece em F10.
- **Diagnóstico:** `gpuTiming` em F10 mede GPU com EXT_disjoint_timer_query_webgl2 quando disponível, de forma assíncrona, um quadro a cada dez, até quatro consultas pendentes. Valores nulos se indisponível; não equivale a FPS ou ao tempo de CPU do render. Histórico reiniciado por sessão. `distanceLOD` expõe triângulos antes/depois e `circuit.ribbonBatches` expõe contagem antes/depois. Sem novos loops de animação. Evita recriar o mesmo modelo F26 ativo quando selecionado novamente.
- **Preservado:** passo fixo 60/120 Hz, controles, HUD de transmissão, MFD, volante, danos, clima gradual, câmera, seis equipes, mapa e circuitos existentes. Nenhuma alteração no solver, nenhuma redução adaptativa de resolução. A configuração prévia de densidade de pixels por dispositivo permanece.

## Testes e limites

`npm test` — testes anteriores e novos de textura, agrupamento estático, LOD (dados do GLB em escala aproximada), temporizador GPU (mock) e integridade do manifesto. Comparação binária com a V10.6 confirma a integridade geométrica e os 15 assets inalterados. Servidor HTTP local testado. Não foi possível instalar dependências npm neste ambiente (DNS indisponível); build Vite e gameplay integrado não foram executados. Não há números reais de FPS desta versão.

O jogo ainda tem o monólito legado, sem descarte completo de cena, sem compressão Meshopt/Draco/KTX2, sem HDR externo, novos modelos profissionais de cenário, retrovisores funcionais ou multiplayer autoritativo. A meta de 10 MB de assets ainda não foi alcançada. Não confundir a numeração V11 com certificação de beta. A iluminação e os circuitos foram refinados proceduralmente, não reconstruídos como réplicas reais.

## Protocolo de validação — Ryzen 5 5600GT integrado / 16 GB

1. Compare V10.6 e V11.0 em mesmo navegador, circuito, câmera cockpit, 12 carros, clima seco, escala de 100% e mesma janela. Use qualidade Auto; não altere opções entre as medições. Rode pelo menos duas voltas e inclua a largada.
2. F10 → COPIAR: compare `benchmark.current` (P95, P99, picos >25 ms, por setor), `render`, `gpuTiming`, `distanceLOD`. Não compare FPS instantâneo com média de sessão. Repita em chuva.
3. Faça 20 reinícios sem recarregar a página e exporte relatório; compare geometrias/texturas por sessão. A troca de pista ainda usa reload. Inspecione o desgaste, contato dos pneus, quebra de asa, reparo, troca de equipe e cockpit.
4. Verifique aspecto visual das texturas e LOD dos adversários, zebras, bordas, asfalto molhado, clima, MFD e HUD. Se houver pop de LOD ou queda de qualidade, informe pista, câmera e F10.

Metas de homologação: 60 FPS consistentes em condições reproduzíveis, P95 próximo ou abaixo de 16,67 ms, redução de picos de frame time e ausência de crescimento contínuo de recursos após reinícios. Não são resultados já medidos.

## V11.3 — Novos recursos de cenário
- 7 GLBs novos, 896.256 bytes de modelos e texturas. Plantas Nobiax CC0 (OBJ convertido para GLB com alpha MASK); palmeiras substituem parte da vegetação de Atlântico, arbustos complementam Interlagos, máximo 24 por pista.
- Construções industriais Kenney CC0: três elementos de serviço possíveis em circuitos urbanos e Interlagos, condicionados a afastamento e inclinação do terreno.
- Caixa de ferramentas e chave Devil’s Work.shop no showroom das seis equipes, instanciadas e com escala limitada à bancada.
- Mantidos os personagens atuais: RPG não combina com automobilismo, piloto de aviação em .blend sem licença explícita, characterRIGGED.glb tem 1 skin e zero animações, licença não fornecida. Nenhum desses três pacotes é distribuído.
- F10 inclui `venue`: contagem de plantas, construções, ferramentas, triângulos e falhas. Sem alterações na física, resolução ou loop principal.
- Validação: testes locais de integridade e lógica, sem validação visual de gameplay ou FPS.

## V11.5.2 — cockpit
Corrige dois vértices inválidos do volante em memória, sem trocar o asset; elimina mipmaps dinâmicos do LCD. Auto FPS desativa sombras no tier 2 e detalhes de asfalto no tier 3, sem baixar resolução. F10 mostra versão explícita e métricas por câmera. Teste comparativo em gameplay ainda pendente.
