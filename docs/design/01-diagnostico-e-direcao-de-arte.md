# 1. Diagnóstico e direção de arte

## 1.1 Diagnóstico da versão atual (V10.1, capturas fornecidas)
**Funciona e deve ser preservado**
- Navegação superior simples (Paddock · Equipes · Circuito · Cockpit · Campeonato · Config) e CTA claro "Iniciar fim de semana".
- Garagens em 3D com câmera percorrendo o pit lane; letreiro da equipe na própria cena.
- Tipografia itálica condensada para identidade; contraste alto.

**Prejudica a experiência**
| Problema | Evidência | Correção no protótipo |
|---|---|---|
| Painel esquerdo opaco e largo cobre ~25% da cena | Paddock/Equipes | Gradiente lateral + painel estreito (≤ 520 px de desenho); cena visível |
| Hierarquia plana: tudo em caixa escura com borda | Botões Campeonato/Multiplayer/Config | Um CTA primário claro; secundários discretos; Multiplayer com rótulo EXPERIMENTAL |
| Texto técnico pequeno (≈11 px) e com muito espaçamento | "PIT LANE / GARAGEM 02", "92 OVR" | Mono 13–15 px, espaçamento ≤ .14em |
| Atributos de equipe como barras idênticas sem leitura | Motor/Aero/… | Valor numérico em destaque, barra fina na cor da equipe |
| Nenhuma indicação de progresso do fim de semana | — | Trilha Paddock → Equipe → Circuito → Garagem → Sessão → Resultados |
| Cores de equipe ainda tímidas | — | Barra de 3–4 px, número, título; nunca fundo |
| Seletor de equipe só por siglas | AX AU HX… | Mantido (rápido), com cor e mapa do pit lane mostrando onde a câmera está |

## 1.2 Direção de arte
**Conceito: "Sala de engenharia sob a luz do pit lane".** Cenário real e visível; UI como instrumentação de transmissão: retas, ângulos retos, linhas de 1 px, barras de equipe. Nada de vidro, brilho ou cantos arredondados.
- **Paleta**: a do briefing, sem alterações (marca `#FF792E`; semânticas verde/amarelo/vermelho/azul). Equipes só como acento.
- **Tipografia**: Barlow Condensed 700 itálico (identidade, números de piloto, títulos) · Barlow (menus/corpo) · IBM Plex Mono com algarismos tabulares (tempo, velocidade, gaps).
- **Forma**: raio 0; separadores de 1 px `#343A43`; sublinhado/borda esquerda de 3–6 px como único "enfeite" — e só com função (estado, equipe).
- **Movimento**: apenas `transform`/`opacity`, ≤ 200 ms, sem loops decorativos.
- **Cor nunca sozinha**: toda condição crítica traz símbolo ou texto (S/M/H/I/W nos pneus; L/M/G/✕ nos danos; ✓ ⚑ SC ! +5 ■ ▦ no Race Control).

## 1.3 Direção de arte dos circuitos (item 21 do briefing)
**Regra geral**: não alterar traçado, elevação ou limites físicos. Só materiais, props e iluminação.

### Asfalto (PBR)
- 3 variações de albedo ao longo do traçado (nova, desgastada, remendada) misturadas por *vertex color* ou máscara 512², **sem tile evidente**: tile de 4 m com *detail map* de 0,5 m e rotação aleatória por segmento.
- Albedo `#2c2d30`–`#3a3b3f` (nunca preto/cinza uniforme); rugosidade 0,75 seco → 0,25 molhado (interpolada por umidade da pista, já existente).
- Linha de corrida: faixa 1,5 m mais escura e menos rugosa; **marcas de borracha** como decal alfa 1 canal, concentradas no grid, frenagens e saídas de curva; sem excesso de sujeira.
- Remendos e juntas: 1 normal-map com 6–8 variantes; juntas transversais a cada ~25 m só em retas.
### Bordas e escape
- **Zebras** vermelho/branco (`#c43b32`/`#e9e6df`) com relevo sutil e 2 larguras (2 m, 1 m); em Interlagos e Zandvoort, zebras mais altas.
- **Escape**: asfalto (Spa, Silverstone), brita `#8a7f6f` (Montreal, Zandvoort, Monza) com normal map grosso; grama em 2 tons com *detail* e linha de corte do cortador (listras suaves).
### Barreiras
- **TecPro**: instanciadas em módulos de 1 m (1 malha, 4 variações de adesivo). Pneus empilhados em Montreal/Interlagos. Guard rails com poste a cada 4 m (instanciado). Muros de concreto com 2 texturas (limpo/riscado). Cercas: plano alfa-test (nunca alpha-blend).
### Infraestrutura e público
- Placas de distância (300–50 m) instanciadas; placas publicitárias com **atlas único 2048²** (marcas fictícias do jogo).
- Arquibancadas modulares (3 módulos) + público como **billboard atlas animado por UV** (2 fileiras de LOD; sem humanos 3D). Prédios/garagens: caixas texturizadas com atlas 1024².
- Vegetação: *cards* instanciados (3 espécies/pista), LOD → billboard a 80 m, fade por dither.
### Iluminação
| Condição | Luz principal | Céu/ambiente | Detalhes |
|---|---|---|---|
| Dia | Sol 5600 K, sombra de cascata única | HDR 512² suave | contraste leve |
| Noite | Postes instanciados (sem luz real por poste: *light cards* emissivos + 1–2 luzes reais) | céu azul-grafite | bloom sutil, só em emissivos |
| Chuva | Sol difuso, sombras suaves | céu cinza-azulado | poças = rugosidade/normal, não reflexo em tela cheia |

### Personalidade por circuito (uma frase de direção)
| Circuito | Assinatura visual |
|---|---|
| Circuito Atlântico | Costa, vento, grama clara, céu amplo, azul-acinzentado; quase sem arquibancadas |
| Serra Técnica | Encostas, vegetação densa, muros próximos, asfalto irregular, luz filtrada |
| Xangai | Arquitetura longa de arquibancadas, tons frios, concreto claro, traçado largo |
| Interlagos | Arquibancadas de concreto, vegetação tropical verde-saturada, zebras altas, subida do final da volta com público denso |
| Monza | Árvores altas em corredor, brita ampla, asfalto liso e claro, luz dourada, sombras longas |
| Spa-Francorchamps | Floresta de pinheiros, escape de asfalto, névoa baixa, clima variável, desníveis |
| Silverstone | Terreno plano e aberto, hangares, grama extensa, céu baixo cinza-azulado, vento |
| Red Bull Ring | Colinas verdes, arquibancadas em encosta, cores saturadas de patrocinadores, ar limpo |
| Zandvoort | Dunas, areia clara em escape, curvas inclinadas, brita e concreto, luz litorânea |
| Montreal | Muro próximo (referência de risco), urbano-parque, ilha, água, TecPro e pneus, paleta fria |

> Interlagos ≠ Monza (vegetação/concreto vs. árvores/brita); Spa ≠ Silverstone (relevo/floresta vs. planície/hangares).

### Orçamento por circuito (alvo)
Draw calls ≤ 900 · triângulos ≤ 1,2 M visíveis · texturas ≤ 96 MB VRAM comprimida (KTX2/BasisU) · 1 atlas de placas · 1 atlas de vegetação · instanciamento obrigatório para barreiras, postes, placas, árvores, público.
