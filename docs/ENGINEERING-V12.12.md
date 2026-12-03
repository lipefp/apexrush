# V12.12 — Engineering Garage Alpha | 03/12/2026

Base: V12.11 Tyre Setup Alpha. A calibração neutra e os 24 parâmetros anteriores permanecem. Não foram alterados os modelos 3D, a resolução nem os coeficientes de física. A V12.7 publicada permanece independente.

## Garagem
- Seis presets gerais: equilibrado, velocidade máxima, alta carga, tração/frenagem, chuva e preservação dos pneus. São pontos de partida não calibrados em pista.
- Recomendação para os dez circuitos existentes (incluindo os dois fictícios), com variantes por condição e sessão; aplica-se mediante confirmação pelo botão Aplicar, sem sobrescrever o setup ao navegar.
- Controles agrupados em aerodinâmica, transmissão, freios, pressão coletiva, suspensão e pneus/geometria.
- Biblioteca local de até 100 setups, filtrada por circuito e tipo de sessão. Salvar, carregar, renomear, duplicar, excluir e comparar o atual com o selecionado. Exportação/importação JSON v1, validação estrita dos 24 valores, tamanho máximo de 12 KB; importar aplica, salvar é uma ação distinta. Não há sincronização em nuvem.

## Clima e classificação
- Preparação do plano climático antes de entrar na pista, reutilizando o mesmo sorteio ao iniciar a sessão. Alterar o modo de clima invalida a preparação; entrar em uma nova sessão gera outro plano.
- Previsão em 0/1/3/5/10 minutos e início estimado de Q2/Q3; mostra intensidade atual de chuva e água na pista e projeções, não probabilidades estatísticas. O modelo existente tem no máximo uma transição climática por sessão. Não há modelo de temperatura ambiente, temperatura da pista, vento ou umidade atmosférica; por isso não são apresentados números inventados. O horário das etapas é aproximado, porque voltas após a bandeirada podem adiar a etapa seguinte.
- O clima continua evoluindo nos intervalos de classificação, sem avançar a física do carro. O monitor compacto mostra previsão atualizada a cada segundo do intervalo, tempos da etapa anterior e aplicação de preset/troca de pneus para pilotos não eliminados. O setup detalhado e a biblioteca completa continuam na garagem principal. Não há parque fechado implementado; limite de jogos de pneus não é simulado. O cronômetro do intervalo não pausa para a edição.
- A escolha manual dos pneus é respeitada na largada offline molhada: o engenheiro avisa sobre slicks, em vez de substituí-los automaticamente. A IA continua recebendo pneus adequados na largada molhada.
- Previsão de fim de semana completo (treino, classificação e corrida encadeados), incerteza probabilística e clima online sincronizado ficam para etapas posteriores. No campeonato, a transição automática ainda reinicia o clima existente. Multiplayer permanece seco e usa protocolo 12.12; clientes de versões diferentes não devem ser misturados.

## Validação
- `npm test`: 33 scripts aprovados, incluindo 60 combinações de circuito/sessão/clima, seis presets, validação de importação, persistência, escape de HTML, projeção sem alterar estado e reaproveitamento do sorteio. Testes de classificação anteriores preservados.
- `python3 tests/online-server.py`: aprovado (HTTP, duas salas, largada, snapshots, chegada e limpeza).
- `node --check src/game.js`: aprovado. `npm run build`: não executou (Vite ausente neste ambiente). Não houve validação visual em navegador, calibração de volta ou benchmark NUC. Antes de publicar, testar carregamento, interação dos controles, Q1/Q2/Q3 e ambos os clientes com a mesma versão.

## Sugestões de commits (conferir diffs reais)
```
feat(garage): add circuit presets and local setup library
feat(garage): organize setup controls and support validated JSON sharing
feat(weather): reuse pre-session weather plan and show forecast
feat(qualifying): add interval engineering controls and weather progression
test(engineering): cover presets, persistence and forecast reuse
docs: record V12.12 engineering garage alpha and validation limits
```
