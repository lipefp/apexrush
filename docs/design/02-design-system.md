# 2. Design system

Tokens: `ui/theme/tokens.css`. Vitrine interativa: tela **Design system** no protótipo.

## Cor
| Token | Valor | Uso |
|---|---|---|
| `--bg` | #101216 | fundo |
| `--surface` | #191D23 | painéis |
| `--elevated` | #242930 | controles, linha de jogador |
| `--text` | #F1F2F4 | texto |
| `--text-2` | #9299A3 | rótulos (4,6:1 sobre `--surface`) |
| `--line` | #343A43 | divisórias 1 px |
| `--brand` | #FF792E | CTA secundário, foco de marca, setup |
| `--ok` `--warn` `--err` `--info` | #39BD78 · #E6B94C · #E34848 · #659EC9 | semânticas (sempre com símbolo) |
| Equipes | AX #FF792E · AU #3CC9B7 · HX #E5483A · NW #4C7BC4 · VS #8B5CD6 · CO #4DB36A | só barra/acento (`--team`) |
| Compostos | S #E34848 · M #E6B94C · H #F1F2F4 · I #39BD78 · W #659EC9 | anel + letra |
Refinamento: HX/NW/VS/CO foram definidas com luminância próxima (L≈60–65 OKLCH) para não competirem entre si; a Apex mantém exatamente a cor de marca.

## Tipografia
Display: Barlow Condensed 700 itálico, caixa alta · Seção: Barlow Condensed 600 · Corpo: Barlow 400/500/600 · Dados: IBM Plex Mono 500/600, `font-variant-numeric: tabular-nums`.
Escala (desenho 1920): 11 rótulo mono · 13 dado secundário · 15 corpo menu · 18–22 linha de torre/tabela · 26–34 valor · 52–120 display.

## Espaço, grade, borda
Base 4 px: 4·8·12·16·24·32·48·64. Margem segura: 40 px (HUD) / 64 px (menus). Grade de menus: coluna esquerda 380–520 px, painel direito 760 px, resto = cena. Raio 0. Linha 1 px. Acento de equipe 3–4 px; seleção 3–6 px.

## Estados (todos os controles)
| Estado | Tratamento |
|---|---|
| Normal | superfície `--elevated`, texto `--text` |
| Hover | realce de 3 px inferior `--brand` ou fundo +1 passo |
| Focus | contorno 2 px `--info`, offset 2 px (visível por teclado) |
| Selecionado | invertido: fundo `--text`, texto `--bg` (primário) ou `--brand` (setup/dock) |
| Pressionado | −1 px Y, fundo −1 passo |
| Desabilitado | `--text` a ~35%, borda tracejada |
| Carregando | texto `⋯` + barra indeterminada por `transform`; sem spinner contínuo |
| Erro | borda 2 px `--err` + `✕` + mensagem |
| Dado indisponível | hachura diagonal cinza + `—`; nunca zero falso |

## Componentes
Botão (primário claro, secundário escuro, destrutivo contornado) · Input numérico/range (trilha 4 px, marcador 6 px) · Seletor segmentado · Abas (sublinhado 3 px) · Toggle textual LIGADO/DESLIGADO · Tabela (linha 34/50 px, número mono à direita) · Barra de progresso · Notificação (Race Control, rádio) · Indicador de pneu (anel + letra) · Indicador de dano (letra L/M/G/✕ + contorno + texto) · Tower row · Gauge de posição (marcador sobre faixa) · Medidor ERS/DRS · Cartão de roda · Cartão de pit.

## Ícones
`assets/svg/icons.svg` (sprite, `<use href="icons.svg#i-pause">`): traço 2 px, grade 24, cantos retos, `currentColor`. Lista: arrow-right, close, pause, check, warn, flag, flag-chequered, safety-car, drs, ers, pit, radio, rain, tyre, wing-front, wing-rear.

## Acessibilidade
Contraste ≥ 4,5:1 para texto; teclado completo (setas/Enter/Esc); foco visível; símbolo+texto em estados críticos; opção "reduzir movimento" desliga transições; tamanho de texto 100/115/130% (multiplicador do `rem`).
