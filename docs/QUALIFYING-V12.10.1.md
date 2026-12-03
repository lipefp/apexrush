# V12.10.1 — Qualifying Rules Alpha

Base: V12.10 — Suspension Dynamics Alpha. A implantação pública V12.7 não foi modificada.

## Regras
- Classificação offline por tempo, sem penalidades em segundos por limites de pista: os quatro pneus fora da linha invalidam a volta em curso. Entrada nos boxes também invalida a volta. Voltas de saída, incompletas, em sentido inverso ou com tempo fisicamente impossível não são registradas.
- Formato completo de 8/6/5 minutos (Q1/Q2/Q3), curto de 5/4/3 minutos e opção de uma volta lançada com janela de 4 minutos. Tempos compactos escolhidos para o grid fictício de 12 pilotos, não reproduzem as durações do regulamento oficial da F1.
- 12 → 8 → 6 pilotos. Pilotos sem tempo válido ficam atrás dos pilotos com tempo; desempates sem tempo conservam a ordem inicial. Tempos de cada etapa independentes, sem tempos fictícios de IA. O grid final respeita a etapa de eliminação, incluindo pilotos sem tempo.
- Na bandeirada, somente voltas válidas já abertas podem terminar, com limite adicional de 240 s; nenhum piloto pode abrir outra volta cronometrada.
- Intervalos de 30 s e 20 s, com retorno automático aos boxes, pausa da simulação e botão de adiantamento. O jogador eliminado permanece no box e acompanha a classificação; os eliminados não participam da física de tráfego das etapas seguintes.
- HUD identifica a etapa, volta de saída, volta anulada e bandeirada. Resultados mostram tempos Q1/Q2/Q3 e diferença relativa à etapa final de cada piloto. F10 registra a fase e tempos válidos.
- Penalidades de corrida permanecem na lógica anterior. Treino livre não acumula penalidades de segundos por limites de pista. A validação de voltas do treino livre ainda não foi migrada para o novo controlador.
- Não apaga recordes históricos locais já armazenados. A classificação em si usa novos tempos por sessão.

## Testes e limites
31 scripts JS (npm test); o teste de classificação inclui funções puras e o controlador extraído do código real com dependências simuladas. Teste HTTP/WebSocket com clientes reais passou. Não houve homologação WebGL em corrida real nem build Vite neste ambiente. Retorno automático aos boxes é uma aproximação, não simulação de todas as voltas de retorno; o intervalo não é um menu completo de setup. Protocolo online preservado em 12.10, pois esta atualização atua na classificação offline.

## Commits sugeridos
- feat(quali): implement timed knockout rounds and chequered-flag completion
- fix(timing): reject invalid and incomplete qualifying laps before recording best times
- feat(ui): display round timer, intermissions and Q1-Q3 results
- test(quali): cover qualifying controller and stage-based grid
