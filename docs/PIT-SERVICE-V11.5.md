# Validação manual do serviço visual

1. Em F26, faça uma parada normal (3 s) em câmera de perseguição. Confira retirada dos 4 pneus/aros, discos/pinças preservados, instalação das rodas, retorno dos mecânicos e visibilidade correta após sair.
2. Repita com dano moderado e grave na asa dianteira/traseira (7/12 s). Se uma asa já estiver ausente, apenas a reposição deve aparecer. O dano e o composto só são confirmados pelo solver ao fim da parada.
3. Pause durante a instalação: a coreografia deve permanecer congelada. Reinicie a sessão durante o serviço: todos os clones devem sumir. Repita 20 vezes; compare geometrias/texturas e picos do F10, especialmente `pitService`, `crewMotion`, `gpuTiming` e `benchmark`.
4. Outros modelos não modulares devem manter o pit stop anterior. Nenhuma nova geometria ou material é criado pelo módulo de serviço; clones compartilham os recursos originais.

Limitações: coreografia guiada pelo relógio, não IK nem simulação física de ferramenta/elevação. Faltam testes WebGL de alinhamento e desempenho. Os testes de limpeza usam um scene graph simulado, não medem VRAM real.
