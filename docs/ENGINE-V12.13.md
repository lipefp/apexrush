# V12.13 — Multiplayer & Engine Foundation Alpha

## Rede
- Protocolo 12.13: requer a mesma versão no servidor e nos dois clientes. Não atualizar a Oracle antes de homologar.
- Sala fixa: 24 parâmetros equilibrados para ambos; balanço de freio bloqueado em corrida. Livre: setup individual validado no servidor e aplicado na largada; balanço de freio ainda ajustável no cockpit. Assistências, equipe e pneus não são equalizados pelo setup fixo. Setup local original restaurado ao sair.
- Identificação: ID aleatório do servidor, nomes duplicados diferenciados, cores de identificação na HUD. Pintura da equipe não foi trocada por uma pintura de rede; dois pilotos podem continuar usando a mesma equipe.
- Ordem de corrida e distância relativa em metros calculadas pelo servidor a partir dos últimos snapshots, com revisão crescente. Distância é aproximada, não intervalo de cronometragem preciso. O primeiro resultado reportado por cada cliente fica congelado; ordem final por tempo + penalidade, empate por slot. O resultado é enviado aos dois clientes; a tela de chegada é provisória até a confirmação.
- A física e a detecção de chegada continuam locais. O servidor verifica formato/limites, não integridade de uma corrida completa; não é anticheat. Não inclui colisão humana, reconexão, clima variável online ou ranking persistente.

## Fundação de motor de corrida
- `src/categories/registry.js` e `formula.js`: categoria ativa Fórmula F26, parâmetros de física e compostos extraídos do jogo e consumidos pelo código principal. Nenhum coeficiente de física foi recalibrado.
- `src/track/catalog.js`: os dez traçados, na ordem anterior, com IDs estáveis. Comparação com `apex-rush-ze-roela-build.zip` (V12.9 compilada): coordenadas de todos os dez traçados iguais; 59 arquivos de assets presentes em ambos, idênticos byte a byte. Nenhum traçado novo importado.
- `server/race-config.json`: contrato de pista/voltas e limites de setup testado contra os módulos JS; incluído nas duas imagens Docker.
- `src/net/classification.js`: ordem e gaps da rede separados da HUD.
- Próximas etapas: extrair interfaces de chassi/propulsão, geometria de contato, regras de sessão, capacidade de garagem, carregador de modelos e metadados de pista. Categoria GT3/GT4 deverá ter massa, centro de gravidade, suspensão, torque, aerodinâmica, ABS/TC e regras próprios, sem herdar parâmetros de Fórmula de forma implícita. Não existe categoria GT3 jogável nesta entrega; game.js ainda contém partes acopladas à Fórmula.

## Validação
- `npm test`: 34 scripts; inclui regressão de qualificação, pneus, presets, regras de categoria e consistência da configuração do servidor.
- `python tests/online-server.py`: HTTP/WebSocket real local, duas salas, setup fixo e livre, validação, identificação e resultado compartilhado com penalidade; tempo final imutável.
- `npm run build`: bloqueado por Vite ausente (`vite: not found`). Não é falha verificada do código; build e navegador ainda precisam ser testados. Sem benchmark FPS ou gameplay real nesta entrega.
- Testar no NUC, dois clientes com a mesma V12.13, duas configurações diferentes, conclusão de corrida, saída e retorno offline. V12.7 permanece publicada.

## Commits sugeridos
```
refactor(engine): extract formula profile and circuit catalog
feat(multiplayer): validate fixed and free setup rules at race start
feat(multiplayer): centralize race classification and freeze reported results
fix(multiplayer): disambiguate pilot identity and provisional results
test(engine): verify shared category contract and online room rules
docs: record V12.13 engine foundation and validation limits
```
