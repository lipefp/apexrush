# V12.8 — servidor de salas (Linux)

## O que mudou

O servidor `server/rooms.py` hospeda o jogo e o WebSocket `/ws` na mesma origem. Salas em memória, códigos aleatórios de oito caracteres, dois pilotos por sala, pista e número de voltas validados, clima seco diurno, sem IA e sem Safety Car online. Os jogadores mantêm o solver local; o servidor coordena a largada (relógio estimado por RTT) e retransmite estados validados a aproximadamente 15 Hz. Interpolação de 125 ms, sem extrapolação além do último estado. Os slots 0 e 1 são fixos na largada. Sem colisão entre humanos, anticheat, reconexão, ranking persistente ou resultados autoritativos. Resultados são provisórios até o outro terminar. Aba em segundo plano durante corrida encerra a sala para evitar desincronização do solver suspenso. A saída de um piloto encerra a sala em corrida. Para revanche, crie outra sala. O limite configurado é 64 salas e 128 conexões; não representa capacidade medida sob carga. Não precisa de banco de dados. Não é servidor competitivo público homologado.

## 1. Docker Compose (recomendado em servidor Linux)

Extraia o ZIP no servidor, entre na pasta do jogo e rode:

```bash
docker compose up -d --build
docker compose logs -f apex-rush
```

Por padrão, o serviço escuta no host apenas em `127.0.0.1:4173` (para proxy reverso). A imagem padrão compila com Vite, requer acesso ao npm e PyPI no build. Caso o build Vite não funcione, use a alternativa que serve os módulos originais com CDN no navegador:

```bash
APEX_DOCKERFILE=Dockerfile.cdn docker compose up -d --build
```

Teste no servidor:

```bash
curl http://127.0.0.1:4173/healthz
```

Resposta esperada com `status: ok`, versão `12.8` e contagem de salas.

Para teste temporário na rede local, exponha a porta no host e permita apenas a rede confiável no firewall:

```bash
APEX_BIND=0.0.0.0 docker compose up -d
```

Abra `http://IP_DO_SERVIDOR:4173` nos dois navegadores. Não exponha HTTP diretamente na internet para uso normal; prefira HTTPS. Se a porta já estiver ocupada, use `APEX_PORT=4174 docker compose up -d` (ajuste também o proxy).

## 2. Domínio e HTTPS (internet)

Aponte o DNS de um subdomínio para o IP público. Use o proxy reverso que já existe no servidor; não inicie um segundo proxy em portas 80/443 se elas já estiverem em uso. Exemplo Caddyfile (substitua o domínio):

```caddyfile
corrida.seudominio.com {
    reverse_proxy 127.0.0.1:4173
}
```

Caddy configura HTTPS quando DNS e portas 80/443 estão acessíveis. Com Nginx, use seu bloco HTTPS existente e as seguintes diretivas em `location /`:

```nginx
location / {
    proxy_pass http://127.0.0.1:4173;
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 120s;
    proxy_buffering off;
}
```

Se o proxy também estiver em Docker, use a rede Docker compartilhada e o nome do serviço em vez do loopback do próprio container. Use um subdomínio dedicado (rota `/ws` na raiz). O certificado TLS é responsabilidade do proxy. A origem WebSocket deve coincidir com o endereço do jogo; o servidor rejeita outras origens. Não use a opção `npm run cdn` como servidor multiplayer — ela continua destinada ao jogo offline local.

## 3. Sem Docker (ou teste no próprio NUC)

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r server/requirements.txt
python server/rooms.py
```

Acesse `http://localhost:4173`. Para escutar em uma rede confiável, `HOST=0.0.0.0 PORT=4173 python server/rooms.py`. Sem `dist/`, usa Three.js via CDN; se `npm install && npm run build` tiver sido concluído, o servidor detecta `dist/` automaticamente. Não execute como root. Para produção sem Docker, configure supervisão por systemd e proxy HTTPS.

## 4. Jogar

1. Ambos abrem o mesmo endereço do jogo, preferencialmente em HTTPS.
2. O anfitrião seleciona o circuito e entra no menu Multiplayer online.
3. Preenche o nome, cria a sala e copia o link de convite.
4. O amigo abre o link (seleciona o circuito e preenche o código), informa seu nome e clica em Entrar na sala. Ambos devem esperar o carregamento do modelo.
5. Os dois clicam Estou pronto. A largada usa o horário coordenado pelo servidor. Escape abre o painel de rede, não pausa a corrida. Para sair, use Sair da sala. Mantenha a aba visível.

F10: `multiplayer.phase`, `connected`, `players`, `sent`, `received`, `rttMs`, `offsetMs`. Para depurar, compare os relatórios dos dois clientes e `docker compose logs apex-rush`. O número de salas em `/healthz` não identifica pilotos nem códigos.

## 5. Validação local

`npm test` (27 scripts JS); `python tests/online-server.py` com aiohttp instalado. O segundo teste usa servidor HTTP real local e múltiplos clientes WebSocket, valida sala cheia, circuito diferente, relógio, largada, relay isolado, fim e liberação da sala. Não valida WebGL, corrida completa, latência pela internet, TLS real, build Vite, imagem Docker nem capacidade sob carga. O servidor precisa ser publicado pelo operador; nenhum IP, DNS ou credencial foi fornecido.
