# Biblioteca de animações

`public/assets/crew/pit-motion.glb` contém somente nós e clips. Fonte: Walking.fbx, Kneeling.fbx, Carrying.fbx, Sitting Idle.fbx, Driving.fbx (fornecidos pelo usuário; origem Mixamo indicada pelos nomes dos nós). O manifesto registra duração, quantidade de canais, hash e erro de pose de referência. Os 17 assets de base permanecem intactos. Caminhada sem root motion horizontal; posição dos trabalhadores é controlada pela fase visual da parada, não pela animação. A aproximação e saída são encurtadas para a janela de serviço real.

## Teste manual
1. Inicie uma corrida e solicite box; pare na posição da equipe. Observe aproximação, quatro trabalhadores ajoelhados, dois com pneus e dois em pé; verifique mãos e ferramentas, ausência de deformação e de interseções com o carro. Repita com reparos de 7/12 segundos.
2. Pressione F10 durante o serviço. `crewMotion.status` deve ser `ready`; `active` normalmente 6. Observe FPS e GPU. Após serviço `active` deve ser 0; repetir reinícios e verificar que recursos não crescem.
3. Verifique seleção de equipe, cores, visibilidade e pausa. Se faltar algum arquivo, o jogo deve usar clips antigos. O piloto original continua intocado.

## Próximo passo
Adaptar um piloto de corrida realmente rigado e capacete; integrar Driving/SittingIdle com encaixe no cockpit, mãos e pedais por IK. O GLB de mecânico original não tem rig funcional no asset reparado, por isso não foi retargetado. Licenças dos FBX precisam ser confirmadas. KayKit tem licença CC0, mas o esqueleto/estética não são os do mecânico Mixamo; não é usado.
