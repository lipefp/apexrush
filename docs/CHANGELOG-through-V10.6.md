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
