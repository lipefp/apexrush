import {PRESETS,trackPreset,cleanName,encodeSetup,decodeSetup,readLibrary,writeLibrary} from './core/setup-library.js';
import {weatherPanel,presetOptions,comparePanel} from './ui/screens/engineering.js';
import {tyreSetupCalibration,tyreSetupFactors,tyreWearAt,tyreHeatAt} from "./physics/tyre-setup.js";
import {QUALIFYING_FORMATS,QUALIFYING_BREAKS,createQualiLap,invalidateQualiLap,crossQualiLine,rankQuali,knockout,finalQualiOrder,storeQualiTime} from "./core/qualifying.js";
import {suspensionCalibration,suspensionFactors,suspensionVisual,NEUTRAL_SUSPENSION} from './physics/suspension-setup.js';
import {differentialFactors} from './physics/differential.js';
import {SETUP_SCHEMA,setupValue,normalizeSetup,setSetupParameter,PRESSURE_KEYS,aeroAtSpeed,pressureGrip,topSpeedFactor,wearFactor,brakePressureFactor,engineBrakeFactor} from "./physics/setup-engine.js";
import {clockSync,interpolatePose} from "./net/sync.js";
import {createSessionLifecycle,resetDriverSession} from "./core/session-lifecycle.js";
import {createCockpitArms} from "./animation/cockpit-arms.js";
import {lightCockpit,lcdInterval,createWheelMaterials,createLcdCache} from "./render/cockpit-detail.js";
import {coarseTerrainIndices,terrainNearDistance,createTerrainLOD} from "./track/terrain-lod.js";
import {createRacecraft,snapshotTraffic,planRacecraft,trackGap} from "./ai/racecraft.js";
import {inverseSteeringCurve,yawTarget,brakeBalanceLimit,createDrivingLoad,updateDrivingLoad,tyreCornerLoad,wheelCornerWear} from "./physics/driver-dynamics.js";
import {createVisualCadence,decorativeEffectsAllowed,ribbonWindow,ribbonAhead,ribbonAlpha} from "./render/frame-budget.js";
import {newDamage,impactPlan,applyImpactPlan,damageState,drsFunctional,DAMAGE_LIMITS} from "./physics/structural-damage.js";
import {createOwnedResources,restoreDamageVisual,isolateMeshMaterials} from "./render/resource-lifecycle.js";
import {createRearMirrors} from "./render/rear-mirrors.js";
import {isLowEndIntegrated,distanceThreshold,prepareShaders} from "./render/cockpit-budget.js";
import {repairWheelGeometry} from "./render/wheel-repair.js";
import {createPerformanceProfile} from "./render/performance-profile.js";
import {createPitServiceVisual,servicePose} from "./animation/pit-service.js";
import { crewPose, selectCrewClips, setCrewAction } from "./animation/pit-crew.js";
import {loadVenueAssets,addVenue} from "./track/venue-assets.js";
import { loadEnvironmentAssets, addEnvironmentBatch, selectedPines, loadDayEnvironment, shouldUseDayHDR } from "./track/environment-assets.js";
import { loadSurfaceMaps } from "./track/material-assets.js";
import { createEffects, impactBand } from "./audio/effects.js";
import { createGpuTimer } from "./core/gpu-timer.js";
import { roadDetailPixels, circuitArt, mergeRoadRibbons } from "./track/art.js";
import { circuitsScreen, sessionSnapshot, resultsScreen, championshipScreen, settingsScreen } from "./ui/screens/season.js";
import { paddockScreen, teamsScreen } from "./ui/screens/paddock.js";
import { garageScreen, setupIndicators, setupLabels } from "./ui/screens/garage.js";
import { createMfd, PARTS } from "./ui/hud/mfd.js";
import { RADIO_CATEGORIES, radioQuestions, cycleCategory } from "./ui/hud/radio.js";
import { createTower } from "./ui/hud/tower.js";
import { terrainTiles, drawAsphalt } from "./track/surfaces.js";
import { axleThermalGrip } from "./physics/tyre-grip.js";
import { groundCarTyres } from "./render/tyre-contact.js";
import { createBenchmark } from "./core/benchmark.js";
import { createFixedStep, mixAngle } from "./core/fixed-step.js";
import { createWeather } from "./core/weather.js";
import { buildBatchedCar,buildFarCarLOD,farCarDistance,farCarActive } from "./render/batched-lod.js";
import { createFrameScheduler } from "./core/scheduler.js";
import { CAR_GLB_URL, SND_ENG_LO, SND_ENG_HI, SND_SQUEAL, SND_CHEER, SND_CROWD, SND_RADIO, HELMET_URL, CREW2_URL, KNEEL_URL, F26_FALLBACK_URL, F26_URL, PIT_MECHANIC_URL, F1_CAR_URL, DRIVER_URL, WHEEL_URL, WHEEL_FALLBACK_URL } from "./assets.js";

// Three.js é a única dependência obrigatória. Tenta três origens independentes.
const CDN = [
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
  'https://unpkg.com/three@0.160.0/build/three.module.js',
  'https://esm.sh/three@0.160.0?bundle'
];
// Timeout por CDN: evita que uma origem sem resposta segure toda a inicialização.
const importWithTimeout = (url, ms) => new Promise((resolve, reject) => {
  let settled = false;
  const timer = setTimeout(() => {
    if (settled) return;
    settled = true;
    reject(new Error('Tempo esgotado após ' + (ms / 1000) + ' s'));
  }, ms);
  try {
    import(/* @vite-ignore */ url).then(
      mod => { if (settled) return; settled = true; clearTimeout(timer); resolve(mod); },
      err => { if (settled) return; settled = true; clearTimeout(timer); reject(err); }
    );
  } catch (err) {
    if (!settled) { settled = true; clearTimeout(timer); reject(err); }
  }
});
let THREE = null;
try { THREE = await Promise.race([import("three"), new Promise((_,reject)=>setTimeout(()=>reject(new Error("Timeout Three.js")),5500))]); } catch (e) { console.warn("[BOOT] pacote Three indisponível; tentando CDN",e); }
let apxLastImportError = null;
for (let i = 0; !THREE && i < CDN.length; i++) {
  const url = CDN[i];
  try {
    if (window.__apxSetStatus) window.__apxSetStatus('Carregando motor gráfico (' + (i + 1) + '/' + CDN.length + ')…');
    THREE = await importWithTimeout(url, 5500);
    console.info('[BOOT] Three.js carregado por:', url);
    break;
  } catch (e) {
    apxLastImportError = e;
    console.warn('[BOOT] CDN indisponível:', url, e);
  }
}
if (!THREE) {
  const detail = 'Não foi possível importar Three.js de nenhuma das três origens. Última falha: ' +
    (apxLastImportError && (apxLastImportError.message || String(apxLastImportError)) || 'erro desconhecido');
  if (window.__apxFail) window.__apxFail('Falha ao carregar o motor gráfico', detail);
  const loadErr = document.getElementById('loadErr');
  if (loadErr) loadErr.style.display = 'block';
  throw new Error(detail);
}

if (window.__apxSetStatus) window.__apxSetStatus('Motor gráfico carregado. Preparando recursos…');
// Tenta carregar GLTFLoader para o modelo de pista opcional (pista.glb)
// Se não houver arquivo, o jogo continua com a geometria procedural normalmente
let GLTFLoader = null;
try { GLTFLoader = (await Promise.race([import("three/addons/loaders/GLTFLoader.js"),new Promise((_,reject)=>setTimeout(()=>reject(new Error("Timeout GLTFLoader")),8000))])).GLTFLoader; } catch (e) { console.warn("[BOOT] loader local indisponível",e); }
for (const url of ['https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js','https://unpkg.com/three@0.160.0/examples/jsm/loaders/GLTFLoader.js','https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js?bundle']) {
  if (GLTFLoader) break;
  try { GLTFLoader = (await importWithTimeout(url, 8000)).GLTFLoader; if (GLTFLoader) break; }
  catch (e) { console.warn('[BOOT] GLTFLoader:',url,e); }
}

const maintenance = createFrameScheduler({onError:(err,id)=>{console.warn('[Apex Rush] tarefa periódica',id,err);}});
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const mod = (v, m) => ((v % m) + m) % m;
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return d; };
const fmtTime = t => { if (!isFinite(t)) return '--'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3); };

// ---------------------------------------------------------------- Constantes
const N = 1024;           // amostras da pista (maior resolução para bordas mais suaves)
const HW = 7;             // meia largura do asfalto
const KERB = 1.4;         // largura da zebra
const WALL = 14.5;        // distância lateral do muro
let LAPS = 5;                              // por pista (Xangai é longa: 3)
const NSEC = 6;           // setores (checkpoints sequenciais)
const VMAX = 88;          // m/s (~317 km/h)
const ACC = 26, BRAKE = 38, REV_ACC = 10, REV_MAX = 14;
const G0 = 24, G1 = 0.25; // aderência lateral: G0 + G1*v (downforce)
const RMIN = 7;           // raio mínimo de giro em baixa velocidade
const AI_BRAKE = 30;
const LATMAX = HW - 1.4;  // limite lateral da IA
const CO = 1.3, CD = 2.0; // colisão carro-carro: 2 círculos por carro (offset, diâmetro)
const DRS_V = 0.085, ERS_V = 0.06, SLIP_V = 0.06; // ganhos de velocidade máxima
const DIFF = [0.9, 1.0, 1.065];
const PIT_S0 = 60, PIT_S1 = 80, PIT_LAT = 4.6;   // área de box: logo após a linha, lado direito
const TYRE = [
  { n: 'MACIO', l: 'S', grip: 1.07, rate: 0.52, col: '#ff3b30' },
  { n: 'MÉDIO', l: 'M', grip: 1.0, rate: 0.26, col: '#ffd21a' },
  { n: 'DURO', l: 'H', grip: 0.94, rate: 0.15, col: '#f2f2f2' },
  { n: 'INTERMEDIÁRIO', l: 'I', grip: 0.9, rate: 0.3, col: '#2fd35b', rain: 1 },
  { n: 'CHUVA', l: 'W', grip: 0.82, rate: 0.34, col: '#2f7cff', rain: 2 }
];
// pista molhada: lisos perdem muita aderência, intermediário e chuva funcionam; no seco os de chuva superaquecem e gastam rápido
const tyreWet = c => { const t = TYRE[c]; return 1+weather.water*((t.rain === 2 ? 1.22 : t.rain === 1 ? 1.07 : 0.72)-1); };
const tyreRate = c => TYRE[c].rate * (TYRE[c].rain ? 1+1.6*(1-weather.water) : 1);
const ERR_P = [0.07, 0.04, 0.02];                // chance de erro da IA por curva forte (fácil/normal/difícil)
const WX = {};                                   // materiais que mudam com a chuva
let wet = false;
const weather=createWeather(), simClock=createFixedStep(), benchmark=createBenchmark();
let simulationDt=0, weatherPaintAt=-Infinity, frameGamepad=null, frameGamepadValid=false;
const renderHistory=new WeakMap(), renderRestore=[];
function rememberPoses(){for(const r of racers){let pose=renderHistory.get(r);if(!pose){pose={x:0,z:0,h:0};renderHistory.set(r,pose);}pose.x=r.x;pose.z=r.z;pose.h=r.h;}}
function withRenderPoses(fn){const alpha=simClock.alpha;let count=0;for(const r of racers){const prev=renderHistory.get(r);if(!prev||Math.hypot(r.x-prev.x,r.z-prev.z)>12)continue;let save=renderRestore[count];if(!save)renderRestore[count]=save={};count++;save.r=r;save.x=r.x;save.z=r.z;save.h=r.h;r.x=prev.x+(r.x-prev.x)*alpha;r.z=prev.z+(r.z-prev.z)*alpha;r.h=mixAngle(prev.h,r.h,alpha);}try{fn();}finally{for(let i=0;i<count;i++){const q=renderRestore[i];q.r.x=q.x;q.r.z=q.z;q.r.h=q.h;}}}


// ---------------------------------------------------------------- Renderer / cena
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;   // resposta de câmera de cinema
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const gpuTimer=createGpuTimer(renderer.getContext());
const ownedResources=createOwnedResources();
const sessionLifecycle=createSessionLifecycle();
const lowEndIntegrated=isLowEndIntegrated(renderer.getContext());
const performanceProfile=createPerformanceProfile({integrated:lowEndIntegrated});
const visualCadence=createVisualCadence();
const visualBudget={racingLineTriangles:0,racingLineFullTriangles:0,peripheralFx:false,loadFx:false};
function decorativeFxAllowed(){return decorativeEffectsAllowed(performanceProfile.settings(perfAuto,v612Tier),perfAuto,v612Tier,quality);}
const lcdCache=createLcdCache();
const cockpitBudget={autoDetected:lowEndIntegrated,shaderWarmup:{status:"pending"},screenUploads:0,sourceTriangles:0,triangles:0,rearHidden:0};
let quality = 1;                                      // 0 leve, 1 alto (pós-processamento)
let perfAuto = false;                                  // 2 = Auto FPS, ajuste só da carga de renderização
let perfScale = 1; let v612Tier=0, v612ShadowAt=-Infinity, v612ShadowState=-1; const v612CPU={sim:0,visual:0,extras:0,render:0,total:0,peak:0};                                     // escala dinâmica do framebuffer (não afeta a simulação)
let perfAvgMs = 16.7, perfAdjustElapsed = 0;
let perfSlowWindows = 0, perfFastWindows = 0;

const scene = new THREE.Scene();
const rearMirrors=createRearMirrors(THREE,renderer,scene,{mode:(()=>{try{return localStorage.getItem('apex_rear_mirrors')||'auto';}catch{return 'auto';}})(),onError:e=>benchmark.error('rear-mirrors',e)});

const HORIZON = 0xb4d2ec;
scene.fog = new THREE.Fog(HORIZON, 280, 1400);
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.15, 2600);

// Luz do céu e do chão + preenchimento leve; o sol fica mais baixo para dar sombra com forma
const SUN_DIR = new THREE.Vector3(0.62, 0.5, 0.6).normalize();
const hemi = new THREE.HemisphereLight(0xd8e9ff, 0x4f7040, 1.35);
scene.add(hemi);
scene.add(new THREE.AmbientLight(0xffffff, 0.25));
const sun = new THREE.DirectionalLight(0xfff0d8, 3.2);

// Ambiente para reflexos (céu em gradiente + disco de sol), gerado em código e filtrado pelo PMREM
{
  const env = new THREE.Scene();
  const g = new THREE.SphereGeometry(10, 32, 16);
  const top = new THREE.Color(0.5, 0.72, 1.45), hor = new THREE.Color(1.35, 1.35, 1.35), bot = new THREE.Color(0.16, 0.22, 0.13), c = new THREE.Color();
  const p = g.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 10;
    if (y >= 0) c.copy(hor).lerp(top, Math.pow(y, 0.7)); else c.copy(hor).lerp(bot, Math.min(1, -y * 4));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const dome = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  const disc = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(40, 35, 27) }));
  disc.position.copy(SUN_DIR).multiplyScalar(8);
  env.add(dome, disc);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.02).texture;
  pm.dispose(); g.dispose(); disc.geometry.dispose(); dome.material.dispose(); disc.material.dispose();
}

// Keep the original lighting for night/rain and as a safe fallback.
const proceduralEnvironment=scene.environment;
let dayEnvironment=null, environmentTime='day';
const environmentReport={hdr:'loading',stands:0,standModules:0,rails:0,barriers:0,pines:0,triangles:0,failures:[]};
function syncEnvironment(){
  const use=dayEnvironment && shouldUseDayHDR(environmentTime,weather.water,scene.environment===dayEnvironment.texture);
  const target=use?dayEnvironment.texture:proceduralEnvironment;
  if(scene.environment!==target)scene.environment=target;
  environmentReport.hdr=dayEnvironment?(use?'HDR diurno':'fallback procedural por clima/horário'):'fallback procedural';
}
// Texturas procedurais (canvas): nenhuma imagem externa
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); if (g) draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAX_ANISO;
  return t;
}
// desenha um borrão repetindo nas bordas, para a textura emendar sem costura
function wrapBlob(g, w, h, x, y, r, style) {
  g.fillStyle = style;
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { g.beginPath(); g.arc(x + dx * w, y + dy * h, r, 0, 6.2832); g.fill(); }
}
const surfaceMaps=await loadSurfaceMaps(THREE,document.baseURI,MAX_ANISO);
const asphaltTex=surfaceMaps?.pit[0]||canvasTex(512,512,(g,w,h)=>drawAsphalt(g,w,h,false));
const trackAsphaltTex=surfaceMaps?.track[0]||canvasTex(1024,512,(g,w,h)=>drawAsphalt(g,w,h,true));
trackAsphaltTex.wrapS=THREE.ClampToEdgeWrapping;
function roadDataTexture(pixels){const t=new THREE.DataTexture(pixels,512,256,THREE.RGBAFormat);t.wrapS=THREE.ClampToEdgeWrapping;t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=Math.min(4,MAX_ANISO);t.flipY=true;t.needsUpdate=true;return t;}
const roadDetail=surfaceMaps?null:roadDetailPixels(512,256);
const roadNormalTex=surfaceMaps?.track[1]||roadDataTexture(roadDetail.normal),roadRoughTex=surfaceMaps?.track[2]||roadDataTexture(roadDetail.rough);
const grassTex = canvasTex(512, 512, (g, w, h) => {
  // Gramado com variação orgânica; evita as duas metades retas que deixavam o mapa quadriculado.
  g.fillStyle = '#497d3c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 150; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 8 + Math.random() * 34;
    const tone = Math.random() < 0.52 ? 'rgba(22,55,24,0.10)' : 'rgba(145,166,89,0.09)';
    wrapBlob(g, w, h, x, y, r, tone);
  }
  for (let i = 0; i < 18000; i++) {
    const v = Math.random();
    g.fillStyle = v < 0.5 ? 'rgba(25,58,24,0.18)' : 'rgba(155,184,104,0.16)';
    g.fillRect(Math.random() * w, Math.random() * h, 1, 1 + Math.random() * 3);
  }
  // pequenas fibras em direções variadas, também repetíveis nas bordas do canvas
  g.lineWidth = 0.8;
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * w, y = Math.random() * h, len = 2 + Math.random() * 4;
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(183,201,125,0.18)' : 'rgba(20,48,21,0.20)';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 2, y - len); g.stroke();
  }
});
grassTex.repeat.set(5000 / 18, 5000 / 18);
const gravelTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8a8377'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) {
    const v = 95 + Math.random() * 75 | 0;
    g.fillStyle = `rgba(${v},${Math.max(0, v - 7)},${Math.max(0, v - 18)},${0.18 + Math.random() * 0.34})`;
    const r = 0.6 + Math.random() * 2.1;
    g.fillRect(Math.random() * w, Math.random() * h, r * 1.5, r);
  }
});
// A escala de repetição é controlada pelo UV da própria faixa (uvScale).
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 160;
sun.shadow.bias = -0.0008;
scene.add(sun, sun.target);

// Céu: esfera com gradiente por cor de vértice
let sky;
{
  const g = new THREE.SphereGeometry(1500, 24, 14);
  const top = new THREE.Color(0x1d5fd0), hor = new THREE.Color(HORIZON), c = new THREE.Color();
  const p = g.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) {
    const t = clamp(p.getY(i) / 1500, 0, 1);
    c.copy(hor).lerp(top, Math.pow(t, 0.6)).multiplyScalar(1.22);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -3;
  scene.add(sky);
}
const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(26, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 12, 9), fog: false }));
scene.add(sunDisc);

// Grama (não escreve profundidade: a pista sempre desenha por cima, sem z-fighting)
{
  const m = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), new THREE.MeshLambertMaterial({ map: grassTex, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = -2; m.receiveShadow = true; m.name = 'grassPlane'; window.__grassPlane = m;
  scene.add(m);
}

// ---------------------------------------------------------------- Pista
// Pistas (Catmull-Rom fechada). A escolhida no menu fica salva e é montada ao carregar.
const TRACKS = [
  { n: 'Circuito Atlântico', d: 'Média', ctrl: [[-60, 220], [60, 220], [180, 220], [290, 200], [360, 155], [370, 80], [340, 10], [290, -30], [240, -15], [210, -55],
    [150, -100], [60, -130], [-20, -180], [-100, -210], [-190, -195], [-250, -150], [-310, -80], [-330, 10], [-310, 90], [-260, 160], [-180, 205], [-110, 225]] },
  { n: 'Serra Técnica', d: 'Difícil', ctrl: [[-80, 200], [40, 200], [150, 195], [230, 160], [250, 90], [200, 40], [130, 50], [90, 0], [120, -60], [200, -90],
    [230, -160], [170, -220], [60, -210], [-20, -150], [-70, -60], [-140, -40], [-220, -90], [-280, -40], [-270, 60], [-210, 130], [-150, 190]] }
];
TRACKS.push({ n: 'Xangai', d: 'Difícil', laps: 3, ctrl: [[190,223],[82,239],[-26,258],[-134,285],[-230,314],[-283,306],[-311,268],[-310,220],[-283,188],[-253,187],[-239,214],[-242,250],[-220,270],[-194,260],[-182,223],[-194,178],[-230,130],[-289,58],[-349,-19],[-391,-91],[-415,-169],[-407,-204],[-379,-201],[-337,-163],[-289,-85],[-242,-19],[-188,29],[-134,43],[-80,17],[-47,-43],[-14,-97],[40,-115],[88,-97],[115,-43],[148,-11],[184,-25],[202,-67],[184,-121],[130,-217],[70,-313],[16,-400],[-12,-417],[-36,-399],[-59,-386],[-86,-405],[-94,-453],[-68,-498],[-20,-515],[40,-498],[82,-457],[166,-319],[285,-121],[405,70],[513,244],[587,349],[616,383],[585,400],[549,364],[495,280],[435,190],[405,170],[369,172],[285,190]] });   // traçado extraído do modelo do circuito enviado (escala 0,85)
TRACKS.push({ n: 'Interlagos', d: 'Difícil', laps: 3, ctrl: [[-191,312],[-185,336],[-178,361],[-172,385],[-166,409],[-159,434],[-153,458],[-147,482],[-141,507],[-134,531],[-128,555],[-118,579],[-104,599],[-81,608],[-58,600],[-40,583],[-23,565],[0,557],[23,567],[45,579],[68,589],[93,594],[118,594],[143,590],[167,583],[188,570],[207,554],[224,535],[237,513],[247,490],[254,466],[261,442],[268,418],[275,394],[282,369],[288,345],[294,321],[300,296],[307,272],[313,248],[319,223],[325,199],[331,174],[337,150],[343,126],[350,102],[356,77],[363,53],[369,29],[375,4],[382,-20],[388,-44],[395,-69],[401,-93],[407,-117],[402,-142],[384,-158],[360,-165],[335,-170],[310,-175],[286,-179],[260,-179],[236,-174],[214,-163],[193,-148],[176,-130],[160,-111],[145,-90],[130,-70],[115,-50],[100,-30],[86,-9],[71,11],[57,32],[42,52],[27,72],[12,92],[-3,113],[-18,133],[-35,151],[-58,159],[-83,161],[-108,158],[-132,149],[-153,136],[-169,117],[-177,93],[-183,68],[-188,44],[-192,19],[-194,-6],[-192,-31],[-176,-48],[-151,-45],[-131,-30],[-109,-18],[-85,-18],[-64,-32],[-54,-55],[-58,-79],[-72,-100],[-90,-118],[-108,-135],[-124,-154],[-138,-175],[-146,-199],[-151,-223],[-155,-248],[-150,-272],[-128,-281],[-109,-266],[-92,-247],[-76,-228],[-59,-210],[-41,-192],[-19,-180],[5,-174],[30,-174],[55,-179],[77,-191],[95,-208],[110,-228],[123,-249],[137,-271],[150,-292],[163,-314],[176,-335],[189,-357],[197,-380],[184,-400],[161,-411],[137,-420],[114,-429],[90,-437],[65,-439],[41,-436],[16,-432],[-9,-426],[-33,-420],[-56,-410],[-79,-400],[-101,-388],[-123,-376],[-143,-361],[-161,-343],[-176,-323],[-187,-301],[-195,-277],[-201,-252],[-207,-228],[-213,-204],[-218,-179],[-222,-154],[-228,-130],[-234,-105],[-240,-81],[-245,-56],[-252,-32],[-255,-7],[-255,18],[-254,43],[-250,68],[-244,92],[-238,117],[-232,141],[-226,166],[-220,190],[-215,214],[-209,239],[-203,263],[-197,288]] });   // traçado real (f1-circuits, Tomislav Bacinger, MIT)
// pistas reais do projeto f1-circuits (Tomislav Bacinger, licença MIT)
TRACKS.push({ n: 'Monza', d: 'Média', laps: 3, ctrl: [[-417,494],[-416,474],[-414,454],[-412,434],[-410,415],[-409,395],[-407,375],[-405,355],[-404,335],[-402,315],[-400,295],[-399,275],[-397,255],[-395,235],[-393,215],[-392,195],[-390,175],[-388,155],[-387,135],[-385,115],[-383,95],[-382,75],[-380,55],[-378,35],[-376,16],[-374,-4],[-372,-24],[-371,-44],[-369,-64],[-367,-84],[-365,-104],[-361,-123],[-342,-126],[-324,-130],[-321,-149],[-326,-169],[-331,-188],[-336,-207],[-341,-227],[-346,-246],[-349,-266],[-350,-286],[-350,-306],[-348,-326],[-347,-346],[-345,-366],[-344,-386],[-342,-406],[-341,-426],[-339,-446],[-336,-465],[-331,-485],[-325,-504],[-318,-523],[-310,-541],[-301,-559],[-290,-576],[-278,-591],[-265,-607],[-251,-621],[-236,-634],[-220,-647],[-204,-659],[-187,-669],[-170,-679],[-152,-688],[-133,-696],[-114,-702],[-95,-708],[-76,-713],[-56,-717],[-37,-720],[-17,-722],[3,-724],[23,-726],[43,-728],[63,-729],[83,-731],[103,-733],[123,-735],[143,-736],[163,-738],[183,-739],[203,-740],[223,-742],[243,-743],[263,-744],[283,-745],[303,-746],[323,-748],[343,-749],[363,-750],[380,-759],[385,-778],[397,-793],[416,-797],[436,-801],[456,-806],[475,-812],[494,-818],[513,-824],[532,-831],[551,-837],[570,-843],[589,-850],[608,-856],[627,-862],[646,-869],[665,-875],[684,-881],[703,-883],[723,-880],[741,-871],[756,-859],[768,-843],[775,-824],[777,-804],[779,-784],[781,-764],[782,-744],[784,-724],[786,-704],[788,-684],[790,-664],[792,-645],[794,-625],[796,-605],[798,-585],[797,-565],[785,-549],[768,-538],[751,-529],[733,-519],[716,-510],[698,-500],[680,-491],[663,-481],[645,-472],[628,-462],[610,-452],[593,-442],[575,-432],[558,-423],[540,-413],[523,-403],[505,-394],[488,-384],[471,-374],[454,-362],[438,-351],[422,-338],[407,-326],[392,-312],[376,-299],[361,-286],[346,-273],[331,-260],[316,-247],[300,-234],[285,-221],[271,-207],[256,-194],[241,-181],[226,-167],[211,-154],[196,-141],[181,-127],[166,-114],[151,-101],[136,-88],[121,-74],[106,-61],[91,-48],[76,-35],[61,-22],[46,-8],[31,5],[16,18],[1,31],[-14,45],[-29,58],[-44,72],[-55,88],[-55,108],[-52,128],[-51,148],[-53,167],[-60,186],[-70,204],[-83,219],[-98,232],[-113,245],[-121,263],[-125,283],[-127,303],[-130,322],[-132,342],[-135,362],[-137,382],[-139,402],[-142,422],[-144,442],[-146,462],[-148,482],[-150,502],[-152,521],[-154,541],[-156,561],[-159,581],[-161,601],[-163,621],[-165,641],[-167,661],[-169,681],[-171,701],[-173,721],[-175,741],[-177,760],[-179,780],[-181,800],[-183,820],[-185,840],[-187,860],[-189,880],[-191,900],[-194,920],[-196,940],[-198,960],[-200,980],[-202,999],[-204,1019],[-206,1039],[-208,1059],[-210,1079],[-212,1099],[-214,1119],[-216,1139],[-218,1159],[-220,1179],[-222,1199],[-225,1218],[-230,1238],[-241,1254],[-255,1268],[-272,1278],[-291,1284],[-311,1285],[-331,1281],[-350,1274],[-367,1265],[-384,1253],[-398,1240],[-411,1224],[-422,1207],[-431,1190],[-438,1171],[-444,1152],[-449,1133],[-452,1113],[-454,1093],[-455,1073],[-455,1053],[-456,1033],[-456,1013],[-457,993],[-457,973],[-458,953],[-458,933],[-458,913],[-458,893],[-457,873],[-455,853],[-454,833],[-452,813],[-450,793],[-448,773],[-446,753],[-444,733],[-442,713],[-440,693],[-438,673],[-436,653],[-433,634],[-431,614],[-429,594],[-427,574],[-425,554],[-422,534],[-420,514]] });
TRACKS.push({ n: 'Spa-Francorchamps', d: 'Difícil', laps: 2, ctrl: [[-259,-1067],[-269,-1084],[-279,-1102],[-288,-1119],[-298,-1137],[-308,-1154],[-318,-1171],[-328,-1189],[-338,-1206],[-348,-1224],[-358,-1241],[-368,-1258],[-371,-1277],[-355,-1285],[-336,-1277],[-318,-1268],[-300,-1260],[-282,-1251],[-264,-1242],[-246,-1234],[-228,-1225],[-210,-1215],[-193,-1205],[-176,-1194],[-160,-1183],[-144,-1171],[-128,-1159],[-113,-1146],[-97,-1133],[-83,-1119],[-69,-1104],[-56,-1090],[-43,-1074],[-30,-1059],[-17,-1044],[-4,-1028],[9,-1013],[22,-997],[35,-982],[48,-967],[60,-951],[73,-936],[86,-921],[99,-905],[112,-890],[126,-875],[142,-864],[159,-853],[176,-843],[192,-831],[206,-816],[216,-799],[225,-781],[230,-761],[234,-742],[236,-722],[239,-702],[246,-683],[256,-666],[266,-649],[277,-632],[288,-615],[298,-598],[309,-581],[319,-564],[330,-547],[341,-530],[351,-513],[362,-496],[373,-479],[383,-462],[394,-445],[403,-427],[411,-408],[418,-390],[424,-371],[430,-351],[435,-332],[441,-313],[446,-293],[452,-274],[457,-255],[463,-236],[469,-216],[474,-197],[480,-178],[485,-159],[491,-139],[496,-120],[502,-101],[507,-81],[513,-62],[518,-43],[524,-24],[530,-4],[535,15],[541,34],[546,53],[552,73],[557,92],[563,111],[569,130],[574,150],[580,169],[585,188],[591,207],[596,227],[602,246],[607,265],[613,285],[618,304],[624,323],[629,343],[628,363],[620,380],[605,394],[588,404],[576,420],[571,439],[573,459],[577,478],[582,498],[586,517],[590,537],[592,557],[589,577],[577,593],[561,606],[545,617],[528,628],[512,640],[495,651],[479,663],[462,674],[446,685],[429,697],[413,708],[396,720],[380,731],[363,742],[347,754],[330,765],[313,774],[293,775],[274,768],[260,754],[253,736],[253,716],[261,698],[275,684],[292,673],[309,662],[326,652],[343,641],[360,631],[377,620],[392,607],[400,589],[401,569],[395,550],[389,531],[382,512],[376,493],[369,474],[363,455],[357,436],[352,416],[347,397],[342,377],[338,358],[335,338],[331,318],[327,298],[323,279],[319,259],[316,239],[312,220],[309,200],[306,180],[302,160],[299,140],[295,121],[288,102],[276,86],[261,72],[244,62],[226,54],[206,51],[186,50],[166,49],[146,47],[126,49],[106,54],[88,61],[70,70],[54,82],[39,96],[28,112],[18,130],[9,148],[1,166],[-6,185],[-14,203],[-21,222],[-29,241],[-36,259],[-43,278],[-51,297],[-58,315],[-66,334],[-73,352],[-81,371],[-88,390],[-96,408],[-104,427],[-113,444],[-127,459],[-145,468],[-164,474],[-184,474],[-203,468],[-221,459],[-238,448],[-256,441],[-276,439],[-296,442],[-314,450],[-329,463],[-341,479],[-352,495],[-363,512],[-374,529],[-385,546],[-395,563],[-406,580],[-417,597],[-428,614],[-438,631],[-452,646],[-470,654],[-490,655],[-508,648],[-524,636],[-541,624],[-557,612],[-573,600],[-589,588],[-605,577],[-619,562],[-630,546],[-638,527],[-642,508],[-641,488],[-638,468],[-631,449],[-624,430],[-617,412],[-610,393],[-600,375],[-590,358],[-579,341],[-567,325],[-554,310],[-541,295],[-528,280],[-513,265],[-499,251],[-485,237],[-470,223],[-455,210],[-440,198],[-424,186],[-406,176],[-389,166],[-371,157],[-353,147],[-335,138],[-318,129],[-300,120],[-282,110],[-264,101],[-246,92],[-229,82],[-212,71],[-196,59],[-181,46],[-166,33],[-153,17],[-141,1],[-130,-15],[-120,-33],[-111,-50],[-102,-69],[-94,-87],[-86,-105],[-78,-124],[-69,-142],[-61,-160],[-53,-178],[-46,-197],[-42,-217],[-41,-237],[-43,-257],[-48,-276],[-55,-295],[-62,-313],[-70,-332],[-77,-351],[-84,-370],[-91,-388],[-98,-407],[-105,-426],[-112,-445],[-119,-463],[-126,-482],[-131,-502],[-136,-521],[-140,-541],[-143,-561],[-146,-580],[-148,-600],[-150,-620],[-151,-640],[-152,-660],[-154,-680],[-155,-700],[-157,-720],[-158,-740],[-156,-760],[-139,-767],[-119,-766],[-101,-771],[-98,-789],[-108,-807],[-118,-824],[-128,-841],[-139,-858],[-149,-875],[-159,-893],[-169,-910],[-179,-928],[-189,-945],[-199,-962],[-209,-980],[-219,-997],[-229,-1015],[-239,-1032],[-249,-1050]] });
TRACKS.push({ n: 'Silverstone', d: 'Média', laps: 3, ctrl: [[69,-780],[89,-782],[109,-784],[129,-786],[149,-787],[169,-789],[189,-791],[209,-793],[229,-794],[249,-796],[269,-796],[289,-795],[308,-788],[325,-779],[340,-765],[352,-749],[361,-731],[367,-712],[373,-693],[378,-674],[383,-654],[388,-635],[393,-615],[398,-596],[403,-576],[405,-556],[408,-537],[411,-517],[413,-497],[414,-477],[415,-457],[416,-437],[417,-417],[419,-397],[419,-377],[420,-356],[420,-336],[421,-316],[422,-296],[425,-277],[433,-258],[442,-240],[452,-223],[461,-205],[467,-186],[466,-166],[462,-146],[455,-128],[448,-109],[440,-90],[433,-71],[431,-52],[430,-32],[434,-12],[442,6],[453,23],[465,39],[477,55],[484,74],[485,94],[481,114],[471,131],[458,146],[442,157],[425,168],[407,178],[390,188],[374,199],[359,213],[349,230],[339,248],[329,265],[320,283],[310,301],[301,318],[291,336],[282,354],[272,371],[263,389],[253,407],[243,424],[234,442],[224,460],[215,477],[205,495],[195,512],[186,530],[176,548],[167,565],[157,583],[148,601],[138,618],[128,636],[119,653],[109,671],[100,689],[90,706],[81,724],[71,742],[60,759],[49,775],[39,792],[28,809],[17,826],[6,843],[-5,860],[-17,876],[-29,891],[-45,904],[-63,913],[-82,918],[-102,917],[-122,912],[-140,905],[-156,892],[-167,876],[-177,858],[-185,840],[-194,822],[-203,804],[-213,787],[-225,770],[-237,754],[-249,739],[-262,723],[-276,709],[-290,694],[-304,680],[-317,665],[-330,649],[-343,634],[-356,619],[-368,603],[-381,588],[-399,581],[-416,591],[-431,605],[-447,616],[-467,614],[-482,601],[-496,587],[-508,571],[-519,554],[-527,536],[-534,517],[-539,497],[-542,478],[-535,459],[-524,442],[-513,426],[-501,410],[-488,394],[-476,378],[-464,362],[-452,346],[-440,330],[-427,314],[-415,298],[-403,282],[-391,267],[-379,251],[-366,235],[-354,219],[-342,203],[-330,187],[-318,171],[-305,155],[-293,139],[-281,123],[-269,107],[-256,92],[-244,76],[-229,62],[-212,53],[-192,49],[-172,49],[-152,50],[-132,53],[-113,56],[-93,59],[-73,62],[-53,64],[-33,64],[-13,61],[6,56],[25,48],[41,37],[57,25],[73,12],[88,0],[104,-13],[120,-25],[136,-37],[151,-50],[167,-62],[183,-74],[201,-83],[220,-79],[232,-64],[237,-44],[243,-25],[248,-6],[254,13],[263,31],[280,40],[298,33],[309,17],[317,-2],[323,-21],[330,-40],[335,-59],[338,-79],[340,-99],[340,-119],[337,-138],[325,-154],[310,-168],[295,-182],[281,-195],[266,-209],[251,-222],[236,-236],[221,-249],[207,-263],[192,-276],[177,-290],[162,-304],[147,-317],[132,-331],[118,-344],[103,-358],[88,-371],[73,-385],[58,-398],[44,-412],[29,-425],[14,-439],[-1,-452],[-16,-466],[-31,-479],[-45,-493],[-60,-506],[-75,-520],[-90,-533],[-105,-547],[-119,-560],[-134,-574],[-150,-586],[-168,-595],[-188,-599],[-208,-597],[-226,-590],[-242,-578],[-250,-560],[-252,-540],[-255,-520],[-257,-500],[-260,-481],[-269,-463],[-285,-451],[-304,-446],[-324,-448],[-342,-457],[-355,-471],[-363,-490],[-362,-509],[-355,-528],[-347,-546],[-338,-564],[-329,-582],[-320,-600],[-311,-618],[-302,-636],[-293,-654],[-281,-670],[-268,-685],[-254,-699],[-238,-713],[-223,-725],[-207,-737],[-188,-745],[-170,-753],[-151,-759],[-131,-761],[-111,-764],[-91,-766],[-71,-768],[-51,-769],[-31,-771],[-11,-773],[9,-775],[29,-777],[49,-779]] });
TRACKS.push({ n: 'Red Bull Ring', d: 'Fácil', laps: 3, ctrl: [[235,377],[216,382],[196,387],[177,393],[158,398],[138,403],[119,408],[100,413],[81,419],[61,424],[42,429],[23,434],[3,440],[-16,445],[-35,450],[-55,455],[-74,459],[-90,449],[-99,431],[-109,414],[-121,398],[-133,382],[-145,366],[-157,350],[-168,333],[-180,317],[-191,301],[-203,284],[-214,268],[-225,251],[-236,234],[-246,217],[-257,200],[-267,183],[-277,165],[-287,148],[-297,131],[-306,113],[-314,95],[-323,77],[-331,58],[-339,40],[-348,22],[-356,4],[-364,-14],[-373,-33],[-381,-51],[-391,-68],[-402,-85],[-412,-102],[-425,-118],[-437,-133],[-450,-149],[-463,-164],[-477,-178],[-491,-192],[-506,-206],[-520,-220],[-534,-235],[-548,-249],[-562,-263],[-576,-277],[-590,-291],[-599,-308],[-586,-320],[-567,-323],[-547,-325],[-527,-328],[-507,-329],[-487,-330],[-467,-331],[-447,-330],[-427,-330],[-407,-330],[-387,-328],[-367,-326],[-347,-324],[-327,-320],[-308,-317],[-288,-314],[-268,-310],[-249,-306],[-229,-303],[-209,-299],[-190,-295],[-170,-291],[-150,-287],[-131,-284],[-111,-280],[-91,-277],[-72,-274],[-52,-271],[-32,-269],[-12,-267],[8,-266],[28,-265],[48,-264],[68,-263],[88,-262],[108,-261],[128,-261],[148,-260],[168,-259],[187,-253],[198,-237],[198,-217],[188,-200],[177,-184],[164,-168],[150,-154],[135,-141],[117,-131],[99,-122],[80,-116],[61,-110],[42,-107],[22,-105],[2,-106],[-18,-108],[-38,-111],[-58,-114],[-77,-118],[-97,-121],[-117,-124],[-137,-127],[-156,-130],[-176,-133],[-196,-130],[-215,-123],[-230,-110],[-243,-95],[-251,-77],[-254,-57],[-253,-37],[-248,-18],[-238,0],[-228,17],[-219,34],[-209,52],[-199,69],[-189,86],[-179,104],[-169,121],[-155,135],[-138,146],[-118,151],[-99,151],[-80,146],[-62,137],[-47,123],[-35,108],[-22,92],[-9,78],[8,66],[25,55],[43,47],[61,40],[81,35],[100,32],[120,32],[140,31],[160,31],[180,30],[200,30],[220,29],[240,29],[261,29],[281,28],[301,28],[321,27],[341,27],[361,26],[381,26],[401,25],[421,25],[441,24],[461,24],[481,23],[501,23],[521,22],[541,22],[560,25],[578,34],[593,47],[604,63],[612,81],[618,101],[624,120],[629,139],[635,158],[641,177],[646,197],[651,216],[648,235],[633,248],[616,259],[599,268],[581,277],[562,285],[544,292],[525,298],[505,303],[486,309],[467,314],[448,319],[428,325],[409,330],[390,335],[370,340],[351,346],[332,351],[312,356],[293,361],[274,367],[254,372]] });
TRACKS.push({ n: 'Zandvoort', d: 'Difícil', laps: 3, ctrl: [[-343,-81],[-335,-99],[-328,-118],[-320,-137],[-312,-155],[-305,-174],[-297,-192],[-289,-211],[-282,-229],[-274,-248],[-266,-266],[-259,-285],[-251,-303],[-243,-322],[-236,-341],[-228,-359],[-220,-377],[-212,-396],[-204,-414],[-196,-433],[-185,-449],[-167,-458],[-148,-457],[-131,-447],[-121,-430],[-119,-410],[-127,-392],[-135,-373],[-142,-355],[-150,-336],[-157,-318],[-165,-299],[-171,-280],[-176,-261],[-178,-241],[-181,-221],[-180,-201],[-178,-181],[-185,-162],[-199,-148],[-216,-138],[-234,-130],[-253,-123],[-272,-116],[-289,-105],[-293,-85],[-289,-66],[-275,-53],[-255,-49],[-236,-53],[-217,-59],[-198,-65],[-178,-71],[-159,-77],[-140,-82],[-120,-85],[-100,-87],[-80,-88],[-60,-87],[-40,-85],[-20,-82],[-1,-77],[19,-72],[38,-68],[58,-65],[78,-63],[98,-67],[117,-72],[136,-77],[154,-87],[172,-96],[189,-107],[205,-118],[224,-127],[242,-134],[262,-139],[281,-141],[302,-142],[322,-141],[342,-140],[362,-139],[382,-138],[402,-136],[422,-135],[441,-131],[459,-122],[476,-111],[489,-96],[500,-79],[507,-60],[510,-41],[509,-21],[504,-1],[496,17],[485,34],[473,50],[462,66],[450,83],[438,99],[428,116],[419,134],[410,152],[402,170],[393,189],[385,207],[368,216],[348,219],[328,219],[308,217],[289,214],[270,207],[251,199],[233,191],[217,179],[201,167],[187,152],[182,133],[189,115],[204,102],[221,93],[241,87],[260,84],[280,80],[300,75],[319,70],[338,63],[356,55],[372,43],[380,24],[379,5],[371,-13],[356,-27],[337,-32],[317,-35],[297,-37],[277,-40],[257,-41],[237,-41],[217,-41],[197,-41],[177,-40],[157,-37],[137,-35],[117,-33],[97,-29],[78,-25],[59,-20],[39,-15],[20,-9],[1,-3],[-18,3],[-37,10],[-56,17],[-74,25],[-93,33],[-111,42],[-128,52],[-146,62],[-165,63],[-176,47],[-187,30],[-205,24],[-224,28],[-238,42],[-243,60],[-240,80],[-237,100],[-233,120],[-230,140],[-227,159],[-223,179],[-220,199],[-217,219],[-213,239],[-210,258],[-206,278],[-203,298],[-202,318],[-208,337],[-219,353],[-236,364],[-256,368],[-276,368],[-296,368],[-316,369],[-336,368],[-356,365],[-375,360],[-394,352],[-410,341],[-426,329],[-438,313],[-448,296],[-456,277],[-460,258],[-461,238],[-460,218],[-456,198],[-450,179],[-443,160],[-435,142],[-427,123],[-420,105],[-412,86],[-404,68],[-397,49],[-389,30],[-381,12],[-374,-7],[-366,-25],[-358,-44],[-351,-62]] });
TRACKS.push({ n: 'Montreal', d: 'Média', laps: 3, ctrl: [[250,288],[254,308],[258,328],[263,347],[267,367],[271,386],[275,406],[279,425],[284,445],[288,465],[292,484],[295,504],[298,524],[301,544],[301,564],[302,584],[300,604],[298,623],[296,643],[293,663],[291,683],[289,703],[287,723],[295,740],[312,751],[330,759],[347,769],[350,788],[341,806],[324,816],[305,817],[285,813],[266,808],[246,803],[227,797],[208,790],[191,781],[173,772],[156,760],[140,749],[125,736],[110,722],[95,709],[80,696],[65,683],[50,669],[37,654],[33,635],[38,616],[42,596],[37,577],[24,562],[11,546],[-2,531],[-14,515],[-27,500],[-40,485],[-55,472],[-72,460],[-87,448],[-101,433],[-111,416],[-119,398],[-124,378],[-127,359],[-127,339],[-127,319],[-127,299],[-127,279],[-127,259],[-127,239],[-127,219],[-127,199],[-140,184],[-159,179],[-179,184],[-198,184],[-216,175],[-231,162],[-241,145],[-248,126],[-253,107],[-258,87],[-262,68],[-263,48],[-264,28],[-266,8],[-267,-12],[-269,-32],[-271,-52],[-272,-72],[-271,-92],[-271,-112],[-271,-132],[-270,-152],[-269,-172],[-268,-192],[-266,-212],[-264,-232],[-262,-252],[-259,-272],[-256,-291],[-251,-311],[-247,-330],[-242,-350],[-237,-369],[-232,-389],[-227,-408],[-223,-428],[-218,-447],[-211,-466],[-196,-477],[-176,-479],[-158,-487],[-143,-501],[-133,-518],[-126,-537],[-121,-556],[-116,-575],[-111,-595],[-106,-614],[-102,-634],[-97,-653],[-92,-673],[-87,-692],[-84,-712],[-80,-732],[-77,-751],[-73,-771],[-71,-791],[-69,-811],[-68,-831],[-67,-851],[-66,-871],[-65,-891],[-65,-911],[-67,-931],[-71,-950],[-75,-970],[-79,-990],[-83,-1009],[-87,-1029],[-91,-1049],[-95,-1068],[-96,-1088],[-81,-1099],[-64,-1091],[-60,-1072],[-58,-1052],[-56,-1032],[-54,-1012],[-52,-992],[-46,-973],[-37,-955],[-28,-937],[-19,-920],[-11,-902],[-3,-883],[4,-864],[12,-846],[19,-827],[26,-808],[33,-790],[41,-771],[48,-752],[55,-734],[62,-715],[69,-696],[77,-678],[84,-659],[90,-640],[96,-621],[100,-601],[104,-582],[108,-562],[112,-542],[116,-523],[120,-503],[124,-484],[128,-464],[133,-444],[137,-425],[141,-405],[145,-386],[149,-366],[153,-346],[157,-327],[161,-307],[165,-288],[169,-268],[174,-248],[178,-229],[182,-209],[186,-190],[190,-170],[194,-150],[198,-131],[202,-111],[206,-92],[210,-72],[214,-52],[219,-33],[223,-13],[227,6],[231,26],[233,46],[220,59],[207,73],[208,93],[213,112],[217,132],[221,151],[225,171],[230,190],[234,210],[238,230],[242,249],[246,269]] });
// circuito em formato de oito (cruzamento sobre a própria pista, como Suzuka), com relevo acentuado
TRACKS.push({ n: 'Zé Roela', d: 'Difícil', laps: 3, ctrl: [
  [90,40],[40,95],[-30,150],[-85,225],[-55,295],[45,315],[145,300],[225,255],[255,180],[225,105],[165,60],
  [100,35],[60,-15],[-15,-45],[-95,-50],[-175,-25],[-225,-85],[-210,-155],[-145,-205],[-65,-220],[15,-205],[75,-155],[95,-95],[90,-35]
] });
// pistas removidas (Costa Verde e Anel Veloz): converte a escolha e os recordes antigos para os novos números
try {
  if (localStorage.getItem('apex_trk_v') !== '2') {
    const MAP = { 0: 0, 2: 1, 4: 2, 5: 3 }, old = localStorage.getItem('apex_track');
    if (old != null) localStorage.setItem('apex_track', String(MAP[+old] != null ? MAP[+old] : 0));
    const lb = {}; for (const k of [2, 4, 5]) lb[k] = localStorage.getItem('f1s3d_lb_' + k);
    for (const k of [1, 2, 3, 4, 5]) localStorage.removeItem('f1s3d_lb_' + k);
    for (const k of [2, 4, 5]) if (lb[k]) localStorage.setItem('f1s3d_lb_' + MAP[k], lb[k]);
    localStorage.setItem('apex_trk_v', '2');
  }
} catch (e) {}
const TRACK_IDX = (() => { try { const inv=new URLSearchParams(location.search);const tr=inv.get("track");if(/^[A-Z0-9]{8}$/.test(inv.get("room")||"")&&tr!==null&&/^\d+$/.test(tr)&&+tr<TRACKS.length){localStorage.setItem("apex_track",tr);} const v = +localStorage.getItem('apex_track'); return v >= 0 && v < TRACKS.length ? v : 0; } catch (e) { return 0; } })();
// Identidade visual por circuito: paleta, vegetação e elementos de cenário.
const TRACK_ENV = (() => {
  const profiles = {
    'Circuito Atlântico': { kind: 'coast', grassTint: 0x9bb28a, asphaltTint: 0x73777b, treeType: 'palm', treeCount: 105, skyTop: 0x2f80c8, horizon: 0xc7dfed, coast: true, treeSpacing: 52 },
    'Serra Técnica': { kind: 'mountain', grassTint: 0x829b72, asphaltTint: 0x707277, treeType: 'pine', treeCount: 245, skyTop: 0x3678b7, horizon: 0xb7cfdf, mountains: true, treeSpacing: 29 },
    'Xangai': { kind: 'urban', grassTint: 0x90977f, asphaltTint: 0x686d74, treeType: 'ornamental', treeCount: 68, skyTop: 0x3d82c2, horizon: 0xc4d8e6, buildings: true, treeSpacing: 76 },
    'Interlagos': { kind: 'forest', grassTint: 0x82a66b, asphaltTint: 0x686f70, treeType: 'broadleaf', treeCount: 255, skyTop: 0x317abf, horizon: 0xc4dce9, forest: true, treeSpacing: 28 },
    'Monza': { kind: 'park', grassTint: 0x8ca875, asphaltTint: 0x6d7074, treeType: 'broadleaf', treeCount: 205, skyTop: 0x3f85c4, horizon: 0xc9dce9, treeSpacing: 34 },
    'Spa-Francorchamps': { kind: 'alpine', grassTint: 0x829c70, asphaltTint: 0x6a7075, treeType: 'pine', treeCount: 230, skyTop: 0x3678b7, horizon: 0xb9d0df, mountains: true, treeSpacing: 31 },
    'Silverstone': { kind: 'countryside', grassTint: 0x9ca77a, asphaltTint: 0x6e7276, treeType: 'broadleaf', treeCount: 175, skyTop: 0x4d83b6, horizon: 0xcbd9e1, treeSpacing: 40 },
    'Red Bull Ring': { kind: 'alpine', grassTint: 0x83a16d, asphaltTint: 0x6b7074, treeType: 'pine', treeCount: 225, skyTop: 0x377bbd, horizon: 0xc2d9e7, mountains: true, treeSpacing: 32 },
    'Zandvoort': { kind: 'dunes', grassTint: 0xa5a27b, asphaltTint: 0x6f7276, treeType: 'coastal', treeCount: 115, skyTop: 0x3b83c6, horizon: 0xc9e0ed, coast: true, treeSpacing: 58 },
    'Montreal': { kind: 'urban-park', grassTint: 0x8fa878, asphaltTint: 0x6d7074, treeType: 'broadleaf', treeCount: 135, skyTop: 0x3a7dbb, horizon: 0xc4d7e3, buildings: true, treeSpacing: 48 },
    'Zé Roela': { kind: 'forest', grassTint: 0x7fa066, asphaltTint: 0x6a6f74, treeType: 'broadleaf', treeCount: 240, skyTop: 0x3678b7, horizon: 0xbfd8e6, mountains: true, forest: true, treeSpacing: 27 }
  };
  return profiles[TRACKS[TRACK_IDX].n] || { kind: 'park', grassTint: 0x8ca875, asphaltTint: 0x6d7074, treeType: 'broadleaf', treeCount: 160, skyTop: 0x3f85c4, horizon: 0xc9dce9, treeSpacing: 42 };
})();
const CTRL = TRACKS[TRACK_IDX].ctrl;
LAPS = TRACKS[TRACK_IDX].laps || 5;
const lbKey = i => i ? 'f1s3d_lb_' + i : 'f1s3d_lb';
const PX = new Float32Array(N), PZ = new Float32Array(N), TX = new Float32Array(N), TZ = new Float32Array(N);
const NX = new Float32Array(N), NZ = new Float32Array(N), KS = new Float32Array(N), VP = new Float32Array(N);
let L = 0, DS = 1;
const CUM = new Float32Array(N + 1);   // distância acumulada (UV ao longo da pista)
{
  const curve = new THREE.CatmullRomCurve3(CTRL.map(p => new THREE.Vector3(p[0], 0, p[1])), true, 'centripetal');
  curve.arcLengthDivisions = 4000;
  const sp = curve.getSpacedPoints(N);
  for (let i = 0; i < N; i++) { PX[i] = sp[i].x; PZ[i] = sp[i].z; }
  for (let i = 0; i < N; i++) {
    const a = (i + N - 1) % N, b = (i + 1) % N;
    const dx = PX[b] - PX[a], dz = PZ[b] - PZ[a], m = Math.hypot(dx, dz);
    TX[i] = dx / m; TZ[i] = dz / m; NX[i] = TZ[i]; NZ[i] = -TX[i];
    L += Math.hypot(PX[b] - PX[i], PZ[b] - PZ[i]);
    CUM[i + 1] = L;
  }
  DS = L / N;
  // Curvatura com sinal (positiva = curva para o lado +normal), suavizada
  const raw = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i + N - 3) % N, b = (i + 3) % N;
    raw[i] = ((TX[b] - TX[a]) * NX[i] + (TZ[b] - TZ[a]) * NZ[i]) / (6 * DS);
  }
  for (let i = 0; i < N; i++) {
    let s = 0; for (let k = -2; k <= 2; k++) s += raw[(i + k + N) % N];
    KS[i] = s / 5;
  }
  // Perfil de velocidade ideal: limite de aderência em curva + frenagem antecipada (passo para trás)
  for (let i = 0; i < N; i++) {
    const k = Math.abs(KS[i]);
    VP[i] = k < 1e-4 ? VMAX : Math.min(VMAX, (G1 + Math.sqrt(G1 * G1 + 4 * k * G0)) / (2 * k));
  }
  for (let pass = 0; pass < 2; pass++)
    for (let i = N - 1; i >= 0; i--) {
      const nx = VP[(i + 1) % N];
      VP[i] = Math.min(VP[i], Math.sqrt(nx * nx + 2 * AI_BRAKE * DS));
    }
}

// Zonas de DRS: as duas retas mais longas. Detecção 90 m antes do início da zona.
const DRS_ZONES = [];
{
  const thr = VMAX * 0.99;
  let k0 = 0; while (k0 < N && VP[k0] >= thr) k0++;
  if (k0 < N) {
    const runs = []; let start = -1;
    for (let n = 1; n <= N; n++) {
      const i = (k0 + n) % N;
      if (VP[i] >= thr) { if (start < 0) start = k0 + n; }
      else if (start >= 0) { runs.push([start, k0 + n]); start = -1; }
    }
    runs.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
    for (const [a, b] of runs.slice(0, 2)) {
      const len = (b - a) * DS - 110;
      if (len < 120) continue;
      const s0 = a * DS + 30;
      DRS_ZONES.push({ start: mod(s0, L), len, det: mod(s0 - 90, L) });
    }
  }
}
const inDRS = s => { for (const z of DRS_ZONES) if (mod(s - z.start, L) < z.len) return z; return null; };

// Amostra posição/tangente/normal da pista em uma distância qualquer
function sampleTrack(d, o) {
  const fi = mod(d, L) / DS; let i = Math.floor(fi); const f = fi - i; i %= N; const j = (i + 1) % N;
  o.x = PX[i] + (PX[j] - PX[i]) * f; o.z = PZ[i] + (PZ[j] - PZ[i]) * f;
  const tx = TX[i] + (TX[j] - TX[i]) * f, tz = TZ[i] + (TZ[j] - TZ[i]) * f, m = Math.hypot(tx, tz);
  o.tx = tx / m; o.tz = tz / m; o.nx = o.tz; o.nz = -o.tx; o.i = i;
  return o;
}
const T = { x: 0, z: 0, tx: 0, tz: 1, nx: 1, nz: 0, i: 0 };

function nearestIndex(x, z) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < N; i++) { const dx = x - PX[i], dz = z - PZ[i], d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
  return best;
}
// Busca local a partir do índice anterior (barata, roda a cada passo de física)
function nearestLocal(x, z, hint) {
  let best = hint, bd = Infinity;
  for (let k = -15; k <= 15; k++) {
    const i = (hint + k + N) % N, dx = x - PX[i], dz = z - PZ[i], d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

// ---------------------------------------------------------------- Pitlane: ao lado da reta principal (lado -1)
const PIT_SIDE = -1, PIT_LC = 18.2, PIT_LW = 4.2, PIT_WALL = 13.4, PIT_GAR = 23.6, PIT_VMAX = 80 / 3.6;
const relS = d => { let r = mod(d, L); if (r > L / 2) r -= L; return r; };

const PITL = (() => {
  const idx = d => Math.round(mod(d, L) / DS) % N;
  let back = 0, fwd = 0;
  while (back < 320 && Math.abs(KS[idx(-back)]) < 0.0045) back += DS;
  while (fwd < 460 && Math.abs(KS[idx(fwd)]) < 0.0045) fwd += DS;
  const A0 = -Math.max(100, Math.min(back + 20, 240)), B0 = Math.max(170, Math.min(fwd + 20, 340));
  const A1 = A0 + 55, B1 = B0 - 55, Z0 = A1 + 12, Z1 = B1 - 12, G0 = Z0 + 12, G1 = Z1 - 12, bl = (G1 - G0) / 6;
  return { A0, A1, B0, B1, Z0, Z1, G0, G1, bl, boxes: Array.from({ length: 6 }, (_, k) => G0 + bl * (k + 0.5)) };
})();
// ---------------------------------------------------------------- RELEVO
// Perfil de altura ao longo da volta (fração da volta, metros). Reta dos boxes sempre plana.
const ELEV = {
  'Circuito Atlântico': [[0, 0], [0.12, 1.5], [0.28, 3.0], [0.43, 2.2], [0.60, -0.5], [0.78, -1.2], [0.92, 0.5], [1, 0]],
  'Xangai': [[0, 0], [0.16, 2.2], [0.32, 3.4], [0.48, 1.2], [0.67, -0.8], [0.82, -1.4], [1, 0]],
  'Montreal': [[0, 0], [0.18, 1.2], [0.38, 2.1], [0.56, 0.5], [0.75, -0.6], [0.9, 0.3], [1, 0]],
  'Monza': [[0, 0], [0.2, 1.1], [0.42, 2.0], [0.62, 0.7], [0.82, -0.6], [1, 0]],
  'Interlagos': [[0, 0], [0.05, -3], [0.1, -8], [0.17, -14], [0.3, -29], [0.36, -37], [0.42, -40], [0.5, -32], [0.57, -26], [0.64, -22], [0.7, -20], [0.76, -27], [0.82, -35], [0.86, -36], [0.92, -16], [0.96, -5], [1, 0]],
  'Spa-Francorchamps': [[0, 0], [0.03, 1], [0.072, -16], [0.1, 6], [0.15, 18], [0.27, 30], [0.31, 24], [0.36, 6], [0.47, -24], [0.57, -38], [0.64, -50], [0.72, -42], [0.8, -28], [0.9, -11], [0.95, -4], [1, 0]],
  'Red Bull Ring': [[0, 0], [0.08, 8], [0.18, 20], [0.3, 33], [0.36, 31], [0.45, 20], [0.55, 10], [0.62, 4], [0.72, 0], [0.85, -2], [1, 0]],
  'Serra Técnica': [[0, 0], [0.15, 7], [0.3, 14], [0.45, 5], [0.6, -6], [0.75, -9], [0.9, -3], [1, 0]],
  'Silverstone': [[0, 0], [0.25, 2], [0.5, -2], [0.75, 1.5], [1, 0]],
  'Zandvoort': [[0, 0], [0.15, 4], [0.3, -2], [0.45, 6], [0.6, 1], [0.75, 6], [0.9, 2], [1, 0]],
  'Zé Roela': [[0, 0], [0.08, 3], [0.18, 9], [0.30, 14], [0.42, 8], [0.50, 2], [0.58, -6], [0.68, -10], [0.78, -4], [0.88, 4], [1, 0]]
};
const HT = (() => {
  const h = new Float32Array(N), prof = ELEV[TRACKS[TRACK_IDX].n];
  if (!prof) return h;
  const P = prof.slice().sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < N; i++) {
    const f = i / N; let k = 0; while (k < P.length - 2 && P[k + 1][0] <= f) k++;
    const a = P[k], b = P[k + 1], t = clamp((f - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1);
    h[i] = a[1] + (b[1] - a[1]) * (1 - Math.cos(Math.PI * t)) / 2;
  }
  const w = Math.max(2, Math.round(115 / DS)), tmp = Float32Array.from(h);
  for (let pass = 0; pass < 2; pass++) { for (let i = 0; i < N; i++) { let s2 = 0; for (let k = -w; k <= w; k++) s2 += tmp[(i + k + N) % N]; h[i] = s2 / (2 * w + 1); } tmp.set(h); }
  // Reduz a amplitude global do perfil: preserva o caráter dos circuitos sem criar rampas agressivas.
  for (let i = 0; i < N; i++) h[i] *= 0.26;
  const sm = t => t * t * (3 - 2 * t), a0 = PITL.A0 - 60, b0 = PITL.B0 + 60, bl = 160;
  for (let i = 0; i < N; i++) {
    const r = relS(i * DS); let m = 0;
    if (r > a0 && r < b0) m = 1; else if (r > a0 - bl && r <= a0) m = sm((r - (a0 - bl)) / bl); else if (r >= b0 && r < b0 + bl) m = sm(1 - (r - b0) / bl);
    h[i] *= 1 - m;
  }
  return h;
})();
// grade de terreno: faixa da pista e pitlane com a altura da pista; o resto suavizado entre os trechos
const HG = (() => {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, PX[i]); x1 = Math.max(x1, PX[i]); z0 = Math.min(z0, PZ[i]); z1 = Math.max(z1, PZ[i]); }
  const M = 340, CS = 5; x0 -= M; z0 -= M; x1 += M; z1 += M;
  const nx = Math.ceil((x1 - x0) / CS) + 1, nz = Math.ceil((z1 - z0) / CS) + 1, g = new Float32Array(nx * nz);
  let mx = 0; for (let i = 0; i < N; i++) mx = Math.max(mx, Math.abs(HT[i]));
  if (mx < 0.05) return { flat: true, x0, z0, CS, nx, nz, g };
  const fix = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * CS, z = z0 + j * CS;
    let best = 1e18, bi = 0;
    for (let k = 0; k < N; k += 3) { const d = (PX[k] - x) ** 2 + (PZ[k] - z) ** 2; if (d < best) { best = d; bi = k; } }
    for (let k = bi - 3; k <= bi + 3; k++) { const kk = (k + N) % N, d = (PX[kk] - x) ** 2 + (PZ[kk] - z) ** 2; if (d < best) { best = d; bi = kk; } }
    const lat = (x - PX[bi]) * NX[bi] + (z - PZ[bi]) * NZ[bi], r = relS(bi * DS);
    const pitZ = r > PITL.A0 - 40 && r < PITL.B0 + 40 && lat * PIT_SIDE > 0 && lat * PIT_SIDE < 80;
    const id = j * nx + i; g[id] = HT[bi];
    if (best < 22 * 22 || pitZ) fix[id] = 1;
  }
  for (let it = 0; it < 180; it++) for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const id = j * nx + i; if (!fix[id]) g[id] = (g[id - 1] + g[id + 1] + g[id - nx] + g[id + nx]) * 0.25;
  }
  return { flat: false, x0, z0, CS, nx, nz, g, protectedVertices:fix };
})();
function groundH(x, z) {
  if (HG.flat) return 0;
  const fx = clamp((x - HG.x0) / HG.CS, 0, HG.nx - 1.001), fz = clamp((z - HG.z0) / HG.CS, 0, HG.nz - 1.001);
  const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, g = HG.g, n = HG.nx, id = j * n + i;
  const h00 = g[id], h10 = g[id + 1], h01 = g[id + n], h11 = g[id + n + 1];
  // Mesma diagonal (canto superior direito -> inferior esquerdo) usada no índice do terreno.
  // Assim a pista e o solo calculam exatamente a mesma altura dentro de cada triângulo.
  if (tx + tz <= 1) return h00 + tx * (h10 - h00) + tz * (h01 - h00);
  return h11 + (1 - tx) * (h01 - h11) + (1 - tz) * (h10 - h11);
}
// inclinação na direção do carro (positivo = subida)
function slopeAt(x, z, h) { if (HG.flat) return 0; const fx = Math.sin(h) * 2.5, fz = Math.cos(h) * 2.5; return (groundH(x + fx, z + fz) - groundH(x - fx, z - fz)) / 5; }
// distância lateral (absoluta) do centro do pitlane; null fora dele
function pitLaneLat(r) {
  if (r < PITL.A0 || r > PITL.B0) return null;
  const sm = t => t * t * (3 - 2 * t);
  if (r < PITL.A1) return 8 + (PIT_LC - 8) * sm((r - PITL.A0) / (PITL.A1 - PITL.A0));
  if (r > PITL.B1) return 8 + (PIT_LC - 8) * sm((PITL.B0 - r) / (PITL.B0 - PITL.B1));
  return PIT_LC;
}
const inPitRange = (d, m = 0) => { const r = relS(d); return r > PITL.A0 - m && r < PITL.B0 + m; };

// Faixa contínua ao longo da pista entre dois deslocamentos laterais
const tmpC = new THREE.Color();
function ribbon(latA, yA, latB, yB, colorFn, uvScale, fullRoadUV=false) {
  const pos = [], col = [], uv = [];
  for (let i = 0; i < N; i++) {
    const c = colorFn ? colorFn(i) : 0; if (c === null) continue;
    const j = (i + 1) % N;
    const ax = PX[i] + NX[i] * latA, az = PZ[i] + NZ[i] * latA, bx = PX[i] + NX[i] * latB, bz = PZ[i] + NZ[i] * latB;
    const cx = PX[j] + NX[j] * latA, cz = PZ[j] + NZ[j] * latA, dx = PX[j] + NX[j] * latB, dz = PZ[j] + NZ[j] * latB;
    pos.push(ax, yA, az, cx, yA, cz, bx, yB, bz, bx, yB, bz, cx, yA, cz, dx, yB, dz);
    if (colorFn) { tmpC.set(c); for (let k = 0; k < 6; k++) col.push(tmpC.r, tmpC.g, tmpC.b); }
    if (uvScale) {
      const vertical=latA===latB; const ua = vertical?yA:fullRoadUV ? (latA+HW)/(2*HW) : latA / uvScale, ub = vertical?yB:fullRoadUV ? (latB+HW)/(2*HW) : latB / uvScale, va = CUM[i] / uvScale, vb = CUM[i + 1] / uvScale;
      uv.push(ua, va, ua, vb, ub, va, ub, va, ua, vb, ub, vb);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (colorFn) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (uvScale) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();g.userData.trackRibbon=true;
  return g;
}
// Faixa transversal (linha pintada) numa distância da pista
function crossStrip(d, depth, color, latA, latB, y) {
  sampleTrack(d, T);
  const P = (a, l) => [T.x + T.tx * a + T.nx * l, y, T.z + T.tz * a + T.nz * l];
  const A = P(0, latA), B = P(0, latB), C = P(depth, latA), D = P(depth, latB);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...C, ...B, ...B, ...C, ...D], 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}
// Textura de placa gerada em canvas (sem arquivo externo)
function labelTexture(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = bg; g.fillRect(0, 0, 256, 96);
    g.fillStyle = fg; g.font = 'bold 64px system-ui, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 128, 52);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
{
  const matRoad = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const matOver = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const add = (g, m, shadow) => { const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = !!shadow; scene.add(mesh); return mesh; };
  const art=circuitArt(TRACK_ENV.kind);
  const matAsphalt = new THREE.MeshStandardMaterial({ map: trackAsphaltTex, normalMap:roadNormalTex,normalScale:new THREE.Vector2(.30,.30),roughnessMap:roadRoughTex, color: surfaceMaps?0xe1e3e5:TRACK_ENV.asphaltTint, roughness: 0.92, metalness: 0, envMapIntensity: 0.35, side: THREE.DoubleSide });
  const matKerb = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, envMapIntensity: 0.5, side: THREE.DoubleSide });
  add(ribbon(-HW, 0.02, HW, 0.02, null, 7, true), matAsphalt, true);
  // Rubber is in the opaque albedo, not two transparent full-circuit meshes.
  WX.pitRoad=matAsphalt.clone();WX.pitRoad.map=asphaltTex;WX.pitRoad.normalMap=surfaceMaps?.pit[1]||null;WX.pitRoad.roughnessMap=surfaceMaps?.pit[2]||null;
  const overlapsPit=(i,lo,hi)=>[i,(i+1)%N].some(k=>{const p=pitLaneLat(relS(k*DS));return p!==null&&p-PIT_LW<=hi&&p+PIT_LW>=lo;});
  add(ribbon(-HW + 0.15, 0.03, -HW + 0.45, 0.03, i=>overlapsPit(i,HW-.45,HW-.15)?null:0xffffff), matOver);
  add(ribbon(HW - 0.45, 0.03, HW - 0.15, 0.03, () => 0xffffff), matOver);
  const kerbCol = i => Math.abs(KS[i]) > 0.0035 ? (Math.floor(CUM[i] / Math.max(4.8,DS)) & 1 ? art.kerb[0] : art.kerb[1]) : null;
  add(ribbon(HW, 0.03, HW + KERB, 0.03, kerbCol), matKerb, true);
  add(ribbon(-HW - KERB, 0.03, -HW, 0.03, i=>overlapsPit(i,HW,HW+KERB)?null:kerbCol(i)), matKerb, true);
  // Faixa de brita curta após as zebras: define melhor o limite da pista e quebra o encontro reto com a grama.
  const gravelOnTurn = i => Math.abs(KS[i]) > 0.0022 ? 0xffffff : null;
  const matGravel = new THREE.MeshStandardMaterial({ map: gravelTex, color: 0xffffff, vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  add(ribbon(HW + KERB, 0.012, HW + KERB + 3.2, 0.012, gravelOnTurn, 4.5), matGravel, true);
  add(ribbon(-HW - KERB - 3.2, 0.012, -HW - KERB, 0.012, i=>overlapsPit(i,HW+KERB,HW+KERB+3.2)?null:gravelOnTurn(i), 4.5), matGravel, true);
  // Faixa pintada de escape: alternância verde/branco somente nas zonas de curva,
  // posicionada depois da brita para dar leitura de limite sem invadir o asfalto.
  const runoffCol = i => Math.abs(KS[i]) > 0.0028
    ? (Math.floor(CUM[i] / 7.0) & 1 ? art.escape[0] : art.escape[1])
    : null;
  add(ribbon(HW + KERB + 3.2, 0.014, HW + KERB + 5.0, 0.014, runoffCol), matKerb);
  add(ribbon(-HW - KERB - 5.0, 0.014, -HW - KERB - 3.2, 0.014, i=>overlapsPit(i,HW+KERB+3.2,HW+KERB+5)?null:runoffCol(i)), matKerb);
  const wallTex=canvasTex(64,256,(g,w,h)=>{g.fillStyle='#e4e1da';g.fillRect(0,0,w,h);let n=913;for(let k=0;k<3800;k++){n=(Math.imul(n,1664525)+1013904223)>>>0;const x=n%w,y=(n>>>8)%h;g.fillStyle=k%2?'#0000000d':'#ffffff22';g.fillRect(x,y,1,1+(n%2));}g.fillStyle='#a8a7a1';g.fillRect(0,0,w,2);g.fillStyle='#b8b6ae';g.fillRect(0,0,3,h);g.fillStyle='#f2f0e8';g.fillRect(w-3,0,3,h);});
  const matWall=new THREE.MeshLambertMaterial({map:wallTex,vertexColors:true,side:THREE.DoubleSide});
  const wallCol = i => (Math.floor(CUM[i] / 4.5) & 1) ? art.wall[0] : art.wall[1];
  add(ribbon(WALL, 0, WALL, 1.0, wallCol,4.5), matWall);
  add(ribbon(-WALL, 0, -WALL, 1.0, i => inPitRange(i * DS, 4) ? null : wallCol(i),4.5), matWall);

  // linha de largada/chegada quadriculada
  const pos = [], col = [], cw = new THREE.Color(0xffffff), cb = new THREE.Color(0x111111);
  sampleTrack(0, T);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 14; c++) {
    const k = ((r + c) & 1) ? cb : cw, a0 = r - 1, a1 = r, l0 = c - 7, l1 = c - 6;
    const P = (a, l) => [T.x + T.tx * a + T.nx * l, 0.035, T.z + T.tz * a + T.nz * l];
    const A = P(a0, l0), B = P(a0, l1), C = P(a1, l0), D = P(a1, l1);
    pos.push(...A, ...C, ...B, ...B, ...C, ...D);
    for (let q = 0; q < 6; q++) col.push(k.r, k.g, k.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  add(g, matOver);

  // Marcações do DRS: linha de detecção, linha de ativação e placas
  const boardGeo = new THREE.BoxGeometry(3.2, 1.2, 0.15), postGeo = new THREE.BoxGeometry(0.15, 1.6, 0.15);
  const matPost = new THREE.MeshLambertMaterial({ color: 0x23262c });
  const matDRS = new THREE.MeshBasicMaterial({ map: labelTexture('DRS', '#14a85a', '#ffffff') });
  const matDET = new THREE.MeshBasicMaterial({ map: labelTexture('DETECÇÃO', '#f2f2f2', '#14a85a') });
  const board = (d, mat, side = -1) => {
    sampleTrack(d, T);
    const grp = new THREE.Group();
    if (side === PIT_SIDE && inPitRange(d, 10)) side = -side;
    const lat = side * (HW + KERB + 2.6);
    grp.position.set(T.x + T.nx * lat, 0, T.z + T.nz * lat);
    grp.rotation.y = Math.atan2(T.tx, T.tz) + Math.PI;
    const b = new THREE.Mesh(boardGeo, mat); b.position.y = 2.0;
    const p1 = new THREE.Mesh(postGeo, matPost); p1.position.set(-1.2, 0.8, 0);
    const p2 = new THREE.Mesh(postGeo, matPost); p2.position.set(1.2, 0.8, 0);
    grp.add(b, p1, p2); scene.add(grp);
  };
  for (const z of DRS_ZONES) {
    scene.add(crossStrip(z.det, 0.5, 0xffffff, -HW, HW, 0.04));
    scene.add(crossStrip(z.start, 0.5, 0x1fdd5a, -HW, HW, 0.04));
    board(z.det - 4, matDET);
    board(z.start - 4, matDRS);
  }
  // Placas de referência de freada: 150, 100 e 50 m antes de cada curva forte, do lado de fora
  {
    const bGeo = new THREE.BoxGeometry(1.9, 0.95, 0.08), pGeo = new THREE.BoxGeometry(0.12, 1.3, 0.12);
    const bMat = {}; for (const n of [50, 100, 150, 200]) bMat[n] = new THREE.MeshBasicMaterial({ map: labelTexture(String(n), '#f4f4f4', '#111111') });
    const zones = [];
    for (let i = 0; i < N; i++) {                     // zona de freada: o perfil de velocidade cai até o mínimo da curva
      const pv = VP[(i + N - 1) % N];
      if (!(VP[i] < pv - 1e-3) || VP[(i + N - 2) % N] < pv - 1e-3) continue;   // início da queda
      let c = i, n = 0; while (VP[(c + 1) % N] < VP[c] - 1e-3 && n++ < N) c = (c + 1) % N;
      const top = pv, low = VP[c], len = mod((c - i + 1) * DS, L);
      if (top - low > 14 && top > 42) zones.push({ b: (i - 1) * DS, c: c * DS, len, side: -Math.sign(KS[(c + 3) % N]) || 1, top });
    }
    const placed = [];
    for (const z of zones) for (const m of [200, 150, 100, 50]) {
      if (m > z.len + 60 || (m === 200 && z.top < 70)) continue;   // não passa do início da reta
      const d = z.c - m;
      if (placed.some(q => Math.abs(mod(q - d + L / 2, L) - L / 2) < 30)) continue;
      placed.push(d);
      sampleTrack(d, T);
      let side = z.side; if (side === PIT_SIDE && inPitRange(d, 15)) side = -side;
      const lat = side * (HW + KERB + 1.8), grp = new THREE.Group();
      grp.position.set(T.x + T.nx * lat, 0, T.z + T.nz * lat); grp.rotation.y = Math.atan2(T.tx, T.tz) + Math.PI;
      const b = new THREE.Mesh(bGeo, bMat[m]); b.position.y = 1.55;
      const pst = new THREE.Mesh(pGeo, matPost); pst.position.y = 0.6;
      grp.add(b, pst); scene.add(grp);
    }
    window.__brakeBoards = placed.length;
  }
  // Área de box: retângulo amarelo pintado no asfalto + placa
  const quadAt = (s0, s1, l0, l1, color, opacity, y) => {
    const A = sampleTrack(s0, {}), B = sampleTrack(s1, {});
    const P = (t, l) => [t.x + t.nx * l, y, t.z + t.nz * l];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...P(A, l0), ...P(B, l0), ...P(A, l1), ...P(A, l1), ...P(B, l0), ...P(B, l1)], 3));
    g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
  };
  WX.road = matAsphalt; WX.kerb = matKerb;
}

// ---------------------------------------------------------------- Cenário
if(window.__apxSetStatus)window.__apxSetStatus('Preparando estruturas do circuito…');
const [environmentAssets,dayLight,venueAssets]=await Promise.all([
  loadEnvironmentAssets(THREE,GLTFLoader,{pines:TRACK_ENV.treeType==='pine'}),
  loadDayEnvironment(THREE,renderer),
  loadVenueAssets(THREE,GLTFLoader,TRACK_ENV)
]);
const venueReport={plants:0,buildings:0,garageTools:0,triangles:0,failures:venueAssets.failures};
dayEnvironment=dayLight.target;
environmentReport.failures.push(...environmentAssets.failures);
if(dayLight.error)environmentReport.failures.push('HDR: '+dayLight.error);
environmentReport.hdr=dayEnvironment?'HDR preparado':'fallback procedural';
let seed = 20261112;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const gantryLights = [];
const matLightOff = new THREE.MeshLambertMaterial({ color: 0x2a0505 });
const matLightOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.25, 0.2) });
const matLightGo = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 6, 0.8) });
{
  const matConcrete = new THREE.MeshLambertMaterial({ color: 0x9aa0a8 });
  const matRoof = new THREE.MeshLambertMaterial({ color: 0xd8dde4 });
  const matDark = new THREE.MeshLambertMaterial({ color: 0x23262c });
  const stepGeo = new THREE.BoxGeometry(3, 1, 60);
  const roofGeo = new THREE.BoxGeometry(17, 0.4, 62);
  const backGeo = new THREE.BoxGeometry(0.5, 10, 60);
  const personGeo = new THREE.BoxGeometry(0.55, 0.85, 0.55);
  const matPerson = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const palette = [0xe10600, 0x1e6bff, 0xffc400, 0xffffff, 0x19b36b, 0xff7a00, 0x222222];
  const dummy = new THREE.Object3D(), pc = new THREE.Color();

  // Mede a distância real até qualquer trecho do circuito. É reutilizada pelos
  // elementos de cenário para impedir que objetos sejam criados sobre o asfalto.
  const trackClearance = (x, z) => {
    let bestSq = Infinity;
    for (let j = 0; j < N; j += 4) {
      const dx = x - PX[j], dz = z - PZ[j];
      const d2 = dx * dx + dz * dz;
      if (d2 < bestSq) bestSq = d2;
    }
    return Math.sqrt(bestSq);
  };
  const standSiteClear = (dist, side) => {
    const probe = {}, base = WALL + 6;
    for (const along of [-29, -15, 0, 15, 29]) {
      sampleTrack(dist + along, probe);
      for (const lat of [base + 1.5, base + 7.5, base + 15.3]) {
        const x = probe.x + probe.nx * side * lat;
        const z = probe.z + probe.nz * side * lat;
        // Mantém uma margem além da borda da pista, inclusive perto de curvas que se cruzam.
        if (trackClearance(x, z) < 14.5) return false;
      }
    }
    return true;
  };

  function addStand(dist, side) {
    // Tenta o ponto original e, se estiver perto de outro trecho, procura uma
    // posição vizinha segura. Se não houver espaço, simplesmente não cria a arquibancada.
    const shifts = [0, 75, -75, 150, -150, 225, -225, 300, -300];
    let site = null;
    for (const shift of shifts) {
      const candidateDist = dist + shift;
      for (const candidateSide of [side, -side]) {
        if (candidateSide === PIT_SIDE && inPitRange(candidateDist, 45)) continue;
        if (!standSiteClear(candidateDist, candidateSide)) continue;
        site = { dist: candidateDist, side: candidateSide };
        break;
      }
      if (site) break;
    }
    if (!site) return;
    dist = site.dist; side = site.side;
    sampleTrack(dist, T);
    const g = new THREE.Group();
    g.position.set(T.x, 0, T.z); g.rotation.y = Math.atan2(T.tx, T.tz);
    const base = WALL + 6;
    // Kenney modules: front faces the track, six 10m bays. Existing clearance
    // tests remain, plus a check against the actual straight footprint.
    if(environmentAssets.stand.length){
      const transforms=[],crowdTransforms=[];
      const rot=side*Math.PI/2,world=new THREE.Vector3();
      g.updateMatrixWorld(true);
      let safe=true;
      for(let k=0;k<6;k++){
        const x=side*(base+7.2),z=-25+k*10;
        world.set(x,0,z).applyMatrix4(g.matrixWorld);
        const y=groundH(world.x,world.z);
        for(const dx of [-7.8,0,7.8])for(const dz of [-5,0,5]){
          world.set(x+dx,0,z+dz).applyMatrix4(g.matrixWorld);
          if(trackClearance(world.x,world.z)<WALL+.8 || Math.abs(groundH(world.x,world.z)-y)>2.5)safe=false;
        }
        transforms.push({x,y,z,rot,sx:10,sy:8.4,sz:15});
        // Seat rows are along source Z (0.234 .. 0.491), not source X.
        for(let row=0;row<5;row++)for(let seat=0;seat<7;seat++){
          const u=.266+row*.064, h=(.42+row*.058)*8.4;
          crowdTransforms.push({x:x+side*((u-.49)*15),y:y+h+.42,z:z-4.2+seat*1.4});
        }
      }
      if(safe){
        environmentReport.triangles+=addEnvironmentBatch(THREE,g,environmentAssets.stand,transforms);
        environmentReport.stands++;environmentReport.standModules+=transforms.length;
        const spectators=new THREE.InstancedMesh(personGeo,matPerson,crowdTransforms.length);
        crowdTransforms.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.updateMatrix();spectators.setMatrixAt(i,dummy.matrix);spectators.setColorAt(i,pc.set(palette[i%palette.length]));});
        spectators.instanceMatrix.needsUpdate=true;spectators.instanceColor.needsUpdate=true;spectators.computeBoundingSphere();g.add(spectators);
        scene.add(g);return;
      }
    }
    const crowd = new THREE.InstancedMesh(personGeo, matPerson, 5 * 48);
    let n = 0;
    const steps=new THREE.InstancedMesh(stepGeo,matConcrete,5), stepDummy=new THREE.Object3D();
    for (let k = 0; k < 5; k++) {
      const h = (k + 1) * 1.1;
      stepDummy.scale.set(1,h,1);stepDummy.position.set(side*(base+k*3+1.5),h/2,0);stepDummy.updateMatrix();steps.setMatrixAt(k,stepDummy.matrix);
      for (let m = 0; m < 48; m++) {
        dummy.position.set(side * (base + k * 3 + 1.5 + (rnd() - 0.5)), h + 0.42, -28.5 + m * 1.21 + (rnd() - 0.5) * 0.4);
        dummy.updateMatrix(); crowd.setMatrixAt(n, dummy.matrix);
        crowd.setColorAt(n, pc.set(palette[Math.floor(rnd() * palette.length)])); n++;
      }
    }
    crowd.instanceMatrix.needsUpdate = true; if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
    steps.instanceMatrix.needsUpdate=true;steps.computeBoundingSphere();g.add(steps,crowd);
    const back = new THREE.Mesh(backGeo, matDark); back.position.set(side * (base + 15.3), 5, 0); g.add(back);
    const roof = new THREE.Mesh(roofGeo, matRoof); roof.position.set(side * (base + 7.5), 10, 0); g.add(roof);
    scene.add(g);
  }
  addStand(-50, 1); addStand(30, 1); addStand(110, inPitRange(110, 40) ? 1 : -1);
  // Small showcase runs of detailed barriers, at the existing wall line.
  // Never change wall collision or the pit opening. Avoid curves and crossings.
  function addProtectionRun(parts,kind,preferred,side){
    if(!parts.length)return;
    const p={},probe={};let chosen=null;
    for(let shift=0;shift<L;shift+=40){
      const d=mod(preferred+shift,L),items=[];let safe=true;
      for(let k=0;k<10;k++){
        const at=d+k*4;sampleTrack(at,p);
        if(side===PIT_SIDE&&inPitRange(at,12)){safe=false;break;}
        const x=p.x+p.nx*side*(WALL+.11),z=p.z+p.nz*side*(WALL+.11);
        sampleTrack(at+2,probe);
        if(trackClearance(x,z)<WALL-1.0 || p.tx*probe.tx+p.tz*probe.tz<.998 || Math.abs(groundH(x,z)-groundH(x+p.tx*2,z+p.tz*2))>.22){safe=false;break;}
        const angle=Math.atan2(p.tx,p.tz);
        items.push({x,y:groundH(x,z),z,rot:angle+(kind==='rail'?(side>0?0:Math.PI):side*Math.PI/2),sx:kind==='rail'?4:16,sy:kind==='rail'?8:8.5,sz:4});
      }
      if(safe){chosen=items;break;}
    }
    if(!chosen)return;
    if(kind==='rail'){environmentReport.triangles+=addEnvironmentBatch(THREE,scene,parts,chosen);environmentReport.rails+=chosen.length;}
    else{
      const alternate=environmentAssets.white.length?environmentAssets.white:parts;
      environmentReport.triangles+=addEnvironmentBatch(THREE,scene,parts,chosen.filter((_,i)=>i%2===0));
      environmentReport.triangles+=addEnvironmentBatch(THREE,scene,alternate,chosen.filter((_,i)=>i%2===1));
      environmentReport.barriers+=chosen.length;
    }
  }
  addProtectionRun(environmentAssets.rail,'rail',L*.23,1);
  addProtectionRun(environmentAssets.red,'barrier',L*.62,-1);


  // Nuvens: sprites com textura de canvas, altas e distantes
  const cloudTex = canvasTex(256, 128, (g, w, h) => {
    for (let i = 0; i < 16; i++) {
      const x = 40 + Math.random() * 176, y = 52 + Math.random() * 36, r = 20 + Math.random() * 30;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
  });
  cloudTex.wrapS = cloudTex.wrapT = THREE.ClampToEdgeWrapping;
  const cloudMat = WX.cloud = new THREE.SpriteMaterial({ map: cloudTex, color: new THREE.Color(1.25, 1.25, 1.3), fog: false, depthWrite: false, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 0; i++) {
    const cl = new THREE.Sprite(cloudMat), a = rnd() * 6.2832, r = 500 + rnd() * 800, sc = 160 + rnd() * 220;
    cl.position.set(Math.cos(a) * r, 230 + rnd() * 150, Math.sin(a) * r - 40);
    cl.scale.set(sc, sc * 0.45, 1);
    scene.add(cl);
  }

  // Pórtico de largada com 5 luzes
  sampleTrack(0, T);
  const gan = new THREE.Group();
  gan.position.set(T.x, 0, T.z); gan.rotation.y = Math.atan2(T.tx, T.tz);
  const postGeo = new THREE.BoxGeometry(0.6, 7.5, 0.6);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(postGeo, matDark); p.position.set(s * (HW + 3), 3.75, 0); gan.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(2 * (HW + 3) + 0.6, 1.2, 0.7), matDark); beam.position.y = 7.4; gan.add(beam);
  const lg = new THREE.BoxGeometry(0.8, 0.8, 0.2);
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(lg, matLightOff); m.position.set((2 - i) * 1.3, 7.4, -0.42); gan.add(m); gantryLights.push(m);
  }
  scene.add(gan);

  // Identidade de cenário: árvores seguem a extensão real da pista (inclusive em circuitos longos).
  window.__grassPlane && window.__grassPlane.material.color.setHex(TRACK_ENV.grassTint);
  const treeCount = TRACK_ENV.treeCount;
  // O mesmo teste de distância protege árvores, montanhas, edifícios e placas.
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.48, TRACK_ENV.treeType === 'pine' ? 4.8 : 3.2, 7);
  const trunkMat = new THREE.MeshLambertMaterial({ color: TRACK_ENV.treeType === 'coastal' || TRACK_ENV.treeType === 'palm' ? 0x806044 : 0x62462f });
  let crownGeo;
  if (TRACK_ENV.treeType === 'pine') crownGeo = new THREE.ConeGeometry(3.9, 9.5, 7, 2);
  else if (TRACK_ENV.treeType === 'palm' || TRACK_ENV.treeType === 'coastal') crownGeo = new THREE.IcosahedronGeometry(2.9, 1);
  else crownGeo = new THREE.IcosahedronGeometry(3.2, 1);
  const crownMat = new THREE.MeshLambertMaterial({
    color: TRACK_ENV.treeType === 'pine' ? 0x28533a : TRACK_ENV.treeType === 'palm' || TRACK_ENV.treeType === 'coastal' ? 0x39734a : 0x2f7138
  });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  const treeDummy = new THREE.Object3D();
  let placedTrees = 0;
  const pineCells=new Map(),pineLimit=selectedPines(treeCount);let pineCount=0;
  const venuePlant=venueAssets.parts.palm||venueAssets.parts.tropical,venuePlantCells=new Map();let venuePlantCount=0;
  for (let i = 0; i < treeCount; i++) {
    const d = mod((i + rnd() * 0.72) / treeCount * L, L);
    sampleTrack(d, T);
    let side = rnd() < 0.5 ? -1 : 1;
    if (inPitRange(d, 45) && side === PIT_SIDE && rnd() < 0.72) side = -side;
    const along = (rnd() - 0.5) * 18;
    let position = null;
    for (let attempt = 0; attempt < 7; attempt++) {
      const candidateSide = attempt % 2 ? -side : side;
      const offset = 42 + rnd() * 105 + Math.floor(attempt / 2) * 42;
      const x = T.x + T.nx * candidateSide * offset + T.tx * along;
      const z = T.z + T.nz * candidateSide * offset + T.tz * along;
      if (trackClearance(x, z) < 30) continue;
      position = { x, z };
      break;
    }
    // Um ponto sem espaço seguro é omitido, nunca deixado na origem (0,0,0).
    if (!position) continue;
    const { x, z } = position;
    const scale = (TRACK_ENV.treeType === 'pine' ? 0.9 : 0.82) + rnd() * 0.75;
    const rot = rnd() * Math.PI * 2;
    treeDummy.position.set(x, (TRACK_ENV.treeType === 'pine' ? 2.4 : 1.6) * scale, z);
    treeDummy.rotation.set(0, rot, 0); treeDummy.scale.setScalar(scale); treeDummy.updateMatrix();
    trunks.setMatrixAt(placedTrees, treeDummy.matrix);
    const crownY = TRACK_ENV.treeType === 'pine' ? 7.0 : 4.3;
    treeDummy.position.set(x, crownY * scale, z);
    if (TRACK_ENV.treeType === 'palm' || TRACK_ENV.treeType === 'coastal') treeDummy.scale.set(1.5 * scale, 0.55 * scale, 1.5 * scale);
    else treeDummy.scale.set((0.9 + rnd() * 0.25) * scale, (0.95 + rnd() * 0.3) * scale, (0.9 + rnd() * 0.25) * scale);
    treeDummy.updateMatrix(); crowns.setMatrixAt(placedTrees, treeDummy.matrix);
    // One asset tree replaces one existing procedural tree. Cap the high-detail
    // population; every other tree stays on the original cheap spatial batches.
    if(environmentAssets.pines.length && pineCount<pineLimit && i%6===0){
      const variant=pineCount%environmentAssets.pines.length,part=environmentAssets.pines[variant];
      const size=9.2*scale/part.height,key=[variant,Math.floor(x/180),Math.floor(z/180)].join(',');
      if(!pineCells.has(key))pineCells.set(key,{part,items:[]});
      pineCells.get(key).items.push({x,y:groundH(x,z),z,rot,sx:size,sy:size,sz:size});
      pineCount++;continue;
    }
    if(venuePlant && venuePlantCount<24 && i%5===0){
      const palm=TRACK_ENV.treeType==='palm';
      // For understory, offset the shrub from the original trunk. For palms, replace the procedural tree.
      const px=palm?x:x+Math.cos(rot)*4,pz=palm?z:z+Math.sin(rot)*4;
      if(trackClearance(px,pz)>=34){
        const key=Math.floor(px/180)+','+Math.floor(pz/180);
        if(!venuePlantCells.has(key))venuePlantCells.set(key,[]);
        venuePlantCells.get(key).push({x:px,y:groundH(px,pz),z:pz,rot,height:palm?6.5*scale:1.5*scale});venuePlantCount++;
        if(palm)continue;
      }
    }
    placedTrees++;
  }
  for(const items of venuePlantCells.values())venueReport.triangles+=addVenue(THREE,scene,venuePlant,items);
  venueReport.plants=venuePlantCount;
  // InstancedMesh deixa de desenhar as instâncias não utilizadas.
  trunks.count = placedTrees; crowns.count = placedTrees;
  trunks.instanceMatrix.needsUpdate = true; crowns.instanceMatrix.needsUpdate = true;
  trunks.castShadow = crowns.castShadow = false;
  // Spatial batches: the GPU no longer draws every tree on the whole circuit in one huge batch.
  const treeCells=new Map(),treeMatrix=new THREE.Matrix4();
  for(let i=0;i<placedTrees;i++){trunks.getMatrixAt(i,treeMatrix);const k=Math.floor(treeMatrix.elements[12]/180)+','+Math.floor(treeMatrix.elements[14]/180);if(!treeCells.has(k))treeCells.set(k,[]);treeCells.get(k).push(i);}
  for(const indices of treeCells.values())for(const source of [trunks,crowns]){const batch=new THREE.InstancedMesh(source.geometry,source.material,indices.length);for(let j=0;j<indices.length;j++){source.getMatrixAt(indices[j],treeMatrix);batch.setMatrixAt(j,treeMatrix);}batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();batch.castShadow=false;scene.add(batch);}
  trunks.dispose();crowns.dispose();
  for(const {part,items} of pineCells.values())environmentReport.triangles+=addEnvironmentBatch(THREE,scene,[part],items);
  environmentReport.pines=pineCount;


  // Arquibancadas extras em Interlagos: público distribuído por mais de um setor do circuito.
  if (TRACK_ENV.forest) { addStand(L * 0.24, 1); addStand(L * 0.63, -1); }

  // Elementos de cenário específicos, posicionados em relação à pista para funcionarem em qualquer escala.
  const trackBounds = (() => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < N; i += 4) { minX = Math.min(minX, PX[i]); maxX = Math.max(maxX, PX[i]); minZ = Math.min(minZ, PZ[i]); maxZ = Math.max(maxZ, PZ[i]); }
    return { minX, maxX, minZ, maxZ, cx: (minX + maxX) * 0.5, cz: (minZ + maxZ) * 0.5 };
  })();

  if (TRACK_ENV.coast) {
    // Faixa de areia e mar atrás do perímetro: não cruza o asfalto nem as áreas de escape.
    const w = Math.max(1500, trackBounds.maxX - trackBounds.minX + 900);
    const shoreZ = trackBounds.minZ - 210;
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(w, 92), new THREE.MeshLambertMaterial({ color: 0xc7b98f, roughness: 1 }));
    sand.rotation.x = -Math.PI / 2; sand.position.set(trackBounds.cx, 0.018, shoreZ); sand.renderOrder = -1; sand.receiveShadow = true; scene.add(sand);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.2, 720), new THREE.MeshStandardMaterial({ color: 0x236c91, roughness: 0.28, metalness: 0.12, transparent: true, opacity: 0.96 }));
    water.rotation.x = -Math.PI / 2; water.position.set(trackBounds.cx, 0.024, shoreZ - 400); water.renderOrder = 0; scene.add(water);
    // Fileira de postes de madeira na orla para dar escala ao horizonte costeiro.
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 5.5, 7), poleMat = new THREE.MeshLambertMaterial({ color: 0x72583e });
    for (let i = 0; i < 18; i++) {
      const x = trackBounds.minX + (trackBounds.maxX - trackBounds.minX) * i / 17;
      const pole = new THREE.Mesh(poleGeo, poleMat); pole.position.set(x, 2.75, shoreZ + 8 + Math.sin(i * 0.7) * 3); scene.add(pole);
    }
  }

  if (TRACK_ENV.mountains) {
    const rockMatA = new THREE.MeshStandardMaterial({ color: 0x58695e, roughness: 1, flatShading: true });
    const rockMatB = new THREE.MeshStandardMaterial({ color: 0x778078, roughness: 1, flatShading: true });
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xbfcac8, flatShading: true });
    for (let i = 0; i < 12; i++) {
      const d = L * (i + 0.28) / 12; sampleTrack(d, T);
      const side = i % 2 ? -1 : 1;
      const h = 115 + rnd() * 90, r = 105 + rnd() * 55;
      let safe = null;
      for (let attempt = 0; attempt < 8; attempt++) {
        const off = r + 115 + rnd() * 35 + attempt * 55;
        const x = T.x + T.nx * side * off, z = T.z + T.nz * side * off;
        if (trackClearance(x, z) >= r + 70) { safe = { x, z }; break; }
      }
      // Se o relevo do circuito não oferece espaço, não criamos uma montanha sobre a pista.
      if (!safe) continue;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14, 3), i % 2 ? rockMatA : rockMatB);
      peak.position.set(safe.x, h * 0.46, safe.z); peak.rotation.y = rnd() * Math.PI; peak.castShadow = false; scene.add(peak);
      if (h > 175) {
        const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.25, h * 0.20, 12, 2), snowMat);
        cap.position.set(safe.x, h * 0.82, safe.z); cap.rotation.y = peak.rotation.y; scene.add(cap);
      }
    }
  }

  if (TRACK_ENV.buildings) {
    const winTex = canvasTex(128, 256, (g, w, h) => {
      g.fillStyle = '#263746'; g.fillRect(0, 0, w, h);
      for (let y = 8; y < h - 5; y += 15) for (let x = 7; x < w - 4; x += 13) {
        const lit = rnd() > 0.34;
        g.fillStyle = lit ? 'rgba(170,207,222,0.68)' : 'rgba(8,18,27,0.8)';
        g.fillRect(x, y, 7, 8);
      }
    });
    const buildingMat = new THREE.MeshStandardMaterial({ map: winTex, color: 0xa9bdc8, roughness: 0.42, metalness: 0.28, emissive: 0x14212b, emissiveIntensity: 0.28 });
    const topMat = new THREE.MeshStandardMaterial({ color: 0x384d5d, metalness: 0.45, roughness: 0.38 });
    const buildingN = TRACK_ENV.kind === 'urban' ? 10 : 5;
    for (let i = 0; i < buildingN; i++) {
      const d = L * (i + 0.35) / buildingN; sampleTrack(d, T);
      const side = i % 2 ? -1 : 1, off = 105 + rnd() * 105;
      const w = 18 + rnd() * 22, depth = 18 + rnd() * 24, h = (TRACK_ENV.kind === 'urban' ? 48 : 25) + rnd() * (TRACK_ENV.kind === 'urban' ? 72 : 36);
      let safe = null;
      for (let attempt = 0; attempt < 6; attempt++) {
        const candidateOff = off + attempt * 55;
        const x = T.x + T.nx * side * candidateOff, z = T.z + T.nz * side * candidateOff;
        if (trackClearance(x, z) >= Math.max(w, depth) * 0.7 + 48) { safe = { x, z }; break; }
      }
      if (!safe) continue;
      const { x, z } = safe;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), buildingMat); body.position.set(x, h / 2, z); body.castShadow = true; body.receiveShadow = true; scene.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, 2.2, depth * 1.05), topMat); roof.position.set(x, h + 1.1, z); scene.add(roof);
      if (i % 3 === 0) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 8, 6), topMat); mast.position.set(x, h + 6, z); scene.add(mast);
      }
    }
  }

  // Industrial service buildings beyond the track perimeter; not collision objects.
  for(const [name,fraction,side,height] of [['building-k',.34,1,5],['building-s',.71,-1,6],['shipping-container-a',.84,1,2.6]]){
    const asset=venueAssets.parts[name];if(!asset)continue;
    const t=sampleTrack(L*fraction,{}),radius=Math.hypot(asset.size.x,asset.size.z)*height/asset.size.y*.5;
    for(let attempt=0;attempt<5;attempt++){
      const off=85+attempt*35,x=t.x+t.nx*side*off,z=t.z+t.nz*side*off;
      if(trackClearance(x,z)<radius+48)continue;
      const y=groundH(x,z);if(Math.abs(groundH(x+radius,z)-y)>1.5||Math.abs(groundH(x-radius,z)-y)>1.5||Math.abs(groundH(x,z+radius)-y)>1.5||Math.abs(groundH(x,z-radius)-y)>1.5)continue;
      venueReport.triangles+=addVenue(THREE,scene,asset,[{x,y,z,rot:Math.atan2(t.tx,t.tz),height}]);venueReport.buildings++;break;
    }
  }

  // Placas de publicidade discretas, com nome do circuito e identidade do Apex Rush.
  const signTex = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#0b111b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8f83ff'; g.fillRect(0, 0, 9, h);
    g.fillStyle = '#202a39'; g.fillRect(22, 14, 468, 100);
    g.fillStyle = '#8f83ff'; g.fillRect(34, 25, 4, 78);
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#ffffff'; g.font = '900 38px system-ui, Arial';
    g.fillText('APEX RUSH', 54, 58);
    g.fillStyle = '#aab5c7'; g.font = '700 13px system-ui, Arial';
    g.fillText('RACING SERIES', 56, 88);
    g.textAlign = 'right'; g.fillStyle = '#ffffff'; g.font = '800 23px system-ui, Arial';
    g.fillText(TRACKS[TRACK_IDX].n.toUpperCase(), 472, 57);
    g.fillStyle = '#aab5c7'; g.font = '700 11px system-ui, Arial';
    g.fillText('OFFICIAL CIRCUIT', 472, 84);
    g.fillStyle = '#8f83ff'; g.fillRect(54, 102, 82, 3);
  });
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
  for (const d of [L * 0.12, L * 0.48, L * 0.78]) {
    sampleTrack(d, T);
    let side = TRACK_ENV.kind === 'urban' ? (d === L * 0.48 ? -1 : 1) : (d === L * 0.12 ? -1 : 1);
    const off = WALL + 4.5;
    let signX = T.x + T.nx * side * off, signZ = T.z + T.nz * side * off;
    if (trackClearance(signX, signZ) < 14.5) {
      side = -side; signX = T.x + T.nx * side * off; signZ = T.z + T.nz * side * off;
      if (trackClearance(signX, signZ) < 14.5) continue;
    }
    const grp = new THREE.Group();
    grp.position.set(signX, 0, signZ); grp.rotation.y = Math.atan2(T.tx, T.tz);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.8), signMat); board.position.y = 2.5; grp.add(board);
    const legGeo = new THREE.BoxGeometry(0.18, 2.5, 0.18), legMat = new THREE.MeshLambertMaterial({ color: 0x343942 });
    for (const x of [-4.8, 4.8]) { const leg = new THREE.Mesh(legGeo, legMat); leg.position.set(x, 1.25, 0); grp.add(leg); }
    scene.add(grp);
  }
}

// ---------------------------------------------------------------- Carros (geometrias compartilhadas, criadas uma única vez)
// Formas do carro: vista de cima extrudada na vertical, perfil lateral extrudado na largura, bico por revolução
function extrudeTop(pts, h, bevel) {
  const sh = new THREE.Shape();
  pts.forEach(([x, z], k) => k ? sh.lineTo(x, -z) : sh.moveTo(x, -z));
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  g.rotateX(-Math.PI / 2);
  return g;
}
function extrudeSide(pts, w, bevel) {
  const sh = new THREE.Shape();
  pts.forEach(([z, y], k) => k ? sh.lineTo(-z, y) : sh.moveTo(-z, y));
  const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 4 });
  g.rotateY(Math.PI / 2); g.translate(-w / 2, 0, 0);
  return g;
}
const mirrorX = pts => pts.map(([x, z]) => [-x, z]).reverse();
const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const POD_R = [[0.36, 0.55], [0.74, 0.4], [0.8, -0.1], [0.66, -0.75], [0.44, -1.25], [0.36, -1.25]];
const GEO = {
  floor: extrudeTop([[-0.5, 1.15], [0.5, 1.15], [0.8, 0.55], [0.8, -1.65], [-0.8, -1.65], [-0.8, 0.55]], 0.03, 0.01),
  chassis: extrudeTop([[-0.22, 1.15], [0.22, 1.15], [0.4, 0.35], [0.41, -0.2], [0.36, -1.2], [0.2, -1.9], [-0.2, -1.9], [-0.36, -1.2], [-0.41, -0.2], [-0.4, 0.35]], 0.3, 0.06),
  podR: extrudeTop(POD_R, 0.24, 0.06),
  podL: extrudeTop(mirrorX(POD_R), 0.24, 0.06),
  cover: extrudeSide([[0.15, 0.5], [0.15, 0.66], [-0.3, 1.0], [-0.85, 1.0], [-1.55, 0.66], [-1.95, 0.52], [-1.95, 0.5]], 0.36, 0.05),
  intake: new THREE.BoxGeometry(0.22, 0.15, 0.04),
  nose: lathe([[0.27, 0], [0.26, 0.35], [0.21, 0.8], [0.14, 1.25], [0.08, 1.55], [0.0, 1.62]], 14).rotateX(Math.PI / 2).scale(1, 0.62, 1),
  fwing: new THREE.BoxGeometry(1.9, 0.04, 0.42),
  fflap: new THREE.BoxGeometry(1.7, 0.03, 0.2),
  fplate: new THREE.BoxGeometry(0.04, 0.24, 0.55),
  cockpit: new THREE.BoxGeometry(0.46, 0.06, 0.75),
  helmet: new THREE.SphereGeometry(0.17, 16, 12),
  visor: new THREE.BoxGeometry(0.22, 0.06, 0.12),
  halo: new THREE.TorusGeometry(0.3, 0.035, 8, 18, Math.PI).rotateX(Math.PI / 2),
  haloPillar: new THREE.BoxGeometry(0.05, 0.26, 0.05),
  mirror: new THREE.BoxGeometry(0.16, 0.07, 0.04),
  mirrorStalk: new THREE.BoxGeometry(0.2, 0.02, 0.02),
  rwing: new THREE.BoxGeometry(1.5, 0.06, 0.42),
  rflap: new THREE.BoxGeometry(1.5, 0.2, 0.05),
  rplate: new THREE.BoxGeometry(0.04, 0.55, 0.62),
  rpylon: new THREE.BoxGeometry(0.1, 0.45, 0.25),
  beam: new THREE.BoxGeometry(1.0, 0.04, 0.2),
  blight: new THREE.BoxGeometry(0.2, 0.1, 0.05),
  tire: lathe([[0.2, -0.18], [0.3, -0.185], [0.335, -0.16], [0.345, -0.08], [0.345, 0.08], [0.335, 0.16], [0.3, 0.185], [0.2, 0.18]], 28).rotateZ(Math.PI / 2),
  band: new THREE.TorusGeometry(0.295, 0.018, 5, 36).rotateY(Math.PI / 2),
  rim: new THREE.CylinderGeometry(0.205, 0.205, 0.34, 18).rotateZ(Math.PI / 2),
  brakeDisc: new THREE.CylinderGeometry(0.17, 0.17, 0.018, 24).rotateZ(Math.PI / 2),
  hub: new THREE.CylinderGeometry(0.065, 0.065, 0.36, 14).rotateZ(Math.PI / 2),
  spoke: new THREE.BoxGeometry(0.35, 0.4, 0.06),
  swBody: new THREE.BoxGeometry(0.24, 0.12, 0.03),
  swGrip: new THREE.BoxGeometry(0.05, 0.15, 0.05),
  swScreen: new THREE.BoxGeometry(0.1, 0.045, 0.005),
  swLed: new THREE.BoxGeometry(0.014, 0.01, 0.005)
};
const MAT = {
  carbon: new THREE.MeshStandardMaterial({ color: 0x16181b, roughness: 0.42, metalness: 0.15 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.92, metalness: 0 }),
  rim: new THREE.MeshStandardMaterial({ color: 0x9aa1aa, roughness: 0.28, metalness: 0.85 }),
  spoke: new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.4, metalness: 0.6 }),
  brakeDisc: new THREE.MeshStandardMaterial({ color: 0x777e87, roughness: 0.34, metalness: 0.88 }),
  caliper: new THREE.MeshStandardMaterial({ color: 0xc52a35, roughness: 0.48, metalness: 0.28 }),
  helmet: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.25, metalness: 0.1 }),
  visor: new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.05, metalness: 0.6 }),
  bandS: new THREE.MeshStandardMaterial({ color: 0xff2a1f, roughness: 0.6 }),
  bandM: new THREE.MeshStandardMaterial({ color: 0xffd21a, roughness: 0.6 }),
  bandH: new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.6 }),
  bandI: new THREE.MeshStandardMaterial({ color: 0x2fd35b, roughness: 0.6 }),
  bandW: new THREE.MeshStandardMaterial({ color: 0x2f7cff, roughness: 0.6 }),
  blOff: new THREE.MeshStandardMaterial({ color: 0x3a0606, roughness: 0.4 }),
  blOn: new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.3, 0.25) }),
  screen: new THREE.MeshBasicMaterial({ color: 0x0c2a1c }),
  ledOff: new THREE.MeshBasicMaterial({ color: 0x1a1a1a }),
  ledG: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 4, 0.8) }),
  ledR: new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.25) }),
  ledB: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.2, 5) })
};
function makeCar(color, accent, withWheel, soft) {
  // pintura com verniz: reflete o ambiente gerado acima
  const body = new THREE.MeshPhysicalMaterial({ color, roughness: 0.29, metalness: 0.16, clearcoat: 0.92, clearcoatRoughness: 0.075, envMapIntensity: 0.72 });
  const acc = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.35, metalness: 0.2 });
  const band = soft ? MAT.bandS : MAT.bandM;
  const g = new THREE.Group();
  const shell = new THREE.Group(); g.add(shell);
  const contactShadow = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false }));
  contactShadow.position.y = 0.018; contactShadow.scale.set(1.18, 1, 2.25); contactShadow.renderOrder = 1; g.add(contactShadow);
  const part = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.userData.part = mat === body ? 'body' : mat === acc ? 'accent' : ''; (parent || shell).add(m); return m; };
  part(GEO.floor, MAT.carbon, 0, 0.1, 0);
  part(GEO.chassis, body, 0, 0.24, 0);
  part(GEO.podR, body, 0, 0.2, 0); part(GEO.podL, body, 0, 0.2, 0);
  // Inserções de fibra de carbono nas laterais dos sidepods: detalhe visual leve.
  const sideCarbonGeo = new THREE.BoxGeometry(0.028, 0.105, 0.92);
  for (const sx of [-1, 1]) {
    const sideCarbon = part(sideCarbonGeo, MAT.carbon, sx * 0.79, 0.285, -0.12);
    sideCarbon.material = MAT.carbon;
  }
  part(GEO.cover, body, 0, 0, 0);
  part(GEO.intake, MAT.carbon, 0, 0.93, -0.27);
  part(GEO.nose, body, 0, 0.4, 0.95);
  part(GEO.fwing, acc, 0, 0.12, 2.4);
  // Filete técnico escuro na asa dianteira para separar visualmente os planos.
  const wingEdgeGeo = new THREE.BoxGeometry(1.52, 0.018, 0.035);
  part(wingEdgeGeo, MAT.carbon, 0, 0.145, 2.49);
  part(GEO.fflap, acc, 0, 0.19, 2.28).rotation.x = 0.35;
  part(GEO.fplate, body, 0.95, 0.2, 2.38); part(GEO.fplate, body, -0.95, 0.2, 2.38);
  part(GEO.cockpit, MAT.carbon, 0, 0.6, 0.3);
  const helmet = new THREE.Group(); helmet.position.set(0, 0.74, 0.2);
  part(GEO.helmet, MAT.helmet, 0, 0, 0, helmet); part(GEO.visor, MAT.visor, 0, 0.02, 0.12, helmet);
  g.add(helmet);
  part(GEO.halo, MAT.carbon, 0, 0.86, 0.22);
  part(GEO.haloPillar, MAT.carbon, 0, 0.74, 0.52);
  for (const sx of [-1, 1]) { part(GEO.mirror, MAT.carbon, sx * 0.56, 0.68, 0.5); part(GEO.mirrorStalk, MAT.carbon, sx * 0.44, 0.65, 0.5); }
  part(GEO.rpylon, MAT.carbon, 0, 0.72, -1.95);
  part(GEO.beam, acc, 0, 0.56, -2.05);
  part(GEO.rwing, acc, 0, 1.0, -2.0);
  const flap = part(GEO.rflap, body, 0, 0.86, -2.2);
  part(GEO.rplate, body, 0.75, 0.8, -2.0); part(GEO.rplate, body, -0.75, 0.8, -2.0);
  const blight = part(GEO.blight, MAT.blOff, 0, 0.48, -2.3);
  // rodas: pivô (esterço) > grupo de giro > pneu/faixa do composto/aro/raio
  const spins = [], pivots = [], bands = [], wheelSuspension = [], brakeDiscs = [];
  for (const [x, z, front] of [[0.86, 1.4, 1], [-0.86, 1.4, 1], [0.88, -1.45, 0], [-0.88, -1.45, 0]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.345, z);
    const spin = new THREE.Group();
    const tireMesh = part(GEO.tire, MAT.tire, 0, 0, 0, spin);
    bands.push(part(GEO.band, band, 0.188, 0, 0, spin), part(GEO.band, band, -0.188, 0, 0, spin));
    const brakeDisc = new THREE.Mesh(GEO.brakeDisc, MAT.brakeDisc.clone());
    spin.add(brakeDisc, new THREE.Mesh(GEO.hub, MAT.rim), new THREE.Mesh(GEO.rim, MAT.rim), new THREE.Mesh(GEO.spoke, MAT.spoke));
    brakeDiscs.push({ mesh: brakeDisc, heat: 0, front: !!front });
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.145, 0.12), MAT.caliper); caliper.position.set(x > 0 ? 0.14 : -0.14, 0.04, 0.1); caliper.castShadow = true; pivot.add(caliper);
    if (!front) spin.scale.x = 1.2;
    pivot.add(spin); g.add(pivot); spins.push(spin); wheelSuspension.push({ pivot, x, z, front: !!front, tireMesh, baseTireScale: tireMesh.scale.clone(), currentY: 0.345, velocityY: 0 }); if (front) pivots.push(pivot);
  }
  // volante com tela e LEDs de giro (só visível na câmera de cockpit)
  let wheel = null; const leds = [];
  if (withWheel) {
    wheel = new THREE.Group(); wheel.position.set(0, 0.7, 0.35); wheel.rotation.x = 0.35; wheel.scale.setScalar(0.9);
    part(GEO.swBody, MAT.carbon, 0, 0, 0, wheel);
    part(GEO.swGrip, MAT.carbon, 0.14, -0.01, 0, wheel); part(GEO.swGrip, MAT.carbon, -0.14, -0.01, 0, wheel);
    part(GEO.swScreen, MAT.screen, 0, -0.005, -0.017, wheel);
    for (let i = 0; i < 10; i++) leds.push(part(GEO.swLed, MAT.ledOff, 0.081 - i * 0.018, 0.045, -0.017, wheel));
    wheel.visible = false;
    g.add(wheel);
  }
  scene.add(g);
  return { group: g, shell, contactShadow, wheelSuspension, brakeDiscs, bands, spins, pivots, spinA: 0, flap, flapA: 0, blight, bOn: false, helmet, wheel, leds, ledN: -1 };
}
function setBrakeLight(car, on) { if (car.bOn !== on) { car.bOn = on; car.blight.material = on ? MAT.blOn : MAT.blOff; } }

// ---------------------------------------------------------------- Partículas (pools fixos, nada é criado no loop)
const smokeTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  return new THREE.CanvasTexture(c);
})();
const SMOKE_N = 96, smoke = []; let smokeIdx = 0;
for (let i = 0; i < SMOKE_N; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 }));
  sp.visible = false; scene.add(sp);
  smoke.push({ sp, life: 0, max: 1, vx: 0, vz: 0 });
}
function spawnSmoke(x, z, color, vx, vz) {
  const q = smoke[smokeIdx]; smokeIdx = (smokeIdx + 1) % SMOKE_N;
  q.life = q.max = 0.7 + Math.random() * 0.4;
  q.sp.position.set(x + (Math.random() - 0.5) * 0.4, 0.35 + groundH(x, z), z + (Math.random() - 0.5) * 0.4);
  q.vx = vx * 0.25; q.vz = vz * 0.25;
  q.sp.material.color.setHex(color); q.sp.visible = true;
}
const SPARK_N = 48, sparks = []; let sparkIdx = 0;
{
  const geo = new THREE.BoxGeometry(0.09, 0.09, 0.09), mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 3.5, 0.8) });
  for (let i = 0; i < SPARK_N; i++) { const m = new THREE.Mesh(geo, mat); m.visible = false; scene.add(m); sparks.push({ m, life: 0, vx: 0, vy: 0, vz: 0 }); }
}
function spawnSparks(x, y, z, n) {
  for (let k = 0; k < n; k++) {
    const q = sparks[sparkIdx]; sparkIdx = (sparkIdx + 1) % SPARK_N;
    q.m.position.set(x, y + groundH(x, z), z);
    q.vx = (Math.random() - 0.5) * 9; q.vy = 2 + Math.random() * 4; q.vz = (Math.random() - 0.5) * 9;
    q.life = 0.3 + Math.random() * 0.25; q.m.visible = true;
  }
}
// Marcas de borracha em uma única chamada de desenho (InstancedMesh), com dissipação gradual.
const SKID_N = 192, skidGeo = new THREE.PlaneGeometry(0.14, 0.92).rotateX(-Math.PI / 2);
const skidAlphaAttr = new THREE.InstancedBufferAttribute(new Float32Array(SKID_N), 1);
skidGeo.setAttribute('instanceAlpha', skidAlphaAttr);
const skidMat = new THREE.MeshBasicMaterial({ color: 0x24272d, transparent: true, opacity: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
skidMat.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float instanceAlpha;\nvarying float vSkidAlpha;');
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkidAlpha = instanceAlpha;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSkidAlpha;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vSkidAlpha;');
};
skidMat.customProgramCacheKey = () => 'apex-rush-skid-alpha-v1';
const skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, SKID_N); skidMesh.frustumCulled = false; skidMesh.receiveShadow = false; scene.add(skidMesh);
const skidPool = Array.from({ length: SKID_N }, (_, i) => ({ index: i, life: 0, max: 7 }));
const skidDummy = new THREE.Object3D();
let skidIdx = 0, skidAcc = 0;
skidDummy.scale.set(0, 0, 0); skidDummy.updateMatrix();
for (let i = 0; i < SKID_N; i++) skidMesh.setMatrixAt(i, skidDummy.matrix);
skidMesh.instanceMatrix.needsUpdate = true;
function spawnSkidSegment(r, side) {
  const h = r.h || 0, ch = Math.cos(h), sh = Math.sin(h), lx = side * 0.88, lz = -1.45;
  const x = r.x + ch * lx + sh * lz, z = r.z - sh * lx + ch * lz;
  const q = skidPool[skidIdx]; skidIdx = (skidIdx + 1) % SKID_N;
  q.life = q.max = 7;
  skidDummy.position.set(x, groundH(x, z) + 0.022, z);
  skidDummy.rotation.set(0, h, 0); skidDummy.scale.set(1, 1, 1); skidDummy.updateMatrix();
  skidMesh.setMatrixAt(q.index, skidDummy.matrix); skidAlphaAttr.array[q.index] = 0.58;
  skidMesh.instanceMatrix.needsUpdate = true; skidAlphaAttr.needsUpdate = true;
}
// V36: sulcos de travagem nas rodas dianteiras quando o ABS está desligado e há bloqueio visual.
function spawnFrontBrakeSkidSegment(r, side) {
  const h = r.h || 0, ch = Math.cos(h), sh = Math.sin(h), lx = side * 0.86, lz = 1.4;
  const x = r.x + ch * lx + sh * lz, z = r.z - sh * lx + ch * lz;
  const q = skidPool[skidIdx]; skidIdx = (skidIdx + 1) % SKID_N;
  q.life = q.max = 7;
  skidDummy.position.set(x, groundH(x, z) + 0.024, z);
  skidDummy.rotation.set(0, h, 0); skidDummy.scale.set(1, 1, 1); skidDummy.updateMatrix();
  skidMesh.setMatrixAt(q.index, skidDummy.matrix); skidAlphaAttr.array[q.index] = 0.46;
  skidMesh.instanceMatrix.needsUpdate = true; skidAlphaAttr.needsUpdate = true;
}
function stepBrakeLockFx(r, dt, brake, speed) {
  if (!r || r !== player) return;
  if (!Number.isFinite(r._brakeSkidAcc)) r._brakeSkidAcc = 0;
  if (!Number.isFinite(r._brakeSmokeCd)) r._brakeSmokeCd = 0;
  const active = started && state === ST.PLAYING && !wet && !r.offroad && !(r.pitT > 0)
    && !wheelSt.abs && brake > 0.80 && speed > 40;
  const intensity = active
    ? clamp((brake - 0.78) / 0.22, 0, 1) * clamp((speed - 38) / 72, 0, 1)
    : 0;
  if (intensity <= 0.015) {
    r._brakeSkidAcc = Math.max(0, r._brakeSkidAcc - dt * 4);
    r._brakeSmokeCd = Math.max(0, r._brakeSmokeCd - dt);
    return;
  }
  r._brakeSkidAcc += speed * dt * intensity;
  while (r._brakeSkidAcc >= 2.4) {
    r._brakeSkidAcc -= 2.4;
    spawnFrontBrakeSkidSegment(r, -1);
    spawnFrontBrakeSkidSegment(r, 1);
  }
  r._brakeSmokeCd = Math.max(0, r._brakeSmokeCd - dt);
  if (r._brakeSmokeCd <= 0) {
    const h = r.h || 0, fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
    for (const side of [-1, 1]) {
      const x = r.x + fx * 1.4 + rx * side * 0.86;
      const z = r.z + fz * 1.4 + rz * side * 0.86;
      spawnSmoke(x, z, 0xd5d7da, r.vx || 0, r.vz || 0);
    }
    r._brakeSmokeCd = 0.18 + (1 - intensity) * 0.12;
  }
}
function updateSkidMarks(dt) {
  let alphaDirty = false, matricesDirty = false;
  for (const q of skidPool) {
    if (q.life <= 0) continue;
    q.life = Math.max(0, q.life - dt);
    const t = 1 - q.life / q.max;
    skidAlphaAttr.array[q.index] = 0.58 * (1 - t) * (1 - t);
    alphaDirty = true;
    if (q.life === 0) {
      skidAlphaAttr.array[q.index] = 0;
      skidDummy.scale.set(0, 0, 0); skidDummy.updateMatrix(); skidMesh.setMatrixAt(q.index, skidDummy.matrix); matricesDirty = true;
    }
  }
  if (alphaDirty) skidAlphaAttr.needsUpdate = true;
  if (matricesDirty) skidMesh.instanceMatrix.needsUpdate = true;
}
// Detritos de fibra de carbono quando a asa quebra
const DEB_N = 28, debris = []; let debIdx = 0;
{
  const geo = new THREE.BoxGeometry(0.2, 0.025, 0.11), mat = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.45, metalness: 0.3 });
  for (let i = 0; i < DEB_N; i++) { const m = new THREE.Mesh(geo, mat); m.visible = false; m.castShadow = true; scene.add(m); debris.push({ m, life: 0, vx: 0, vy: 0, vz: 0, sx: 0, sy: 0 }); }
}
function spawnDebris(r, side, n) {
  const fx = Math.sin(r.h), fz = Math.cos(r.h), lx = Math.cos(r.h), lz = -Math.sin(r.h);
  const x = r.x + fx * 1.9 + lx * side * 0.5, z = r.z + fz * 1.9 + lz * side * 0.5;
  const v = r === player ? Math.hypot(r.vx, r.vz) : r.v;
  for (let k = 0; k < n; k++) {
    const q = debris[debIdx]; debIdx = (debIdx + 1) % DEB_N;
    q.m.position.set(x, 0.25 + groundH(x, z), z); q.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    q.vx = fx * v * 0.45 + lx * side * (2 + Math.random() * 4) + (Math.random() - 0.5) * 2;
    q.vz = fz * v * 0.45 + lz * side * (2 + Math.random() * 4) + (Math.random() - 0.5) * 2;
    q.vy = 2 + Math.random() * 3; q.sx = (Math.random() - 0.5) * 14; q.sy = (Math.random() - 0.5) * 14;
    q.life = 3 + Math.random() * 2; q.m.visible = true;
  }
}
// lado do carro (−1 esquerda, +1 direita no espaço do modelo) que encosta numa direção do mundo
function carSide(r, wx, wz) { return (wx * Math.cos(r.h) - wz * Math.sin(r.h)) >= 0 ? 1 : -1; }
function addDamage(r, amt, side) {
  if (!(amt > 0.01) || r.pitT > 0) return;
  const k = side > 0 ? 'dmgR' : 'dmgL', before = r[k] || 0;
  r[k] = Math.min(1, before + amt);
  const damage=v610Damage(r);damage.front[side>0?0:1]=r[k];
  r.fwd = Math.max(r.dmgL || 0, r.dmgR || 0);
  if (r[k] - before > 0.12 || (before < 0.3 && r[k] >= 0.3)) spawnDebris(r, side, 3 + Math.round(r[k] * 4));
  if (r === player && r.fwd > 0.3) radio('Asa dianteira danificada. Perde aderência. Box para trocar o bico.', 'wing', 10);
  if (r !== player && r[k] >= 0.45 && before < 0.45) radio(r.name + ' quebrou a asa dianteira.', 'aiwing', 8);
  if (r !== player && r[k] >= 0.85 && before < 0.85 && Math.random() < 0.6) { r.stallT = 8 + Math.random() * 6; radio(r.name + ' rodou e parou na pista!', 'stall', 8); }
}

// V6.10: damage lives in the main module. Scores are calibrated game parameters, not crash-test data.
function v610Damage(r) { return r._v610Damage || (r._v610Damage=newDamage()); }
function v610Peak(r){const d=r._v610Damage;return d?Math.max(r.fwd||0,...d.rear,...d.floor,...d.pod,...d.wheel,1-Math.min(...d.pressure)):r.fwd||0;}
function v610Effects(r){const d=r._v610Damage;if(!d)return {front:1,rear:1,brake:1,power:1,cap:Infinity,pull:0};const w=d.wheel,p=d.pressure;const f=Math.max(w[0],w[1]),b=Math.max(w[2],w[3]);const lowF=Math.min(p[0],p[1]),lowR=Math.min(p[2],p[3]);const floor=Math.max(...d.floor),rear=Math.max(...d.rear),pod=Math.max(...d.pod);const critical=Math.max(...w)>=.82;return {front:Math.max(.22,1-.27*(r.fwd||0)-((r.fwd||0)>=.60?.24:0)-.18*floor-.42*f-.35*(1-lowF)),rear:Math.max(.25,1-.24*rear-(rear>=.70?.20:0)-.23*floor-.42*b-.36*(1-lowR)),brake:Math.max(.28,1-.35*Math.max(f,b)-.35*(1-Math.min(lowF,lowR))),power:Math.max(.35,1-.25*pod-.30*b-.22*(1-lowR)),cap:critical?8:Math.min(1,lowF,lowR)<.28?25:Infinity,pull:((w[0]-w[1])*.20+(p[1]-p[0])*.15+((r.dmgR||0)-(r.dmgL||0))*.04)};}
function v610TickDamage(r,dt){const d=r._v610Damage;if(!d)return;for(let i=0;i<4;i++){if(d.wheel[i]>.30)d.pressure[i]=Math.max(.08,d.pressure[i]-dt*(d.wheel[i]-.30)*.17);}}
function v610Impact(r,speed,wx,wz,contactAxle=0){
 if(r.pitT>0)return;const plan=impactPlan(speed,wx,wz,r.h||0,contactAxle);if(!plan)return;
 const d=v610Damage(r),before=damageState(r),peakBefore=v610Peak(r);
 for(let i=0;i<2;i++)if(plan.frontWing[i]>0)addDamage(r,Math.min(1,plan.frontWing[i]),i===0?1:-1);
 applyImpactPlan(d,plan);const after=damageState(r);
 if(after.rearLost){r.drs=false;r.drsElig=false;}
 if(speed>9&&!(plan.longitudinal&&plan.front))spawnDebris(r,plan.side?-1:1,Math.min(8,3+Math.round(plan.energy*4)));
 if(r===player&&after.criticalWheels.some((hit,i)=>hit&&!before.criticalWheels[i])){radio('Suspensão quebrada. Reduza imediatamente e retorne ao box se for seguro.','suspension',9);showMsg('SUSPENSÃO CRÍTICA',3);}
 else if(r===player&&peakBefore<.35&&v610Peak(r)>=.35)radio('Dano detectado. Consulte o rádio para diagnóstico.','damage610',7);
}
function v610Diagnosis(r){const d=r._v610Damage;const pct=n=>Math.round((n||0)*100)+'%';if(v610Peak(r)<.01)return 'Nenhum dano detectado.';if(!d)return 'Asa dianteira: '+pct(r.fwd)+'. Recomenda-se avaliação no box.';const names=['DE','DD','TE','TD'];let out=['Asa dianteira '+pct(r.fwd),'asa traseira '+pct(Math.max(...d.rear)),'assoalho '+pct(Math.max(...d.floor)),'sidepods '+pct(Math.max(...d.pod))];for(let i=0;i<4;i++){if(d.wheel[i]>.02)out.push('suspensão '+names[i]+' '+pct(d.wheel[i]));if(d.pressure[i]<.99)out.push('pressão relativa '+names[i]+' '+pct(d.pressure[i]));}return out.join(' · ')+'. '+(Math.max(...d.wheel)>=.82?'Dano crítico: velocidade reduzida.':v610Peak(r)>.30?'Recomendamos retornar ao box.':'Monitore o comportamento do carro.');}
function v610Fragments(){return scene.userData.v610Fragments||(scene.userData.v610Fragments=[]);}
function v610Detach(node,r,side){if(!node||!node.parent||!node.visible)return;const pool=v610Fragments();if(pool.length>=24){const old=pool.shift();scene.remove(old.mesh);}node.updateWorldMatrix(true,true);const mesh=node.clone(true);node.matrixWorld.decompose(mesh.position,mesh.quaternion,mesh.scale);mesh.visible=true;mesh.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});scene.add(mesh);const speed=r===player?Math.hypot(r.vx,r.vz):r.v||0;const h=r.h||0;if(r===player&&!audio.muted)audio.effects?.play("break",.32);pool.push({mesh,vx:Math.sin(h)*speed*.68+Math.cos(h)*side*3,vz:Math.cos(h)*speed*.68-Math.sin(h)*side*3,vy:2.5,life:12,spin:side*4});}
function v610UpdateFragments(dt){const pool=v610Fragments();for(let i=pool.length-1;i>=0;i--){const d=pool[i],p=d.mesh.position;d.life-=dt;d.vy-=9.81*dt;p.x+=d.vx*dt;p.y+=d.vy*dt;p.z+=d.vz*dt;d.mesh.rotation.x+=d.spin*dt;d.mesh.rotation.z+=d.spin*.6*dt;const y=groundH(p.x,p.z)+.08;if(p.y<y){p.y=y;d.vy=Math.abs(d.vy)*.22;d.vx*=Math.exp(-5*dt);d.vz*=Math.exp(-5*dt);d.spin*=Math.exp(-5*dt);}if(d.life<=0){scene.remove(d.mesh);pool.splice(i,1);}}}
function v610ClearFragments(){for(const d of v610Fragments())scene.remove(d.mesh);v610Fragments().length=0;}
function v610BindVisual(car){const model=car.glbModel;if(!model?.userData.apxModularF1)return null;const cached=car._v610Visual;if(cached?.model===model)return cached;const parts={};for(const n of ['Front_Aero_Group','Rear_Aero_Group','nose_cone','front_wing_endplate_left','front_wing_endplate_right','front_outwash_foot_left','front_outwash_foot_right','rear_wing_endplate_left','rear_wing_endplate_right','sidepod_left','sidepod_right','floor_edge_scroll_left','floor_edge_scroll_right','engine_cover','front_wing_mainplane','rear_wing_mainplane','AR_FrontWing_Hinge','AR_DRS_Hinge']){const o=model.getObjectByName(n);if(o)parts[n]={o,p:o.position.clone(),rot:o.rotation.clone(),scale:o.scale.clone(),visible:o.visible};}return car._v610Visual={model,parts,wheels:car.wheelSuspension.map(w=>({w,p:w.pivot.position.clone(),rot:w.pivot.rotation.clone(),tire:w.tireMesh?.scale.clone()})),broken:new Set(),last:-1};}
function v610VisualDamage(car,r){if(!car._apxModularWheels||!car.glbModel)return;const c=v610BindVisual(car);if(!c)return;const d=r._v610Damage;const peak=v610Peak(r);if(peak===0&&c.last<=0)return;c.last=peak;const dl=r.dmgL||0,dr=r.dmgR||0,front=Math.max(dl,dr),asym=dr-dl;const rear=d?Math.max(...d.rear):0;const active=state===ST.PLAYING||state===ST.FINISHED;
// V6.12: an assembly failure is latched until repair, not a particle-only effect.
function assembly(n,amount,threshold,side){const q=c.parts[n];if(!q)return false;
  if(amount>=threshold){if(!c.broken.has(n)){if(active)v610Detach(q.o,r,side||1);c.broken.add(n);if(r===player&&active){showMsg(n==='Front_Aero_Group'?'ASA DIANTEIRA PERDIDA':'ASA TRASEIRA PERDIDA',3);radio(n==='Front_Aero_Group'?'Perdemos a asa dianteira. Retorne ao box.':'Perdemos a asa traseira. Reduza e retorne ao box.','wing-loss',8);}}q.o.visible=false;return true;}
  if(amount<=0){c.broken.delete(n);q.o.visible=q.visible;}return c.broken.has(n);
}
const frontLost=assembly('Front_Aero_Group',front,DAMAGE_LIMITS.frontWing,Math.sign(asym)),rearLost=assembly('Rear_Aero_Group',rear,DAMAGE_LIMITS.rearWing,Math.sign((d?.rear[0]||0)-(d?.rear[1]||0)));
function part(n,amount,side,detach=false){const q=c.parts[n];if(!q)return;const o=q.o;if(detach&&amount>=DAMAGE_LIMITS.part){if(!c.broken.has(n)){if(active)v610Detach(o,r,side);c.broken.add(n);}o.visible=false;return;}c.broken.delete(n);o.visible=q.visible;o.position.copy(q.p);o.rotation.copy(q.rot);o.scale.copy(q.scale);o.rotation.z+=side*amount*.34;o.rotation.x+=amount*.16;}
for(let i=0;i<2;i++){const side=i?-1:1,tag=i?'right':'left',wing=i?dl:dr;if(!frontLost){part('front_wing_endplate_'+tag,wing,side,true);part('front_outwash_foot_'+tag,wing,side,true);}if(!rearLost)part('rear_wing_endplate_'+tag,d?.rear[i]||0,side,true);part('sidepod_'+tag,d?.pod[i]||0,side);part('floor_edge_scroll_'+tag,d?.floor[i]||0,side,true);const q=c.parts['sidepod_'+tag];if(q)q.o.scale.x=q.scale.x*(1-(d?.pod[i]||0)*.09);}
part('nose_cone',front*.45,Math.sign(asym));const nose=c.parts.nose_cone;if(nose)nose.o.scale.z=nose.scale.z*(1-front*.12);
// Add damage to the existing aero articulation, preserving setup and DRS at zero damage.
for(const [n,amount,sign] of [['front_wing_mainplane',front,Math.sign(asym)],['AR_FrontWing_Hinge',front,Math.sign(asym)],['rear_wing_mainplane',rear,Math.sign((d?.rear[1]||0)-(d?.rear[0]||0))],['AR_DRS_Hinge',rear,Math.sign((d?.rear[1]||0)-(d?.rear[0]||0))]]){const q=c.parts[n];if(!q)continue;if((n==='front_wing_mainplane'||n==='AR_FrontWing_Hinge')?frontLost:rearLost)continue;const o=q.o;o.rotation.z=q.rot.z+sign*amount*.34;o.rotation.x+=amount*.22;o.visible=q.visible;if(n==='AR_FrontWing_Hinge'||n==='AR_DRS_Hinge'){if(amount>=.94){if(!c.broken.has(n)){if(active)v610Detach(o,r,sign||1);c.broken.add(n);}o.visible=false;}else c.broken.delete(n);}}
for(let i=0;i<c.wheels.length;i++){const a=c.wheels[i],w=a.w,p=w.pivot,side=w.x<0?-1:1,hit=d?.wheel[i]||0,flat=1-(d?.pressure[i]??1),loose=clamp((hit-.25)/.75,0,1);p.position.x=a.p.x+side*loose*.24;p.position.z=a.p.z-loose*.19;p.position.y=w.currentY-loose*.06;p.rotation.x=a.rot.x-loose*.26;p.rotation.z=a.rot.z+side*loose*.82;p.rotation.y=(w.front?p.rotation.y:a.rot.y)+side*loose*.10; if(w.tireMesh&&a.tire){w.tireMesh.scale.y*=1-flat*.16;w.tireMesh.scale.z*=1-flat*.16;}for(const l of car._apxSuspensionLinks||[])if(l.pivot===p)l.mesh.visible=hit<.82;
// Tether: retained wheel remains attached by a short cable after suspension failure.
if(hit>=.82&&!a.cable){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,0,0,0],3));a.cable=new THREE.Line(ownedResources.own(c.model,geo),ownedResources.own(c.model,new THREE.LineBasicMaterial({color:0x30343b})));a.cable.frustumCulled=false;c.model.add(a.cable);}if(a.cable){a.cable.visible=hit>=.82;if(a.cable.visible){const pos=a.cable.geometry.attributes.position;pos.setXYZ(0,a.p.x*.45,a.p.y+.1,a.p.z);pos.setXYZ(1,p.position.x,p.position.y,p.position.z);pos.needsUpdate=true;}}
}}

function resetDamage(r) { r.dmgL = r.dmgR = r.fwd = 0; r._v610Damage=null; r.drs=false;
 const car=r.car;if(car?._v610Visual){restoreDamageVisual(car._v610Visual,ownedResources);for(const l of car._apxSuspensionLinks||[])l.mesh.visible=true;applyApexModularAeroPose(car,0);updateApexModularSuspensionLinks(car);}
}
function updateParticles(dt) {
  updateSkidMarks(dt);
  for (const q of debris) {
    if (!q.m.visible) continue;
    q.life -= dt;
    if (q.life <= 0) { q.m.visible = false; continue; }
    const p = q.m.position;
    q.vy -= 12 * dt; p.x += q.vx * dt; p.y += q.vy * dt; p.z += q.vz * dt;
    const gh = groundH(p.x, p.z) + 0.02;
    if (p.y < gh) { p.y = gh; q.vy *= -0.25; q.vx *= 0.6; q.vz *= 0.6; q.sx *= 0.5; q.sy *= 0.5; }
    q.m.rotation.x += q.sx * dt; q.m.rotation.y += q.sy * dt;
  }
  for (const q of smoke) {
    if (!q.sp.visible) continue;
    q.life -= dt;
    if (q.life <= 0) { q.sp.visible = false; continue; }
    const t = 1 - q.life / q.max, s = 1 + 3.5 * t;
    q.sp.scale.set(s, s, 1); q.sp.material.opacity = 0.45 * (1 - t);
    q.sp.position.x += q.vx * dt; q.sp.position.z += q.vz * dt; q.sp.position.y += 0.7 * dt;
  }
  for (const q of sparks) {
    if (!q.m.visible) continue;
    q.life -= dt;
    if (q.life <= 0) { q.m.visible = false; continue; }
    q.vy -= 12 * dt;
    const p = q.m.position; p.x += q.vx * dt; p.y += q.vy * dt; p.z += q.vz * dt;
    if (p.y < 0.05) { p.y = 0.05; q.vy *= -0.3; }
    q.m.scale.setScalar(Math.min(1, q.life / 0.3));
  }
}
const RAIN_N = 1600, RAIN_W = 44, RAIN_H = 24;
const rainPos = new Float32Array(RAIN_N * 6), rainBase = new Float32Array(RAIN_N * 3);
for (let k = 0; k < RAIN_N; k++) { rainBase[k * 3] = Math.random() * RAIN_W; rainBase[k * 3 + 1] = Math.random() * RAIN_H; rainBase[k * 3 + 2] = Math.random() * RAIN_W; }
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(0.75, 0.8, 0.9), transparent: true, opacity: 0.45, depthWrite: false }));
rain.frustumCulled = false; rain.visible = false; scene.add(rain);

// ---- Modelo visual da pista (opcional) -----------------------------------------
// Se pista.glb existir na mesma pasta do arquivo HTML, ele é carregado como "adesivo"
// visual sob os carros. A física continua usando a geometria matemática (PX/PZ).
if (GLTFLoader) {
  try {
    const loader = new GLTFLoader();
    // pista.glb local (se existir) ou fallback: nenhum modelo de pista externo disponível com CORS+GLB
    // Para usar pista local: coloque pista.glb na mesma pasta do HTML
    loader.load('pista.glb',
      gltf => {
        const model = gltf.scene;
        model.traverse(obj => {
          if (obj.isMesh) {
            obj.receiveShadow = true;
            obj.castShadow = false;
            // posiciona abaixo dos carros para evitar z-fighting com a pista procedural
            obj.renderOrder = -1;
            if (obj.material) { obj.material.polygonOffset = true; obj.material.polygonOffsetFactor = 1; obj.material.polygonOffsetUnits = 1; }
          }
        });
        model.position.y = -0.05; // levemente abaixo da superfície procedural
        scene.add(model);
        console.log('[F1] pista.glb carregada com sucesso (modelo visual apenas)');
      },
      undefined,
      () => { /* pista.glb não encontrada — continua sem ela */ }
    );
  } catch (e) { /* GLTFLoader carregou mas falhou ao usar */ }
}
function updateRain(dt, cx, cz, vx, vz) {
  const hw = RAIN_W / 2;
  for (let k = 0, count=Math.ceil(RAIN_N*weather.rain); k < count; k++) {
    let y = rainBase[k * 3 + 1] - 24 * dt; if (y < 0) y += RAIN_H; rainBase[k * 3 + 1] = y;
    // posição repetida a cada 44 m: as gotas sempre cercam a câmera, sem criar nada novo
    const x = cx + mod(rainBase[k * 3] - cx + hw, RAIN_W) - hw, z = cz + mod(rainBase[k * 3 + 2] - cz + hw, RAIN_W) - hw;
    const o = k * 6;
    rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z;
    rainPos[o + 3] = x + vx * 0.02; rainPos[o + 4] = y + 0.65; rainPos[o + 5] = z + vz * 0.02;
  }
  rainGeo.attributes.position.needsUpdate = true;
}
function applyWeather(w) { weather.force(w); wet=weather.wet; if(window.applyTimeOfDay)window.applyTimeOfDay(timeOfDay); paintWeather(); }
function paintWeather(){
  const water=weather.water, intensity=weather.rain;
  wet=weather.wet; rain.visible=intensity>.015;
  rain.material.opacity=.12+.43*intensity;rainGeo.setDrawRange(0,Math.ceil(RAIN_N*intensity)*2);
  for(const road of [WX.road,WX.pitRoad]){if(!road)continue;road.color.setHex(surfaceMaps?0xe1e3e5:TRACK_ENV.asphaltTint).lerp(surfaceMaps?wetSurfaceTint:weatherDarkRoad,water);road.roughness=.92-.60*water;road.metalness=0;road.envMapIntensity=.35+.25*water;if(road.normalMap)road.normalScale.setScalar(.30-.12*water);}
  WX.kerb.roughness=.55-.30*water;
  const day=typeof timeOfDay==='undefined'||timeOfDay!=='night', dusk=typeof timeOfDay!=='undefined'&&timeOfDay==='sunset';
  sun.intensity=day?(dusk?2.3-1.5*water:3.2-2.2*water):.35;
  hemi.intensity=day?(dusk?.95-.25*water:1.35-.45*water):.45;
  if(scene.fog&&day){scene.fog.color.setHex(dusk?0xe6a77a:TRACK_ENV.horizon).lerp(weatherFog,water);scene.fog.near=320-200*water;scene.fog.far=1600-800*water;}
  if(typeof TOD!=='undefined'&&TOD.domeMat&&day){TOD.domeMat.uniforms.hor.value.setHex(dusk?0xf3a35c:TRACK_ENV.horizon).lerp(weatherFog,water);TOD.domeMat.uniforms.top.value.setHex(dusk?0x34488a:TRACK_ENV.skyTop).lerp(weatherCloud,water);}
  sunDisc.visible=day&&intensity<.5;
  syncEnvironment();
}
const wetSurfaceTint=new THREE.Color(0x989b9f);
const weatherDarkRoad=new THREE.Color(0x3c3f44),weatherFog=new THREE.Color(0x9aa5b0),weatherCloud=new THREE.Color(0x5f6874);
function tickWeather(dt){for(const e of weather.step(dt)){const messages={'rain-forecast':'Previsão: chuva em aproximadamente 35 segundos. Prepare a estratégia.','dry-forecast':'A chuva deve diminuir em cerca de 35 segundos.','rain-start':'Começou a garoar. A pista ainda está ganhando umidade.','rain-stop':'A chuva está diminuindo. Aguarde a pista secar.','wet-track':'Aderência reduzida. Considere pneus intermediários.','dry-track':'A pista está suficientemente seca para slicks.'};radio(messages[e],'wx-'+e,60);if(e==='wet-track'||e==='dry-track')showMsg(e==='wet-track'?'PISTA MOLHADA':'PISTA SECANDO',3);}wet=weather.wet;}
function clearParticles() { for (const q of smoke) q.sp.visible = false; for (const q of sparks) q.m.visible = false; for (const q of debris) q.m.visible = false; for (const q of skidPool) q.life = 0; skidDummy.scale.set(0, 0, 0); skidDummy.updateMatrix(); for (let i = 0; i < SKID_N; i++) skidMesh.setMatrixAt(i, skidDummy.matrix); skidAlphaAttr.array.fill(0); skidAlphaAttr.needsUpdate = true; skidMesh.instanceMatrix.needsUpdate = true; skidAcc = 0; }

// ---------------------------------------------------------------- Estado do jogo
const ST = { TITLE: 0, PLAYING: 1, PAUSED: 2, FINISHED: 3 };
let state = ST.TITLE;
let raceTime = 0, clock = 0, countT = 0, started = false, lapStart = 0, bestLap = Infinity, finalPos = 0;
// Tempos de setor: secBest[s] = melhor tempo pessoal nesse setor (Infinity se nunca feito)
// secFastest[s] = tempo mais rápido absoluto (todos os AIs + player) — para colorir de verde
let secBest = Array(NSEC).fill(Infinity);
let secFastest = Array(NSEC).fill(Infinity);
let secStart = 0;           // raceTime quando o setor atual começou
let lastSecTime = -1;       // duração do último setor completado
let lastSecIdx = -1;        // índice do setor recém-completado
let lastSecClass = 'sec-none'; // classe CSS do último setor
let msgT = 0, wrongT = 0, camYaw = 0, titleA = 0, lightsShown = -1, lightsHideT = 0, pbT = 0, uiT = 0, smokeAcc = 0;
const wheelSt = { boost: false, abs: true, tc: true, box: false, radioT: 0, tyreT: 0 };
let diffIdx = 1, camMode = 2, drsWasAvail = false, tyreIdx = 1, lastPos = 4, radioT = 0;
// Campo de visão original da cockpit, sem controle de usuário.
const cockpitFov = 58; // FOV fixo: sem zoom dependente da velocidade
let apxLastCameraView = null;
let cameraShake = 0;
const radioQ = []; let radioCd = {};
// rádio da equipe: fila de mensagens; a chave evita repetir o mesmo aviso em sequência
const engVoice = false;
// Estratégia: mede o desgaste por volta do stint atual e projeta o resto da corrida
const COMP_RADIO = ['macio', 'médio', 'duro', 'intermediário', 'de chuva'];
function engStrategy() {
  const p = player; if (raceMode !== 'race' || QUALI.active || p.finished) return;
  const done = p.lap - 1, left = LAPS - done;
  const worstWear = getWorstTireWear4();
  if (p._wPrev != null && worstWear < p._wPrev - 0.25) { p.stintLap = done - 1; p.stratSaid = ''; }   // jogo novo de pneus
  p._wPrev = worstWear;
  const inStint = done - (p.stintLap || 0);
  if (inStint < 1 || left < 1) return;
  const wpl = worstWear / inStint, proj = worstWear + wpl * left;
  if (proj < 0.72) { if (p.stratSaid !== 'fim') { p.stratSaid = 'fim'; radio('Estratégia: o pneu mais desgastado deve aguentar até o fim. Sem paradas.', 'strat', 4); } return; }
  const toCliff = (0.62 - worstWear) / Math.max(wpl, 1e-4);
  const stopIn = Math.max(0, Math.floor(toCliff)), after = Math.max(1, left - stopIn);
  // composto: o mais macio que aguenta até o fim do próximo stint
  let pick = 2;
  if (wet) pick = rainNow() > 0.6 ? 4 : 3;
  else for (const c of [0, 1, 2]) { if (wpl * (tyreRate(c) / tyreRate(p.comp)) * after < 0.6) { pick = c; break; } }
  if (stopIn <= 0 || worstWear > 0.6) {
    if (p.stratSaid !== 'box' + done) { p.stratSaid = 'box' + done; radio('Box, box. Pare nesta volta, pneu ' + COMP_RADIO[pick] + '.', 'strat', 2); }
  } else if (p.stratSaid !== 'plano' + (p.lap + stopIn)) {
    p.stratSaid = 'plano' + (p.lap + stopIn);
    radio('Plano: parada na volta ' + (p.lap + stopIn) + ', pneu ' + COMP_RADIO[pick] + '.', 'strat', 4);
  }
}
function rainNow() { return weather.rain; }
function engineerSay(t) { /* Locutor/voz do engenheiro removidos. */ }
function radio(text, key, cd) {
  if (key) { if ((radioCd[key] || 0) > clock) return; radioCd[key] = clock + (cd || 15); }
  if (radioQ.length < 3) radioQ.push(text);
}
// temperatura: 0=frio (100°C) → 1=ideal (80°C–> não linear); penalidade de grip diminui conforme aquece
const tyreTempGrip = r => {
  const t = r.tyreTemp || 0;
  if (t < 0.55) return 0.72 + 0.28 * Math.sqrt(t / 0.55);   // frio: até 28% menos aderência
  if (t > 0.86) return 1 - 0.6 * (t - 0.86);               // superaquecido: perde aderência
  return 1;                                                // janela ideal (~80–102 °C)
};
const gripMul = (r,thermal = r === player ? axleThermalGrip(tireTemp4,r.comp).reduce((a,b)=>a+b,0)*.5 : tyreTempGrip(r)) => TYRE[r.comp].grip * (1 - 0.35 * Math.pow(r.wear, 1.4)) * thermal * tyreWet(r.comp) * (1 - 0.2 * (r.fwd || 0));
const CAM_LBL = ['PERSEGUIÇÃO', 'T-CAM', 'COCKPIT'];

// ---------------------------------------------------------------- Pit Stop — animação & overlay
let pitNextComp = 1;   // composto escolhido pelo jogador durante a parada
const pitOverlay = document.getElementById('pitOverlay');
const pitTimerEl = document.getElementById('pitTimer');
const pitBarFill = document.getElementById('pitBarFill');
const pitPhaseEl=document.getElementById('pitServicePhase');
const pitPhaseLabels={approach:'APROXIMAÇÃO',remove:'RETIRADA',transfer:'PREPARAÇÃO',install:'INSTALAÇÃO',check:'CONFERÊNCIA',retreat:'LIBERAÇÃO'};
let pitPhaseLabel='';
// Mecânicos 3D: 8 cubinhos em volta do carro durante a parada
const mechGeo = new THREE.BoxGeometry(0.55, 1.4, 0.55);
const MECH_COLORS = [0xffd700, 0xff4400, 0x44aaff, 0xffffff];
const mechanics = Array.from({ length: 8 }, (_, i) => {
  const m = new THREE.Mesh(mechGeo, new THREE.MeshPhongMaterial({ color: MECH_COLORS[i % MECH_COLORS.length] }));
  m.visible = false; m.castShadow = true; scene.add(m); return m;
});
let mechActive = false;
const pitServiceVisual=createPitServiceVisual(THREE,scene);
const crewMotionReport={status:"loading",clips:[],animatedRoles:0,active:0,phase:"idle",driver:"static-preserved",failures:[]};
function showMechanics(x, z, h) {
  mechActive = true;
  const fx = Math.sin(h), fz = Math.cos(h), rx = fz, rz = -fx;
  const offsets = [
    [1.4, 1.55], [1.4, -1.55], [-1.3, 1.55], [-1.3, -1.55],   // ajoelhados, um em cada roda
    [3.0, 0], [-3.0, 0], [0.1, 1.9], [0.1, -1.9]               // macaco dianteiro, traseiro e laterais
  ];
  const wheelP = [[1.4, 0.95], [1.4, -0.95], [-1.3, 0.95], [-1.3, -0.95]];
  mechanics.forEach((m, i) => {
    let [df, dl] = offsets[i];
    const wheel=player.car?._apxModularWheels&&i<4?player.car.wheelSuspension[i]:null;
    if(wheel){df=wheel.z;dl=wheel.x+Math.sign(wheel.x||1)*.72;}
    m.position.set(x + fx * df + rx * dl, 0.7, z + fz * df + rz * dl);
    let tx = x, tz = z;                                  // ajoelhados olham para a roda; os outros para o carro
    if (i < 4) { const wz=wheel?wheel.z:wheelP[i][0],wx=wheel?wheel.x:wheelP[i][1];tx = x + fx * wz + rx * wx; tz = z + fz * wz + rz * wx; }
    const yaw=Math.atan2(tx - m.position.x, tz - m.position.z);
    const rec=m.userData.crew?.userData.rec;
    const pose=crewPose(i,player.pitT,player._pitDuration||3,!!rec?.walk);
    // Walk from the outside towards the workstation, not through the car.
    m.position.x-=Math.sin(yaw)*pose.offset; m.position.z-=Math.cos(yaw)*pose.offset;
    m.position.y=groundH(m.position.x,m.position.z)+.7;
    m.rotation.y=yaw+pose.turn;
    m.userData.pitPhase=pose.phase;
    m.visible = true;
  });
}
function hideMechanics() {
  pitServiceVisual.clear();
  mechActive = false;
  mechanics.forEach(m => { m.visible = false; const rec=m.userData.crew?.userData.rec;if(rec){rec.phase=null;rec.acc=0;rec.mx.stopAllAction();rec.action=null;} });
  crewMotionReport.active=0;crewMotionReport.phase="idle";
}
// Botões de pneu no overlay — pointerdown para mouse/toque e click como fallback de acessibilidade.
function selectPitCompound(comp) {
  if (!pitOverlay.classList.contains('active')) return;
  const next = Number(comp);
  if (!Number.isInteger(next) || next < 0 || next >= TYRE.length) return;
  pitNextComp = next;
  document.querySelectorAll('.ptyre').forEach(b => {
    b.classList.toggle('sel', Number(b.dataset.c) === pitNextComp);
    b.setAttribute('aria-pressed', Number(b.dataset.c) === pitNextComp ? 'true' : 'false');
  });
  const subtitle = document.getElementById('pitSubtitle');
  if (subtitle) subtitle.textContent = 'TROCAR PNEUS PARA: ' + TYRE[pitNextComp].n;
}
document.querySelectorAll('.ptyre').forEach(btn => {
  const choose = e => {
    e.preventDefault();
    e.stopPropagation();
    selectPitCompound(btn.dataset.c);
  };
  btn.addEventListener('pointerdown', choose);
  btn.addEventListener('click', choose);
});
function openPitOverlay(dur) {
  pitNextComp = player.comp;  // padrão: mantém o composto atual, até escolher outro
  document.querySelectorAll('.ptyre').forEach(b => {
    b.classList.toggle('sel', Number(b.dataset.c) === pitNextComp);
    b.setAttribute('aria-pressed', Number(b.dataset.c) === pitNextComp ? 'true' : 'false');
  });
  const subtitle = document.getElementById('pitSubtitle');
  if (subtitle) subtitle.textContent = 'TROCAR PNEUS PARA: ' + TYRE[pitNextComp].n;
  pitOverlay.classList.add('active');
  pitTimerEl.textContent = dur.toFixed(1);
  pitBarFill.style.width = '0%';
  pitPhaseLabel='';if(pitPhaseEl)pitPhaseEl.textContent='APROXIMAÇÃO';
}
function updatePitOverlay(remaining, total) {
  if (!pitOverlay.classList.contains('active')) return;
  const phase=servicePose(remaining,total).phase;
  if(pitPhaseEl&&pitPhaseLabel!==phase){pitPhaseLabel=phase;pitPhaseEl.textContent=pitPhaseLabels[phase]||'SERVIÇO';}
  pitTimerEl.textContent = Math.max(0, remaining).toFixed(1);
  pitBarFill.style.width = (100 * (1 - remaining / total)) + '%';
}
function closePitOverlay() {
  pitOverlay.classList.remove('active');
}

// Sincroniza a marcação colorida dos pneus no modelo 3D e no carro de fallback.
// Os materiais são separados por carro para que uma troca no jogador não pinte os adversários.
function syncCompoundVisualsForRacer(racer) {
  if (!racer || !racer.car) return;
  const car = racer.car;
  const comp = clamp(Math.round(Number(racer.comp) || 0), 0, TYRE.length - 1);
  const wear = clamp(Number(racer.wear) || 0, 0, 1);
  const bandNames = ['bandS', 'bandM', 'bandH', 'bandI', 'bandW'];
  const bandMat = MAT[bandNames[comp]];
  if (Array.isArray(car.bands)) {
    for (const band of car.bands) if (band) band.material = bandMat;
  }

  const applyMarker = marker => {
    if (!marker || !marker.material) return;
    if (!marker.userData.v37CompoundMaterialOwned) {
      marker.material = Array.isArray(marker.material)
        ? marker.material.map(m => m && m.clone ? ownedResources.own(car.glbModel||car.group,m.clone()) : m)
        : (marker.material.clone ? ownedResources.own(car.glbModel||car.group,marker.material.clone()) : marker.material);
      marker.userData.v37CompoundMaterialOwned = true;
    }
    const materials = Array.isArray(marker.material) ? marker.material : [marker.material];
    for (const mat of materials) {
      if (!mat) continue;
      if (mat.color && mat.color.set) mat.color.set(TYRE[comp].col);
      if ('opacity' in mat) mat.opacity = 0.96 - wear * 0.52;
      if ('transparent' in mat) mat.transparent = true;
      if ('depthWrite' in mat) mat.depthWrite = false;
      if ('toneMapped' in mat) mat.toneMapped = false;
      marker.visible = true;
      mat.needsUpdate = true;
    }
  };

  const model = car.glbModel;
  if (model && typeof model.traverse === 'function') {
    model.traverse(node => {
      if (node && typeof node.name === 'string' && node.name.indexOf('V34_TyreCompoundMarker_') === 0) applyMarker(node);
    });
  }
  const rig = car._v10Rig;
  if (rig && Array.isArray(rig.wheels)) {
    for (const wheel of rig.wheels) {
      if (!wheel) continue;
      if (wheel.compoundMarker) applyMarker(wheel.compoundMarker);
      wheel.compoundIndex = comp;
      wheel.markerWear = wear;
    }
  }
}

// Câmbio automático de 8 marchas com intervenção manual nas duas direções (Q sobe / E reduz).
// O automático continua ativo; uma intervenção manual só segura a relação por um instante.
const GEARBOX = {
  maxSpeed: [0.17, 0.29, 0.41, 0.53, 0.65, 0.77, 0.89, 1.02],
  ratios:   [1.42, 1.28, 1.16, 1.07, 1.00, 0.94, 0.88, 0.82],
  upAt:     [0, 0.145, 0.265, 0.385, 0.505, 0.625, 0.745, 0.865],
  downAt:   [0, 0.12, 0.24, 0.36, 0.48, 0.60, 0.72, 0.84]
};
function shiftGear(direction) {
  if (!direction || state !== ST.PLAYING || !started || player.finished) return;
  const current = clamp(Number(player.gear) || 1, 1, 8);
  const speed = Math.abs(player.vf || 0);
  if (direction > 0) {
    if (current >= 8) return;
    player.gear = current + 1;
    player.manualShiftHold = 0.8;
    player.manualDownshifted = false;
    showMsg('SUBIDA · MARCHA ' + player.gear, 0.65);
    return;
  }
  if (current <= 1) return;
  const lower = current - 1;
  // Não permite uma redução que levaria o motor além do limite de giro estimado.
  const safeDownshift = GEARBOX.maxSpeed[lower - 1] * VMAX * 1.08;
  if (speed <= safeDownshift) {
    player.gear = lower;
    player.manualShiftHold = 1.0;
    player.manualDownshifted = true;
    if (audio && typeof audio.revMatch === 'function') audio.revMatch();
    showMsg('REDUÇÃO · MARCHA ' + player.gear, 0.65);
  } else {
    showMsg('REDUÇÃO BLOQUEADA · GIRO ALTO', 0.8);
  }
}
function updateAutomaticGear(speed, dt = 0) {
  let gear = clamp(Number(player.gear) || 1, 1, 8);
  const f = Math.max(0, speed) / VMAX;
  player.manualShiftHold = Math.max(0, (player.manualShiftHold || 0) - Math.max(0, dt));
  // Durante uma troca pedida por Q/E, não deixe o automático desfazê-la no frame seguinte.
  if (player.manualShiftHold <= 0) {
    while (gear > 1 && f < GEARBOX.downAt[gear - 1]) gear--;
    while (gear < 8 && f >= GEARBOX.upAt[gear]) {
      gear++;
      player.manualDownshifted = false;
    }
  }
  player.gear = gear;
}
const player = { car: makeCar(0xe10600, 0x111111, true, true), name: 'VOCÊ', color: '#ff2a1f', x: 0, z: 0, h: 0, vx: 0, vz: 0, vf: 0, vl: 0, steer: 0, gear: 1,
  idx: 0, s: 0, lat: 0, v: 0, dist: 0, lap: 0, cp: NSEC - 1, offroad: false, kerb: false, hitCd: 0, finished: false, finishTime: 0, trackLimitWarnings: 0, timePenalty: 0, trackLimitTimer: 0, _trackLimitArmed: true,
  ers: 1, boost: false, slip: 0, drs: false, drsElig: false, drsZone: false, comp: 1, wear: 0, pitT: 0, inBox: false, w55: false, w80: false, tyreTemp: 0, manualShiftHold: 0, manualDownshifted: false };
const AI_DEF = [
  { name: 'ROCHA', color: 0x1e6bff, accent: 0xffffff, css: '#4d8dff', skill: 0.915, vmax: 0.985, baseGrid: -8, lat: -2.5, comp: 1 },
  { name: 'TAKEDA', color: 0xffc400, accent: 0x111111, css: '#ffc400', skill: 0.855, vmax: 0.97, baseGrid: -16, lat: 2.5, comp: 0 },
  { name: 'LINDQVIST', color: 0x19b36b, accent: 0xffffff, css: '#2fd686', skill: 0.795, vmax: 0.955, baseGrid: -24, lat: -2.5, comp: 2 },
  { name: 'OKAFOR', color: 0xff8000, accent: 0x111111, css: '#ff8a1f', skill: 0.77, vmax: 0.945, baseGrid: -32, lat: 2.5, comp: 1 },
  { name: 'DUBOIS', color: 0x9b59ff, accent: 0xffffff, css: '#a77bff', skill: 0.75, vmax: 0.94, baseGrid: -40, lat: -2.5, comp: 0 },
  { name: 'SATO', color: 0xff5fa2, accent: 0x111111, css: '#ff6fae', skill: 0.74, vmax: 0.935, baseGrid: -48, lat: 2.5, comp: 1 },
  { name: 'MORAES', color: 0x00c8c8, accent: 0xffffff, css: '#29e0e0', skill: 0.72, vmax: 0.93, baseGrid: -56, lat: -2.5, comp: 2 },
  { name: 'ITO', color: 0xf0f0f0, accent: 0xe10600, css: '#eeeeee', skill: 0.70, vmax: 0.925, baseGrid: -64, lat: 2.5, comp: 0 },
  { name: 'BRENNER', color: 0x6b7b8c, accent: 0xffffff, css: '#8fa0b2', skill: 0.69, vmax: 0.92, baseGrid: -72, lat: -2.5, comp: 1 },
  { name: 'SILVA', color: 0x2ecc40, accent: 0x111111, css: '#5ee06e', skill: 0.67, vmax: 0.915, baseGrid: -80, lat: 2.5, comp: 2 },
  { name: 'NOVAK', color: 0xb22222, accent: 0xffffff, css: '#d24444', skill: 0.65, vmax: 0.91, baseGrid: -88, lat: -2.5, comp: 0 }
];
// Ratings fictícios de jogo (0–100): influenciam áreas diferentes da IA, não só a velocidade.
const AI_RATINGS = {
  ROCHA:     { overall:92, pace:94, racecraft:91, consistency:90, braking:93, tyreManagement:88, wetSkill:90, aggression:84 },
  TAKEDA:    { overall:90, pace:92, racecraft:89, consistency:92, braking:92, tyreManagement:91, wetSkill:93, aggression:72 },
  LINDQVIST: { overall:87, pace:88, racecraft:88, consistency:86, braking:87, tyreManagement:90, wetSkill:85, aggression:78 },
  OKAFOR:    { overall:85, pace:88, racecraft:84, consistency:78, braking:85, tyreManagement:79, wetSkill:87, aggression:93 },
  DUBOIS:    { overall:84, pace:86, racecraft:82, consistency:86, braking:86, tyreManagement:86, wetSkill:90, aggression:72 },
  SATO:      { overall:83, pace:85, racecraft:85, consistency:84, braking:84, tyreManagement:83, wetSkill:89, aggression:82 },
  MORAES:    { overall:82, pace:84, racecraft:81, consistency:89, braking:87, tyreManagement:91, wetSkill:91, aggression:68 },
  ITO:       { overall:81, pace:83, racecraft:80, consistency:91, braking:89, tyreManagement:92, wetSkill:87, aggression:64 },
  BRENNER:   { overall:80, pace:81, racecraft:85, consistency:83, braking:81, tyreManagement:84, wetSkill:84, aggression:85 },
  SILVA:     { overall:79, pace:80, racecraft:79, consistency:85, braking:82, tyreManagement:87, wetSkill:83, aggression:77 },
  NOVAK:     { overall:77, pace:79, racecraft:81, consistency:77, braking:79, tyreManagement:76, wetSkill:80, aggression:90 }
};
// Sorteia o grid: simula tempos de quali (habilidade + aleatoriedade) e posiciona
// o jogador sempre parte do 4º, mas pode sair na frente se os AIs forem ruins
var QUALI_NEXT_GRID = null;   // ordem da classificação para a próxima corrida (var: evita TDZ)
const QUALI_LAT = k => (k % 2 === 0 ? -2.5 : 2.5);   // slots alternam de lado; k = 0 é a pole
// Monta o grid: usa o resultado da classificação se houver; senão sorteia pela habilidade. Devolve o slot do jogador.
function shuffleGrid() {
  let ord = QUALI_NEXT_GRID; QUALI_NEXT_GRID = null;
  if (!ord) {
    const sim = AI_DEF.map(d => ({ n: d.name, t: (1 / (d.skill * d.vmax)) + (Math.random() - 0.5) * 0.08 }));
    sim.sort((x, y) => x.t - y.t);
    ord = sim.map(q => q.n); ord.splice(Math.min(3, ord.length), 0, 'VOCÊ');
  }
  ord = ord.slice();
  for (const d of AI_DEF) if (!ord.includes(d.name)) ord.push(d.name);
  if (!ord.includes('VOCÊ')) ord.push('VOCÊ');
  let pk = 0;
  ord.forEach((n, k) => {
    if (n === 'VOCÊ') { pk = k; return; }
    const d = AI_DEF.find(x => x.name === n); if (d) { d.grid = -(k + 1) * 8; d.lat = QUALI_LAT(k); }
  });
  return pk;
}
const ais = AI_DEF.map(d => ({ car: makeCar(d.color, d.accent, false, false), def: d, name: d.name, color: d.css, dist: 0, s: 0, lat: 0, latV: 0, v: 0,
  skill: d.skill, vcap: VMAX * d.vmax, mood: 1, moodT: 1, moodTimer: 0, react: 0, finished: false, finishTime: 0, hitCd: 0, brakeT: 0,
  slip: 0, drs: false, drsElig: false, drsZone: false, comp: d.comp, wear: 0, pitT: 0, wantPit: false, err: 0, errSide: 1, errCd: 0, grass: false, x: 0, z: 0, h: 0, tx: 0, tz: 1, nx: 1, nz: 0, i: 0, tyreTemp: 0 }));
const racers = [player, ...ais];
const trafficSnapshot = []; // a IA enxerga todos por (s, lat, v)
// O adversário online é visual/classificatório: não entra na física local nem na IA.
let networkOpponent = null;

// Tempos de passagem do líder a cada 5 m: dão a diferença em segundos na torre
const BK = 5, BOFF = 64;
const passT = new Float32Array(Math.ceil((LAPS * L + BOFF + 400) / BK));
let filled = -1;
const bucket = d => clamp(Math.floor((d + BOFF) / BK), 0, passT.length - 1);

function placeAI(a) {
  sampleTrack(a.dist, T);
  a.s = mod(a.dist, L); a.i = T.i; a.tx = T.tx; a.tz = T.tz; a.nx = T.nx; a.nz = T.nz;
  a.x = T.x + T.nx * a.lat; a.z = T.z + T.nz * a.lat;
  a.h = Math.atan2(T.tx * Math.max(a.v, 5) + T.nx * a.latV, T.tz * Math.max(a.v, 5) + T.nz * a.latV);
}

// Estado de temperatura dos freios e pneus precisa existir antes do resetRace inicial.
// resetRace() é executada durante a inicialização principal, antes do bloco de telemetria.
let brakeTemp = 0;
const tireTemp4 = [0, 0, 0, 0];
// Desgaste individual: FL, FR, RL, RR. player.wear continua sendo a média para compatibilidade com o HUD.
const tireWear4 = [0, 0, 0, 0];

// Race Control V5.2: considera os quatro pneus, não apenas o centro do carro.
// Linha branca pertence à pista; a zebra não. A detecção usa a geometria real das rodas quando disponível.
function raceControlCarFullyOutside(r, trackIndex) {
  if (!r || !Number.isFinite(r.x) || !Number.isFinite(r.z)) return false;
  const i = Number.isFinite(trackIndex) ? ((Math.round(trackIndex) % N) + N) % N : 0;
  const c = Math.cos(Number(r.h) || 0), sn = Math.sin(Number(r.h) || 0);
  const rigWheels = r.car && r.car._v10Rig && Array.isArray(r.car._v10Rig.wheels) ? r.car._v10Rig.wheels : null;
  const fallback = r.car && Array.isArray(r.car.wheelSuspension) ? r.car.wheelSuspension : null;
  const offsets = rigWheels && rigWheels.length >= 4
    ? rigWheels.map(w => [Number(w.point.x) || 0, Number(w.point.z) || 0])
    : fallback && fallback.length >= 4
      ? fallback.map(w => [Number(w.x) || 0, Number(w.z) || 0])
      : [[0.86, 1.4], [-0.86, 1.4], [0.88, -1.45], [-0.88, -1.45]];
  let allRight = true, allLeft = true;
  for (const [lx, lz] of offsets) {
    const wx = r.x + c * lx + sn * lz;
    const wz = r.z - sn * lx + c * lz;
    const lateral = (wx - PX[i]) * NX[i] + (wz - PZ[i]) * NZ[i];
    // Margem de 16 cm representa a largura aproximada do contato do pneu.
    if (lateral <= HW + 0.16) allRight = false;
    if (lateral >= -HW - 0.16) allLeft = false;
  }
  return allRight || allLeft;
}
function raceControlResetRacer(r) {
  if (!r) return;
  r.trackLimitWarnings = 0;
  r.timePenalty = 0;
  r._trackExitEvent = null;
}
function raceControlIsMitigatedExit(r, speed) {
  // Exceções automáticas aproximadas: perda clara de controle, colisão ou saída provocada por erro da IA.
  // Uma correção pequena de volante, sozinha, não é tratada como perda de controle.
  const lateral = Math.abs(Number(r.vl != null ? r.vl : r.latV) || 0);
  const yaw = Math.abs(Number(r.yawR) || 0);
  return !!(Number(r.hitCd) > 0.06 || Number(r.err) > 0.05 ||
    (speed > 12 && lateral > 5.2) || (speed > 16 && yaw > 0.92));
}
function raceControlUpdateRacer(r, fullyOutside, dt, isPlayer = false, onPitLane=false) {
  if (!r) return;
  if (QUALI.active) {
    r._trackExitEvent=null;
    if(QUALI.phase==='run'||QUALI.phase==='flag'){
      if(onPitLane||r.pitting||r.pitT>0) qualiInvalidate(r,'PIT LANE');
      else if(fullyOutside) qualiInvalidate(r,'LIMITES DE PISTA');
    }
    return;
  }
  if (raceMode==='practice') {r._trackExitEvent=null;return;}
  const eligible = started && state === ST.PLAYING && !r.finished && !(r.pitT > 0) && !(r.pitting || r.inBox || r.inLim);
  if (!eligible) { r._trackExitEvent = null; return; }
  const stepDt = Math.max(0, Math.min(0.05, Number(dt) || 0));
  if (fullyOutside) {
    if (!r._trackExitEvent) {
      const order = standings();
      r._trackExitEvent = {
        distStart: Number(r.dist) || 0,
        physical: 0,
        elapsed: 0,
        rankStart: order.indexOf(r),
        mitigated: false
      };
    }
    const ev = r._trackExitEvent;
    const speed = Math.abs(Number(r.vf != null ? r.vf : (r.v != null ? r.v : r.speed)) || 0);
    ev.physical += speed * stepDt;
    ev.elapsed += stepDt;
    if (raceControlIsMitigatedExit(r, speed)) ev.mitigated = true;
    return;
  }
  const ev = r._trackExitEvent;
  if (!ev) return;
  r._trackExitEvent = null;
  // Pequenos toques ou imprecisões abaixo do limiar não viram incidente.
  if (ev.elapsed < 0.16 || ev.mitigated) return;

  const progress = (Number(r.dist) || 0) - ev.distStart;
  const shortcutGain = progress - ev.physical;
  const rankNow = standings().indexOf(r);
  const positionGain = ev.physical > 3.0 && ev.rankStart >= 0 && rankNow >= 0 && rankNow < ev.rankStart;
  const lastingAdvantage = shortcutGain > 1.8 || positionGain;
  const oldPenalty = Math.max(0, Number(r.timePenalty) || 0);

  if (lastingAdvantage) {
    // Penalidade arcade conservadora de 5 s. A FIA usa 10 s como referência-base em 2026,
    // com 5 s em circunstâncias mitigadoras; não simulamos uma decisão humana de steward.
    r.timePenalty = oldPenalty + 5;
    if (isPlayer) {
      showMsg('RACE CONTROL · VANTAGEM FORA DA PISTA · +5.0s', 3.0);
      if (audio && audio.beep) audio.beep(420, 0.18, 0.08);
      try { apxRaceControlUpdateHud(); } catch (e) {}
    } else {
      radio('Race Control: ' + r.name + ' recebeu 5 segundos por ganhar vantagem fora da pista.', 'penalty', 7);
    }
    return; // a infração por vantagem não acumula strike, conforme a exceção das diretrizes.
  }

  // Três strikes normalmente precedem a bandeira preta e branca; 4º e seguintes: +5 s.
  r.trackLimitWarnings = Math.min(999, (Number(r.trackLimitWarnings) || 0) + 1);
  const newPenalty = r.trackLimitWarnings >= 4 ? oldPenalty + 5 : oldPenalty;
  r.timePenalty = newPenalty;
  if (isPlayer) {
    if (r.timePenalty > oldPenalty) {
      showMsg('RACE CONTROL · 4ª INFRAÇÃO · PENALIDADE +5.0s', 2.8);
      if (audio && audio.beep) audio.beep(420, 0.18, 0.08);
    } else if (r.trackLimitWarnings === 3) {
      showMsg('BANDEIRA PRETA E BRANCA · ÚLTIMO AVISO', 2.6);
      if (audio && audio.beep) audio.beep(560, 0.12, 0.06);
    } else {
      showMsg('LIMITE DE PISTA · STRIKE ' + r.trackLimitWarnings + '/3', 1.9);
      if (audio && audio.beep) audio.beep(720, 0.08, 0.05);
    }
    try { apxRaceControlUpdateHud(); } catch (e) {}
  } else if (r.trackLimitWarnings === 3 || r.timePenalty > oldPenalty) {
    radio('Race Control: ' + r.name + (r.timePenalty > oldPenalty ? ' recebeu penalidade de 5 segundos por limites de pista.' : ' recebeu bandeira preta e branca por reincidência nos limites de pista.'), 'penalty', 7);
  }
}

// Reinicia todo o estado da corrida. Nenhum objeto 3D, listener ou nó de áudio é recriado aqui.
function resetRace() {
  sessionLifecycle.reset();
  hideMechanics(); closePitOverlay(); rearMirrors.dispose();
  benchmark.reset(); gpuTimer.reset(); rearMirrors.resetStats(); visualCadence.reset(); simClock.reset(); simulationDt=0; weather.restart(); wet=weather.wet; weatherPaintAt=-Infinity;
  v610ClearFragments();
  if (window.__apxPitSession) { const banner=document.getElementById("qualiBanner"); if(banner)banner.style.display="none"; }
  window.__apxPitSession = null; window.__apxV6RaceReturn=false;
  cameraShake = 0;
  try { resetSC(); } catch (e) {}
  raceTime = 0; clock = 0; countT = 0; started = false; lapStart = 0; bestLap = Infinity; finalPos = 0; msgT = 0; wrongT = 0;
  secBest = Array(NSEC).fill(Infinity); secFastest = Array(NSEC).fill(Infinity);
  secStart = 0; lastSecTime = -1; lastSecIdx = -1; lastSecClass = 'sec-none';
  lightsShown = -1; lightsHideT = 0; pbT = 0; uiT = 0; smokeAcc = 0; filled = -1; passT.fill(0); drsWasAvail = false;
  const p = player;
  resetDriverSession(p); pitNextComp=tyreIdx;
  // Reinicia o estado dinâmico da suspensão para não carregar balanço da corrida anterior.
  for (const r of racers) {
    for (const w of (r.car.wheelSuspension || [])) {
      const baseY = Number.isFinite(w.baseY) ? w.baseY : 0.345; w.currentY = baseY; w.velocityY = 0; w.pivot.position.y = baseY;
    }
    if (r.car._v10Rig) {
      for (const w of r.car._v10Rig.wheels) {
        w.offset = 0; w.velocity = 0; w.brakeHeat = 0;
        applyBrakeDiscGlow(w.disc, 0);
        if (w.node) w.node.position.y = w.point.y;
      }
      r.car._v10Rig.drsBlend = 0;
      if (r.car._v10Rig.rearFlap) r.car._v10Rig.rearFlap.rotation.x = r.car._v10Rig.rearBaseX;
    }
    for (const d of (r.car.brakeDiscs || [])) { d.heat = 0; applyBrakeDiscGlow(d.mesh, 0); }
    r.car._v10SteerVisual = 0;
    r.car._rideLastSpeed = 0;
    r._brakeSkidAcc = 0; r._brakeSmokeCd = 0;
  }
  const pk = apxNet.raceStarted ? apxNet.slot : shuffleGrid(), pd = -(pk + 1) * 8, pl = QUALI_LAT(pk);   // grid antes de posicionar os carros
  sampleTrack(pd, T);
  p.x = T.x + T.nx * pl; p.z = T.z + T.nz * pl; p.h = Math.atan2(T.tx, T.tz);
  p.vx = p.vz = p.vf = p.vl = p.steer = p.v = 0; p.gear = 1; p.manualShiftHold = 0; p.manualDownshifted = false; p.yawR = 0; p._kerbSparkCd = 0;
  p._throttleFiltered = 0; p._brakeFiltered = 0; p.drivingLoad=createDrivingLoad(); brakeTemp = 0; tireTemp4.fill(65); p.idx = nearestIndex(p.x, p.z);
  p.dist = pd; p.s = mod(pd, L); p.lat = pl; p.lap = 0; p.cp = NSEC - 1; p.offroad = p.kerb = false; p.hitCd = 0;
  p.finished = false; p.finishTime = 0; p.ers = 1; p.boost = false; p.slip = 0; p.drs = p.drsElig = p.drsZone = false;
  p.comp = tyreIdx; resetDamage(p); p.wear = 0; tireWear4.fill(0); raceControlResetRacer(p); p.stintLap = 0; p.stratSaid = ''; p._wPrev = null; p._lastPitLap = -99; p.pitT = 0; p.inBox = false; p.w55 = p.w80 = false; p.tyreTemp = 0.35;
  lastPos = pk + 1; radioT = 0; radioQ.length = 0; radioCd = {}; $('radio').classList.add('hidden');
  $('tComp').style.color = TYRE[p.comp].col;
  const sk = DIFF[diffIdx];
  for (const [aiIndex,a] of ais.entries()) {
    a.racecraft=createRacecraft(); a.trafficId=aiIndex+1;
    a.dist = a.def.grid; resetDriverSession(a,{lapIndex:Math.floor(a.dist/L)}); a.lat = a.def.lat; a.latV = 0; a.v = 0; a.mood = a.moodT = 1; a.moodTimer = 0;
    a.ratings = AI_RATINGS[a.name] || { overall:75, pace:75, racecraft:75, consistency:75, braking:75, tyreManagement:75, wetSkill:75, aggression:75 };
    a.overall = a.ratings.overall;
    a.brakeFactor = clamp(0.86 + a.ratings.braking * 0.0015, 0.95, 1.02);
    a.consistencyFactor = clamp(1.45 - a.ratings.consistency * 0.005, 0.94, 1.12);
    a.tyreWearFactor = clamp(1.25 - a.ratings.tyreManagement * 0.003, 0.95, 1.08);
    a.wetPaceFactor = clamp(0.86 + a.ratings.wetSkill * 0.0015, 0.95, 1.02);
    a.skill = a.def.skill * sk * (0.95 + a.ratings.pace * 0.00055) * (0.95 + a.ratings.overall * 0.00055);
    a.vcap = VMAX * a.def.vmax * (1 + (sk - 1) * 0.4);
    a.react = 0.08 + Math.random() * 0.3; a.stallT = 0;
    const aiProfile = ['attack', 'balanced', 'long'][ais.indexOf(a) % 3];
    a.strategyMode = aiProfile;
    const tyreMgmtBias = clamp((a.ratings.tyreManagement - 80) * 0.0012, -0.02, 0.02);
    a.pitWear = (aiProfile === 'attack' ? 0.46 + Math.random() * 0.07 : aiProfile === 'long' ? 0.60 + Math.random() * 0.07 : 0.53 + Math.random() * 0.07) + tyreMgmtBias;
    a.comp = a.def.comp; a._stintStartLap = 0; a._lastPitLap = -99; a._pitCompChoice = null; a._pitReason = '';
    a.pitting = false; a.boxDone = false; a.pitBox = -1; a._pl = null; a.wxT = 0;
    a.scV = null; a.finished = false; a.finishTime = 0; a.hitCd = 0; a.brakeT = 0;
    a.slip = 0; a.drs = a.drsElig = a.drsZone = false;
    a.wear = 0; resetDamage(a); raceControlResetRacer(a); a.pitT = 0; a.wantPit = false; a.err = 0; a.errCd = 2 + Math.random() * 4; a.grass = false; a.tyreTemp = 0.35;
    placeAI(a);
  }
  for (const r of racers) {
    r.car.flapA = 0; r.car.flap.rotation.x = 0; setBrakeLight(r.car, false);
    syncCompoundVisualsForRacer(r);
  }
  camYaw = p.h;
  clearParticles();
  for (const m of gantryLights) m.material = matLightOff;
  $('lights').className = 'hidden';
  for (const s of $('lights').children) s.className = '';
  $('msg').classList.add('hidden');
  $('cBest').classList.remove('pb');
  for (const k in hudCache) hudCache[k] = '';
  rememberPoses();
}

// ---------------------------------------------------------------- Áudio procedural (Web Audio)
const audio = {
  ctx: null, muted: false, sampleState: 'idle', revMatchUntil: 0, windG: null, rainG: null, master: null, noise: null, o1: null, o2: null, o3: null, filt: null, eng: null, sq: null, rg: null, wg: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = new AC();
      const master = c.createGain(); master.gain.value = this.muted ? 0 : 0.55; master.connect(c.destination);
      // motor: dente de serra + quadrada uma oitava abaixo, com passa-baixa
      const o1 = c.createOscillator(); o1.type = 'sawtooth';
      const o2 = c.createOscillator(); o2.type = 'square';
      const g2 = c.createGain(); g2.gain.value = 0.5;
      const filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 600;
      const eng = c.createGain(); eng.gain.value = 0;
      o1.connect(filt); o2.connect(g2); g2.connect(filt); filt.connect(eng); eng.connect(master);
      // assobio do ERS
      const o3 = c.createOscillator(); o3.type = 'sine';
      const wg = c.createGain(); wg.gain.value = 0; o3.connect(wg); wg.connect(master);
      o1.start(); o2.start(); o3.start();
      // ruído branco: pneus (passa-banda) e zebra (passa-baixa)
      const buf = c.createBuffer(1, c.sampleRate, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ns = c.createBufferSource(); ns.buffer = buf; ns.loop = true;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1700; bp.Q.value = 5;
      const sq = c.createGain(); sq.gain.value = 0;
      ns.connect(bp); bp.connect(sq); sq.connect(master);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170;
      const rg = c.createGain(); rg.gain.value = 0;
      ns.connect(lp); lp.connect(rg); rg.connect(master);
      // vento (cresce com a velocidade) e chuva
      const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 520; wf.Q.value = 0.6;
      const windG = c.createGain(); windG.gain.value = 0; ns.connect(wf); wf.connect(windG); windG.connect(master);
      const hf = c.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 2600;
      const rainG = c.createGain(); rainG.gain.value = 0; ns.connect(hf); hf.connect(rainG); rainG.connect(master);
      ns.start();
      Object.assign(this, { ctx: c, master, noise: buf, o1, o2, o3, filt, eng, sq, rg, wg, windG, rainG });
      this.loadSamples();
      this.effects=createEffects(c,master,document.baseURI);
      if (c.state === 'suspended') c.resume().catch(() => {});
    } catch (e) { this.ctx = null; }
  },
  // Motor e pneu gravados: dois loops de motor (giro baixo ~150 Hz e alto ~215 Hz) com tom e mistura pelo giro; pneu em loop
  async loadSamples() {
    const c = this.ctx;
    if (!c) { this.sampleState = 'unavailable'; return; }
    this.sampleState = 'decoding';
    try {
      const dec = async u => {
        const response = await fetch(u);
        if (!response.ok) throw new Error('Amostra de áudio: HTTP '+response.status);
        return await c.decodeAudioData(await response.arrayBuffer());
      };
      const specs = [
        ['lo', SND_ENG_LO], ['hi', SND_ENG_HI], ['sq', SND_SQUEAL],
        ['cheer', SND_CHEER], ['crowd', SND_CROWD], ['radio', SND_RADIO]
      ];
      // Cada recurso falha de forma independente: não perdemos o motor se, por exemplo,
      // apenas o áudio de torcida estiver corrompido ou indisponível.
      const decoded = await Promise.all(specs.map(async ([key, data]) => {
        try { return [key, await dec(data), null]; }
        catch (err) { console.warn('[F1] amostra ' + key + ' indisponível:', err); return [key, null, err]; }
      }));
      const buffers = Object.fromEntries(decoded.map(([key, buffer]) => [key, buffer]));
      this.bufCheer = buffers.cheer || null;
      this.bufRadio = buffers.radio || null;
      const required = ['lo', 'hi', 'sq', 'crowd'];
      if (required.every(key => buffers[key])) {
        const mk = (buf, g) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const gn = c.createGain(); gn.gain.value = 0; s.connect(gn); gn.connect(g); s.start(); return { s, g: gn }; };
        const engBus = c.createGain(); engBus.gain.value = 1;
        const tone = c.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 9000; engBus.connect(tone); tone.connect(this.master);
        this.samp = { lo: mk(buffers.lo, engBus), hi: mk(buffers.hi, engBus), sq: mk(buffers.sq, this.master), crowd: mk(buffers.crowd, this.master), tone };
        this.sampleState = decoded.every(([, buffer]) => !!buffer) ? 'ready' : 'partial';
      } else {
        // Motor, pneu e vento continuam pelo sintetizador procedural que já existe.
        this.samp = null;
        this.sampleState = 'procedural-fallback';
      }
    } catch (e) {
      console.warn('[F1] falha geral ao preparar áudio gravado; usando áudio procedural:', e);
      this.samp = null;
      this.sampleState = 'procedural-fallback';
    }
  },
  // torcida (largada, ultrapassagem, chegada) e chiado curto de rádio antes da fala do engenheiro
  cheer(vol) {
    if (!this.ctx || !this.bufCheer || this.muted) return;
    try { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.bufCheer; g.gain.value = vol || 0.5; s.connect(g); g.connect(this.master); s.start(); } catch (e) {}
  },
  radioBurst(d) {
    if (!this.ctx || !this.bufRadio || this.muted) return;
    try {
      const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), bp = c.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.8; s.buffer = this.bufRadio;
      s.connect(bp); bp.connect(g); g.connect(this.master);
      const t = c.currentTime, len = d || 0.28; g.gain.setValueAtTime(0.35, t); g.gain.setTargetAtTime(0, t + len * 0.7, 0.04);
      s.start(t, Math.random() * 0.6, len + 0.2);
    } catch (e) {}
  },
  // Blip curto de acelerador ao reduzir: sincroniza o giro com a marcha inferior.
  revMatch() {
    if (!this.ctx || this.muted) return;
    this.revMatchUntil = this.ctx.currentTime + 0.24;
  },
  engine(speed, thr, slip, on, kerb, boost, gearNumber) {
    if (this.ctx && this.samp) {
      try {
        const t = this.ctx.currentTime, sp = Math.abs(speed), S = this.samp;
        const gear = clamp(Number(gearNumber || (player && player.gear) || 1), 1, 8);
        const rpmNorm = sp < 3 ? 0.16 : clamp(sp / Math.max(1, VMAX * GEARBOX.maxSpeed[gear - 1]), 0.12, 1.12);
        const idle = sp < 4 && !thr, wob = Math.sin(t * 2.3) * 1.6 + Math.sin(t * 5.7) * 0.9 + Math.sin(t * (10.5 + gear * 0.38)) * 0.55;
        const blip = this.revMatchUntil > t ? clamp((this.revMatchUntil - t) / 0.24, 0, 1) : 0;
        const loadPulse = (thr ? 3.0 : -1.5) + Math.sin(t * 1.65 + gear * 0.42) * (thr ? 2.2 : 0.8);
        const pt = 105 + rpmNorm * 150 + loadPulse + blip * 34 + wob;
        const wHi = clamp((pt - 150) / 65, 0, 1), base = on ? (idle ? 0.035 : thr ? 0.42 : 0.18) : 0;
        S.lo.s.playbackRate.setTargetAtTime(pt / 150, t, 0.05); S.hi.s.playbackRate.setTargetAtTime(pt / 215, t, 0.05);
        S.lo.g.gain.setTargetAtTime(base * (1 - wHi), t, 0.06); S.hi.g.gain.setTargetAtTime(base * wHi, t, 0.06);
        S.tone.frequency.setTargetAtTime((thr ? 6800 : 2600) + rpmNorm * 1800 + Math.sin(t * 1.35) * 180, t, 0.1); // carga e giro variam o timbre
        S.sq.g.gain.setTargetAtTime(on ? clamp((slip - 3.2) * 0.1, 0, 0.45) : 0, t, 0.06);
        // parado: ronco grave sintético em marcha lenta, sem o loop gravado em evidência
        this.o1.frequency.setTargetAtTime(62 + wob * 0.6, t, 0.08); this.o2.frequency.setTargetAtTime(31, t, 0.08);
        this.filt.frequency.setTargetAtTime(380, t, 0.1);
        this.eng.gain.setTargetAtTime(on && idle ? 0.045 : 0, t, 0.15); this.sq.gain.setTargetAtTime(0, t, 0.05);
        this.o3.frequency.setTargetAtTime(900 + sp * 14, t, 0.05);
        this.rg.gain.setTargetAtTime(on && kerb ? 0.5 : 0, t, 0.04);
        this.wg.gain.setTargetAtTime(on && boost ? 0.025 : 0, t, 0.1);
        // público: mais alto perto da reta principal (arquibancadas)
        let near = 0; try { near = clamp(1 - Math.abs(relS(player.s)) / 260, 0, 1); } catch (e) {}
        S.crowd.g.gain.setTargetAtTime(on ? 0.03 + near * 0.16 : 0, t, 0.4);
      } catch (e) {}
      return;
    }
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime, sp = Math.abs(speed);
      const gear = clamp(Number(gearNumber || (player && player.gear) || 1), 1, 8);
      const rpmNorm = sp < 3 ? 0.16 : clamp(sp / Math.max(1, VMAX * GEARBOX.maxSpeed[gear - 1]), 0.12, 1.12);
      const blip = this.revMatchUntil > t ? clamp((this.revMatchUntil - t) / 0.24, 0, 1) : 0;
      const f = 58 + rpmNorm * 175 + (thr ? 12 : 0) + blip * 42;
      this.o1.frequency.setTargetAtTime(f, t, 0.04);
      this.o2.frequency.setTargetAtTime(f * 0.5, t, 0.04);
      this.o3.frequency.setTargetAtTime(900 + sp * 14, t, 0.05);
      this.filt.frequency.setTargetAtTime(500 + f * 6 + (thr ? 700 : 0), t, 0.06);
      this.eng.gain.setTargetAtTime(on ? (thr ? 0.13 : 0.07) : 0, t, 0.08);
      this.sq.gain.setTargetAtTime(on ? clamp((slip - 3.2) * 0.03, 0, 0.12) : 0, t, 0.08);
      this.rg.gain.setTargetAtTime(on && kerb ? 0.5 : 0, t, 0.04);
      this.wg.gain.setTargetAtTime(on && boost ? 0.025 : 0, t, 0.1);
    } catch (e) {}
  },
  ambient(speed, on) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime, k = clamp(Math.abs(speed) / VMAX, 0, 1.2);
      this.windG.gain.setTargetAtTime(on ? k * k * 0.22 : 0, t, 0.15);
      this.rainG.gain.setTargetAtTime(on && wet ? 0.05 : 0, t, 0.3);
    } catch (e) {}
  },
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
    showMsg(this.muted ? 'SOM DESLIGADO' : 'SOM LIGADO', 1.0);
  },
  beep(freq, dur, vol) {
    if (!this.ctx) return;
    try {
      const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
      o.type = 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.18, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  },
  crash(vol) {
    if (!this.ctx || this.muted) return;
    if(this.effects?.play(impactBand(vol),.18+.43*clamp(vol,0,1)))return;
    try {
      const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; f.type = 'lowpass';
      f.frequency.setValueAtTime(1100, t); f.frequency.exponentialRampToValueAtTime(140, t + 0.3);
      g.gain.setValueAtTime(0.6 * clamp(vol, 0.25, 1), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + 0.42);
      const o = c.createOscillator(), g2 = c.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
      g2.gain.setValueAtTime(0.4 * clamp(vol, 0.25, 1), t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g2); g2.connect(this.master); o.start(t); o.stop(t + 0.28);
    } catch (e) {}
  },
  drsOpen() {
    // DRS ativado: whoosh aerodinâmico curto (ruído band-pass com fade rápido)
    if (!this.ctx || !this.master) return;
    try {
      const c = this.ctx, t = c.currentTime;
      const s = c.createBufferSource(); s.buffer = this.noise;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2800; bp.Q.value = 1.4;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      s.connect(bp); bp.connect(g); g.connect(this.master);
      s.start(t); s.stop(t + 0.4);
    } catch(e) {}
  },
  brakeSqueal(intensity) {
    // Freio sob frenagem forte: chiado de disco (sine de alta freq + noise)
    if (!this.ctx || !this.master) return;
    try {
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(2800 + intensity * 400, t);
      o.frequency.linearRampToValueAtTime(2200, t + 0.12);
      const g = c.createGain();
      g.gain.setValueAtTime(clamp(intensity * 0.07, 0, 0.09), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.16);
    } catch(e) {}
  },
  aiNearby(vol) {
    // Rugido do motor de AI passando perto: swoosh de banda larga grave
    if (!this.ctx || !this.master) return;
    try {
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(60, t + 0.25);
      const filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 400;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(clamp(vol * 0.11, 0, 0.14), t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.connect(filt); filt.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.3);
    } catch(e) {}
  },
  pitCrowd() {
    // Som de torcida + beeps mecânicos durante parada nos pits
    if (!this.ctx || !this.master) return;
    try {
      const c = this.ctx, t = c.currentTime;
      // crowd roar (noise filtrado grave)
      const s = c.createBufferSource(); s.buffer = this.noise;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 0.5;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.14, t + 0.4);
      g.gain.setValueAtTime(0.14, t + 2.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.1);
      s.connect(lp); lp.connect(g); g.connect(this.master); s.start(t); s.stop(t + 3.2);
      // beeps de pistão (impacto de pneu)
      [0.15, 0.55, 0.9, 1.2].forEach(d => {
        const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 180;
        const g2 = c.createGain();
        g2.gain.setValueAtTime(0.08, t + d); g2.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.07);
        o2.connect(g2); g2.connect(this.master); o2.start(t + d); o2.stop(t + d + 0.09);
      });
    } catch(e) {}
  }
};

// ---------------------------------------------------------------- Entrada
const keys = { gas: false, brake: false, left: false, right: false, hb: false, ers: false };
// Espaço = ERS (segurar), Shift = freio de mão
const KEYMAP = { KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'ers', ShiftLeft: 'hb', ShiftRight: 'hb' };
// Entrada unificada: teclado, toque e gamepad alimentam os mesmos comandos.
let steerInput = 0, steerTarget = 0, steerSmooth = 0;
let inputGas = 0, inputBrake = 0;
function clearKeys() {
  for (const k in keys) keys[k] = false;
  steerInput = steerTarget = steerSmooth = inputGas = inputBrake = 0;
  for (const b of document.querySelectorAll('#touch button')) b.classList.remove('down');
}
function readGamepad() {
  if(frameGamepadValid)return frameGamepad;
  if (!navigator.getGamepads) return null;
  let gp = null;
  try {
    const pads = navigator.getGamepads();
    gp = pads && pads[0] && pads[0].connected !== false ? pads[0] : null;
  } catch (e) { return null; }
  if (!gp) return null;
  const dz = v => Math.abs(v) < 0.1 ? 0 : Math.sign(v) * (Math.abs(v) - 0.1) / 0.9;
  const axis = dz(gp.axes && gp.axes.length ? (gp.axes[0] || 0) : 0);
  const trigger = n => {
    const b = gp.buttons && gp.buttons[n];
    return b ? clamp(typeof b.value === 'number' ? b.value : (b.pressed ? 1 : 0), 0, 1) : 0;
  };
  return { steer: clamp(-axis, -1, 1), gas: trigger(7), brake: trigger(6) };
}
function moveSteerToward(value, target, dt) {
  if (value === target) return target;
  // Ao inverter o sentido, primeiro retorna ao centro (0,25s) e depois aplica a direção (0,15s).
  if (value !== 0 && target !== 0 && Math.sign(value) !== Math.sign(target)) {
    const step = dt / 0.25;
    return Math.abs(value) <= step ? 0 : value - Math.sign(value) * step;
  }
  const ramp = Math.abs(target) > Math.abs(value) ? 0.15 : 0.25;
  const step = dt / ramp;
  return value + clamp(target - value, -step, step);
}

window.addEventListener('keydown', e => {
  // Os controles configuráveis são a fonte única para teclado e gameplay.
  // keyAction é declarada mais abaixo, mas este callback só executa após o boot completo.
  const action = typeof keyAction === 'function' ? keyAction(e.code) : null;
  const inputKey = action === 'accel' ? 'gas' :
    action === 'brake' ? 'brake' :
    action === 'left' ? 'left' :
    action === 'right' ? 'right' :
    action === 'hb' ? 'hb' :
    action === 'ers' ? 'ers' : null;
  if (inputKey) {
    e.preventDefault();
    if (!(inputKey === 'hb' && state !== ST.PLAYING)) keys[inputKey] = true;
  }
  if (e.repeat) return;
  if (action === 'drs') toggleDRS();
  else if (action === 'cam') cycleCam();
  else if (action === 'pause') togglePause();
  else if (action === 'shiftUp') shiftGear(1);
  else if (action === 'shiftDown') shiftGear(-1);
  else if (action === 'telem') { /* Telemetria é ativada enquanto a tecla configurada estiver pressionada. */ }
  // R permanece como atalho rápido para iniciar a corrida no menu.
  else if (!action && e.code === 'KeyR' && state === ST.FINISHED) { toMenu(); }
  else if (e.code === 'KeyM') audio.toggleMute();
  else if (e.code === 'Enter' && state === ST.TITLE && e.target === document.body && apx.screen === 'menu') apxGo('teams');
});
window.addEventListener('keyup', e => {
  const action = typeof keyAction === 'function' ? keyAction(e.code) : null;
  const inputKey = action === 'accel' ? 'gas' :
    action === 'brake' ? 'brake' :
    action === 'left' ? 'left' :
    action === 'right' ? 'right' :
    action === 'hb' ? 'hb' :
    action === 'ers' ? 'ers' : null;
  if (inputKey) keys[inputKey] = false;
});
window.addEventListener('blur', clearKeys);
// o navegador só libera áudio depois de um gesto do usuário: qualquer clique ou tecla destrava
window.addEventListener('pointerdown', () => audio.init());
// Delegation avoids a listener for each newly created UI button. Native key activation also fires click.
document.addEventListener('click',e=>{const button=e.target.closest?.('button');if(!button||button.disabled||button.closest('#touch')||audio.muted)return;const confirm=/^(confirmar|iniciar|continuar|sair dos boxes|aplicar)$/i.test(button.textContent.trim());audio.effects?.play(confirm?'confirm':'click',confirm?.18:.10);});
window.addEventListener('keydown', () => audio.init());
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearKeys(); if (state === ST.PLAYING) togglePause(); } });
window.addEventListener('contextmenu', e => e.preventDefault());

const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
document.body.classList.toggle('touch', isTouch);
for (const b of document.querySelectorAll('#touch button[data-k]')) {
  const k = b.dataset.k;
  const down = e => { e.preventDefault(); keys[k] = true; b.classList.add('down'); };
  const up = e => { e.preventDefault(); keys[k] = false; b.classList.remove('down'); };
  b.addEventListener('pointerdown', down);
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
}
for (const b of document.querySelectorAll('#touch button[data-a]')) {
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (b.dataset.a === 'cam') cycleCam();
    else if (b.dataset.a === 'shiftDown') shiftGear(-1);
    else toggleDRS();
  });
}
function bindOpts(id, set) {
  const btns = document.querySelectorAll('#' + id + ' button');
  for (const b of btns) b.addEventListener('click', () => { for (const o of btns) o.classList.toggle('sel', o === b); set(+b.dataset.v); });
}
bindOpts('optDiff', v => { diffIdx = v; });
bindOpts('optCam', v => { camMode = v; });
bindOpts('optQ', v => setQuality(v));
bindOpts('optTyre', v => { tyreIdx = v; });
bindOpts('optWx', v => applyWeather(v === 1));
bindOpts('optCar', v => setCarModel(['f1', 'apex', 'mclaren'][v]));
// btnStart vai para seleção de equipe (wired nas features extras)
$('btnAgain').addEventListener('click', startRace);
$('btnRestart').addEventListener('click', () => startRace());
$('btnResume').addEventListener('click', togglePause);
$('btnPause').addEventListener('click', togglePause);
$('btnMenu').addEventListener('click', () => toMenu());
$('btnMenu2').addEventListener('click', () => toMenu());

window.addEventListener('resize', () => {
  applyPixelRatio();
  camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
});

// ---------------------------------------------------------------- Fluxo de estados
function showUI() {
  const isTeam  = state === 10; // ST_TEAM
  const isRemap = state === 11; // ST_REMAP
  const isQuali = state === 12; // ST_QUALI (alias de ST.PLAYING no momento)
  $('title').classList.toggle('hidden', state !== ST.TITLE);
  $('pause').classList.toggle('hidden', state !== ST.PAUSED);
  $('finish').classList.toggle('hidden', state !== ST.FINISHED);
  const ts = $('teamSelect');  if (ts)  ts.classList.toggle('hidden', !isTeam);
  const rs = $('remapScreen'); if (rs)  rs.classList.toggle('hidden', !isRemap);
  if (isTeam) {
    if (typeof buildTeamGrid === 'function') buildTeamGrid();
    $('title').classList.add('hidden');
  }
  if (isRemap && typeof buildRemapTable === 'function') buildRemapTable();
  const inRace = state === ST.PLAYING || state === ST.PAUSED;
  $('hud').classList.toggle('hidden', state === ST.TITLE || isTeam || isRemap);
  $('map').classList.toggle('hidden', state === ST.TITLE || isTeam || isRemap);
  $('tower').classList.toggle('hidden', !inRace);
  $('dash').classList.toggle('hidden', !inRace);
  $('touch').classList.toggle('hidden', !(isTouch && inRace));
  if (!inRace) $('radio').classList.add('hidden');
}
function startRace() {
  audio.init();
  clearKeys();
  resetRace();
  closePitOverlay();
  hideMechanics();
  state = ST.PLAYING;
  showUI();
  // animações de entrada do HUD
  ['hud','dash','tower'].forEach(id => {
    const el = $(id); if (!el) return;
    el.classList.remove('anim-in');
    void el.offsetWidth; // reflow para reiniciar a animação
    el.classList.add('anim-in');
  });
}
function toMenu() {
  if(apxNet.connected||apxNet.ws||apxNet.raceStarted) apxNetLeave(false);
  apxNetRestoreGrid();
  window._champRace = false;
  clearKeys(); resetRace(); state = ST.TITLE; showUI();
  for (const b of document.querySelectorAll('#optCam button')) b.classList.toggle('sel', +b.dataset.v === camMode);
}
function togglePause() {
  if(apxNet.raceStarted){clearKeys();apxNetShowPanel(true);return;}
  if (state === ST.PLAYING) { state = ST.PAUSED; clearKeys(); audio.engine(0, false, 0, false, false, false, player.gear); }
  else if (state === ST.PAUSED) { state = ST.PLAYING; audio.init(); }
  else return;
  showUI();
}
function cycleCam() {
  if (state === ST.TITLE || state === ST.FINISHED) return;
  camMode = (camMode + 1) % 3;
  try { cfgSave(); } catch (e) {}
  if (window.__apxV58SyncCamUI) window.__apxV58SyncCamUI();
  showMsg('CÂMERA: ' + CAM_LBL[camMode], 1.0);
}
function toggleDRS() {
  const p = player;
  if (state !== ST.PLAYING || !started || p.finished) return;
  if(!drsFunctional(p)){p.drs=false;showMsg("DRS INDISPONÍVEL · ASA TRASEIRA",2);return;}
  if (p.drs) p.drs = false;
  else if (p.drsZone && p.drsElig) { p.drs = true; audio.beep(1250, 0.06, 0.08); audio.drsOpen(); }
}
function showMsg(html, dur) { const m = $('msg'); m.innerHTML = html; m.classList.remove('hidden'); msgT = dur; }
function raceResultTime(r) { return (Number(r && r.finishTime) || 0) + (Number(r && r.timePenalty) || 0); }
function standings() {
  const list = racers.slice();
  if (networkOpponent && networkOpponent.online && networkOpponent.hasSnapshot) list.push(networkOpponent);
  if(QUALI.active){const order=rankQuali(list.filter(r=>!QUALI.eliminated.has(r.name)).map(r=>r.name),QUALI.sess);const names=finalQualiOrder(order,QUALI.rounds);return list.sort((a,b)=>names.indexOf(a.name)-names.indexOf(b.name));}
  if(window.__apxPitSession && window.__apxPitSession.kind!=='race') {
    const time=r=>r===player?bestLap:(Number.isFinite(r._v66Best)?r._v66Best:Infinity);
    return list.sort((a,b)=>(time(a)-time(b))||0);
  }
  return list.sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished) return raceResultTime(a) - raceResultTime(b);
    return b.dist - a.dist;
  });
}
function getLeaderboard() {
  try { return JSON.parse(localStorage.getItem(lbKey(TRACK_IDX)) || '[]'); } catch(e) { return []; }
}
function saveLeaderboard(lb) {
  try { localStorage.setItem(lbKey(TRACK_IDX), JSON.stringify(lb.slice(0, 10))); } catch(e) {}
}
function finishRace() {
  player.finished = true; player.finishTime = clock; player.drs = false;
  finalPos = standings().findIndex(r => r === player) + 1;
  state = ST.FINISHED; clearKeys(); audio.cheer(0.7);
  try { if(!apxNet.raceStarted)chRecord(); } catch (e) { console.warn('[F1] campeonato:', e); }
  $('fPos').textContent = finalPos + 'º';
  $('fTitle').textContent = finalPos === 1 ? 'Vitória!' : finalPos <= 3 ? 'Pódio!' : 'Não foi dessa vez';
  $('fPos').style.color = finalPos === 1 ? '#ffd23a' : finalPos <= 3 ? '#ffffff' : '#9aa3b2';
  $('fTime').textContent = fmtTime(raceResultTime(player));
  $('fBest').textContent = fmtTime(bestLap);
  // salvar leaderboard
  if (!apxNet.raceStarted && isFinite(bestLap)) {
    const lb = getLeaderboard();
    lb.push({ t: bestLap, pos: finalPos, laps: LAPS, comp: TYRE[player.comp].l, date: new Date().toLocaleDateString('pt-BR') });
    lb.sort((a, b) => a.t - b.t);
    saveLeaderboard(lb);
    renderLeaderboard();
  }
  $('msg').classList.add('hidden');
  lastClass = ''; renderClass();
  if (window.__apxV6RaceReturn) { state=ST.PLAYING; window.__apxPitSession={kind:'race',timeLeft:null,endRequested:true,parked:false}; showUI(); showMsg('BANDEIRADA · RETORNE AO BOX',5); radio('Corrida concluída. Retorne ao box da equipe.','info',8); return; }
  showUI();
}
function renderLeaderboard() {
  const el = $('fLb'); if (!el) return;
  const lb = getLeaderboard();
  if (!lb.length) { el.innerHTML = '<p style="color:#666;font-size:11px">Nenhuma volta registrada</p>'; return; }
  let h = '<table style="width:100%;font-size:11px;border-collapse:collapse"><tr style="color:#666"><th>#</th><th>Tempo</th><th>Pos</th><th>Pneu</th><th>Data</th></tr>';
  lb.forEach((r, i) => {
    h += '<tr style="' + (i === 0 ? 'color:#ffd23a' : '') + '"><td>' + (i+1) + '</td><td>' + fmtTime(r.t) + '</td><td>' + r.pos + 'º</td><td>' + (r.comp||'?') + '</td><td>' + (r.date||'') + '</td></tr>';
  });
  el.innerHTML = h + '</table>';
}
function crossLine(onLane=false) {
  const p = player;
  if(QUALI.active){qualiCross(p,onLane,p.v>0);return;}
  // Safety Car + Qualifying: hooks injetados pelas features extras
  if (window._onCrossLine) window._onCrossLine();
  if (p.lap === 0) { p.lap = 1; if (window.__apxPitSession) lapStart = raceTime; return; }          // primeira passagem logo após a largada
  const lt = raceTime - lapStart; lapStart = raceTime;
  const prev = bestLap;
  if (lt < bestLap) { bestLap = lt; if (isFinite(prev)) { pbT = 2.5; $('cBest').classList.add('pb'); radio('Boa volta! Melhor volta pessoal.', 'pb', 5); } }
  if (window.__apxPitSession) { p.lap++; showMsg('VOLTA ' + fmtTime(lt), 2.4); return; }
  if (p.lap >= LAPS) { finishRace(); return; }
  p.lap++;
  try { engStrategy(); } catch (e) {}
  let delta = '';
  if (isFinite(prev)) {
    const d = lt - prev;
    delta = ' <span class="' + (d < 0 ? 'pb' : 'up') + '">' + (d < 0 ? '−' : '+') + Math.abs(d).toFixed(3) + '</span>';
  }
  const head = p.lap === LAPS ? 'VOLTA FINAL' : 'VOLTA ' + p.lap;
  if (p.lap === LAPS) radio('Última volta. Traga o carro pra casa.');
  else if (p.lap === 2 && DRS_ZONES.length) radio('DRS liberado a partir de agora.');
  showMsg(head + '<br><small>' + fmtTime(lt) + delta + '</small>' + (p.lap === 2 && DRS_ZONES.length ? '<br><small style="color:#4dff8a">DRS LIBERADO</small>' : ''), 2.4);
  audio.beep(660, 0.12, 0.1);
}

// ---------------------------------------------------------------- Vácuo e DRS (iguais para jogador e IA)
function slipFor(r) {
  let best = 0;
  const field=apxNet.raceStarted&&networkOpponent?.online&&networkOpponent.hasSnapshot?[...racers,networkOpponent]:racers;
  for (const o of field) {
    if (o === r) continue;
    let gap = o.s - r.s; if (gap > L / 2) gap -= L; else if (gap < -L / 2) gap += L;
    if (gap > 3 && gap < 34 && Math.abs(o.lat - r.lat) < 2.4) { const f = 1 - gap / 34; if (f > best) best = f; }
  }
  return best;
}
function gapAhead(r) {
  let best = Infinity;
  const field=apxNet.raceStarted&&networkOpponent?.online&&networkOpponent.hasSnapshot?[...racers,networkOpponent]:racers;
  for (const o of field) { if (o === r) continue; let g = o.s - r.s; if (g < 0) g += L; if (g > 0.5 && g < best) best = g; }
  return best;
}
const lapOf = r => r === player ? player.lap : Math.floor(r.dist / L) + 1;
function drsStep(r, speed) {
  if(!drsFunctional(r)){r.drs=false;r.drsElig=false;r.drsZone=inDRS(r.s);return;}
  if (!DRS_ZONES.length) return;
  const enabled = lapOf(r) >= 2 && !r.finished;
  // linha de detecção: elegível se estiver a menos de 1 s do carro da frente
  for (const z of DRS_ZONES) if (mod(r.s - z.det, L) < 4) r.drsElig = enabled && gapAhead(r) / Math.max(speed, 20) < 1.0;
  if (inDRS(r.s)) r.drsZone = true;
  else { if (r.drsZone) r.drsElig = false; r.drsZone = false; r.drs = false; }
}

// Temperatura individual por roda: pequena janela de melhor aderência (70–105 °C).
// A penalidade é progressiva para não criar perda brusca de controle.
function averageTireWear4() {
  return tireWear4.reduce((sum, value) => sum + clamp(Number(value) || 0, 0, 1), 0) / 4;
}
function getWorstTireWear4() {
  return Math.max(0, ...tireWear4.map(value => clamp(Number(value) || 0, 0, 1)));
}
function wheelWearGrip(wear) {
  return 1 - 0.35 * Math.pow(clamp(Number(wear) || 0, 0, 1), 1.4);
}
// Mantém a aderência média já existente e aplica somente a diferença real entre os pneus de cada eixo.
function axleWearGrip(a, b) {
  const baseline = Math.max(0.5, wheelWearGrip(averageTireWear4()));
  return ((wheelWearGrip(tireWear4[a]) + wheelWearGrip(tireWear4[b])) * 0.5) / baseline;
}

// ---------------------------------------------------------------- Física do jogador
function stepPlayer(dt, thr, brk, steerIn, hb, ersReq) {
  const p = player;
  const oldVx=p.vx,oldVz=p.vz;
  if(!p.drivingLoad)p.drivingLoad=createDrivingLoad();
  v610TickDamage(p,dt); const mech=v610Effects(p);
  const rawThrottle = clamp(Number(thr) || 0, 0, 1);
  const rawBrake = clamp(Number(brk) || 0, 0, 1);
  // Resposta de pedal curta e previsível: aceleração ganha pressão suavemente,
  // enquanto o freio responde mais rápido e libera sem degrau brusco.
  const throttleState = Number(p._throttleFiltered) || 0;
  const brakeState = Number(p._brakeFiltered) || 0;
  const throttleTau = rawThrottle > throttleState ? 0.065 : 0.055;
  const brakeTau = rawBrake > brakeState ? 0.032 : 0.055;
  p._throttleFiltered = rawThrottle + (throttleState - rawThrottle) * Math.exp(-dt / throttleTau);
  p._brakeFiltered = rawBrake + (brakeState - rawBrake) * Math.exp(-dt / brakeTau);
  const throttlePedal = clamp(p._throttleFiltered, 0, 1);
  const throttle = 0.28 * throttlePedal + 0.72 * throttlePedal * throttlePedal;
  const brake = clamp(p._brakeFiltered, 0, 1);
  p.brakeDemandMeasured=0;p.brakeActualMeasured=0;
  // steerIn já é analógico (-1..1), p.steer acompanha sem suavização extra
  p.steer = steerIn;
  let fx = Math.sin(p.h), fz = Math.cos(p.h);
  let vf = p.vx * fx + p.vz * fz;
  const sp = Math.abs(vf);
  const [frontTempGrip,rearTempGrip] = axleThermalGrip(tireTemp4,p.comp);
  const meanTempGrip=(frontTempGrip+rearTempGrip)*.5;
  const aero = aeroAtSpeed(SETUP,sp);
  const differential = differentialFactors(SETUP,sp,throttle,brake,steerIn,p.drivingLoad.lateralG,vf<0);
  p.differentialMeasured=differential;
  const suspension=suspensionFactors(suspensionCalibration(SETUP),sp,steerIn,p.drivingLoad.lateralG,p.kerb,p.offroad);
  p.suspensionMeasured=suspension;
  const tyreTuning=tyreSetupFactors(tyreSetupCache,sp,steerIn,p.drivingLoad.lateralG);
  p.tyreSetupMeasured=tyreTuning;
  const baseGrip = (G0 + G1 * sp) * gripMul(p,meanTempGrip) * aero.mean * (p.offroad ? 0.55 : 1);
  // Transferência de carga e limite combinado: acelerar/frear também consome parte
  // da capacidade do pneu que poderia ser usada para contornar a curva.
  const brakeDemand = clamp((brake * BRAKE * brakePressureFactor(SETUP)) / Math.max(baseGrip, 1), 0, 0.92);
  // O torque do motor agora ocupa uma parcela mais realista da aderência traseira.
  // Isso deixa a saída de curva mais sensível ao acelerador, sobretudo sem TC.
  const launchFactor = 0.46 + 0.54 * clamp(sp / 55, 0, 1);
  const driveDemand = clamp((throttle * ACC * launchFactor) / Math.max(baseGrip, 1), 0, 0.78);
  const combinedFront = Math.sqrt(Math.max(0.34, 1 - brakeDemand * brakeDemand * 0.58));
  const combinedRear = Math.sqrt(Math.max(0.34, 1 - driveDemand * driveDemand * 0.62));
  const loadTransfer = clamp(brake * 0.18 - throttle * 0.075, -0.075, 0.18);
  let gripFront = baseGrip * (1 + loadTransfer) * combinedFront;
  let gripRear = baseGrip * (1 - loadTransfer * 0.72) * combinedRear;
  // Temperatura real de cada pneu passa a afetar o eixo correspondente.
  // FL/FR influenciam a frente; RL/RR influenciam a traseira.
  // A média térmica já está incluída no baseGrip.
  const frontTyreFactor=frontTempGrip / meanTempGrip * axleWearGrip(0, 1);
  const rearTyreFactor=rearTempGrip / meanTempGrip * axleWearGrip(2, 3);
  gripFront *= frontTyreFactor * aero.front / aero.mean * tyreTuning.front; gripRear *= rearTyreFactor * aero.rear / aero.mean * tyreTuning.rear;
  // Sem ABS, a frente perde capacidade lateral quando os pneus começam a travar.
  if (!wheelSt.abs) gripFront *= 1 - brake * 0.18;
  // Acelerar cedo em curva descarrega a frente e aumenta gradualmente o subesterço.
  // O efeito vale em todas as velocidades, mas cresce com a carga lateral da curva.
  const earlyThrottle = clamp((throttle - 0.68) / 0.32, 0, 1);
  const steeringLoad = clamp((Math.abs(steerIn) - 0.12) / 0.78, 0, 1);
  const cornerSpeed = clamp(sp / 22, 0.25, 1);
  gripFront *= 1 - 0.12 * earlyThrottle * steeringLoad * cornerSpeed;
  gripFront *= mech.front * suspension.front; gripRear *= mech.rear * differential.rearGrip * suspension.rear;
  const grip = gripFront;
  p.gripFrontMeasured=gripFront; p.gripRearMeasured=gripRear;
  // DIREÇÃO (estilo F1 no teclado): ângulo limitado ao ponto de aderência máxima, guinada com inércia,
  // transferência de carga e o carro tendendo a se alinhar com a direção em que anda
  const hs = Math.min(1, sp / 60);
  // freando a frente carrega e o carro entra melhor; acelerando forte no meio da curva ele sai de frente
  const trailBrakeEntry = brake > 0.1 && sp > 15 ? 0.06 * clamp(brake, 0, 1) : 0;
  const powerUndersteer = 0.035 * earlyThrottle * steeringLoad * cornerSpeed;
  const load = (1 + trailBrakeEntry - powerUndersteer) * differential.yaw * tyreTuning.yaw;
  const rDes = yawTarget(p.steer,sp,grip,RMIN,load,vf<0);
  const tau = 0.05 + 0.11 * hs;                                                    // inércia de giro: maior em alta
  p.yawR = (p.yawR || 0) + (rDes - (p.yawR || 0)) * Math.min(1, dt / tau * suspension.yawResponse);
  // alinhamento (efeito do cáster): se o carro escorrega, o bico procura a direção do movimento
  { const rx0 = fz, rz0 = -fx, vl0 = p.vx * rx0 + p.vz * rz0, vf0 = p.vx * fx + p.vz * fz;
    const slide = Math.sign(vl0) * Math.max(0, Math.abs(vl0) - grip / 12);   // só a parte que passa do que o pneu segura
    if (Math.abs(vf0) > 4 && !hb && slide) p.h += 2.6 * Math.atan2(slide, Math.abs(vf0)) * dt; }
  p.h += (p.yawR * (hb ? 1.25 : 1) + mech.pull * Math.min(1,sp/25)) * dt;
  fx = Math.sin(p.h); fz = Math.cos(p.h);
  const rx = fz, rz = -fx;
  vf = p.vx * fx + p.vz * fz;
  let vl = p.vx * rx + p.vz * rz;

  // ERS: gasta segurando o botão com acelerador; recarrega freando forte e um pouco solto
  const boost = ersReq && throttle > 0.1 && p.ers > 0 && vf > 5;
  p.boost = boost;
  if (boost) p.ers = Math.max(0, p.ers - 0.2 * dt);
  else if (brake > 0.1 && vf > 15) p.ers = Math.min(1, p.ers + 0.15 * dt);
  else if (throttle < 0.05) p.ers = Math.min(1, p.ers + 0.04 * dt);
  if (brake > 0.1 || hb) p.drs = false;                          // DRS fecha na frenagem
  updateAutomaticGear(Math.max(0, vf), dt);
  const gear = clamp(Number(p.gear) || 1, 1, 8);
  const vmaxE = VMAX * (1 + SLIP_V * p.slip + (boost ? ERS_V : 0) + (p.drs ? DRS_V : 0)) * (1 - 0.03 * p.wear) * setupTop();
  // A relação de uma redução solicitada pelo piloto dá um toque extra de resposta,
  // sem transformar o carro em câmbio manual ou alterar o limitador de velocidade.
  const gearTorque = p.manualDownshifted ? 1 + (8 - gear) * 0.018 : 1;
  const accE = ACC * (boost ? 1.3 : 1) * gearTorque * mech.power;
  // Controle de tração: corta potência de forma progressiva quando o eixo traseiro
  // começa a perder aderência, sem alterar a leitura do pedal no HUD.
  const rearSlipAngle = Math.atan2(Math.abs(vl), Math.max(Math.abs(vf), 4));
  const tcCut = wheelSt.tc && throttle > 0.08
    ? 0.52 * clamp((rearSlipAngle - 0.055) / 0.17, 0, 1)
    : 0;
  const driveThrottle = throttle * (1 - tcCut);

  if (driveThrottle > 0.001) vf += accE * driveThrottle * differential.drive * launchFactor * Math.max(0, 1 - vf / vmaxE) * (vf < 0 ? 2 : 1) * dt;
  if (brake > 0.001) {
    if (vf > 0.8) {
      const brakeFade = clamp(1 - Math.max(0, (brakeTemp || 0) - 850) * 0.0008, 0.88, 1);
      const requestedBrake = BRAKE * brake * brakeFade * brakePressureFactor(SETUP);
      // Frenagem e curva compartilham aderência. A transferência de carga aumenta
      // a parcela suportada pelo eixo dianteiro durante a desaceleração.
      const lateralUse = clamp(Math.abs((p.yawR || 0) * vf) / Math.max(baseGrip, 1), 0, 0.95);
      const brakeCornerFactor = Math.sqrt(Math.max(0.45, 1 - lateralUse * lateralUse * 0.45));
      const frontLoadShare = clamp(0.52 + 0.08 * brakeDemand, 0.52, 0.61);
      const frontBrakeShare = clamp((Number(brakeBias) || 56) / 100, 0.45, 0.60);
      const brakeBalanceFactor = brakeBalanceLimit(frontLoadShare,frontBrakeShare,frontTyreFactor * aero.front / aero.mean * suspension.front * tyreTuning.frontBrake,rearTyreFactor * aero.rear / aero.mean * suspension.rear * tyreTuning.rearBrake);
      const tyreBrakeLimit = baseGrip * brakeBalanceFactor * (wheelSt.abs ? 0.99 : 0.84) * brakeCornerFactor;
      const actualBrake = Math.min(requestedBrake, tyreBrakeLimit) * mech.brake;
      p.brakeDemandMeasured=requestedBrake; p.brakeActualMeasured=actualBrake;
      vf = Math.max(0, vf - actualBrake * dt);
      // chiado de freio: proporcional à velocidade, disparado em pulsos curtos
      if (vf > 25 && Math.random() < 0.08) audio.brakeSqueal(vf / VMAX);
      // faíscas no freio pesado (disco aquecido)
      if (vf > 42 && Math.random() < 0.14) {
        const fx = Math.sin(p.h), fz = Math.cos(p.h);
        spawnSparks(p.x - fx * 1.5 + (Math.random()-0.5)*0.6, 0.18, p.z - fz * 1.5 + (Math.random()-0.5)*0.6, 4);
      }
    } else vf = Math.max(-REV_MAX, vf - REV_ACC * brake * dt);
  }
  if (hb) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 14 * dt);
  if (throttle < 0.05 && brake < 0.05) {
    // Freio-motor progressivo: marchas curtas retêm um pouco mais o carro ao aliviar o acelerador.
    const engineBrake = (p.manualDownshifted ? (1.00 + (8 - gear) * 0.045) : 0.9) * engineBrakeFactor(SETUP);
    vf -= Math.sign(vf) * Math.min(Math.abs(vf), (engineBrake + 0.028 * Math.abs(vf)) * dt);
  }
  if (p.offroad && Math.abs(vf) > 10) vf -= vf * 1.8 * dt;   // grama
  if (!HG.flat) vf -= 9.81 * slopeAt(p.x, p.z, p.h) * dt * 0.85;   // gravidade na subida/descida

  // A força lateral cresce de forma previsível e perde eficiência gradualmente
  // quando o ângulo de deriva fica grande: o pneu avisa antes de escapar de vez.
  const slipAngle = Math.atan2(Math.abs(vl), Math.max(Math.abs(vf), 4));
  const slipFadeT = clamp((slipAngle - 0.075) / 0.28, 0, 1);
  const slipCurve = slipFadeT * slipFadeT * (3 - 2 * slipFadeT);
  // Com TC a traseira recupera melhor; sem TC, o pneu perde mais força no drift.
  // A transição é progressiva para evitar uma quebra repentina de aderência.
  const slipFade = 1 - (wheelSt.tc ? 0.16 : 0.32) * slipCurve;
  const latGrip = gripRear * (hb ? 0.35 : 1) * slipFade;
  const dvl = Math.min(Math.abs(vl) * 13.5, latGrip) * dt;
  vl -= Math.sign(vl) * Math.min(Math.abs(vl), dvl);
  vf -= Math.sign(vf) * Math.min(Math.abs(vf), Math.abs(vl) * 0.35 * dt);

  if(Math.abs(vf)>mech.cap)vf-=Math.sign(vf)*Math.min(Math.abs(vf)-mech.cap,18*dt);
  p.vx = fx * vf + rx * vl; p.vz = fz * vf + rz * vl;
  p.x += p.vx * dt; p.z += p.vz * dt;
  p.vf = vf; p.vl = vl;
  // Measure tyre/drive forces before collision and pit constraints (not impact spikes).
  updateDrivingLoad(p.drivingLoad,oldVx,oldVz,p.vx,p.vz,fx,fz,dt);
  if (p.hitCd > 0) p.hitCd -= dt;
  // Desgaste por roda: curvas castigam o lado externo, frenagem a dianteira e tração a traseira.
  // Derrapagem, zebras, freio de mão e grama aumentam a degradação total.
  if (started && !p.finished) {
    const baseWearStep = tyreRate(p.comp) * dt *
      (0.005 * sp / VMAX + 0.0009 * Math.abs(vl) + (p.kerb ? 0.006 : 0) + (hb && sp > 8 ? 0.012 : 0) + (p.offroad && sp > 8 ? 0.003 : 0));
    for (let wi = 0; wi < 4; wi++) {
      const isFront = wi < 2;
      const cornerFactor = wheelCornerWear(p.drivingLoad.lateralG,wi);
      const axleFactor = isFront ? 1 + 0.25 * brake : 1 + 0.22 * throttle;
      const abuseFactor = 1 + (p.kerb ? 0.035 : 0) + (p.offroad && sp > 8 ? 0.08 : 0) + (hb && sp > 8 ? 0.12 : 0);
      tireWear4[wi] = clamp(tireWear4[wi] + baseWearStep * cornerFactor * axleFactor * abuseFactor * tyreWearAt(tyreSetupCache,wi), 0, 1);
    }
    p.wear = averageTireWear4();
  }
  // temperatura: aquece gradualmente com velocidade e deslizamento lateral; esfria devagar
  // alvo: ~0,7 (≈90 °C) andando forte; derrapagem e zebra passam do ponto; parado esfria até ~0,15 (≈50 °C)
  {
    const tgt = Math.min(1.05, 0.15 + 0.57 * sp / VMAX + Math.abs(vl) * 0.035 + (p.kerb ? 0.04 : 0) + (wet ? -0.1 : 0));
    const k = tgt > p.tyreTemp ? 0.09 : 0.05;                 // aquece mais rápido do que esfria
    p.tyreTemp = clamp(p.tyreTemp + (tgt - p.tyreTemp) * Math.min(1, k * dt), 0, 1);
  }

  // projeção na pista: índice, deslocamento lateral e progresso
  let i = nearestLocal(p.x, p.z, p.idx);
  let dx = p.x - PX[i], dz = p.z - PZ[i];
  let lat = dx * NX[i] + dz * NZ[i];
  const rr = relS(i * DS), pl = pitLaneLat(rr), pitSide = lat * PIT_SIDE > 0;
  let limHi = WALL - 1.1, limLo = 0;
  if (pl !== null && pitSide) {
    limHi = Math.max(limHi, pl + PIT_LW - 0.4);                     // muro externo do pitlane / frente das garagens
    if (rr > PITL.A1 && rr < PITL.B1) {                              // muro do box separa pista e pitlane
      if (Math.abs(p.lat) > PIT_WALL && p.lat * PIT_SIDE > 0) limLo = PIT_WALL + 1.15; else limHi = PIT_WALL - 1.15;
    }
  }
  let lim = limHi, sgW = Math.sign(lat), overW = Math.abs(lat) - limHi;
  if (limLo && Math.abs(lat) < limLo) { sgW = -Math.sign(lat) || -PIT_SIDE; overW = limLo - Math.abs(lat); lim = -limLo; }
  if (overW > 0) {
    // muro: empurra de volta, tira a velocidade para fora e alinha o carro com a pista
    const sg = sgW, over = overW;
    p.x -= NX[i] * sg * over; p.z -= NZ[i] * sg * over;
    const vn = (p.vx * NX[i] + p.vz * NZ[i]) * sg;
    const wx = p.x + NX[i] * sg * 0.9, wz = p.z + NZ[i] * sg * 0.9;
    if (vn > 0) {
      p.vx -= NX[i] * sg * vn * 1.3; p.vz -= NZ[i] * sg * vn * 1.3;
      if (vn > 2.5 && p.hitCd <= 0) {
        const f = clamp(1 - vn * 0.06, 0.3, 0.85);
        p.vx *= f; p.vz *= f; p.hitCd = 0.35; audio.crash(vn / 14);
        v610Impact(p,vn,NX[i]*sg,NZ[i]*sg);
        spawnSparks(wx, 0.35, wz, 8 + Math.min(14, vn | 0));
      }
    }
    const k = 1 - Math.min(1, 3 * dt); p.vx *= k; p.vz *= k;   // raspar no muro custa velocidade
    if (Math.hypot(p.vx, p.vz) > 15 && Math.random() < dt * 25) spawnSparks(wx, 0.3, wz, 2);
    const dir = (fx * TX[i] + fz * TZ[i]) >= 0 ? 1 : -1;
    p.h += angDiff(Math.atan2(TX[i] * dir, TZ[i] * dir), p.h) * Math.min(1, 2.5 * dt);
    lat = sg * lim; dx = p.x - PX[i]; dz = p.z - PZ[i];
  }
  const along = dx * TX[i] + dz * TZ[i];
  const s = mod(i * DS + along, L);
  let d = s - p.s; if (d > L / 2) d -= L; else if (d < -L / 2) d += L;
  p.dist += d; p.s = s; p.idx = i; p.lat = lat;
  p.v = p.vx * TX[i] + p.vz * TZ[i];
  const al = Math.abs(lat);
  const onLane = pl !== null && lat * PIT_SIDE > 0 && Math.abs(al - pl) < PIT_LW + 0.4;
  p.offroad = al > HW + KERB + 0.4 && !onLane;
  // Só conta quando o carro inteiro já ultrapassou as zebras e ficou fora por tempo suficiente.
  raceControlUpdateRacer(p, !onLane && raceControlCarFullyOutside(p, p.idx), dt, true, onLane);
  // limitador de 80 km/h no pitlane
  const inLim = onLane && rr > PITL.Z0 && rr < PITL.Z1;
  if (inLim) {
    const v = Math.hypot(p.vx, p.vz);
    if (v > PIT_VMAX) { const k = Math.max(PIT_VMAX, v - 40 * dt) / v; p.vx *= k; p.vz *= k; }
    if (!p.inLim) { showMsg('LIMITADOR DE BOX · 80 KM/H', 1.6); audio.beep(660, 0.08, 0.06); }
  } else if (p.inLim) showMsg('LIMITADOR DESLIGADO', 1);
  p.inLim = inLim;
  p.kerb = al > HW - 0.2 && al < HW + KERB + 0.3 && Math.abs(KS[i]) > 0.0035 && Math.abs(vf) > 8;

  // voltas: só conta ao cruzar a linha depois de passar por todos os setores em ordem
  if (!p.finished) {
    const sec = Math.min(NSEC - 1, Math.floor(s / L * NSEC));
    if (sec === (p.cp + 1) % NSEC && (!QUALI.active || p.v>0)) {
      // Registrar tempo do setor que acabou de ser concluído
      if(QUALI.active){
        const ql=QUALI.laps.get(p.name);
        if(ql&&ql.start!==null&&secStart>0&&!ql.invalid)ql.sectors[p.cp]=raceTime-secStart;
      } else if (started && p.lap > 0 && secStart > 0) {
        const st = raceTime - secStart;
        const prevSec = p.cp; // setor que acabou
        lastSecIdx = prevSec;
        lastSecTime = st;
        // Comparar com best pessoal e fastest geral
        const isPB = st < secBest[prevSec];
        if (isPB) secBest[prevSec] = st;
        const isFastest = st < secFastest[prevSec];
        if (isFastest) secFastest[prevSec] = st;
        // Cor: verde se fastest geral, roxo se PB mas não fastest, amarelo se mais lento
        lastSecClass = isFastest ? 'sec-fast' : isPB ? 'sec-pb' : 'sec-slow';
      }
      secStart = raceTime;
      p.cp = sec; if (sec === 0) crossLine(onLane);
    }
  }
  // box: parar no box da sua equipe, dentro do pitlane, faz o pit stop de 3 s
  if (started && (!p.finished || (window.__apxPitSession && window.__apxPitSession.kind==='race')) && p.pitT <= 0) {
    const bs = PITL.boxes[selectedTeam];
    const inBox = onLane && Math.abs(rr - bs) < PITL.bl * 0.42 && al > PIT_LC + 0.2;
    const v = Math.hypot(p.vx, p.vz);
    if (inBox && v < 1.2 && window.__apxPitSession && window.__apxPitSession.endRequested) { window.__apxPitSession.parked = true; }
    if (inBox && !p.finished && !p.boxDone && v < 3 && !(window.__apxPitSession && window.__apxPitSession.endRequested)) {
      const nose = v610Peak(p) > 0.05;                      // asa batida: troca o bico (mais 2 s)
      p.pitT = nose ? (v610Peak(p)>.65?12:7) : 3; p._pitDuration = p.pitT; p.vx = p.vz = 0; p.drs = false; p.boxDone = true;
      if (nose) radio('Reparos e troca de pneus em andamento.', 'nose', 6);
      audio.beep(520, 0.15, 0.1); audio.pitCrowd();
      openPitOverlay(p.pitT);
      showMechanics(p.x, p.z, p.h);
    }
    if (onLane && !p.inBox && !inBox && Math.abs(rr - bs) < PITL.bl * 1.2 && !p.boxDone && rr < bs) radio('Seu box está logo à frente, do lado das garagens.', 'boxnear', 8);
    if (!inBox) p.boxDone = false;
    p.inBox = inBox;
  }
}

// Estratégia de corrida dos adversários: perfis distintos, escolha de composto e reação ao undercut/overcut.
function aiPitPressure(a) {
  let undercut = false, overcut = false;
  for (const o of racers) {
    if (o === a || o.finished || !Number.isFinite(o._lastPitLap)) continue;
    const lapsSincePit = lapOf(o) - o._lastPitLap;
    if (lapsSincePit < 0 || lapsSincePit > 1) continue;
    let gap = o.dist - a.dist;
    if (gap > L / 2) gap -= L;
    else if (gap < -L / 2) gap += L;
    const closingTime = Math.abs(gap) / Math.max(18, (Math.max(0, o.v) + Math.max(0, a.v)) * 0.5);
    if (closingTime > 4.5) continue;
    if (gap < 0) undercut = true;
    else if (gap > 0) overcut = true;
  }
  return { undercut, overcut };
}
function chooseAIStintCompound(a) {
  if (wet) return rainNow() > 0.72 ? 4 : 3;
  const lapsLeft = Math.max(1, LAPS - lapOf(a));
  const stintLaps = Math.max(1, lapOf(a) - (Number.isFinite(a._stintStartLap) ? a._stintStartLap : 0));
  const currentRate = Math.max(0.01, tyreRate(a.comp));
  const observedWearPerLap = (Number(a.wear) || 0) / stintLaps;
  const fallback = a.strategyMode === 'attack' ? 0.15 : a.strategyMode === 'long' ? 0.11 : 0.13;
  const wearScale = Math.max(0.04, observedWearPerLap > 0.008 ? observedWearPerLap / currentRate : fallback);
  const safeWear = a.strategyMode === 'attack' ? 0.70 : a.strategyMode === 'long' ? 0.57 : 0.64;
  for (const compound of [0, 1, 2]) {
    if (wearScale * tyreRate(compound) * lapsLeft <= safeWear) return compound;
  }
  return 2;
}
function aiPitThreshold(a) {
  const pressure = aiPitPressure(a);
  let threshold = Number.isFinite(a.pitWear) ? a.pitWear : 0.56;
  if (pressure.undercut) threshold -= 0.065;
  else if (pressure.overcut && a.wear < 0.62) threshold += 0.035;
  if (a.scV != null) threshold -= 0.045; // o Safety Car reduz a perda relativa de uma parada
  return clamp(threshold, 0.38, 0.76);
}

// ---------------------------------------------------------------- IA
function stepAI(a, dt) {
  if(QUALI.active&&QUALI.eliminated.has(a.name))return;
  v610TickDamage(a,dt); const mech=v610Effects(a);
  if (a.react > 0) { a.react -= dt; return; }
  if (a.stallT > 0) { a.stallT -= dt; a.v = Math.max(0, a.v - 40 * dt); a.latV = 0; return; }   // rodou e parou
  if (a.pitT > 0) {                      // parado no box
    a.pitT -= dt; a.v = 0; a.latV = 0;
    if (a.pitT <= 0) {
      a.wear = 0; resetDamage(a); a.tyreTemp = 0; a.wantPit = false;
      a.comp = Number.isInteger(a._pitCompChoice) ? a._pitCompChoice : chooseAIStintCompound(a);
      a._pitCompChoice = null; a._stintStartLap = lapOf(a); a._lastPitLap = lapOf(a); a._pitReason = '';
      syncCompoundVisualsForRacer(a);
    }
    return;
  }
  a.moodTimer -= dt;
  if (a.moodTimer <= 0) { a.moodTimer = 2 + Math.random() * 3; a.moodT = 0.975 + Math.random() * 0.04; }
  a.mood += (a.moodT - a.mood) * Math.min(1, dt * 0.8);
  if (a.hitCd > 0) a.hitCd -= dt;
  if (a.errCd > 0) a.errCd -= dt;
  a.slip = slipFor(a);

  const s = a.s, i = a.i, v0 = a.v;
  const bonus = 1 + 0.05 * a.slip + (a.drs ? 0.07 : 0);
  // pneu gasto e chuva reduzem a velocidade de curva (proporcional à raiz da aderência)
  const cornerF = VP[i] < VMAX * 0.98 ? Math.sqrt(gripMul(a)) : 1;
  let vt = Math.min(VP[i] * cornerF * a.skill * a.mood, a.vcap * (1 - 0.03 * a.wear)) * bonus;
  if (wet) vt *= a.wetPaceFactor || 1;
  if (a.finished) vt = Math.min(vt, 26);
  // Freio antecipado: olha 20–35 amostras à frente e reduz vt se tiver curva fechada chegando
  // (simula ponto de frenagem real — a IA desacelera antes da curva, não durante)
  for (let look = 20; look <= 35; look += 5) {
    const fi = (i + look) % N;
    const fvp = VP[fi] * cornerF * a.skill * a.mood * bonus;
    if (fvp < a.v) {
      const ds = look * DS; // distância em metros até a curva
      const brakeDist = (a.v * a.v - fvp * fvp) / (2 * AI_BRAKE * (a.brakeFactor || 1) * 1.05);
      if (brakeDist >= ds * 0.72) { vt = Math.min(vt, fvp + (a.v - fvp) * (ds / (brakeDist + 0.1))); }
    }
  }
  // traçado: rubber-line — entrada ampla, apex dentro, saída larga
  // KS positivo = curva à esquerda: apex no lado ESQUERDO (lat negativo)
  // Olha 15 amostras à frente para o apex e 5 atrás para a posição de entrada
  const ksApex = KS[(i + 15) % N];
  const ksEntry = KS[(i + 5) % N];
  const ksNow = KS[i];
  let latT;
  if (Math.abs(ksApex) > 0.003) {
    // Entrada: vai para o lado de fora (oposto ao apex)
    // Apex: toca o lado de dentro
    // A IA interpola entre essas duas posições conforme o s avança
    const apexSide = -Math.sign(ksApex);           // lado do apex (dentro da curva)
    const entryPos = apexSide * -LATMAX * 0.75;    // entrada = lado de fora
    const apexPos  = apexSide * LATMAX * 0.65;     // apex = lado de dentro
    // Quanto da curva já passou (0=entry, 1=apex)
    const blend = clamp(Math.abs(ksNow) / (Math.abs(ksApex) + 0.001), 0, 1);
    latT = entryPos + (apexPos - entryPos) * blend * 0.9;
  } else {
    // Reta: usa a posição de base da IA + suave ajuste de curvatura próxima
    latT = clamp(KS[(i + 8) % N] * 380, -3.0, 3.0) * 0.7 + a.def.lat * 0.35;
  }

  // erro: na entrada de uma curva forte, às vezes freia tarde e escapa para a grama
  const ahead = (i + 22) % N;
  if (a.err <= 0 && a.errCd <= 0 && !a.finished && !a.pitting && !SC.active && VP[i] > VMAX * 0.9 && VP[ahead] < VMAX * 0.7) {
    a.errCd = 6;
    if (Math.random() < ERR_P[diffIdx] * (wet ? 1.8 : 1) * (a.consistencyFactor || 1)) {
      a.err = 1.8; a.errSide = -Math.sign(KS[ahead]) || 1;
      if (Math.random() < 0.4) addDamage(a, 0.2 + Math.random() * 0.35, Math.random() < 0.5 ? -1 : 1);   // às vezes leva a zebra/placa e quebra a asa
      radio(a.name + ' errou a freada e saiu da pista!', 'err', 8);
    }
  }
  if (a.err > 0) {
    a.err -= dt;
    if (a.err > 1.1) vt = Math.max(vt, a.v);   // segura a velocidade quando devia frear
    latT = a.errSide * (HW + 3.5);
  }

  // Traffic planning shares an immutable-for-this-step snapshot of the grid.
  const decision=planRacecraft(a.racecraft,trafficSnapshot,a.trafficId,L,dt,latT,LATMAX,a.ratings,a.scV!=null||SC.active||a.finished,a.err>0,wet,raceMode==='race');
  let limit=decision.limit;
  if(a.err<=0&&!a.pitting) latT=decision.lat;
  if(decision.mode==='yield')vt*=.95;

  // box: com pneu gasto, entra no pitlane, respeita o limitador e para no box da equipe
  if (!a.wantPit && !a.finished) {
    const pressure = aiPitPressure(a);
    const threshold = aiPitThreshold(a);
    const tyreDue = a.wear > threshold;
    const damageDue = v610Peak(a) > 0.35 && (raceMode!=='race' || lapOf(a) < LAPS);
    const weatherMismatch = wet !== !!TYRE[a.comp].rain && raceTime > (a.wxT = a.wxT || raceTime + 4 + Math.random() * 10);
    const safetyCarWindow = a.scV != null && a.wear > Math.max(0.34, threshold - 0.08);
    if (tyreDue || damageDue || weatherMismatch || safetyCarWindow) {
      a.wantPit = true;
      a._pitReason = weatherMismatch ? 'weather' : damageDue ? 'damage' : safetyCarWindow ? 'safety-car' : pressure.undercut ? 'undercut' : pressure.overcut ? 'overcut' : 'wear';
    }
  }
  if (wet === !!TYRE[a.comp].rain) a.wxT = 0;
  const ar = relS(s);
  if (!a.pitting && a.wantPit && a.err <= 0 && !a.finished && (raceMode!=='race' || lapOf(a) < LAPS || a.wear > 0.58) && ar > PITL.A0 - 90 && ar < PITL.A0 + 2) {
    latT = PIT_SIDE * (HW - 1.2);
    if (ar > PITL.A0 - 6) { a.pitting = true; a.boxDone = false; a._pitCompChoice = chooseAIStintCompound(a); const ot = TEAM_DEF.map((_, k) => k).filter(k => k !== selectedTeam); a.pitBox = ot[ais.indexOf(a) % ot.length]; }
  }
  if (a.pitting) {
    if (!a.boxDone && wet) a._pitCompChoice = chooseAIStintCompound(a);
    vt = Math.min(vt, ar < PITL.Z0 ? PIT_VMAX + Math.sqrt(2 * AI_BRAKE * 0.6 * Math.max(0, PITL.Z0 - ar)) : PIT_VMAX);
    if (!a.boxDone) {
      const ds = PITL.boxes[a.pitBox] - ar;
      if (ds > 0) vt = Math.min(vt, Math.sqrt(2 * 10 * ds) + 0.6);
      if (ds < 1.2) { a.pitT = v610Peak(a) > .65 ? 12 : v610Peak(a) > .05 ? 7 : 3; a.v = 0; a.drs = false; a.boxDone = true; radio(a.name + ' parou no box, pneu ' + TYRE[Number.isInteger(a._pitCompChoice) ? a._pitCompChoice : a.comp].n + '.', 'aipit', 6); return; }
    }
    if (ar > PITL.B0 - 2 || ar < PITL.A0 - 100) a.pitting = false;
  }

  vt=Math.min(vt*Math.sqrt(Math.min(mech.front,mech.rear)),mech.cap);
  if (a.scV != null) limit = Math.min(limit, a.scV);   // safety car: fila, sem ultrapassar
  vt=Math.min(vt,limit); // cap both acceleration and braking branches
  if (!HG.flat && a.v > 2) a.v = Math.max(0, a.v - 9.81 * 0.85 * ((HT[(i + 1) % N] - HT[(i + N - 1) % N]) / (2 * DS)) * dt);   // subida/descida
  if (limit < a.v) a.v = Math.max(limit, a.v - 45 * dt);
  else if (a.v < vt) a.v = Math.min(vt, a.v + ACC * 0.97 * mech.power * Math.max(0, 1 - a.v / (VMAX * bonus)) * dt);
  else a.v = Math.max(vt, a.v - AI_BRAKE * 1.1 * (a.brakeFactor || 1) * dt);
  // Velocidade lateral com inércia real: a IA não vira instantaneamente
  // Quanto mais rápido, mais lento é o ajuste lateral (simula peso/downforce)
  const latErr = latT - a.lat;
  const steerRate = clamp(8.5 - a.v * 0.07, 1.8, 8.5); // vira mais devagar em alta velocidade
  const lv = clamp(latErr * steerRate, -5.5, 5.5) * Math.min(1, Math.max(a.v, 2.5) / 12);   // piso: rodando devagar ainda consegue desviar
  a.latV += (lv - a.latV) * Math.min(1, dt * (3.5 + 2 / Math.max(1, a.v * 0.04)));
  a.lat = clamp(a.lat + a.latV * dt, -HW - 4, HW + 4);
  if (a.pitting) {                       // segue o traçado do pitlane: rampa, faixa rápida, box
    const r2 = relS(a.s), pl2 = pitLaneLat(r2);
    if (pl2 !== null) {
      const want = (!a.boxDone && r2 > PITL.boxes[a.pitBox] - 22) ? PIT_LC + 2.2 : (r2 < PITL.Z0 || r2 > PITL.Z1 ? pl2 : PIT_LC - 2.0);
      const cur = (a._pl != null ? a._pl : a.lat * PIT_SIDE);
      a._pl = cur + (want - cur) * Math.min(1, dt * 2.2);
      a.lat = PIT_SIDE * a._pl; a.latV = 0;
    }
  } else a._pl = null;
  a.grass = Math.abs(a.lat) > HW + KERB && !a.pitting;
  if (a.grass && a.v > 8) a.v = Math.max(8, a.v - 22 * dt);
  if (v0 - a.v > 10 * dt) { a.brakeT = 0.15; a.drs = false; }
  if (!a.finished) {
    a.wear = Math.min(1, a.wear + tyreRate(a.comp) * dt *
      (0.005 * a.v / VMAX + 0.0009 * Math.min(4, a.v * a.v * Math.abs(KS[i]) / 10) + (a.grass ? 0.004 : 0)) * (a.tyreWearFactor || 1));
    a.tyreTemp = clamp((a.tyreTemp || 0) + (0.15 + 0.55 * a.v / VMAX - (a.tyreTemp || 0)) * Math.min(1, 0.07 * dt), 0, 1);
  }
  a.dist += a.v * dt;
  const session=window.__apxPitSession;
  if(QUALI.active) { /* timing is recorded after position/track-limit checks in simulate */ }
  else if(session && session.kind!=='race') {
    const lap=Math.floor(a.dist/L);
    if(a.pitting) a._v66LapStart=null;
    if(lap>a._v66LapIndex){ if(a._v66LapStart!=null && !a.pitting){const lt=clock-a._v66LapStart;a._v66Best=Math.min(a._v66Best??Infinity,lt);}a._v66LapStart=a.pitting?null:clock;a._v66LapIndex=lap; }
  } else if (!a.finished && a.dist >= LAPS * L) { a.finished = true; a.finishTime = clock; a.drs = false; }
}

function separateAIs() {
  for (let m = 0; m < ais.length; m++) for (let n = m + 1; n < ais.length; n++) {
    const a = ais[m], b = ais[n];
    if(QUALI.active&&(QUALI.eliminated.has(a.name)||QUALI.eliminated.has(b.name)))continue;
    let gap = trackGap(a.dist,b.dist,L);
    if (Math.abs(gap) >= 4.8) continue;
    const dl = b.lat - a.lat;
    if (Math.abs(dl) >= 2.0) continue;
    // Rear-end overlap should not eject both cars sideways.
    const push = Math.abs(dl)<1.0 && Math.abs(gap)>1.0 ? 0 : Math.min(.12,(2.0 - Math.abs(dl)) * 0.5) * (dl >= 0 ? 1 : -1);
    b.lat = clamp(b.lat + push, -HW - 0.5, HW + 0.5); a.lat = clamp(a.lat - push, -HW - 0.5, HW + 0.5);
    if (Math.abs(b.lat - a.lat) < 1.9) {
      const rear = gap > 0 ? a : b, front = gap > 0 ? b : a;
      const dv = rear.v - front.v;                         // toque forte por trás quebra a asa de quem bate
      if (dv > 5 && !(rear.hitCd > 0)) { rear.hitCd = 0.5; v610Impact(rear,dv,Math.sin(rear.h),Math.cos(rear.h),1); v610Impact(front,dv*.75,-Math.sin(front.h),-Math.cos(front.h),-1); spawnSparks((a.x + b.x) / 2, 0.4, (a.z + b.z) / 2, 6); }
      rear.v = Math.min(rear.v, front.v * 0.97);
      rear.dist -= Math.min(.35,(4.8 - Math.abs(gap)) * 0.5);
    }
  }
  // Não empurra a IA para fora da trajetória só porque o jogador está mais rápido.
  // A prevenção de contato fica no planejamento de trajetória (stepAI); aqui só
  // separam-se carros de IA entre si. O contato real com o jogador é tratado abaixo.
}

// Colisão jogador x IA: separa os dois, remove a velocidade de aproximação e ambos perdem velocidade
function collidePlayerAI(a) {
  const p = player;
  if(QUALI.active&&(QUALI.eliminated.has(a.name)||QUALI.eliminated.has(p.name)))return;
  const dx0 = p.x - a.x, dz0 = p.z - a.z;
  if (dx0 * dx0 + dz0 * dz0 > 36) return;
  const pfx = Math.sin(p.h), pfz = Math.cos(p.h), afx = Math.sin(a.h), afz = Math.cos(a.h);
  let best = 0, bnx = 0, bnz = 0, contactP=0, contactA=0;
  for (let i = -1; i <= 1; i += 2) for (let j = -1; j <= 1; j += 2) {
    const dx = (p.x + pfx * CO * i) - (a.x + afx * CO * j), dz = (p.z + pfz * CO * i) - (a.z + afz * CO * j);
    const d2 = dx * dx + dz * dz;
    if (d2 < CD * CD) { const d = Math.sqrt(d2) || 0.001, pen = CD - d; if (pen > best) { best = pen; bnx = dx / d; bnz = dz / d; contactP=i; contactA=j; } }
  }
  if (best <= 0) return;

  // Correção de penetração gradual e equilibrada: contato lateral não deve
  // arremessar a IA para fora nem deslocar o jogador de forma abrupta.
  const nearWall = Math.abs(p.lat) > HW - 1.6;
  let aiPush = nearWall ? 0.72 : 0.50;
  const pPush = 1 - aiPush;
  const correction = Math.min(best * 0.72, 0.72);
  p.x += bnx * correction * pPush; p.z += bnz * correction * pPush;
  const ax = -bnx * correction * aiPush, az = -bnz * correction * aiPush;
  a.lat = clamp(a.lat + ax * a.nx + az * a.nz, -HW - 0.5, HW + 0.5);
  a.dist += ax * a.tx + az * a.tz;

  // Velocidade da IA no plano do mundo, para comparar os dois carros na mesma
  // direção de contato (não apenas a velocidade escalar ao longo da pista).
  const avx = a.tx * a.v + a.nx * a.latV, avz = a.tz * a.v + a.nz * a.latV;
  const rv = (p.vx - avx) * bnx + (p.vz - avz) * bnz;
  if (rv < 0) {
    // Restituição baixa (0.12): absorve parte do impacto, preservando a sensação
    // de massa. O impulso é dividido; contato raspando não vira freada brusca.
    const impulse = -rv * 0.56;
    p.vx += bnx * impulse * pPush; p.vz += bnz * impulse * pPush;
    a.v -= impulse * aiPush * (bnx * a.tx + bnz * a.tz);
    a.v = Math.max(0, a.v);
    const impact = -rv;
    if (impact > 5.0 && p.hitCd <= 0) {
      p.hitCd = 0.42; a.hitCd = 0.42;
      v610Impact(p,impact,-bnx,-bnz,contactP);
      v610Impact(a,impact*.85,bnx,bnz,contactA);
      audio.crash(clamp(impact / 22, 0.12, 0.65));
      if (impact > 8) spawnSparks((p.x + a.x) / 2, 0.38, (p.z + a.z) / 2, Math.min(7, Math.round(impact * 0.45)));
    }
  }
}

// ---------------------------------------------------------------- Simulação
function simulate(dt) {
  if(QUALI.active&&QUALI.phase==='break'){tickWeather(dt);return;}
  if(!QUALI.active&&QUALI.phase==='done'&&window.__apxPitSession?.kind==='quali')return;
  if (!started) {
    // Pré-largada: o piloto pode acelerar para encher o motor, mas o carro
    // permanece travado no grid até as luzes se apagarem.
    const launchPad = readGamepad();
    inputGas = clamp(Math.max(launchPad ? launchPad.gas : 0, keys.gas ? 1 : 0), 0, 1);
    inputBrake = clamp(Math.max(launchPad ? launchPad.brake : 0, keys.brake ? 1 : 0), 0, 1);
    // contagem: 5 luzes vermelhas, uma a cada 0,6 s; apagam e a corrida começa
    countT = apxNet.raceStarted ? Math.max(0,3.4+(apxNet.clock.now(Date.now())-apxNet.startAt)/1000) : countT+dt;
    const lit = Math.min(5, Math.floor(countT / 0.6) + 1);
    if (countT < 3.4) {
      if (lit !== lightsShown) {
        lightsShown = lit;
        const el = $('lights'); el.className = '';
        for (let i = 0; i < 5; i++) { el.children[i].className = i < lit ? 'on' : ''; gantryLights[i].material = i < lit ? matLightOn : matLightOff; }
        audio.beep(440, 0.14, 0.14);
      }
    } else {
      started = true; lightsHideT = 1.2; secStart = raceTime;
      radio(wet ? 'Pista molhada. Freie mais cedo e cuidado na zebra.' : 'Luzes apagadas! Vamos.'); audio.cheer(0.55);
      $('lights').className = 'go';
      for (const m of gantryLights) m.material = matLightGo;
      audio.beep(880, 0.5, 0.16);
    }
    return;
  }
  if (lightsHideT > 0) { lightsHideT -= dt; if (lightsHideT <= 0) { $('lights').className = 'hidden'; for (const m of gantryLights) m.material = matLightOff; } }

  const fin = state === ST.FINISHED;
  clock = apxNet.raceStarted ? Math.max(0,(apxNet.clock.now(Date.now())-apxNet.startAt)/1000) : clock+dt;
  if (!fin) tickWeather(dt);
  if (!player.finished) raceTime = clock;
  const steps = 2, h = 1 / 120; // fixed outer tick = 1/60
  for (let n = 0; n < steps; n++) {
    const p = player;
    p.slip = slipFor(p);
    if(QUALI.active&&QUALI.eliminated.has(p.name)){inputGas=inputBrake=0;}
    else if (p.finished && !(window.__apxPitSession && window.__apxPitSession.kind==='race')) { inputGas = 0; inputBrake = p.vf > 1 ? 1 : 0; stepPlayer(h, 0, inputBrake, 0, false, false); } // após a bandeirada o carro só freia
    else if (p.pitT > 0) { inputGas = inputBrake = 0; stepPlayer(h, 0, 0, 0, false, false); p.vx = p.vz = 0; }
    else {
      // Leitura por eixo: gamepad só assume o eixo enquanto ele estiver sendo usado.
      // Assim, um controle conectado em repouso não bloqueia teclado ou toque.
      const gp = readGamepad();
      const rawDir = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
      const gpSteering = gp && Math.abs(gp.steer) > 0.015;
      steerTarget = gpSteering ? gp.steer : rawDir;
      if (gpSteering) steerSmooth = steerTarget;
      else steerSmooth = moveSteerToward(steerSmooth, steerTarget, h);
      steerInput = steerSmooth;
      // The solver already limits yaw by speed and grip. Do not cap steering twice.
      let stIn = clamp(steerSmooth, -1, 1);
      const manualSteer = stIn;
      let gasIn = Math.max(gp ? gp.gas : 0, keys.gas ? 1 : 0);
      let brkIn = Math.max(gp ? gp.brake : 0, keys.brake ? 1 : 0);
      if (steerAssist > 0) {                            // assistência: segue o traçado ideal; "Forte" também freia
        const v = Math.hypot(p.vx, p.vz);
        if (v > 3) {
          // perseguição pura: giro necessário para chegar ao ponto do traçado, convertido pelo próprio modelo do carro
          const la = 6 + v * 0.38, d = p.dist + la, li = RL.lat[Math.floor(mod(d, L) / DS) % N];
          sampleTrack(d, T);
          let err = Math.atan2(T.x + T.nx * li - p.x, T.z + T.nz * li - p.z) - p.h;
          while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
          const gr = (G0 + G1 * v) * gripMul(p) * pressureGrip(SETUP) * aeroAtSpeed(SETUP,v).front;
          const rMx = Math.min(v / RMIN, 0.97 * gr / Math.max(v, 1));
          let u = clamp((2 * v * Math.sin(err) / la) / rMx, -1, 1);
          u = inverseSteeringCurve(u,v);
          stIn = Math.abs(manualSteer) > 0.04 ? clamp(manualSteer * 0.6 + u * 0.4, -1, 1) : u;
          if (steerAssist === 2) {
            for (let dd = 5; dd < 220; dd += 10) { const va = RL.vaAt(p.dist + dd); if (v * v - va * va > 2 * BRAKE * 0.72 * dd) { brkIn = true; gasIn = false; break; } }
          }
        }
      }
      // Os sistemas auxiliares (freios, luzes, áudio e HUD) leem a mesma entrada efetiva.
      inputGas = clamp(Number(gasIn) || 0, 0, 1);
      inputBrake = clamp(Number(brkIn) || 0, 0, 1);
      stepPlayer(h, inputGas, inputBrake, stIn, keys.hb, keys.ers || wheelSt.boost);
    }
    drsStep(p, Math.hypot(p.vx, p.vz));
    snapshotTraffic(QUALI.active?racers.filter(r=>!QUALI.eliminated.has(r.name)):racers,trafficSnapshot);
    for (const a of ais) stepAI(a, h);
    separateAIs();
    for (const a of ais) { if(QUALI.active&&QUALI.eliminated.has(a.name))continue; placeAI(a); raceControlUpdateRacer(a, !a.pitting && raceControlCarFullyOutside(a, a.i), h, false); if(QUALI.active)qualiAIProgress(a); drsStep(a, a.v); if (a.drsZone && a.drsElig && !a.finished) a.drs = true; }
    for (const a of ais) collidePlayerAI(a);
  }
  for (const a of ais) if (a.brakeT > 0) a.brakeT -= dt;
  if (state === ST.PLAYING && !apxNet.raceStarted) { checkSafetyCarTrigger(dt); stepSC(dt); }   // safety car no passo da física

  // tempo de passagem do líder por trecho (diferenças da torre)
  let lead = -Infinity; for (const r of racers) if (r.dist > lead) lead = r.dist;
  const lb = bucket(lead); while (filled < lb) passT[++filled] = clock;

  // aviso sonoro quando o DRS fica disponível
  const avail = player.drsZone && player.drsElig && !player.drs;
  if (avail && !drsWasAvail && !fin) { audio.beep(990, 0.08, 0.07); radio('DRS disponível.', 'drs', 6); }
  drsWasAvail = avail;

  const pl = player;
  if (pl.pitT > 0) {
    pl.pitT -= dt; pl.vx = pl.vz = pl.vf = pl.vl = 0;
    updatePitOverlay(pl.pitT, pl._pitDuration || 3);
    // move mecânicos com o carro (câmera de pit pode girar)
    if (mechActive) showMechanics(pl.x, pl.z, pl.h);
    if (pl.pitT <= 0) {
      // Restore visual visibility before the authoritative damage/compound reset.
      pitServiceVisual.clear(true);
      resetDamage(pl);
      pl.comp = pitNextComp;
      pl._lastPitLap = pl.lap;
      pl.wear = 0; tireWear4.fill(0); pl.tyreTemp = 0.35; tireTemp4.fill(65); pl.w55 = pl.w80 = false;
      pl._pitDuration = 0;
      hudCache.tyrePct = ''; hudCache.ersPct = '';
      // Atualiza imediatamente as faixas do modelo 3D, não só o indicador do HUD.
      syncCompoundVisualsForRacer(pl);
      closePitOverlay();
      hideMechanics();
      radio('Pneus ' + TYRE[pl.comp].n + 's, frios. Aqueça devagar!');
      audio.beep(880, 0.2, 0.12);
    }
  }
  if (!fin) {
    const worstWear = getWorstTireWear4();
    const wornNames = ['dianteiro esquerdo', 'dianteiro direito', 'traseiro esquerdo', 'traseiro direito'];
    const worstIndex = tireWear4.indexOf(worstWear);
    if (worstWear > 0.55 && !pl.w55) { pl.w55 = true; radio('Atenção: pneu ' + wornNames[Math.max(0, worstIndex)] + ' com desgaste elevado. Considere o box.'); }
    if (worstWear > 0.8 && !pl.w80) { pl.w80 = true; radio('Box, box! ' + wornNames[Math.max(0, worstIndex)] + ' no limite.'); }
    for (const a of ais) {
      let g = pl.s - a.s; if (g < 0) g += L;
      if (a.dist - pl.dist > L - 60 && g < 45) radio('Bandeira azul: deixe ' + a.name + ' passar.', 'blue', 12);
    }
    if (clock > 3 && !QUALI.active && raceMode==='race') {
      const pos = standings().indexOf(pl) + 1;
      if (pos < lastPos) radio('Boa! Ganhou posição, você é P' + pos + '.', 'pos', 4);
      else if (pos > lastPos) radio('Perdeu posição. Agora P' + pos + '.', 'pos', 4);
      lastPos = pos;
    }
  }

  const p = player;
  if (!fin && p.v < -4 && p.vf > 4) { wrongT += dt; if (wrongT > 1.2 && msgT <= 0) showMsg('CONTRAMÃO', 0.6); } else wrongT = 0;
}

// ---------------------------------------------------------------- HUD, torre, painel e minimapa
const hudCache = { tyre: '', tyreC: '', comp: '', pos: '', lap: '', time: '', best: '', spd: '', gear: '', rpm: '', ers: '', drs: '', slip: '', ersOn: '', tower: '', delta: '', ersPct: '', tyrePct: '', sec: '', secCls: '' };
function setText(id, key, v) { if (hudCache[key] !== v) { hudCache[key] = v; const el = $(id); if (el) el.textContent = v; } }
function setClass(id, key, v) { if (hudCache[key] !== v) { hudCache[key] = v; const el = $(id); if (el) el.className = v; } }
function setBar(id, key, f) { const v = f.toFixed(2); if (hudCache[key] !== v) { hudCache[key] = v; const el = $(id); if (el && el.firstElementChild) el.firstElementChild.style.transform = 'scaleX(' + v + ')'; } }

// Gauge circular tipo F1 26
const ersCtx = $('ersCanvas') ? $('ersCanvas').getContext('2d') : null;
const tyreCtx = $('tyreCanvas') ? $('tyreCanvas').getContext('2d') : null;
function drawGauge(ctx, pct, color, glowColor, size) {
  if (!ctx) return;
  const cx = size / 2, cy = size / 2, r = size * 0.38;
  const startA = Math.PI * 0.75, endA = Math.PI * 2.25;
  const filled = startA + (endA - startA) * pct;
  ctx.clearRect(0, 0, size, size);
  // fundo do arco
  ctx.beginPath(); ctx.arc(cx, cy, r, startA, endA);
  ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = size * 0.1; ctx.lineCap = 'round'; ctx.stroke();
  // arco preenchido
  if (pct > 0.01) {
    ctx.beginPath(); ctx.arc(cx, cy, r, startA, filled);
    ctx.strokeStyle = color; ctx.lineWidth = size * 0.1; ctx.lineCap = 'round';
    if (glowColor) { ctx.shadowBlur = 10; ctx.shadowColor = glowColor; }
    ctx.stroke(); ctx.shadowBlur = 0;
  }
}
function tyreColor(wear) {
  if (wear < 0.4) return { stroke: '#1fdd5a', glow: '#1fdd5a' };
  if (wear < 0.7) return { stroke: '#ffd23a', glow: '#ffd23a' };
  return { stroke: '#ff3b30', glow: '#ff4040' };
}
function gearInfo() {
  const p = player, sp = Math.abs(p.vf);
  if (!started) return { g: 'N', fr: inputGas > 0.05 ? 0.08 + inputGas * 0.92 : 0.1 };
  if (p.vf < -0.5) return { g: 'R', fr: clamp(sp / REV_MAX, 0.05, 1) };
  if (sp < 0.5) return { g: 'N', fr: 0.08 };
  const gear = clamp(Number(p.gear) || 1, 1, 8);
  const lower = gear === 1 ? 0 : GEARBOX.maxSpeed[gear - 2];
  const upper = GEARBOX.maxSpeed[gear - 1];
  return { g: String(gear), fr: clamp((sp / VMAX - lower) / Math.max(upper - lower, 0.01), 0.05, 1) };
}
function updateHUD() {
  const st = standings(), pos = player.finished ? finalPos : st.indexOf(player) + 1;
  setText('hPos', 'pos', pos + 'º');
  setText('hLap', 'lap', QUALI.active?qName():window.__apxPitSession?.kind==='practice'?String(player.lap):clamp(player.lap, 1, LAPS) + '/' + LAPS);
  setText('hTime', 'time', fmtTime(QUALI.active?(QUALI.laps.get(player.name)?.start!=null?clock-QUALI.laps.get(player.name).start:Infinity):raceTime));
  setText('hBest', 'best', fmtTime(bestLap));

  // ── Delta vs melhor volta ──
  const deltaEl = $('hDelta');
  if (deltaEl) {
    const ql=QUALI.active?QUALI.laps.get(player.name):null;
    const lapElapsed=QUALI.active?(ql?.start!=null&&!ql.invalid?clock-ql.start:0):raceTime-lapStart;
    const fraction=QUALI.active?(ql?.start!=null?(player.dist-ql.dist)/L:0):player.s/L;
    if (Number.isFinite(bestLap)&&bestLap>0&&lapElapsed>0&&fraction>.05&&fraction<1.05) {
      const projected = lapElapsed / Math.max(fraction, 0.01);
      const d = projected - bestLap;
      const sign = d < 0 ? '-' : '+';
      const ad = Math.abs(d);
      const ds = sign + (ad < 60 ? ad.toFixed(2) : fmtTime(ad));
      if (hudCache.delta !== ds) { hudCache.delta = ds; deltaEl.textContent = ds; }
      const cl = Math.abs(d) < 0.05 ? 'val same' : d < 0 ? 'val faster' : 'val slower';
      if (deltaEl.className !== cl) deltaEl.className = cl;
    } else {
      if (hudCache.delta !== '—') { hudCache.delta = '—'; deltaEl.textContent = '—'; deltaEl.className = 'val same'; }
    }
  }

  const gi = gearInfo();

  // ── Centro: gear, speed, RPM LEDs ──
  setText('gear', 'gear', gi.g);
  setText('gearMode', 'gearMode', 'AUTO');
  const spd = String(Math.round(Math.hypot(player.vx, player.vz) * 3.6));
  setText('spdBig', 'spd', spd);

  // RPM LEDs (10 divs #rl0–#rl9)
  const ledN = Math.round(gi.fr * 10);
  if (hudCache.rpm !== String(ledN)) {
    hudCache.rpm = String(ledN);
    for (let i = 0; i < 10; i++) {
      const led = $('rl' + i);
      if (!led) continue;
      let col = 'transparent';
      if (i < ledN) {
        if (i < 3) col = '#1fdd5a';        // verde
        else if (i < 7) col = '#ffd23a';   // amarelo
        else if (i < 9) col = '#ff3b30';   // vermelho
        else col = '#27b6ff';              // azul (redline)
      }
      led.style.background = col;
      led.style.boxShadow = i < ledN ? '0 0 4px ' + col : 'none';
    }
  }

  // DRS / Slip tags
  setClass('tDRS', 'drs', 'tag' + (player.drs ? ' open' : player.drsZone && player.drsElig ? ' avail' : ''));
  setClass('tSlip', 'slip', 'tag' + (player.slip > 0.12 ? ' on' : ''));

  // ── Gauge ERS (canvas circular) ──
  const ersPct = Math.round(player.ers * 100);
  const ersKey = ersPct + (player.boost ? 'B' : '');
  if (hudCache.ersPct !== ersKey) {
    hudCache.ersPct = ersKey;
    setText('ersPct', 'ersPctTxt', ersPct + '%');
    // cor: verde quando boost ativo, vermelho pulsante abaixo de 20%, azul normal
    const ersColor = ersPct < 20
      ? (Math.sin(Date.now() * 0.008) > 0 ? '#ff3b30' : '#ff8800')
      : player.boost ? '#27ff9a' : '#27b6ff';
    drawGauge(ersCtx, player.ers, ersColor, ersColor, 80);
  }
  // Badge BOOST
  const badgeEl = $('ersBadge');
  if (badgeEl) {
    const bc = player.boost ? 'on' : '';
    if (badgeEl.className !== bc) badgeEl.className = bc;
  }

  // ── Gauge Pneu (canvas circular) ──
  const wearPct = Math.round((1 - player.wear) * 100);
  const tempKey = wearPct + '|' + Math.round(player.tyreTemp * 10);
  if (hudCache.tyrePct !== tempKey) {
    hudCache.tyrePct = tempKey;
    setText('tyrePct', 'tyrePctTxt', wearPct + '%');
    let tc;
    if (player.tyreTemp < 0.5) {
      // frio: azul intenso
      const cold = player.tyreTemp / 0.5;
      tc = { stroke: `hsl(${200 + cold * 40},100%,${55 + cold * 10}%)`, glow: '#27b6ff' };
    } else {
      tc = tyreColor(player.wear);
    }
    drawGauge(tyreCtx, 1 - player.wear, tc.stroke, tc.glow, 80);
    // Label composto grande
    const compEl = $('tyreCompBig');
    if (compEl) {
      const t = TYRE[player.comp];
      compEl.textContent = t.l;
      compEl.style.color = t.col;
    }
  }

  // ── Setor: último tempo completado com cor ──
  const secEl = $('hSec'), cSecEl = $('cSec');
  if (secEl) {
    const sv = lastSecTime > 0 ? fmtTime(lastSecTime) : '—';
    const sc = lastSecTime > 0 ? lastSecClass : 'sec-none';
    if (hudCache.sec !== sv) { hudCache.sec = sv; secEl.textContent = sv; }
    if (hudCache.secCls !== sc) {
      hudCache.secCls = sc;
      secEl.className = 'val ' + sc;
      if (cSecEl) cSecEl.className = 'cell ' + (sc === 'sec-fast' ? 'sec-fast' : sc === 'sec-pb' ? 'sec-pb' : '');
    }
  }

  // LEDs do volante 3D
  const car = player.car;
  if (car.wheel && car.wheel.visible) {
    const n = Math.round(gi.fr * 10);
    if (n !== car.ledN) { car.ledN = n; for (let i = 0; i < 10; i++) car.leds[i].material = i >= n ? MAT.ledOff : i < 4 ? MAT.ledG : i < 8 ? MAT.ledR : MAT.ledB; }
    if (car.screenCtx && player.pitT<=0 && camMode>=1) { const nw=performance.now(),light=lightCockpit(performanceProfile.settings(perfAuto,v612Tier),perfAuto); if(nw-(car.screenT||0)>=lcdInterval(camMode,light)){car.screenT=nw;drawApexScreen(car);} }
  }
}
function renderTower() {
  const st = standings();
  const rows = [];
  st.forEach((r, k) => {
    let g;
    const session=window.__apxPitSession;
    if(QUALI.active){const time=QUALI.sess[r.name];g=QUALI.eliminated.has(r.name)?'ELIM':Number.isFinite(time)?fmtTime(time):r.inBox||r.pitting?'BOX':'--';}
    else if (session && session.kind!=='race') {
      const time=r===player?bestLap:r._v66Best;
      g=r.inBox||r.pitting||r.pitT>0?'BOX':Number.isFinite(time)?fmtTime(time):'--';
    } else if (r.finished) g = 'FIM';
    else if (r.pitT > 0) g = 'BOX';
    else if (k === 0) g = 'V' + clamp(lapOf(r), 1, LAPS) + '/' + LAPS;
    else { const b = bucket(r.dist); g = b <= filled ? '+' + Math.max(0, clock - passT[b]).toFixed(1) : '--'; }
    rows.push({position:k+1,me:r===player,color:r.color,name:r.name,compound:TYRE[r.comp].l,compoundColor:TYRE[r.comp].col,gap:g});
  });
  const kind=window.__apxPitSession?.kind;
  towerView.update(rows,kind==='race'||!kind?'race':kind==='quali'?'quali':kind==='practice'?'practice':'other');
}
const towerView=createTower($('tower'));
let lastClass = '';
function renderClass() {
  const st = standings();
  let h = '';
  st.forEach((r, k) => {
    const t = r.finished ? (k === 0 ? fmtTime(raceResultTime(r)) : '+' + (raceResultTime(r) - raceResultTime(st[0])).toFixed(3)) : 'em pista';
    h += '<tr class="' + (r === player ? 'me' : '') + '"><td class="p">' + (k + 1) + 'º</td><td><span class="dot" style="background:' + r.color + '"></span>' +
      r.name + '</td><td class="t">' + t + '</td></tr>';
  });
  if (h !== lastClass) { lastClass = h; $('fClass').innerHTML = h; }
}
const mapCv = $('map'), mapCtx = mapCv.getContext('2d');
const mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = 150;
let mapSc = 1, mapOx = 0, mapOz = 0;
{
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, PX[i]); x1 = Math.max(x1, PX[i]); z0 = Math.min(z0, PZ[i]); z1 = Math.max(z1, PZ[i]); }
  mapSc = 126 / Math.max(x1 - x0, z1 - z0);
  mapOx = 75 - (x0 + x1) / 2 * mapSc; mapOz = 75 - (z0 + z1) / 2 * mapSc;
  const c = mapBase.getContext('2d');
  if (c) {
    c.lineJoin = 'round'; c.beginPath();
    for (let i = 0; i <= N; i += 2) { const k = i % N, x = PX[k] * mapSc + mapOx, y = PZ[k] * mapSc + mapOz; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.closePath();
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 5; c.stroke();
    c.strokeStyle = '#2b2e35'; c.lineWidth = 3; c.stroke();
    // zonas de DRS em verde
    c.strokeStyle = '#1fdd5a'; c.lineWidth = 3;
    for (const z of DRS_ZONES) {
      c.beginPath();
      for (let d = 0; d <= z.len; d += DS) { sampleTrack(z.start + d, T); const x = T.x * mapSc + mapOx, y = T.z * mapSc + mapOz; if (d) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
    }
    c.fillStyle = '#fff'; c.fillRect(PX[0] * mapSc + mapOx - 1, PZ[0] * mapSc + mapOz - 5, 2, 10);
    let tIdx = 0; try { tIdx = selectedTeam; } catch (e) {}   // o minimapa é desenhado antes das equipes existirem
    sampleTrack(PITL.boxes[tIdx], T);
    c.fillStyle = '#ffd21a'; c.fillRect((T.x + T.nx * PIT_SIDE * PIT_LC) * mapSc + mapOx - 2.5, (T.z + T.nz * PIT_SIDE * PIT_LC) * mapSc + mapOz - 2.5, 5, 5);
  }
}
let v611MapLast=-Infinity;
function drawMap() {
  if (!mapCtx || document.body.classList.contains('apxV16Off-map') || document.body.classList.contains('hudoff-map')) return;
  const now=performance.now();if(now-v611MapLast<83)return;v611MapLast=now;
  if(mapCv.offsetWidth===0)return;
  mapCtx.clearRect(0, 0, 150, 150); mapCtx.drawImage(mapBase, 0, 0);
  const mapRacers=apxNet.raceStarted&&networkOpponent?.online&&networkOpponent.hasSnapshot?[...racers,networkOpponent]:racers;
  for (let i = mapRacers.length - 1; i >= 0; i--) {
    const r = mapRacers[i];
    mapCtx.beginPath(); mapCtx.arc(r.x * mapSc + mapOx, r.z * mapSc + mapOz, i === 0 ? 4.5 : 3.5, 0, 6.2832);
    mapCtx.fillStyle = r.color; mapCtx.fill();
    if (i === 0) { mapCtx.strokeStyle = '#fff'; mapCtx.lineWidth = 1.5; mapCtx.stroke(); }
  }
}

// ---------------------------------------------------------------- Apex Rush V36: freios, temperatura e transferência de carga visual
// O aquecimento visual usa a temperatura simulada do jogador e um modelo térmico
// independente para a IA. Não modifica frenagem, ABS, aderência ou desaceleração.
function stepBrakeDiscHeat(current, r, front, brake, speed, dt) {
  if (r === player && Number.isFinite(brakeTemp)) {
    // O jogador usa a temperatura real já calculada pelo sistema de freio (°C).
    const baseTarget = clamp((brakeTemp - 220) / 620, 0, 1);
    const axleFactor = front ? 1.06 : 0.93;
    const target = clamp(baseTarget * axleFactor, 0, 1);
    return clamp(current + (target - current) * (1 - Math.exp(-Math.max(0, dt) * 3.2)), 0, 1);
  }
  // A IA não possui telemetria térmica global; cada disco acumula calor ao frear
  // e dissipa mais rapidamente com o fluxo de ar em alta velocidade.
  const speedFactor = clamp(Math.abs(speed) / 55, 0, 1.15);
  const axleFactor = front ? 1.12 : 0.88;
  const pressure = clamp((Number(brake) || 0) * axleFactor, 0, 1.15);
  const heatIn = pressure * Math.pow(speedFactor, 1.25) * 0.34;
  const cooling = 0.075 + speedFactor * 0.16;
  return clamp(current + (heatIn - cooling * current) * Math.max(0, dt), 0, 1);
}
function applyBrakeDiscGlow(disc, heat) {
  if (!disc || !disc.material) return;
  const glow = Math.pow(clamp(Number(heat) || 0, 0, 1), 1.38) * 0.95;
  const materials = Array.isArray(disc.material) ? disc.material : [disc.material];
  for (const mat of materials) {
    if (!mat || !mat.emissive) continue;
    mat.emissive.setRGB(0.88 * glow, 0.22 * glow, 0.035 * glow);
    mat.emissiveIntensity = glow * 1.15;
  }
}
function updateFallbackBrakeDiscs(car, r, dt, brake) {
  if (!car.brakeDiscs || !car.brakeDiscs.length) return;
  const speed = Math.abs(r.vf !== undefined ? r.vf : (r.v || 0));
  for (const d of car.brakeDiscs) {
    d.heat = stepBrakeDiscHeat(d.heat || 0, r, d.front, brake, speed, dt);
    applyBrakeDiscGlow(d.mesh, d.heat);
  }
}

// ---------------------------------------------------------------- Apex Rush V10: animação mecânica puramente visual
// As referências são reconstruídas por nome em cada instância clonada; nenhum
// destes valores é lido pela física, pelo controle de aderência ou pela IA.
const _v10WorldPos = new THREE.Vector3();
const _v10WorldScale = new THREE.Vector3();
const _v10AxisY = new THREE.Vector3(0, 1, 0);
const _v10RodDir = new THREE.Vector3();
let _v10AnimAxis = null;
const _v10SteerQ = new THREE.Quaternion();
const _v10RodMid = new THREE.Vector3();
function getV10Rig(car) {
  const model = car.glbModel;
  if (!model) return null;
  if (car._v10Rig && car._v10Rig.model === model) return car._v10Rig;
  const pack = model.getObjectByName('ApexRush_V9_AeroMechanicalPack');
  const points = pack && pack.userData && Array.isArray(pack.userData.v10WheelPoints) ? pack.userData.v10WheelPoints : [];
  const wheels = points.map(point => {
    const node = model.getObjectByName(point.name);
    const body = pack && pack.getObjectByName('V10_DamperBody_' + point.label);
    const piston = pack && pack.getObjectByName('V10_DamperPiston_' + point.label);
    const upperWishbone = pack && pack.getObjectByName('V9_Suspension_UpperWishbone_' + point.label);
    const lowerWishbone = pack && pack.getObjectByName('V9_Suspension_LowerWishbone_' + point.label);
    const tieRod = pack && pack.getObjectByName('V9_Steering_TieRod_' + point.label);
    const compoundMarker = node && node.getObjectByName('V34_TyreCompoundMarker_' + point.label);
    // Cada carro precisa de seu próprio material: jogador e IA podem usar compostos diferentes.
    if (compoundMarker && compoundMarker.material && compoundMarker.material.clone) {
      compoundMarker.material = compoundMarker.material.clone();
    }
    const disc = node && node.getObjectByName('V9_Brake_Disc');
    if (disc && disc.material && disc.material.clone && !disc.userData.v10BrakeMaterial) {
      disc.material = disc.material.clone(); disc.userData.v10BrakeMaterial = true;
    }
    const tyreParts = [];
    // V16: rodas importadas nunca recebem deformação de escala no grupo/eixo inteiro.
    // Todos os meshes da roda ficam fora do frustum culling para evitar sumiços intermitentes
    // quando os pivôs giram/esterçam e os bounds originais do GLB deixam de representar a roda.
    if (node) {
      node.frustumCulled = false;
      node.traverse(o => {
        if (!o.isMesh || !o.geometry) return;
        o.frustumCulled = false;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        if (/disc|spoke|rim|caliper|actuator|wishbone|piston|damper|axle|hub/i.test(o.name || '')) return;
        // V5.2: não comprimir malhas GLB por escala. Modelos importados variam o eixo local,
        // e a heurística por material escuro podia selecionar partes do aro/pneu incorretamente.
        // Mantemos culling desligado, rotação da roda e suspensão; deformação continua só no carro procedural.
      });
    }
    return { point, node, body, piston, upperWishbone, lowerWishbone, tieRod, compoundMarker, compoundIndex: -1, markerWear: -1, disc, tyreParts, offset: 0, velocity: 0, brakeHeat: 0, upper: new THREE.Vector3(), lower: new THREE.Vector3(), mid: new THREE.Vector3(), split: new THREE.Vector3(), upperInner: new THREE.Vector3(...point.upperInner), lowerInner: new THREE.Vector3(...point.lowerInner), upperOuter: new THREE.Vector3(), lowerOuter: new THREE.Vector3(), tieInner: new THREE.Vector3(...point.tieInner), tieOuter: new THREE.Vector3() };
  });
  const rig = {
    model, pack, wheels,
    rearFlap: model.getObjectByName('V9_RearWing_UpperFlap'),
    frontFlaps: [model.getObjectByName('V9_FrontWing_FlapA'), model.getObjectByName('V9_FrontWing_FlapB')].filter(Boolean),
    actuatorL: model.getObjectByName('V10_DRS_Actuator_L'),
    actuatorR: model.getObjectByName('V10_DRS_Actuator_R'),
    rainLight: model.getObjectByName('V9_RearRainLight'),
    steeringWheel: model.getObjectByName('ApexRush_V10_SteeringWheel'),
    drsBlend: 0, rearBaseX: 0, frontBaseX: [], rearBasePosition: null, frontBaseY: [], vibeParts: [],
  };
  if (rig.rearFlap) { rig.rearBaseX = rig.rearFlap.rotation.x; rig.rearBasePosition = rig.rearFlap.position.clone(); }
  rig.frontBaseX = rig.frontFlaps.map(f => f.rotation.x);
  rig.frontBaseY = rig.frontFlaps.map(f => f.position.y);
  if (pack) pack.traverse(o => {
    if (!o.isMesh) return;
    const n = o.name || '';
    if (/V9_FrontWing_Endplate|V9_RearWing_Endplate|V9_EngineSharkFin|V9_Sidepod_CoolingLouvre|V10_DRS_Actuator/.test(n)) {
      rig.vibeParts.push({ node: o, position: o.position.clone(), rotation: o.rotation.clone(), phase: rig.vibeParts.length * 1.71 });
    }
  });
  car._v10Rig = rig;
  return rig;
}
function placeV10Rod(mesh, a, b) {
  if (!mesh) return;
  _v10RodDir.copy(b).sub(a);
  const len = Math.max(0.025, _v10RodDir.length());
  _v10RodMid.copy(a).add(b).multiplyScalar(0.5);
  mesh.position.copy(_v10RodMid);
  mesh.quaternion.setFromUnitVectors(_v10AxisY, _v10RodDir.normalize());
  mesh.scale.set(1, len, 1);
}
function updateV10MechanicalRide(car, r, dt, throttle, brake, steer, centerH, slope, lateralG) {
  const rig = getV10Rig(car);
  if (!rig || !rig.wheels.length) return;
  const h = r.h || 0, ch = Math.cos(h), sh = Math.sin(h);
  const modelScale = rig.model.getWorldScale(_v10WorldScale);
  const scaleY = Math.max(0.001, modelScale.y);
  const simDt = Math.min(Math.max(dt, 0), 1 / 30);
  const steps = Math.max(1, Math.ceil(simDt / (1 / 120)));
  const step = simDt / steps;
  const rideSetup=r===player?suspensionCalibration(SETUP):NEUTRAL_SUSPENSION;
  for (const w of rig.wheels) {
    const p = w.point;
    // Faixa lateral acompanha o composto selecionado e perde intensidade conforme o pneu gasta.
    if (w.compoundMarker && w.compoundMarker.material) {
      const compoundIndex = clamp(Math.round(Number(r.comp) || 0), 0, TYRE.length - 1);
      const wear = clamp(Number(r.wear) || 0, 0, 1);
      if (w.compoundIndex !== compoundIndex) {
        w.compoundIndex = compoundIndex;
        w.compoundMarker.material.color.set(TYRE[compoundIndex].col);
      }
      if (Math.abs(w.markerWear - wear) > 0.015) {
        w.markerWear = wear;
        w.compoundMarker.material.opacity = 0.92 - wear * 0.58;
      }
    }
    let wx, wz, localForward;
    if (w.node) {
      w.node.getWorldPosition(_v10WorldPos);
      wx = _v10WorldPos.x; wz = _v10WorldPos.z;
      localForward = (wx - r.x) * sh + (wz - r.z) * ch;
    } else {
      const px = p.x * modelScale.x, pz = p.z * modelScale.z;
      wx = r.x + ch * px + sh * pz;
      wz = r.z - sh * px + ch * pz;
      localForward = p.z * modelScale.z;
    }
    const residual = groundH(wx, wz) - (centerH + slope * localForward);
    const kerbSide = Math.sign(r.lat || 0);
    const onKerb = !!r.kerb && kerbSide !== 0 && Math.sign(p.x) === kerbSide;
    const kerbBump = onKerb ? Math.sin(clock * 30 + (p.front ? 0 : 1.1)) * 0.018 : 0;
    const pitchLoad = p.front ? (brake * 0.022 - throttle * 0.009) : (-brake * 0.010 + throttle * 0.005);
    const rollLoad = -lateralG * Math.sign(p.x) * 0.008;
    const ride=suspensionVisual(rideSetup,p.front,true);
    const target = clamp(residual + kerbBump - pitchLoad*ride.pitch + rollLoad*ride.roll, -0.075, 0.075);
    for (let n = 0; n < steps; n++) {
      w.velocity += (target - w.offset) * 62 * ride.spring * step;
      w.velocity *= Math.exp(-20 * suspensionVisual(rideSetup,p.front,target>w.offset).damping * step);
      w.offset = clamp(w.offset + w.velocity * step, -0.09, 0.09);
    }
    const localOffset = w.offset / scaleY;
    if (w.node) w.node.position.y = p.y + localOffset;
    // O amortecedor comprime/estende junto com o deslocamento da roda.
    const upper = w.upper.set(p.x - p.side * 0.19, p.y + 0.25, p.z + (p.front ? -0.12 : 0.12));
    const lower = w.lower.set(p.x - p.side * 0.095, p.y + localOffset - 0.045, p.z);
    const mid = w.mid.copy(upper).add(lower).multiplyScalar(0.5);
    const split = w.split.copy(upper).lerp(lower, 0.63);
    placeV10Rod(w.body, mid, upper);
    placeV10Rod(w.piston, lower, split);
    // Os braços triangulares acompanham o deslocamento vertical da manga de eixo;
    // os pontos internos permanecem presos ao chassi. O tirante dianteiro também esterça.
    const upperOuter = w.upperOuter.copy(p.upperOuter); upperOuter.y += localOffset;
    const lowerOuter = w.lowerOuter.copy(p.lowerOuter); lowerOuter.y += localOffset;
    placeV10Rod(w.upperWishbone, w.upperInner, upperOuter);
    placeV10Rod(w.lowerWishbone, w.lowerInner, lowerOuter);
    if (w.tieRod) {
      const tieOuter = w.tieOuter.copy(p.tieOuter); tieOuter.y += localOffset;
      const steerAngle = Number(car._v10SteerVisual) || 0;
      tieOuter.z += Math.sin(steerAngle) * 0.045;
      placeV10Rod(w.tieRod, w.tieInner, tieOuter);
    }
    // Temperatura sustentada por disco: eixo dianteiro aquece um pouco mais;
    // ao aliviar o freio, o brilho diminui gradualmente em vez de apagar de imediato.
    const discSpeed = Math.abs(r.vf !== undefined ? r.vf : (r.v || 0));
    w.brakeHeat = stepBrakeDiscHeat(w.brakeHeat || 0, r, !!p.front, brake, discSpeed, dt);
    applyBrakeDiscGlow(w.disc, w.brakeHeat);
  }
  // V38: flexão do pneu distribuída por roda. O lado externo recebe mais carga
  // em curva; frenagem carrega a dianteira e tração carrega a traseira. Apenas
  // meshes de borracha são deformados: aro, disco, pivô, contato e aderência ficam intactos.
  const visualSpeed = Math.abs(r.vf !== undefined ? r.vf : (r.v || 0));
  const speedLoad = clamp(visualSpeed / Math.max(1, VMAX), 0, 1);
  const slipLoad = clamp(Math.abs(r.vl || 0) / 14, 0, 1);
  const lateralLoad = clamp(Math.abs(lateralG) / 2.4, 0, 1);
  rig.wheels.forEach(w => {
    if (!w.tyreParts || !w.tyreParts.length) return;
    const p = w.point;
    const isOuter = lateralLoad > 0.035 && Math.sign(p.x) === Math.sign(lateralG);
    const outerLoad = isOuter ? lateralLoad : 0;
    const kerbLoad = !!r.kerb && Math.sign(r.lat || 0) === Math.sign(p.x) ? 1 : 0;
    const brakeLoad = p.front ? clamp(brake, 0, 1) : clamp(brake * 0.28, 0, 1);
    const driveLoad = p.front ? clamp(throttle * 0.10, 0, 1) : clamp(throttle * 0.25, 0, 1);
    const suspensionLoad = clamp(Math.max(0, -w.offset) * 3.5, 0, 0.35);
    const wheelLoad = clamp(0.20 + outerLoad * 0.42 + brakeLoad * 0.20 + driveLoad * 0.10 + suspensionLoad + kerbLoad * 0.10, 0, 1);
    // Achatamento radial no contato e leve flexão lateral da carcaça, mais evidente
    // no pneu externo. Valores limitados para manter o volume e a leitura do aro.
    const radial = clamp(0.0010 + speedLoad * 0.0010 + wheelLoad * 0.0052 + slipLoad * 0.0010 + kerbLoad * 0.0013, 0, 0.0105);
    const sidewall = clamp(outerLoad * 0.013 + slipLoad * 0.003 + kerbLoad * 0.002, 0, 0.018);
    for (const part of w.tyreParts) {
      if (!part.mesh || part.mesh === w.node) continue;
      part.mesh.frustumCulled = false;
      part.mesh.scale.set(part.baseScale.x * (1 + sidewall), part.baseScale.y * (1 - radial), part.baseScale.z * (1 - radial));
    }
  });
  car._v11Motion = { speed: visualSpeed, speedLoad, lateralG, brake: brake || 0, throttle: throttle || 0, steer: steer || 0, slipLoad, kerb: !!r.kerb };

  if (rig.rainLight) {
    rig.rainLight.visible = !!wet;
    if (wet && rig.rainLight.material && rig.rainLight.material.color) {
      const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(clock * 9));
      rig.rainLight.material.color.setRGB(pulse, 0.035 * pulse, 0.025 * pulse);
    }
  }
}

// ---------------------------------------------------------------- Visual por frame
function animateCar(car, dt, speed, moving, flapOpen) {
  // V11.1 FIX: variável de carga aerodinâmica no escopo correto.
  // Sem isso, o GLB ativa um ReferenceError a cada frame e interrompe o render.
  const speedLoad = clamp(Math.abs(Number(speed) || 0) / Math.max(1, VMAX), 0, 1);
  if (moving) car.spinA += speed * dt / 0.34;
  for (const spin of car.spins || []) spin.rotation.x = car.spinA;

  const steerTarget = clamp(Number(car.steerA) || 0, -1, 1) * 0.34;
  const steerBlend = 1 - Math.exp(-Math.max(0, dt) * 16);
  if (!Number.isFinite(car._v10SteerVisual)) car._v10SteerVisual = 0;
  car._v10SteerVisual += (steerTarget - car._v10SteerVisual) * steerBlend;

  const rig = getV10Rig(car);
  if (rig) {
    for (const w of rig.wheels) {
      if (!w.node) continue;
      if (w.node.userData && w.node.userData.v10Axle) {
        const axis = w.node.userData.axis || [1, 0, 0];
        w.node.quaternion.setFromAxisAngle((_v10AnimAxis || (_v10AnimAxis = new THREE.Vector3())).fromArray(axis), car.spinA);
        if (w.point.front) w.node.quaternion.premultiply(_v10SteerQ.setFromAxisAngle(_upV, car._v10SteerVisual));
      } else {
        w.node.rotation.x = car.spinA;
        w.node.rotation.y = w.point.front ? car._v10SteerVisual : 0;
      }
    }
    if (rig.steeringWheel) rig.steeringWheel.rotation.z = -car._v10SteerVisual * 1.18;

    // DRS: abre e fecha com amortecimento visual, obedecendo ao estado calculado pelo jogo.
    rig.drsBlend += ((flapOpen ? 1 : 0) - rig.drsBlend) * (1 - Math.exp(-dt * 8));
    const aeroLoad = speedLoad * speedLoad;
    const motion = car._v11Motion || {};
    const phase = clock * (24 + speedLoad * 22);
    const aeroFlutter = moving ? Math.sin(phase) * (0.00035 + speedLoad * 0.00115 + (motion.kerb ? 0.0018 : 0)) : 0;
    if (rig.rearFlap) {
      rig.rearFlap.rotation.x = rig.rearBaseX - rig.drsBlend * 0.48 + aeroLoad * 0.010 + aeroFlutter * 1.8;
      if (rig.rearBasePosition) rig.rearFlap.position.y = rig.rearBasePosition.y - aeroLoad * 0.0035 + aeroFlutter;
    }
    rig.frontFlaps.forEach((flap, i) => {
      flap.rotation.x = rig.frontBaseX[i] + aeroLoad * 0.021 + Math.abs(car._v10SteerVisual) * 0.012 + aeroFlutter * 1.2;
      flap.position.y = rig.frontBaseY[i] - aeroLoad * 0.004 + aeroFlutter * 0.65;
    });
    if (rig.actuatorL) rig.actuatorL.rotation.x = -rig.drsBlend * 0.38 + aeroFlutter * 0.35;
    if (rig.actuatorR) rig.actuatorR.rotation.x = -rig.drsBlend * 0.38 - aeroFlutter * 0.35;
    // Vibração microscópica de endplates, shark-fin, grelhas e atuadores: resposta visual ao fluxo.
    for (const part of rig.vibeParts) {
      const amp = moving ? (0.00025 + speedLoad * 0.0008 + (motion.kerb ? 0.0015 : 0)) : 0;
      const wave = Math.sin(phase + part.phase) * amp;
      part.node.position.y = part.position.y + wave;
      part.node.rotation.z = part.rotation.z + wave * 0.8;
    }
  }

  // V11: assentamento aerodinâmico e microvibração da carroceria, exclusivamente visuais.
  const motion = car._v11Motion || {};
  const v11SpeedLoad = clamp(Math.abs(speed) / Math.max(1, VMAX), 0, 1);
  const v11Aero = v11SpeedLoad * v11SpeedLoad;
  const visualBody = car.glbModel || car.shell;
  if (visualBody) {
    // updateCarRide recalcula a pose a partir da base a cada frame. A animação
    // aerodinâmica usa essa pose como entrada, sem somar deslocamentos antigos.
    const rideBase = car._rideBody === visualBody && car._rideBase ? car._rideBase : null;
    const rideY = visualBody.position.y;
    const phase = clock * (19 + v11SpeedLoad * 27);
    const active = moving ? 1 : 0;
    const bump = motion.kerb ? 1 : 0;
    const micro = active * (0.00012 + v11SpeedLoad * 0.00035 + bump * 0.00055);
    const aeroSettle = car._apxModularWheels ? v11Aero * 0.0012 : v11Aero * 0.003;
    if (rideBase) {
      visualBody.position.set(
        rideBase.x + Math.sin(phase * 0.73) * micro,
        rideY - aeroSettle + Math.sin(phase) * micro * 0.45,
        rideBase.z
      );
    }
    // Rotação de pitch/roll já vem da suspensão. Só adiciona vibração microscópica,
    // sem acumular ângulo ao longo dos frames.
    const rx = visualBody.rotation.x, ry = visualBody.rotation.y, rz = visualBody.rotation.z;
    visualBody.rotation.set(rx + Math.sin(phase * 0.91) * micro * 0.08, ry, rz + Math.sin(phase * 0.83 + 1.7) * micro * 0.08);
  }

  // A articulação do F1 2026 é aplicada depois da transição do DRS, abaixo.

  // Mantém compatibilidade com qualquer modelo legado que ainda exponha f1axle.
  if (car.glbModel) {
    const m = car.glbModel;
    if (!m.f1Axles) { m.f1Axles = []; m.traverse(o => { if (o.name === 'f1axle') m.f1Axles.push(o); }); }
    for (const ax of m.f1Axles) if (ax.userData.axis) {
      ax.quaternion.setFromAxisAngle((_v10AnimAxis || (_v10AnimAxis = new THREE.Vector3())).fromArray(ax.userData.axis), car.spinA);
      if (ax.userData.front) ax.quaternion.premultiply(_v10SteerQ.setFromAxisAngle(_upV, car._v10SteerVisual));
    }
  }
  const tgt = flapOpen ? 1 : 0;
  if (!Number.isFinite(car.flapA)) car.flapA = 0;
  car.flapA += clamp(tgt - car.flapA, -dt * 5.5, dt * 5.5);
  if (car.flap && !car._apxModularWheels) {
    car.flap.rotation.x = (Number(car.flapBaseX) || 0) - car.flapA;
  }
  if (car._apxModularWheels && car._apxModularParts) {
    const motionState = car._v11Motion || {};
    const phase = clock * (23 + speedLoad * 17);
    const flex = moving ? Math.sin(phase) * (0.0006 + speedLoad * 0.0014 + (motionState.kerb ? 0.0035 : 0)) : 0;
    applyApexModularAeroPose(car, flex);
  }
}

function updateCarRide(car, r, dt, throttle, brake, steer) {
  const rideSetup=r===player?suspensionCalibration(SETUP):NEUTRAL_SUSPENSION;
  const h = r.h || 0, ch = Math.cos(h), sh = Math.sin(h);
  const centerH = groundH(r.x, r.z), slope = slopeAt(r.x, r.z, h);
  const speed = Math.abs(r.vf !== undefined ? r.vf : (r.v || 0));
  // Resposta visual do conjunto: filtra a entrada do freio para o mergulho da carroceria
  // acontecer de forma progressiva. Não altera inputBrake, forças ou desaceleração.
  const brakeRawVisual = clamp(Number(brake) || 0, 0, 1);
  if (!Number.isFinite(car._v15BrakeVisual)) car._v15BrakeVisual = brakeRawVisual;
  const brakeVisualBlend = 1 - Math.exp(-Math.max(0, dt) * 13);
  car._v15BrakeVisual += (brakeRawVisual - car._v15BrakeVisual) * brakeVisualBlend;
  const brakeVisual = clamp(car._v15BrakeVisual, 0, 1);
  // V36: a transferência visual responde também à desaceleração medida entre frames,
  // não apenas à posição do pedal. Continua isolada da física e dos pneus.
  const previousRideSpeed = Number.isFinite(car._rideLastSpeed) ? car._rideLastSpeed : speed;
  const longitudinalDecelG = dt > 1e-4 ? clamp((previousRideSpeed - speed) / (dt * 9.81), 0, 1.8) : 0;
  car._rideLastSpeed = speed;
  const decelTransfer = clamp(longitudinalDecelG / 1.8, 0, 1);
  const brakeTransferVisual = clamp(brakeVisual * 0.72 + decelTransfer * 0.28, 0, 1);
  const yawRate = Number(r.yawR) || 0;
  const curvature = Number.isFinite(r.i) ? (KS[r.i] || 0) : 0;
  const lateralG = clamp(yawRate ? yawRate * (r.vf || r.v || 0) / 9.81 : speed * speed * curvature / 9.81, -2.4, 2.4);
  let leftY = 0, rightY = 0, frontY = 0, rearY = 0, wheelCount = 0;
  // Suspensão visual com mola/amortecedor: cada roda acompanha o relevo,
  // transfere carga na frenagem/curva e não salta instantaneamente entre alturas.
  for (let i = 0; i < (car.wheelSuspension || []).length; i++) {
    const w = car.wheelSuspension[i];
    const wx = r.x + ch * w.x + sh * w.z;
    const wz = r.z - sh * w.x + ch * w.z;
    const residual = groundH(wx, wz) - (centerH + slope * w.z);
    // Só as rodas do lado que toca a zebra recebem o impacto visual.
    const kerbSide = Math.sign(r.lat || 0);
    const wheelOnKerb = !!r.kerb && kerbSide !== 0 && Math.sign(w.x) === kerbSide;
    const kerbBump = wheelOnKerb ? Math.sin(clock * 30 + (w.front ? 0 : 1.1)) * 0.018 : 0;
    // Transferência correta: freando, a dianteira comprime e a traseira estende;
    // acelerando, a dianteira estende e a traseira comprime. O deslocamento é relativo
    // ao chassi: nunca deve levantar o carro inteiro.
    const pitchLoad = w.front
      ? (brakeTransferVisual * 0.018 - clamp(Number(throttle) || 0, 0, 1) * 0.010)
      : (-brakeTransferVisual * 0.008 + clamp(Number(throttle) || 0, 0, 1) * 0.006);
    const rollLoad = -lateralG * Math.sign(w.x) * 0.008;
    const baseY = Number.isFinite(w.baseY) ? w.baseY : 0.345;
    const ride=suspensionVisual(rideSetup,w.front,true);
    const targetY = clamp(baseY + residual + kerbBump + pitchLoad*ride.pitch + rollLoad*ride.roll, baseY - 0.075, baseY + 0.075);
    const springK = 52*ride.spring;
    // Subpassos mantêm a mola estável quando há queda momentânea de FPS.
    const rideDt = Math.min(Math.max(dt, 0), 1 / 30);
    const rideSteps = Math.max(1, Math.ceil(rideDt / (1 / 120)));
    const rideStep = rideDt / rideSteps;
    for (let rs = 0; rs < rideSteps; rs++) {
      w.velocityY = (w.velocityY || 0) + (targetY - w.currentY) * springK * rideStep;
      w.velocityY *= Math.exp(-13.5 * suspensionVisual(rideSetup,w.front,targetY>w.currentY).damping * rideStep);
      w.currentY = clamp(w.currentY + w.velocityY * rideStep, baseY - 0.08, baseY + 0.08);
    }
    w.pivot.position.y = w.currentY;
    // Flexão visual do pneu procedural: carga maior no lado externo da curva,
    // na dianteira ao frear e na traseira ao acelerar. Só a borracha é escalada.
    if (w.tireMesh && w.baseTireScale) {
      const lateralLoad = clamp(Math.abs(lateralG) / 2.4, 0, 1);
      const outerLoad = lateralLoad > 0.035 && Math.sign(w.x) === Math.sign(lateralG) ? lateralLoad : 0;
      const brakeLoad = w.front ? brakeTransferVisual : brakeTransferVisual * 0.28;
      const driveLoad = w.front ? (throttle || 0) * 0.10 : (throttle || 0) * 0.25;
      const kerbLoad = wheelOnKerb ? 1 : 0;
      const load = clamp(0.22 + outerLoad * 0.42 + brakeLoad * 0.20 + driveLoad * 0.10 + kerbLoad * 0.10, 0, 1);
      const slipLoad = clamp(Math.abs(r.vl || 0) / 14, 0, 1);
      const radialFlex = clamp(0.0010 + load * 0.0052 + slipLoad * 0.0010 + kerbLoad * 0.0013, 0, 0.0105);
      const sidewallFlex = clamp(outerLoad * 0.013 + slipLoad * 0.003 + kerbLoad * 0.002, 0, 0.018);
      w.tireMesh.scale.set(w.baseTireScale.x * (1 + sidewallFlex), w.baseTireScale.y * (1 - radialFlex), w.baseTireScale.z * (1 - radialFlex));
    }
    if (w.x < 0) leftY += w.currentY; else rightY += w.currentY;
    if (w.front) frontY += w.currentY; else rearY += w.currentY;
    wheelCount++;
  }
  const body = car.glbModel || car.shell;
  if (body) {
    // Preserve the imported model's original placement (some GLBs are lifted from their local origin).
    if (car._rideBody !== body) {
      car._rideBody = body;
      car._rideBase = { x: body.position.x, y: body.position.y, z: body.position.z, rx: body.rotation.x, ry: body.rotation.y, rz: body.rotation.z };
    }
    const base = car._rideBase;
    body.rotation.y = base.ry; // impede acumular o microbalanço visual entre frames
    const leftAvg = leftY / Math.max(1, wheelCount / 2), rightAvg = rightY / Math.max(1, wheelCount / 2);
    const frontAvg = frontY / Math.max(1, wheelCount / 2), rearAvg = rearY / Math.max(1, wheelCount / 2);
    const heaveRaw = wheelCount ? ((leftAvg + rightAvg) * 0.5) - (Number.isFinite(car._rideBaseWheelY) ? car._rideBaseWheelY : 0.345) : 0;
    // No carro GLB, a altura do monocoque é ancorada ao chassi; o curso acontece
    // nas rodas/suspensão. Evita o efeito de carroceria inteira subindo ao acelerar.
    const heave = car._apxModularWheels ? 0 : heaveRaw;
    const suspensionRoll = clamp((rightAvg - leftAvg) * 0.42, -0.025, 0.025);
    const suspensionPitch = clamp((rearAvg - frontAvg) * 0.40, -0.035, 0.035);
    const kerbPulse = r.kerb ? Math.sin(clock * 30) * 0.003 : 0;
    // O piso do GLB tem apenas ~5 cm de altura livre; inclinar todo o modelo
    // em 2–3 graus fazia as extremidades atravessarem a pista.
    const pitchLimit = car._apxModularWheels ? 0.012 : 0.045;
    const rollLimit = car._apxModularWheels ? 0.012 : 0.045;
    body.rotation.x = base.rx + clamp((brakeTransferVisual * 0.022 - (throttle || 0) * 0.010) * (1-.175*(rideSetup.frontSpring+rideSetup.rearSpring)) - suspensionPitch * 0.22, -Math.min(0.035, pitchLimit), pitchLimit);
    body.rotation.z = base.rz + clamp(-lateralG * 0.012 * (1-.15*(rideSetup.frontBar+rideSetup.rearBar)) + suspensionRoll, -rollLimit, rollLimit);
    body.position.set(base.x, base.y + heave + kerbPulse, base.z);

    // As peças de suspensão do GLB acompanham a média real de curso de cada eixo.
    const modularParts = car._apxModularParts;
    if (modularParts) {
      if (modularParts.frontSuspension) {
        const q = modularParts.frontSuspension;
        q.node.position.y = q.position.y + ((frontAvg - car._rideBaseFrontWheelY) * 0.62) / q.scaleY;
      }
      if (modularParts.rearSuspension) {
        const q = modularParts.rearSuspension;
        q.node.position.y = q.position.y + ((rearAvg - car._rideBaseRearWheelY) * 0.62) / q.scaleY;
      }
    }
    car._v11Motion = {
      speed, speedLoad: clamp(speed / Math.max(1, VMAX), 0, 1),
      lateralG, brake: brakeVisual, throttle: clamp(Number(throttle) || 0, 0, 1),
      steer: Number(steer) || 0, kerb: !!r.kerb,
      frontTravel: frontAvg - (car._rideBaseFrontWheelY || frontAvg),
      rearTravel: rearAvg - (car._rideBaseRearWheelY || rearAvg)
    };
  }
  // LOD visual de suspensão: a física segue em passo completo; só peças mecânicas distantes atualizam menos vezes.
  const detailDistance = Math.hypot((Number(r.x) || 0) - player.x, (Number(r.z) || 0) - player.z);
  const detailEvery = r === player || r === networkOpponent || detailDistance < 70 ? 1 : detailDistance < 145 ? 2 : 4;
  car._v10DetailTick = ((car._v10DetailTick || 0) + 1) % detailEvery;
  if (car._v10DetailTick === 0) updateV10MechanicalRide(car, r, dt, throttle || 0, brake || 0, steer || 0, centerH, slope, lateralG);
  if (!car.glbModel || car._apxModularWheels) updateFallbackBrakeDiscs(car, r, dt, brake || 0);
  if (car.contactShadow) {
    car.contactShadow.material.opacity = clamp(0.19 - speed * 0.00075 - Math.abs(lateralG) * 0.012, 0.09, 0.19);
    car.contactShadow.scale.set(1.18 + speed * 0.0015, 1, 2.25 + speed * 0.002);
  }
}
function v612CarLOD(car,distance2,near){const model=car.glbModel;if(!model?.userData.apxModularF1)return;
  if(car._v612LODModel!==model){car._v612LODModel=model;car._v612LODM=[];car._v612LODLevel=null;
    model.traverse(o=>{if(/^(cascade_hanger_|flap_pivot_|flap_servo_fairing|cooling_louvres_|snorkel_splitter|centerlock_|brake_caliper_|brake_disc_|mirror_stay_)/.test(o.name||''))car._v612LODM.push({o,visible:o.visible,shadow:o.castShadow});});}
  const far=car._v612LODLevel?distance2>(near*.85)**2:distance2>near*near;
  if(far===car._v612LODLevel)return;car._v612LODLevel=far;
  for(const e of car._v612LODM){e.o.visible=!far&&e.visible;e.o.castShadow=!far&&e.shadow;}
}
let v611HudLast=-Infinity;
let distanceBatches=null, distanceMaterials=new Map();
async function initDistanceBatches(){if(!distanceBatches&&f26Template?.userData.apxModularF1){
 distanceBatches=await buildBatchedCar(THREE,f26Template,undefined,lowEndIntegrated ? .095 : .065);
 try{await buildFarCarLOD(THREE,distanceBatches);}catch(e){console.warn('[Apex Rush] LOD distante simplificado indisponível',e);}
}}
function distantModel(car,team){if(!distanceBatches?.length)return null;const key=team?.code||'default';let mats=distanceMaterials.get(key);if(!mats){mats=distanceBatches.map(({source})=>{const m=source.clone(),n=m.name||'';if('clearcoat' in m)m.clearcoat=0;m.normalMap=null;if(team){if(/corsa|vermilion/i.test(n))m.color.setHex(team.primary);else if(/solar red/i.test(n))m.color.setHex(team.accent);else if(/oxblood/i.test(n))m.color.setHex(team.primary).multiplyScalar(.42);}return m;});distanceMaterials.set(key,mats);}const g=new THREE.Group();g.name='Apex_DistanceBatch';distanceBatches.forEach((b,i)=>{const mesh=new THREE.Mesh(b.geometry,mats[i]);mesh.castShadow=false;g.add(mesh);});g.visible=false;car.group.add(g);return g;}
function setDistantRepresentation(r,d2){const car=r.car;if(!car.glbModel?.userData.apxModularF1||!distanceBatches?.length)return false;const profile=performanceProfile.settings(perfAuto,v612Tier),threshold=distanceThreshold(perfAuto,v612Tier,profile.integrated);const far=state!==ST.TITLE&&v610Peak(r)<.25&&d2>(car._distanceActive?threshold*.8:threshold)**2;
 if(far&&!car._distanceModel){car._distanceModel=distantModel(car,TEAM_DEF[r.teamIndex]);car._distanceTeam=TEAM_DEF[r.teamIndex]?.code;}
 const active=far&&!!car._distanceModel;car._distanceActive=active;car.glbModel.visible=!active;if(car._distanceModel){
  const level=active&&Number.isFinite(distanceBatches.farTriangles)&&farCarActive(d2,farCarDistance(profile,perfAuto,v612Tier),car._distanceModel.userData.farLOD);
  if(car._distanceModel.userData.farLOD!==level){car._distanceModel.children.forEach((mesh,i)=>{const b=distanceBatches[i];mesh.geometry=level?(b.farGeometry||b.geometry):b.geometry;});car._distanceModel.userData.farLOD=level;}
  car._distanceModel.visible=active;
 }return active;
}

function updateVisuals(dt) {
  const p = player, live = state === ST.PLAYING || state === ST.FINISHED, moving = live && started;
  p.hy = groundH(p.x, p.z);
  p.car.group.position.set(p.x, p.hy, p.z); p.car.group.rotation.order = 'YXZ'; p.car.group.rotation.y = p.h; p.car.group.rotation.x = -Math.atan(slopeAt(p.x, p.z, p.h)); p.car.steerA = p.steer || 0;
  updateCarRide(p.car, p, dt, inputGas, inputBrake, p.steer);
  stepBrakeLockFx(p, dt, Number(p._brakeFiltered) || inputBrake, Math.abs(p.vf || 0));
  animateCar(p.car, dt, p.vf, moving, p.drs);
  for (const pv of p.car.pivots) pv.rotation.y = (p.car._v10SteerVisual || 0) * (0.42 / 0.34);
  v610VisualDamage(p.car,p);
  groundCarTyres(p.car,p,groundH,p.offroad?0:.02);
  updateApexModularSuspensionLinks(p.car);
  if(p.pitT>0&&mechActive)pitServiceVisual.update(p.car,p,p.pitT,p._pitDuration||3);
  setBrakeLight(p.car, (inputBrake > 0.1 && p.vf > 1) || keys.hb || (p.finished && p.vf > 1));
  for (const a of ais) {
    a.car.group.position.set(a.x, groundH(a.x, a.z), a.z); a.car.group.rotation.order = 'YXZ'; a.car.group.rotation.y = a.h; a.car.group.rotation.x = -Math.atan(slopeAt(a.x, a.z, a.h));
    const st = clamp(KS[a.i] * 8, -0.35, 0.35);
    a.car.steerA = st;
    const distance2=(a.x-p.x)**2+(a.z-p.z)**2;
    if(setDistantRepresentation(a,distance2))continue;
    const nearLimit=perfAuto?[85,75,60,45][v612Tier]:85;
    const interval=distance2>180*180?.12:distance2>nearLimit*nearLimit?.06:0;
    v612CarLOD(a.car,distance2,nearLimit);
    a.car._v611VisualDt=(a.car._v611VisualDt||0)+dt;
    const damage=v610Peak(a),damageChanged=a.car._v611DamageSeen!==damage;
    if(interval&&a.car._v611VisualDt<interval&&!damageChanged)continue;
    const visualDt=Math.min(.15,a.car._v611VisualDt);a.car._v611VisualDt=0;a.car._v611DamageSeen=damage;
    updateCarRide(a.car, a, visualDt, a.brakeT > 0 ? 0 : 1, a.brakeT > 0 ? 1 : 0, st);
    animateCar(a.car, visualDt, a.v, moving, a.drs);
    for (const pv of a.car.pivots) pv.rotation.y = (a.car._v10SteerVisual || 0) * (0.42 / 0.34);
    v610VisualDamage(a.car,a);
    if(distance2<nearLimit*nearLimit)groundCarTyres(a.car,a,groundH,a.grass?0:.02);
    updateApexModularSuspensionLinks(a.car);
    setBrakeLight(a.car, a.brakeT > 0);
  }
  // O carro remoto é desenhado com interpolação de rede, sem alterar a física local.
  if (networkOpponent && networkOpponent.online && networkOpponent.hasSnapshot && networkOpponent.car) {
    const n = networkOpponent, c = n.car;
    c.group.visible = true;
    c.group.position.set(n.renderX, groundH(n.renderX, n.renderZ), n.renderZ);
    c.group.rotation.order = 'YXZ'; c.group.rotation.y = n.renderH;
    c.group.rotation.x = -Math.atan(slopeAt(n.renderX, n.renderZ, n.renderH));
    c.steerA = clamp(Number(n.steer) || 0, -1, 1) * 0.35;
    updateCarRide(c, n, dt, n.throttle || 0, n.brake || 0, c.steerA);
    animateCar(c, dt, n.speed || 0, moving, !!n.drs);
    for (const pv of c.pivots) pv.rotation.y = (c._v10SteerVisual || 0) * (0.42 / 0.34);
    updateApexModularSuspensionLinks(c);
    setBrakeLight(c, !!n.brake || !!n.hb);
  } else if (networkOpponent && networkOpponent.car) {
    networkOpponent.car.group.visible = false;
  }

  // fumaça de pneu no drift/freio de mão e poeira fora da pista
  if (moving) {
    const sp = Math.hypot(p.vx, p.vz);
    const drift = Math.abs(p.vl) > 3.5 || (keys.hb && sp > 8 && !p.finished);
    if (sp > 8 && (drift || p.offroad)) {
      smokeAcc += dt * 32;
      const fx = Math.sin(p.h), fz = Math.cos(p.h);
      while (smokeAcc >= 1) {
        smokeAcc -= 1;
        const side = Math.random() < 0.5 ? -0.88 : 0.88;
        spawnSmoke(p.x + fz * side - fx * 1.45, p.z - fx * side - fz * 1.45, p.offroad ? 0x9c8a6a : 0xdedede, p.vx, p.vz);
      }
    } else smokeAcc = 0;
    // Marcas de borracha quando o pneu desliza ou trava em alta velocidade (somente no asfalto).
    const skidLoad = Math.abs(p.vl) > 2.6 || (inputBrake > 0.78 && sp > 28 && Math.abs(p.steer) > 0.08) || (keys.hb && sp > 16);
    if (!p.offroad && !wet && sp > 18 && skidLoad) {
      skidAcc += sp * dt;
      while (skidAcc >= 2.0) { skidAcc -= 2.0; spawnSkidSegment(p, -1); spawnSkidSegment(p, 1); }
    } else skidAcc = Math.max(0, skidAcc - dt * 2.5);
    // Pequenas faíscas sob o assoalho ao atacar zebras em velocidade alta.
    p._kerbSparkCd = Math.max(0, (p._kerbSparkCd || 0) - dt);
    if (p.kerb && sp > 42 && p._kerbSparkCd <= 0) {
      const side = (p.lat || 0) >= 0 ? 1 : -1, lx = Math.cos(p.h), lz = -Math.sin(p.h);
      spawnSparks(p.x - Math.sin(p.h) * 0.35 + lx * side * 0.48, 0.09, p.z - Math.cos(p.h) * 0.35 + lz * side * 0.48, 2 + Math.floor(Math.random() * 2));
      p._kerbSparkCd = 0.16;
    }
    const fx2 = Math.sin(p.h), fz2 = Math.cos(p.h);
    if (wet && sp > 30 && Math.random() < dt * 11) {
      const lx2 = Math.cos(p.h), lz2 = -Math.sin(p.h);
      for (const side of [-1, 1]) spawnSmoke(p.x - fx2 * 1.45 + lx2 * side * 0.88, p.z - fz2 * 1.45 + lz2 * side * 0.88, 0xc8ccd2, p.vx, p.vz);
    }
    for (const a of ais) {
      if (wet && a.v > 30 && Math.random() < dt * 7) {
        const alx = Math.cos(a.h), alz = -Math.sin(a.h);
        for (const side of [-1, 1]) spawnSmoke(a.x - a.tx * 1.45 + alx * side * 0.88, a.z - a.tz * 1.45 + alz * side * 0.88, 0xc8ccd2, a.tx * a.v, a.tz * a.v);
      }
      if (a.grass && a.v > 8 && Math.random() < dt * 25) spawnSmoke(a.x - a.tx * 1.4, a.z - a.tz * 1.4, 0x9c8a6a, a.tx * a.v, a.tz * a.v);
    }
  }
  if (live) {updateParticles(dt);v610UpdateFragments(dt);}
  if (weather.rain>.015 && state !== ST.PAUSED) updateRain(dt, camera.position.x, camera.position.z, live ? p.vx : 0, live ? p.vz : 0);

  // câmeras
  const showWheel = state !== ST.TITLE && state !== ST.FINISHED && camMode >= 1;
  if (!p.car.cockpitHalo) p.car.cockpitHalo = makeCockpitHalo(p.car.group);
  p.car.cockpitHalo.visible = showWheel && camMode === 2 && cockpitCfg().halo;   // carro com halo próprio não ganha o segundo
  updateHaloFade(p.car, showWheel && camMode === 2 && !cockpitCfg().halo);   // só na cockpit
  if (wheelRigObj) { const ck = cockpitCfg(); wheelRigObj.pivot.position.set(ck.wheel[0], ck.wheel[1], ck.wheel[2]); wheelRigObj.pivot.scale.setScalar(ck.ws); }
  p.car.helmet.visible = !showWheel && !((CAR_MODEL === 'f1' && f1Gltf) || (CAR_MODEL === 'f26' && f26Gltf));   // o F1 já traz o piloto sentado
  { const dr = p.car.glbModel && p.car.glbModel.getObjectByName('seatedDriver'); if (dr) dr.visible = !(showWheel&&camMode===2); }   // na cockpit a câmera fica no lugar da cabeça
  if (p.car.wheel) { p.car.wheel.visible = showWheel; p.car.wheel.rotation.z = -p.steer * 1.3; if(showWheel&&p.car.wheel===wheelRigObj?.pivot)wheelRigObj.arms.update(p.car.wheel.rotation.z); }
  const cockpitView = state !== ST.TITLE && state !== ST.FINISHED && camMode === 2;
  if (document.body.classList.contains('cockpit') !== cockpitView) document.body.classList.toggle('cockpit', cockpitView);
  // O modo anterior não pode deixar seu zoom ou offset no próximo quadro.
  const cameraView = (state === ST.TITLE || state === ST.FINISHED) ? 'menu' : p.pitT > 0 ? 'pit' : camMode;
  const cameraChanged = cameraView !== apxLastCameraView;
  if (cameraChanged) {
    apxLastCameraView = cameraView;
    if (cameraView !== 'menu' && camera.view && camera.view.enabled) camera.clearViewOffset();
    if (window._look) { window._look.yaw = 0; window._look.pitch = 0; window._look.drag = null; }
  }
  const near = cameraView === 2 ? 0.04 : 0.15;
  if (camera.near !== near) { camera.near = near; camera.updateProjectionMatrix(); }
  let fov = 62;
  if (state === ST.TITLE || state === ST.FINISHED) {
    fov = apexCamera(dt, p);            // câmeras dos menus Apex Rush
    matComp.uniforms.blurAmt.value = 0;
  } else if (p.pitT > 0) {
    // Câmera de pit: visão lateral estática do muro do box
    const pk = Math.round(mod(PITL.boxes[selectedTeam], L) / L * N) % N, pitNX = NX[pk], pitNZ = NZ[pk];
    camera.position.set(p.x - pitNZ * 7 - pitNX * PIT_SIDE * 3, 2.4 + (p.hy || 0), p.z + pitNX * 7 - pitNZ * PIT_SIDE * 3);   // de dentro da garagem, olhando o carro
    camera.lookAt(p.x, 0.6 + (p.hy || 0), p.z);
    fov = 55;
    matComp.uniforms.blurAmt.value = 0;
  } else {
    const k = clamp(Math.abs(p.vf) / VMAX, 0, 1.1);
    const fx = Math.sin(p.h), fz = Math.cos(p.h);
    if (state !== ST.PAUSED) camYaw += angDiff(p.h, camYaw) * (1 - Math.exp(-7 * dt));
    if (camMode === 0) {
      const dist = 7.6 + 2.4 * k, hgt = 3.0 + 0.5 * k, sx = Math.sin(camYaw), sz = Math.cos(camYaw);
      const cx = p.x - sx * dist, cz = p.z - sz * dist, hy = p.hy || 0;
      camera.position.set(cx, hgt + Math.max(hy, groundH(cx, cz)), cz);
      camera.lookAt(p.x + sx * 6, 1.0 + hy, p.z + sz * 6);
      const targetFov = 62 + 13 * clamp(Math.abs(p.vf) / VMAX, 0, 1);
      camera.fov = cameraChanged ? targetFov : camera.fov + (targetFov - camera.fov) * Math.min(1, dt * 5);
      camera.updateProjectionMatrix();
      fov = camera.fov;
    } else if (camMode === 1) {
      // T-cam: acima do cockpit, bico, halo e rodas no quadro
      const lk = window._look || { yaw: 0, pitch: 0, drag: null };
      if (!lk.drag) { const d = Math.exp(-3.5 * dt); lk.yaw *= d; lk.pitch *= d; }
      const vh = p.h + lk.yaw, vx = Math.sin(vh), vz = Math.cos(vh);
      camera.position.set(p.x - fx * 0.20, 1.23 + (p.hy || 0), p.z - fz * 0.20);
      camera.lookAt(p.x + vx * 9, 0.42 + lk.pitch * 6 + groundH(p.x + vx * 9, p.z + vz * 9), p.z + vz * 9);
      camera.rotateZ(-p.steer * 0.03 * (0.4 + 0.6 * k));
      fov = 70 + 6 * k;
    } else {
      // Cockpit no FOV padrão original; câmera e volante mantêm a referência do jogo.
      const lk = window._look || { yaw: 0, pitch: 0, drag: null };
      if (!lk.drag) { const d = Math.exp(-3.5 * dt); lk.yaw *= d; lk.pitch *= d; }
      const vh = p.h + lk.yaw, vx = Math.sin(vh), vz = Math.cos(vh);
      const ck = cockpitCfg();
      // Olho atrás do volante, com distância suficiente para a tela e o aro aparecerem.
      const eyeY = ck.eye, eyeForward = ck.back, targetForward = 2.8, targetY = ck.look;
      camera.position.set(p.x + fx * eyeForward, eyeY + (p.hy || 0), p.z + fz * eyeForward);
      const targetX = p.x + vx * targetForward, targetZ = p.z + vz * targetForward;
      camera.lookAt(targetX, targetY + lk.pitch * 1.45 + groundH(targetX, targetZ), targetZ);
      camera.rotateZ(-p.steer * 0.045 * (0.4 + 0.6 * k));
      if (moving) { const t = clock * 31; camera.position.y += Math.sin(t) * 0.0025 * k; camera.position.x += Math.sin(t * 0.73) * 0.002 * k; }
      fov = cockpitFov;
    }
    const spd = Math.hypot(p.vx, p.vz);
    matComp.uniforms.blurAmt.value = moving ? clamp((spd - 55) / 30, 0, 1) : 0;
    // Um único efeito contínuo: absorve o impacto da zebra e a vibração de alta velocidade.
    const shakeTarget = moving && p.kerb ? 1 : 0;
    cameraShake += (shakeTarget - cameraShake) * (1 - Math.exp(-dt * (shakeTarget ? 16 : 8)));
    if (moving) {
      const speedShake = clamp((spd - 55) / 60, 0, 1);
      const modeScale = camMode === 2 ? 0.65 : 1;
      const amp = (cameraShake * 0.022 + speedShake * 0.0035) * modeScale;
      const freq = p.kerb ? 34 : 18;
      camera.position.x += Math.sin(clock * freq * 1.13) * amp;
      camera.position.y += Math.sin(clock * freq * 1.71 + 0.8) * amp * 0.65;
    }
  }
  if (camMode !== 0 || state === ST.TITLE || state === ST.FINISHED || p.pitT > 0) {
    camera.fov = (cameraChanged || cameraView === 2) ? fov : camera.fov + (fov - camera.fov) * Math.min(1, dt * 5);
    camera.updateProjectionMatrix();
  }
  if (window.__camOv) { const o = window.__camOv; camera.position.set(o[0], o[1], o[2]); camera.lookAt(o[3], o[4], o[5]); }
  sky.position.copy(camera.position);
  if(TOD.dome){TOD.dome.position.copy(camera.position);TOD.mts.position.x=camera.position.x;TOD.mts.position.z=camera.position.z;}
  sunDisc.position.copy(camera.position).addScaledVector(SUN_DIR, 1300);
  sun.position.set(p.x + SUN_DIR.x * 90, SUN_DIR.y * 90 + (p.hy || 0), p.z + SUN_DIR.z * 90);
  sun.target.position.set(p.x, p.hy || 0, p.z);

  if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('msg').classList.add('hidden'); }
  if (pbT > 0) { pbT -= dt; if (pbT <= 0) $('cBest').classList.remove('pb'); }
  if (state === ST.PLAYING) {
    if (radioT > 0) { radioT -= dt; if (radioT <= 0) $('radio').classList.add('hidden'); }
    if (radioT <= 0 && radioQ.length) { radioQ.length = 0; }
  }
  if (state !== ST.TITLE) {
    if(performance.now()-v611HudLast>=50){v611HudLast=performance.now();updateHUD();}
    drawMap();
    uiT -= dt;
    if (uiT <= 0) { uiT = 0.2; if (state === ST.FINISHED) renderClass(); else renderTower(); }
  }

  // som do motor
  audio.ambient(Math.hypot(p.vx, p.vz), live);
  // som de motor de AI próximos passando
  if (state === ST.PLAYING && live && started) {
    for (const a of ais) {
      const dx = a.x - p.x, dz = a.z - p.z, dist2 = dx*dx + dz*dz;
      if (dist2 < 225) { // dentro de 15m
        const closing = (p.vx - a.vx) * dx + (p.vz - a.vz) * dz;
        if (closing > 60 && (!a._aiSndCd || a._aiSndCd <= 0)) {
          audio.aiNearby(a.v / VMAX); a._aiSndCd = 0.6;
        }
        if (a._aiSndCd > 0) a._aiSndCd -= dt;
      }
    }
  }
  if (state === ST.PLAYING) audio.engine(started ? p.vf : (inputGas > 0.05 ? inputGas * (VMAX / 6) : 0), inputGas > 0.05, Math.abs(p.vl), true, p.kerb, p.boost, p.gear);
  else if (state === ST.FINISHED) audio.engine(p.vf, false, 0, true, false, false, p.gear);
  else audio.engine(0, false, 0, false, false, false);
}

// ---------------------------------------------------------------- Pós-processamento (modo Alto)
// Cena em HDR num render target com MSAA; brilho extraído em 1/4 da resolução, desfocado e somado;
// desfoque radial nas bordas em alta velocidade; tone mapping e sRGB aplicados no passe final.
const post = { on: false, rtS: null, rtA: null, rtB: null, w: 1, h: 1, bw: 1, bh: 1, size: new THREE.Vector2() };
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quadScene = new THREE.Scene();
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const matBright = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, texel: { value: new THREE.Vector2() }, thr: { value: 1.6 } },
  vertexShader: VS, depthTest: false, depthWrite: false, toneMapped: false,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 texel; uniform float thr; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv + texel * vec2(-1.0, -1.0)).rgb + texture2D(tDiffuse, vUv + texel * vec2(1.0, -1.0)).rgb
             + texture2D(tDiffuse, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(tDiffuse, vUv + texel * vec2(1.0, 1.0)).rgb;
      c *= 0.25;
      float l = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * smoothstep(thr, thr + 1.0, l), 1.0);
    }`
});
const matBlur = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2() } },
  vertexShader: VS, depthTest: false, depthWrite: false, toneMapped: false,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 dir; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb * 0.227027;
      c += (texture2D(tDiffuse, vUv + dir * 1.3846).rgb + texture2D(tDiffuse, vUv - dir * 1.3846).rgb) * 0.3162162;
      c += (texture2D(tDiffuse, vUv + dir * 3.2308).rgb + texture2D(tDiffuse, vUv - dir * 3.2308).rgb) * 0.0702703;
      gl_FragColor = vec4(c, 1.0);
    }`
});
const matComp = new THREE.ShaderMaterial({
  uniforms: { tScene: { value: null }, tBloom: { value: null }, strength: { value: 0.75 }, blurAmt: { value: 0 } },
  vertexShader: VS, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D tScene; uniform sampler2D tBloom; uniform float strength; uniform float blurAmt; varying vec2 vUv;
    void main(){
      vec2 d = vUv - 0.5;
      float e = smoothstep(0.18, 0.75, length(d)) * blurAmt;
      vec3 c = vec3(0.0);
      for (int i = 0; i < 4; i++) c += texture2D(tScene, vUv - d * e * float(i) * 0.012).rgb;
      c *= 0.25;
      c += texture2D(tBloom, vUv).rgb * strength;
      c *= mix(1.0, 0.86, smoothstep(0.45, 0.95, length(d)));   // vinheta leve
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matComp);
quad.frustumCulled = false; quadScene.add(quad);

function applyPixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  const cap = quality ? 1.4 : 1.0;
  const cssPixels = Math.max(1, window.innerWidth * window.innerHeight);
  const baseRatio = Math.min(dpr, cap);
  // Orçamento aplicado ao DPR real limitado, sem alterar a resolução do desktop ou a física.
  const pixelBudgetScale = Math.min(1, Math.sqrt(7500000 / (cssPixels * baseRatio * baseRatio)));
  // Fixed render density within selected quality/device budget, never adjusted by FPS.
  renderer.setPixelRatio(Math.max(0.65, baseRatio * pixelBudgetScale));
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (post.rtS) {
    renderer.getDrawingBufferSize(post.size);
    post.w = Math.max(1, Math.floor(post.size.x)); post.h = Math.max(1, Math.floor(post.size.y));
    post.bw = Math.max(1, post.w >> 2); post.bh = Math.max(1, post.h >> 2);
    post.rtS.setSize(post.w, post.h); post.rtA.setSize(post.bw, post.bh); post.rtB.setSize(post.bw, post.bh);
  }
}
function setQuality(q) {
  perfAuto = (q === 2);
  quality = (q === 0) ? 0 : 1; // mantém compatibilidade com todos os módulos existentes
  perfScale = 1; v612Tier=0; v612ShadowAt=-Infinity; renderer.shadowMap.needsUpdate=true; perfAvgMs = 16.7; perfAdjustElapsed = 0; perfSlowWindows = 0; perfFastWindows = 0;
  if (quality && !perfAuto && !post.rtS) {
    // O canvas principal já usa MSAA; não duplicar MSAA caro nos render targets do pós-processamento.
    post.rtS = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 0 });
    post.rtA = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    post.rtB = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  }
  post.on=!!quality&&!perfAuto;
  if(!post.on&&post.rtS){for(const name of ['rtS','rtA','rtB']){post[name].dispose();post[name]=null;}matBright.uniforms.tDiffuse.value=null;matBlur.uniforms.tDiffuse.value=null;matComp.uniforms.tScene.value=null;matComp.uniforms.tBloom.value=null;}
  performanceProfile.resetQuality(perfAuto); performanceProfile.applyRoad([WX.road,WX.pitRoad],perfAuto);
  renderer.shadowMap.enabled = performanceProfile.settings(perfAuto,v612Tier).shadows; // evita compilar variante cara no Auto integrado
  const sm = quality ? 1024 : 512;
  if (sun.shadow.mapSize.x !== sm) { sun.shadow.mapSize.set(sm, sm); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  for (const b of document.querySelectorAll('#optQ button')) b.classList.toggle('sel', +b.dataset.v === (perfAuto ? 2 : quality));
  applyPixelRatio();
}
// V6.12: hysteresis avoids repeated framebuffer/shadow-map reallocations and stutter.
function updateAutoPerformance(frameMs) {
  if(!perfAuto||performanceProfile.settings(perfAuto,v612Tier).diagnostic||document.hidden||!Number.isFinite(frameMs)||state===ST.TITLE||state===ST.PAUSED)return;
  const ms=clamp(frameMs,0,80);perfAvgMs+=(ms-perfAvgMs)*.06;perfAdjustElapsed+=ms/1000;
  if(perfAdjustElapsed<1.5)return;perfAdjustElapsed=0;
  if(perfAvgMs>19){perfSlowWindows++;perfFastWindows=0;if(perfSlowWindows>=2){v612Tier=Math.min(3,v612Tier+1);perfSlowWindows=0;}}
  else if(perfAvgMs<16.9){perfFastWindows++;perfSlowWindows=0;if(perfFastWindows>=5){v612Tier=Math.max(0,v612Tier-1);perfFastWindows=0;}}
  else{perfSlowWindows=0;perfFastWindows=0;}
  // Latch the emergency shadow fallback to avoid recompiling shader variants repeatedly.
  if(performanceProfile.observe(perfAuto,v612Tier)) { performanceProfile.applyRoad([WX.road,WX.pitRoad],perfAuto); }
  post.on=false;
}
function renderFrame(rawFrameMs) {
  if(renderer.info){renderer.info.autoReset=false;renderer.info.reset();}
  // Refresh shadow pass separately from the main frame. Auto keeps native chosen density.
  const shadowNow=performance.now(),profile=performanceProfile.settings(perfAuto,v612Tier),shadowPeriod=profile.shadowPeriod;
  // Only central rear connectors of the separate wheel rig, and only with the light budget in forward cockpit view.
  const wheelLight=lightCockpit(profile,perfAuto);
  wheelRigObj?.materials.apply(wheelLight);
  const hideRear=wheelLight&&state===ST.PLAYING&&camMode===2&&player.pitT<=0&&Math.abs(window._look?.yaw||0)<.2&&Math.abs(window._look?.pitch||0)<.15;
  cockpitBudget.rearHidden=0;for(const part of wheelRigObj?.rearParts||[]){part.node.visible=part.visible&&!hideRear;if(hideRear&&part.visible)cockpitBudget.rearHidden++;}
  if(renderer.shadowMap.enabled!==profile.shadows){renderer.shadowMap.enabled=profile.shadows;v612ShadowAt=-Infinity;renderer.shadowMap.needsUpdate=profile.shadows;}
  renderer.shadowMap.autoUpdate=false;
  if(profile.shadows&&(state!==v612ShadowState||shadowNow-v612ShadowAt>=shadowPeriod)){renderer.shadowMap.needsUpdate=true;v612ShadowAt=shadowNow;v612ShadowState=state;}
  if(state===ST.TITLE)rearMirrors.tick({now:shadowNow,car:player.car,driving:false,integrated:lowEndIntegrated,tier:v612Tier,diagnostic:profile.diagnostic,frameMs:rawFrameMs});
  try { if (window.__apxShowroomRender && window.__apxShowroomRender()) return; } catch (e) { if (!window.__apxPaddockError) { window.__apxPaddockError = true; console.warn("[V6] Paddock:",e); } if(state===ST.TITLE && window.__v66ShowroomActive && window.__v66ShowroomActive()){renderer.setRenderTarget(null);renderer.clear();return;} }
  terrainLOD.update(camera.position.x,camera.position.z,terrainNearDistance(profile,perfAuto,v612Tier,quality));
  rearMirrors.tick({now:shadowNow,car:player.car,driving:state===ST.PLAYING&&started&&camMode===2&&player.pitT<=0&&!document.hidden,integrated:profile.integrated||lowEndIntegrated,tier:v612Tier,diagnostic:profile.diagnostic,frameMs:rawFrameMs});
  // AutoReset desligado para o monitor V20 contar a cena inteira e todos os passes de pós-processamento.
  if (!post.on) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
  renderer.setRenderTarget(post.rtS); renderer.render(scene, camera);
  quad.material = matBright;
  matBright.uniforms.tDiffuse.value = post.rtS.texture; matBright.uniforms.texel.value.set(1 / post.w, 1 / post.h);
  renderer.setRenderTarget(post.rtA); renderer.render(quadScene, quadCam);
  // Um passe horizontal + um vertical mantém bloom suave com menos draw calls.
  quad.material = matBlur;
  matBlur.uniforms.tDiffuse.value = post.rtA.texture; matBlur.uniforms.dir.value.set(1 / post.bw, 0);
  renderer.setRenderTarget(post.rtB); renderer.render(quadScene, quadCam);
  matBlur.uniforms.tDiffuse.value = post.rtB.texture; matBlur.uniforms.dir.value.set(0, 1 / post.bh);
  renderer.setRenderTarget(post.rtA); renderer.render(quadScene, quadCam);
  quad.material = matComp;
  matComp.uniforms.tScene.value = post.rtS.texture; matComp.uniforms.tBloom.value = post.rtA.texture;
  renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
}

// ---------------------------------------------------------------- Loop principal
let last = performance.now(), v612RCHudAt=-Infinity, priorFrameSample=null;
document.addEventListener('visibilitychange',()=>{last=performance.now();priorFrameSample=null;simClock.suspend();rememberPoses();});
let _extrasFrameFn = null; // set pelas features extras
function frame(now) {
  requestAnimationFrame(frame);
  const rawFrameMs = Math.max(0, now - last); last = now;
  if(document.hidden){priorFrameSample=null;simClock.suspend();rememberPoses();return;}
  if(priorFrameSample&&priorFrameSample.generation===benchmark.generation&&state===ST.PLAYING&&started)benchmark.sample(rawFrameMs,priorFrameSample.metrics);
  priorFrameSample=null;
  updateAutoPerformance(rawFrameMs);
  let dt = rawFrameMs / 1000;
  if (!(dt > 0)) dt = 0; else if (dt > 0.05) dt = 0.05;   // clamp protege a física em quedas de FPS ou troca de aba
  const v612Start=performance.now();
  simulationDt=0;
  if(document.hidden){simClock.suspend();rememberPoses();}
  else if(state===ST.PLAYING||state===ST.FINISHED){
    frameGamepad=readGamepad();frameGamepadValid=true;
    try{const count=simClock.advance(rawFrameMs/1000,h=>{rememberPoses();simulate(h);if(state===ST.PLAYING){stepSessionSystems(h);ghostRecordTick(h);}return state===ST.PLAYING||state===ST.FINISHED;});simulationDt=count*simClock.step;}finally{frameGamepadValid=false;}
  }else{simClock.suspend();rememberPoses();}
  if(now-weatherPaintAt>=100){weatherPaintAt=now;paintWeather();}
  const v612AfterSim=performance.now();
  // Proteção: falhas em animação/HUD opcional não podem interromper a renderização
  // nem deixar a simulação presa numa única imagem.
  try { if (!(state===ST.TITLE && window.__v66ShowroomActive && window.__v66ShowroomActive())) withRenderPoses(()=>updateVisuals(dt)); }
  catch (err) { benchmark.error("__apxVisualFrameError",err); }
  try { if(state!==ST.TITLE) { updateRacingLineFrame(now); updateCrewFrame(); } else { RL.mesh.visible=false;visualBudget.racingLineTriangles=0;if(mechActive)hideMechanics(); _crewT=now; } }
  catch (err) { benchmark.error("auxiliary",err); }
  const v612AfterVisual=performance.now();
  try { apxNetTick(dt); }
  catch (err) { benchmark.error("__apxNetFrameError",err); }
  try { if(now-v612RCHudAt>=100){v612RCHudAt=now;apxRaceControlUpdateHud();} } catch (err) { benchmark.error("race-control",err); }
  if (_extrasFrameFn) {
    try { _extrasFrameFn(dt); }
    catch (err) { benchmark.error("__apxExtrasFrameError",err); }
  }
  maintenance.tick(now);
  const v612AfterExtras=performance.now();
  const gpuSample=state===ST.PLAYING&&started&&!document.hidden&&performanceProfile.ready(now)&&rearMirrors.ready(now)&&gpuTimer.begin();
  try { renderFrame(rawFrameMs); }
  catch (err) { benchmark.error("__apxRenderFrameError",err); } finally { if(gpuSample)gpuTimer.end(); }
  if(!document.hidden&&state===ST.PLAYING&&started&&raceTime>2&&performanceProfile.ready(now)&&rearMirrors.ready(now))priorFrameSample={generation:benchmark.generation,metrics:{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,camera:camMode,zone:player.inLim?'pit':('S'+(Math.floor(mod(player.s,L)/(L/3))+1)),tier:v612Tier,shadows:renderer.shadowMap.enabled,profile:performanceProfile.settings(perfAuto,v612Tier).mode,mirrors:rearMirrors.active,peripheralFx:visualBudget.peripheralFx,loadFx:visualBudget.loadFx,racingLineTriangles:visualBudget.racingLineTriangles,terrainSavedTriangles:terrainLOD.savedTriangles,terrainCoarseTiles:terrainLOD.coarseTiles}};
  const v612End=performance.now();
  if(priorFrameSample){const round=x=>Math.round(x*100)/100;priorFrameSample.metrics.cpu={sim:round(v612AfterSim-v612Start),visual:round(v612AfterVisual-v612AfterSim),extras:round(v612AfterExtras-v612AfterVisual),render:round(v612End-v612AfterExtras),total:round(v612End-v612Start)};}
  v612CPU.sim+=(v612AfterSim-v612Start-v612CPU.sim)*.06;
  v612CPU.visual+=(v612AfterVisual-v612AfterSim-v612CPU.visual)*.06;
  v612CPU.extras+=(v612AfterExtras-v612AfterVisual-v612CPU.extras)*.06;
  v612CPU.render+=(v612End-v612AfterExtras-v612CPU.render)*.06;
  v612CPU.total+=(v612End-v612Start-v612CPU.total)*.06;
  v612CPU.peak=Math.max(v612CPU.peak*.995,v612End-v612Start);
  try { if (window.__apxV20 && window.__apxV20.update) window.__apxV20.update(now, rawFrameMs); }
  catch (err) { benchmark.error("__apxV20DiagError",err); }
}
// celular começa no modo leve; computador no alto
// V6.6: first reset and frame are scheduled after the entire module is initialized.
setQuality(isTouch ? 0 : 2);

// Legacy hotfix de renderização, menu e retomada de campeonato.
window.__APEX_RUSH_VERSION__ = 'V5.7 Team Identity / Modular Livery';
// ================================================================
// ██████████████████████  FEATURES EXTRAS  ███████████████████████
// ================================================================

// ---------------------------------------------------------------- ESTADOS EXTRAS
const ST_TEAM = 10;   // tela de seleção de equipe
const ST_REMAP = 11;  // tela de remapeamento
const ST_QUALI = 12;  // qualifying

// ---------------------------------------------------------------- EQUIPES
const TEAM_DEF = [
  {
    code: 'AX', name: 'APEX RACING', city: 'MONZA · ITÁLIA', tagline: 'ENGENHARIA ITALIANA · EQUIPE DO JOGADOR',
    description: 'Equipe intermediária com motor próprio e pacote equilibrado. Boa para aprender e evoluir.',
    primary: 0xff792e, accent: 0xf0eee8, trim: 0x171717, css: '#ff792e', accentCSS: '#f0eee8',
    palette: ['#ff792e','#f0eee8','#171717','#24170f','#ffb84a'],
    pilots: [{ number: '26', name: 'VOCÊ' }, { number: '27', name: 'D. ALMEIDA' }],
    driver: 'VOCÊ', titleSponsor: 'VOLTEX ENERGY', tyreSupplier: 'Draper Tyre', sponsors: ['Voltex Energy','Cipher Tech','Meridian','Onyx Lubricants','Stratos Wheels'],
    motor: 78, aero: 82, reliability: 74, strategy: 80, overall: 79, speed: 0.96
  },
  {
    code: 'AU', name: 'AURORA MOTORSPORT', city: 'STUTTGART · ALEMANHA', tagline: 'PRECISÃO ALEMÃ · CAMPEÃ 2025',
    description: 'Equipe de referência, com motor potente e desenvolvimento agressivo. Forte em ritmo de corrida.',
    primary: 0xbfc1c2, accent: 0x00bfa5, trim: 0x101216, css: '#00bfa5', accentCSS: '#00bfa5',
    palette: ['#bfc1c2','#00bfa5','#101216','#e8e8e6','#008b78'],
    pilots: [{ number: '01', name: 'M. VANCE' }, { number: '05', name: 'R. COSTA' }],
    driver: 'M. VANCE', titleSponsor: 'QUANTIS FINANCE', tyreSupplier: 'Draper Tyre', sponsors: ['Quantis Finance','Nexgen Motors','Voss Watches','Aurora Drinks'],
    motor: 95, aero: 90, reliability: 88, strategy: 92, overall: 92, speed: 0.99
  },
  {
    code: 'HX', name: 'HELIX POWER', city: 'TÓQUIO · JAPÃO', tagline: 'MOTOR MAIS FORTE DO GRID',
    description: 'Motor japonês de alta potência. Muito rápida nas retas, mas exige cuidado nas curvas.',
    primary: 0xdf3030, accent: 0xffd400, trim: 0x171717, css: '#df3030', accentCSS: '#ffd400',
    palette: ['#df3030','#881c23','#ffd400','#171717','#eaeae6'],
    pilots: [{ number: '11', name: 'K. ITO' }, { number: '12', name: 'T. LAURENT' }],
    driver: 'K. ITO', titleSponsor: 'KATANA SYSTEMS', tyreSupplier: 'Draper Tyre', sponsors: ['Katana Systems','Renzo Glass','Fuji Composites','Sakura Air'],
    motor: 96, aero: 70, reliability: 68, strategy: 75, overall: 77, speed: 0.97
  },
  {
    code: 'NW', name: 'NORDWIND RACING', city: 'HELSINQUE · FINLÂNDIA', tagline: 'AERODINÂMICA EFICIENTE',
    description: 'Melhor pacote aerodinâmico do grid. Compensa o motor médio em pistas técnicas.',
    primary: 0x203f66, accent: 0x5e9fd0, trim: 0x111820, css: '#5e9fd0', accentCSS: '#5e9fd0',
    palette: ['#203f66','#ecebe5','#5e9fd0','#111820','#050709'],
    pilots: [{ number: '04', name: 'L. BRANDT' }, { number: '08', name: 'J. PARK' }],
    driver: 'L. BRANDT', titleSponsor: 'POLAR DYNAMICS', tyreSupplier: 'Draper Tyre', sponsors: ['Polar Dynamics','Frostbyte','Boreal Titanium','Nord Aviation'],
    motor: 72, aero: 94, reliability: 86, strategy: 88, overall: 85, speed: 0.98
  },
  {
    code: 'VS', name: 'VESPER GRAND PRIX', city: 'MIAMI · ESTADOS UNIDOS', tagline: 'ESTREANTE 2026',
    description: 'Projeto novo, com investimento alto e potencial de crescimento. Ainda precisa provar confiabilidade.',
    primary: 0x321b52, accent: 0xa74eeb, trim: 0x17111f, css: '#a74eeb', accentCSS: '#a74eeb',
    palette: ['#321b52','#a74eeb','#d3a1ff','#17111f','#21162d'],
    pilots: [{ number: '33', name: 'S. OKAFOR' }, { number: '34', name: 'A. SILVA' }],
    driver: 'S. OKAFOR', titleSponsor: 'NOVA CAPITAL', tyreSupplier: 'Draper Tyre', sponsors: ['Nova Capital','Echo Labs','Prism Telecom','Vesper Drinks'],
    motor: 70, aero: 68, reliability: 55, strategy: 65, overall: 65, speed: 0.94
  },
  {
    code: 'CO', name: 'CORSA ENGINEERING', city: 'OXFORD · REINO UNIDO', tagline: 'EQUILIBRADA E PREVISÍVEL',
    description: 'Carro sem grandes pontos fracos, com excelente confiabilidade e comportamento previsível.',
    primary: 0x137448, accent: 0xe5d400, trim: 0x0d1711, css: '#137448', accentCSS: '#e5d400',
    palette: ['#137448','#e5d400','#ecebe5','#0d0d0d','#081f14'],
    pilots: [{ number: '07', name: 'W. CHEN' }, { number: '09', name: 'N. ERIKSSON' }],
    driver: 'W. CHEN', titleSponsor: 'CASTLETON OIL', tyreSupplier: 'Draper Tyre', sponsors: ['Castleton Oil','Draper Tyre','Harland Bank','Sterling Aero'],
    motor: 80, aero: 80, reliability: 90, strategy: 82, overall: 83, speed: 0.975
  }
];
let selectedTeam = 0;
let raceMode = 'race'; // 'race' | 'quali'

// O grid preserva os perfis de pilotagem originais da IA, mas passa a usar
// os 11 nomes, números e equipes definidos no guia de identidade.
function syncApexTeamRoster() {
  const roster = [];
  TEAM_DEF.forEach((team, teamIndex) => team.pilots.forEach((pilot, pilotIndex) => {
    if (teamIndex === selectedTeam && pilotIndex === 0) return; // vaga do jogador
    roster.push({ pilot, teamIndex });
  }));
  roster.forEach((entry, index) => {
    const def = AI_DEF[index], ai = ais[index], team = TEAM_DEF[entry.teamIndex];
    if (!def || !ai || !team) return;
    if (!def._apxProfileName) def._apxProfileName = def.name;
    const profile = AI_RATINGS[def._apxProfileName] || ai.ratings;
    if (profile) AI_RATINGS[entry.pilot.name] = profile;
    def.name = entry.pilot.name === 'VOCÊ' ? 'F. ROCHA' : entry.pilot.name;
    def.color = team.primary; def.accent = team.accent; def.css = team.css;
    def.teamIndex = entry.teamIndex; def.number = entry.pilot.number;
    ai.name = def.name; ai.color = team.css; ai.teamIndex = entry.teamIndex; ai.number = entry.pilot.number;
    ai.def = def;
    if (profile) { ai.ratings = profile; ai.overall = profile.overall; }
    if (ai.car) applyApexTeamLook(ai.car, team);
  });
}

function makeApexSponsorDecal(team, sponsorLabel) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(8,10,14,.88)'; ctx.fillRect(4, 5, 504, 102);
  ctx.fillStyle = team.css; ctx.fillRect(4, 5, 10, 102);
  ctx.fillStyle = '#f4f5f7'; ctx.font = '900 23px Arial,sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(team.code, 28, 45);
  ctx.font = '800 35px Arial,sans-serif';
  let label = String(sponsorLabel || team.titleSponsor).toUpperCase();
  for (let size=33;size>=25 && ctx.measureText(label).width>430;size-=2) ctx.font=`800 ${size}px Arial,sans-serif`;
  ctx.fillText(label, 28, 87, 450);
  const tex = new THREE.CanvasTexture(canvas);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function releaseSponsorDecals(car){
  const old=car._apxSponsorDecals;if(!old)return;old.removeFromParent();ownedResources.dispose(old);car._apxSponsorDecals=null;
}
function applyApexSponsorDecals(car, team) {
  if (!car || !car.group) return;
  if (car._apxSponsorDecals && car._apxSponsorTeam === team.code) { car._apxSponsorDecals.visible = true; return; }
  car._apxSponsorTeam = team.code;
  releaseSponsorDecals(car);
  const decals = new THREE.Group(); decals.name = 'ApexRush_TeamSponsorDecals';
  [-1, 1].forEach(side => {
    const texture = makeApexSponsorDecal(team, side > 0 ? team.titleSponsor : (team.sponsors[1] || team.tyreSupplier));
    if (!texture) return;
    ownedResources.own(decals,texture);
    const mat = ownedResources.own(decals,new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    const mark = new THREE.Mesh(ownedResources.own(decals,new THREE.PlaneGeometry(0.88, 0.19)), mat);
    mark.name = `TeamSponsor_${side < 0 ? 'Left' : 'Right'}`;
    mark.position.set(side * 0.88, 0.47, -0.2);
    mark.rotation.y = side * Math.PI / 2;
    mark.renderOrder = 3; decals.add(mark);
  });
  car.group.add(decals); car._apxSponsorDecals = decals;
}

function applyApexTeamLook(car, team) {
  if (!car || !team) return;
  const root = car.glbModel || car.group;
  if(car._distanceModel&&car._distanceTeam!==team.code){car.group.remove(car._distanceModel);car._distanceModel=null;car._distanceActive=false;if(car.glbModel)car.glbModel.visible=true;}
  if (car._v66PaintRoot === root && car._v66PaintTeam === team.code) return;
  car._v66PaintRoot = root; car._v66PaintTeam = team.code;
  if (root && root.userData && root.userData.apxModularF1) tintApexModularF1(root, team.primary, team.accent);
  else if (car.glbModel) { try { tintCarModel(car.glbModel, team.primary); } catch (e) {} }
  if (root && root.traverse) root.traverse(obj => {
    if (!obj.isMesh || !obj.material) return;
    const part = obj.userData && obj.userData.part;
    if (part !== 'body' && part !== 'accent') return;
    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    const next = materials.map(source => {
      const material = ownedResources.owns(root,source)?source:ownedResources.own(root,source.clone());
      if (material.color) material.color.setHex(part === 'accent' ? team.accent : team.primary);
      if (material.emissive) { material.emissive.setHex(0x000000); material.emissiveIntensity = 0; }
      material.needsUpdate = true; return material;
    });
    obj.material = Array.isArray(obj.material) ? next : next[0];
  });
  if (car.helmet && car.helmet.traverse) car.helmet.traverse(obj => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const next = mats.map(source => { const m = ownedResources.owns(car.helmet,source)?source:ownedResources.own(car.helmet,source.clone()); if (m.color && !/visor/i.test(m.name || '')) m.color.setHex(team.accent); m.needsUpdate = true; return m; });
    obj.material = Array.isArray(obj.material) ? next : next[0];
  });
  if (car.glbModel && car.glbModel.getObjectByName) {
    const driver = car.glbModel.getObjectByName('seatedDriver');
    if (driver) driver.traverse(obj => {
      if (!obj.isMesh || !obj.material) return;
      const n = (obj.name || '').toLowerCase();
      if (!/(helmet|suit|uniform|glove|racewear)/.test(n)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const next = mats.map(source => { const m = ownedResources.owns(root,source)?source:ownedResources.own(root,source.clone()); if (m.color && !/visor/.test(n)) m.color.setHex(/helmet/.test(n) ? team.accent : team.primary); m.needsUpdate = true; return m; });
      obj.material = Array.isArray(obj.material) ? next : next[0];
    });
  }
  applyApexSponsorDecals(car, team);
  if(window.__v66CrewAsset) v67InstallPilot(car,team);
}

function buildTeamGrid() {
  const grid = $('teamGrid'); if (!grid) return;
  grid.innerHTML = '';
  TEAM_DEF.forEach((t, i) => {
    const card = document.createElement('div');
    card.className = 'team-card' + (i === selectedTeam ? ' sel' : '');
    card.style.setProperty('--tc', t.css);
    card.innerHTML = `
      <div class="livery" style="background:linear-gradient(110deg,#${t.primary.toString(16).padStart(6,'0')} 0 58%,#${t.accent.toString(16).padStart(6,'0')} 58% 100%);border:2px solid ${t.css}"></div>
      <div class="tn" style="color:${t.css}">${t.code} · ${t.name}</div>
      <div class="td">#${t.pilots[0].number} ${t.pilots[0].name} · #${t.pilots[1].number} ${t.pilots[1].name}</div>
      <div class="td">${t.titleSponsor} · GER ${t.overall}</div>`;
    card.addEventListener('click', () => {
      selectedTeam = i;
      grid.querySelectorAll('.team-card').forEach((c, j) => c.classList.toggle('sel', j === i));
    });
    grid.appendChild(card);
  });
}

function applyTeamToPlayer() {
  const t = TEAM_DEF[selectedTeam];
  if (!t) return;
  syncApexTeamRoster();
  if (player) {
    player.teamIndex = selectedTeam; player.number = t.pilots[0].number;
    player.name = 'VOCÊ'; player.color = t.css; player.teamName = t.name;
    if (window.__suitMat) {
      const sh = t.primary;
      window.__suitMat.color.setHex(sh);
      if (window.__gloveMat) window.__gloveMat.color.setHex(t.trim).multiplyScalar(0.92);
    }
    if (player.car) applyApexTeamLook(player.car, t);
  }
  // A sincronização acima também atualiza pintura, capacete e patrocinadores da IA.
  // A equipe selecionada também identifica a equipe de pit stop já carregada.
  try {
    mechanics.forEach(mc => {
      if (mc.material && mc.material.color) mc.material.color.setHex(t.accent);
      if (mc.userData && mc.userData.crew && mc.userData.crew.traverse) mc.userData.crew.traverse(obj => {
        if (!obj.isMesh || !obj.material) return;
        const n = (obj.material.name || obj.name || '').toLowerCase();
        if (!/(suit|shirt|uniform|jacket|body)/.test(n)) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) if(mat.color) mat.color.setHex(t.accent);
      });
    });
  } catch (e) {}
}


// ---------------------------------------------------------------- ENGINE MAP  (1=Eco, 2=Normal, 3=Push)
let engineMap = 2;
const ENGINE_MAP = [
  { label: 'ECO',  vmaxMul: 0.98, ersDrain: 0.5,  col: '#27d36c' },
  { label: 'STD',  vmaxMul: 1.00, ersDrain: 1.0,  col: '#ffd23a' },
  { label: 'PUSH', vmaxMul: 1.03, ersDrain: 2.0,  col: '#ff4040' },
];


// ---------------------------------------------------------------- GARAGEM (setup do carro do jogador)
const SETUP = normalizeSetup();
let tyreSetupCache=tyreSetupCalibration(SETUP);
let setupTopCache=topSpeedFactor(SETUP)*tyreSetupFactors(tyreSetupCache,0,0).drag;
function refreshTyreSetup(){tyreSetupCache=tyreSetupCalibration(SETUP);setupTopCache=topSpeedFactor(SETUP)*tyreSetupFactors(tyreSetupCache,0,0).drag;} // brakeBias remains the live cockpit brake balance
function setupAeroN() { return (SETUP.fw + SETUP.rw) / 12; }   // 1.0 = setup médio
function setupGrip()  { const t=tyreSetupFactors(tyreSetupCache,60,1); return aeroAtSpeed(SETUP,60).mean * (t.front+t.rear)*.5; }
function setupTop()   { return setupTopCache; }
function setupWear()  { return (tyreWearAt(tyreSetupCache,0)+tyreWearAt(tyreSetupCache,1)+tyreWearAt(tyreSetupCache,2)+tyreWearAt(tyreSetupCache,3))*.25; }
function garageRefresh() {
  const aeroN = setupAeroN(), df = Math.round(40 + (SETUP.fw + SETUP.rw) * 2.6);
  const vTop = Math.round(VMAX * 3.6 * setupTop()), wear = Math.round(TYRE[tyreIdx].rate * 100 * setupWear());
  $('gFw').value = SETUP.fw; $('gRw').value = SETUP.rw; $('gTp').value = SETUP.tp; $('gBb').value = brakeBias;
  $('gFwV').textContent = SETUP.fw; $('gRwV').textContent = SETUP.rw; $('gTpV').textContent = SETUP.tp + ' psi'; $('gBbV').textContent = brakeBias + '% diant.';
  document.querySelectorAll('#gComp button').forEach(b => b.classList.toggle('sel', +b.dataset.v === tyreIdx));
  $('gStats').innerHTML =
    '<div><span>Downforce</span><b>' + df + '%</b></div>' +
    '<div><span>Vel. final</span><b>' + vTop + ' km/h</b></div>' +
    '<div><span>Grip</span><b>' + Math.round(setupGrip() * 100) + '%</b></div>' +
    '<div><span>Desgaste</span><b>' + wear + '%/volta</b></div>';
  apxFlaps();
}
['gFw', 'gRw', 'gTp', 'gBb'].forEach(id => $(id).addEventListener('input', () => {
  SETUP.fw = +$('gFw').value; SETUP.rw = +$('gRw').value; if(id==='gTp')setSetupParameter(SETUP,'tp',+$('gTp').value); refreshTyreSetup(); brakeBias = +$('gBb').value;
  garageRefresh();
}));
bindOpts('gComp', v => { tyreIdx = v; garageRefresh(); });
$('btnGarage').addEventListener('click', () => { $('title').classList.add('hidden'); $('garage').classList.remove('hidden'); garageRefresh(); });
$('btnGarageBack').addEventListener('click', () => { $('garage').classList.add('hidden'); $('title').classList.remove('hidden'); });

// ---------------------------------------------------------------- BRAKE BIAS  (45–60)
let brakeBias = 56; // % dianteiro; ajuste fino disponível na garagem e no volante

// ---------------------------------------------------------------- TELEMETRIA EXPANDIDA
// brakeTemp: 0-1000 °C  |  tireTemp4: temperatura individual de cada pneu (FL, FR, RL, RR)
// ---------------------------------------------------------------- KEY REMAP
const ACTION_LABELS = {
  accel: 'Acelerar', brake: 'Frear', left: 'Esquerda', right: 'Direita',
  hb: 'Freio de mão', ers: 'Boost (segurar)', drs: 'DRS', cam: 'Câmera',
  pause: 'Pausa', telem: 'MFD / Telemetria', shiftUp: 'Subir marcha', shiftDown: 'Reduzir marcha',
};
const DEFAULT_KEYS = {
  accel:  ['KeyW', 'ArrowUp'],
  brake:  ['KeyS', 'ArrowDown'],
  left:   ['KeyA', 'ArrowLeft'],
  right:  ['KeyD', 'ArrowRight'],
  hb:     ['ShiftLeft', 'ShiftRight'],
  ers:    ['Space'],
  drs:    ['KeyF'],
  cam:    ['KeyC'],
  pause:  ['KeyP'],
  telem:  ['KeyV'],
  shiftUp: ['KeyQ'],
  shiftDown: ['KeyE'],
};
// remapKeys: { action -> Set de codes }
const remapKeys = {};
for (const [a, def] of Object.entries(DEFAULT_KEYS)) remapKeys[a] = new Set(def);

function keyAction(code) {
  for (const [a, s] of Object.entries(remapKeys)) if (s.has(code)) return a;
  return null;
}

let remapWaiting = null; // { action, btn }
function buildRemapTable() {
  const tbl = $('remapTable'); if (!tbl) return;
  tbl.innerHTML = '';
  for (const [action, label] of Object.entries(ACTION_LABELS)) {
    const keysStr = [...remapKeys[action]].map(c => c.replace('Key','').replace('Digit','').replace('Arrow','↑'.replace('↑','').trim())).map(c => {
      return c.replace('ArrowUp','↑').replace('ArrowDown','↓').replace('ArrowLeft','←').replace('ArrowRight','→')
              .replace('ShiftLeft','⇧L').replace('ShiftRight','⇧R').replace('Space','Espaço')
              .replace('BracketLeft','[').replace('BracketRight',']').replace('Escape','Esc');
    }).join(' / ');
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${label}</td><td><button class="rkey" data-action="${action}">${keysStr}</button></td>`;
    tbl.appendChild(tr);
  }
  tbl.querySelectorAll('.rkey').forEach(btn => {
    btn.addEventListener('click', () => {
      if (remapWaiting) { remapWaiting.btn.classList.remove('waiting'); remapWaiting = null; }
      btn.classList.add('waiting');
      btn.textContent = '...';
      remapWaiting = { action: btn.dataset.action, btn };
    });
  });
}
document.addEventListener('keydown', e => {
  if (!remapWaiting) return;
  // O evento é consumido aqui para não acionar corrida, pausa ou qualquer outro atalho.
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
  if (e.code === 'Escape') {
    const { btn } = remapWaiting;
    remapWaiting = null;
    btn.classList.remove('waiting');
    buildRemapTable();
    return;
  }
  const { action, btn } = remapWaiting;
  remapWaiting = null;
  btn.classList.remove('waiting');
  for (const set of Object.values(remapKeys)) set.delete(e.code);
  remapKeys[action].clear();
  remapKeys[action].add(e.code);
  buildRemapTable();
}, { capture: true });

// ---------------------------------------------------------------- SAFETY CAR
// Entra quando um carro fica parado na pista; o pelotão se agrupa atrás dele, sem ultrapassagens; sai depois de ~2 voltas
const SC = { active: false, out: false, dist: 0, endDist: 0, used: 0, pen: 0, pPos: 0, penCd: 0, blink: 0, deployDist: 0, clearTimer: 0, releaseArmed: false };
const SC_V = 42;                                 // ~150 km/h
const scCar = (() => {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0xb9bec7, metalness: 0.7, roughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.35 });
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  add(new THREE.BoxGeometry(1.9, 0.5, 4.6), body, 0, 0.55, 0);
  add(new THREE.BoxGeometry(1.62, 0.42, 2.0), dark, 0, 1.0, -0.3);
  add(new THREE.BoxGeometry(1.5, 0.06, 1.7), body, 0, 1.24, -0.32);
  const wg = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 14); wg.rotateZ(Math.PI / 2);
  for (const x of [-0.86, 0.86]) for (const z of [-1.45, 1.45]) add(wg, dark, x, 0.34, z);
  const lb = [-0.42, 0.42].map((x, k) => add(new THREE.BoxGeometry(0.55, 0.1, 0.24), new THREE.MeshBasicMaterial({ color: k ? 0xff9a1a : 0xffc04d }), x, 1.32, -0.32));
  g.visible = false; scene.add(g);
  return { g, lb };
})();
function leaderR() { let b = null; for (const r of racers) if (!r.finished && (!b || r.dist > b.dist)) b = r; return b; }
function rankOf(r) { return standings().indexOf(r) + 1; }
function scTrackHazardZone(r) {
  const lat = Number(r && r.lat) || 0;
  const inPit = inPitRange(r.s, 0) && lat * PIT_SIDE > HW;
  // Só o asfalto e a zebra contam como pista para disparar um SC por carro parado.
  // A área de escape (até o muro) não deve neutralizar a corrida por uma simples excursão.
  return Math.abs(lat) <= HW + KERB + 0.4 && !inPit;
}
function checkSafetyCarTrigger(dt) {
  if (SC.active || raceMode !== 'race' || QUALI.active || SC.used >= 2 || !started || raceTime < 25) return;
  for (const r of racers) {
    if (r.finished || r.pitT > 0 || r.pitting) { r.scStop = 0; continue; }
    const v = r === player ? Math.hypot(r.vx, r.vz) : r.v;
    const onUsableTrack = scTrackHazardZone(r);
    if (v < 6 && onUsableTrack) {
      r.scStop = (r.scStop || 0) + dt;
      if (r.scStop > 3) {
        r.scStop = 0;
        deploySC((r === player ? 'você' : r.name) + ' parado na pista');
        return;
      }
    } else r.scStop = 0;
  }
}
function deploySC(cause) {
  if (SC.active || raceMode !== 'race' || QUALI.active || SC.used >= 2) return;
  const ld = leaderR();
  if (!ld) return;
  SC.active = true; SC.out = true; SC.used++;
  SC.dist = ld.dist + 90;
  SC.deployDist = ld.dist;
  SC.endDist = Math.min((Math.floor(ld.dist / L) + 3) * L, LAPS * L + 1); // limite de segurança se o incidente persistir
  SC.clearTimer = 0; SC.releaseArmed = false;
  SC.pPos = rankOf(player); SC.penCd = 0; SC.blink = 0;
  const b = $('scBanner'); if (b) b.style.display = 'block';
  radio('Safety car na pista' + (cause ? ' (' + cause + ')' : '') + '. Sem ultrapassagens.', 'sc', 10);
  showMsg('SAFETY CAR', 3);
}
function retractSC() {
  SC.active = false; SC.out = false; SC.releaseArmed = false; SC.clearTimer = 0;
  scCar.g.visible = false;
  for (const a of ais) { a.scV = null; a.scHazardT = 0; }
  const b = $('scBanner'); if (b) b.style.display = 'none';
  radio('Verde, verde, verde! Pode atacar.', 'sc', 6);
  showMsg('BANDEIRA VERDE', 2);
}
function resetSC() {
  SC.active = SC.out = false; SC.used = 0; SC.pen = 0;
  SC.deployDist = SC.clearTimer = 0; SC.releaseArmed = false;
  scCar.g.visible = false;
  for (const r of racers) { r.scV = null; r.scStop = 0; r.scHazardT = 0; }
  const b = $('scBanner'); if (b) b.style.display = 'none';
}
function updateSafetyCarClearance(dt, ld) {
  let hazardPresent = false;
  for (const r of racers) {
    if (r.finished || r.pitT > 0 || r.pitting) { r.scHazardT = 0; continue; }
    const v = r === player ? Math.hypot(r.vx, r.vz) : r.v;
    if (scTrackHazardZone(r) && v < 2.2) {
      r.scHazardT = (r.scHazardT || 0) + dt;
      if (r.scHazardT >= 1.5) hazardPresent = true;
    } else r.scHazardT = 0;
  }
  SC.clearTimer = hazardPresent ? 0 : SC.clearTimer + dt;
  if (SC.releaseArmed || SC.clearTimer < 5) return;

  const field = racers.filter(r => !r.finished && !(r.pitT > 0) && !r.pitting);
  const noCarAhead = field.every(r => r.dist <= SC.dist + 4);
  const leaderGap = SC.dist - ld.dist;
  const leaderInPosition = leaderGap >= 0 && leaderGap <= 60; // líder a até ~10 comprimentos do SC
  const tailGap = field.length ? Math.max(...field.map(r => Math.max(0, SC.dist - r.dist))) : 0;
  const fieldQueued = noCarAhead && leaderInPosition && tailGap <= Math.max(260, L * 0.12);
  if (!fieldQueued) return;

  // A direção dá o aviso quando o incidente está limpo e todo o pelotão já formou a fila; não há volta mínima artificial.
  const reference = Math.max(ld.dist, SC.dist);
  const nextControlLine = (Math.floor(reference / L) + 1) * L;
  SC.endDist = Math.min(nextControlLine, LAPS * L + 1);
  SC.releaseArmed = true;
  radio('Safety Car in nesta volta. Relargada na linha.', 'sc', 8);
  showMsg('SAFETY CAR IN THIS LAP', 2.6);
}
function stepSC(dt) {
  if (!SC.active) return;
  const ld = leaderR();
  // Se todos terminaram (ou não há carro ativo), encerra sem deixar o SC preso.
  if (!ld) { retractSC(); return; }
  updateSafetyCarClearance(dt, ld);
  if (SC.out) {
    const gapL = SC.dist - ld.dist;
    SC.dist += (gapL > 160 ? SC_V * 0.65 : SC_V) * dt;
    if (SC.releaseArmed && SC.dist >= SC.endDist + PITL.A0 - 25) {
      SC.out = false;
      radio('Safety car entrando nos boxes. Mantenham posição até a linha.', 'sc', 8);
    }
    sampleTrack(SC.dist, T);
    scCar.g.position.set(T.x, groundH(T.x, T.z), T.z);
    scCar.g.rotation.y = Math.atan2(T.tx, T.tz);
    SC.blink += dt;
    const on = ((SC.blink * 5) | 0) % 2 === 0;
    scCar.lb[0].visible = on; scCar.lb[1].visible = !on;
  }
  scCar.g.visible = SC.out;
  if (!SC.out && ld.dist >= SC.endDist) { retractSC(); return; }

  // Pelotão em fila: cada IA segue quem está à frente (ou o Safety Car).
  const slowP = Math.hypot(player.vx, player.vz) < 10;
  const field = racers.filter(r => !r.finished && !(r.pitT > 0) && !r.pitting && !(r.stallT > 0) && !(r === player && slowP)).sort((a, b) => b.dist - a.dist);
  let prevD = SC.out ? SC.dist : null, prevV = SC_V, first = true;
  for (const r of field) {
    if (r !== player) {
      if (prevD == null) r.scV = SC_V;
      else r.scV = clamp(prevV + (prevD - r.dist - (first && SC.out ? 30 : 14)) * 0.8, 4, 80);
    }
    prevD = r.dist;
    prevV = r === player ? Math.hypot(player.vx, player.vz) : r.v;
    first = false;
  }
  for (const a of ais) if (a.finished || a.pitT > 0 || a.pitting) a.scV = null;

  // O jogador não pode ganhar posição nem ultrapassar o Safety Car durante a neutralização.
  if (SC.penCd > 0) SC.penCd -= dt;
  const rk = rankOf(player);
  if ((rk < SC.pPos || (SC.out && player.dist > SC.dist - 4)) && SC.penCd <= 0 && !player.pitting) {
    SC.pen += 5; SC.penCd = 6;
    radio('Ultrapassagem sob safety car. Cinco segundos de punição.', 'scpen', 5);
    showMsg('+5 s DE PUNIÇÃO', 3);
  }
  SC.pPos = rk;
}

// ---------------------------------------------------------------- QUALIFYING
const QUALI = {active:false,session:1,timeLeft:0,phase:'idle',times:{},sess:{},rounds:[],eliminated:new Set(),laps:new Map(),pending:new Set(),field:[],finalTimes:{},breakLeft:0,grace:0,attempted:new Set(),playerSectors:[],playerAttempts:0};
var qualiMode = (() => { try { const v=+localStorage.getItem('apex_qmode'); return Number.isInteger(v)&&v>=0&&v<=2?v:0; } catch(e){return 0;} })();
const qDur=i=>QUALIFYING_FORMATS[qualiMode][i];
const qName=()=>qualiMode===2?'VOLTA LANÇADA':'Q'+QUALI.session;
const QUALI_ELIM=[4,2,0];
function qualiResetRound(){
  QUALI.sess=Object.create(null);QUALI.laps=new Map(QUALI.field.map(n=>[n,createQualiLap()]));QUALI.pending.clear();QUALI.attempted.clear();
  bestLap=Infinity;secBest=Array(NSEC).fill(Infinity);secFastest=Array(NSEC).fill(Infinity);secStart=0;lastSecTime=-1;lastSecIdx=-1;pbT=0;
  for(const r of racers){r._v66Best=Infinity;r._v66LapStart=null;r._v66LapIndex=Math.floor(r.dist/L);r.timePenalty=0;r.trackLimitWarnings=0;r._trackExitEvent=null;}
}
function startQuali(){
  if(apxNet.connected||apxNet.raceStarted){apxNetShowPanel(true);return;}
  raceMode='quali';QUALI.active=false;QUALI_NEXT_GRID=null;startRace();
  QUALI.active=true;QUALI.session=1;QUALI.phase='run';QUALI.timeLeft=qDur(0);QUALI.times=Object.create(null);QUALI.rounds=[];QUALI.eliminated.clear();QUALI.field=racers.map(r=>r.name);QUALI.finalTimes={};QUALI.playerSectors=Array(NSEC).fill(Infinity);QUALI.playerAttempts=0;
  window.__apxSpawnTimedBox?.('quali');qualiResetRound();
  const b=$('qualiBanner');if(b)b.style.display='flex';updateQualiBanner();radio(qName()+' iniciada. Saia do box para abrir volta.', 'info',8);
}
function qualiInvalidate(r,reason){
  const lap=QUALI.laps.get(r.name);if(!lap||!invalidateQualiLap(lap,reason))return;
  if(r===player){showMsg('VOLTA INVALIDADA · '+reason,2.8);audio.beep(420,.12,.06);}
  if(QUALI.phase==='flag'){QUALI.pending.delete(r.name);lap.start=null;}
}
function qualiCross(r,onLane,forward){
  if(!QUALI.active||!['run','flag'].includes(QUALI.phase)||QUALI.eliminated.has(r.name))return;
  const lap=QUALI.laps.get(r.name);if(!lap)return;
  if(qualiMode===2&&QUALI.attempted.has(r.name)||QUALI.phase==='flag'&&!QUALI.pending.has(r.name))return;
  const result=crossQualiLine(lap,{now:clock,dist:r.dist,length:L,maxSpeed:VMAX,canStart:QUALI.phase==='run'&&(qualiMode!==2||lap.start===null),onTrack:!onLane&&!raceControlCarFullyOutside(r,r===player?r.idx:r.i),forward});
  if(result.kind==='ignored')return;
  if(result.kind==='valid'||result.kind==='invalid'){
    if(r===player)QUALI.playerAttempts++;
    QUALI.pending.delete(r.name);QUALI.attempted.add(r.name);
    if(storeQualiTime(QUALI.sess,r.name,result)){
      storeQualiTime(QUALI.times,r.name,result);r._v66Best=QUALI.sess[r.name];
      if(r===player){bestLap=QUALI.sess[r.name];result.sectors.forEach((v,i)=>{if(Number.isFinite(v)&&v>0){secBest[i]=Math.min(secBest[i],v);QUALI.playerSectors[i]=Math.min(QUALI.playerSectors[i],v);}});showMsg('VOLTA VÁLIDA · '+fmtTime(result.seconds),2.4);}
    }else if(r===player)showMsg('VOLTA INVALIDADA · '+result.reason,2.6);
    if(qualiMode===2)lap.start=null;
  }
  if(r===player){if(result.kind!=='outlap')r.lap++;else if(!r.lap)r.lap=1;lapStart=raceTime;}
}
function qualiAIProgress(a){
  const lapIndex=Math.floor(a.dist/L);if(lapIndex>a._v66LapIndex)qualiCross(a,a.pitting||a.pitT>0,a.v>0);
  a._v66LapIndex=lapIndex;
}
function updateQualiBanner(){
  const ss=$('qualiSess'),qt=$('qualiTimer'),qi=$('qualiInfo'),skip=$('qualiSkip');
  const remaining=QUALI.phase==='break'?QUALI.breakLeft:QUALI.phase==='flag'?QUALI.grace:QUALI.timeLeft;
  const total=Math.max(0,Math.ceil(remaining));
  const label=QUALI.phase==='break'?'INTERVALO · '+qName():QUALI.phase==='flag'?qName()+' · BANDEIRADA':qName();
  const lap=QUALI.laps.get(player.name);const info=QUALI.phase==='break'?'Próxima etapa em breve':QUALI.eliminated.has(player.name)?'ELIMINADO · acompanhe a sessão':QUALI.phase==='flag'?QUALI.pending.size+' voltas em andamento · limite de retorno':lap?.invalid?'VOLTA INVALIDADA':lap?.start!=null?'VOLTA RÁPIDA':(QUALI.field.length-QUALI.eliminated.size)+' carros · OUT LAP';
  const timer=Math.floor(total/60)+':'+String(total%60).padStart(2,'0');
  if(ss&&ss.textContent!==label)ss.textContent=label;if(qt&&qt.textContent!==timer)qt.textContent=timer;if(qi&&qi.textContent!==info)qi.textContent=info;
  if(skip)skip.hidden=QUALI.phase!=='break';
  window.__apxQualiEngineering?.();
}
function stepQuali(dt){
  if(!QUALI.active||state!==ST.PLAYING)return;
  if(QUALI.phase==='break'){
    QUALI.breakLeft=Math.max(0,QUALI.breakLeft-dt);
    if(QUALI.breakLeft===0){QUALI.phase='run';QUALI.timeLeft=qDur(QUALI.session-1);clearKeys();window.__apxSpreadTimedAI?.();for(const a of ais)a._v66LapIndex=Math.floor(a.dist/L);radio(qName()+' iniciada.','info',6);}
  }else if(QUALI.phase==='run'){
    QUALI.timeLeft=Math.max(0,QUALI.timeLeft-dt);
    if(QUALI.timeLeft===0){
      QUALI.phase='flag';QUALI.grace=240;
      QUALI.pending=new Set(QUALI.field.filter(n=>!QUALI.eliminated.has(n)&&QUALI.laps.get(n)?.start!=null&&!QUALI.laps.get(n).invalid));
      radio('Bandeirada na '+qName()+'. Conclua a volta já iniciada.','info',6);
    }
  }else if(QUALI.phase==='flag'){
    QUALI.grace=Math.max(0,QUALI.grace-dt);
    if(!QUALI.pending.size||QUALI.grace===0)endQualiSession();
  }
  updateQualiBanner();
}
function endQualiSession(){
  const eligible=QUALI.field.filter(n=>!QUALI.eliminated.has(n));
  const last=QUALI.session>=QUALIFYING_FORMATS[qualiMode].length;
  if(last){endQuali(rankQuali(eligible,QUALI.sess));return;}
  const result=knockout(eligible,QUALI.sess,QUALI_ELIM[QUALI.session-1]);
  QUALI.rounds.push({session:QUALI.session,times:{...QUALI.sess},eliminated:result.eliminated,order:result.order});
  for(const n of result.eliminated){QUALI.eliminated.add(n);QUALI.finalTimes[n]=QUALI.sess[n]??Infinity;}
  const previous=qName();QUALI.breakLeft=QUALIFYING_BREAKS[QUALI.session-1];QUALI.session++;QUALI.phase='break';QUALI.timeLeft=qDur(QUALI.session-1);
  clearKeys();window.__apxSpawnTimedBox?.('quali');qualiResetRound();
  showMsg(previous+' ENCERRADA · '+(QUALI.eliminated.has(player.name)?'ELIMINADO':'AVANÇOU')+'<br><small>Intervalo antes da '+qName()+'</small>',6);
  radio('Fim da '+previous+'. '+result.eliminated.join(', ')+' eliminados.','info',8);
}
function endQuali(order){
  if(!QUALI.active)return;
  QUALI.rounds.push({session:QUALI.session,times:{...QUALI.sess},eliminated:[],order});
  for(const n of order)QUALI.finalTimes[n]=QUALI.sess[n]??Infinity;
  QUALI_NEXT_GRID=finalQualiOrder(order,QUALI.rounds.slice(0,-1));window._champPole=QUALI_NEXT_GRID[0];
  QUALI.active=false;QUALI.phase='done';clearKeys();const b=$('qualiBanner');if(b)b.style.display='none';
  const pos=QUALI_NEXT_GRID.indexOf(player.name)+1;showMsg('CLASSIFICAÇÃO ENCERRADA · P'+pos,3);
  function completeQuali(){if(state===ST.PAUSED){sessionLifecycle.later(completeQuali,500);return;}if(state===ST.PLAYING&&!QUALI.active&&QUALI.phase==='done'&&QUALI_NEXT_GRID){
    const grid=QUALI_NEXT_GRID.slice();
    if(window._champRace){raceMode='race';startRace();}
    else {apxSnapshot('quali');toMenu();QUALI_NEXT_GRID=grid;apxGo('results');}
  }}
  sessionLifecycle.later(() => { if (state === ST.PLAYING && !QUALI.active) completeQuali(); else if(state===ST.PAUSED)sessionLifecycle.later(completeQuali,500); },3000);
}

// showUI já foi atualizada acima para suportar ST_TEAM (10) e ST_REMAP (11)

// ---------------------------------------------------------------- WIRING DE BOTÕES
$('btnStart').removeEventListener('click', startRace);
$('btnStart').addEventListener('click', () => { state = ST_TEAM; showUI(); });

// modo no teamSelect
const modeButtons = document.querySelectorAll('#optMode button');
modeButtons.forEach(b => b.addEventListener('click', () => {
  modeButtons.forEach(x => x.classList.toggle('sel', x === b));
  raceMode = b.dataset.v;
}));

$('btnTeamOk').addEventListener('click', () => {
  try { applyTeamToPlayer(); } catch(e) { console.error('[F1] applyTeamToPlayer:', e); }
  try {
    if (raceMode === 'quali') startQuali();
    else startRace();
  } catch(e) { console.error('[F1] startRace/startQuali:', e); alert('Erro ao iniciar: ' + e.message); }
});
$('btnRemap').addEventListener('click', () => { state = ST_REMAP; showUI(); });
$('btnRemapOk').addEventListener('click', () => { state = ST.PAUSED; showUI(); });

// ---------------------------------------------------------------- CARRO GLB
// McLaren MCL60 F1 2023 (Sketchfab by Redgrund, CC-BY) — texturas removidas, cor papaya laranja
// Coloque mclaren_clean.glb na mesma pasta que este HTML

// Esconde a geometria procedural do carro (pneus, asas, carenagem) e mantém
// sons gravados: motor F1 onboard (Djsapa, Motion Array, grátis) e pneu (audible-edge, CC-BY 3.0)



// sons: torcida (Gregor Quendel, CC-BY 4.0), chiado de rádio (OpenGameArt, CC0); modelos: capacete (OpenGameArt), mecânico Y Bot e animações (Mixamo)






 // V5.3 fallback preservado
 // F1 modular enviado pelo usuário
 // Mecânico modular enviado pelo usuário   // F1 2026 Release Car (Nimaxo, CGTrader, grátis)


// ---------------------------------------------------------------- Volante F1 (GLB enviado) com tela de dados
let wheelGltf = null, wheelRigObj = null;

// Halo visto de dentro do cockpit: arco e pilar central, translúcidos (só na câmera cockpit)
// posição do olho e do volante por modelo (o F1 2026 é mais baixo e já tem halo)
const haloU = { inv: { value: new THREE.Matrix4() }, on: { value: 0 } };
// Shader dos carros, no espaço do próprio carro: halo translúcido (só cockpit do jogador) e ponta da asa dianteira cortada pelo dano
function carShaderMat(mesh, model) {
  const m = mesh.material;
  const u = { m2c: { value: new THREE.Matrix4() }, halo: { value: 0 }, dL: { value: 0 }, dR: { value: 0 } };
  model.updateMatrixWorld(true);
  u.m2c.value.copy(model.matrixWorld).invert().multiply(mesh.matrixWorld);
  m.userData.carU = u;
  m.onBeforeCompile = sh => {
    sh.uniforms.uM2C = u.m2c; sh.uniforms.uHaloOn = u.halo; sh.uniforms.uDmgL = u.dL; sh.uniforms.uDmgR = u.dR;
    sh.vertexShader = 'uniform mat4 uM2C;\nvarying vec3 vCarP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vCarP = (uM2C * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform float uHaloOn;\nuniform float uDmgL;\nuniform float uDmgR;\nvarying vec3 vCarP;\n' + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vCarP.z > (abs(vCarP.x) > 0.4 ? 1.32 : 1.55) && vCarP.y < 0.5) { float dd = vCarP.x < 0.0 ? uDmgL : uDmgR; if (dd > 0.02 && abs(vCarP.x) > 0.74 - dd * 0.56) discard; }')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  if (uHaloOn > 0.5 && vCarP.y > 0.6 && vCarP.z > -0.25 && vCarP.z < 0.68 && abs(vCarP.x) < (vCarP.z > 0.55 ? 0.07 : 0.34)) gl_FragColor.a *= 0.28;');
  };
  m.customProgramCacheKey = () => 'carfx';
  m.needsUpdate = true;
  return u;
}
function apxNamedPart(mesh, pattern, root) {
  for (let n = mesh; n && n !== root; n = n.parent) if (pattern.test(n.name || '')) return true;
  return false;
}
const apxFloorPart = /^(floor(?:_edge_scroll_(?:left|right))?|diffuser)(?:_\d+)?$/i;
const apxHaloPart = /^halo(?:_\d+)?$/i;
function carFxList(car) {
  const m = car.glbModel; if (!m) return null;
  if (car._fxModel !== m) {
    car._fxModel = m; car._fx = [];
    m.traverse(o => {
      if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
      let q = o; while (q && q !== m) { if (q.name === 'f1axle' || q.name === 'seatedDriver') return; q = q.parent; }
      if (m.userData.apxModularF1 && apxNamedPart(o, apxFloorPart, m)) return;
      car._fx.push(o);
    });
  }
  return car._fx;
}
function updateCarFx(car, halo, dL, dR) {
  if(car.glbModel?.userData.apxModularF1){
    const model=car.glbModel, fade=!!halo;
    if(car._v611HaloModel!==model){
      car._v611HaloModel=model;car._v611HaloMeshes=[];car._v611HaloFade=null;
      const root=model.getObjectByName('halo');
      if(root)root.traverse(o=>{if(!o.isMesh)return;o.material=Array.isArray(o.material)?o.material.map(m=>ownedResources.own(model,m.clone())):ownedResources.own(model,o.material.clone());car._v611HaloMeshes.push(o);});
    }
    if(car._v611HaloFade!==fade){
      car._v611HaloFade=fade;
      for(const o of car._v611HaloMeshes){for(const m of (Array.isArray(o.material)?o.material:[o.material])){m.transparent=fade;m.opacity=fade?.16:1;m.depthWrite=!fade;m.depthTest=true;m.needsUpdate=true;}
        o.castShadow=!fade;o.renderOrder=fade?4:0;}
    }return;
  } // no legacy shader cutting tires and body
  const list = carFxList(car); if (!list) return;
  for (const o of list) {
    let u = o.material.userData.carU;
    if (!u || o.material.userData.carOwner !== car._fxModel.uuid || typeof o.material.onBeforeCompile !== "function" || !o.material.userData.carU.m2c.value.isMatrix4) {   // material próprio por carro (o dano é de cada um)
      const nm = o.material.clone(); delete nm.userData.carU; nm.userData.carOwner = car._fxModel.uuid;
      const bm = _baseMap.get(o.material); if (bm) _baseMap.set(nm, bm);
      o.material = nm; u = carShaderMat(o, car._fxModel);
    }
    // No GLB modular, só a malha do halo entra na fila transparente.
    // Assoalho, pneus, carroceria e asas não herdam o efeito da câmera.
    const fade = !!halo && (!car._fxModel.userData.apxModularF1 || apxNamedPart(o, apxHaloPart, car._fxModel));
    u.halo.value = fade ? 1 : 0; u.dL.value = dL; u.dR.value = dR;
    if (o.material.transparent !== fade) { o.material.transparent = fade; o.material.needsUpdate = true; }
  }
}
function updateHaloFade(car, on) {
  for (const r of racers) updateCarFx(r.car, r.car === car && on ? 1 : 0, r.dmgL || 0, r.dmgR || 0);
}
function cockpitCfg() {
  if (CAR_MODEL === 'f26' && typeof f26Gltf !== 'undefined' && f26Gltf) return { eye: 0.91, back: -0.39, look: 0.57, wheel: [0, 0.56, 0.337], ws: 0.82, halo: false };
  return { eye: 0.87, back: -0.18, look: 0.60, wheel: [0, 0.66, 0.42], ws: 1, halo: true };
}
function makeCockpitHalo(group) {
  const m = new THREE.MeshStandardMaterial({ color: 0x2a2d34, roughness: 0.4, metalness: 0.2, transparent: true, opacity: 0.62, depthWrite: false, depthTest: false });
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const hoop = new THREE.CatmullRomCurve3([V(-0.3, 0.76, -0.26), V(-0.28, 0.94, 0.02), V(-0.17, 0.985, 0.3), V(0, 0.995, 0.41), V(0.17, 0.985, 0.3), V(0.28, 0.94, 0.02), V(0.3, 0.76, -0.26)]);
  const pyl = new THREE.CatmullRomCurve3([V(0, 0.995, 0.41), V(0, 0.9, 0.56), V(0, 0.76, 0.7), V(0, 0.66, 0.8)]);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TubeGeometry(hoop, 48, 0.042, 12, false), m));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(pyl, 16, 0.032, 10, false), m));
  g.traverse(o => { o.renderOrder = 50; o.frustumCulled = false; }); g.visible = false; group.add(g);
  return g;
}
function wheelRig() {
  if (wheelRigObj || !wheelGltf) return wheelRigObj;
  const T = THREE, pivot = new T.Group();
  pivot.position.set(0, 0.66, 0.42); pivot.rotation.x = 0.42;     // mesma posição do volante procedural
  const face = new T.Group(); face.rotation.y = Math.PI; pivot.add(face);  // tela voltada para o piloto (-z)
  const inner = wheelGltf.scene.clone(true);
  const materials=createWheelMaterials(inner);
  const repaired=repairWheelGeometry(inner);
  const opt=wheelGltf.asset?.extras?.apexWheelOptimization;
  window.__APEX_MODEL_DIAG.wheelRepair=repaired+(opt?.repairedVertices||0);
  cockpitBudget.sourceTriangles=opt?.sourceTriangles||0;cockpitBudget.triangles=opt?.triangles||0;
  const b = new T.Box3().setFromObject(inner), c = b.getCenter(new T.Vector3());
  const wrap = new T.Group(); wrap.scale.setScalar(0.34 / Math.max(0.001, b.max.x - b.min.x));
  inner.position.set(-c.x, -c.y, -c.z); wrap.add(inner); face.add(wrap);
  const cv = document.createElement('canvas'); cv.width = 768; cv.height = 461;
  const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.generateMipmaps=false; tex.minFilter=T.LinearFilter; tex.anisotropy=1;
  // Painel digital aplicado sobre a área LCD real do GLB, sem deformar o aro ou cobrir a moldura.
  // O asset original tem a tela centrada em y≈0.378; o fallback antigo usa o posicionamento legado.
  const hasNativeDisplay = !!inner.getObjectByName('Plane.014_screen_0');
  const displayW = hasNativeDisplay ? 1.30 : 1.45;
  const displayH = hasNativeDisplay ? 0.78 : 0.81;
  const scr = new T.Mesh(new T.PlaneGeometry(displayW, displayH), new T.MeshBasicMaterial({
    map: tex, toneMapped: false, side: T.DoubleSide, depthWrite: false
  }));
  scr.name = 'ApexDynamicWheelDisplay';
  scr.position.set(0, hasNativeDisplay ? 0.378 : 0.47, hasNativeDisplay ? 0.058 : 0.06);
  scr.renderOrder = 80; scr.frustumCulled = false; inner.add(scr);
  let arms;
  { // mãos do piloto nas empunhaduras; ombros fixos e cotovelos articulados
    let suitHex = 0xb3121a; try { const td = TEAM_DEF[selectedTeam]; suitHex = td.primary === 0x1a1a2e ? td.accent : td.primary; } catch (e) {}
    // luva escura e macacão na cor da equipe: branco puro estourava na luz e virava mancha
    const glove = new T.MeshStandardMaterial({ color: new T.Color(suitHex).multiplyScalar(0.62), roughness: 0.7 }), suit = new T.MeshStandardMaterial({ color: suitHex, roughness: 0.85 });
    window.__suitMat = suit; window.__gloveMat = glove;
    for (const sx of [-1, 1]) {
      // luva: palma sobre o aro + dedos envolvendo a parte da frente, pulso ligado ao braço
      const hand = new T.Group(); hand.position.set(sx * 0.152, -0.005, -0.035); hand.rotation.z = sx * 0.25; pivot.add(hand);
      const palm = new T.Mesh(new T.SphereGeometry(1, 12, 10), glove); palm.scale.set(0.034, 0.03, 0.03); hand.add(palm);
      for (let f = 0; f < 4; f++) {
        const fg = new T.Mesh(new T.CapsuleGeometry(0.0065, 0.024, 3, 6), glove);
        fg.rotation.x = Math.PI / 2; fg.position.set(-sx * 0.012, 0.02 - f * 0.011, 0.03); hand.add(fg);
      }

    }
    arms=createCockpitArms(T,pivot,suit);
  }
  const rearParts=[];inner.traverse(node=>{if(/^Circle004_connector(?:2)?_0$/.test(node.name.replace(/\./g,'')))rearParts.push({node,visible:node.visible});});
  wheelRigObj = { pivot, ctx: cv.getContext('2d'), tex, scr,rearParts,materials,arms };
  return wheelRigObj;
}
// Volante McLaren de alta fidelidade fornecido no handoff (Sketchfab, CC BY 4.0).
// A versão otimizada anterior permanece como fallback para máquinas/navegadores mais limitados.


// ---------------------------------------------------------------- Modelos enviados: F1 (carro) e piloto sentado
let f1Template = null, driverTemplate = null;
// Carro F1: 4.2 de comprimento, apoiado em y=0. Partes azuis viram 'body' (recebem a cor do time).
var animAxV = null, _steerQ = new THREE.Quaternion(), _upV = new THREE.Vector3(0, 1, 0);
function prepF1Model(gltf) {
  const model = gltf.scene;
  const box0 = new THREE.Box3().setFromObject(model);
  model.scale.setScalar(4.2 / Math.max(0.001, box0.max.z - box0.min.z));
  const wrap = new THREE.Group(); wrap.add(model);
  const box1 = new THREE.Box3().setFromObject(wrap);
  const cx = (box1.min.x + box1.max.x) / 2, cz = (box1.min.z + box1.max.z) / 2;
  model.position.set(-cx, -box1.min.y, -cz);
  wrap.updateMatrixWorld(true);
  for (const nm of ['Car001_1', 'Car002_2', 'Car.001_1', 'Car.002_2']) {     // eixos dianteiro e traseiro (cada um com as duas rodas)
    const ax = model.getObjectByName(nm); if (!ax || ax.parent.name === 'f1axle') continue;
    const c = new THREE.Box3().setFromObject(ax).getCenter(new THREE.Vector3());
    const pv = new THREE.Group(); pv.name = 'f1axle'; ax.parent.add(pv);
    pv.position.copy(ax.parent.worldToLocal(c.clone())); pv.updateMatrixWorld(true); pv.attach(ax);
    const q = new THREE.Quaternion(); pv.parent.getWorldQuaternion(q); const axv = new THREE.Vector3(1, 0, 0).applyQuaternion(q.invert()).normalize(); pv.userData.axis = [axv.x, axv.y, axv.z];   // eixo lateral do carro no espaço do pivô
  }
  { const sd = makeSeatedDriver(); if (sd) wrap.add(sd); }   // capacete (ou piloto antigo) sentado no cockpit
  model.traverse(o => {
    if (!o.isMesh || !o.material) return;
    o.castShadow = true; o.receiveShadow = false;
    o.material = o.material.clone();
    const c = o.material.color;
    if (c && c.b > c.r + 0.08 && c.b > c.g + 0.05) o.userData.part = 'body';
  });
  return wrap;
}
function f1Tpl() { return f1Template || (f1Template = prepF1Model(f1Gltf)); }
// Capacete do piloto (GLB do OpenGameArt), com a pintura original e escondido na cockpit; cai no piloto antigo se o capacete não carregar
function makeSeatedDriver() {
  if (helmetGltf) {
    const hm = helmetGltf.scene.clone(true); hm.name = 'seatedDriver';
    const hb = new THREE.Box3().setFromObject(hm), hd = Math.max(0.01, hb.max.x - hb.min.x, hb.max.y - hb.min.y, hb.max.z - hb.min.z);
    hm.scale.setScalar(0.26 / hd); hm.position.set(0, 0.62, -0.02);   // ~26 cm; altura dos olhos ~0,68 m
    hm.rotation.y = Math.PI;                  // a viseira do modelo aponta para -z; o carro anda para +z
    hm.traverse(o => { if (o.isMesh) { o.castShadow = true; o.material = o.material.clone(); } });   // mantém a pintura original
    return hm;
  }
  if (driverGltf) {
    const d = driverGltf.scene.clone(true); d.name = 'seatedDriver'; d.scale.setScalar(0.55); d.position.set(-0.33, -0.14, 0.38);
    d.traverse(o => { if (o.isMesh) o.castShadow = true; }); return d;
  }
  return null;
}
let f1Gltf = null, driverGltf = null, helmetGltf = null;

// ---------------------------------------------------------------- Carro "Apex Rush" (handoff, procedural)

// Apex Rush V9 — pacote de detalhes aero/mecânicos compartilhado pelos modelos 3D.
// Geometrias leves e compartilhadas: acrescentam leitura de suspensão, asas e difusor
// sem tocar na simulação, nos pivôs das rodas ou no sistema de câmera.
function addF1V9Details(root, bounds, wheelPivots = []) {
  if (!root || root.userData.apxV9DetailPack) return;
  const T = THREE;
  const size = bounds.getSize(new T.Vector3());
  const width = Math.max(1.35, size.x);
  const length = Math.max(3.8, size.z);
  const height = Math.max(0.58, size.y);
  const baseY = bounds.min.y;
  const frontZ = bounds.max.z;
  const rearZ = bounds.min.z;
  const carbon = new T.MeshStandardMaterial({ color: 0x11151b, roughness: 0.62, metalness: 0.42 });
  const carbonEdge = new T.MeshStandardMaterial({ color: 0x272d36, roughness: 0.48, metalness: 0.58 });
  const metal = new T.MeshStandardMaterial({ color: 0x7e8793, roughness: 0.34, metalness: 0.86 });
  const accent = new T.MeshStandardMaterial({ color: 0xb9b1ff, roughness: 0.38, metalness: 0.24 });
  const brake = new T.MeshStandardMaterial({ color: 0x873d34, roughness: 0.46, metalness: 0.38 });
  const pack = new T.Group(); pack.name = 'ApexRush_V9_AeroMechanicalPack'; pack.userData.apxV9DetailPack = true;
  root.add(pack);
  const box = (name, mat, x, y, z, sx, sy, sz, parent = pack) => {
    const m = new T.Mesh(new T.BoxGeometry(sx, sy, sz), mat);
    m.name = name; m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const rod = (name, a, b, radius = 0.014, mat = carbonEdge, parent = pack) => {
    const d = b.clone().sub(a), len = d.length();
    if (len < 0.025) return null;
    const m = new T.Mesh(new T.CylinderGeometry(radius * 0.82, radius, len, 8), mat);
    m.name = name; m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
    m.castShadow = true; parent.add(m); return m;
  };
  // Asa dianteira em camadas, com endplates e pequenos suportes do nariz.
  const fw = width * 1.045, fwY = baseY + height * 0.115, fwZ = frontZ - length * 0.085;
  box('V9_FrontWing_MainPlane', carbonEdge, 0, fwY, fwZ, fw, 0.034, 0.27);
  box('V9_FrontWing_FlapA', accent, 0, fwY + 0.052, fwZ + 0.105, fw * 0.91, 0.018, 0.115);
  box('V9_FrontWing_FlapB', carbon, 0, fwY + 0.083, fwZ + 0.185, fw * 0.82, 0.014, 0.075);
  for (const side of [-1, 1]) {
    const x = side * fw * 0.475;
    box('V9_FrontWing_Endplate', carbon, x, fwY + 0.105, fwZ + 0.025, 0.032, 0.245, 0.39);
    rod('V9_NoseWingStay', new T.Vector3(side * 0.12, fwY + 0.025, fwZ + 0.19), new T.Vector3(side * 0.18, baseY + height * 0.39, frontZ - length * 0.22), 0.012, metal);
  }
  // Asa traseira: plano principal, flap superior e placas laterais mais legíveis.
  const rw = width * 0.73, rwY = baseY + height * 0.78, rwZ = rearZ + length * 0.075;
  box('V9_RearWing_MainPlane', carbonEdge, 0, rwY, rwZ, rw, 0.035, 0.24);
  box('V9_RearWing_UpperFlap', accent, 0, rwY + 0.075, rwZ + 0.105, rw * 0.93, 0.02, 0.12);
  for (const side of [-1, 1]) {
    box('V9_RearWing_Endplate', carbon, side * rw * 0.485, rwY - 0.015, rwZ + 0.015, 0.035, height * 0.62, 0.34);
    box('V9_RearWing_LowerLouvre', metal, side * rw * 0.49, rwY - 0.11, rwZ + 0.12, 0.04, 0.012, 0.16);
  }
  // Shark-fin discreta, bordas do assoalho e cinco strakes do difusor.
  box('V9_EngineSharkFin', carbon, 0, baseY + height * 0.66, rearZ + length * 0.34, 0.026, height * 0.34, length * 0.30);
  box('V9_FloorEdge_L', carbon, -width * 0.31, baseY + height * 0.09, 0, 0.028, 0.065, length * 0.56);
  box('V9_FloorEdge_R', carbon, width * 0.31, baseY + height * 0.09, 0, 0.028, 0.065, length * 0.56);
  for (let i = -2; i <= 2; i++) {
    box('V9_DiffuserStrake', carbonEdge, i * width * 0.075, baseY + height * 0.105, rearZ + length * 0.105, 0.018, height * 0.20, length * 0.105);
  }
  // Grelhas de refrigeração e entradas laterais dos sidepods.
  for (const side of [-1, 1]) {
    const sx = side * width * 0.315, ventY = baseY + height * 0.34, ventZ = rearZ + length * 0.49;
    box('V9_Sidepod_Inlet', carbon, sx, ventY, ventZ + 0.13, 0.035, height * 0.12, 0.28);
    for (let i = 0; i < 4; i++) {
      const l = box('V9_Sidepod_CoolingLouvre', carbonEdge, sx + side * 0.012, ventY + height * 0.075, ventZ + i * 0.075, 0.04, 0.012, 0.052);
      l.rotation.z = side * -0.13;
    }
  }
  // Suspensão exposta: braços triangulados nos quatro cantos, ancorados nos centros reais das rodas.
  const fallbackWheels = [];
  if (!wheelPivots.length) {
    for (const side of [-1, 1]) for (const z of [frontZ - length * 0.22, rearZ + length * 0.22]) {
      fallbackWheels.push({ position: new T.Vector3(side * width * 0.39, baseY + height * 0.20, z) });
    }
  }
  const pivots = wheelPivots.length ? wheelPivots : fallbackWheels;
  const v10WheelPoints = [];
  const v10UnitY = new T.Vector3(0, 1, 0);
  pivots.forEach((wp, i) => {
    const p = wp.position, side = Math.sign(p.x) || (i % 2 ? 1 : -1), isFront = p.z > 0;
    const label = (isFront ? 'F' : 'R') + (side > 0 ? 'R' : 'L');
    const nodeName = wp.name || ('ApexRush_V10_DummyWheel_' + label);
    wp.name = nodeName;
    const innerX = side * width * 0.19, y = p.y;
    const upperInner = new T.Vector3(innerX, y + height * 0.15, p.z + (isFront ? -0.15 : 0.15));
    const lowerInner = new T.Vector3(innerX, y - height * 0.09, p.z + (isFront ? 0.17 : -0.17));
    const upperOuter = new T.Vector3(p.x - side * width * 0.055, y + 0.02, p.z);
    const lowerOuter = new T.Vector3(upperOuter.x, y - 0.055, p.z + 0.045);
    const tieInner = new T.Vector3(side * width * 0.23, y + 0.055, p.z - 0.20);
    const tieOuter = new T.Vector3(p.x - side * width * 0.10, y + 0.015, p.z - 0.045);
    v10WheelPoints.push({ name: nodeName, label, x: p.x, y: p.y, z: p.z, side, front: isFront,
      upperInner: [upperInner.x, upperInner.y, upperInner.z], lowerInner: [lowerInner.x, lowerInner.y, lowerInner.z],
      upperOuter: [upperOuter.x, upperOuter.y, upperOuter.z], lowerOuter: [lowerOuter.x, lowerOuter.y, lowerOuter.z],
      tieInner: [tieInner.x, tieInner.y, tieInner.z], tieOuter: [tieOuter.x, tieOuter.y, tieOuter.z] });
    // Amortecedor telescópico visível: os dois corpos serão reposicionados pela
    // suspensão visual a cada frame, sem participar da simulação física.
    const damperBody = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, 1, 8), metal);
    damperBody.name = 'V10_DamperBody_' + label; pack.add(damperBody);
    const damperPiston = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 1, 8), accent);
    damperPiston.name = 'V10_DamperPiston_' + label; pack.add(damperPiston);
    box('V10_BrakeCaliper_' + label, accent, p.x - side * 0.105, p.y + 0.015, p.z + 0.055, 0.075, 0.105, 0.145);
    rod('V9_Suspension_UpperWishbone_' + label, upperInner, upperOuter, 0.014, metal);
    rod('V9_Suspension_LowerWishbone_' + label, lowerInner, lowerOuter, 0.017, carbonEdge);
    if (isFront) rod('V9_Steering_TieRod_' + label, tieInner, tieOuter, 0.011, metal);
    // Aro externo fino e disco ventilado ficam presos ao conjunto rotativo.
    if (wp.isGroup) {
      const wb = new T.Box3().setFromObject(wp), ws = wb.getSize(new T.Vector3());
      const wheelRadius = Math.max(0.15, Math.max(ws.y, ws.z) * 0.39);
      const wheelWidth = Math.max(0.12, ws.x);
      const ring = new T.Mesh(new T.TorusGeometry(wheelRadius * 0.82, 0.009, 6, 28), metal);
      ring.name = 'V9_Wheel_RimLip'; ring.rotation.y = Math.PI / 2; ring.position.x = side * wheelWidth * 0.47; ring.castShadow = true; wp.add(ring);
      const disc = new T.Mesh(new T.CylinderGeometry(wheelRadius * 0.56, wheelRadius * 0.56, 0.018, 24).rotateZ(Math.PI / 2), brake);
      disc.name = 'V9_Brake_Disc'; disc.position.x = -side * wheelWidth * 0.08; wp.add(disc);
      for (let k = 0; k < 8; k++) {
        const spoke = new T.Mesh(new T.BoxGeometry(0.018, wheelRadius * 0.62, 0.018), carbonEdge);
        spoke.name = 'V9_Wheel_Spoke'; spoke.position.set(side * wheelWidth * 0.48, 0, 0); spoke.rotation.x = k * Math.PI / 4; wp.add(spoke);
      }
      // V28: acabamento do conjunto de freio e cubo; elementos puramente visuais.
      const faceX = side * (wheelWidth * 0.505);
      const lockNut = new T.Mesh(new T.CylinderGeometry(wheelRadius * 0.105, wheelRadius * 0.105, 0.035, 12).rotateZ(Math.PI / 2), accent);
      lockNut.name = 'V28_CenterLockNut'; lockNut.position.set(faceX, 0, 0); wp.add(lockNut);
      const lockCap = new T.Mesh(new T.CylinderGeometry(wheelRadius * 0.055, wheelRadius * 0.055, 0.039, 12).rotateZ(Math.PI / 2), metal);
      lockCap.name = 'V28_CenterLockCap'; lockCap.position.set(faceX + side * 0.012, 0, 0); wp.add(lockCap);
      const ventMat = new T.MeshStandardMaterial({ color: 0x252a31, roughness: 0.8, metalness: 0.18 });
      for (let h = 0; h < 10; h++) {
        const a = h * Math.PI * 2 / 10;
        const hole = new T.Mesh(new T.CylinderGeometry(0.009, 0.009, 0.006, 8).rotateZ(Math.PI / 2), ventMat);
        hole.name = 'V28_DiscVent'; hole.position.set(-side * wheelWidth * 0.075, Math.cos(a) * wheelRadius * 0.39, Math.sin(a) * wheelRadius * 0.39);
        wp.add(hole);
      }
      // Pequenos parafusos no aro externo, sem alterar pivô ou raio de contato.
      const boltMat = new T.MeshStandardMaterial({ color: 0xb8bec8, roughness: 0.3, metalness: 0.9 });
      for (let b = 0; b < 6; b++) {
        const a = b * Math.PI * 2 / 6;
        const bolt = new T.Mesh(new T.SphereGeometry(0.012, 8, 6), boltMat);
        bolt.name = 'V28_RimBolt'; bolt.position.set(faceX, Math.cos(a) * wheelRadius * 0.70, Math.sin(a) * wheelRadius * 0.70);
        wp.add(bolt);
      }
    }
  });
  pack.userData.v10WheelPoints = v10WheelPoints;
  // Atuadores de DRS acompanham o flap traseiro na animação V10.
  box('V10_DRS_Actuator_L', metal, -rw * 0.22, rwY + 0.025, rwZ + 0.045, 0.026, 0.14, 0.026);
  box('V10_DRS_Actuator_R', metal, rw * 0.22, rwY + 0.025, rwZ + 0.045, 0.026, 0.14, 0.026);
  // Pequena luz central de chuva com difusor vermelho.
  const rainLight = new T.Mesh(new T.BoxGeometry(0.075, 0.045, 0.025), new T.MeshBasicMaterial({ color: 0xff3128, toneMapped: false }));
  rainLight.name = 'V9_RearRainLight'; rainLight.position.set(0, baseY + height * 0.20, rearZ + length * 0.045); pack.add(rainLight);
  root.userData.apxV9DetailPack = true;
}

// ---------------------------------------------------------------- Carro F1 2026 (GLB enviado): frente em +z, rodas separadas para girar e esterçar
let f26Gltf = null, f26Template = null;
// Suspensão independente do F1 modular: braços, tirantes e amortecedores separados
// da carroceria e conectados aos pivôs reais de cada roda.
function addApexModularSuspensionLinks(wrap, wheelRefs) {
  const T = THREE;
  const carbon = new T.MeshStandardMaterial({ color: 0x20262d, roughness: 0.58, metalness: 0.62 });
  const alloy = new T.MeshStandardMaterial({ color: 0x353a40, roughness: 0.53, metalness: 0.48 });
  const damper = new T.MeshStandardMaterial({ color: 0x15191f, roughness: 0.43, metalness: 0.55 });
  for (const ref of wheelRefs) {
    const { def, pivot } = ref;
    const side = Math.sign(pivot.position.x) || 1;
    const front = !!def.front;
    const p = pivot.position;
    const inX = side * Math.max(0.19, Math.abs(p.x) * 0.40);
    const zDir = front ? -1 : 1;
    const upperOuter = new T.Vector3(-side * 0.055, 0.105, 0);
    const lowerOuter = new T.Vector3(-side * 0.075, -0.065, 0);
    const makeLink = (name, material, radius, anchor, offset) => {
      const mesh = new T.Mesh(new T.CylinderGeometry(radius, radius, 1, 8), material);
      mesh.name = name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.apxDynamicLink = {
        wheel: def.label, anchor: anchor.toArray(), offset: offset.toArray()
      };
      wrap.add(mesh);
      return mesh;
    };
    // Braços superiores e inferiores em A: dois pontos fixos no monocoque,
    // convergindo para a manga de eixo que acompanha o curso da roda.
    makeLink('AR_' + def.label + '_Wishbone_Upper_Front', carbon, 0.012,
      new T.Vector3(inX, p.y + 0.155, p.z + zDir * 0.19), upperOuter);
    makeLink('AR_' + def.label + '_Wishbone_Upper_Rear', carbon, 0.012,
      new T.Vector3(inX, p.y + 0.155, p.z - zDir * 0.16), upperOuter);
    makeLink('AR_' + def.label + '_Wishbone_Lower_Front', alloy, 0.014,
      new T.Vector3(inX * 1.04, p.y - 0.105, p.z + zDir * 0.18), lowerOuter);
    makeLink('AR_' + def.label + '_Wishbone_Lower_Rear', alloy, 0.014,
      new T.Vector3(inX * 1.04, p.y - 0.105, p.z - zDir * 0.17), lowerOuter);
    // Pushrod/amortecedor: peças sobrepostas em dois estágios para deixar visível o curso.
    const damperUpper = new T.Vector3(inX, p.y + 0.15, p.z + zDir * 0.025);
    const damperLower = new T.Vector3(-side * 0.065, -0.025, zDir * 0.025);
    makeLink('AR_' + def.label + '_Damper_Body', damper, 0.012,
      damperUpper, damperLower);
    makeLink('AR_' + def.label + '_Damper_Piston', alloy, 0.008,
      new T.Vector3(inX, p.y + 0.095, p.z + zDir * 0.025),
      new T.Vector3(-side * 0.065, -0.09, zDir * 0.025));
    if (front) {
      makeLink('AR_' + def.label + '_Steering_TieRod', alloy, 0.009,
        new T.Vector3(side * 0.15, p.y + 0.035, p.z - 0.255),
        new T.Vector3(-side * 0.065, 0.03, -0.045));
    }
  }
}

function updateApexModularSuspensionLinks(car) {
  const links = car && car._apxSuspensionLinks;
  if (!links || !links.length) return;
  const axis = _apxLinkAxis;
  for (const link of links) {
    const pivot = link.pivot;
    if (!pivot) continue;
    const angle = Number(pivot.rotation.y) || 0;
    const c = Math.cos(angle), s = Math.sin(angle);
    const ox = link.offset.x * c + link.offset.z * s;
    const oz = -link.offset.x * s + link.offset.z * c;
    _apxLinkEnd.set(pivot.position.x + ox, pivot.position.y + link.offset.y, pivot.position.z + oz);
    _apxLinkDir.copy(_apxLinkEnd).sub(link.anchor);
    const length = Math.max(0.025, _apxLinkDir.length());
    link.mesh.position.copy(link.anchor).add(_apxLinkEnd).multiplyScalar(0.5);
    link.mesh.quaternion.setFromUnitVectors(axis, _apxLinkDir.normalize());
    link.mesh.scale.y = length;
  }
}
const _apxLinkAxis = new THREE.Vector3(0, 1, 0);
const _apxLinkDir = new THREE.Vector3();
const _apxLinkEnd = new THREE.Vector3();

// V6.11 — continuous, opaque 360-degree rubber carcass. Rim, hub and disc remain original GLB components.
const v611TyreGeometry = new Map();
function v611ClosedTyre(source, front) {
  const T=THREE, half=front?.05683:.07408, radius=.13910854, key=front?'front':'rear';
  let geometry=v611TyreGeometry.get(key);
  if(!geometry){
    const profile=[ [.093,-half*.83],[.103,-half*.99],[.119,-half],[.130,-half*.90],
      [radius*.985,-half*.63],[radius,-half*.32],[radius,half*.32],[radius*.985,half*.63],
      [.130,half*.90],[.119,half],[.103,half*.99],[.093,half*.83],[.091,half*.57],[.091,-half*.57],[.093,-half*.83] ];
    // Lathe's Y axis becomes the axle X; complete cross-section closes the inner bead.
    geometry=new T.LatheGeometry(profile.map(([r,x])=>new T.Vector2(r,x)),48).rotateZ(-Math.PI/2);
    geometry.computeBoundingBox();geometry.computeBoundingSphere();geometry.userData.contactProfile=profile;v611TyreGeometry.set(key,geometry);
  }
  const tyre=new T.Mesh(geometry,new T.MeshStandardMaterial({name:'Rubber | continuous slick',color:0x161719,roughness:.93,metalness:0,side:T.DoubleSide,envMapIntensity:.16}));
  tyre.name=source.name;tyre.position.copy(source.position);tyre.quaternion.copy(source.quaternion);tyre.scale.copy(source.scale);
  tyre.castShadow=true;tyre.receiveShadow=false;tyre.frustumCulled=true;
  const parent=source.parent;parent.add(tyre);parent.remove(source);return tyre;
}
function prepApexModularF1(gltf) {
  const T = THREE, wrap = new T.Group(), model = gltf.scene;
  wrap.name = 'ApexRush_Modular_F1_2026';
  wrap.userData.apxModularF1 = true;
  wrap.add(model);
  wrap.updateMatrixWorld(true);

  // O GLB recebido já está orientado com o nariz em +Z. Normaliza apenas a escala
  // e o ponto de apoio, sem girar ou achatar geometrias individuais.
  let bounds = new T.Box3().setFromObject(wrap);
  const initialSize = bounds.getSize(new T.Vector3());
  if (initialSize.z < 0.001 || initialSize.x < 0.001) throw new Error('Dimensões inválidas no F1 modular');
  const scale = 4.72 / initialSize.z; // V6.9: carro maior e com presença melhor em pista/garagem
  model.scale.multiplyScalar(scale);
  wrap.updateMatrixWorld(true);
  bounds = new T.Box3().setFromObject(wrap);
  model.position.x -= (bounds.min.x + bounds.max.x) * 0.5;
  model.position.y -= bounds.min.y;
  model.position.z -= (bounds.min.z + bounds.max.z) * 0.5;
  wrap.updateMatrixWorld(true);

  // V6.8: normaliza os materiais do GLB para evitar peças sumindo por face culling
  // ou transparência indevida. A carroceria e os pneus ficam opacos nos dois lados,
  // preservando apenas telas/luzes declaradamente translúcidas.
  const apxKeepTransparent = /(screen|lcd|display|glass|visor|light|led)/i;
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = false;
    o.frustumCulled = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const fixed = mats.map(mat => {
      if (!mat) return mat;
      const m = mat.clone();
      const tag = (o.name || '') + ' ' + (m.name || '');
      m.side = T.DoubleSide;
      m.shadowSide = T.DoubleSide;
      m.depthWrite = true;
      m.depthTest = true;
      if (!apxKeepTransparent.test(tag)) {
        m.transparent = false;
        m.opacity = 1;
        m.alphaTest = 0;
        if (!/carbon|decal|sticker/i.test(tag)) m.alphaMap = null;
      }
      m.needsUpdate = true;
      return m;
    });
    o.material = Array.isArray(o.material) ? fixed : fixed[0];
  });

  // O modelo importado tem um volante interno. O cockpit continua usando o
  // wheelRig do Apex Rush, que preserva o volante físico e sua telemetria atuais.
  const importedWheel = model.getObjectByName('steering_wheel');
  const importedSteeringColumn = model.getObjectByName('steering_column');
  if (importedWheel) importedWheel.visible = false;
  // A coluna original do GLB atravessava o volante físico do Apex Rush como uma haste.
  // O volante ativo é o wheelRig separado, então ambos os elementos duplicados ficam ocultos.
  if (importedSteeringColumn) importedSteeringColumn.visible = false;

  const defs = [
    { label: 'FL', group: 'Front_Left_Group', tire: 'wheel_front_left', disc: 'brake_disc_front_left', front: true },
    { label: 'FR', group: 'Front_Right_Group', tire: 'wheel_front_right', disc: 'brake_disc_front_right', front: true },
    { label: 'RL', group: 'Rear_Left_Group', tire: 'wheel_rear_left', disc: 'brake_disc_rear_left', front: false },
    { label: 'RR', group: 'Rear_Right_Group', tire: 'wheel_rear_right', disc: 'brake_disc_rear_right', front: false }
  ];
  const wheelRefs = [];
  for (const def of defs) {
    const assembly = model.getObjectByName(def.group);
    if (!assembly || !assembly.parent) throw new Error('Grupo de roda ausente: ' + def.group);
    const parent = assembly.parent;
    const pivot = new T.Group();
    pivot.name = 'AR_WheelPivot_' + def.label;
    pivot.position.copy(assembly.position);
    pivot.quaternion.copy(assembly.quaternion);
    pivot.scale.copy(assembly.scale);
    parent.add(pivot);
    const spin = new T.Group();
    spin.name = 'AR_WheelSpin_' + def.label;
    pivot.add(spin);
    parent.updateMatrixWorld(true);

    // Pneu, aro, disco e porca giram juntos; pinça fica presa ao suporte.
    for (const child of [...assembly.children]) {
      const n = (child.name || '').toLowerCase();
      if (/^wheel_|^rim_|^centerlock_|^brake_disc_/.test(n)) spin.attach(child);
      else pivot.attach(child);
    }
    parent.remove(assembly);
    wrap.updateMatrixWorld(true);
    wrap.attach(pivot); // pivô passa para o referencial do carro (metros de simulação)
    pivot.updateMatrixWorld(true);

    let tire = spin.getObjectByName(def.tire);
    const disc = spin.getObjectByName(def.disc);
    if (!tire || !disc) throw new Error('Pneu ou disco ausente no conjunto ' + def.label);
    tire=v611ClosedTyre(tire,def.front);
    pivot.userData.apxFront = def.front;
    spin.traverse(o => { if (o.isMesh) o.frustumCulled = true; });
    // V5.6: sem anel luminoso artificial nos pneus. O composto continua
    // identificado pela telemetria/HUD; a lateral do pneu fica limpa e realista.
    wheelRefs.push({ def, pivot, spin, tire, disc, stripe: null, x: pivot.position.x, y: pivot.position.y, z: pivot.position.z });
  }

  for(const name of ['suspension_front','suspension_rear']){const legacy=model.getObjectByName(name);if(legacy)legacy.visible=false;}
  addApexModularSuspensionLinks(wrap, wheelRefs);

  // A flap dianteira também gira em torno de uma articulação transversal real,
  // calculada pelo ponto médio dos dois suportes da cascata.
  const frontAero = model.getObjectByName('Front_Aero_Group');
  const frontFlapMesh = model.getObjectByName('front_wing_flap');
  const frontHingeL = model.getObjectByName('cascade_hanger_left0');
  const frontHingeR = model.getObjectByName('cascade_hanger_right0');
  if (frontAero && frontFlapMesh && frontHingeL && frontHingeR && frontFlapMesh.parent === frontAero) {
    wrap.updateMatrixWorld(true);
    const hingeWorld = frontHingeL.getWorldPosition(new T.Vector3())
      .add(frontHingeR.getWorldPosition(new T.Vector3())).multiplyScalar(0.5);
    const hingeLocal = frontAero.worldToLocal(hingeWorld.clone());
    const hinge = new T.Group(); hinge.name = 'AR_FrontWing_Hinge';
    frontAero.add(hinge); hinge.position.copy(hingeLocal);
    frontAero.updateMatrixWorld(true); hinge.attach(frontFlapMesh);
    wrap.updateMatrixWorld(true);
  }

  // A flap do DRS é montada num pivô real entre os dois suportes do modelo.
  // Assim ela abre em torno da articulação, não gira pelo próprio centro como uma placa solta.
  const rearAero = model.getObjectByName('Rear_Aero_Group');
  const drsFlapMesh = model.getObjectByName('rear_wing_drs_flap');
  const drsPivotL = model.getObjectByName('flap_pivot_left');
  const drsPivotR = model.getObjectByName('flap_pivot_right');
  if (rearAero && drsFlapMesh && drsPivotL && drsPivotR && drsFlapMesh.parent === rearAero) {
    wrap.updateMatrixWorld(true);
    const hingeWorld = drsPivotL.getWorldPosition(new T.Vector3())
      .add(drsPivotR.getWorldPosition(new T.Vector3())).multiplyScalar(0.5);
    const hingeLocal = rearAero.worldToLocal(hingeWorld.clone());
    const hinge = new T.Group(); hinge.name = 'AR_DRS_Hinge';
    rearAero.add(hinge); hinge.position.copy(hingeLocal);
    rearAero.updateMatrixWorld(true); hinge.attach(drsFlapMesh);
    wrap.updateMatrixWorld(true);
  }

  // Assoalho/difusor: material de carbono próprio, opaco nos dois lados.
  // Não compartilha estado de transparência com o halo ou outras peças.
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = false;
    if (!apxNamedPart(o, apxFloorPart, model)) return;
    o.visible = true; o.frustumCulled = true;
    const opaqueFloor = source => {
      const mat = source.clone();
      mat.transparent = false; mat.opacity = 1; mat.alphaTest = 0;
      mat.alphaMap = null; mat.depthWrite = true; mat.depthTest = true;
      mat.side = T.DoubleSide; mat.needsUpdate = true;
      return mat;
    };
    o.material = Array.isArray(o.material) ? o.material.map(opaqueFloor) : opaqueFloor(o.material);
  });
  wrap.updateMatrixWorld(true);
  wrap.userData.apxWheelNames = wheelRefs.map(w => w.def.label);
  wrap.userData.apxDrsName = 'rear_wing_drs_flap';
  // V6.7: no legacy driver on the modular template; the repaired helmet is installed separately.
  return wrap;
}

function applyApexModularAeroPose(car, flex = 0) {
  const parts = car && car._apxModularParts;
  if (!parts || !car._apxModularWheels) return;
  const isPlayerCar = typeof player !== 'undefined' && player && car === player.car;
  const fw = isPlayerCar ? clamp((Number(SETUP.fw) - 6) / 5, -1, 1) : 0;
  const rw = isPlayerCar ? clamp((Number(SETUP.rw) - 6) / 5, -1, 1) : 0;
  if (parts.frontMainplane) {
    const q = parts.frontMainplane;
    q.node.rotation.x = q.rotation.x + fw * 0.022 + flex * 0.12;
  }
  if (parts.frontFlap) {
    const q = parts.frontFlap;
    q.node.rotation.x = q.rotation.x + fw * 0.18 + flex;
  }
  if (parts.rearMainplane) {
    const q = parts.rearMainplane;
    q.node.rotation.x = q.rotation.x - rw * 0.020 + flex * 0.10;
  }
  if (parts.rearFlap) {
    const q = parts.rearFlap;
    const drs = clamp(Number(car.flapA) || 0, 0, 1);
    q.node.rotation.x = q.rotation.x + rw * 0.16 - drs * 0.42 + flex * 0.65;
  }
  // A borda do assoalho recebe só microvibração em zebra; sidepods e tampa do motor
  // continuam estruturalmente firmes, como peças rígidas montadas no monocoque.
  if (flex && parts.floorEdges) {
    parts.floorEdges.forEach((q, i) => {
      q.node.position.y = q.position.y + Math.sin(clock * 29 + i * 1.3) * flex * 0.08;
    });
  } else if (parts.floorEdges) {
    parts.floorEdges.forEach(q => q.node.position.y = q.position.y);
  }
}

function bindApexModularF1(car, model) {
  if (!car || !model || !model.userData || !model.userData.apxModularF1) return;
  car.spins = [];
  car.pivots = [];
  car.wheelSuspension = [];
  car.brakeDiscs = [];
  let baseYTotal = 0, baseYCount = 0;
  const defs = [
    { label: 'FL', tire: 'wheel_front_left', disc: 'brake_disc_front_left', front: true },
    { label: 'FR', tire: 'wheel_front_right', disc: 'brake_disc_front_right', front: true },
    { label: 'RL', tire: 'wheel_rear_left', disc: 'brake_disc_rear_left', front: false },
    { label: 'RR', tire: 'wheel_rear_right', disc: 'brake_disc_rear_right', front: false }
  ];
  for (const d of defs) {
    const pivot = model.getObjectByName('AR_WheelPivot_' + d.label);
    const spin = model.getObjectByName('AR_WheelSpin_' + d.label);
    if (!pivot || !spin) continue;
    const tire = spin.getObjectByName(d.tire);
    const disc = spin.getObjectByName(d.disc);
    car.spins.push(spin);
    if (d.front) car.pivots.push(pivot);
    if (tire) {
      const baseY = pivot.position.y;
      car.wheelSuspension.push({ pivot, x: pivot.position.x, z: pivot.position.z, front: d.front,
        tireMesh: tire, baseTireScale: tire.scale.clone(), baseY, currentY: baseY, velocityY: 0 });
      baseYTotal += baseY; baseYCount++;
    }
    if (disc) {isolateMeshMaterials(disc,model,ownedResources);car.brakeDiscs.push({ mesh: disc, heat: 0, front: d.front });}
  }
  car._rideBaseWheelY = baseYCount ? baseYTotal / baseYCount : 0.345;
  const frontWheels = car.wheelSuspension.filter(w => w.front);
  const rearWheels = car.wheelSuspension.filter(w => !w.front);
  car._rideBaseFrontWheelY = frontWheels.length ? frontWheels.reduce((v,w)=>v+w.baseY,0)/frontWheels.length : car._rideBaseWheelY;
  car._rideBaseRearWheelY = rearWheels.length ? rearWheels.reduce((v,w)=>v+w.baseY,0)/rearWheels.length : car._rideBaseWheelY;
  car._apxSuspensionLinks = [];
  model.traverse(o => {
    const d = o.userData && o.userData.apxDynamicLink;
    if (!o.isMesh || !d) return;
    const pivot = model.getObjectByName('AR_WheelPivot_' + d.wheel);
    if (pivot) car._apxSuspensionLinks.push({
      mesh: o, pivot,
      anchor: new THREE.Vector3(...d.anchor),
      offset: new THREE.Vector3(...d.offset)
    });
  });
  updateApexModularSuspensionLinks(car);
  car._apxModularWheels = car.wheelSuspension.length === 4;
  car._v10Rig = null;
  car.flap = model.getObjectByName('AR_DRS_Hinge') || model.getObjectByName('rear_wing_drs_flap') || car.flap;
  car.flapBaseX = car.flap ? car.flap.rotation.x : 0;
  car.flapA = 0;
  const capturePart = name => {
    const node = typeof name === 'string' ? model.getObjectByName(name) : name;
    if (!node) return null;
    const worldScale = node.getWorldScale(new THREE.Vector3());
    return { node, position: node.position.clone(), rotation: node.rotation.clone(),
      scaleY: Math.max(0.001, Math.abs(worldScale.y)) };
  };
  car._apxModularParts = {
    frontSuspension: capturePart('suspension_front'),
    rearSuspension: capturePart('suspension_rear'),
    frontMainplane: capturePart('front_wing_mainplane'),
    frontFlap: capturePart(model.getObjectByName('AR_FrontWing_Hinge') || 'front_wing_flap'),
    rearMainplane: capturePart('rear_wing_mainplane'),
    rearFlap: capturePart(car.flap),
    floorEdges: ['floor_edge_scroll_left','floor_edge_scroll_right'].map(capturePart).filter(Boolean),
    sidepods: ['sidepod_left','sidepod_right'].map(capturePart).filter(Boolean),
    engineCover: capturePart('engine_cover')
  };
  model.userData.apxModularAssemblyManifest = {
    wheels: ['FL','FR','RL','RR'],
    wheelParts: ['wheel_front_left','rim_front_left','centerlock_front_left','brake_disc_front_left','brake_caliper_front_left',
      'wheel_front_right','rim_front_right','centerlock_front_right','brake_disc_front_right','brake_caliper_front_right',
      'wheel_rear_left','rim_rear_left','centerlock_rear_left','brake_disc_rear_left','brake_caliper_rear_left',
      'wheel_rear_right','rim_rear_right','centerlock_rear_right','brake_disc_rear_right','brake_caliper_rear_right'],
    components: ['front_wing_mainplane','front_wing_flap','rear_wing_mainplane','rear_wing_drs_flap',
      'suspension_front','suspension_rear','wishbones','pushrods','dampers','steering_tie_rods',
      'floor_edge_scroll_left','floor_edge_scroll_right','sidepod_left','sidepod_right','engine_cover','chassis_monocoque']
  };
  applyApexModularAeroPose(car, 0);
  v610BindVisual(car);
}

function prepF26Model(gltf) {
  const T = THREE, model = gltf.scene, wrap = new T.Group();
  wrap.add(model); wrap.updateMatrixWorld(true);
  let b = new T.Box3().setFromObject(wrap), sz = b.getSize(new T.Vector3());
  if (sz.x > sz.z) { model.rotation.y = Math.PI / 2; wrap.updateMatrixWorld(true); b = new T.Box3().setFromObject(wrap); sz = b.getSize(new T.Vector3()); }
  // a asa traseira é a parte mais alta: ela tem que ficar em -z
  const v = new T.Vector3(); let hz = 0, hn = 0;
  model.traverse(o => { if (!o.isMesh) return; const pa = o.geometry.attributes.position;
    for (let i = 0; i < pa.count; i += 7) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); if (v.y > b.max.y - sz.y * 0.12) { hz += v.z; hn++; } } });
  if (hn && hz / hn > (b.min.z + b.max.z) / 2) { model.rotation.y += Math.PI; wrap.updateMatrixWorld(true); b = new T.Box3().setFromObject(wrap); sz = b.getSize(new T.Vector3()); }
  const k = 4.2 / sz.z; model.scale.multiplyScalar(k);
  wrap.updateMatrixWorld(true); b = new T.Box3().setFromObject(wrap);
  model.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  wrap.updateMatrixWorld(true);
  // V17: identificar rodas pelo nome do objeto E por todos os materiais.
  // Alguns GLBs nomeiam a malha como Tire_* e o material como Rubber_*;
  // a seleção antiga priorizava o material e acabava ignorando essas rodas.
  const wheels = [];
  model.traverse(o => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const identity = [o.name || '', ...mats.map(m => m && m.name || '')].join(' ');
    if (/(wheel|tire|tyre|pneu|rim|tread)/i.test(identity)) wheels.push(o);
  });
  const piv = [];
  const axleLabels = ['RL', 'RR', 'FL', 'FR'];
  for (let q = 0; q < 4; q++) {
    const g = new T.Group();
    g.name = 'ApexRush_V10_Axle_' + axleLabels[q];
    g.userData.axis = [1, 0, 0]; g.userData.front = q >= 2;
    g.userData.v10Axle = true; g.userData.v17WheelPivot = true; piv.push(g);
  }
  for (const wm of wheels) {
    const g = wm.geometry, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv, idx = g.index;
    const cnt = idx ? idx.count : pa.count, at = i => idx ? idx.getX(i) : i;
    const nm = new T.Matrix3().getNormalMatrix(wm.matrixWorld), buckets = [[], [], [], []], c = new T.Vector3();
    const sourceGroups = Array.isArray(g.groups) ? g.groups : [];
    const materialCount = Array.isArray(wm.material) ? Math.max(1, wm.material.length) : 1;
    const materialAt = offset => {
      for (const group of sourceGroups) {
        if (offset >= group.start && offset < group.start + group.count) {
          return Math.max(0, Math.min(materialCount - 1, Number(group.materialIndex) || 0));
        }
      }
      return 0;
    };
    for (let t = 0; t + 2 < cnt; t += 3) {
      c.set(0, 0, 0);
      for (let j = 0; j < 3; j++) c.add(v.fromBufferAttribute(pa, at(t + j)).applyMatrix4(wm.matrixWorld));
      const q = (c.x > 0 ? 1 : 0) + (c.z > 0 ? 2 : 0);
      buckets[q].push({ offset: t, materialIndex: materialAt(t) });
    }
    let builtMeshes = 0;
    buckets.forEach((tris, q) => {
      if (!tris.length) return;
      const P = [], N = [], U = [], runs = [], n3 = new T.Vector3();
      for (const tri of tris) {
        const materialIndex = tri.materialIndex;
        const runStart = P.length / 3;
        for (let j = 0; j < 3; j++) {
          const ii = at(tri.offset + j);
          v.fromBufferAttribute(pa, ii).applyMatrix4(wm.matrixWorld); P.push(v.x, v.y, v.z);
          if (na) { n3.fromBufferAttribute(na, ii).applyMatrix3(nm).normalize(); N.push(n3.x, n3.y, n3.z); }
          if (ua) U.push(ua.getX(ii), ua.getY(ii));
        }
        const last = runs[runs.length - 1];
        if (last && last.materialIndex === materialIndex && last.start + last.count === runStart) last.count += 3;
        else runs.push({ start: runStart, count: 3, materialIndex });
      }
      const ng = new T.BufferGeometry();
      ng.setAttribute('position', new T.Float32BufferAttribute(P, 3));
      if (N.length) ng.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); else ng.computeVertexNormals();
      if (U.length) ng.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
      // Preserva os grupos de material do GLB: sem eles, o pneu podia herdar
      // apenas o material do cubo/miolo e parecer desaparecer, deixando o eixo exposto.
      for (const run of runs) ng.addGroup(run.start, run.count, run.materialIndex);
      ng.computeBoundingBox(); ng.computeBoundingSphere();
      const me = new T.Mesh(ng, wm.material);
      me.name = (wm.name || 'Wheel') + '_V17Segment_' + q;
      me.castShadow = wm.castShadow; me.receiveShadow = wm.receiveShadow;
      me.frustumCulled = false; me.renderOrder = wm.renderOrder;
      me.userData.wq = q; me.userData.v17MaterialGroupsPreserved = true;
      piv[q].add(me); builtMeshes++;
    });
    // Se a malha não pôde ser dividida com segurança, mantém a original visível
    // em vez de removê-la e deixar um pivô vazio.
    if (builtMeshes > 0 && wm.parent) wm.parent.remove(wm);
    else wm.frustumCulled = false;
  }
  for (const g of piv) {                          // pivô no centro de cada roda
    if (!g.children.length) continue;
    const bb = new T.Box3(); g.children.forEach(m => { m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox); });
    const ctr = bb.getCenter(new T.Vector3());
    g.children.forEach(m => {
      m.geometry.translate(-ctr.x, -ctr.y, -ctr.z);
      m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere();
      m.frustumCulled = false;
    });
    g.frustumCulled = false; g.userData.v16WheelGroup = true;
    g.position.copy(ctr); wrap.add(g);
  }
  wrap.updateMatrixWorld(true);
  addF1V9Details(wrap, new T.Box3().setFromObject(wrap), piv.filter(g => g.parent));
  model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.material = o.material.clone(); } });
  { const sd = makeSeatedDriver(); if (sd) wrap.add(sd); }   // capacete (ou piloto antigo) sentado no cockpit
  return wrap;
}
function f26Tpl() {
  if (f26Template) return f26Template;
  const hasNamedAssembly = !!(f26Gltf && f26Gltf.scene && f26Gltf.scene.getObjectByName('Formula_2026_Group'));
  f26Template = hasNamedAssembly ? prepApexModularF1(f26Gltf) : prepF26Model(f26Gltf);
  return f26Template;
}
let CAR_MODEL = 'f26';  // padrão: F1 2026 (GLB enviado)
//            // 'f1' (padrão, GLB enviado) | 'apex' (procedural do handoff) | 'mclaren' (GLB)
let baseCarModel = null, bigCarModel = null, apexTemplate = null;
const AI_COLORS = [0xC0392B, 0x0066CC, 0x1ABC9C, 0xF39C12, 0x8E44AD, 0x2ECC71, 0xE74C3C, 0x3498DB, 0xE67E22, 0x16A085];
// Constrói o carro do handoff. Guarda referências em g.apex (não em userData: clone() copia userData via JSON).
function makeApexCarGroup() {
  const T = THREE, g = new T.Group();
  const P = (c, o) => new T.MeshPhysicalMaterial(Object.assign({ color: c }, o));
  const body = P('#19b394', { metalness: .25, roughness: .22, clearcoat: 1, clearcoatRoughness: .04 });
  const white = P('#f2f4f8', { metalness: .1, roughness: .3, clearcoat: 1 });
  const carb = P('#17181c', { metalness: .55, roughness: .38, clearcoat: .5 });
  const rub = P('#1a1b1e', { metalness: 0, roughness: .85 });
  const rim = P('#8b8f99', { metalness: 1, roughness: .28 });
  const comp = new T.MeshStandardMaterial({ color: '#f2c230', roughness: .5 });
  const halo = carb.clone(); halo.transparent = true; halo.opacity = .35; halo.depthWrite = false; halo.side = T.DoubleSide;
  const sph = new T.SphereGeometry(1, 40, 28), box = new T.BoxGeometry(1, 1, 1);
  const add = (geo, mat, x, y, z, sx, sy, sz, par) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; (par || g).add(m); return m; };
  // carroceria
  add(sph, body, 0, .42, .35, .44, .3, 1.55);
  const ng = new T.CylinderGeometry(.06, .25, 1.75, 32); ng.rotateX(Math.PI / 2); add(ng, body, 0, .3, 1.88, 1, .62, 1);
  add(sph, body, 0, .55, -1.1, .3, .36, 1.5);
  add(sph, body, 0, .74, -.3, .2, .26, .5);
  add(sph, carb, 0, .66, .5, .25, .1, .6);
  const hal = new T.Mesh(new T.TorusGeometry(.3, .022, 12, 32, Math.PI), halo); hal.rotation.x = Math.PI / 2; hal.position.set(0, .83, .5); hal.scale.set(1, 1.2, 1); g.add(hal);
  const hs = new T.Mesh(new T.CylinderGeometry(.02, .02, .5, 10), carb); hs.position.set(0, .7, .92); hs.rotation.x = 1.0; g.add(hs);
  [-1, 1].forEach(s => { add(sph, body, s * .62, .33, -.1, .33, .24, 1.0); add(sph, carb, s * .62, .36, .86, .26, .17, .08); });
  add(box, carb, 0, .11, -.1, 1.7, .035, 4.1);
  const dif = add(box, carb, 0, .2, -2.2, 1.2, .03, .7); dif.rotation.x = -.25;
  add(box, carb, 0, .1, 2.8, 2.1, .035, .5);
  const f2 = add(box, white, 0, .17, 2.72, 2.0, .03, .28); f2.rotation.x = .18;
  const f3 = add(box, body, 0, .23, 2.66, 1.9, .025, .2); f3.rotation.x = .3;
  [-1, 1].forEach(s => add(box, body, s * 1.05, .17, 2.75, .03, .22, .6));
  const rw = new T.Group(); rw.position.set(0, 0, -2.5); g.add(rw);
  add(box, carb, 0, .5, 0, .08, .8, .2, rw); add(box, body, 0, .92, 0, 1.0, .04, .42, rw);
  const fp = new T.Group(); fp.position.set(0, 1.04, -.05); rw.add(fp); add(box, white, 0, 0, 0, 1.0, .035, .28, fp);
  [-1, 1].forEach(s => add(box, body, s * .52, .92, 0, .03, .45, .6, rw));
  add(box, body, 0, .98, -1.45, .03, .3, 1.2);
  // rodas (giram em x)
  const wheels = [];
  let wheelIndex = 0;
  const wheel = (x, z, r, w) => {
    const wheelLabels = ['FL', 'FR', 'RL', 'RR'];
    const wg = new T.Group(); wg.name = 'ApexRush_V10_Wheel_' + wheelLabels[wheelIndex++];
    wg.userData.v10FrontWheel = z > 0; wg.position.set(x, r, z); g.add(wg); const s = Math.sign(x);
    const tg = new T.CylinderGeometry(r, r, w, 44); tg.rotateZ(Math.PI / 2);
    const t = new T.Mesh(tg, rub); t.castShadow = true; wg.add(t);
    const rg = new T.CylinderGeometry(r * .62, r * .62, w + .01, 32); rg.rotateZ(Math.PI / 2); wg.add(new T.Mesh(rg, rim));
    const sw = new T.Mesh(new T.RingGeometry(r * .8, r * .93, 48), comp); sw.rotation.y = s * Math.PI / 2; sw.position.x = s * (w / 2 + .003); wg.add(sw);
    const hub = new T.Mesh(new T.CylinderGeometry(r * .2, r * .2, w + .03, 16).rotateZ(Math.PI / 2), carb); wg.add(hub);
    wheels.push(wg);
    [[.3, .12], [.12, -.08]].forEach(([dy, dz]) => { const a = new T.Vector3(s * .3, .3 + dy * .3, z + dz), b = new T.Vector3(x - s * w / 2, r + dy * .2, z); const d = b.clone().sub(a), m = new T.Mesh(new T.CylinderGeometry(.014, .014, d.length(), 8), carb); m.position.copy(a.clone().add(b).multiplyScalar(.5)); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); g.add(m); });
  };
  wheel(-.86, 1.55, .33, .32); wheel(.86, 1.55, .33, .32); wheel(-.88, -1.5, .36, .46); wheel(.88, -1.5, .36, .46);
  // volante do cockpit: pivô em steer (rotação z = esterçamento), tela 1024x540 e 10 LEDs
  const steer = new T.Group(); steer.name = 'ApexRush_V10_SteeringWheel'; steer.position.set(0, .78, .9); g.add(steer);
  const tilt = new T.Group(); tilt.rotation.x = .3; steer.add(tilt);
  const fl = new T.Group(); fl.rotation.y = Math.PI; tilt.add(fl);
  const M = (c, p) => new T.MeshPhysicalMaterial(Object.assign({ color: c }, p));
  const wcarb = M('#17181c', { metalness: .55, roughness: .38, clearcoat: .5 }), glove = M('#2a2c33', { roughness: .85 }), suit = M('#e8eaef', { roughness: .7 });
  const sh = new T.Shape(), w = .18, h = .095, r = .04;
  sh.moveTo(-w + r, -h); sh.lineTo(w - r, -h); sh.quadraticCurveTo(w, -h, w, -h + r); sh.lineTo(w, h - r); sh.quadraticCurveTo(w, h, w - r, h); sh.lineTo(-w + r, h); sh.quadraticCurveTo(-w, h, -w, h - r); sh.lineTo(-w, -h + r); sh.quadraticCurveTo(-w, -h, -w + r, -h);
  const bg = new T.ExtrudeGeometry(sh, { depth: .035, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 2 }); bg.translate(0, 0, -.0175);
  fl.add(new T.Mesh(bg, wcarb));
  const col = new T.Mesh(new T.CylinderGeometry(.018, .018, .35, 12).rotateX(Math.PI / 2), wcarb); col.position.z = -.2; fl.add(col);
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 614;
  const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8;
  const face = new T.Mesh(new T.PlaneGeometry(.36, .216), new T.MeshBasicMaterial({ map: tex, toneMapped: false })); face.position.z = .0235; fl.add(face);
  const leds = [];
  for (let i = 0; i < 10; i++) { const b = new T.Mesh(new T.BoxGeometry(.015, .007, .004), new T.MeshBasicMaterial({ color: '#292b31', toneMapped: false })); b.position.set(-.09 + i * .02, .081, .026); fl.add(b); leds.push(b); }
  [-1, 1].forEach(s => {
    const gr = new T.Mesh(new T.CylinderGeometry(.024, .024, .13, 20), rub); gr.position.set(s * .2, -.01, -.005); fl.add(gr);
    const pa = new T.Mesh(new T.SphereGeometry(1, 20, 14), glove); pa.scale.set(.032, .052, .032); pa.position.set(s * .218, -.012, -.012); fl.add(pa);
    for (let i = 0; i < 4; i++) { const f = new T.Mesh(new T.CylinderGeometry(.0105, .0105, .05, 10).rotateZ(Math.PI / 2), glove); f.position.set(s * .183, .042 - i * .0215, .03); fl.add(f); }
    // braços: coordenadas do handoff menos o pivô (0, .78, .9)
    const a = new T.Vector3(s * .245, -.06, .02), b = new T.Vector3(s * .34, -.26, -1.2), d = b.clone().sub(a), arm = new T.Mesh(new T.CylinderGeometry(.036, .046, d.length(), 14), suit);
    arm.position.copy(a.clone().add(b).multiplyScalar(.5)); arm.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); arm.castShadow = true; steer.add(arm);
  });
  g.apex = { steer, leds, ctx: cv.getContext('2d'), tex, wheels, fw: [f2, f3], rwFlap: fp };
  g.updateMatrixWorld(true);
  addF1V9Details(g, new T.Box3().setFromObject(g), wheels);
  return g;
}
// Normaliza o carro do handoff como o GLB: comprimento 4.2, apoiado em y=0, frente em +z
function prepApexModel(g) {
  const model = new THREE.Group(); model.add(g);
  const box0 = new THREE.Box3().setFromObject(model);
  model.scale.setScalar(4.2 / Math.max(0.001, box0.max.z - box0.min.z));
  const box1 = new THREE.Box3().setFromObject(model);
  const cx = (box1.min.x + box1.max.x) / 2, cz = (box1.min.z + box1.max.z) / 2;
  model.position.set(-cx, -box1.min.y, -cz);
  model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; if (o.material && o.material.isMeshPhysicalMaterial && o.material.color && o.material.color.getHexString() === '19b394') o.userData.part = 'body'; if (o.material && o.material.isMeshPhysicalMaterial && o.material.color && o.material.color.getHexString() === '1a1b1e') o.userData.part = 'tyre'; } });
  model.apex = g.apex;
  return model;
}
// Tela do volante com os mesmos dados do HUD (posição, volta, tempo, marcha, velocidade, ERS, pneu, DRS)
function drawApexScreen(car,force=false) {
  const a = car && car.screenCtx ? { ctx: car.screenCtx, tex: car.screenTex } : null;
  if (!a || !a.ctx || !a.tex) return;

  // Dashboard layout is authored at the same 5:3 aspect ratio as the physical LCD.
  const x = a.ctx, W = 1024, H = 614;
  const gi = gearInfo();
  const st = standings();
  const pos = player.finished ? finalPos : Math.max(1, st.indexOf(player) + 1);
  const speed = Math.round(Math.hypot(player.vx || 0, player.vz || 0) * 3.6);
  const ers = clamp(Math.round((Number(player.ers) || 0) * 100), 0, 100);
  const wear = clamp(Math.round((1 - getWorstTireWear4()) * 100), 0, 100);
  const tyre = TYRE[player.comp] || TYRE[1];
  const brake = clamp(Math.round(Number(brakeTemp) || 0), 0, 1000);
  const bias = clamp(Math.round(Number(brakeBias) || 56), 45, 60);
  const mapName = ['ECO', 'STD', 'PUSH'][clamp((Number(engineMap) || 1) - 1, 0, 2)];
  const tyreTemps = Array.isArray(tireTemp4) ? tireTemp4 : [];
  const tyreTemp = tyreTemps.length
    ? Math.round(tyreTemps.reduce((sum, value) => sum + (Number(value) || 0), 0) / tyreTemps.length)
    : Math.round((Number(player.tyreTemp) || 0) * 100);
  const lapText = QUALI.active?qName():`${clamp(player.lap || 1, 1, LAPS)}/${LAPS}`;
  // The wheel clock displays tenths; full-precision timing stays on the main HUD.
  const lcdTime=QUALI.active?(QUALI.laps.get(player.name)?.start!=null?clock-QUALI.laps.get(player.name).start:Infinity):raceTime;
  const timeText = Number.isFinite(lcdTime)?fmtTime(Math.floor(lcdTime*10)/10).slice(0,-2):'--';
  if(!lcdCache.changed(a.tex,[gi.g,Math.round((Number(gi.fr)||0)*12),pos,speed,ers,wear,tyre.l,tyre.col,brake,bias,mapName,tyreTemp,lapText,timeText,started,player.drs,player.drsZone,player.drsElig,wheelSt.boost,player.boost,wheelSt.abs,wheelSt.tc,wheelSt.tyreT>clock,wheelSt.radioT>clock,wheelSt.box,engineMap],force))return;

  const roundBox = (px, py, pw, ph, radius, fill, stroke) => {
    x.beginPath();
    if (typeof x.roundRect === 'function') x.roundRect(px, py, pw, ph, radius);
    else x.rect(px, py, pw, ph);
    if (fill) { x.fillStyle = fill; x.fill(); }
    if (stroke) { x.strokeStyle = stroke; x.lineWidth = 1.5; x.stroke(); }
  };
  const text = (value, px, py, size, color, align = 'left', weight = 700, maxWidth) => {
    x.font = `${weight} ${size}px Inter, Arial, sans-serif`;
    x.fillStyle = color;
    x.textAlign = align;
    x.textBaseline = 'middle';
    if (maxWidth) x.fillText(String(value), px, py, maxWidth);
    else x.fillText(String(value), px, py);
  };
  const smallLabel = (value, px, py, align = 'left') => {
    text(value, px, py, 15, '#8994aa', align, 800);
  };
  const meter = (px, py, pw, value, color, track = '#202633') => {
    roundBox(px, py, pw, 13, 6, track);
    const width = Math.max(0, Math.min(pw, pw * value / 100));
    if (width > 1) roundBox(px, py, width, 13, 6, color);
  };
  const card = (px, py, pw, title, value, color = '#e9edf7') => {
    roundBox(px, py, pw, 64, 9, '#111722', '#283142');
    text(title, px + 12, py + 18, 11, '#77849a', 'left', 800);
    text(value, px + 12, py + 43, 19, color, 'left', 800, pw - 22);
  };

  x.save();
  x.scale(x.canvas.width/W,x.canvas.height/H);
  x.clearRect(0, 0, W, H);
  const bg = x.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#070a12');
  bg.addColorStop(.55, '#0c111c');
  bg.addColorStop(1, '#080b13');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  roundBox(7, 7, W - 14, H - 14, 20, null, '#263044');
  x.fillStyle = '#9184d9'; x.fillRect(26, 27, 4, 40);

  // Cabeçalho curto para identificar a tela sem roubar espaço dos dados de pilotagem.
  text('APEX RUSH', 45, 39, 20, '#eef1fa', 'left', 900);
  text('DRIVER DISPLAY  /  LIVE TELEMETRY', 45, 62, 10, '#76839a', 'left', 700);
  roundBox(850, 28, 138, 34, 9, '#131b28', '#303b50');
  x.beginPath(); x.arc(869, 45, 5, 0, Math.PI * 2); x.fillStyle = started ? '#36df8a' : '#8a93a5'; x.fill();
  text(started ? 'RACE LIVE' : 'STANDBY', 883, 45, 12, started ? '#a8f5cb' : '#aab3c3', 'left', 800);

  // Barra de RPM: progressão verde, âmbar e vermelha, ligada ao giro já calculado pelo jogo.
  const rpmStart = 323, rpmY = 83, rpmW = 27, rpmGap = 7;
  const rpmCount = 12, lit = clamp(Math.round((Number(gi.fr) || 0) * rpmCount), 0, rpmCount);
  text('RPM', 269, rpmY + 7, 11, '#65728a', 'right', 800);
  for (let i = 0; i < rpmCount; i++) {
    const col = i < 5 ? '#32d879' : i < 9 ? '#ffc44f' : '#ff554e';
    roundBox(rpmStart + i * (rpmW + rpmGap), rpmY, rpmW, 14, 4,
      i < lit ? col : '#202633', i < lit ? col : '#2c3443');
  }
  text(lit >= 11 ? 'SHIFT' : 'GEAR LOAD', 755, rpmY + 7, 10, lit >= 11 ? '#ff766f' : '#65728a', 'left', 800);

  // Núcleo de leitura: velocidade, marcha e situação de corrida em blocos separados.
  roundBox(224, 115, 224, 202, 14, '#101722', '#293448');
  roundBox(457, 115, 110, 202, 14, '#17162a', '#4a426f');
  roundBox(576, 115, 224, 202, 14, '#101722', '#293448');

  smallLabel('VELOCIDADE', 246, 145);
  text(speed, 336, 223, speed >= 1000 ? 76 : 94, '#ffffff', 'center', 900, 182);
  text('KM/H', 336, 278, 17, '#8e9bb1', 'center', 800);
  x.fillStyle = '#9184d9'; x.fillRect(246, 297, 180, 3);

  smallLabel('MARCHA', 512, 145, 'center');
  text(gi.g, 512, 226, 112, '#ffffff', 'center', 900, 100);
  text('GEAR', 512, 280, 13, '#aaa2df', 'center', 800);
  text('AUTO', 512, 301, 9, '#9184d9', 'center', 900);

  smallLabel('POSIÇÃO', 600, 145);
  text(`P${pos}`, 600, 193, 52, '#d8d0ff', 'left', 900);
  x.fillStyle = '#30384a'; x.fillRect(600, 220, 176, 1);
  text('VOLTA', 600, 244, 11, '#77849a', 'left', 800);
  text(lapText, 776, 244, 20, '#eef1fa', 'right', 800);
  text('TEMPO', 600, 282, 11, '#77849a', 'left', 800);
  text(timeText, 776, 282, 18, '#d8dfeb', 'right', 800);

  // Dados úteis de stint organizados em duas barras de leitura rápida.
  roundBox(224, 328, 576, 263, 14, '#0e1520', '#293448');
  text('ENERGIA  /  ERS', 248, 362, 13, '#a5b0c4', 'left', 800);
  text(`${ers}%`, 776, 362, 18, ers > 25 ? '#f4d36f' : '#ff7770', 'right', 900);
  meter(248, 382, 528, ers, ers > 25 ? '#e6bd4c' : '#f05c58', '#252e3d');

  text(`PNEU  /  ${tyre.l}`, 248, 435, 13, '#a5b0c4', 'left', 800);
  const wearColor = wear > 60 ? '#36d98b' : wear > 30 ? '#e8c65b' : '#f0645d';
  text(`${wear}%`, 776, 435, 18, wearColor, 'right', 900);
  meter(248, 455, 528, wear, wearColor, '#252e3d');

  const brakeColor = brake > 720 ? '#ff6a62' : brake > 450 ? '#f0c36b' : '#d7dfef';
  const tyreColor = tyreTemp > 95 ? '#ff806e' : tyreTemp > 75 ? '#f0c36b' : '#d7dfef';
  card(248, 492, 126, 'FREIOS', `${brake}°C`, brakeColor);
  card(384, 492, 126, 'PNEU TEMP.', `${tyreTemp}°C`, tyreColor);
  card(520, 492, 116, 'BRAKE BIAS', `${bias}%`);
  card(646, 492, 130, 'MOTOR MAP', mapName, engineMap === 3 ? '#f0ca69' : '#d7dfef');

  // Botões laterais com áreas clicáveis preservadas, agora em módulos compactos e legíveis.
  const leftButtons = [
    ['DRS', !!player.drs, player.drs ? 'OPEN' : (player.drsZone && player.drsElig ? 'READY' : 'CLOSED'), '#39dc83'],
    ['BOOST', !!(wheelSt.boost || player.boost), wheelSt.boost || player.boost ? 'ACTIVE' : 'READY', '#a99af5'],
    ['ABS', !!wheelSt.abs, wheelSt.abs ? 'ON' : 'OFF', '#71baff'],
    ['TC', !!wheelSt.tc, wheelSt.tc ? 'ON' : 'OFF', '#71baff']
  ];
  const rightButtons = [
    ['MIX', engineMap === 3, mapName, '#eac46b'],
    ['PNEU', wheelSt.tyreT > clock, tyre.l.toUpperCase(), tyre.col || '#d7dfef'],
    ['RÁDIO', wheelSt.radioT > clock, wheelSt.radioT > clock ? 'ACTIVE' : 'READY', '#78c9ef'],
    ['BOX', !!wheelSt.box, wheelSt.box ? 'REQUEST' : 'STANDBY', '#eac46b']
  ];
  const drawSideButton = (cx, cy, item) => {
    const [name, on, stateText, accent] = item;
    roundBox(cx - 43, cy - 31, 86, 62, 12,
      on ? 'rgba(75,65,119,.65)' : '#111722',
      on ? accent : '#30394a');
    x.beginPath(); x.arc(cx - 27, cy, 4, 0, Math.PI * 2);
    x.fillStyle = on ? accent : '#596477'; x.fill();
    text(name, cx + 4, cy - 5, 14, on ? '#f4f2ff' : '#b8c2d4', 'center', 900, 62);
    text(stateText, cx, cy + 17, 9, on ? accent : '#718098', 'center', 800, 76);
  };
  const ys = [130, 245, 360, 475];
  leftButtons.forEach((b, i) => drawSideButton(110, ys[i], b));
  rightButtons.forEach((b, i) => drawSideButton(914, ys[i], b));

  x.restore();
  a.tex.needsUpdate = true;
  cockpitBudget.screenUploads++;
}
function apexTpl() { return apexTemplate || (apexTemplate = prepApexModel(makeApexCarGroup())); }
function makePlayerModel() {
  if (CAR_MODEL === 'f26' && f26Gltf) return f26Tpl().clone(true);
  if (CAR_MODEL === 'f1' && f1Gltf) return f1Tpl().clone(true);
  if (CAR_MODEL === 'apex') return prepApexModel(makeApexCarGroup());
  return bigCarModel ? bigCarModel.clone(true) : baseCarModel ? baseCarModel.clone(true) : prepApexModel(makeApexCarGroup());
}
function releaseCarModel(car){
 const old=car.glbModel;if(!old)return;
 // Temporary detached pieces borrow the model's geometry/materials.
 pitServiceVisual.clear();v610ClearFragments();
 restoreDamageVisual(car._v610Visual,ownedResources);car.group.remove(old);ownedResources.dispose(old);
 if(car._distanceModel)car.group.remove(car._distanceModel);
 car._distanceModel=null;car._distanceActive=false;car._v610Visual=null;car._v611HaloModel=null;car._v611HaloMeshes=[];car._v612LODModel=null;car._v612LODM=[];car._v66PaintRoot=null;car._rideBody=null;
}
function attachAiModel(ai, idx) {
  const clone = CAR_MODEL === 'f26' && f26Gltf ? f26Tpl().clone(true) : CAR_MODEL === 'f1' && f1Gltf ? f1Tpl().clone(true) : CAR_MODEL === 'apex' ? apexTpl().clone(true) : baseCarModel ? baseCarModel.clone(true) : apexTpl().clone(true);
  const team = TEAM_DEF[ai.teamIndex] || TEAM_DEF[(idx + 1) % TEAM_DEF.length];
  if (!clone.userData?.apxModularF1) tintCarModel(clone, team ? team.primary : AI_COLORS[idx % AI_COLORS.length]);
  hideProcedural(ai.car);
  releaseCarModel(ai.car);
  ai.car.glbModel = clone; ai.car.group.add(clone);if(ai.car.helmet)ai.car.helmet.visible=false;
  bindApexModularF1(ai.car, clone);
  if (team) applyApexTeamLook(ai.car, team);
  syncCompoundVisualsForRacer(ai);
}
// Troca o carro (menu de título): recria o modelo do jogador e das IAs
function setCarModel(kind) {
  kind='f26'; if(CAR_MODEL===kind&&player.car.glbModel?.userData.apxModularF1)return; CAR_MODEL = kind;
  if (!baseCarModel && !f26Gltf && kind!=='apex') return;
  if (kind === 'f1' && !f1Gltf && GLTFLoader) {        // F1 clássico só carrega quando é escolhido
    if (window.__APEX_MODEL_DIAG) window.__APEX_MODEL_DIAG.f1 = 'loading';
    new GLTFLoader().loadAsync(F1_CAR_URL).then(g => { f1Gltf = g; if (window.__APEX_MODEL_DIAG) window.__APEX_MODEL_DIAG.f1 = 'ready'; if (CAR_MODEL === 'f1') setCarModel('f1'); }).catch(err => { if (window.__APEX_MODEL_DIAG) window.__APEX_MODEL_DIAG.f1 = 'procedural-fallback'; console.warn('[F1] F1 clássico indisponível:', err); });
    return;
  }
  attachPlayerModel(makePlayerModel());
  ais.forEach((ai, idx) => attachAiModel(ai, idx));
}

// só capacete e volante, que o modelo importado não tem.
function hideProcedural(car) {
  car.group.children.forEach(c => { if (c !== car.helmet && c !== car.wheel && c !== car.contactShadow) c.visible = false; });
}
// Ajusta o modelo: frente em +z (igual ao carro procedural), ~4.2 de comprimento, apoiado em y=0
function prepCarModel(gltf) {
  const model = gltf.scene;
  const box0 = new THREE.Box3().setFromObject(model);
  const sc = 4.2 / Math.max(0.001, box0.max.z - box0.min.z);
  model.scale.setScalar(sc);
  const box1 = new THREE.Box3().setFromObject(model);
  const cx = (box1.min.x + box1.max.x) / 2, cz = (box1.min.z + box1.max.z) / 2;
  model.position.set(-cx, -box1.min.y, -cz);
  splitCarParts(model);
  model.traverse(obj => {
    if (!obj.isMesh || !obj.material) return;
    obj.castShadow = true; obj.receiveShadow = false;
    obj.material = obj.material.clone();
    obj.material.metalness = 0.24; obj.material.roughness = 0.32;
    if (obj.material.isMeshStandardMaterial || obj.material.isMeshPhysicalMaterial) { obj.material.envMapIntensity = 0.72; if ('clearcoat' in obj.material) { obj.material.clearcoat = 0.82; obj.material.clearcoatRoughness = 0.1; } }
    obj.material.map = null; obj.material.normalMap = null;
    obj.material.metalnessMap = null; obj.material.roughnessMap = null;
    if (obj.userData.part === 'halo') {
      // halo semitransparente: visível, mas sem tapar a pista
      obj.material.transparent = true; obj.material.opacity = 0.35; obj.material.depthWrite = false;
      obj.material.side = THREE.DoubleSide;
    }
    obj.material.needsUpdate = true;
  });
  model.updateMatrixWorld(true);
  addF1V9Details(model, new THREE.Box3().setFromObject(model));
  return model;
}
// Separa o modelo em partes por região (triângulos): 'body' (recebe cor do time),
// 'tyre' (pneus, mantêm o material original) e 'halo' (semitransparente).
function splitCarParts(model) {
  const meshes = [];
  model.traverse(o => { if (o.isMesh && o.geometry && o.geometry.index) meshes.push(o); });
  for (const m of meshes) {
    const geom = m.geometry, pos = geom.attributes.position, idx = geom.index.array;
    const buckets = { body: [], tyre: [], halo: [] };
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      const x = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
      const y = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
      const z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
      let k = 'body';
      if (Math.abs(x) > 0.45 && y < 0.75 && (Math.abs(z - 1.35) < 0.6 || Math.abs(z + 1.45) < 0.6)) k = 'tyre';
      else if (y > 0.66 && Math.abs(x) < 0.4 && z > -0.1 && z < 0.5) k = 'halo';
      buckets[k].push(a, b, c);
    }
    const parent = m.parent;
    for (const k of ['body', 'tyre', 'halo']) {
      if (!buckets[k].length) continue;
      const g = new THREE.BufferGeometry();
      // copia TODOS os atributos (uv, uv2, uv3, tangent...): os materiais referenciam esses canais
      for (const name in geom.attributes) g.setAttribute(name, geom.attributes[name]);
      g.setIndex(buckets[k]);
      const nm = new THREE.Mesh(g, m.material.clone());
      nm.name = m.name + '_' + k;
      nm.userData.part = k;
      m.updateMatrix(); m.matrix.decompose(nm.position, nm.quaternion, nm.scale);
      parent.add(nm);
    }
    parent.remove(m);
  }
}

// Pintura do F1: troca o azul da textura pela cor da equipe (mantém luz e sombra da pintura original)
const _livCache = new Map(), _baseMap = new WeakMap();
function liveryTex(tex, hex) {
  const key = tex.uuid + ':' + hex;
  if (_livCache.has(key)) return _livCache.get(key);
  const img = tex.image; if (!img || !img.width) return tex;
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  const id = x.getImageData(0, 0, cv.width, cv.height), a = id.data;
  const tc = new THREE.Color(hex), th = {}; tc.getHSL(th, THREE.SRGBColorSpace);
  const hue2 = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  for (let i = 0; i < a.length; i += 4) {
    const r = a[i] / 255, g = a[i + 1] / 255, b = a[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (d < 0.12 || mx !== b) continue;                       // só tons onde o azul domina
    const sat = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    let h = (r - g) / d + 4; h /= 6;
    if (sat < 0.28 || h < 0.5 || h > 0.75) continue;          // azul/anil da pintura
    const L = clamp(l * (0.55 + th.l), 0, 0.92), S = Math.max(th.s, 0.55) * Math.min(1, sat * 1.15);
    const q = L < 0.5 ? L * (1 + S) : L + S - L * S, pp = 2 * L - q;
    a[i] = hue2(pp, q, th.h + 1 / 3) * 255; a[i + 1] = hue2(pp, q, th.h) * 255; a[i + 2] = hue2(pp, q, th.h - 1 / 3) * 255;
  }
  x.putImageData(id, 0, 0);
  const nt = new THREE.CanvasTexture(cv);
  nt.flipY = tex.flipY; nt.colorSpace = tex.colorSpace; nt.wrapS = tex.wrapS; nt.wrapT = tex.wrapT; nt.anisotropy = tex.anisotropy || 4;
  nt.offset.copy(tex.offset); nt.repeat.copy(tex.repeat); nt.channel = tex.channel;
  _livCache.set(key, nt);
  return nt;
}
function recolorLivery(model, hex) {
  if (!model) return;
  model.traverse(o => {
    if (!o.isMesh || !o.material || !o.material.map) return;
    let p = o, inDriver = false; while (p) { if (p.name === 'seatedDriver') { inDriver = true; break; } p = p.parent; }
    if (inDriver) return;
    const base = _baseMap.get(o.material) || o.material.map;
    const m = o.material.clone(); m.map = liveryTex(base, hex); _baseMap.set(m, base); o.material = m;
  });
}
const liveryOwned=new WeakMap();
function tintApexModularF1(model, primaryHex, accentHex) {
  if (!model || !model.userData || !model.userData.apxModularF1) return;
  const pHex = Number(primaryHex) || 0xc0392b;
  const aHex = Number(accentHex) || new THREE.Color(pHex).multiplyScalar(0.72).getHex();
  const cache = new Map();
  let owned=liveryOwned.get(model);if(!owned){owned=new WeakSet();liveryOwned.set(model,owned);}
  const cloneMaterial = source => {
    if (!source) return source;
    if (cache.has(source)) return cache.get(source);
    const n = (source.name || '').toLowerCase();
    if(!/corsa|vermilion|solar red|oxblood/.test(n))return source;
    const m = owned.has(source)?source:ownedResources.own(model,source.clone());owned.add(m);
    if (/corsa|vermilion/.test(n)) m.color.setHex(pHex);
    else if (/solar red/.test(n)) m.color.setHex(aHex);
    else if (/oxblood/.test(n)) m.color.setHex(pHex).multiplyScalar(0.42);
    m.needsUpdate = true;
    cache.set(source, m);
    return m;
  };
  model.traverse(o => {
    if (!o.isMesh || !o.material) return;
    o.material = Array.isArray(o.material) ? o.material.map(cloneMaterial) : cloneMaterial(o.material);
  });
  model.userData.apxLiveryHex = pHex;
}

function tintCarModel(model, hex) {
  if (model && model.userData && model.userData.apxModularF1) {
    tintApexModularF1(model, hex);
    return;
  }
  try { recolorLivery(model, hex); } catch (e) { console.warn('[F1] pintura:', e); }
  model.traverse(obj => {
    if (!obj.isMesh || !obj.material || !obj.material.color || obj.userData.part !== 'body') return;
    obj.material = obj.material.clone();
    obj.material.color.setHex(hex);
  });
}
function attachPlayerModel(model) {
  rearMirrors.dispose();
  const car = player.car;
  releaseCarModel(car);
  if (!car.procWheel) { car.procWheel = car.wheel; car.procLeds = car.leds; }
  const ap = model.apex || null;               // carro do handoff traz volante e tela próprios
  const rig = wheelRig();
  if (rig) {                                   // volante F1 (GLB) com tela de dados
    if (!rig.pivot.parent) car.group.add(rig.pivot);
    car.wheel = rig.pivot; car.screenCtx = rig.ctx; car.screenTex = rig.tex;
    if (ap) ap.steer.visible = false;
  } else {
    car.wheel = ap ? ap.steer : car.procWheel; car.screenCtx = ap ? ap.ctx : null; car.screenTex = ap ? ap.tex : null;
  }
  car.leds = ap ? ap.leds : car.procLeds;
  car.ledN = -1;
  hideProcedural(car);
  car.glbModel = model;
  car.group.add(model);
  bindApexModularF1(car, model);
  apxFlaps();
  try { applyTeamToPlayer(); } catch (e) { console.error('[F1] team GLB:', e); }
  syncCompoundVisualsForRacer(player);
}
// O jogo já possui carros procedurais prontos. GLBs e animações são melhorias opcionais;
// a tela inicial não deve depender deles para liberar a corrida.
window.__carsReady = true;
window.__crewReady = true;
window.__APEX_MODEL_DIAG = {
  base: GLTFLoader ? 'not-requested' : 'procedural-fallback',
  driver: 'not-requested', helmet: 'not-requested', wheel: 'pending', f26: 'pending',
  f1: 'not-requested', mclaren: 'not-requested', mechanic: 'pending', selected: CAR_MODEL
};
// V6.7: load repaired driver independently and share geometry among all cars.
let v67DriverAsset=null,v67SeatedTemplate=null;
function v67PaintPilot(root,team,owner=root){const mats=new Map();root.traverse(o=>{if(!o.isMesh||!o.material)return;const paint=src=>{if(mats.has(src))return mats.get(src);const c=ownedResources.owns(owner,src)?src:ownedResources.own(owner,src.clone()),n=src.name||'';if(/vermilion|corsa/i.test(n))c.color.setHex(team.primary);else if(/scarlet|pewter/i.test(n))c.color.setHex(team.accent);else if(/oxblood/i.test(n))c.color.setHex(team.trim);mats.set(src,c);return c;};o.material=Array.isArray(o.material)?o.material.map(paint):paint(o.material);});}
function v67MakeSeated(){if(!v67DriverAsset)return null;if(!v67SeatedTemplate){const g=new THREE.Group();v67DriverAsset.scene.traverse(o=>{if(!o.isMesh||!o.geometry.index)return;const p=o.geometry.attributes.position,idx=o.geometry.index,arr=[];for(let i=0;i<idx.count;i+=3){const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);if(Math.min(p.getY(a),p.getY(b),p.getY(c))>1.20)arr.push(a,b,c);}if(!arr.length)return;const geo=new THREE.BufferGeometry();for(const k in o.geometry.attributes)geo.setAttribute(k,o.geometry.attributes[k]);geo.setIndex(arr);geo.computeBoundingSphere();const mesh=new THREE.Mesh(geo,o.material);mesh.position.set(0,-.92,-.18);mesh.castShadow=true;g.add(mesh);});g.scale.setScalar(.94);g.name='seatedDriver';v67SeatedTemplate=g;}return v67SeatedTemplate.clone(true);}
function v67InstallPilot(car,team){if(!car?.glbModel?.userData.apxModularF1||!v67DriverAsset)return;let d=car.glbModel.getObjectByName('seatedDriver');if(!d){d=v67MakeSeated();if(!d)return;car.glbModel.add(d);}if(d.userData.team!==team.code){v67PaintPilot(d,team,car.glbModel);d.userData.team=team.code;}if(car.helmet)car.helmet.visible=false;}
const v67DriverPromise=GLTFLoader?new GLTFLoader().loadAsync(PIT_MECHANIC_URL).then(g=>{v67DriverAsset=g;window.__v66CrewAsset={scene:g.scene};window.__APEX_MODEL_DIAG.mechanic='ready-repaired-static';return g;}).catch(e=>{console.warn('[V6.7] driver',e);return null;}):Promise.resolve(null);
// V6.6: main car does not depend on the optional base model or external wheel/helmet.
if (GLTFLoader) {
 const loader = new GLTFLoader();
 const loadAsset = async (url,key, fallback) => {
   window.__APEX_MODEL_DIAG[key]='loading';
   try { const g=await loader.loadAsync(url,event=>{if(key==='f26'&&!window.__apxBootReady&&event.total>0){const pct=Math.min(100,Math.round(event.loaded/event.total*100));window.__apxSetStatus?.('Modelo principal · '+pct+'% transferido');}}); window.__APEX_MODEL_DIAG[key]='ready'; return g; }
   catch(e) { console.warn('[V6.6] asset',key,e); if(fallback){try{const g=await loader.loadAsync(fallback);window.__APEX_MODEL_DIAG[key]='ready-fallback';return g;}catch(e2){console.warn(e2);}} window.__APEX_MODEL_DIAG[key]='procedural-fallback';return null; }
 };
 // Decode independently; attach as soon as model is available, without waiting for all optional assets.
 (async()=>{
  try {
   const optional=loadAsset(WHEEL_URL,'wheel',WHEEL_FALLBACK_URL).then(g=>wheelGltf=g);
   f26Gltf=await loadAsset(F26_URL,'f26');
   await Promise.race([optional,new Promise(resolve=>setTimeout(resolve,2000))]);
   if(f26Gltf){try{f26Tpl();}catch(e){console.warn('[V6.6] modular preparation',e);f26Template=null;f26Gltf=null;window.__APEX_MODEL_DIAG.f26='preparation-error';}if(f26Template)try{await initDistanceBatches();}catch(e){console.warn('[Apex Rush] LOD indisponível; modelo completo preservado',e);distanceBatches=null;}}
   if(CAR_MODEL==='f1') f1Gltf=await loadAsset(F1_CAR_URL,'f1');
   if(!f26Gltf) {window.__APEX_MODEL_DIAG.f26='failed';return;}
   if(CAR_MODEL==='f1'&&!f1Gltf) CAR_MODEL='apex';
   // each car gets its own binding and paint; failures do not abort the rest of the grid
   try{attachPlayerModel(makePlayerModel());}catch(e){console.error('[V6.6] player model',e);}
   for(let i=0;i<ais.length;i++){try{attachAiModel(ais[i],i);}catch(e){console.warn('[V6.6] AI model',i,e);} if(i%3===2)await new Promise(r=>requestAnimationFrame(r));}
   window.__APEX_MODEL_DIAG.selected=CAR_MODEL;
   if(state===ST.TITLE)prepareShaders(renderer,scene,camera,wheelRigObj?.pivot,cockpitBudget.shaderWarmup);else cockpitBudget.shaderWarmup.status="skipped-in-session";
   v67DriverPromise.then(()=>{for(const r of racers){const t=TEAM_DEF[r.teamIndex??selectedTeam];if(t)v67InstallPilot(r.car,t);}});
  }catch(e){console.error('[V6.6] models',e);}finally{window.__carsReady=true;}
 })();
 // Unused legacy base model is no longer downloaded on boot; the selected modular model is authoritative.
} else { window.__APEX_MODEL_DIAG.f26='loader-unavailable';window.__carsReady=true; }

// ---------------------------------------------------------------- LINHA DE REFERÊNCIA
// Traçado de menor curvatura dentro da pista; verde = acelera, amarelo = alivia, vermelho = freia (muda com a sua velocidade)
var steerAssist = (() => { try { const v = +localStorage.getItem('apex_assist'); return v >= 0 && v <= 2 ? v : 0; } catch (e) { return 0; } })();
var rlineMode = (() => { try { const v = localStorage.getItem('apex_rline'); return v == null ? 2 : +v; } catch (e) { return 2; } })();
const RL = (() => {
  const lat = new Float32Array(N), lim = HW - 1.4;
  for (let it = 0; it < 2500; it++) for (let i = 0; i < N; i++) {
    const a = (i + N - 1) % N, b = (i + 1) % N;
    const mx = (PX[a] + NX[a] * lat[a] + PX[b] + NX[b] * lat[b]) / 2 - PX[i], mz = (PZ[a] + NZ[a] * lat[a] + PZ[b] + NZ[b] * lat[b]) / 2 - PZ[i];
    lat[i] = clamp(lat[i] + ((mx * NX[i] + mz * NZ[i]) - lat[i]) * 0.6, -lim, lim);
  }
  // velocidade possível no traçado (aderência em curva + frenagem para trás)
  const px = i => PX[i] + NX[i] * lat[i], pz = i => PZ[i] + NZ[i] * lat[i];
  const va = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = (i + N - 2) % N, b = (i + 2) % N;
    const ax = px(i) - px(a), az = pz(i) - pz(a), bx = px(b) - px(i), bz = pz(b) - pz(i);
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), cr = Math.abs(ax * bz - az * bx);
    const k = (2 * cr) / (la * lb * Math.hypot(ax + bx, az + bz) + 1e-6);
    va[i] = k < 1e-4 ? VMAX : Math.min(VMAX, (G1 + Math.sqrt(G1 * G1 + 4 * k * G0)) / (2 * k));
  }
  for (let pass = 0; pass < 2; pass++) for (let i = N - 1; i >= 0; i--) va[i] = Math.min(va[i], Math.sqrt(va[(i + 1) % N] ** 2 + 2 * BRAKE * 0.8 * DS));
  // malha: fita de 0,8 m, uma fatia a cada ~2 m
  const M = Math.ceil(L / 2), STEP = L / M, pos = new Float32Array(M * 6), col = new Float32Array(M * 8), idx = [], o = {};
  const latAt = d => { const f = mod(d, L) / DS; let i = Math.floor(f); const t = f - i; i %= N; return lat[i] + (lat[(i + 1) % N] - lat[i]) * t; };
  for (let k = 0; k < M; k++) {
    const d = k * STEP; sampleTrack(d, o); const l = latAt(d);
    const cx = o.x + o.nx * l, cz = o.z + o.nz * l;
    pos.set([cx - o.nx * 0.4, 0.045, cz - o.nz * 0.4, cx + o.nx * 0.4, 0.045, cz + o.nz * 0.4], k * 6);
    const a = k * 2, b = ((k + 1) % M) * 2; idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const cAttr = new THREE.BufferAttribute(col, 4); cAttr.setUsage(THREE.DynamicDrawUsage);g.setAttribute('color', cAttr); g.setIndex(idx.concat(idx));g.setDrawRange(0,0);
  visualBudget.racingLineFullTriangles=M*2;
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  mesh.renderOrder = 2; mesh.frustumCulled = false; scene.add(mesh);
  const vaAt = d => { const f = mod(d, L) / DS; let i = Math.floor(f); const t = f - i; i %= N; return va[i] + (va[(i + 1) % N] - va[i]) * t; };
  return { lat, va, mesh, cAttr, M, STEP, vaAt };
})();
function updateRacingLine() {
  const on = rlineMode > 0 && (state === ST.PLAYING || state === ST.PAUSED);
  RL.mesh.visible = on; if (!on){visualBudget.racingLineTriangles=0;return;}
  const p = player, v = Math.hypot(p.vx,p.vz), col=RL.cAttr.array;
  const plan=ribbonWindow(p.dist,L,RL.M,320);
  RL.mesh.geometry.setDrawRange(plan.offset,plan.indexCount);
  visualBudget.racingLineTriangles=plan.count*2;
  // Include the final edge's vertices, including the seam at start/finish.
  for(let j=0;j<=plan.count&&j<RL.M;j++){
    const k=(plan.first+j)%RL.M,d=k*RL.STEP,ahead=Math.max(0,ribbonAhead(j,plan));
    const va=RL.vaAt(d),arrive=Math.min(VMAX,Math.sqrt(v*v+ACC*ahead));
    let r,g,bl;
    if(arrive>va+1.5){r=.95;g=.12;bl=.1;}
    else if(arrive>va-7&&va<VMAX-2){r=1;g=.78;bl=.1;}
    else{r=.15;g=.9;bl=.35;}
    const al=(rlineMode===1&&g>.85?0:.7)*ribbonAlpha(ahead,320),o=k*8;
    col[o]=col[o+4]=r;col[o+1]=col[o+5]=g;col[o+2]=col[o+6]=bl;col[o+3]=col[o+7]=al;
  }
  RL.cAttr.needsUpdate=true;
}
let _rlT = 0;
function updateRacingLineFrame(t) { if (t - _rlT >= 90) { _rlT = t; updateRacingLine(); } }

// ---------------------------------------------------------------- APLICA O RELEVO
// Objetos parados: os pequenos sobem inteiros; os grandes (pista, zebras, muros, linha) têm cada vértice ajustado.
const terrainLOD=createTerrainLOD();
function applyRelief() {
  if (HG.flat || window.__reliefDone) return;
  window.__reliefDone = true;
  const skip = new Set([player.car.group, scCar.g, window.__grassPlane, sunDisc]);
  for (const a of ais) skip.add(a.car.group);
  for (const q of debris) skip.add(q.m); for (const q of sparks) skip.add(q.m); for (const q of smoke) skip.add(q.sp);
  try { for (const m of mechanics) skip.add(m); } catch (e) {}
  try { if (ghostCar) skip.add(ghostCar); } catch (e) {}
  const use = new Map(); scene.traverse(o => { if (o.isMesh && o.geometry) use.set(o.geometry, (use.get(o.geometry) || 0) + 1); });
  const v = new THREE.Vector3(), box = new THREE.Box3(), c = new THREE.Vector3(), inv = new THREE.Matrix4(), mat = new THREE.Matrix4();
  const visit = o => {
    if (skip.has(o) || o.isLight || o.isSprite || o.isPoints || o.isLine || o.isCamera || o.renderOrder <= -5) return;
    o.updateMatrixWorld(true);
    box.setFromObject(o); if (box.isEmpty() || box.min.y > 60) return;
    const ext = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    if (o.isInstancedMesh) {
      for (let k = 0; k < o.count; k++) {
        o.getMatrixAt(k, mat); v.setFromMatrixPosition(mat).applyMatrix4(o.matrixWorld);
        mat.elements[13] += groundH(v.x, v.z); o.setMatrixAt(k, mat);
      }
      o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere && o.computeBoundingSphere(); return;
    }
    if (ext < 45) { box.getCenter(c); o.position.y += groundH(c.x, c.z); o.updateMatrixWorld(true); return; }
    if (o.isMesh && o.geometry && use.get(o.geometry) === 1 && o.geometry.attributes.position) {
      const pa = o.geometry.attributes.position; inv.copy(o.matrixWorld).invert();
      for (let k = 0; k < pa.count; k++) { v.fromBufferAttribute(pa, k).applyMatrix4(o.matrixWorld); v.y += groundH(v.x, v.z); v.applyMatrix4(inv); pa.setXYZ(k, v.x, v.y, v.z); }
      pa.needsUpdate = true; if(o.geometry.userData.trackRibbon)o.geometry.computeVertexNormals(); o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere(); return;
    }
    for (const ch of o.children.slice()) visit(ch);
  };
  for (const ch of scene.children.slice()) visit(ch);
  // terreno de grama com relevo (escreve profundidade: morro esconde o que está atrás)
  const gp = window.__grassPlane, n = HG.nx, m = HG.nz;
  let edge=0,ec=0;
  for(let j=0;j<m;j++)for(let i=0;i<n;i++)if(i===0||j===0||i===n-1||j===m-1){edge+=HG.g[j*n+i];ec++;}
  const tm=gp.material.clone();tm.color.setHex(TRACK_ENV.grassTint);tm.depthWrite=true;tm.polygonOffset=true;tm.polygonOffsetFactor=2;tm.polygonOffsetUnits=2;
  for(const tile of terrainTiles(HG)){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(tile.position,3));geo.setAttribute('uv',new THREE.BufferAttribute(tile.uv,2));geo.setAttribute('normal',new THREE.BufferAttribute(tile.normal,3));const plan=coarseTerrainIndices(tile,{protectedVertices:tile.protectedVertices});
    const indices=new Uint16Array(tile.index.length+(plan.index.length<tile.index.length?plan.index.length:0));indices.set(tile.index);if(plan.index.length<tile.index.length)indices.set(plan.index,tile.index.length);
    geo.setIndex(new THREE.BufferAttribute(indices,1));geo.computeBoundingSphere();
    const terr=new THREE.Mesh(geo,tm);terr.receiveShadow=true;terr.renderOrder=-1;terr.name='TrackTerrainTile';scene.add(terr);terrainLOD.add(terr,tile,plan);
  }
  gp.position.y=edge/Math.max(1,ec)-.6;
  console.log('[F1] relevo aplicado');
}

// ---------------------------------------------------------------- TELA DE CARREGAMENTO
let _apxLoadN = 0;
const APX_LOAD_TOTAL = 6;
function apxLoadStep(txt) {
  _apxLoadN++;
  const b = document.getElementById('apxLoadBar'), t = document.getElementById('apxLoadTxt');
  if (b) b.style.width = Math.min(100, 8 + 92 * _apxLoadN / APX_LOAD_TOTAL) + '%';
  if (t && txt) t.textContent = txt;
}
function apxLoadDone() {
  if (!window.__apxModuleComplete) return;
  window.__apxBootReady = true;
  const o = document.getElementById('apxLoad'); if (!o || o.dataset.done) return;
  o.dataset.done = '1'; o.style.opacity = '0'; setTimeout(() => o.remove(), 500);
}
const apxDelay = ms => new Promise(resolve => setTimeout(resolve, ms));
const apxNextFrame = () => new Promise(resolve => {
  let done = false;
  const finish = () => { if (done) return; done = true; resolve(); };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(finish);
  setTimeout(finish, 250);
});
(async () => {
  // Os carros procedurais já estão prontos. Modelos detalhados e mecânicos continuam
  // carregando em segundo plano e substituem o visual básico quando terminarem.
  window.__carsReady = true;
  window.__crewReady = true;
  apxLoadStep('Preparando pista…');
  try { applyRelief(); scene.userData.ribbonBatches=mergeRoadRibbons(THREE,scene); } catch (e) { console.warn('[F1] relevo:', e); }

  // Compilação de shaders melhora a primeira aparição dos carros, mas não pode prender
  // o jogador em um splash infinito quando o driver gráfico demora ou não suporta async.
  const compileTask = Promise.resolve().then(() => {
    if (renderer.compileAsync) return renderer.compileAsync(scene, camera);
    renderer.compile(scene, camera);
  }).catch(e => { console.warn('[F1] shaders:', e); });
  await Promise.race([compileTask, apxDelay(3500)]);
  apxLoadStep('Finalizando…');
  await apxNextFrame();
  await apxNextFrame();
  apxLoadStep('Pronto!');
  apxLoadDone();
  // Retoma campeonato apenas se a recarga foi solicitada nos últimos 30 segundos.
  // Flags antigas não podem pular o menu e lançar uma corrida inesperadamente.
  try {
    const pending = localStorage.getItem('apex_champ_go') === '1';
    const issuedAt = Number(localStorage.getItem('apex_champ_go_at') || 0);
    const age = Date.now() - issuedAt;
    if (pending && issuedAt > 0 && age >= 0 && age < 30000) setTimeout(chStartWeekend, 600);
    else { localStorage.removeItem('apex_champ_go'); localStorage.removeItem('apex_champ_go_at'); }
  } catch (e) {}
})();
// Última proteção: mesmo se uma etapa opcional acima não resolver, o menu aparece.
setTimeout(() => {
  const o = document.getElementById('apxLoad');
  if (o && !o.dataset.done) {
    const t = document.getElementById('apxLoadTxt');
    if (t) t.textContent = 'Iniciando com modelos leves…';
    apxLoadDone();
  }
}, 9000);

// ---------------------------------------------------------------- HUD COCKPIT: MGU-K + BRAKE BIAS
const cockpitHud = document.createElement('div');
cockpitHud.id = 'cockpitHud';
cockpitHud.style.cssText = `
  position:fixed;bottom:clamp(100px,18vh,140px);right:clamp(16px,3vw,32px);
  background:rgba(6,8,14,.75);border:1px solid #2a2e38;border-radius:8px;
  padding:6px 12px;font-size:11px;line-height:1.8;display:none;z-index:7;pointer-events:none`;
document.body.appendChild(cockpitHud);

function updateCockpitHud() {
  if (camMode !== 2 || state !== ST.PLAYING) { cockpitHud.style.display = 'none'; return; }
  cockpitHud.style.display = 'block';
  const em = ENGINE_MAP[engineMap - 1];
  cockpitHud.innerHTML =
    `<div style="color:${em.col};font-weight:900">MGU-K: ${em.label}</div>` +
    `<div style="color:#9aa3b2">BIAS: ${brakeBias}% DF</div>` +
    `<div style="color:${brakeTemp > 700 ? '#ff4040' : '#9aa3b2'}">FREIS: ${Math.round(brakeTemp)}°C</div>`;
}

// ---------------------------------------------------------------- EXTRAS FRAME HOOK (chamado pelo frame() a cada tick)
function stepSessionSystems(dt) {
  if (state !== ST.PLAYING || !started) return;

  // Safety Car

  // Qualifying
  stepQuali(dt);
  if(QUALI.phase==='break'&&QUALI.active||QUALI.phase==='done'&&window.__apxPitSession?.kind==='quali')return;

  // Temperatura dos freios: a energia dissipada cresce bastante com a velocidade.
  // O fade é aplicado dentro do cálculo da força de frenagem, sem empurrar o carro.
  const brakeLoad = Math.max(Number(player._brakeFiltered) || inputBrake, keys.hb ? 1 : 0);
  const brakeSpeed = clamp(Math.abs(player.vf) / VMAX, 0, 1.1);
  const brakeHeatIn = 175 * brakeLoad * Math.pow(brakeSpeed, 1.7);
  const brakeCooling = 12 + 22 * brakeSpeed;
  brakeTemp = clamp(brakeTemp + (brakeHeatIn - brakeCooling) * dt, 0, 1000);

  // Engine map: ajusta vmax efetivo via ERS flag
  const em = ENGINE_MAP[engineMap - 1];
  if (engineMap === 3 && player.ers > 0.05) {
    // PUSH: consome ERS extra para ganhar velocidade
    if (inputGas > 0.05) player.ers = Math.max(0, player.ers - 0.1 * inputGas * dt);
    if (player.vf > 0 && player.vf < VMAX * em.vmaxMul) {
      player.vf = Math.min(player.vf + 2 * dt, VMAX * em.vmaxMul);
    }
  } else if (engineMap === 1) {
    // ECO: limita velocidade máxima
    if (player.vf > VMAX * em.vmaxMul) player.vf = Math.max(player.vf - 3 * dt, VMAX * em.vmaxMul);
  }

  // Temperatura dos 4 pneus
  const sp  = Math.abs(player.vf);
  const slip = Math.abs(player.vl);
  const {amount:lateralLoad,outside}=tyreCornerLoad(player.drivingLoad?.lateralG||0);
  const brakeLoadTyre = clamp(Number(player._brakeFiltered) || inputBrake, 0, 1);
  const throttleLoadTyre = clamp(Number(player._throttleFiltered) || inputGas, 0, 1);
  const wetOffset = wet ? -9 : 0;
  // Diferencia térmica entre rodas: pneus externos aquecem mais nas curvas;
  // dianteiros recebem carga adicional em frenagem e traseiros na tração.
  const wheelLoads = [
    lateralLoad * (outside===0 ? 9 : 2.5) + brakeLoadTyre * 7,
    lateralLoad * (outside===1 ? 9 : 2.5) + brakeLoadTyre * 7,
    lateralLoad * (outside===0 ? 7.5 : 2) + throttleLoadTyre * 5,
    lateralLoad * (outside===1 ? 7.5 : 2) + throttleLoadTyre * 5
  ];
  for (let i = 0; i < 4; i++) {
    const targetTemp = clamp(62 + sp * 0.42 + slip * 1.25 + wheelLoads[i] + tyreHeatAt(tyreSetupCache,i) * clamp(sp/15,0,1) + wetOffset - (player.offroad ? 8 : 0), 42, 122);
    const response = targetTemp > tireTemp4[i] ? 0.10 : (wet ? 0.13 : 0.065);
    tireTemp4[i] += (targetTemp - tireTemp4[i]) * Math.min(1, response * dt);
  }

  updateDRSZone();
  // Racecraft runs exclusively on the fixed physics clock.
}
_extrasFrameFn = function(dt) {
  if(state!==ST.PLAYING)return;
  // Rádio warnings automáticos
  if (brakeTemp > 800 && Math.random() < 0.002) radio('Freios superaquecendo, alivie o ritmo.', 'warn', 6);
  if ((player.tyreTemp > 0.92 || tireTemp4.some(t => t > 112)) && Math.hypot(player.vx, player.vz) > 15 && Math.random() < 0.002) radio('Pneus superaquecendo! Alivie a derrapagem.', 'warn', 12);
  if (player.tyreTemp > 0.6 && player.tyreTemp < 0.8 && Math.random() < 0.001) radio('Pneus na temperatura ideal. Bom ritmo.', 'pb', 30);

  // Painel legado oculto por CSS: dados já estão no volante e no MFD.
};

// gripMul e stepPlayer são function declarations; modificações são feitas via _extrasFrameFn

// ---------------------------------------------------------------- Hook de teclado para novas ações
window.addEventListener('keydown', e => {
  if (state !== ST.PLAYING && state !== ST.PAUSED) return;
  if (e.repeat) return;
  if (e.code === 'Digit1') { engineMap = 1; showMsg('MGU-K: ECO', 1.5); }
  if (e.code === 'Digit2') { engineMap = 2; showMsg('MGU-K: STD', 1.5); }
  if (e.code === 'Digit3') { engineMap = 3; showMsg('MGU-K: PUSH', 1.5); }
  if (e.code === 'BracketLeft')  { brakeBias = Math.max(45, brakeBias - 1); showMsg('BRAKE BIAS: ' + brakeBias + '% DF', 1); }
  if (e.code === 'BracketRight') { brakeBias = Math.min(60, brakeBias + 1); showMsg('BRAKE BIAS: ' + brakeBias + '% DF', 1); }
});

// Hook de crossLine registrado após os objetos SC e QUALI estarem definidos
window._onCrossLine = () => {};

// ---------------------------------------------------------------- Garantir que btnAgain e btnRestart respeitem o estado
$('btnAgain').removeEventListener('click', startRace);
$('btnAgain').addEventListener('click', () => { state = ST_TEAM; showUI(); });

console.log('[F1] Features extras carregadas: team-select, safety-car, qualifying, key-remap, telemetria, engine-map, brake-bias');

// ================================================================ LILANOLIMITE FEATURES ================================================================

// ---------------------------------------------------------------- 1. G-FORCE HUD
const gfHud = document.createElement('div');
gfHud.id = 'gfHud';
gfHud.style.cssText = `position:fixed;left:clamp(16px,3vw,32px);bottom:clamp(80px,14vh,120px);
  background:rgba(6,8,14,.8);border:1px solid #2a2e38;border-radius:10px;
  padding:8px 14px;font-size:12px;line-height:1.9;display:none;z-index:7;pointer-events:none;
  font-family:'Orbitron',sans-serif;min-width:120px`;
document.body.appendChild(gfHud);

// G-meter circular canvas
const gmCanvas = document.createElement('canvas');
gmCanvas.width = 90; gmCanvas.height = 90;
gmCanvas.style.cssText = 'display:block;margin:4px auto 2px';
gfHud.insertAdjacentElement('beforeend', gmCanvas);
const gmCtx = gmCanvas.getContext('2d');

let gLat = 0, gLon = 0; // aceleração lateral e longitudinal em G
function updateGForce() {
  // Presentation only: the load is filtered in the fixed-step solver.
  gLat=-(player.drivingLoad?.lateralG||0);
  gLon=-(player.drivingLoad?.longitudinalG||0);
}

function drawGMeter() {
  const c = gmCtx, cx = 45, cy = 45, r = 36;
  c.clearRect(0, 0, 90, 90);
  // fundo
  c.beginPath(); c.arc(cx, cy, r, 0, 6.283);
  c.fillStyle = 'rgba(0,0,0,.55)'; c.fill();
  c.strokeStyle = '#2a2e38'; c.lineWidth = 1.5; c.stroke();
  // círculos de referência (1G, 2G, 3G)
  for (const gr of [1,2,3]) {
    c.beginPath(); c.arc(cx, cy, r * gr/4, 0, 6.283);
    c.strokeStyle = gr === 2 ? '#ff4040' : '#3a4050'; c.lineWidth = 0.8; c.stroke();
  }
  // eixos
  c.strokeStyle = '#3a4050'; c.lineWidth = 0.8;
  c.beginPath(); c.moveTo(cx - r, cy); c.lineTo(cx + r, cy); c.stroke();
  c.beginPath(); c.moveTo(cx, cy - r); c.lineTo(cx, cy + r); c.stroke();
  // ponto
  const scale = r / 4;
  const px = cx + gLat * scale, py = cy - gLon * scale;
  const totalG = Math.hypot(gLat, gLon);
  const col = totalG > 3 ? '#ff2a1f' : totalG > 2 ? '#ffd21a' : '#27d679';
  c.beginPath(); c.arc(px, py, 5, 0, 6.283);
  c.fillStyle = col; c.fill();
  // rótulos
  c.fillStyle = '#6b7382'; c.font = '7px Orbitron,monospace'; c.textAlign = 'center';
  c.fillText('LAT', cx, cy - r + 10);
}

function renderGfHud() {
  if (state !== ST.PLAYING || !started) { gfHud.style.display = 'none'; return; }
  gfHud.style.display = 'block';
  drawGMeter();
  const aG = Math.hypot(gLat, gLon).toFixed(2);
  const latCol = Math.abs(gLat) > 3 ? '#ff2a1f' : Math.abs(gLat) > 2 ? '#ffd21a' : '#27d679';
  const lonCol = gLon < -2 ? '#ff2a1f' : gLon > 1.5 ? '#ffd21a' : '#27d679';
  // Atualiza texto abaixo do canvas (usar span persistente)
  let txt = gfHud.querySelector('.gftxt');
  if(!txt){txt=document.createElement('div');txt.className='gftxt';for(let i=0;i<3;i++)txt.appendChild(document.createElement('div'));gfHud.appendChild(txt);}
  const [lat,lon,total]=txt.children;lat.style.color=latCol;lon.style.color=lonCol;total.style.color='#9aa3b2';
  lat.textContent=`LAT ${gLat>=0?'+':''}${gLat.toFixed(2)}G`;lon.textContent=`LON ${gLon>=0?'+':''}${gLon.toFixed(2)}G`;total.textContent=`TOTAL ${aG}G`;
}

// ---------------------------------------------------------------- 2. CORNER NAME BANNERS
const CORNERS = [
  { name: 'S DO SENNA', s: 0.09 },
  { name: 'CURVA LONGA', s: 0.21 },
  { name: 'CHICANE SUL', s: 0.37 },
  { name: 'CURVA RÁPIDA', s: 0.52 },
  { name: 'CARACOL', s: 0.67 },
  { name: 'RETÃO NORTE', s: 0.82 },
];
// Converte fração de volta em distância real
const cornerBanner = document.createElement('div');
cornerBanner.id = 'cornerBanner';
cornerBanner.style.cssText = `position:fixed;top:clamp(80px,13vh,110px);left:50%;transform:translateX(-50%);
  background:rgba(6,8,14,.88);border-left:3px solid #e10600;
  padding:6px 22px 6px 14px;font-family:'Orbitron',sans-serif;font-size:14px;font-weight:700;
  letter-spacing:2px;color:#fff;display:none;z-index:9;pointer-events:none;white-space:nowrap;
  transition:opacity 0.3s`;
document.body.appendChild(cornerBanner);

let _cornerT = 0, _lastCornerFrac = -1;
function checkCornerBanner(dt) {
  if (state !== ST.PLAYING || !started) { cornerBanner.style.display = 'none'; return; }
  const frac = mod(player.s, L) / L;
  for (const cr of CORNERS) {
    const df = mod(frac - cr.s + 0.5, 1) - 0.5;
    if (Math.abs(df) < 0.012 && _lastCornerFrac !== cr.s) {
      cornerBanner.textContent = cr.name;
      cornerBanner.style.display = 'block';
      cornerBanner.style.opacity = '1';
      _cornerT = 2.5;
      _lastCornerFrac = cr.s;
      break;
    }
  }
  if (_lastCornerFrac >= 0 && mod(frac - _lastCornerFrac + 0.5, 1) > 0.04) _lastCornerFrac = -1;
  if (_cornerT > 0) {
    _cornerT -= dt;
    if (_cornerT <= 0.5) cornerBanner.style.opacity = (_cornerT / 0.5).toString();
    if (_cornerT <= 0) { cornerBanner.style.display = 'none'; _cornerT = 0; }
  }
}

// ---------------------------------------------------------------- 3. ALTITUDE GRAPH OVERLAY
// Perfil de altitude do terreno efetivamente utilizado pelo jogo.
const altCanvas = document.createElement('canvas');
altCanvas.width = 200; altCanvas.height = 56; altCanvas.id = 'altGraph';
altCanvas.style.cssText = `position:fixed;left:clamp(16px,3vw,32px);top:clamp(80px,13vh,110px);
  display:none;z-index:7;pointer-events:none;border-radius:6px;`;
document.body.appendChild(altCanvas);
const altCtx = altCanvas.getContext('2d');

// Perfil real do terreno usado pelo carro, com fundo estático reutilizado.
const ALT_PROFILE = Float32Array.from({length:N},(_,i)=>groundH(PX[i],PZ[i]));
let altMin=Infinity,altMax=-Infinity;
for(const y of ALT_PROFILE){altMin=Math.min(altMin,y);altMax=Math.max(altMax,y);}
const altY=i=>48-(ALT_PROFILE[i]-altMin)/Math.max(.01,altMax-altMin)*40;
const altitudeBase=document.createElement('canvas');altitudeBase.width=200;altitudeBase.height=56;
{
 const c=altitudeBase.getContext('2d');c.fillStyle='rgba(6,8,14,.78)';c.beginPath();c.roundRect(0,0,200,56,6);c.fill();
 c.beginPath();for(let j=0;j<=200;j++){const i=Math.min(N-1,Math.floor(j/200*N)),y=altY(i);if(j===0)c.moveTo(j,y);else c.lineTo(j,y);}
 c.strokeStyle='#27d679';c.lineWidth=1.5;c.stroke();c.lineTo(200,56);c.lineTo(0,56);c.closePath();c.fillStyle='rgba(39,214,121,.12)';c.fill();
 c.fillStyle='#9aa3b2';c.font='8px Arial,sans-serif';c.fillText('ALTITUDE',6,11);
}
function drawAltGraph() {
  if(state!==ST.PLAYING||!started){altCanvas.style.display='none';return;}
  altCanvas.style.display='block';
  const pi=Math.round(mod(player.dist,L)/DS)%N;
  altCtx.clearRect(0,0,200,56);altCtx.drawImage(altitudeBase,0,0);
  altCtx.beginPath();altCtx.arc(pi/N*200,altY(pi),4,0,6.283);altCtx.fillStyle='#e10600';altCtx.fill();
}

// ---------------------------------------------------------------- 4. GIROSCÓPIO MOBILE
let gyroEnabled = false;
let gyroGamma = 0, gyroBeta = 0; // lateral, frente/trás
function initGyro() {
  if (!window.DeviceOrientationEvent) return;
  const handler = e => {
    if (!gyroEnabled) return;
    // gamma: inclinação lateral (-90 a +90) → steering
    // beta: inclinação frente/trás (-180 a +180) → throttle/brake
    gyroGamma = clamp((e.gamma || 0) / 45, -1, 1);  // normalizado -1..1
    gyroBeta  = clamp(((e.beta || 0) - 10) / 30, -1, 1); // inclinado pra frente = aceleração
  };
  if (typeof DeviceOrientationEvent.requestPermission === 'function') {
    // iOS 13+: precisa de permissão
    document.addEventListener('pointerup', async () => {
      if (gyroEnabled) return;
      try {
        const perm = await DeviceOrientationEvent.requestPermission();
        if (perm === 'granted') { window.addEventListener('deviceorientation', handler); gyroEnabled = true; showMsg('GIROSCÓPIO ATIVADO', 1.5); }
      } catch(e) {}
    }, { once: true });
  } else {
    window.addEventListener('deviceorientation', handler);
  }
}
// Botão de toggle do giroscópio no touchSm
const gyroBtn = document.createElement('button');
gyroBtn.id = 'gyroBtn'; gyroBtn.textContent = 'GYRO';
gyroBtn.style.cssText = 'width:52px;height:52px;font-size:12px;border-radius:12px;border:2px solid rgba(255,255,255,.5);background:rgba(10,12,18,.5);color:#fff;font-weight:800;font-family:inherit;touch-action:none;';
gyroBtn.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (!gyroEnabled) {
    gyroEnabled = true;
    gyroBtn.style.borderColor = '#27d679';
    showMsg('GIROSCÓPIO ON', 1.0);
    initGyro();
  } else {
    gyroEnabled = false;
    gyroBtn.style.borderColor = 'rgba(255,255,255,.5)';
    showMsg('GIROSCÓPIO OFF', 1.0);
  }
});
const touchSmEl = document.getElementById('touchSm');
if (touchSmEl) touchSmEl.appendChild(gyroBtn);

function applyGyroControls(dt) {
  if (!gyroEnabled || !isTouch) return;
  if (state !== ST.PLAYING || !started) return;
  // steering: gamma lateral
  steerInput = gyroGamma;
  // throttle/brake: beta (inclinado pra frente = positivo beta = acelerar)
  if (gyroBeta < -0.15) {
    keys.gas = true; keys.brake = false;
  } else if (gyroBeta > 0.25) {
    keys.gas = false; keys.brake = true;
  } else {
    keys.gas = false; keys.brake = false;
  }
}

// ---------------------------------------------------------------- 5. GHOST CAR (FANTASMA)
const GHOST_INTERVAL = 20; // grava posição a cada 20 amostras
const GHOST_MAX = Math.ceil(N / GHOST_INTERVAL) * (LAPS + 1);
let ghostData = null;      // { positions: Float32Array[GHOST_MAX*3], headings: Float32Array }
let ghostFrame = 0;        // frame atual na gravação
let ghostRecording = [];   // [ {x,z,h,dist} ] — temporário
let ghostActive = false;   // true quando tem ghost para mostrar
let ghostDist = 0;         // posição do fantasma na pista (player.dist equivalente)
let ghostDelta = 0;        // delta de tempo em segundos (+= fantasma está atrás)
let ghostFrameIdx = 0;     // índice da posição do fantasma na array
let _ghostTick = 0;        // contador de ticks físicos

// carro fantasma visual
const ghostCar = (() => {
  const g = new THREE.Group();
  const bodyGeo = new THREE.BoxGeometry(1.8, 0.35, 4.2);
  const mat = new THREE.MeshBasicMaterial({ color: 0x00aaff, transparent: true, opacity: 0.28, depthWrite: false });
  g.add(new THREE.Mesh(bodyGeo, mat));
  // cockpit
  const hoodGeo = new THREE.BoxGeometry(0.9, 0.22, 1.2);
  const hood = new THREE.Mesh(hoodGeo, mat); hood.position.set(0, 0.28, 0.4); g.add(hood);
  g.visible = false;
  scene.add(g);
  return g;
})();

function ghostStartLap() {
  _ghostTick = 0;
  ghostRecording.push({ x: player.x, z: player.z, h: player.h, dist: player.dist });
}

function ghostRecordTick(phyDt) {
  if (state !== ST.PLAYING || !started || player.lap < 1) return;
  _ghostTick++;
  if (_ghostTick % GHOST_INTERVAL === 0) {
    ghostRecording.push({ x: player.x, z: player.z, h: player.h, dist: player.dist });
  }
}

function ghostSaveLap(lapTime) {
  // Salva apenas se for a melhor volta
  if (isFinite(bestLap) && lapTime >= bestLap) { ghostRecording = []; return; }
  if (ghostRecording.length < 4) { ghostRecording = []; return; }
  ghostData = ghostRecording.slice();
  ghostActive = true;
  ghostFrameIdx = 0;
  ghostRecording = [];
  console.log('[F1] Ghost salvo:', ghostData.length, 'pontos');
}

function updateGhost(dt) {
  if (!ghostActive || !ghostData || state !== ST.PLAYING || !started) {
    ghostCar.visible = false; return;
  }
  // Avança o ghost na proporção do tempo
  ghostFrameIdx += dt * (GHOST_INTERVAL / (bestLap / ghostData.length));
  if (ghostFrameIdx >= ghostData.length) ghostFrameIdx = 0;
  const fi = Math.floor(ghostFrameIdx) % ghostData.length;
  const gp = ghostData[fi];
  ghostCar.position.set(gp.x, groundH(gp.x, gp.z), gp.z);
  ghostCar.rotation.y = gp.h;
  ghostCar.visible = true;

  // Delta: compara distância do player vs distância do ghost no mesmo instante
  const pDist = mod(player.dist, L);
  const gDist = mod(gp.dist, L);
  ghostDelta = (gDist - pDist) / Math.max(1, (bestLap > 0 ? L / bestLap : 60));
  ghostDelta = clamp(ghostDelta, -99, 99);
}

function renderGhostDelta() {
  let el = document.getElementById('ghostDeltaHud');
  if (!ghostActive || state !== ST.PLAYING || !started) {
    if (el) el.style.display = 'none'; return;
  }
  if (!el) {
    el = document.createElement('div'); el.id = 'ghostDeltaHud';
    el.style.cssText = `position:fixed;top:clamp(55px,10vh,80px);right:clamp(16px,3vw,32px);
      font-family:'Orbitron',sans-serif;font-size:18px;font-weight:900;
      text-shadow:0 0 8px rgba(0,0,0,.9);z-index:9;pointer-events:none;`;
    document.body.appendChild(el);
  }
  el.style.display = 'block';
  const sign = ghostDelta >= 0 ? '+' : '';
  const col = ghostDelta > 0.1 ? '#27d679' : ghostDelta < -0.1 ? '#ff4040' : '#ffd21a';
  el.style.color = col;
  el.textContent = 'ΔGHOST ' + sign + ghostDelta.toFixed(2) + 's';
}

// ---------------------------------------------------------------- Hook no crossLine para o ghost
const _origCrossLine = window._onCrossLine;
window._onCrossLine = () => {
  if (_origCrossLine) _origCrossLine();
  if (state === ST.PLAYING && player.lap > 1) {
    ghostSaveLap(player.lapT || Infinity);
  }
  if (state === ST.PLAYING) ghostStartLap();
};

// ---------------------------------------------------------------- 6. Integra tudo no frame loop
const _prevExtras = _extrasFrameFn;
_extrasFrameFn = function(dt) {
  _prevExtras(dt);
  if(state===ST.PLAYING&&started&&simulationDt>0)updateGForce(simulationDt);
  else if(state!==ST.PLAYING||!started){gLat=gLon=0;}
  const t=performance.now(),body=document.body.classList,data=!body.contains('apxV16Off-data');
  const live=state===ST.PLAYING&&started;
  if(!live){gfHud.style.display='none';altCanvas.style.display='none';}
  if(visualCadence.due('gMeter',t,100,live&&data&&!body.contains('hudoff-gfHud')))renderGfHud();
  if(visualCadence.due('altitude',t,200,live&&data&&!body.contains('hudoff-altGraph')))drawAltGraph();
  checkCornerBanner(dt);
  updateGhost(dt);
  if(!live||!ghostActive)renderGhostDelta();
  else if(visualCadence.due('ghostDelta',t,100,!body.contains('apxV16Off-delta')))renderGhostDelta();
  applyGyroControls(dt);
};

// ---------------------------------------------------------------- Resetar ghost ao iniciar corrida
const _origResetRace = resetRace;
// Sobrescreve via patch no estado
document.getElementById('btnPlay') && document.getElementById('btnPlay').addEventListener('click', () => {
  ghostData = null; ghostActive = false; ghostRecording = []; ghostFrameIdx = 0;
});

initGyro();

// ================================================================
// MODO CARREIRA — Apex Rush
// ================================================================

// ---------- Dados de carreira (localStorage) ----------
function loadCareer() {
  try { return JSON.parse(localStorage.getItem('f1s3d_career') || 'null'); } catch(e) { return null; }
}
function saveCareer(c) {
  try { localStorage.setItem('f1s3d_career', JSON.stringify(c)); } catch(e) {}
}
function newCareer(driverName) {
  return {
    driverName: driverName || 'PILOTO',
    team: 'ROOKIE FC',
    season: 1,
    round: 1,
    totalRounds: 8,
    points: 0,
    wins: 0,
    podiums: 0,
    poles: 0,
    fastestLaps: 0,
    dnfs: 0,
    xp: 0,
    level: 1,
    // upgrades desbloqueados
    upgrades: { engine: 0, aero: 0, brakes: 0, tyre: 0, ers: 0 },
    // resultados de cada corrida
    results: [],
    // pontuação do campeonato (8 times)
    standings: [
      { team: 'ROOKIE FC',    points: 0,   color: '#27d679' },
      { team: 'ALPINE X',     points: 48,  color: '#0090ff' },
      { team: 'VECTOR R',     points: 61,  color: '#ff4040' },
      { team: 'PHANTOM',      points: 55,  color: '#8855ff' },
      { team: 'MERIDIAN',     points: 72,  color: '#ffd23a' },
      { team: 'STORM RC',     points: 83,  color: '#ff8800' },
      { team: 'APEX ONE',     points: 94,  color: '#00e0cc' },
      { team: 'SOVEREIGN',    points: 110, color: '#fff' },
    ],
    circuits: [
      'Circuito da Montanha', 'Oval Noturno', 'Delta Costeiro',
      'Complexo Urbano', 'Pista das Dunas', 'Hidródromo Sul',
      'Espiral de Prata', 'Grande Final'
    ],
  };
}

// Pontos F1 padrão
const PTS_TABLE = [25, 18, 15, 12, 10, 8, 6, 4];

// Verificar se tem carreira salva
let career = loadCareer();

// ---------- XP e Level ----------
const XP_PER_LEVEL = [0, 100, 250, 450, 700, 1000, 1400, 1900, 2500, 3200, 4000];
function getLevel(xp) {
  let lv = 1;
  for (let i = 1; i < XP_PER_LEVEL.length; i++) { if (xp >= XP_PER_LEVEL[i]) lv = i + 1; else break; }
  return Math.min(lv, 10);
}
function xpToNextLevel(xp, lv) {
  if (lv >= 10) return 0;
  return XP_PER_LEVEL[lv] - xp;
}

// ---------- Upgrades — efeito nos stats ----------
function getUpgradeBonus(career) {
  if (!career) return { topSpeed: 1, grip: 1, brakeEff: 1, ersCapacity: 1, tyreWear: 1 };
  const u = career.upgrades;
  return {
    topSpeed:    1 + u.engine * 0.025,   // +2.5% velocidade por nível
    grip:        1 + u.aero   * 0.02,    // +2% grip
    brakeEff:    1 + u.brakes * 0.03,    // +3% frenagem
    ersCapacity: 1 + u.ers    * 0.1,     // +10% ERS
    tyreWear:    1 - u.tyre   * 0.07,    // -7% desgaste
  };
}

// Aplica bonus de upgrade nos parâmetros do jogo
function applyCareerUpgrades() {
  if (!career || !career.upgrades) return;
  const b = getUpgradeBonus(career);
  // top speed: escala velocidade máxima do player via friction
  window._careerTopSpeedMul = b.topSpeed;
  window._careerGripMul = b.grip;
  window._careerBrakeMul = b.brakeEff;
  window._careerTyreWearMul = b.tyreWear;
}
applyCareerUpgrades();

// ---------- UI do Modo Carreira ----------
const careerOverlay = document.createElement('div');
careerOverlay.id = 'careerOverlay';
careerOverlay.style.cssText = `
  position:fixed;inset:0;background:rgba(0,0,0,.97);z-index:200;
  display:none;overflow-y:auto;font-family:'Orbitron',sans-serif;color:#fff;
`;
document.body.appendChild(careerOverlay);

function fmtPts(n) { return n + ' pts'; }

function renderCareerUI() {
  if (!career) {
    careerOverlay.innerHTML = `
      <div style="max-width:520px;margin:60px auto;padding:24px">
        <div style="font-size:28px;font-weight:900;color:#ffd23a;letter-spacing:3px;margin-bottom:4px">APEX RUSH</div>
        <div style="font-size:13px;color:#666;margin-bottom:32px;letter-spacing:2px">MODO CARREIRA</div>
        <div style="color:#9aa3b2;font-size:13px;margin-bottom:12px">Nome do piloto</div>
        <input id="careerNameInput" maxlength="16" placeholder="SEU NOME"
          style="width:100%;box-sizing:border-box;background:#111;border:1px solid #333;color:#fff;
          font-family:'Orbitron',sans-serif;font-size:18px;padding:12px 16px;border-radius:6px;
          letter-spacing:2px;outline:none;margin-bottom:24px">
        <button id="careerStartBtn"
          style="width:100%;background:#ffd23a;color:#000;font-family:'Orbitron',sans-serif;
          font-size:14px;font-weight:900;letter-spacing:2px;padding:16px;border:none;
          border-radius:6px;cursor:pointer">INICIAR CARREIRA</button>
        <button id="careerBackBtn"
          style="width:100%;margin-top:12px;background:transparent;color:#555;
          font-family:'Orbitron',sans-serif;font-size:11px;letter-spacing:2px;
          padding:12px;border:1px solid #333;border-radius:6px;cursor:pointer">VOLTAR</button>
      </div>`;
    careerOverlay.style.display = 'block';
    document.getElementById('careerNameInput').focus();
    document.getElementById('careerStartBtn').onclick = () => {
      const nm = document.getElementById('careerNameInput').value.trim().toUpperCase() || 'PILOTO';
      career = newCareer(nm); saveCareer(career); renderCareerUI();
    };
    document.getElementById('careerBackBtn').onclick = () => { careerOverlay.style.display = 'none'; };
    return;
  }

  const lv = getLevel(career.xp);
  const xpNext = xpToNextLevel(career.xp, lv);
  const xpBar = lv >= 10 ? 100 : Math.round(((career.xp - (XP_PER_LEVEL[lv-1]||0)) / (XP_PER_LEVEL[lv]-(XP_PER_LEVEL[lv-1]||0))) * 100);
  const rnd = career.round;
  const circuit = career.circuits[(rnd - 1) % career.circuits.length];
  const isLastRound = rnd > career.totalRounds;

  // classificação do campeonato (player + 7 times)
  const standHtml = career.standings.map((s, i) => {
    const isPlayer = i === 0;
    const rank = [...career.standings].sort((a,b)=>b.points-a.points).findIndex(x=>x.team===s.team)+1;
    return `<tr style="${isPlayer?'color:#ffd23a':''};font-size:11px">
      <td style="padding:4px 8px">${rank}</td>
      <td style="padding:4px 8px"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${s.color};margin-right:6px"></span>${s.team}</td>
      <td style="padding:4px 8px;text-align:right">${s.points}</td>
    </tr>`;
  }).sort((a,b)=> {
    const pa = parseInt(a.match(/(\d+)<\/td>\s*<\/tr>/)[1]);
    const pb = parseInt(b.match(/(\d+)<\/td>\s*<\/tr>/)[1]);
    return pb-pa;
  }).join('');

  // upgrades
  const ug = career.upgrades;
  const upgradeNames = {engine:'MOTOR',aero:'AERODINÂMICA',brakes:'FREIOS',tyre:'COMPOSTOS',ers:'ERS'};
  const upgradeCosts = {engine:200,aero:180,brakes:150,tyre:160,ers:220};
  const maxLevel = 5;
  const upgradeHtml = Object.keys(ug).map(k => {
    const lev = ug[k]; const cost = upgradeCosts[k] * (lev + 1);
    const pct = (lev/maxLevel)*100;
    const canBuy = career.points >= cost && lev < maxLevel;
    return `<div style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:4px">
        <span>${upgradeNames[k]}</span>
        <span style="color:#9aa3b2">${lev}/${maxLevel}</span>
      </div>
      <div style="background:#222;border-radius:4px;height:6px;margin-bottom:6px">
        <div style="background:#27d679;height:6px;border-radius:4px;width:${pct}%"></div>
      </div>
      ${lev < maxLevel ? `<button data-upg="${k}" data-cost="${cost}"
        style="font-family:'Orbitron',sans-serif;font-size:9px;padding:4px 10px;
        background:${canBuy?'#ffd23a':'#222'};color:${canBuy?'#000':'#555'};
        border:1px solid ${canBuy?'#ffd23a':'#333'};border-radius:4px;cursor:${canBuy?'pointer':'default'}">
        UPGRADE — ${cost} pts</button>` : `<span style="color:#27d679;font-size:9px">✓ MAX</span>`}
    </div>`;
  }).join('');

  // resultados anteriores
  const resultsHtml = career.results.length ? career.results.slice(-5).reverse().map(r =>
    `<tr style="font-size:10px;color:#9aa3b2">
      <td style="padding:3px 8px">${r.round}</td>
      <td style="padding:3px 8px">${r.circuit}</td>
      <td style="padding:3px 8px;color:${r.pos===1?'#ffd23a':r.pos<=3?'#fff':'#9aa3b2'}">${r.pos}º</td>
      <td style="padding:3px 8px">${r.pts} pts</td>
      <td style="padding:3px 8px">${r.bestLap}</td>
    </tr>`
  ).join('') : `<tr><td colspan="5" style="color:#444;font-size:11px;padding:12px 8px">Nenhuma corrida ainda</td></tr>`;

  careerOverlay.innerHTML = `
    <div style="max-width:600px;margin:0 auto;padding:24px 16px">

      <!-- Header -->
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:28px">
        <div>
          <div style="font-size:11px;color:#555;letter-spacing:3px">MODO CARREIRA</div>
          <div style="font-size:22px;font-weight:900;color:#ffd23a;letter-spacing:2px">${career.driverName}</div>
          <div style="font-size:11px;color:#9aa3b2">${career.team} · Nível ${lv} · ${career.points} pts</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:11px;color:#555;margin-bottom:4px">TEMPORADA ${career.season}</div>
          <div style="font-size:28px;font-weight:900">${rnd > career.totalRounds ? '✓' : rnd}/${career.totalRounds}</div>
          <div style="font-size:10px;color:#666">ETAPAS</div>
        </div>
      </div>

      <!-- XP Bar -->
      <div style="margin-bottom:24px">
        <div style="display:flex;justify-content:space-between;font-size:9px;color:#555;margin-bottom:4px">
          <span>XP ${career.xp}</span>
          ${lv<10?`<span>→ Nível ${lv+1} em ${xpNext} XP</span>`:``}
        </div>
        <div style="background:#1a1a1a;border-radius:4px;height:4px">
          <div style="background:linear-gradient(90deg,#ffd23a,#ff8c00);height:4px;border-radius:4px;width:${xpBar}%;transition:width .4s"></div>
        </div>
      </div>

      <!-- Stats rápidos -->
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:24px">
        ${[['VITÓRIAS',career.wins],['PÓDIOS',career.podiums],['POLES',career.poles],['VRs',career.fastestLaps],['DNFs',career.dnfs]].map(([l,v])=>
        `<div style="background:#111;border:1px solid #222;border-radius:6px;padding:10px 4px;text-align:center">
          <div style="font-size:18px;font-weight:900;color:#ffd23a">${v}</div>
          <div style="font-size:8px;color:#555;letter-spacing:1px">${l}</div>
        </div>`).join('')}
      </div>

      ${isLastRound ? `
      <!-- Fim de temporada -->
      <div style="background:#111;border:1px solid #ffd23a;border-radius:8px;padding:20px;margin-bottom:20px;text-align:center">
        <div style="font-size:18px;font-weight:900;color:#ffd23a;margin-bottom:8px">TEMPORADA ${career.season} CONCLUÍDA!</div>
        <div style="color:#9aa3b2;font-size:12px;margin-bottom:16px">Parabéns pela temporada. Nova temporada desbloqueada.</div>
        <button id="newSeasonBtn" style="background:#ffd23a;color:#000;font-family:'Orbitron',sans-serif;
          font-size:12px;font-weight:900;padding:12px 24px;border:none;border-radius:6px;cursor:pointer">
          PRÓXIMA TEMPORADA</button>
      </div>` : `
      <!-- Próxima corrida -->
      <div style="background:#111;border:1px solid #333;border-radius:8px;padding:16px;margin-bottom:20px">
        <div style="font-size:9px;color:#555;letter-spacing:2px;margin-bottom:4px">PRÓXIMA ETAPA — ${rnd}/${career.totalRounds}</div>
        <div style="font-size:16px;font-weight:900;margin-bottom:12px">${circuit}</div>
        <div style="font-size:10px;color:#9aa3b2;margin-bottom:16px">Temporada ${career.season} · Campeonato em andamento</div>
        <button id="careerRaceBtn" style="width:100%;background:#ffd23a;color:#000;font-family:'Orbitron',sans-serif;
          font-size:14px;font-weight:900;letter-spacing:2px;padding:14px;border:none;border-radius:6px;cursor:pointer">
          CORRER ETAPA ${rnd}</button>
      </div>`}

      <!-- Grid 2 colunas: Upgrades + Standings -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">
        <!-- Upgrades -->
        <div style="background:#0a0a0a;border:1px solid #222;border-radius:8px;padding:16px">
          <div style="font-size:9px;color:#555;letter-spacing:2px;margin-bottom:16px">UPGRADES DO CARRO</div>
          ${upgradeHtml}
        </div>
        <!-- Campeonato -->
        <div style="background:#0a0a0a;border:1px solid #222;border-radius:8px;padding:16px">
          <div style="font-size:9px;color:#555;letter-spacing:2px;margin-bottom:12px">CAMPEONATO</div>
          <table style="width:100%;border-collapse:collapse">
            <tr style="color:#444;font-size:9px"><th>P</th><th>EQUIPE</th><th>PTS</th></tr>
            ${standHtml}
          </table>
        </div>
      </div>

      <!-- Histórico -->
      <div style="background:#0a0a0a;border:1px solid #222;border-radius:8px;padding:16px;margin-bottom:20px">
        <div style="font-size:9px;color:#555;letter-spacing:2px;margin-bottom:12px">ÚLTIMAS CORRIDAS</div>
        <table style="width:100%;border-collapse:collapse">
          <tr style="color:#444;font-size:9px"><th>Etapa</th><th>Circuito</th><th>Pos</th><th>Pts</th><th>Melhor Volta</th></tr>
          ${resultsHtml}
        </table>
      </div>

      <!-- Botões -->
      <div style="display:flex;gap:12px">
        <button id="careerResetBtn" style="flex:1;background:transparent;color:#ff4040;
          font-family:'Orbitron',sans-serif;font-size:9px;letter-spacing:2px;
          padding:10px;border:1px solid #ff4040;border-radius:6px;cursor:pointer">RESETAR CARREIRA</button>
        <button id="careerCloseBtn" style="flex:2;background:transparent;color:#9aa3b2;
          font-family:'Orbitron',sans-serif;font-size:11px;letter-spacing:2px;
          padding:10px;border:1px solid #333;border-radius:6px;cursor:pointer">FECHAR</button>
      </div>
    </div>`;

  careerOverlay.style.display = 'block';

  // Events
  const raceBtn = document.getElementById('careerRaceBtn');
  if (raceBtn) raceBtn.onclick = () => {
    careerOverlay.style.display = 'none';
    window._careerRaceActive = true;
    applyCareerUpgrades();
    startRace();
  };
  const newSeasonBtn = document.getElementById('newSeasonBtn');
  if (newSeasonBtn) newSeasonBtn.onclick = () => {
    career.season++;
    career.round = 1;
    // AI times ganham pontos simulados
    career.standings.forEach((s,i) => { if(i>0) s.points += Math.floor(Math.random()*30+10); });
    saveCareer(career); renderCareerUI();
  };
  document.getElementById('careerCloseBtn').onclick = () => { careerOverlay.style.display = 'none'; };
  document.getElementById('careerResetBtn').onclick = () => {
    if (confirm('Tem certeza? Todo o progresso será perdido.')) {
      career = null; localStorage.removeItem('f1s3d_career'); renderCareerUI();
    }
  };

  // Upgrade buttons
  careerOverlay.querySelectorAll('[data-upg]').forEach(btn => {
    btn.onclick = () => {
      const k = btn.dataset.upg; const cost = parseInt(btn.dataset.cost);
      if (career.points >= cost && career.upgrades[k] < maxLevel) {
        career.points -= cost;
        career.upgrades[k]++;
        career.xp += 30;
        career.level = getLevel(career.xp);
        saveCareer(career);
        applyCareerUpgrades();
        renderCareerUI();
      }
    };
  });
}

// ---------- Botão Carreira na tela de título ----------
const careerBtn = document.createElement('button');
careerBtn.textContent = 'CARREIRA';
careerBtn.style.cssText = `
  display:block;width:100%;margin-top:10px;
  background:transparent;color:#ffd23a;
  font-family:'Orbitron',sans-serif;font-size:12px;font-weight:700;
  letter-spacing:3px;padding:12px;
  border:1px solid #ffd23a;border-radius:6px;cursor:pointer;
  transition:background .2s;
`;
careerBtn.onmouseover = () => { careerBtn.style.background = 'rgba(255,210,58,.1)'; };
careerBtn.onmouseout  = () => { careerBtn.style.background = 'transparent'; };
careerBtn.onclick = () => renderCareerUI();

// Insere após o botão de jogar no DOM (título)
const titleEl = document.getElementById('title');
if (titleEl) {
  const existing = titleEl.querySelector('button, .btn');
  if (existing) existing.parentNode.insertBefore(careerBtn, existing.nextSibling);
  else titleEl.appendChild(careerBtn);
}

// ---------- Registrar resultado de corrida ----------
const _origFinishRace = window.finishRace || null;
function careerFinishHook() {
  if (!window._careerRaceActive || !career) return;
  window._careerRaceActive = false;

  const pos = finalPos;
  const pts = PTS_TABLE[pos - 1] || 0;
  const circuit = career.circuits[(career.round - 1) % career.circuits.length];
  const bl = isFinite(bestLap) ? fmtTime(bestLap) : '--:--.---';

  // XP por resultado
  const xpGained = [80,55,40,30,22,16,12,8][pos-1] || 5;
  career.xp += xpGained;
  career.level = getLevel(career.xp);
  career.points += pts;

  if (pos === 1) career.wins++;
  if (pos <= 3) career.podiums++;
  if (player.finished) {
    // fastest lap bonus
    const pBestMs = isFinite(bestLap) ? bestLap : 9999;
    const aiBests = ais.map(a => a.lapBest || 9999);
    if (pBestMs < Math.min(...aiBests)) { career.fastestLaps++; career.points += 1; }
  } else {
    career.dnfs++;
  }

  career.results.push({ round: career.round, circuit, pos, pts, bestLap: bl, xp: xpGained });

  // Atualiza standings
  career.standings[0].points += pts;
  // Simula pontos dos AIs nessa etapa
  career.standings.forEach((s,i) => {
    if (i === 0) return;
    const aiPos = ais[i-1] ? (1 + ais.filter((a,j)=>j<i-1&&a.finished).length) : i+1;
    s.points += PTS_TABLE[Math.min(aiPos-1,7)] || 0;
  });

  career.round++;
  saveCareer(career);

  // Mostra overlay após tela de fim de corrida
  sessionLifecycle.later(() => {
    if (state === ST.FINISHED) renderCareerUI();
  }, 2000);
}

// Hook no finishRace — carreira (será completado pelo hook de objetivos abaixo)
const _origFinishRaceOrig = finishRace;
window.finishRace = function() {
  _origFinishRaceOrig.apply(this, arguments);
  if (window._careerRaceActive && career) careerFinishHook();
  sessionLifecycle.later(checkObjectives, 500);
};

// LED e LCD atualizados pelo HUD principal, sem reconstrução do painel legado oculto.


// ================================================================
// MEGA UPDATE — Chuva, Bandeiras extras, Dano, AI Personalidade,
//               Objetivos Carreira, Curbs, Skybox, Luzes traseiras
// (Safety Car e Qualifying já estão implementados nativamente acima)
// ================================================================

const clampU = (v,a,b) => Math.max(a,Math.min(b,v));

// ================================================================
// 1. CHUVA / CLIMA (complementa o botão de chuva do menu)
// ================================================================
let rainActive=false,rainIntensity=0,rainT=0;
function updateRainParticles(dt){rainIntensity=weather.rain;rainActive=rainIntensity>.015;}
const rainOverlay = document.createElement('div');
rainOverlay.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:4;transition:background .5s';
document.body.appendChild(rainOverlay);
function updateRainOverlay(){
  const bg=rainActive?`rgba(20,35,60,${(0.1*rainIntensity).toFixed(3)})`:'none';if(rainOverlay.dataset.bg!==bg){rainOverlay.dataset.bg=bg;rainOverlay.style.background=bg;}
}

// ================================================================
// 2. BANDEIRA AZUL (complementa bandeiras existentes)
// ================================================================
const flagElBlue = document.createElement('div');
flagElBlue.style.cssText=`position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);
  font-family:'Orbitron',sans-serif;font-size:28px;font-weight:900;letter-spacing:4px;
  pointer-events:none;z-index:15;display:none;text-shadow:0 2px 12px rgba(0,0,0,.9);color:#4488ff;`;
document.body.appendChild(flagElBlue);
let blueFlagT=0;
function updateBlueFlagHud(dt){
  if(blueFlagT>0){ blueFlagT-=dt; flagElBlue.style.display='block'; }
  else { flagElBlue.style.display='none'; }
  if(!started||state!==ST.PLAYING) return;
  const st2=standings();
  const myIdx=st2.findIndex(r=>r===player);
  if(myIdx>0){
    // azul só quando um carro com volta a mais está logo atrás (vai colocar volta no jogador)
    const lapper=st2.find(r=>r!==player && (r.lap||0) > (player.lap||0) && (()=>{ const g=mod(player.dist-r.dist,L); return g>2 && g<50; })());
    if(lapper){ flagElBlue.textContent='🔵 BANDEIRA AZUL'; blueFlagT=1.8; }
  }
}

// ================================================================
// 3. DANO NO CARRO
// ================================================================
let dmgFront=0, dmgRear=0, dmgEngine=0;
const dmgEl=document.createElement('div');
dmgEl.id='dmgHud';
dmgEl.style.cssText=`position:fixed;bottom:clamp(165px,26vh,200px);right:clamp(16px,3vw,32px);
  font-family:'Orbitron',sans-serif;font-size:10px;color:#ff4040;
  pointer-events:none;z-index:9;display:none;line-height:1.6;text-align:right;`;
document.body.appendChild(dmgEl);

function applyDamage(type, amount){
  if(type==='front') dmgFront=clampU(dmgFront+amount,0,1);
  if(type==='rear')  dmgRear=clampU(dmgRear+amount,0,1);
  if(type==='engine') dmgEngine=clampU(dmgEngine+amount,0,1);
  if(amount>0.15) radio('Dano no carro! Verifique os danos.','dmg',8);
}
function getDamageGripMul(){ return 1 - dmgFront*0.35; }
function getDamageSpeedMul(){ return 1 - dmgRear*0.2 - dmgEngine*0.15; }
let damageHudText='';
function updateDamageHud(){const d=player._v610Damage;const peak=v610Peak(player);if(peak<.05||state!==ST.PLAYING){dmgEl.style.display='none';return;}const text='DANO · '+v610Diagnosis(player);if(text!==damageHudText){damageHudText=text;dmgEl.textContent=text;}dmgEl.style.display='block';dmgEl.style.maxWidth='250px';}
// Detecta batida do player (velocidade alta + muda drasticamente)
let prevSpd=0;
function checkPlayerCrash(dt){
  const spd=Math.hypot(player.vx,player.vz);
  const dSpd=prevSpd-spd;
  prevSpd=spd;
  if(dSpd>18&&spd<5&&player.lap>0){
    const dmg=clampU(dSpd/80,0.05,0.4);
    if(Math.random()<0.5) applyDamage('front',dmg);
    else applyDamage('rear',dmg*0.7);
    if(dSpd>35) applyDamage('engine',dmg*0.3);
    showMsg('💥 ACIDENTE!',2);

  }
}
// Reparar dano no pit stop
function repairDamage(){ dmgFront*=0.1; dmgRear*=0.1; dmgEngine*=0.15; }

// ================================================================
// 6. AI COM PERSONALIDADE
// ================================================================
// Personality is driven by AI_RATINGS in the fixed-step traffic planner.

// ================================================================
// 7. DRS ZONA REAL (ativa/desativa por trecho)
// ================================================================
// DRS_ZONES já existe no jogo — só garante lógica de ativação
function updateDRSZone(){
  if(!started||state!==ST.PLAYING) return;
  const inZone = DRS_ZONES.some(z=>{
    const d=mod(player.dist-z.start,L);
    return d<z.len;
  });
  // DRS disponível só se dentro da zona E a 1s de alguém à frente
  const st3=standings();
  const myIdx3=st3.findIndex(r=>r===player);
  let ahead1s=false;
  if(myIdx3>0){
    const ahead=st3[myIdx3-1];
    const gap3=mod(ahead.dist-player.dist,L);
    const spd3=Math.hypot(player.vx,player.vz)||1;
    ahead1s=gap3/spd3<1.1;
  }
  player.drsAvail = inZone && (ahead1s || myIdx3===0);
}

// ================================================================
// 8. OBJETIVOS DE CORRIDA (integrado ao Modo Carreira)
// ================================================================
let raceObjectives=[], objEl=null;
function setRaceObjectives(){
  if(!career) return;
  const rnd=career.round;
  // 3 objetivos por corrida, dificuldade cresce com a temporada
  raceObjectives=[
    { text:'Termine no TOP '+(Math.max(1,5-career.season)), type:'position', target:Math.max(1,5-career.season), done:false, xp:30 },
    { text:'Faça a volta mais rápida', type:'fastlap', done:false, xp:20 },
    { text:'Complete sem DNF', type:'nodns', done:false, xp:15 },
  ];
  renderObjectivesHud();
}
function renderObjectivesHud(){
  if(!career||!raceObjectives.length) return;
  if(!objEl){
    objEl=document.createElement('div'); objEl.id='objHud';
    objEl.style.cssText=`position:fixed;top:clamp(55px,10vh,80px);right:clamp(16px,3vw,32px);
      font-family:'Orbitron',sans-serif;font-size:10px;pointer-events:none;z-index:8;`;
    document.body.appendChild(objEl);
  }
  objEl.innerHTML=`<div style="color:#555;font-size:8px;letter-spacing:2px;margin-bottom:4px">OBJETIVOS</div>`+
    raceObjectives.map(o=>`<div style="color:${o.done?'#27d679':'#9aa3b2'};margin-bottom:2px">
      ${o.done?'✓':' '} ${o.text} <small style="color:#ffd23a">+${o.xp}xp</small>
    </div>`).join('');
}
function checkObjectives(){
  if(!career||!raceObjectives.length||state!==ST.FINISHED) return;
  let bonusXP=0;
  raceObjectives.forEach(o=>{
    if(o.done) return;
    if(o.type==='position'&&finalPos<=o.target){ o.done=true; bonusXP+=o.xp; }
    if(o.type==='fastlap'){
      const aiBests2=ais.map(a=>a.lapBest||9999);
      if(isFinite(bestLap)&&bestLap<Math.min(...aiBests2)){ o.done=true; bonusXP+=o.xp; }
    }
    if(o.type==='nodns'&&player.finished){ o.done=true; bonusXP+=o.xp; }
  });
  if(bonusXP>0){
    career.xp+=bonusXP; career.level=getLevel(career.xp);
    saveCareer(career);
    showMsg(`🎯 OBJETIVOS: +${bonusXP} XP`,4);
  }
  renderObjectivesHud();
}


// ================================================================
// HORÁRIO: dia com montanhas e nuvens (referência) ou noite
// ================================================================
let timeOfDay = (() => { try { return localStorage.getItem('apex_tod') === 'night' ? 'night' : 'day'; } catch (e) { return 'day'; } })();
const TOD = {};
function buildSky() {
  if (TOD.dome) return;
  // cúpula com degradê; cores trocadas por horário
  const geo = new THREE.SphereGeometry(2200, 32, 16);
  TOD.domeMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vP;void main(){vP=position;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform vec3 top,hor;varying vec3 vP;void main(){float h=clamp(normalize(vP).y,0.,1.);gl_FragColor=vec4(mix(hor,top,pow(h,.55)),1.);}' });
  TOD.dome = new THREE.Mesh(geo, TOD.domeMat); TOD.dome.renderOrder = -10; TOD.dome.frustumCulled = false;
  scene.add(TOD.dome);
  // montanhas: panorama desenhado em canvas, em três camadas de azul (mais claras ao fundo)
  const W = 4096, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const layers = [['#9cc0d6', 0.30, 210, 7], ['#6f9fbe', 0.42, 170, 11], ['#4f7f9c', 0.58, 120, 17]];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [col, base, amp, peaks] of layers) {
    const pts = []; for (let i = 0; i <= peaks; i++) pts.push([i / peaks * W, H * base - rnd() * amp - amp * 0.25]);
    pts[peaks][1] = pts[0][1];
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H);
    for (let i = 0; i < peaks; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], steps = 40;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, e = t * t * (3 - 2 * t);
        const y = y0 + (y1 - y0) * e + Math.sin(t * Math.PI * 6 + i) * 6 * Math.sin(t * Math.PI);
        g.lineTo(x0 + (x1 - x0) * t, y);
      }
    }
    g.lineTo(W, H); g.closePath(); g.fill();
    // neve leve nos picos da camada do fundo
    if (col === '#9cc0d6') { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, W, H * base - amp * 0.9); g.globalCompositeOperation = 'source-over'; }
  }
  const mt = new THREE.CanvasTexture(cv); mt.colorSpace = THREE.SRGBColorSpace; mt.wrapS = THREE.RepeatWrapping; mt.repeat.x = 2;
  TOD.mtMat = new THREE.MeshBasicMaterial({ map: mt, transparent: true, fog: false, depthWrite: false, side: THREE.BackSide });
  TOD.mts = new THREE.Mesh(new THREE.CylinderGeometry(1900, 1900, 520, 64, 1, true), TOD.mtMat);
  TOD.mts.position.y = 150; TOD.mts.renderOrder = -9; scene.add(TOD.mts);
  // nuvens: manchas suaves num plano alto
  const cc = document.createElement('canvas'); cc.width = cc.height = 1024; const c2 = cc.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const x = rnd() * 1024, y = rnd() * 1024, r = 30 + rnd() * 90;
    for (let j = 0; j < 5; j++) { const gx = x + (rnd() - .5) * r * 1.6, gy = y + (rnd() - .5) * r * .5, gr = r * (.5 + rnd() * .6);
      const rg = c2.createRadialGradient(gx, gy, 0, gx, gy, gr); rg.addColorStop(0, 'rgba(255,255,255,.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      c2.fillStyle = rg; c2.beginPath(); c2.arc(gx, gy, gr, 0, 7); c2.fill(); }
  }
  const ct = new THREE.CanvasTexture(cc); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(3, 3);
  TOD.cloudMat = new THREE.MeshBasicMaterial({ map: ct, transparent: true, fog: false, depthWrite: false });
  TOD.clouds = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200), TOD.cloudMat);
  // One background pass, no intersecting cloud plane or legacy sky dome.
  TOD.clouds.visible=false;
  sky.visible=false;
  TOD.domeMat.uniforms.cloudTex={value:ct};TOD.domeMat.uniforms.cloudAmount={value:.8};
  TOD.domeMat.fragmentShader=`uniform vec3 top,hor;uniform sampler2D cloudTex;uniform float cloudAmount;varying vec3 vP;
  void main(){vec3 d=normalize(vP);float h=max(d.y,0.);vec3 c=mix(hor,top,pow(h,.55));
  vec2 uv=d.xz/(max(d.y,0.)+.32)*.22+vec2(.5);float a=texture2D(cloudTex,uv).a*smoothstep(.045,.25,h)*cloudAmount;
  c=mix(c,vec3(.94,.96,1.),a*.65);gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }`;
  TOD.domeMat.needsUpdate=true;
  TOD.mts.visible=!!TRACK_ENV.mountains;
}
function applyTimeOfDay(t) {
  timeOfDay = t === 'night' || t === 'sunset' ? t : 'day';
  environmentTime=timeOfDay;
  try { localStorage.setItem('apex_tod', timeOfDay); } catch (e) {}
  buildSky();
  const day = timeOfDay !== 'night', dusk = timeOfDay === 'sunset';
  sun.color.setHex(dusk ? 0xffa060 : 0xfff0d8);
  TOD.domeMat.uniforms.top.value.setHex(dusk ? 0x34488a : day ? TRACK_ENV.skyTop : 0x070b14);
  TOD.domeMat.uniforms.hor.value.setHex(dusk ? (wet ? 0x9a8a88 : 0xf3a35c) : day ? (wet ? 0xa9b4bd : TRACK_ENV.horizon) : 0x1a2a40);
  TOD.mtMat.color.setHex(dusk ? 0xb98a8a : day ? (wet ? 0xb8c2ca : 0xffffff) : 0x202a3a);
  TOD.cloudMat.opacity = day ? (wet ? 0.95 : 0.8) : 0.12;
  if(TOD.domeMat.uniforms.cloudAmount)TOD.domeMat.uniforms.cloudAmount.value=TOD.cloudMat.opacity;
  scene.background = new THREE.Color(dusk ? 0xf3a35c : day ? TRACK_ENV.horizon : 0x0d1520);
  const fc = dusk ? (wet ? 0x8f8486 : 0xe6a77a) : day ? (wet ? 0x9aa5b0 : TRACK_ENV.horizon) : 0x0d1520;
  scene.fog = new THREE.Fog(fc, day ? (wet ? 120 : (TRACK_ENV.kind === 'coast' ? 390 : 320)) : 60, day ? (wet ? 800 : (TRACK_ENV.kind === 'coast' ? 1850 : 1600)) : 420);
  sun.intensity = dusk ? (wet ? 0.8 : 2.3) : day ? (wet ? 1.0 : 3.2) : 0.35;
  hemi.intensity = dusk ? (wet ? 0.7 : 0.95) : day ? (wet ? 0.9 : 1.35) : 0.45;
  renderer.toneMappingExposure = day ? 1.1 : 1.0;
  syncEnvironment();
}
window.applyTimeOfDay = applyTimeOfDay;
// ================================================================
// 9. GRÁFICOS — SKYBOX, CURBS, LUZES TRASEIRAS
// ================================================================
(function setupGraphics(){
  // ---- Céu: dia (referência) ou noite, escolhido no menu ----
  applyTimeOfDay(timeOfDay);

  // The original painted road edges already exist and follow the terrain. No second overlapping strip.
  // Tail lamps use their existing emissive mesh, not 12 scene-wide point lights.
})();

function updateTailLights(){
  racers.forEach(r=>{
    if(!r._tailLight) return;
    const braking = r===player ? (keys && (keys[40]||keys[83])) : ((r.brakeAcc||0)>0.3);
    r._tailLight.intensity = braking ? 3.5 : (rainActive ? 1.5 : 0.6);
  });
}

// ================================================================
// 10. BOTÃO CLASSIFICAÇÃO NA TELA DE TÍTULO
// ================================================================
(function addQualBtn(){
  const titleEl2 = document.getElementById('title');
  if(!titleEl2) return;
  const qBtn=document.createElement('button');
  qBtn.textContent='CLASSIFICAÇÃO (Q1)';
  qBtn.style.cssText=`display:block;width:100%;margin-top:8px;
    background:transparent;color:#9aa3b2;font-family:'Orbitron',sans-serif;
    font-size:11px;letter-spacing:2px;padding:10px;
    border:1px solid #333;border-radius:6px;cursor:pointer;`;
  qBtn.onclick=()=>{ document.getElementById('title').style.display='none'; startQuali(); };
  // Insere depois do botão de carreira se existir
  const carBtn2=titleEl2.querySelector('button');
  if(carBtn2) carBtn2.parentNode.insertBefore(qBtn, carBtn2.nextSibling);
  else titleEl2.appendChild(qBtn);
})();

// ================================================================
// 11. REPARO DE DANO NO PIT (hook)
// ================================================================
const _prevOpenPit = window.openPitOverlay || null;
// Injeta reparo ao sair do pit
const _chkPitRepair = maintenance.every(()=>{
  if(!player) return;
  if(player.pitT>0 && player.pitT<=0.5 && !player._repaired){
    player._repaired=true;
    repairDamage();
  }
  if(player.pitT<=0) player._repaired=false;
}, 100);

// ================================================================
// 12. HOOK NA LARGADA — Inicializa personalidades e objetivos
// ================================================================
const _prevStartRace = startRace; // startRace é sempre definida
window.startRace = startRace; // garante que window.startRace existe
const _startRaceWrapped = function() {
  _prevStartRace.apply(this, arguments);
  sessionLifecycle.later(()=>{
    setRaceObjectives();
    dmgFront = dmgRear = dmgEngine = 0;
    rainT = 0;
  }, 200);
};
// Substitui os event listeners que usam startRace
window.startRace = _startRaceWrapped;

// (hook de finish já consolidado no bloco de carreira acima)

// ================================================================
// 14. FRAME LOOP — integra tudo
// ================================================================
const _prevMegaFn=_extrasFrameFn;
_extrasFrameFn=function(dt){
  _prevMegaFn(dt);
  // SC e Quali já são atualizados pelo loop nativo (stepSC / stepQuali)
  updateRainParticles(dt);
  updateRainOverlay();
  updateBlueFlagHud(dt);
  updateDamageHud(); // native component damage only; duplicate crash detector removed
};

console.log('[F1] v3 COMPLETO — Chuva, Dano, AI Personalidade, DRS, Objetivos Carreira, Curbs, Skybox, Luzes traseiras. SC e Quali: sistema nativo.');
// Olhar livre na cockpit: arrastar com mouse/dedo (fora dos botões) gira a visão
window._look = { yaw: 0, pitch: 0, drag: null };
window.addEventListener('pointerdown', e => {
  if (state !== ST.PLAYING || camMode !== 2 || (e.target.closest && e.target.closest('button,input,select,a,label'))) return;
  window._look.drag = { x: e.clientX, y: e.clientY };
});
window.addEventListener('pointermove', e => {
  const lk = window._look;
  if (!lk.drag) return;
  lk.yaw = clamp(lk.yaw - (e.clientX - lk.drag.x) * 0.006, -2.2, 2.2);
  lk.pitch = clamp(lk.pitch - (e.clientY - lk.drag.y) * 0.004, -0.4, 0.5);
  lk.drag = { x: e.clientX, y: e.clientY };
});
const _endLook = () => { window._look.drag = null; };
window.addEventListener('pointerup', _endLook);
window.addEventListener('pointercancel', _endLook);
// ---- Volante: atalhos e botões clicáveis na tela (handoff Apex Rush)
const MIX_LBL = ['ECO', 'STD', 'PUSH'];
function wheelAction(n) {
  if (state !== ST.PLAYING) return;
  const st = standings(), pos = st.indexOf(player) + 1, vida = Math.round((1 - player.wear) * 100), ersP = Math.round(player.ers * 100);
  switch (n) {
    case 'DRS': toggleDRS(); break;
    case 'BOOST': wheelSt.boost = !wheelSt.boost; showMsg('BOOST ' + (wheelSt.boost ? 'LIGADO' : 'DESLIGADO'), 1); break;
    case 'ABS': wheelSt.abs = !wheelSt.abs; showMsg('ABS ' + (wheelSt.abs ? 'ON' : 'OFF'), 1); break;
    case 'TC': wheelSt.tc = !wheelSt.tc; showMsg('CONTROLE DE TRAÇÃO ' + (wheelSt.tc ? 'ON' : 'OFF'), 1); break;
    case 'MIX': engineMap = engineMap % 3 + 1; showMsg('MGU-K: ' + MIX_LBL[engineMap - 1], 1.2); break;
    case 'PNEU': wheelSt.tyreT = clock + 3; showMsg('PNEU ' + TYRE[player.comp].l.toUpperCase() + ' · ' + vida + '% de vida', 2); break;
    case 'BOX': wheelSt.box = !wheelSt.box; radio(wheelSt.box ? 'Box, box. Entre no pit nesta volta.' : 'Cancelado, fique na pista.'); break;
  }
  if(player.car.wheel?.visible&&player.car.screenCtx)drawApexScreen(player.car,true);
}
window.addEventListener('keydown', e => {
  if (e.repeat || state !== ST.PLAYING || (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))) return;
  const m = { KeyZ: 'MIX', KeyX: 'BOX' }[e.code];
  if (m) wheelAction(m);
});
// clique na tela do volante: raycast no plano do display, uv -> coordenada do canvas
const _wRay = new THREE.Raycaster(), _wNdc = new THREE.Vector2();
const WHEEL_BTNS = [['DRS', 110, 130], ['BOOST', 110, 245], ['ABS', 110, 360], ['TC', 110, 475], ['MIX', 914, 130], ['PNEU', 914, 245], ['BOX', 914, 475]];
function wheelHit(clientX, clientY) {
  if (camMode !== 2 || state !== ST.PLAYING || !wheelRigObj || !wheelRigObj.scr) return null;
  const r = renderer.domElement.getBoundingClientRect();
  _wNdc.set((clientX - r.left) / r.width * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
  _wRay.setFromCamera(_wNdc, camera);
  const hit = _wRay.intersectObject(wheelRigObj.scr, false)[0];
  if (!hit || !hit.uv) return null;
  const cx = hit.uv.x * 1024, cy = (1 - hit.uv.y) * 614;
  // Retângulos com margem curta: os quatro comandos de cada lado não se sobrepõem.
  const b = WHEEL_BTNS.find(([, bx, by]) => Math.abs(cx - bx) <= 48 && Math.abs(cy - by) <= 45);
  return b ? b[0] : null;
}
window.__wheelHit = wheelHit; window.__wheelRig = () => wheelRigObj; window.__wheelSt = wheelSt;
window.addEventListener('pointerdown', e => {
  const b = wheelHit(e.clientX, e.clientY);
  if (b) { e.stopPropagation(); wheelAction(b); }
}, true);
// pedido de box atendido ao entrar no pit
maintenance.every(() => { if (wheelSt.box && player.pitT > 0) wheelSt.box = false; }, 250);
// ================================================================
// APEX RUSH — menus do handoff (Início, Equipes, Pistas, Garagem, Resultado, Config)
// ================================================================
const apx = { screen: 'menu', last: -1, trackSel: TRACK_IDX, res: null, resT: 0, previews: {} };
const COMP_N = ['Macio', 'Médio', 'Duro', 'Inter', 'Chuva'];
const CAR_N = { f26: 'F1 2026', f1: 'F1 clássico', apex: 'Apex Rush', mclaren: 'McLaren MCL60' };

function cfgSave() {
  try {
    localStorage.setItem('apex_cfg', JSON.stringify({ team: selectedTeam, comp: tyreIdx, cam: camMode, diff: diffIdx, q: (perfAuto ? 2 : quality), wx: wet ? 1 : 0,
      car: CAR_MODEL, v: 3, ...SETUP, bb: brakeBias, abs: wheelSt.abs, tc: wheelSt.tc, mute: audio.muted }));
  } catch (e) {}
}
function cfgLoad() {
  let c = null; try { c = JSON.parse(localStorage.getItem('apex_cfg') || 'null'); } catch (e) {}
  if (!c) return;
  if (c.team != null && TEAM_DEF[c.team]) selectedTeam = c.team;
  if (c.comp != null) tyreIdx = c.comp;
  if (c.cam != null) camMode = c.cam;
  if (c.diff != null) diffIdx = c.diff;
  if (c.q != null) setQuality(c.q);
  if (c.wx) applyWeather(true);
  CAR_MODEL='f26'; // V6.7: only the modular model, independent of old saves   // configs antigas não forçam o carro velho
  Object.assign(SETUP,normalizeSetup(c)); refreshTyreSetup();
  brakeBias = setupValue('bb',c.bb);
  if (c.abs != null) wheelSt.abs = c.abs;
  if (c.tc != null) wheelSt.tc = c.tc;
  if (c.mute && !audio.muted) audio.toggleMute();
  try { applyTeamToPlayer(); } catch (e) {}
}

// ---------- pistas: prévia em SVG e números
function trackInfo(i) {
  if (apx.previews[i]) return apx.previews[i];
  const cur = new THREE.CatmullRomCurve3(TRACKS[i].ctrl.map(p => new THREE.Vector3(p[0], 0, p[1])), true, 'centripetal');
  const n = 400, sp = cur.getSpacedPoints(n), len = cur.getLength(), ds = len / n;
  let curves = 0, inC = false;
  for (let k = 0; k < n; k++) {
    const a = sp[(k - 3 + n) % n], b = sp[k], e = sp[(k + 3) % n];
    let dh = Math.atan2(e.x - b.x, e.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z);
    while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    const R = Math.abs(3 * ds / (dh || 1e-9));
    if (R < 160) { if (!inC) { curves++; inC = true; } } else inC = false;
  }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  sp.forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); });
  const W = 96, H = 60, s = Math.min((W - 8) / (x1 - x0), (H - 8) / (z1 - z0));
  const ox = (W - (x1 - x0) * s) / 2, oz = (H - (z1 - z0) * s) / 2;
  const d = sp.map((p, k) => (k ? 'L' : 'M') + (ox + (p.x - x0) * s).toFixed(1) + ' ' + (oz + (p.z - z0) * s).toFixed(1)).join(' ') + 'Z';
  return (apx.previews[i] = { d, len, curves, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, ext: Math.max(x1 - x0, z1 - z0) });
}
function trackRecord(i) {
  try { const lb = JSON.parse(localStorage.getItem(lbKey(i)) || '[]'); return lb.length ? fmtTime(lb[0].t) : '--'; } catch (e) { return '--'; }
}

// ---------- asas do carro Apex Rush acompanham o setup
function apxFlaps() {
  const car = player && player.car;
  if (!car) return;
  const a = car.glbModel && car.glbModel.apex;
  if (a && a.fw) {
    a.fw[0].rotation.x = 0.18 + (SETUP.fw - 6) * 0.035;
    a.fw[1].rotation.x = 0.30 + (SETUP.fw - 6) * 0.05;
    a.rwFlap.rotation.x = -(SETUP.rw - 6) * 0.06;
  }
  // O F1 2026 usa nós próprios; agora o setup da garagem altera essas peças também.
  if (car._apxModularParts) applyApexModularAeroPose(car, 0);
}

// ---------- câmeras do menu (posições do handoff, no referencial do carro)
const APX_CAM = {
  menu: [[7.4, 2, 8.6], [0, 0.55, 0]], teams: [[5.6, 1.35, 6.4], [0, 0.55, 0]], garage: [[-4.6, 2, -6.4], [0, 0.55, 0]],
  results: [[0, 3.6, 12.5], [0, 1.3, 0]], settings: [[6.2, 1.6, -7.4], [0, 0.6, 0]]
};
const _apxPos = new THREE.Vector3(), _apxTgt = new THREE.Vector3(), _apxCurT = new THREE.Vector3(); let _apxInit = false;
function apexCamera(dt, p) {
  const wide = innerWidth > 900;
  if (apx.screen === 'tracks') {
    const ti = trackInfo(TRACK_IDX);
    _apxPos.set(ti.cx, ti.ext * 0.85, ti.cz + ti.ext * 0.75); _apxTgt.set(ti.cx, 0, ti.cz);
  } else {
    const pr = APX_CAM[apx.screen] || APX_CAM.menu;
    const sw = apx.screen === 'menu' ? Math.sin(performance.now() * 0.00012) * 0.18 : 0;
    const lx = pr[0][0] * Math.cos(sw) - pr[0][2] * Math.sin(sw), lz = pr[0][0] * Math.sin(sw) + pr[0][2] * Math.cos(sw);
    const cx = Math.cos(p.h), sx = Math.sin(p.h);
    _apxPos.set(p.x + lx * cx + lz * sx, pr[0][1] + (p.hy || 0), p.z - lx * sx + lz * cx);
    _apxTgt.set(p.x + pr[1][0] * cx + pr[1][2] * sx, pr[1][1] + (p.hy || 0), p.z - pr[1][0] * sx + pr[1][2] * cx);
  }
  const now = performance.now(), rdt = Math.min(0.5, (now - (apx.camT || now)) / 1000); apx.camT = now;   // tempo real: converge mesmo com fps baixo
  const k = _apxInit ? 1 - Math.exp(-3.2 * rdt) : 1; _apxInit = true;
  camera.position.lerp(_apxPos, k); _apxCurT.lerp(_apxTgt, k);
  camera.lookAt(_apxCurT);
  const W = innerWidth, H = innerHeight;
  if (wide) camera.setViewOffset(W, H, -0.15 * W, 0, W, H); else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  apxFlaps();
  return apx.screen === 'tracks' ? 50 : 38;
}

// ---------- montagem das telas
const NAV = [['Início', 'menu'], ['Equipes', 'teams'], ['Pistas', 'tracks'], ['Garagem', 'garage'], ['Resultado', 'results'], ['Config', 'settings']];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const mbtn = (act, label, acc) => `<button class="mbtn${acc ? ' acc' : ''}" data-act="${act}"><span>${label}</span><span>→</span></button>`;
const seg = (key, opts, cur) => `<div class="seg">${opts.map((o, i) => `<button data-seg="${key}" data-v="${i}" class="${i === cur ? 'on' : ''}">${o}</button>`).join('')}</div>`;
const bar = pct => `<div class="apb"><i style="width:${clamp(pct, 0, 100).toFixed(0)}%"></i></div>`;

function garageSetupState(){return {...SETUP,bb:brakeBias,grip:setupGrip(),top:setupTop(),wear:setupWear(),referenceTop:VMAX*3.6,aero216:aeroAtSpeed(SETUP,60)};}
function apxDerived() {
  const df = 40 + (SETUP.fw + SETUP.rw) * 2.6, top = Math.round(VMAX * setupTop() * 3.6);
  return [['Downforce', df, Math.round(df)], ['Velocidade final', (top - 280) / 60 * 100, top + ' km/h'],
    ['Aderência', (setupGrip() - 0.85) / 0.3 * 100, Math.round(setupGrip() * 100) + '%'], ['Desgaste', (setupWear() - 0.85) / 0.3 * 100, Math.round(setupWear() * 100) + '%']]
    .map(([l, p, v]) => `<div class="drow"><span>${l}</span>${bar(p)}<b>${v}</b></div>`).join('');
}
function apxSnapshot(kind='race') {
  const st=standings(), timed=kind!=='race';
  apx.res=sessionSnapshot({kind,track:TRACKS[TRACK_IDX].n,drivers:st.map(r=>({name:r.name,color:r.color,finished:r.finished,total:r.finished?raceResultTime(r):null,penalty:r.timePenalty||0,best:kind==='quali'?(QUALI.finalTimes[r.name]??Infinity):r===player?bestLap:(r._v66Best??Infinity)})),best:kind==='quali'?(QUALI.times[player.name]??Infinity):bestLap,sectors:kind==='quali'?QUALI.playerSectors:secBest,record:trackRecord(TRACK_IDX),points:CH_PTS,order:kind==='quali'?(QUALI_NEXT_GRID||[]):[],rounds:kind==='quali'?QUALI.rounds:[],total:timed?raceTime:raceResultTime(player),laps:kind==='quali'?QUALI.playerAttempts:Math.max(0,player.lap-(timed?1:0)),champ:!!apx.champBack});
  return apx.res;
}
function settingsView(){
 const seg=(id,label,options,value)=>({id,label,options,value}),toggle=(id,label,value)=>({id,label,value});
 return settingsScreen({groups:[
 {title:'Gráficos',items:[seg('q','Qualidade gráfica',['Leve','Alta','Auto FPS'],perfAuto?2:quality),seg('tod','Horário',['Dia','Tarde','Noite','Variável'],['day','sunset','night','var'].indexOf(todMode))]},
 {title:'Gameplay',items:[seg('diff','Dificuldade',['Fácil','Normal','Difícil'],diffIdx),seg('qmode','Classificação',['Q1/Q2/Q3 (8/6/5 min)','Q1/Q2/Q3 (5/4/3 min)','Volta lançada'],qualiMode),seg('wx','Clima',['Seco','Chuva','Variável'],wxMode)]},
 {title:'Assistências',items:[seg('rline','Linha de referência',['Desligada','Só freadas','Completa'],rlineMode),seg('assist','Assistência',['Desligada','Direção','Direção e freio'],steerAssist),toggle('abs','ABS',wheelSt.abs),toggle('tc','Controle de tração',wheelSt.tc)]},
 {title:'Câmeras e áudio',items:[seg('cam','Câmera da corrida',['Perseguição','T-Cam','Cockpit'],camMode),toggle('snd','Som',!audio.muted)]},
 {title:'HUD e legibilidade',items:[seg('hudsize','Tamanho',['Pequeno','Médio','Grande'],hudCfg.size),seg('hudop','Transparência',['Sólido','Translúcido','Discreto'],hudCfg.op),...HUD_EL.map(([id,n])=>toggle('hud:'+id,n,!hudCfg.off[id]))],actions:[['hudedit','Posicionar painéis'],['hudreset','Restaurar HUD']]},
 {title:'Diagnóstico',items:[],actions:[['diag','Monitor técnico · F10']]}
 ],keys:Object.entries(ACTION_LABELS).map(([a,label])=>[label,[...remapKeys[a]].map(k=>k.replace(/^Key/,'').replace(/^Digit/,'').replace('Arrow','Seta ')).join(' / ')||'—']).concat([['Rádio','B'],['Box','X'],['Monitor','F10']])});
}

function circuitsView(){return circuitsScreen({tracks:TRACKS.map((t,i)=>{const f=trackInfo(i);return {name:t.n,difficulty:t.d,length:f.len,curves:f.curves,d:f.d,laps:t.laps||5,record:trackRecord(i)};}),selected:apx.trackSel,current:TRACK_IDX,weather:['Seco','Chuva','Variável'][wxMode],hour:todMode==='var'?'Variável':TOD_N[todMode]});}
function apxRender() {
  const el = $('apxPanel'); if (!el) return;
  $('apx').dataset.page = apx.screen;
  $('apxNav').innerHTML = `<div class="apxLogo" data-go="menu"><i></i><span>Apex Rush</span></div>` +
    (state===ST.FINISHED?[['Resultados','results'],['Campeonato','champ']]:NAV.concat([['Campeonato','champ']])).map(([l,k])=>`<button data-go="${k}" class="${apx.screen===k?'on':''}">${l}</button>`).join('')+(state===ST.FINISHED?'<button data-act="menu">Paddock</button>':'');
  const team = TEAM_DEF[selectedTeam], trk = TRACKS[TRACK_IDX];
  let h = '';
  switch (apx.screen) {
    case 'menu':
      h = `<div class="k">Temporada 2026 · Sprint</div><div class="h1">APEX <span style="color:#00e5ff">RUSH</span></div>
        <div class="desc">${LAPS} voltas em ${esc(trk.n)}, 12 carros no grid. Classifique-se bem, cuide de pneus e ERS e evite bater a asa.</div>
        <div class="mlist">${mbtn('go:teams', 'Iniciar', 1)}${mbtn('race', 'Corrida rápida')}${mbtn('quali', 'Classificação')}${mbtn('multiplayer', 'Multiplayer online')}${mbtn('go:tracks', 'Pistas')}${mbtn('go:garage', 'Garagem')}${mbtn('go:settings', 'Configurações')}${mbtn('go:champ', 'Campeonato')}</div>
        <div class="chips"><span class="chip a">${esc(team.name)}</span><span class="chip">${esc(team.titleSponsor)}</span><span class="chip">${esc(trk.n)}</span><span class="chip">Pneu ${COMP_N[tyreIdx]}</span><span class="chip">${todMode === 'var' ? 'Horário variável' : TOD_N[todMode]} · ${['Seco', 'Chuva', 'Clima variável'][wxMode]}</span><span class="chip">${CAR_N[CAR_MODEL] || CAR_MODEL}</span></div>`;
      break;
    case 'teams':
      h = `<div class="k">6 equipes · 12 pilotos</div><div class="h2">Escolha sua equipe</div>
        <div class="desc">Escolha uma escuderia. Pintura, pilotos, patrocinadores e cores acompanham sua seleção na pista e na garagem.</div><div class="clist">` +
        TEAM_DEF.map((t, i) => `<div class="card${i === selectedTeam ? ' sel' : ''}" data-team="${i}" style="border-color:${i === selectedTeam ? t.css : '#2a2e38'};--team:${t.css}">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
            <div style="width:72px;height:30px;flex:0 0 72px;border-radius:4px;border:1px solid ${t.css};background:linear-gradient(105deg,#${t.primary.toString(16).padStart(6,'0')} 0 58%,#${t.accent.toString(16).padStart(6,'0')} 58% 100%)"></div>
            <div style="min-width:0;flex:1"><div style="font-size:9px;letter-spacing:1.5px;color:${t.css}">${t.code} · ${esc(t.city)}</div><b>${esc(t.name)}</b></div>
            <b style="color:${t.css};font-size:18px">${t.overall}</b>
          </div>
          <svg class="apx59car" viewBox="0 0 300 90" aria-hidden="true"><ellipse cx="150" cy="78" rx="130" ry="7" fill="#0008"/><rect x="22" y="22" width="40" height="6" fill="#${t.accent.toString(16).padStart(6,'0')}"/><rect x="40" y="26" width="4" height="24" fill="#222"/><path d="M44 50L80 36 130 38 150 30 175 32 200 42 280 56 296 60 296 64 44 64Z" fill="#${t.primary.toString(16).padStart(6,'0')}"/><path d="M150 30L175 32 182 40H150Z" fill="#090912"/><path d="M100 48H170V52H100ZM262 64H296V68H262Z" fill="#${t.accent.toString(16).padStart(6,'0')}"/><circle cx="76" cy="62" r="19" fill="#09090e" stroke="#34394b"/><circle cx="76" cy="62" r="9" fill="#444b60"/><circle cx="228" cy="64" r="17" fill="#09090e" stroke="#34394b"/><circle cx="228" cy="64" r="8" fill="#444b60"/></svg><div class="muted s13" style="margin-bottom:7px">${esc(t.tagline)}</div>
          <div class="muted s13" style="margin-bottom:9px">${esc(t.description)}</div>
          <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:8px 0">
            ${[['MOTOR',t.motor],['AERO',t.aero],['CONF.',t.reliability],['ESTRAT.',t.strategy]].map(([label,value])=>`<div><div class="lbl">${label}</div><b style="font-size:14px">${value}</b><div style="height:3px;background:#262b34;border-radius:3px;margin-top:4px"><div style="height:3px;width:${value}%;background:${t.css};border-radius:3px"></div></div></div>`).join('')}
          </div>
          <div class="muted s13"><b>PILOTOS</b> · #${t.pilots[0].number} ${esc(t.pilots[0].name)} / #${t.pilots[1].number} ${esc(t.pilots[1].name)}</div>
          <div class="muted s13" style="margin-top:5px"><b>PATROCINADORES</b> · ${t.sponsors.map(esc).join(' · ')}<br><b>FORNECEDOR EXCLUSIVO DE PNEUS</b> · ${esc(t.tyreSupplier)}</div>
          <div style="display:flex;gap:3px;margin-top:9px">${t.palette.map(c=>`<span style="height:5px;flex:1;border-radius:2px;background:${c}"></span>`).join('')}</div>
        </div>`).join('') +
        `</div><div class="brow"><button class="obtn n" data-act="go:menu">Voltar</button><button class="obtn" data-act="go:garage">Confirmar equipe</button></div>`;
      break;
    case 'tracks': h=circuitsView(); break;
    case 'garage':
      h = `<div class="k">Garagem · ${esc(team.city)}</div><div class="h2">${esc(team.name)}</div>
        <div class="panel" style="border-left:3px solid ${team.css};margin-bottom:10px">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:7px"><span style="font-size:10px;letter-spacing:2px;color:${team.css}">${team.code}</span><b>${esc(team.titleSponsor)}</b><span class="muted s12" style="margin-left:auto">GER ${team.overall}</span></div>
          <div class="muted s13">#${team.pilots[0].number} ${esc(team.pilots[0].name)} · #${team.pilots[1].number} ${esc(team.pilots[1].name)}</div>
          <div class="muted s13" style="margin-top:5px">${team.sponsors.map(esc).join(' · ')}</div>
          <div class="muted s13" style="margin-top:4px">FORNECEDOR EXCLUSIVO DE PNEUS · ${esc(team.tyreSupplier)}</div>
          <div style="display:flex;gap:3px;margin-top:8px">${team.palette.map(c=>`<span style="height:5px;flex:1;border-radius:2px;background:${c}"></span>`).join('')}</div>
        </div>
        <div class="h2" style="font-size:20px">Setup aerodinâmico e mecânico</div>
        <div class="panel">
          ${[['fw', 'Asa dianteira', 1, 11, SETUP.fw, ''], ['rw', 'Asa traseira', 1, 11, SETUP.rw, ''], ['tp', 'Pressão dos pneus', 19, 26, SETUP.tp, ' psi'], ['bb', 'Balanço de freio', 45, 60, brakeBias, '% diant.'], ['bp','Pressão máxima de freio',70,100,SETUP.bp,'%'], ['eb','Freio-motor',1,10,SETUP.eb,''], ['dp','Diferencial em aceleração',10,100,SETUP.dp,'%'], ['dc','Diferencial em desaceleração',10,100,SETUP.dc,'%'], ...[['sf','Molas dianteiras',1,20,''],['sr','Molas traseiras',1,20,''],['af','Barra dianteira',1,15,''],['ar','Barra traseira',1,15,''],['hf','Altura dianteira nominal',20,50,' mm'],['hr','Altura traseira nominal',30,80,' mm'],['sc','Compressão',1,10,''],['se','Extensão',1,10,'']].map(([k,l,a,b,u])=>[k,l,a,b,SETUP[k],u])]
            .map(([k, l, a, b, v, u]) => `<div><div class="srow"><span>${l}</span><b id="apxV_${k}">${v}${u}</b></div><input type="range" data-sl="${k}" data-u="${u}" min="${a}" max="${b}" value="${v}"></div>`).join('')}
          <div><div class="srow"><span>Composto</span></div><div class="seg full">${COMP_N.map((n, i) => `<button data-seg="comp" data-v="${i}" class="${i === tyreIdx ? 'on' : ''}"><i class="dot" style="background:${TYRE[i].col}"></i>${n}</button>`).join('')}</div></div>
        </div>
        <div class="dlist" id="apxDerived">${apxDerived()}</div>
        <div class="note">Os ajustes de asa dianteira e traseira atualizam as articulações disponíveis no modelo selecionado.</div><div class="brow"><button class="obtn n" data-act="go:teams">Equipes</button><button class="obtn n" data-act="go:tracks">Pistas</button><button class="obtn" data-act="race">Iniciar corrida</button></div>`;
      break;
    case 'champ': h = chRender(team); break;
    case 'results': h=resultsScreen(apx.res); break;
    case 'settings': h=settingsView()+`<div class="note">Carro F1 2026: Nimaxo (CGTrader). Mecânicos: Mixamo (Y Bot; animações Breathing Idle e Kneeling Idle). Som do motor: Djsapa (Motion Array). Pneu: audible-edge (CC-BY 3.0). Torcida: Gregor Quendel (CC-BY 4.0). Rádio: CC0. Capacete: OpenGameArt. Volante McLaren F1: dhimasdc9 (Sketchfab), licença CC BY 4.0. Circuito de Xangai: traçado extraído do modelo enviado. Interlagos, Monza, Spa, Silverstone, Red Bull Ring, Zandvoort e Montreal: traçados do projeto f1-circuits (Tomislav Bacinger, licença MIT).</div>`; break;
  }
  el.innerHTML = h;
}


// ---- HUD personalizável: mostrar/esconder, tamanho, transparência e posição de cada painel
const HUD_EL = [['hud', 'Barra de tempos'], ['tower', 'Classificação'], ['map', 'Minimapa'], ['dash', 'Painel de dados'], ['tyrePanel', 'Pneus'],
  ['gfHud', 'Força G'], ['altGraph', 'Altitude'], ['radio', 'Rádio da equipe'], ['wheelKeys', 'Atalhos'], ['pitPanel', 'Pit stop (pneus)']];
const HUD_CENTERED = { hud: 1, dash: 1 };
const hudCfg = (() => { try { return Object.assign({ off: {}, pos: {}, size: 1, op: 0, sc: {} }, JSON.parse(localStorage.getItem('apex_hud') || '{}')); } catch (e) { return { off: {}, pos: {}, size: 1, op: 0 }; } })();
const HUD_SIZES = [0.85, 1, 1.2], HUD_OPS = [1, 0.85, 0.6];
{ const st = document.createElement('style'); st.textContent =
    HUD_EL.map(([id]) => `body.hudoff-${id} #${id}{visibility:hidden!important}`).join('\n') +
    `\nbody.hudEdit #apx{display:none!important}
    body.hudEdit #${HUD_EL.map(e => e[0]).join(',body.hudEdit #')}{display:block!important;visibility:visible!important;outline:2px dashed #9184d9;outline-offset:3px;pointer-events:auto!important;cursor:move;min-width:70px;min-height:34px;z-index:40!important}
    body.hudEdit #hud,body.hudEdit #dash{display:flex!important}
    body.hudEdit #pitOverlay{display:block!important} body.hudEdit #pitTop,body.hudEdit #pitBot{display:none!important}
    body.hudEdit #${HUD_EL.map(e => e[0]).join(',body.hudEdit #')}{box-shadow:inset -14px -14px 0 -10px #9184d9}
    body.hudEdit.hudoffEdit-dim [data-hudoff]{opacity:.35!important}
    #hudEditBar{position:fixed;left:50%;top:84px;transform:translateX(-50%);z-index:60;display:none;gap:8px;align-items:center;padding:14px 16px;border-radius:12px;
      background:rgba(22,24,38,.92);backdrop-filter:blur(10px);font:500 13px Inter,sans-serif;color:#e9e9ed;box-shadow:0 0 0 1px #3f424d}
    body.hudEdit #hudEditBar{display:flex}
    #hudEditBar button{cursor:pointer;font:500 13px Inter,sans-serif;padding:8px 14px;border-radius:8px;background:transparent;border:1px solid #3f424d;color:#e9e9ed}
    #hudEditBar button.acc{color:#9184d9;border-color:#9184d9}`;
  document.head.appendChild(st); }
const hudBar = document.createElement('div'); hudBar.id = 'hudEditBar';
hudBar.innerHTML = '<span style="margin-right:8px;color:#b2b6ca">Arraste para mover · canto inferior direito ou roda do mouse para redimensionar</span><button data-h="reset">Restaurar posições</button><button class="acc" data-h="done">Concluir</button>';
document.body.appendChild(hudBar);
function hudSave() { try { localStorage.setItem('apex_hud', JSON.stringify(hudCfg)); } catch (e) {} }
function applyHud() {
  const zg = HUD_SIZES[hudCfg.size] || 1, op = HUD_OPS[hudCfg.op] || 1; hudCfg.sc = hudCfg.sc || {};
  for (const [id] of HUD_EL) {
    const z = zg * (hudCfg.sc[id] || 1);
    document.body.classList.toggle('hudoff-' + id, !!hudCfg.off[id]);
    const el = document.getElementById(id); if (!el) continue;
    el.style.setProperty('zoom', String(z));
    el.style.setProperty('opacity', String(op), 'important');
    const ps = hudCfg.pos[id];
    if (ps) {
      el.style.setProperty('left', (ps[0] * innerWidth / z) + 'px', 'important');
      el.style.setProperty('top', (ps[1] * innerHeight / z) + 'px', 'important');
      el.style.setProperty('right', 'auto', 'important'); el.style.setProperty('bottom', 'auto', 'important');
      el.style.setProperty('transform', 'none', 'important'); el.style.setProperty('position', 'fixed', 'important');
    } else for (const k of ['left', 'top', 'right', 'bottom', 'transform']) el.style.removeProperty(k);
  }
}
window.addEventListener('resize', applyHud);
setTimeout(applyHud, 0); setTimeout(applyHud, 1500);     // alguns painéis são criados depois
let _hudDrag = null;
function hudEdit(on) {
  document.body.classList.toggle('hudEdit', on);
  if (on) document.body.classList.remove('apxOn'); else apxSync();
}
window.addEventListener('pointerdown', e => {
  if (!document.body.classList.contains('hudEdit')) return;
  const b = e.target.closest('#hudEditBar button');
  if (b) { if (b.dataset.h === 'reset') { hudCfg.pos = {}; hudCfg.sc = {}; hudSave(); applyHud(); } else { hudEdit(false); apxRender(); } return; }
  const el = e.target.closest(HUD_EL.map(x => '#' + x[0]).join(',')); if (!el) return;
  const r = el.getBoundingClientRect();
  const corner = e.clientX > r.right - 22 && e.clientY > r.bottom - 22;
  _hudDrag = { id: el.id, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height, resize: corner, x0: e.clientX, s0: (hudCfg.sc || {})[el.id] || 1 };
  e.preventDefault(); e.stopPropagation();
}, true);
window.addEventListener('pointermove', e => {
  if (!_hudDrag) return;
  if (_hudDrag.resize) { hudCfg.sc[_hudDrag.id] = clamp(_hudDrag.s0 * (1 + (e.clientX - _hudDrag.x0) / Math.max(60, _hudDrag.w)), 0.4, 3); applyHud(); return; }
  const x = clamp(e.clientX - _hudDrag.dx, 0, innerWidth - Math.min(_hudDrag.w, innerWidth)), y = clamp(e.clientY - _hudDrag.dy, 0, innerHeight - Math.min(_hudDrag.h, innerHeight));
  hudCfg.pos[_hudDrag.id] = [x / innerWidth, y / innerHeight]; applyHud();
});
window.addEventListener('pointerup', () => { if (_hudDrag) { _hudDrag = null; hudSave(); } });
window.addEventListener('wheel', e => {
  if (!document.body.classList.contains('hudEdit')) return;
  const el = e.target.closest(HUD_EL.map(x => '#' + x[0]).join(',')); if (!el) return;
  e.preventDefault(); hudCfg.sc[el.id] = clamp((hudCfg.sc[el.id] || 1) * (e.deltaY < 0 ? 1.06 : 1 / 1.06), 0.4, 3); applyHud(); hudSave();
}, { passive: false });
function apxGo(s) { apx.screen = s; if (s === 'tracks') apx.trackSel = TRACK_IDX; apxRender();const panel=$('apxPanel');if(panel)panel.scrollTop=0;if(s==='tracks')panel?.querySelector('[aria-pressed="true"][data-v6-track]')?.scrollIntoView({block:'nearest'}); }

// ---- Condições variáveis: sorteia horário e clima a cada corrida; às vezes a chuva chega (ou para) no meio
let todMode = (() => { try { return localStorage.getItem('apex_todmode') || 'var'; } catch (e) { return 'var'; } })();
let wxMode = (() => { try { const v = localStorage.getItem('apex_wxmode'); return v == null ? 0 : +v; } catch (e) { return 0; } })();
const TOD_N = { day: 'Dia', sunset: 'Tarde', night: 'Noite' };
let preparedWeather=null;
function getPreparedWeather(){if(!preparedWeather||preparedWeather.mode!==wxMode){const model=createWeather();model.configure(wxMode);preparedWeather={mode:wxMode,model};}return preparedWeather.model;}
function weatherView(model,mode,live=false){const offsets=[0,60,180,300,600];const points=model.outlook(offsets);if(mode==='quali'&&!live&&qualiMode!==2){const format=QUALIFYING_FORMATS[qualiMode];const q2=format[0]+QUALIFYING_BREAKS[0],q3=q2+format[1]+QUALIFYING_BREAKS[1];const upcoming=model.outlook([0,q2,q3]);upcoming.forEach((p,i)=>p.label='Q'+(i+1)+' · início');points[0].label='Agora · Q1';points.push(...upcoming.slice(1));points.sort((a,b)=>a.seconds-b.seconds);}return {points,rain:model.rain,water:model.water,forecast:model.forecast(),note:mode==='quali'?'Estimativa por tempo simulado; Q2/Q3 podem atrasar pelas voltas após a bandeirada.':'Estimativa do plano climático desta sessão. A chuva e a água evoluem progressivamente.'};}
function rollConditions(){
 try{localStorage.setItem('apex_todmode',todMode);localStorage.setItem('apex_wxmode',String(wxMode));}catch(e){}
 let t=todMode;if(t==='var'){const r=Math.random();t=r<.5?'day':r<.75?'sunset':'night';}
 weather.configure(wxMode,getPreparedWeather().planSnapshot());preparedWeather=null;wet=weather.wet;applyTimeOfDay(t);paintWeather();
}
// ---------------------------------------------------------------- CAMPEONATO
// 8 etapas nas pistas reais, classificação + corrida, pontos da F1, tabela de pilotos e equipes
const CH_CAL = [2, 9, 7, 6, 5, 8, 4, 3];          // Xangai, Montreal, Red Bull Ring, Silverstone, Spa, Zandvoort, Monza, Interlagos
const CH_PTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
function chLoad() {
  let c = null;
  try { c = JSON.parse(localStorage.getItem('apex_champ') || 'null'); } catch (e) { return null; }
  if (!c) return c;
  const aliases = {};
  ais.forEach(ai => { if (ai.def && ai.def._apxProfileName && ai.name) aliases[ai.def._apxProfileName] = ai.name; });
  if (c.pts) Object.keys(aliases).forEach(oldName => { if (c.pts[oldName] != null) { c.pts[aliases[oldName]] = (c.pts[aliases[oldName]] || 0) + c.pts[oldName]; delete c.pts[oldName]; } });
  if (c.wins) Object.keys(aliases).forEach(oldName => { if (c.wins[oldName] != null) { c.wins[aliases[oldName]] = (c.wins[aliases[oldName]] || 0) + c.wins[oldName]; delete c.wins[oldName]; } });
  if (Array.isArray(c.results)) c.results.forEach(r => { if (Array.isArray(r.order)) r.order = r.order.map(name => aliases[name] || name); });
  return c;
}
function chSave(c) { try { localStorage.setItem('apex_champ', JSON.stringify(c)); } catch (e) {} }
function chNew(season) { return { season: season || 1, round: 0, team: selectedTeam, pts: {}, wins: {}, results: [] }; }
function chDrivers(c){return TEAM_DEF.flatMap((team,t)=>team.pilots.map((pilot,i)=>({n:t===c.team&&i===0?'VOCÊ':pilot.name==='VOCÊ'?'F. ROCHA':pilot.name,t,me:t===c.team&&i===0})));}
function chGo() {
  const c = chLoad(); if (!c || c.round >= CH_CAL.length) return;
  selectedTeam = c.team; cfgSave();
  const ti = CH_CAL[c.round];
  try { localStorage.setItem('apex_champ_go', '1'); localStorage.setItem('apex_champ_go_at', String(Date.now())); localStorage.setItem('apex_track', String(ti)); } catch (e) {}
  if (ti !== TRACK_IDX) { location.reload(); return; }
  chStartWeekend();
}
function chStartWeekend() {
  let freshRequest = false;
  try {
    const issuedAt = Number(localStorage.getItem('apex_champ_go_at') || 0);
    const age = Date.now() - issuedAt;
    freshRequest = localStorage.getItem('apex_champ_go') === '1' && issuedAt > 0 && age >= 0 && age < 30000;
    localStorage.removeItem('apex_champ_go'); localStorage.removeItem('apex_champ_go_at');
  } catch (e) {}
  const c = chLoad();
  if (!freshRequest || !c || c.round >= CH_CAL.length || CH_CAL[c.round] !== TRACK_IDX) {
    console.info('[Apex Rush] Retomada automática ignorada; menu preservado.');
    return;
  }
  window._champRace = true; apx.champBack = false;
  apxStart('quali');
}
function chRecord() {
  if (!window._champRace) return;
  window._champRace = false;
  const c = chLoad(); if (!c) return;
  const st = standings(), pen = SC.pen || 0;
  let pi = st.indexOf(player);
  // punição do safety car: perde a posição para quem chega até "pen" segundos atrás
  while (pen > 0 && pi < st.length - 1) {
    const r = st[pi + 1];
    const gap = r.finished ? raceResultTime(r) - raceResultTime(player) : (player.dist - r.dist) / Math.max(r.v || 0, 30);
    if (gap >= pen) break;
    st[pi] = r; st[pi + 1] = player; pi++;
  }
  const order = st.map(r => r === player ? 'VOCÊ' : r.name);
  order.forEach((n, k) => { c.pts[n] = (c.pts[n] || 0) + (CH_PTS[k] || 0); });
  c.wins[order[0]] = (c.wins[order[0]] || 0) + 1;
  c.results.push({ trk: TRACKS[TRACK_IDX].n, order, pole: window._champPole || null, pen });
  c.round++; chSave(c);
  if (pi + 1 !== finalPos) { finalPos = pi + 1; const e = $('fPos'); if (e) e.textContent = finalPos + 'º (+' + pen + ' s)'; }
  apx.champBack = true;
}
function chRender(team){
 const c=chLoad();const calendar=CH_CAL.map((ti,k)=>{const r=c?.results?.[k];const pos=r?.order?.indexOf('VOCÊ');return {name:TRACKS[ti].n,winner:r?.order?.[0],position:pos>=0?pos+1:null};});
 if(!c)return championshipScreen({team:team.name,calendar});
 const D=chDrivers(c),ds=D.map(d=>({...d,name:d.me?'VOCÊ':d.n,color:TEAM_DEF[d.t].css,points:c.pts?.[d.me?'VOCÊ':d.n]||0,wins:c.wins?.[d.me?'VOCÊ':d.n]||0})).sort((a,b)=>b.points-a.points||b.wins-a.wins);
 const tm=TEAM_DEF.map((t,k)=>({name:t.name,color:t.css,me:k===c.team,points:ds.filter(d=>d.t===k).reduce((sum,d)=>sum+d.points,0)})).sort((a,b)=>b.points-a.points);
 return championshipScreen({season:c.season,team:TEAM_DEF[c.team]?.name||team.name,calendar,drivers:ds,teams:tm,round:c.round,armed:apx.chArm});
}
function apxStart(mode) {
  if(apxNet.connected||apxNet.raceStarted){apxNetShowPanel(true);return;}
  if(!f26Template?.userData.apxModularF1||!player.car.glbModel?.userData.apxModularF1||!ais.every(a=>a.car.glbModel?.userData.apxModularF1)){showMsg('Modelo modular ainda indisponível.',3);return;}
  cfgSave();
  rollConditions();
  try { applyTeamToPlayer(); } catch (e) {}
  if (camera.view && camera.view.enabled) camera.clearViewOffset();
  _apxInit = false;
  if (mode === 'quali') startQuali(); else {QUALI.active=false;QUALI.phase='idle';raceMode='race';startRace();}
  if (wet) {                                     // largada na chuva: todo mundo de pneu de chuva
    const setC = (r, c) => { r.comp = c; syncCompoundVisualsForRacer(r); };
    ais.forEach((a, i) => setC(a, i % 2 ? 4 : 3));
    if (!TYRE[player.comp].rain) radio('Pista molhada: você escolheu slicks. Considere intermediários ou pneus de chuva.');
  }
}

function applyEngineeringSetup(next){Object.assign(SETUP,normalizeSetup(next));brakeBias=SETUP.bb;refreshTyreSetup();apxFlaps();cfgSave();}
let engineeringMode='race',engineeringStatus='';
function engineeringView(mode){engineeringMode=mode;const model=getPreparedWeather(),wx=weatherView(model,mode);return {weather:wx,recommended:trackPreset(TRACKS[TRACK_IDX].n,mode,model.water>=.18),saved:readLibrary(localStorage).filter(x=>x.track===TRACKS[TRACK_IDX].n&&x.mode===mode),status:engineeringStatus};}
function activeSetup(){return normalizeSetup({...SETUP,bb:brakeBias});}
function engineeringPreset(id,mode,model){return id==='recommended'?trackPreset(TRACKS[TRACK_IDX].n,mode,model.water>=.18):PRESETS.find(p=>p.id===id);}
function engineeringMessage(msg){engineeringStatus=msg;const el=$('arSetupStatus');if(el)el.textContent=msg;}
function renderEngineering(msg,id){const top=$('apxPanel').scrollTop;engineeringStatus=msg;apxRender();$('apxPanel').scrollTop=top;if(id&&$('arSaved'))$('arSaved').value=id;}
function canEditEngineering(){return state===ST.TITLE&&apx.screen==='garage'&&!apxNet.connected&&!apxNet.raceStarted;}
document.addEventListener('click',e=>{const b=e.target.closest('[data-setup-action]');if(!b||!canEditEngineering())return;const action=b.dataset.setupAction;try{const library=readLibrary(localStorage),track=TRACKS[TRACK_IDX].n,mode=engineeringMode,selected=library.find(x=>x.id===$('arSaved')?.value&&x.track===track&&x.mode===mode),name=cleanName($('arSetupName')?.value);const requireSaved=()=>{if(!selected)throw Error('Selecione um setup salvo.');return selected;};
 if(action==='preset'){const p=engineeringPreset($('arPreset').value,mode,getPreparedWeather());if(!p)throw Error('Selecione um preset.');applyEngineeringSetup(p.setup);return renderEngineering('Aplicado: '+p.label);}
 if(action==='import')return $('arSetupFile').click();
 if(action==='export'){const text=encodeSetup(name||'Setup '+track,activeSetup());const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='apex-rush-setup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return engineeringMessage('Setup atual exportado.');}
 if(action==='compare'){const r=requireSaved();$('arSetupCompare').innerHTML=comparePanel(activeSetup(),r,setupLabels);return;}
 if(action==='load'){const r=requireSaved();applyEngineeringSetup(r.setup);return renderEngineering('Carregado: '+r.name,r.id);}
 if(action==='save'||action==='duplicate'){if(library.length>=100)throw Error('Limite de 100 setups atingido.');const r=action==='duplicate'?requireSaved():null;if(!name&&!r)throw Error('Informe um nome.');const record={id:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random(),name:cleanName(name||r.name+' (cópia)'),track,mode,setup:r?r.setup:activeSetup()};library.push(record);writeLibrary(localStorage,library);return renderEngineering('Setup salvo.',record.id);}
 if(action==='rename'){const r=requireSaved();if(!name)throw Error('Informe o novo nome.');r.name=name;writeLibrary(localStorage,library);return renderEngineering('Setup renomeado.',r.id);}
 if(action==='delete'){const r=requireSaved();if(!window.confirm('Excluir '+r.name+'?'))return;writeLibrary(localStorage,library.filter(x=>x.id!==r.id));return renderEngineering('Setup excluído.');}
 }catch(err){engineeringMessage(err.message);}});
document.addEventListener('change',async e=>{if(e.target.id!=='arSetupFile'||!canEditEngineering())return;const file=e.target.files?.[0];if(!file)return;try{if(file.size>12000)throw Error('Arquivo muito grande.');const track=TRACK_IDX,mode=engineeringMode,record=decodeSetup(await file.text());if(!canEditEngineering()||TRACK_IDX!==track||engineeringMode!==mode)return;applyEngineeringSetup(record.setup);renderEngineering('Importado: '+record.name+' · salve se desejar manter.');}catch(err){engineeringMessage(err.message);}finally{e.target.value='';}});
function renderSettingsAction(t){const panel=$('apxPanel'),top=panel.scrollTop;const settings=apx.screen==='settings';const focused=document.activeElement===t;const key=t.dataset.seg?'seg':'tog',value=t.dataset[key],v=t.dataset.v;apxRender();if(settings){panel.scrollTop=top;if(focused){const next=[...panel.querySelectorAll('[data-'+key+']')].find(b=>b.dataset[key]===value&&(key==='tog'||b.dataset.v===v));next?.focus({preventScroll:true});}}}
document.addEventListener('click', e => {
  const root = $('apx'); if (!root || root.classList.contains('hidden') || !root.contains(e.target)) return;
  const t = e.target.closest('[data-go],[data-act],[data-team],[data-track],[data-seg],[data-tog]'); if (!t || t.disabled) return;
  if (t.dataset.go) {if(state===ST.FINISHED&&t.dataset.go==='menu')toMenu();return apxGo(t.dataset.go);}
  if (t.dataset.act) {
    const a = t.dataset.act;
    if (a.startsWith('go:')) {if(state===ST.FINISHED&&a==='go:menu')toMenu();return apxGo(a.slice(3));}
    if(a==='sessiongarage'){if(state===ST.FINISHED)toMenu();return apxGo('garage');}
    if (a === 'race' || a === 'quali') { window._champRace = false; apx.champBack = false; return apxStart(a); }
    if (a === 'multiplayer') return apxNetShowPanel(true);
    if (a === 'career') return apxGo('champ');
    if (a === 'chnew') { chSave(chNew(1)); return apxRender(); }
    if (a === 'chgo') return chGo();
    if (a === 'chseason') { const c = chLoad(); chSave(chNew((c ? c.season : 0) + 1)); return apxRender(); }
    if (a === 'chreset') { if (!apx.chArm) { apx.chArm = true; setTimeout(() => { apx.chArm = false; apxRender(); }, 3000); return apxRender(); } apx.chArm = false; try { localStorage.removeItem('apex_champ'); } catch (err) {} return apxRender(); }
    if (a === 'menu') { if (state === ST.FINISHED) toMenu(); return apxGo('menu'); }
    if (a === 'hudedit') return hudEdit(true);
    if (a === 'diag') return window.__apxV20 && window.__apxV20.toggle();
    if (a === 'hudreset') { hudCfg.off = {}; hudCfg.pos = {}; hudCfg.sc = {}; hudCfg.size = 1; hudCfg.op = 0; hudSave(); applyHud(); return apxRender(); }
    if (a === 'loadtrack') { cfgSave(); try { localStorage.setItem('apex_track', String(apx.trackSel)); } catch (err) {} location.reload(); return; }
  }
  if (t.dataset.team) { selectedTeam = +t.dataset.team; try { applyTeamToPlayer(); } catch (err) {} cfgSave(); return apxRender(); }
  if (t.dataset.track) { apx.trackSel = +t.dataset.track; return apxRender(); }
  if (t.dataset.seg) {
    const v = +t.dataset.v;
    switch (t.dataset.seg) {
      case 'q': setQuality(v); break;
      case 'cam': camMode = v; break;
      case 'diff': diffIdx = v; break;
      case 'assist': steerAssist = v; try { localStorage.setItem('apex_assist', String(v)); } catch (e) {} break;
      case 'rline': rlineMode = v; try { localStorage.setItem('apex_rline', String(v)); } catch (e) {} break;
      case 'qmode': qualiMode = v; try { localStorage.setItem('apex_qmode', String(v)); } catch (e) {} break;
      case 'wx': wxMode = v; preparedWeather=null; if (v < 2) applyWeather(v === 1); try { localStorage.setItem('apex_wxmode', String(v)); } catch (e) {} break;
      case 'tod': todMode = ['day', 'sunset', 'night', 'var'][v]; if (todMode !== 'var') applyTimeOfDay(todMode); try { localStorage.setItem('apex_todmode', todMode); } catch (e) {} break;
      case 'car': setCarModel(['f26', 'f1', 'apex'][v]); break;
      case 'comp': tyreIdx = v; player.comp = v; syncCompoundVisualsForRacer(player); break;
      case 'hudsize': hudCfg.size = v; hudSave(); applyHud(); break;
      case 'hudop': hudCfg.op = v; hudSave(); applyHud(); break;
    }
    cfgSave(); return renderSettingsAction(t);
  }
  if (t.dataset.tog) {
    const k = t.dataset.tog;
    if (k.startsWith('hud:')) { const id = k.slice(4); hudCfg.off[id] = !hudCfg.off[id]; hudSave(); applyHud(); return renderSettingsAction(t); }
    if (k === 'abs') wheelSt.abs = !wheelSt.abs; else if (k === 'tc') wheelSt.tc = !wheelSt.tc; else audio.toggleMute();
    cfgSave(); return renderSettingsAction(t);
  }
});
document.addEventListener('input', e => {
  const s = e.target.dataset && e.target.dataset.sl; if (!s) return;
  if (!Object.hasOwn(SETUP_SCHEMA,s)) return;
  const v = setupValue(s,+e.target.value);
  if (s === 'bb') {brakeBias = v;SETUP.bb=v;} else {setSetupParameter(SETUP,s,v);refreshTyreSetup();}
  if(s==='tp'||PRESSURE_KEYS.includes(s)){for(const k of ['tp',...PRESSURE_KEYS]){const el=document.querySelector('[data-sl="'+k+'"]');if(el){el.value=SETUP[k];const label=$('apxV_'+k);if(label)label.textContent=SETUP[k]+el.dataset.u;}}}
  $('apxV_' + s).textContent = v + e.target.dataset.u;
  if($('arSetupCompare'))$('arSetupCompare').innerHTML='';
  $('apxDerived').innerHTML = document.querySelector('.ar-engineering') ? setupIndicators(garageSetupState()) : apxDerived();
  apxFlaps(); cfgSave();
});

// menus visíveis no título e no fim da corrida
function apxSync() {
  const root = $('apx'); if (!root) return;
  if (state === ST_TEAM) { state = ST.TITLE; apx.screen = 'teams'; }      // fluxo antigo de equipe cai na tela nova
  const vis = state === ST.TITLE || state === ST.FINISHED;
  if (state === ST.FINISHED && apx.last !== ST.FINISHED) { apxSnapshot(); apx.screen = 'results'; }
  if (state === ST.TITLE && (apx.last === ST.PLAYING || apx.last === ST.PAUSED)) apx.screen = 'menu';
  if (!vis && camera.view && camera.view.enabled) camera.clearViewOffset();
  if (!vis) _apxInit = false;
  apx.last = state;
  root.classList.toggle('hidden', !vis);
  document.body.classList.toggle('apxOn', vis);
  if (vis) apxRender();
}
const _showUIBase = showUI;
showUI = function () { _showUIBase(); apxSync(); };
// IAs ainda terminando depois da bandeirada: atualiza a tabela
maintenance.every(() => { if (state === ST.FINISHED && apx.screen === 'results' && apx.res?.kind==='race' && apx.res.provisional) { const prev=JSON.stringify(apx.res),panel=$('apxPanel'),top=panel.scrollTop;apxSnapshot();if(JSON.stringify(apx.res)!==prev){apxRender();panel.scrollTop=top;} } }, 700);
cfgLoad();
try { applyTeamToPlayer(); } catch (e) { console.warn('[Apex] identidade da equipe:', e); }
apxSync();

// ---- Painel de pneus: temperatura, pressão e vida por roda (estilo telemetria de simulador)
const tyrePanel = document.createElement('div'); tyrePanel.id = 'tyrePanel'; document.body.appendChild(tyrePanel);
// MFD replaces synthetic tyre telemetry; keep legacy node for HUD preference compatibility.
tyrePanel.textContent='MFD · Pneus';
maintenance.every(() => {
  const racing=state===ST.PLAYING||state===ST.PAUSED;
  document.body.classList.toggle('racing',racing);
  if(state===ST.PLAYING){mfd.setShortcut([...remapKeys.telem].map(k=>k.replace(/^Key/,'')).join('/')||'');mfd.refresh();}
}, 150);
// ================================================================
// PITLANE: asfalto, faixas, muro com tela, boxes e garagens das equipes
// ================================================================
window.__PITL = PITL; window.__pitLat = pitLaneLat; window.__trackL = L;
window.__placePlayer = (d, lat) => { const p = player, o = sampleTrack(d, {}); p.x = o.x + o.nx * lat; p.z = o.z + o.nz * lat; p.h = Math.atan2(o.tx, o.tz);
  p.vx = p.vz = 0; p.idx = o.i; p.s = mod(d, L); p.lat = lat; return [p.x, p.z, o.tx, o.tz, o.nx, o.nz]; };
window.__trackPt = (d, lat) => { const o = sampleTrack(d, {}); return [o.x + o.nx * lat, o.z + o.nz * lat, o.tx, o.tz, o.nx, o.nz]; };
(function buildPitlane() {
  const A0 = PITL.A0, B0 = PITL.B0, sd = PIT_SIDE;
  // faixa que acompanha o traçado do pitlane (rampa incluída); off = deslocamento a partir do centro do pitlane
  function laneRibbon(offA, yA, offB, yB, s0, s1, keep) {
    const pos = [];
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, ri = relS(i * DS), rj = relS(j * DS);
      if (ri < s0 || rj > s1 || rj < ri) continue;
      if (keep && !keep(i, ri)) continue;
      const pi = pitLaneLat(ri), pj = pitLaneLat(rj); if (pi === null || pj === null) continue;
      const P = (k, l) => [PX[k] + NX[k] * sd * l, PZ[k] + NZ[k] * sd * l];
      const [ax, az] = P(i, pi + offA), [bx, bz] = P(i, pi + offB), [cx, cz] = P(j, pj + offA), [dx, dz] = P(j, pj + offB);
      pos.push(ax, yA, az, cx, yA, cz, bx, yB, bz, bx, yB, bz, cx, yA, cz, dx, yB, dz);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return g;
  }
  const over = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const laneGeo=laneRibbon(-PIT_LW,0.021,PIT_LW,0.021,A0,B0),pa=laneGeo.attributes.position,uv=new Float32Array(pa.count*2);
  for(let i=0;i<pa.count;i++){uv[i*2]=pa.getX(i)/(surfaceMaps?2.5:6);uv[i*2+1]=pa.getZ(i)/(surfaceMaps?2.5:6);}
  laneGeo.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  const lane=new THREE.Mesh(laneGeo,WX.pitRoad);lane.receiveShadow=true;scene.add(lane);
  scene.add(new THREE.Mesh(laneRibbon(-PIT_LW + 0.1, 0.032, -PIT_LW + 0.4, 0.032, A0, B0), over(0xffffff)));
  scene.add(new THREE.Mesh(laneRibbon(PIT_LW - 0.4, 0.032, PIT_LW - 0.1, 0.032, A0, B0), over(0xffffff)));
  // divisória tracejada entre a faixa rápida e a área dos boxes
  scene.add(new THREE.Mesh(laneRibbon(0.25, 0.033, 0.45, 0.033, PITL.Z0, PITL.Z1, i => (i >> 1) & 1), over(0xf2f2f2)));
  // muro externo (onde não há garagem)
  const matWall = new THREE.MeshLambertMaterial({ color: 0xdedfe3, side: THREE.DoubleSide });
  scene.add(new THREE.Mesh(laneRibbon(PIT_LW + 0.6, 0, PIT_LW + 0.6, 1.0, A0, B0, (i, r) => r < PITL.G0 - 4 || r > PITL.G1 + 4), matWall));

  // quadriláteros retos dentro do pitlane (lado sd)
  const quad = (s0, s1, l0, l1, color, op, y) => {
    const A = sampleTrack(s0, {}), B = sampleTrack(s1, {});
    const P = (t, l) => [t.x + t.nx * sd * l, y, t.z + t.nz * sd * l];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...P(A, l0), ...P(B, l0), ...P(A, l1), ...P(A, l1), ...P(B, l0), ...P(B, l1)], 3));
    const m = over(color); if (op < 1) { m.transparent = true; m.opacity = op; m.depthWrite = false; }
    scene.add(new THREE.Mesh(g, m));
  };
  // linhas do limitador
  for (const z of [PITL.Z0, PITL.Z1]) { quad(z, z + 0.6, PIT_LC - PIT_LW, PIT_LC + PIT_LW, 0xffffff, 1, 0.034); }
  // boxes das equipes pintados no chão
  TEAM_DEF.forEach((t, k) => {
    const c = PITL.boxes[k], h = PITL.bl * 0.4, l0 = PIT_LC + 0.6, l1 = PIT_LC + PIT_LW - 0.25;
    quad(c - h, c + h, l0, l1, t.accent && t.accent !== 0xffffff && t.accent !== 0x000000 ? t.accent : t.primary, 0.42, 0.035);
    quad(c - h, c - h + 0.25, l0, l1, 0xffffff, 1, 0.036); quad(c + h - 0.25, c + h, l0, l1, 0xffffff, 1, 0.036);
    quad(c - 0.15, c + 0.15, l0 + 0.6, l1 - 0.6, 0xffd21a, 1, 0.037);                 // marca de parada
  });

  // muro do box (separa a pista do pitlane) com tela de proteção
  const segL = 4, wallGeo = new THREE.BoxGeometry(0.5, 1.1, segL + 0.05);
  const mW = new THREE.MeshLambertMaterial({ color: 0xe8e8e8 }), mB = new THREE.MeshLambertMaterial({ color: 0x2d5fb8 });
  const fenceMat = new THREE.MeshBasicMaterial({ color: 0x9aa3ad, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  const fenceGeo = new THREE.PlaneGeometry(segL + 0.05, 2.6), postGeo = new THREE.BoxGeometry(0.08, 2.7, 0.08), mPost = new THREE.MeshLambertMaterial({ color: 0x5b6068 });
  // Batch repeated pit-wall parts by spatial sector and material, with individual transforms.
  const pitBatches=new Map(),pitDummy=new THREE.Object3D(),pitLocal=new THREE.Object3D(),pitMatrix=new THREE.Matrix4();
  function pitInstance(key,geo,mat,shadow,x,y,z,ry){let q=pitBatches.get(key);if(!q){q={geo,mat,shadow,matrices:[]};pitBatches.set(key,q);}pitLocal.position.set(x,y,z);pitLocal.rotation.set(0,ry,0);pitLocal.updateMatrix();pitMatrix.multiplyMatrices(pitDummy.matrix,pitLocal.matrix);q.matrices.push(pitMatrix.clone());}
  let n=0;for(let d=PITL.A1+2;d<PITL.B1-2;d+=segL,n++){sampleTrack(d+segL/2,T);pitDummy.position.set(T.x+T.nx*sd*PIT_WALL,0,T.z+T.nz*sd*PIT_WALL);pitDummy.rotation.y=Math.atan2(T.tx,T.tz);pitDummy.updateMatrix();const cell=Math.floor(n/18)+':';pitInstance(cell+(n&1),wallGeo,n&1?mB:mW,true,0,.55,0,0);pitInstance(cell+'f',fenceGeo,fenceMat,false,0,2.4,0,Math.PI/2);pitInstance(cell+'p',postGeo,mPost,false,0,2.45,-segL/2,0);}
  for(const q of pitBatches.values()){const mesh=new THREE.InstancedMesh(q.geo,q.mat,q.matrices.length);q.matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.castShadow=q.shadow;scene.add(mesh);}
  // placas: entrada do box e limite de velocidade
  const sign = (d, lat, tex, w = 2.6, h = 1.1) => {
    sampleTrack(d, T);
    const g = new THREE.Group(); g.position.set(T.x + T.nx * sd * lat, 0, T.z + T.nz * sd * lat); g.rotation.y = Math.atan2(T.tx, T.tz) + Math.PI;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), new THREE.MeshBasicMaterial({ map: tex })); b.position.y = 2.1; g.add(b);
    const po = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 0.12), mPost); po.position.y = 0.8; g.add(po);
    scene.add(g);
  };
  sign(PITL.A0 - 18, HW + KERB + 2.2, labelTexture('PIT IN', '#ffffff', '#111111'));
  sign(PITL.Z0 - 6, PIT_LC + PIT_LW + 1.2, labelTexture('80', '#ffffff', '#d81e1e'), 1.3, 1.3);
  sign(PITL.Z1 + 4, PIT_LC + PIT_LW + 1.2, labelTexture('FIM 80', '#ffffff', '#111111'), 2.2, 1.0);
  sign(PITL.B0 + 6, HW + KERB + 2.2, labelTexture('PIT OUT', '#111111', '#ffffff'));

  // garagens: uma por equipe, com fachada na cor do time, mecânicos e pneus
  const D = 10, H = 5.2;
  const mFloor = new THREE.MeshLambertMaterial({ color: 0x3a3d44 }), mIn = new THREE.MeshLambertMaterial({ color: 0x24262c, side: THREE.DoubleSide });
  const mRoof = new THREE.MeshLambertMaterial({ color: 0xd8dde4 }), mGlass = new THREE.MeshStandardMaterial({ color: 0x1b2a3c, metalness: 0.6, roughness: 0.15 });
  const mLight = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.4) }), mTyre = new THREE.MeshLambertMaterial({ color: 0x15161a });
  const garageCube=new THREE.BoxGeometry(1,1,1);
  const tyreGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.34, 14), crewGeo = new THREE.BoxGeometry(0.5, 1.75, 0.34), headGeo = new THREE.SphereGeometry(0.15, 8, 6);
  TEAM_DEF.forEach((t, k) => {
    const c = PITL.boxes[k], W = PITL.bl - 0.4;
    sampleTrack(c, T);
    const g = new THREE.Group(); g.position.set(T.x, 0, T.z); g.rotation.y = Math.atan2(T.tx, T.tz);
    const X = l => sd * l;                                          // lateral local
    const staticBatches=new Map();
    const box=(w,h,d,x,y,z,m)=>{let a=staticBatches.get(m);if(!a)staticBatches.set(m,a=[]);a.push([w,h,d,x,y,z]);};
    box(D, 0.06, W, X(PIT_GAR + D / 2), 0.03, 0, mFloor);
    box(0.3, H, W, X(PIT_GAR + D), H / 2, 0, mIn);                   // fundo
    box(D, H, 0.3, X(PIT_GAR + D / 2), H / 2, W / 2, mIn);           // divisórias
    box(D, H, 0.3, X(PIT_GAR + D / 2), H / 2, -W / 2, mIn);
    box(D + 1.4, 0.35, W + 0.3, X(PIT_GAR + D / 2 - 0.7), H + 0.18, 0, mRoof);
    const tm = new THREE.MeshLambertMaterial({ color: t.primary === 0x1a1a2e ? t.accent : t.primary });
    box(0.25, 1.2, W, X(PIT_GAR - 0.1), H - 0.6, 0, tm);            // faixa da equipe
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(W - 2, 9), 0.95), new THREE.MeshBasicMaterial({ map: labelTexture(t.name, t.css, '#ffffff') }));
    lbl.position.set(X(PIT_GAR - 0.25), H - 0.6, 0); lbl.rotation.y = sd > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(lbl);
    box(D - 1, 4, W, X(PIT_GAR + D / 2 + 0.5), H + 2.4, 0, mGlass);   // andar de cima (hospitality)
    box(D + 2, 0.3, W + 0.3, X(PIT_GAR + D / 2), H + 4.5, 0, mRoof);
    box(D - 2, 0.05, 1.2, X(PIT_GAR + D / 2), H - 0.05, 0, mLight); // luz do teto
    // pneus empilhados e mecânicos
    const dummy=new THREE.Object3D();
    for(const [material,items] of staticBatches){const mesh=new THREE.InstancedMesh(garageCube,material,items.length);items.forEach(([w,h,d,x,y,z],i)=>{dummy.scale.set(w,h,d);dummy.position.set(x,y,z);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.castShadow=material===mRoof||material===mIn;mesh.receiveShadow=true;g.add(mesh);}
    const stack=new THREE.InstancedMesh(tyreGeo,mTyre,11);let ti=0;dummy.scale.setScalar(1);
    for(const [zz,nn] of [[W/2-1.2,4],[W/2-2.1,3],[-W/2+1.2,4]])for(let q=0;q<nn;q++){dummy.position.set(X(PIT_GAR+D-1.2),.17+q*.34,zz);dummy.updateMatrix();stack.setMatrixAt(ti++,dummy.matrix);}
    stack.instanceMatrix.needsUpdate=true;stack.computeBoundingSphere();g.add(stack);
    const crewM = new THREE.MeshLambertMaterial({ color: t.primary === 0x1a1a2e ? 0x1a1a2e : t.primary }), crewBoxes = [];
    (window.__garageCrew = window.__garageCrew || []).push({ g, hex: t.primary === 0x1a1a2e ? t.accent : t.primary, W, boxes: crewBoxes, X });
    const skin = new THREE.MeshLambertMaterial({ color: 0xd9b48f });
    for (let q = 0; q < 4; q++) {
      const zz = -W / 2 + 2 + q * ((W - 4) / 3);
      const cb = new THREE.Mesh(crewGeo, crewM); crewBoxes.push(cb); cb.position.set(X(PIT_GAR + 1.2 + (q & 1) * 0.8), 0.88, zz); cb.castShadow = true; g.add(cb);
      const hd = new THREE.Mesh(headGeo, skin); hd.position.set(cb.position.x, 1.9, zz); g.add(hd); crewBoxes.push(hd);
    }
    scene.add(g);
  });
})();

// ================================================================
// MECÂNICOS (Y Bot do Mixamo): parados nas garagens; no pit stop, quatro ajoelhados nas rodas com pistola
// ================================================================
v67DriverPromise.then(gltf=>{for(const {g,hex,W,boxes,X} of (window.__garageCrew||[])){boxes.forEach(b=>g.remove(b));if(!gltf)continue;const team=TEAM_DEF.find(t=>t.primary===hex||t.accent===hex)||{primary:hex,accent:0xe5e5e5,trim:0x17191b};for(let q=0;q<2;q++){const model=gltf.scene.clone(true);v67PaintPilot(model,team);model.position.set(X(PIT_GAR+1.5+q*2.1),0,-W/2+2+q*(W-4));model.rotation.y=PIT_SIDE>0?-Math.PI/2:Math.PI/2;g.add(model);}}});
const crewMixers = [], crewRecs = []; window.__audio = audio; window.__crew = () => [crewMixers.length];
(async () => {
  if (!GLTFLoader) { window.__crewReady = true; return; }
  try {
    const ld = new GLTFLoader();
    const [{ clone: skClone }, gltf, kn, pitMechGltf, motion] = await Promise.all([
      import("three/addons/utils/SkeletonUtils.js"),
      ld.loadAsync(CREW2_URL).then(g => { apxLoadStep('Carregando mecânicos…'); return g; }),
      ld.loadAsync(KNEEL_URL).then(g => { apxLoadStep(); return g; }),
      v67DriverPromise,
      ld.loadAsync(new URL('./assets/crew/pit-motion.glb',document.baseURI).href).catch(e=>{crewMotionReport.failures.push(String(e));return null;})
    ]);
    const idle = gltf.animations[0], kneel = kn.animations[0];
    // tira o deslocamento horizontal da raiz (a animação fica no lugar)
    for (const c of [idle, kneel]) for (const tr of c.tracks) if (/Hips\.position$/.test(tr.name)) for (let i = 0; i < tr.values.length; i += 3) { tr.values[i] = tr.values[0]; tr.values[i + 2] = tr.values[2]; }
    const base = gltf.scene; base.updateMatrixWorld(true);
    const newClips=selectCrewClips(motion?.animations,base);
    crewMotionReport.clips=Object.values(newClips).filter(Boolean).map(c=>({name:c.name,seconds:+c.duration.toFixed(2),tracks:c.tracks.length}));
    crewMotionReport.status=newClips.walk&&newClips.kneel&&newClips.carry?'ready':'legacy-fallback';
    const bb = new THREE.Box3().setFromObject(base), k = 1.78 / Math.max(0.01, bb.max.y - bb.min.y);
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.4, metalness: 0.6 }), hoseMat = new THREE.MeshStandardMaterial({ color: 0x0e0f12, roughness: 0.8 });
    // Shared props and skinned geometry; the mixer is only ticked while this crew is visible.
    const tireGeo=new THREE.TorusGeometry(.25,.10,8,24), tireMat=new THREE.MeshStandardMaterial({color:0x17191b,roughness:.95});
    const make = (hex, role) => {
      const gun=role<4, carrying=role>=6&&!!newClips.carry;
      const clip=gun?(newClips.kneel||kneel):(carrying?newClips.carry:idle);
      const o = skClone(base), w = new THREE.Group(); o.scale.multiplyScalar(k); o.position.y = -bb.min.y * k; w.add(o);
      o.traverse(m => { if (!m.isMesh) return; m.castShadow = true; m.frustumCulled = false; m.material = m.material.clone();
        if (/Body/i.test(m.material.name) && hex != null) { m.material.color.setHex(hex); m.material.map = null; m.material.needsUpdate = true; } });
      const mx = new THREE.AnimationMixer(o), work=mx.clipAction(clip), walk=newClips.walk?mx.clipAction(newClips.walk):null;
      const rec={mx,w,gar:false,acc:0,role,work,walk,action:null,phase:null,prop:null};
      // Resolve bones once, irrespective of GLTFLoader's colon sanitization.
      o.traverse(b=>{if(b.isBone){if(/LeftHand$/.test(b.name))rec.left=b;if(/RightHand$/.test(b.name))rec.right=b;}});
      crewMixers.push(mx);crewRecs.push(rec);w.userData.rec=rec;
      if (gun) {
        const g = new THREE.Group(); g.position.set(0, 0.62, 0.42);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.32, 10), gunMat); body.rotation.x = Math.PI / 2; g.add(body);
        const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 8), gunMat); sock.rotation.x = Math.PI / 2; sock.position.z = 0.21; g.add(sock);
        const hd = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.06), gunMat); hd.position.set(0, -0.1, -0.05); g.add(hd);
        w.add(g);rec.prop=g;
      } else if(carrying) {
        const tire=new THREE.Mesh(tireGeo,tireMat);tire.position.set(0,1.08,.35);w.add(tire);rec.prop=tire;
      }
      return w;
    };
    // equipe da parada: 0-3 ajoelhados nas rodas com pistola, 4-7 em pé (macacos e laterais)
    let pitHex = 0xe10600; try { pitHex = TEAM_DEF[selectedTeam].primary === 0x1a1a2e ? TEAM_DEF[selectedTeam].accent : TEAM_DEF[selectedTeam].primary; } catch (e) {}
    if(pitMechGltf) window.__v66CrewAsset={scene:pitMechGltf.scene};
    const pmBox = pitMechGltf ? new THREE.Box3().setFromObject(pitMechGltf.scene) : new THREE.Box3(new THREE.Vector3(0,0,0),new THREE.Vector3(1,1.78,1));
    const pmSize = pmBox.getSize(new THREE.Vector3());
    const pmScale = 1.78 / Math.max(0.01, pmSize.y);
    mechanics.forEach((mc, i) => {
      mc.material = mc.material.clone(); mc.material.visible = false;
      // O GLB enviado não contém AnimationClips. Ele entra nos dois postos em pé
      // (macaco dianteiro/traseiro); os quatro mecânicos ajoelhados e os demais
      // continuam usando as animações já presentes no Apex Rush.
      if ((i === 4 || i === 5) && pitMechGltf && pitMechGltf.scene) {
        const o = skClone(pitMechGltf.scene);
        o.name = 'ApexRush_Modular_PitMechanic_' + i;
        o.scale.multiplyScalar(pmScale);
        o.position.y = -0.7 - pmBox.min.y * pmScale;
        const mats = new Map();
        o.traverse(m => {
          if (!m.isMesh) return;
          m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false;
          const recolor = mat => {
            if (!mat) return mat;
            if (mats.has(mat)) return mats.get(mat);
            const c = mat.clone();
            if (/vermilion|scarlet|corsa/i.test(c.name || '')) { c.color.setHex(pitHex); c.map = null; c.needsUpdate = true; }
            mats.set(mat, c); return c;
          };
          m.material = Array.isArray(m.material) ? m.material.map(recolor) : recolor(m.material);
        });
        mc.add(o); mc.userData.crew = o; mc.userData.apxStaticMechanic = true;
      } else {
        const m = make(pitHex, i);
        m.position.y = -0.7; mc.add(m); mc.userData.crew = m;
      }
    });
    crewMotionReport.animatedRoles=crewRecs.length;
    window.__APEX_MODEL_DIAG.mechanic = crewMotionReport.status==='ready'?'ready-mixamo-pit-motion':(pitMechGltf?'ready-static-and-legacy':'fallback');
  } catch (e) { crewMotionReport.status='error';crewMotionReport.failures.push(String(e)); console.warn('[F1] mecânicos:', e); }
  window.__crewReady = true;
})();
let _crewT = performance.now();
const crewHandA=new THREE.Vector3(), crewHandB=new THREE.Vector3();
// No extra rAF: update visible pit crew at a maximum of 30 Hz in the existing frame loop.
function updateCrewFrame() {
  const n=performance.now(),dt=Math.min(.1,Math.max(0,(n-_crewT)/1000));_crewT=n;
  if(document.hidden || !mechActive || (state!==ST.PLAYING && state!==ST.FINISHED)){crewMotionReport.active=0;return;}
  let active=0;
  for(const r of crewRecs){
    if(!r.w.parent?.visible){r.acc=0;continue;}
    active++;r.acc+=dt;
    const phase=r.w.parent.userData.pitPhase||'work';
    if(r.phase!==phase)setCrewAction(r,phase);
    if(r.acc<1/30)continue;
    r.mx.update(r.acc);r.acc=0;
    if(r.prop){
      r.prop.visible=phase==='work';
      if(r.prop.visible && r.left){
        r.w.updateWorldMatrix(true,true);
        r.left.getWorldPosition(crewHandA);r.w.worldToLocal(crewHandA);
        if(r.role>=6&&r.right){r.right.getWorldPosition(crewHandB);r.w.worldToLocal(crewHandB);crewHandA.add(crewHandB).multiplyScalar(.5);crewHandA.z+=.12;}
        else {crewHandA.z+=.10;crewHandA.y-=.025;}
        r.prop.position.copy(crewHandA);
      }
    }
  }
  crewMotionReport.active=active;crewMotionReport.phase=mechanics[0].userData.pitPhase||'work';
}
/* ================================================================
   APEX RUSH V12 — HIGH-SPEED & COCKPIT ENVIRONMENT FX
   Camada 100% visual: não altera movimento, aderência, freios ou IA.
   ================================================================ */
(function initApexRushV12VisualFX() {
  if (document.getElementById('apxV12Fx')) return;
  const fxCanvas = document.createElement('canvas');
  fxCanvas.id = 'apxV12Fx';
  fxCanvas.setAttribute('aria-hidden', 'true');
  fxCanvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;opacity:1;';
  document.body.appendChild(fxCanvas);
  const fxCtx = fxCanvas.getContext('2d', { alpha: true });
  let fxW = 1, fxH = 1, fxDpr = 1;
  const fxResize = () => {
    fxW = Math.max(1, window.innerWidth || 1);
    fxH = Math.max(1, window.innerHeight || 1);
    fxDpr = Math.min(window.devicePixelRatio || 1, quality ? 1.35 : 1);
    fxCanvas.width = Math.round(fxW * fxDpr);
    fxCanvas.height = Math.round(fxH * fxDpr);
    fxCtx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
  };
  window.addEventListener('resize', fxResize, { passive: true });
  fxResize();

  // Gotas persistentes: só são desenhadas em cockpit quando chove.
  const drops = Array.from({ length: quality ? 34 : 16 }, (_, i) => ({
    x: Math.random() * fxW,
    y: Math.random() * fxH,
    r: 0.7 + Math.random() * 1.9,
    seed: i * 1.73 + Math.random() * 4
  }));
  const streakCount = quality ? 22 : 12;
  let fxElapsed=0;fxCanvas.style.display="none";
  const oldExtras = _extrasFrameFn;
  _extrasFrameFn = function apxV12Frame(dt) {
    if (oldExtras) oldExtras(dt);
    try {
      if (!fxCtx) return;
      const speed=Math.hypot(player.vx||0,player.vz||0),speedFx=clamp((speed-36)/42,0,1),cockpit=camMode===2;
      const active=state===ST.PLAYING&&started&&decorativeFxAllowed()&&(speedFx>.015||(cockpit&&wet)||(player.kerb&&speed>30));
      visualBudget.peripheralFx=!!active;
      if(!active){if(fxCanvas.style.display!=='none'){fxCanvas.style.display='none';fxCtx.clearRect(0,0,fxW,fxH);}fxElapsed=0;visualCadence.due('peripheralFx',0,33,false);return;}
      fxCanvas.style.display='block';fxElapsed+=dt;
      if(!visualCadence.due('peripheralFx',performance.now(),33))return;
      dt=Math.min(.12,fxElapsed);fxElapsed=0;fxCtx.clearRect(0,0,fxW,fxH);

      // Linhas periféricas de velocidade: deixam o centro e HUD limpos.
      if (speedFx > 0.015) {
        fxCtx.save();
        fxCtx.globalCompositeOperation = 'screen';
        fxCtx.lineCap = 'round';
        for (let i = 0; i < streakCount; i++) {
          const side = (i & 1) ? 1 : -1;
          const band = i % 6;
          const edgeX = side < 0 ? 3 + band * 8 : fxW - 3 - band * 8;
          const travel = (clock * (42 + speed * 1.55) + i * 97.3) % (fxH + 90);
          const y = travel - 45;
          const length = (10 + speedFx * 62) * (0.45 + (i % 4) * 0.18);
          const alpha = (0.025 + speedFx * 0.105) * (0.55 + (i % 3) * 0.18);
          fxCtx.strokeStyle = `rgba(190,215,255,${alpha})`;
          fxCtx.lineWidth = 0.7 + speedFx * 0.65;
          fxCtx.beginPath();
          fxCtx.moveTo(edgeX, y);
          fxCtx.lineTo(edgeX - side * length, y + (i % 2 ? -2.5 : 2.5));
          fxCtx.stroke();
        }
        fxCtx.restore();
      }

      // Microgotas no visor/câmera cockpit em pista molhada, sem cobrir o HUD.
      if (cockpit && wet) {
        const wind = 34 + speed * 1.25;
        fxCtx.save();
        fxCtx.globalCompositeOperation = 'screen';
        for (const d of drops) {
          d.y -= wind * dt;
          d.x += ((player.vl || 0) * 0.22 + Math.sin(clock * 0.7 + d.seed) * 2.2) * dt;
          if (d.y < -18) { d.y = fxH + 8 + (d.seed % 23); d.x = (d.x + 137.5 + d.seed * 11) % fxW; }
          if (d.x < -10) d.x = fxW + 8;
          if (d.x > fxW + 10) d.x = -8;
          const trail = Math.min(15, 2 + speed * 0.11);
          fxCtx.strokeStyle = 'rgba(205,225,255,0.13)';
          fxCtx.lineWidth = Math.max(0.55, d.r * 0.55);
          fxCtx.beginPath();
          fxCtx.moveTo(d.x, d.y);
          fxCtx.lineTo(d.x - (player.vl || 0) * 0.012, d.y + trail);
          fxCtx.stroke();
          fxCtx.fillStyle = 'rgba(210,230,255,0.11)';
          fxCtx.beginPath();
          fxCtx.ellipse(d.x, d.y, d.r * 0.72, d.r * 1.18, -0.12, 0, Math.PI * 2);
          fxCtx.fill();
        }
        fxCtx.restore();
      }

      // Resposta visual sutil ao tocar zebra: brilho periférico do lado do impacto.
      if (player.kerb && speed > 30) {
        const side = (player.lat || 0) >= 0 ? 1 : -1;
        const pulse = 0.025 + 0.025 * (0.5 + 0.5 * Math.sin(clock * 34));
        const gx = side > 0 ? fxW : 0;
        const grad = fxCtx.createRadialGradient(gx, fxH * 0.58, 0, gx, fxH * 0.58, fxW * 0.34);
        grad.addColorStop(0, `rgba(255,205,135,${pulse})`);
        grad.addColorStop(1, 'rgba(255,205,135,0)');
        fxCtx.fillStyle = grad;
        fxCtx.fillRect(0, 0, fxW, fxH);
      }
    } catch (err) {
      if (!window.__apxV12FxWarned) {
        window.__apxV12FxWarned = true;
        console.warn('[Apex Rush V12] efeitos visuais desativados após falha:', err);
      }
    }
  };
  window.__APEX_RUSH_VERSION__ = 'V13';
  window.__apxV12Fx = { canvas: fxCanvas, get active() { return !!fxCtx; } };
})();

/* ================================================================
   APEX RUSH V13 — WET TRACK SPRAY & BRAKE THERMAL FX
   Camada estritamente visual. Não altera física, IA, inputs ou tempos.
   ================================================================ */
(function initApexRushV13FX() {
  if (window.__apxV13Installed) return;
  window.__apxV13Installed = true;

  // --------------------------------------------------------------
  // Freios: clona apenas os materiais dos discos para permitir brilho
  // térmico individual sem contaminar o material compartilhado global.
  const v13Racers = [player, ...ais];
  for (const racer of v13Racers) {
    const root = racer && racer.car && racer.car.group;
    if (!root || racer.__apxV13BrakeDiscs) continue;
    const discs = [];
    root.traverse(obj => {
      if (!obj || !obj.isMesh || obj.geometry !== GEO.brakeDisc || !obj.material || Array.isArray(obj.material)) return;
      obj.material = obj.material.clone();
      if (obj.material.emissive) {
        obj.material.emissive.setHex(0x000000);
        obj.material.emissiveIntensity = 0;
      }
      discs.push(obj.material);
    });
    racer.__apxV13BrakeDiscs = discs;
    racer.__apxV13VisualHeat = 0;
    racer.__apxV13LastSpeed = null;
  }

  function updateBrakeGlow(dt) {
    for (const racer of v13Racers) {
      const speed = racer === player
        ? Math.max(Math.abs(racer.vf || 0), Math.hypot(racer.vx || 0, racer.vz || 0))
        : Math.max(0, racer.v || 0);
      let heat;
      if (racer === player) {
        // Temperatura já calculada pelo jogo, apenas lida pela camada visual.
        heat = Math.max(0, Number(brakeTemp) || 0);
      } else {
        const prev = racer.__apxV13LastSpeed == null ? speed : racer.__apxV13LastSpeed;
        const decel = dt > 0 ? clamp((prev - speed) / dt, 0, 24) : 0;
        const target = clamp((decel - 1.8) / 14, 0, 1);
        const oldHeat = racer.__apxV13VisualHeat || 0;
        // Acúmulo e resfriamento somente visuais nos carros da IA.
        heat = clamp(oldHeat + (target * 340 - (12 + speed * 0.018)) * dt, 0, 900);
        racer.__apxV13VisualHeat = heat;
        racer.__apxV13LastSpeed = speed;
      }
      const glow = clamp((heat - 340) / 560, 0, 1);
      const discs = racer.__apxV13BrakeDiscs || [];
      for (const mat of discs) {
        if (!mat || !mat.emissive) continue;
        mat.emissive.setRGB(0.08 + glow * 0.92, 0.006 + glow * 0.19, 0.002 + glow * 0.018);
        mat.emissiveIntensity = glow * 1.65;
      }
    }
  }

  // --------------------------------------------------------------
  // Spray de pneus: um único InstancedMesh mantém o custo de desenho
  // baixo mesmo com todos os adversários soltando água na pista molhada.
  const sprayCanvas = document.createElement('canvas');
  sprayCanvas.width = sprayCanvas.height = 48;
  const sprayCtx = sprayCanvas.getContext('2d');
  if (sprayCtx) {
    const grad = sprayCtx.createRadialGradient(24, 24, 1, 24, 24, 23);
    grad.addColorStop(0, 'rgba(235,244,255,0.85)');
    grad.addColorStop(0.32, 'rgba(205,222,242,0.42)');
    grad.addColorStop(1, 'rgba(180,205,230,0)');
    sprayCtx.fillStyle = grad;
    sprayCtx.fillRect(0, 0, 48, 48);
  }
  const sprayTexture = new THREE.CanvasTexture(sprayCanvas);
  sprayTexture.needsUpdate = true;
  const sprayMaterial = new THREE.MeshBasicMaterial({
    map: sprayTexture,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false
  });
  const sprayLimit = isTouch ? 96 : 168;
  const sprayGeo = new THREE.PlaneGeometry(1, 1);
  const sprayMesh = new THREE.InstancedMesh(sprayGeo, sprayMaterial, sprayLimit);
  sprayMesh.name = 'ApexRushV13_TireSpray';
  sprayMesh.frustumCulled = false;
  sprayMesh.renderOrder = 4;
  sprayMesh.count = 0;
  sprayMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(sprayMesh);

  const sprayPool = Array.from({ length: sprayLimit }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    life: 0, max: 1, size: 0.2
  }));
  let sprayCursor = 0;
  const sprayDummy = new THREE.Object3D();

  function spawnTireSpray(racer, side, speed, intensity) {
    const q = sprayPool[sprayCursor];
    sprayCursor = (sprayCursor + 1) % sprayLimit;
    const h = Number(racer.h) || 0;
    const fx = Math.sin(h), fz = Math.cos(h);
    const rx = Math.cos(h), rz = -Math.sin(h);
    const x = (racer.x || 0) - fx * 2.05 + rx * side * 0.68;
    const z = (racer.z || 0) - fz * 2.05 + rz * side * 0.68;
    q.x = x;
    q.y = groundH(x, z) + 0.24 + Math.random() * 0.12;
    q.z = z;
    const wake = 1.2 + speed * 0.14;
    q.vx = -fx * wake + rx * side * (0.55 + Math.random() * 1.15) + (Math.random() - 0.5) * 0.8;
    q.vz = -fz * wake + rz * side * (0.55 + Math.random() * 1.15) + (Math.random() - 0.5) * 0.8;
    q.vy = 0.55 + Math.random() * (1.2 + intensity * 1.0);
    q.max = 0.42 + Math.random() * 0.34;
    q.life = q.max;
    q.size = 0.12 + Math.random() * 0.13 + clamp(speed / Math.max(VMAX, 1), 0, 1) * 0.12;
  }

  function clearTireSpray() {
    for (const p of sprayPool) p.life = 0;
    sprayMesh.count = 0;
    sprayMesh.visible = false;
  }

  function updateTireSpray(dt) {
    const active = state === ST.PLAYING && started && wet;
    if (!active) {
      clearTireSpray();
      for (const r of v13Racers) r.__apxV13SprayClock = 0;
      return;
    }
    const intensity = clamp(Number(rainNow()) || 0.5, 0.25, 1);
    const minSpeed = 15 + (1 - intensity) * 4;
    for (const racer of v13Racers) {
      if (!racer || racer.finished || (racer.pitT || 0) > 0) continue;
      const speed = racer === player
        ? Math.max(Math.abs(racer.vf || 0), Math.hypot(racer.vx || 0, racer.vz || 0))
        : Math.max(0, racer.v || 0);
      if (speed < minSpeed) continue;
      racer.__apxV13SprayClock = (racer.__apxV13SprayClock || 0) - dt;
      if (racer.__apxV13SprayClock <= 0) {
        const speedFactor = clamp(speed / Math.max(VMAX, 1), 0, 1);
        racer.__apxV13SprayClock = (quality ? 0.14 : 0.22) - speedFactor * (quality ? 0.045 : 0.055);
        spawnTireSpray(racer, -1, speed, intensity);
        spawnTireSpray(racer, 1, speed, intensity);
      }
    }

    let visibleCount = 0;
    for (const p of sprayPool) {
      if (p.life <= 0) continue;
      p.life = Math.max(0, p.life - dt);
      if (p.life <= 0) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 1.65 * dt;
      const drag = Math.exp(-1.25 * dt);
      p.vx *= drag;
      p.vz *= drag;
      const fade = clamp(p.life / p.max, 0, 1);
      const size = p.size * (0.42 + fade * 0.78);
      sprayDummy.position.set(p.x, p.y, p.z);
      sprayDummy.quaternion.copy(camera.quaternion);
      sprayDummy.scale.set(size * 1.45, size, 1);
      sprayDummy.updateMatrix();
      sprayMesh.setMatrixAt(visibleCount++, sprayDummy.matrix);
    }
    sprayMesh.count = visibleCount;
    sprayMesh.visible = visibleCount > 0;
    if (visibleCount) sprayMesh.instanceMatrix.needsUpdate = true;
  }

  function updateV13(dt) {
    if (state === ST.PLAYING) updateBrakeGlow(dt);
    updateTireSpray(dt);
  }

  // Encadeia o hook existente; não substitui nem altera a simulação.
  const previousExtras = _extrasFrameFn;
  _extrasFrameFn = function apxV13Frame(dt) {
    if (previousExtras) previousExtras(dt);
    updateV13(dt);
  };

  window.__APEX_RUSH_VERSION__ = 'V13';
  window.__apxV13FX = {
    get sprayParticles() { return sprayPool.reduce((n, p) => n + (p.life > 0 ? 1 : 0), 0); },
    get brakeDiscs() { return v13Racers.reduce((n, r) => n + ((r.__apxV13BrakeDiscs || []).length), 0); }
  };
  console.info('[Apex Rush V13] Spray de pneus e brilho térmico dos freios inicializados.');
})();


/* ================================================================
   APEX RUSH V14 — LIVE DRIVING DYNAMICS TELEMETRY
   Instrumentação e feedback estritamente visuais. Não escreve na
   simulação, não muda inputs, forças, aderência, freios ou IA.
   ================================================================ */
(function initApexRushV14Telemetry() {
  if (window.__apxV14Installed) return;
  window.__apxV14Installed = true;

  const style = document.createElement('style');
  style.id = 'apxV14TelemetryStyle';
  style.textContent = `
    #apxV14Panel{position:fixed;left:50%;top:clamp(72px,10vh,92px);transform:translateX(-50%);z-index:6;
      width:min(310px,calc(100vw - 20px));padding:9px 11px 8px;border:1px solid rgba(180,195,225,.16);
      border-radius:10px;background:rgba(9,12,20,.62);backdrop-filter:blur(11px) saturate(1.18);
      -webkit-backdrop-filter:blur(11px) saturate(1.18);color:#edf2ff;pointer-events:none;
      box-shadow:0 8px 24px rgba(0,0,0,.16);font:600 10px/1.25 Inter,system-ui,sans-serif;
      letter-spacing:.06em;opacity:0;visibility:hidden;transition:opacity .18s ease,visibility .18s ease}
    #apxV14Panel.live{opacity:1;visibility:visible}
    #apxV14Panel .v14Head{display:flex;align-items:center;justify-content:space-between;margin-bottom:7px;color:#aeb9d0;font-size:9px;letter-spacing:.15em}
    #apxV14Panel .v14Live{color:#7ce6c2;display:flex;align-items:center;gap:5px}
    #apxV14Panel .v14Dot{width:5px;height:5px;border-radius:50%;background:#52ddb0;box-shadow:0 0 7px #52ddb0}
    #apxV14Panel .v14Metrics{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:7px}
    #apxV14Panel .v14Metric{min-width:0;padding:5px 7px;border-radius:6px;background:rgba(255,255,255,.045)}
    #apxV14Panel .v14Value{font:800 20px/1.05 Inter,system-ui,sans-serif;letter-spacing:-.035em;font-variant-numeric:tabular-nums;white-space:nowrap}
    #apxV14Panel .v14Unit{font-size:9px;color:#9ba8bf;margin-left:3px}
    #apxV14Panel .v14Label{font-size:8px;color:#8794aa;letter-spacing:.12em;margin-top:3px}
    #apxV14Panel .v14LoadHead{display:flex;justify-content:space-between;gap:8px;color:#aab6ca;font-size:8px;letter-spacing:.1em;margin-bottom:4px}
    #apxV14Panel .v14LoadTrack{height:4px;background:rgba(255,255,255,.10);border-radius:5px;overflow:hidden}
    #apxV14Panel .v14LoadFill{height:100%;width:0%;border-radius:5px;background:#62d9e9;transition:width .09s linear,background .12s linear}
    #apxV14Panel .v14Pedals{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-top:7px}
    #apxV14Panel .v14PedalHead{display:flex;justify-content:space-between;color:#8996ac;font-size:8px;margin-bottom:3px}
    #apxV14Panel .v14PedalTrack{height:3px;border-radius:4px;background:rgba(255,255,255,.09);overflow:hidden}
    #apxV14Panel .v14PedalFill{height:100%;width:0%;border-radius:4px;transition:width .08s linear}
    #apxV14Panel .v14Temps{display:flex;justify-content:space-between;gap:8px;margin-top:7px;padding-top:6px;
      border-top:1px solid rgba(255,255,255,.08);font-size:8px;color:#8794aa;font-variant-numeric:tabular-nums}
    #apxV14Panel .v14Temps b{font-size:9px;color:#dbe3f2;font-weight:700}
    @media(max-width:600px){#apxV14Panel{top:76px;width:min(286px,calc(100vw - 16px));padding:7px 9px}
      #apxV14Panel .v14Value{font-size:18px}#apxV14Panel .v14Metric{padding:4px 6px}}
    @media(prefers-reduced-motion:reduce){#apxV14Panel,#apxV14Panel *{transition:none!important}}
  `;
  document.head.appendChild(style);

  const panel = document.createElement('div');
  panel.id = 'apxV14Panel';
  panel.setAttribute('aria-hidden', 'true');
  panel.innerHTML = `
    <div class="v14Head"><span>APEX · TELEMETRIA DINÂMICA</span><span class="v14Live"><i class="v14Dot"></i> LIVE</span></div>
    <div class="v14Metrics">
      <div class="v14Metric"><div><span class="v14Value" data-v14="lat">+0.0</span><span class="v14Unit">G</span></div><div class="v14Label">CARGA LATERAL</div></div>
      <div class="v14Metric"><div><span class="v14Value" data-v14="slip">0.0</span><span class="v14Unit">°</span></div><div class="v14Label">ÂNGULO DE DERIVA</div></div>
    </div>
    <div class="v14LoadHead"><span>CARGA DINÂMICA</span><span data-v14="state">ESTÁVEL</span></div>
    <div class="v14LoadTrack"><div class="v14LoadFill" data-v14="load"></div></div>
    <div class="v14Pedals">
      <div><div class="v14PedalHead"><span>ACELERADOR</span><b data-v14="gasText">0%</b></div><div class="v14PedalTrack"><div class="v14PedalFill" data-v14="gas" style="background:#55d99b"></div></div></div>
      <div><div class="v14PedalHead"><span>FREIO</span><b data-v14="brakeText">0%</b></div><div class="v14PedalTrack"><div class="v14PedalFill" data-v14="brake" style="background:#ff716b"></div></div></div>
    </div>
    <div class="v14Temps"><span>FREIOS <b data-v14="brakeTemp">0°C</b></span><span>PNEUS <b data-v14="tyreTemp">0°C</b></span></div>
  `;
  document.body.appendChild(panel);
  const elements=new Map(Array.from(panel.querySelectorAll("[data-v14]"),n=>[n.dataset.v14,n]));
  const el=key=>elements.get(key);

  // Vinheta lateral muito discreta: reforça a direção da carga sem cobrir o centro.
  const fx = document.createElement('canvas');
  fx.id = 'apxV14LoadFx';
  fx.setAttribute('aria-hidden', 'true');
  fx.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;';
  document.body.appendChild(fx);
  const ctx = fx.getContext('2d', { alpha: true });
  let w = 1, h = 1, dpr = 1;
  function resize() {
    w = Math.max(1, window.innerWidth || 1);
    h = Math.max(1, window.innerHeight || 1);
    dpr = Math.min(window.devicePixelRatio || 1, quality ? 1.2 : 1);
    fx.width = Math.round(w * dpr);
    fx.height = Math.round(h * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize, { passive: true });
  resize();

  let filteredLoad = 0;fx.style.display="none";
  function updateV14(dt) {
    const active = state === ST.PLAYING && started && !document.hidden;
    if (!active) {
      panel.classList.remove('live');
      if(fx.style.display!=='none'){fx.style.display='none';if(ctx)ctx.clearRect(0,0,w,h);}
      visualBudget.loadFx=false;visualCadence.due('loadFx',0,33,false);visualCadence.due('dynamicTelemetry',0,100,false);
      filteredLoad = 0;
      return;
    }
    const showData=!document.body.classList.contains('apxV16Off-data');
    panel.classList.toggle('live',showData);

    const vf = Number(player.vf) || 0;
    const vl = Number(player.vl) || 0;
    const yawRate = Number(player.yawR) || 0;
    // Mesma relação cinemática já usada pela suspensão visual do jogo.
    const lateralG = clamp(yawRate * vf / 9.81, -2.4, 2.4);
    const slipDeg = Math.atan2(Math.abs(vl), Math.max(Math.abs(vf), 4)) * 180 / Math.PI;
    const rawLoad = clamp(Math.max(Math.abs(lateralG) / 2.4, slipDeg / 18), 0, 1);
    const blend = 1 - Math.exp(-Math.max(0, dt) * 7.5);
    filteredLoad += (rawLoad - filteredLoad) * blend;

    const gasRaw = Number(player._throttleFiltered);
    const brakeRaw = Number(player._brakeFiltered);
    const gas = clamp(Number.isFinite(gasRaw) ? gasRaw : (Number(inputGas) || 0), 0, 1);
    const brake = clamp(Number.isFinite(brakeRaw) ? brakeRaw : (Number(inputBrake) || 0), 0, 1);
    const loadPct = Math.round(filteredLoad * 100);
    const status = player.kerb ? 'ZEBRA' : filteredLoad > 0.82 ? 'CARGA ALTA' : slipDeg > 9 ? 'DERIVA' : filteredLoad > 0.55 ? 'ATENÇÃO' : 'ESTÁVEL';
    const loadColor = filteredLoad > 0.82 ? '#ff716b' : filteredLoad > 0.55 ? '#ffd166' : '#62d9e9';
    if(visualCadence.due('dynamicTelemetry',performance.now(),100,showData)){
    el('lat').textContent = `${lateralG >= 0 ? '+' : ''}${lateralG.toFixed(1)}`;
    el('slip').textContent = slipDeg.toFixed(1);
    el('state').textContent = status;
    el('state').style.color = loadColor;
    el('load').style.width = `${loadPct}%`;
    el('load').style.background = loadColor;
    el('gas').style.width = `${Math.round(gas * 100)}%`;
    el('brake').style.width = `${Math.round(brake * 100)}%`;
    el('gasText').textContent = `${Math.round(gas * 100)}%`;
    el('brakeText').textContent = `${Math.round(brake * 100)}%`;
    const bt = Math.max(0, Number(brakeTemp) || 0);
    const tyres = Array.isArray(tireTemp4) ? tireTemp4.filter(Number.isFinite) : [];
    const tyreAvg = tyres.length ? tyres.reduce((sum, x) => sum + x, 0) / tyres.length : (Number(player.tyreTemp) || 0) * 100;
    el('brakeTemp').textContent = `${Math.round(bt)}°C`;
    el('tyreTemp').textContent = `${Math.round(Math.max(0, tyreAvg))}°C`;
    }

    // Feedback de carga nas bordas, com intensidade limitada e sem blur pesado.
    const speed=Math.hypot(Number(player.vx)||0,Number(player.vz)||0);
    const effect=!!ctx&&decorativeFxAllowed()&&((speed>18&&filteredLoad>.28)||(brake>.72&&speed>25));
    visualBudget.loadFx=effect;
    if(!effect){if(fx.style.display!=='none'){fx.style.display='none';if(ctx)ctx.clearRect(0,0,w,h);}visualCadence.due('loadFx',0,33,false);return;}
    fx.style.display='block';
    if(ctx&&visualCadence.due('loadFx',performance.now(),33)){
      ctx.clearRect(0,0,w,h);
      if (speed > 18 && filteredLoad > 0.28) {
        const side = lateralG >= 0 ? 1 : -1;
        const x = side > 0 ? w : 0;
        const alpha = Math.min(0.075, (filteredLoad - 0.25) * 0.095);
        const radius = Math.max(150, w * 0.34);
        const grad = ctx.createRadialGradient(x, h * 0.52, 0, x, h * 0.52, radius);
        grad.addColorStop(0, `rgba(255,190,105,${alpha})`);
        grad.addColorStop(1, 'rgba(255,190,105,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }
      if (brake > 0.72 && speed > 25) {
        const alpha = Math.min(0.035, (brake - 0.65) * 0.08);
        const grad = ctx.createLinearGradient(0, h, 0, h * 0.72);
        grad.addColorStop(0, `rgba(255,75,70,${alpha})`);
        grad.addColorStop(1, 'rgba(255,75,70,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, h * 0.72, w, h * 0.28);
      }
    }
  }

  const previousExtras = _extrasFrameFn;
  _extrasFrameFn = function apxV14Frame(dt) {
    try { if (previousExtras) previousExtras(dt); }
    finally {
      try { updateV14(dt); }
      catch (err) {
        if (!window.__apxV14Warned) {
          window.__apxV14Warned = true;
          console.warn('[Apex Rush V14] telemetria visual desativada após falha:', err);
          panel.classList.remove('live');
        }
      }
    }
  };

  window.__APEX_RUSH_VERSION__ = 'V14';
  window.__apxV14Telemetry = {
    get active() { return panel.classList.contains('live'); },
    get load() { return filteredLoad; },
    get canvas() { return fx; }
  };
  console.info('[Apex Rush V14] Telemetria dinâmica e feedback visual inicializados.');
})();



/* ================================================================
   APEX RUSH V15 — FOCUS HUD + PROGRESSIVE VISUAL BRAKE RESPONSE
   Apenas organização visual e suavização dos movimentos da carroceria.
   Nenhuma força, input, desaceleração, aderência ou IA é modificada.
   ================================================================ */
(function initApexRushV15() {
  if (window.__apxV15Installed) return;
  window.__apxV15Installed = true;
  const hud = document.getElementById('hud');
  if (hud && !document.getElementById('apxV15DetailsBtn')) {
    const btn = document.createElement('button');
    btn.id = 'apxV15DetailsBtn';
    btn.type = 'button';
    btn.textContent = 'DADOS';
    btn.setAttribute('aria-label', 'Mostrar ou ocultar painéis de dados');
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const enabled = document.body.classList.toggle('apxV15Details');
      btn.setAttribute('aria-pressed', String(enabled));
      btn.textContent = enabled ? 'MENOS' : 'DADOS';
    });
    hud.appendChild(btn);
  }
  // A versão sempre inicia no modo limpo, sem depender de preferências antigas.
  document.body.classList.remove('apxV15Details');
  window.__APEX_RUSH_VERSION__ = 'V15';
  window.__apxV15HUD = {
    get detailsOpen() { return document.body.classList.contains('apxV15Details'); },
    toggle() {
      const enabled = document.body.classList.toggle('apxV15Details');
      const btn = document.getElementById('apxV15DetailsBtn');
      if (btn) { btn.setAttribute('aria-pressed', String(enabled)); btn.textContent = enabled ? 'MENOS' : 'DADOS'; }
      return enabled;
    }
  };
  console.info('[Apex Rush V15] HUD Focus e resposta visual progressiva inicializados.');
})();



/* ================================================================
   APEX RUSH V16 — CAMERA-SPECIFIC HUD + WHEEL VISIBILITY GUARD
   Preferências independentes por câmera; nenhuma alteração à simulação.
   ================================================================ */
(function initApexRushV16() {
  if (window.__apxV16Installed) return;
  window.__apxV16Installed = true;

  const STORE = 'apex_hud_v611_preferences';
  const modes = ['PERSEGUIÇÃO', 'T-CAM', 'COCKPIT'];
  const items = [
    ['timing', 'Barra de corrida', 'Posição, volta, tempo e delta'],
    ['tower', 'Classificação', 'Torre de posições'],
    ['map', 'Minimapa', 'Traçado e posição na pista'],
    ['dash', 'Painel inferior', 'Marcha, velocidade, ERS e pneus'],
    ['radio', 'Rádio da equipe', 'Mensagens do engenheiro'],
    ['data', 'Dados avançados', 'Temperaturas e telemetria detalhada'],
    ['delta', 'Indicadores de pista', 'Delta e avisos de curva'],
    ['help', 'Atalhos de teclado', 'Lembretes dos comandos']
  ];
  const defaults = [
    { timing:true, tower:true, map:true, dash:true, radio:true, data:false, delta:true, help:false },
    { timing:true, tower:true, map:true, dash:true, radio:true, data:false, delta:true, help:false },
    // Cockpit equilibrado: a tela física do volante já mostra velocidade/marcha/ERS;
    // evitamos duplicar o dashboard HTML e mantemos tabela, mapa e rádio.
    { timing:true, tower:true, map:true, dash:false, radio:true, data:false, delta:false, help:false }
  ];
  const cockpitPresets = {
    immersive: { timing:false, tower:false, map:false, dash:false, radio:false, data:false, delta:false, help:false },
    balanced:  { timing:true, tower:true, map:true, dash:false, radio:true, data:false, delta:false, help:false },
    competitive:{ timing:true, tower:true, map:true, dash:true, radio:true, data:true, delta:true, help:false }
  };
  const presetNames = { immersive:'IMERSIVO', balanced:'EQUILIBRADO', competitive:'COMPETITIVO' };
  const cloneDefaults = () => defaults.map(v => ({ ...v }));
  let prefs = cloneDefaults();
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (Array.isArray(saved)) prefs = defaults.map((base, i) => ({ ...base, ...(saved[i] || {}) }));
  } catch (err) { console.warn('[Apex Rush V16] Preferências de HUD não puderam ser lidas:', err); }
  let selectedTab = Number.isInteger(camMode) ? clamp(camMode, 0, 2) : 2;
  let lastCamera = -1;

  const hud = document.getElementById('hud');
  if (!hud) return;
  const openBtn = document.createElement('button');
  openBtn.id = 'apxV16HudBtn'; openBtn.type = 'button'; openBtn.textContent = 'HUD';
  openBtn.title = 'Configurar elementos da HUD por câmera';
  openBtn.setAttribute('aria-haspopup', 'dialog'); openBtn.setAttribute('aria-expanded', 'false');
  hud.insertBefore(openBtn, document.getElementById('btnPause'));

  const panel = document.createElement('section');
  panel.id = 'apxV16HudPanel'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Configurações da HUD por câmera');
  panel.innerHTML = `
    <div class="v16Head"><div class="v16Title">HUD · PERSONALIZAÇÃO</div><button type="button" class="v16Close" data-v16-close aria-label="Fechar">×</button></div>
    <div class="v16Tabs">${modes.map((m, i) => `<button type="button" class="v16Tab" data-v16-cam="${i}">${m}</button>`).join('')}</div>
    <p class="v16Hint">Ative ou recolha cada elemento separadamente para esta câmera. As outras câmeras mantêm suas próprias preferências.</p>
    <div class="v16PresetBlock"><div class="v16PresetLabel">PRESETS DO COCKPIT</div><div class="v16PresetButtons"><button type="button" data-v16-preset="immersive">Imersivo</button><button type="button" data-v16-preset="balanced">Equilibrado</button><button type="button" data-v16-preset="competitive">Competitivo</button></div></div>
    <div class="v16Rows"></div>
    <div class="v16Foot"><span>Preferências salvas neste navegador</span><button type="button" class="v16Reset" data-v16-reset>RESTAURAR PADRÃO</button></div>`;
  document.body.appendChild(panel);

  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(prefs)); } catch (err) { console.warn('[Apex Rush V16] Não foi possível salvar HUD:', err); } };
  const currentCamera = () => clamp(Number.isInteger(camMode) ? camMode : 2, 0, 2);
  function applyCameraPrefs() {
    const camera = currentCamera();
    if (camera !== lastCamera) { lastCamera = camera; selectedTab = camera; renderPanel(); }
    document.body.classList.toggle('apxV16Off-timing', !prefs[camera].timing);
    document.body.classList.toggle('apxV16Off-tower', !prefs[camera].tower);
    document.body.classList.toggle('apxV16Off-map', !prefs[camera].map);
    document.body.classList.toggle('apxV16Off-dash', !prefs[camera].dash);
    document.body.classList.toggle('apxV16Off-radio', !prefs[camera].radio);
    document.body.classList.toggle('apxV16Off-data', !prefs[camera].data);
    document.body.classList.toggle('apxV16Off-delta', !prefs[camera].delta);
    document.body.classList.toggle('apxV16Off-help', !prefs[camera].help);
  }
  function renderPanel() {
    panel.querySelectorAll('[data-v16-cam]').forEach(tab => {
      const on = Number(tab.dataset.v16Cam) === selectedTab;
      tab.classList.toggle('active', on); tab.setAttribute('aria-pressed', String(on));
    });
    panel.querySelectorAll('[data-v16-preset]').forEach(button => {
      const name = button.dataset.v16Preset;
      const preset = cockpitPresets[name];
      const active = !!preset && Object.keys(preset).every(key => prefs[2][key] === preset[key]);
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    const rows = panel.querySelector('.v16Rows');
    rows.innerHTML = items.map(([key, title, description]) => {
      const on = !!prefs[selectedTab][key];
      return `<button type="button" class="v16Row" data-v16-toggle="${key}" aria-pressed="${on}">
        <span>${title}<small>${description}</small></span><i class="v16Switch" aria-hidden="true"></i></button>`;
    }).join('');
  }
  function setPanel(open) {
    panel.classList.toggle('open', open);
    openBtn.setAttribute('aria-expanded', String(open));
    if (open) { selectedTab = currentCamera(); renderPanel(); }
  }
  openBtn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); setPanel(!panel.classList.contains('open')); });
  panel.addEventListener('click', e => {
    const presetButton = e.target.closest('[data-v16-preset]');
    if (presetButton) {
      const preset = cockpitPresets[presetButton.dataset.v16Preset];
      if (preset) {
        prefs[2] = { ...preset }; selectedTab = 2; save(); renderPanel(); applyCameraPrefs();
      }
      return;
    }
    const tab = e.target.closest('[data-v16-cam]');
    if (tab) { selectedTab = clamp(Number(tab.dataset.v16Cam) || 0, 0, 2); renderPanel(); return; }
    const toggle = e.target.closest('[data-v16-toggle]');
    if (toggle) {
      const key = toggle.dataset.v16Toggle;
      if (Object.prototype.hasOwnProperty.call(prefs[selectedTab], key)) {
        prefs[selectedTab][key] = !prefs[selectedTab][key]; save(); renderPanel(); applyCameraPrefs();
      }
      return;
    }
    if (e.target.closest('[data-v16-reset]')) { prefs[selectedTab] = { ...defaults[selectedTab] }; save(); renderPanel(); applyCameraPrefs(); return; }
    if (e.target.closest('[data-v16-close]')) setPanel(false);
  });
  document.addEventListener('pointerdown', e => {
    if (!panel.classList.contains('open')) return;
    if (!panel.contains(e.target) && e.target !== openBtn) setPanel(false);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel.classList.contains('open')) setPanel(false); });

  // Reforça bounds de roda a cada troca de carro/modelo; evita que o Three.js descarte
  // temporariamente pneus com bounding spheres antigas após rotação e deformação visual.
  function stabilizeWheels(car) {
    if (!car || !car.glbModel) return;
    const rig = getV10Rig(car);
    if (!rig || !rig.wheels) return;
    for (const wheel of rig.wheels) {
      if (!wheel.node) continue;
      wheel.node.frustumCulled = false;
      wheel.node.traverse(obj => {
        if (!obj.isMesh) return;
        obj.frustumCulled = false;
        if (obj.geometry && !obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
      });
    }
  }
  const stabilizeAll = () => {
    try {
      if (typeof player !== 'undefined' && player && player.car) stabilizeWheels(player.car);
      if (typeof ais !== 'undefined' && Array.isArray(ais)) ais.forEach(a => a && stabilizeWheels(a.car));
    } catch (err) { /* somente uma proteção visual; não interfere no loop principal */ }
  };
  const syncTimer = maintenance.every(() => {
    applyCameraPrefs();
    if (typeof state !== 'undefined' && (state === ST.PLAYING || state === ST.PAUSED)) stabilizeAll();
  }, 650);
  applyCameraPrefs();
  stabilizeAll();

  window.__APEX_RUSH_VERSION__ = 'V17';
  window.__apxV16HUD = {
    get camera() { return currentCamera(); },
    get preferences() { return prefs.map(v => ({ ...v })); },
    open: () => setPanel(true),
    close: () => setPanel(false),
    reset(camera = currentCamera()) { prefs[clamp(camera, 0, 2)] = { ...defaults[clamp(camera, 0, 2)] }; save(); renderPanel(); applyCameraPrefs(); },
    destroy() { maintenance.cancel(syncTimer); panel.remove(); openBtn.remove(); }
  };
  console.info('[Apex Rush V17] HUD por câmera e preservação dos materiais das rodas ativados.');
})();

/* ================================================================
   APEX RUSH V17 — WHEEL MATERIAL INTEGRITY + CAMERA HUD POLISH
   Preserva grupos de materiais dos pneus e reforça a visibilidade dos pivôs.
   Nenhuma lógica de simulação, força, aderência ou IA é modificada.
   ================================================================ */
(function initApexRushV17() {
  if (window.__apxV17Installed) return;
  window.__apxV17Installed = true;

  // Correção defensiva: GLBs com malhas e materiais multi-grupo podem perder
  // o material de borracha quando os triângulos são particionados por roda.
  // O particionamento V17 reconstrói os grupos; este guarda mantém os pivôs
  // e seus meshes fora do frustum, sem escalar o conjunto inteiro.
  function stabilizeWheelRender(car) {
    if (!car || !car.glbModel || typeof getV10Rig !== 'function') return;
    const rig = getV10Rig(car);
    if (!rig || !Array.isArray(rig.wheels)) return;
    for (const wheel of rig.wheels) {
      const node = wheel && wheel.node;
      if (!node) continue;
      node.frustumCulled = false;
      node.traverse(obj => {
        if (!obj || !obj.isMesh) return;
        obj.frustumCulled = false;
        if (obj.geometry && (!obj.geometry.boundingSphere || !Number.isFinite(obj.geometry.boundingSphere.radius))) {
          obj.geometry.computeBoundingSphere();
        }
        // Confere que os segmentos criados no V17 continuam com grupos válidos.
        if (obj.userData && obj.userData.v17MaterialGroupsPreserved && obj.geometry) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          const groups = obj.geometry.groups || [];
          if (groups.length && groups.some(g => g.materialIndex >= mats.length)) {
            obj.geometry.groups.forEach(g => { g.materialIndex = Math.max(0, Math.min(mats.length - 1, g.materialIndex)); });
          }
        }
      });
    }
  }

  const maintain = () => {
    try {
      if (typeof player !== 'undefined' && player && player.car) stabilizeWheelRender(player.car);
      if (typeof ais !== 'undefined' && Array.isArray(ais)) ais.forEach(a => a && stabilizeWheelRender(a.car));
    } catch (err) { console.warn('[Apex Rush V17] Guarda visual das rodas:', err); }
  };

  // A V16 já fazia esta verificação a cada 650 ms. V17 faz um passe após
  // carregamentos/trocas de carro e mantém a checagem leve a cada 900 ms.
  maintain();
  const timer = maintenance.every(() => {
    if (typeof state !== 'undefined' && (state === ST.PLAYING || state === ST.PAUSED)) maintain();
  }, 900);

  const hudPanel = document.getElementById('apxV16HudPanel');
  if (hudPanel) {
    const hint = hudPanel.querySelector('.v16Hint');
    if (hint) hint.textContent = 'Preferências exclusivas desta câmera. Alterne os itens e troque de câmera para personalizar cada enquadramento.';
    hudPanel.style.maxHeight = 'min(76vh, 620px)';
    hudPanel.style.overflowY = 'auto';
    hudPanel.style.overscrollBehavior = 'contain';
  }

  window.__APEX_RUSH_VERSION__ = 'V17';
  window.__apxV17 = {
    checkWheels: maintain,
    get installed() { return true; },
    destroy() { maintenance.cancel(timer); }
  };
  console.info('[Apex Rush V17] Integridade dos materiais de pneu e guarda visual ativos.');
})();


/* ================================================================
   APEX RUSH V18 — DRIVER DISPLAY / STEERING-WHEEL HUD REWORK
   Reorganiza a tela do volante, ajusta o aspecto ao LCD físico,
   mantém coordenadas de interação sincronizadas e ativa o fallback procedural.
   Sem alterações à física, IA, tempos de corrida ou força de frenagem.
   ================================================================ */
window.__APEX_RUSH_VERSION__ = 'V18';
window.__apxV18WheelDisplay = {
  get canvasHeight() { return 614; },
  get buttons() { return WHEEL_BTNS.map(([name, x, y]) => ({ name, x, y })); },
  redraw() { if (player && player.car && player.car.screenCtx) drawApexScreen(player.car,true); }
};
console.info('[Apex Rush V18] Driver Display do volante redesenhado e sincronizado com as zonas de toque.');

/* ================================================================
   APEX RUSH V20 — STABILITY MONITOR & DIAGNOSTIC TOOLING
   Telemetria de FPS, contadores WebGL, saúde dos modelos e do áudio.
   Não modifica entradas, forças, aderência, IA ou relógio de simulação.
   Atalho: F10. Também disponível em Configurações.
   ================================================================ */
(function initApexRushV20Diagnostics() {
  const errors = [];
  const frameTimes = new Float32Array(180);
  let frameCursor = 0, frameCount = 0, lastUiAt = 0, diagOpen = false;
  let lastFrameMs = 0, avgFrameMs = 16.7, worstFrameMs = 0;
  const safeText = value => String(value == null ? '—' : value);
  const pushError = (kind, message) => {
    const item = { time: new Date().toLocaleTimeString(), kind, message: safeText(message).slice(0, 220) };
    errors.push(item);
    if (errors.length > 8) errors.shift();
  };
  window.addEventListener('error', event => {
    const where = event.filename ? ' · ' + event.filename.split('/').pop() + (event.lineno ? ':' + event.lineno : '') : '';
    pushError('JS', (event.message || 'Erro JavaScript') + where);
  });
  window.addEventListener('unhandledrejection', event => {
    const reason = event.reason;
    pushError('PROMISE', reason && (reason.message || String(reason)) || 'Promise rejeitada');
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    pushError('WEBGL', 'Contexto gráfico perdido; aguardando restauração do navegador.');
  }, false);
  canvas.addEventListener('webglcontextrestored', () => pushError('WEBGL', 'Contexto gráfico restaurado pelo navegador.'), false);

  const style = document.createElement('style');
  style.textContent = `
    #apxV20Diag{position:fixed;z-index:10020;top:14px;right:14px;width:min(390px,calc(100vw - 28px));max-height:min(82vh,760px);overflow:auto;
      display:none;padding:14px;border:1px solid rgba(145,132,217,.48);border-radius:12px;color:#eef0f7;
      background:rgba(10,13,22,.94);box-shadow:0 14px 42px rgba(0,0,0,.42);backdrop-filter:none;
      -webkit-backdrop-filter:none;font:12px/1.4 Inter,system-ui,sans-serif;pointer-events:auto;}
    #apxV20Diag.open{display:block}
    #apxV20Diag .v20d-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}
    #apxV20Diag .v20d-title{font-size:12px;font-weight:900;letter-spacing:.13em;color:#d2cefd}
    #apxV20Diag .v20d-actions{display:flex;gap:6px}
    #apxV20Diag button{border:1px solid #42495c;border-radius:6px;padding:5px 8px;background:#1a2030;color:#e8eafa;font:700 10px system-ui,sans-serif;cursor:pointer}
    #apxV20Diag button:hover{border-color:#9184d9}
    #apxV20Diag .v20d-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
    #apxV20Diag .v20d-card{min-width:0;padding:9px;border:1px solid rgba(255,255,255,.08);border-radius:8px;background:rgba(255,255,255,.035)}
    #apxV20Diag .v20d-label{font-size:9px;letter-spacing:.1em;color:#8994aa;text-transform:uppercase}
    #apxV20Diag .v20d-value{margin-top:3px;font-size:19px;font-weight:850;font-variant-numeric:tabular-nums;white-space:nowrap}
    #apxV20Diag .v20d-sub{font-size:10px;color:#aab3c5}
    #apxV20Diag .v20d-section{margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,.09)}
    #apxV20Diag .v20d-section h4{margin:0 0 7px;font-size:9px;letter-spacing:.12em;color:#aeb8cb}
    #apxV20Diag .v20d-row{display:flex;justify-content:space-between;gap:10px;padding:3px 0;color:#aeb8cb}
    #apxV20Diag .v20d-row b{color:#eff1fa;text-align:right;overflow-wrap:anywhere;font-weight:700}
    #apxV20Diag .v20d-errors{max-height:100px;overflow:auto;color:#e8b6aa;font-size:10px;white-space:pre-wrap;overflow-wrap:anywhere}
    #apxV20Diag .v20d-ok{color:#6be2a5!important}#apxV20Diag .v20d-warn{color:#ffd17d!important}
    @media(max-width:560px){#apxV20Diag{top:8px;right:8px;width:calc(100vw - 16px);max-height:76vh;padding:10px}}
  `;
  document.head.appendChild(style);
  const panel = document.createElement('section');
  panel.id = 'apxV20Diag';
  panel.setAttribute('aria-label', 'Monitor técnico Apex Rush');
  panel.innerHTML = `
    <div class="v20d-head"><div class="v20d-title">APEX RUSH · V12.12</div><div class="v20d-actions"><button type="button" data-v20="copy">COPIAR</button><button type="button" data-v20="close">FECHAR</button></div></div>
    <div class="v20d-grid">
      <div class="v20d-card"><div class="v20d-label">FPS médio</div><div class="v20d-value" data-v20="fps">—</div><div class="v20d-sub" data-v20="low">5% low aprox. —</div></div>
      <div class="v20d-card"><div class="v20d-label">Frame time</div><div class="v20d-value" data-v20="frame">—</div><div class="v20d-sub" data-v20="avg">média —</div></div>
      <div class="v20d-card"><div class="v20d-label">Draw calls</div><div class="v20d-value" data-v20="calls">—</div><div class="v20d-sub" data-v20="triangles">triângulos —</div></div>
      <div class="v20d-card"><div class="v20d-label">Escala de render</div><div class="v20d-value" data-v20="scale">—</div><div class="v20d-sub" data-v20="resolution">resolução —</div></div>
    </div>
    <div class="v20d-section"><h4>TESTE GRÁFICO A/B (resolução fixa)</h4>
      <div class="v20d-actions" style="flex-wrap:wrap"><button type="button" data-profile="base">REFERÊNCIA</button><button type="button" data-profile="shadow">SEM SOMBRAS</button><button type="button" data-profile="road">ASFALTO LEVE</button><button type="button" data-profile="both">AMBOS</button><button type="button" data-profile="integrated">GPU INTEGRADA</button><button type="button" data-profile="auto">AUTO</button></div>
      <div class="v20d-sub" data-v20="profile">—</div><div class="v20d-sub">Feche F10, percorra o mesmo trecho por 60 s e copie o relatório. Trocar perfil reinicia as amostras; primeiros 3 s descartados.</div>
    </div>
    <div class="v20d-section"><h4>RETROVISORES F26</h4>
      <div class="v20d-actions" style="flex-wrap:wrap"><button type="button" data-mirror="auto">AUTO</button><button type="button" data-mirror="off">DESLIGADOS</button><button type="button" data-mirror="on">LIGADOS</button></div>
      <div class="v20d-sub" data-v20="mirrors">—</div><div class="v20d-sub">Somente cockpit em corrida. Auto protege GPUs integradas; ligado manualmente pode aumentar o frame time. Trocar modo reinicia a amostragem.</div>
    </div>
    <div class="v20d-section"><h4>RECURSOS</h4>
      <div class="v20d-row"><span>Gráficos / sombras</span><b data-v20="quality">—</b></div>
      <div class="v20d-row"><span>Geometrias / texturas</span><b data-v20="memory">—</b></div>
      <div class="v20d-row"><span>Carros / modelos</span><b data-v20="models">—</b></div>
      <div class="v20d-row"><span>Áudio</span><b data-v20="audio">—</b></div>
      <div class="v20d-row"><span>WebGL</span><b data-v20="webgl">—</b></div>
    </div>
    <div class="v20d-section"><h4>ERROS RECENTES</h4><div class="v20d-errors" data-v20="errors">Nenhum erro registrado nesta sessão.</div></div>
    <div class="v20d-sub" style="margin-top:8px">F10 abre/fecha este painel. Os dados ajudam a diagnosticar quedas de FPS, falhas de modelos e áudio.</div>
  `;
  document.body.appendChild(panel);
  const el = key => panel.querySelector(`[data-v20="${key}"]`);
  const set = (key, value, cls) => {
    const node = el(key); if (!node) return;
    node.textContent = safeText(value);
    node.classList.remove('v20d-ok', 'v20d-warn');
    if (cls) node.classList.add(cls);
  };
  function modelSummary() {
    const d = window.__APEX_MODEL_DIAG || {};
    const current = safeText(d.selected || CAR_MODEL).toUpperCase();
    const base = safeText(d.base || (window.__carsReady ? 'procedural-ready' : 'loading'));
    const selectedReady = CAR_MODEL === 'f26' ? d.f26 === 'ready' : CAR_MODEL === 'f1' ? d.f1 === 'ready' : CAR_MODEL === 'mclaren' ? d.mclaren === 'ready' : true;
    const fallback = !selectedReady && CAR_MODEL !== 'apex';
    return `${current} · base ${base}${fallback ? ' · fallback/procedural' : ''}`;
  }
  function makeReport() {
    const sorted = Array.from(frameTimes.slice(0, frameCount)).filter(v => v > 0).sort((a,b) => a-b);
    const mean = sorted.length ? sorted.reduce((a,b) => a+b, 0) / sorted.length : 0;
    const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;
    const gl = renderer.getContext();
    const data = {
      version: 'V12.12 Engineering Garage Alpha',
      qualifying:{active:QUALI.active,phase:QUALI.phase,round:QUALI.session,timeLeft:QUALI.timeLeft,breakLeft:QUALI.breakLeft,eliminated:[...QUALI.eliminated],validTimes:{...QUALI.sess},playerLap:QUALI.active?QUALI.laps.get(player.name):null},
      setup:{tyreTuning:{...tyreSetupCache,measured:player.tyreSetupMeasured??null},...SETUP,bb:brakeBias,aeroAt216:aeroAtSpeed(SETUP,60),brakePressure:brakePressureFactor(SETUP),engineBrake:engineBrakeFactor(SETUP),differential:player.differentialMeasured??differentialFactors(SETUP,0,0,0,0,0),suspension:player.suspensionMeasured??suspensionFactors(suspensionCalibration(SETUP),0,0,0)},
      multiplayer:{phase:apxNet.phase,connected:apxNet.connected,players:apxNet.players.length,sent:apxNet.sent,received:apxNet.received,...apxNet.clock.report()},
      capturedAt: new Date().toISOString(),
      state: state, camera: camMode, car: CAR_MODEL,
      fpsAverage: mean ? +(1000 / mean).toFixed(1) : null,
      fpsLowApprox: p95 ? +(1000 / p95).toFixed(1) : null,
      frameMsCurrent: +lastFrameMs.toFixed(2), frameMsAverage: +avgFrameMs.toFixed(2),
      frameP99Ms: sorted.length?+sorted[Math.min(sorted.length-1,Math.floor(sorted.length*.99))].toFixed(2):null,
      frameOver25ms: sorted.filter(v=>v>25).length, frameOver50ms:sorted.filter(v=>v>50).length, sampleCount:sorted.length,
      cpuMs:Object.fromEntries(Object.entries(v612CPU).map(([k,v])=>[k,+v.toFixed(2)])), autoEffectsTier:v612Tier, dynamicResolution:false, performanceProfile: {...performanceProfile.settings(perfAuto,v612Tier), samplingReady:performanceProfile.ready(performance.now())},
      render: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
        pixelRatio: +renderer.getPixelRatio().toFixed(2), scale: +perfScale.toFixed(2), shadows: !!renderer.shadowMap.enabled,
        buffer: (() => { const v = new THREE.Vector2(); renderer.getDrawingBufferSize(v); return [v.x, v.y]; })() },
      surfaceMaterial:surfaceMaps?"PBR-CC0":"procedural-fallback", periodicTasks: maintenance.size, simulation:{outerHz:60,physicsHz:120,ticks:simClock.ticks,droppedSeconds:+simClock.droppedSeconds.toFixed(3)}, weather:{rain:weather.rain,water:weather.water,forecast:weather.forecast()}, distanceLOD:{batches:distanceBatches?.length||0,sourceTriangles:distanceBatches?.sourceTriangles||0,triangles:distanceBatches?.triangles||0,farTriangles:distanceBatches?.farTriangles??null,farActive:ais.filter(a=>a.car._distanceActive&&a.car._distanceModel?.userData.farLOD).length,active:ais.filter(a=>a.car._distanceActive).length},
      terrainLOD:terrainLOD.report(),
      visualBudget:{...visualBudget,updates:visualCadence.report(),postTargetsAllocated:!!post.rtS},
      structuralDamage:{...damageState(player),activeFragments:v610Fragments().length},resourceLifecycle:{...ownedResources.report(),...ownedResources.diagnostics()},sessionLifecycle:sessionLifecycle.report(),rearMirrors:rearMirrors.report(),cockpitBudget:{...cockpitBudget,lcd:lcdCache.report(),materials:wheelRigObj?.materials.report()||null,arms:wheelRigObj?.arms.report()||null,screenSize:wheelRigObj?[wheelRigObj.ctx.canvas.width,wheelRigObj.ctx.canvas.height]:null},benchmark: benchmark.report(),gpuTiming:gpuTimer.report(),environment:{...environmentReport},venue:{...venueReport},crewMotion:{...crewMotionReport},pitService:{...pitServiceVisual.report},
      circuit:{name:TRACKS[TRACK_IDX].n,sector:Math.floor(mod(player.s,L)/(L/3))+1,inPit:!!player.inLim,terrainTiles:scene.children.filter(o=>o.name==='TrackTerrainTile').length,ribbonBatches:scene.userData.ribbonBatches||null},
      racecraft: {drivers:ais.map(a=>({name:a.name,mode:a.racecraft?.mode,target:racers[a.racecraft?.target]?.name??null,passes:a.racecraft?.passes,completed:a.racecraft?.completed,defenses:a.racecraft?.defenses,aborts:a.racecraft?.aborts,cap:Number.isFinite(a.racecraft?.limit)?+a.racecraft.limit.toFixed(1):null}))},
      drivingDynamics: { ...player.drivingLoad, steering:player.steer, yawRate:player.yawR, brakeRequested:player.brakeDemandMeasured??0, brakeApplied:player.brakeActualMeasured??0 },
      tyreContact: { compound:TYRE[player.comp].n,temperaturesC:tireTemp4.slice(),coldPressurePsi:tyreSetupCache.pressures.slice(),wear:tireWear4.slice(),pressure:player._v610Damage?.pressure||[1,1,1,1],front:player.gripFrontMeasured,rear:player.gripRearMeasured,offroad:player.offroad,wheelClearanceBeforeCorrection:player.car.wheelSuspension.map(w=>w.contactGap??null),wheelCorrection:player.car.wheelSuspension.map(w=>w.contactCorrection??null) },
      modelAssets: window.__APEX_MODEL_DIAG || null,
      carsReady: !!window.__carsReady, crewReady: !!window.__crewReady,
      audio: { context: audio.ctx ? audio.ctx.state : 'not-started', samples: audio.sampleState || 'unknown', effects: audio.effects?.report()||null, muted: !!audio.muted },
      webgl: { contextLost: gl.isContextLost(), maxTextureSize: renderer.capabilities.maxTextureSize,renderer: (()=>{try{const e=gl.getExtension("WEBGL_debug_renderer_info");return e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):null;}catch{return null;}})() },
      errors: errors.slice(-8)
    };
    return JSON.stringify(data, null, 2);
  }
  async function copyReport() {
    const report = makeReport();
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(report);
      else throw new Error('Clipboard API indisponível');
      set('errors', 'Relatório copiado.');
    } catch (_) {
      const ta = document.createElement('textarea'); ta.value = report; ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta); ta.select();
      let copied = false; try { copied = document.execCommand('copy'); } catch (e) {}
      ta.remove(); set('errors', copied ? 'Relatório copiado.' : report.slice(0, 900));
    }
  }
  function toggleV20Diagnostics(force) {
    diagOpen = typeof force === 'boolean' ? force : !diagOpen;
    panel.classList.toggle('open', diagOpen);
    panel.setAttribute('aria-hidden', diagOpen ? 'false' : 'true');
    if (diagOpen) { lastUiAt = 0; updateV20Diagnostics(performance.now(), 0); }
  }
  window.addEventListener('keydown', event => {
    if (event.code !== 'F10' || event.repeat) return;
    if (event.target && /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) return;
    event.preventDefault(); toggleV20Diagnostics();
  });
  panel.addEventListener('click', event => {
    const mirrorButton=event.target?.closest('[data-mirror]');
    if(mirrorButton){const mode=mirrorButton.dataset.mirror;if(!rearMirrors.select(mode))return;try{localStorage.setItem('apex_rear_mirrors',mode);}catch{}rearMirrors.resetStats(3000);benchmark.reset();gpuTimer.reset();frameCount=frameCursor=0;avgFrameMs=16.7;worstFrameMs=0;lastFrameMs=0;lastUiAt=0;toggleV20Diagnostics(false);return;}
    const profileButton=event.target?.closest('[data-profile]');
    if(profileButton){
      const next=profileButton.dataset.profile;if(!performanceProfile.select(next,performance.now()))return;
      if(next!=='auto'){v612Tier=3;post.on=false;}else{v612Tier=0;perfAvgMs=16.7;perfAdjustElapsed=0;perfSlowWindows=perfFastWindows=0;post.on=!!quality&&!perfAuto;}
      performanceProfile.applyRoad([WX.road,WX.pitRoad],perfAuto);v612ShadowAt=-Infinity;
      benchmark.reset();gpuTimer.reset();frameCount=frameCursor=0;avgFrameMs=16.7;worstFrameMs=0;lastFrameMs=0;lastUiAt=0;
      toggleV20Diagnostics(false);return;
    }
    const action = event.target && event.target.closest('[data-v20]');
    if (!action) return;
    if (action.dataset.v20 === 'close') toggleV20Diagnostics(false);
    if (action.dataset.v20 === 'copy') copyReport();
  });
  function updateV20Diagnostics(now, frameMs) {
    if (performanceProfile.ready(now) && rearMirrors.ready(now) && Number.isFinite(frameMs) && frameMs > 0) {
      lastFrameMs = frameMs;
      frameTimes[frameCursor] = frameMs;
      frameCursor = (frameCursor + 1) % frameTimes.length;
      frameCount = Math.min(frameTimes.length, frameCount + 1);
      avgFrameMs += (frameMs - avgFrameMs) * 0.035;
      worstFrameMs = Math.max(worstFrameMs * 0.992, frameMs);
    }
    if (!diagOpen || now - lastUiAt < 300) return;
    lastUiAt = now;
    const samples = Array.from(frameTimes.slice(0, frameCount)).filter(v => v > 0).sort((a,b) => a-b);
    const mean = samples.length ? samples.reduce((sum, value) => sum + value, 0) / samples.length : avgFrameMs;
    const p95 = samples.length ? samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))] : 0;
    const fps = mean > 0 ? 1000 / mean : 0;
    const low = p95 > 0 ? 1000 / p95 : 0;
    set('fps', fps ? fps.toFixed(1) : '—', fps >= 58 ? 'v20d-ok' : fps >= 42 ? 'v20d-warn' : '');
    set('low', `5% low aprox. ${low ? low.toFixed(1) + ' FPS' : '—'} · pico recente ${worstFrameMs.toFixed(1)} ms`);
    set('frame', `${lastFrameMs.toFixed(1)} ms`);
    set('avg', `média ${mean.toFixed(1)} ms · P99 ${(samples[Math.min(samples.length-1,Math.floor(samples.length*.99))]||0).toFixed(1)} ms`);
    set('calls', renderer.info.render.calls);
    set('triangles', `triângulos ${Number(renderer.info.render.triangles || 0).toLocaleString('pt-BR')}`);
    set('scale', `${(renderer.getPixelRatio() * 100).toFixed(0)}%`);
    const size = new THREE.Vector2(); renderer.getDrawingBufferSize(size);
    set('resolution', `${Math.round(size.x)} × ${Math.round(size.y)} · fator ${perfScale.toFixed(2)}`);
    set('quality', `${perfAuto ? 'Auto · efeitos '+v612Tier : quality ? 'Alta' : 'Leve'} · CPU ${v612CPU.total.toFixed(1)} ms · render ${v612CPU.render.toFixed(1)} ms`);
    const profile=performanceProfile.settings(perfAuto,v612Tier);set('profile',`${profile.label} · sombras ${profile.shadows?'ON':'OFF'} · detalhes de asfalto ${profile.roadDetail?'ON':'OFF'}${performanceProfile.ready(now)?'':' · aquecendo'}`);
    const mirrors=rearMirrors.report();set('mirrors',`${mirrors.mode.toUpperCase()} · ${mirrors.active?'ativo':mirrors.reason} · ${mirrors.ready}/${mirrors.surfaces} · ${mirrors.refreshes} atualizações · ${mirrors.lastCalls} chamadas no último passe`);
    set('memory', `${renderer.info.memory.geometries || 0} geo · ${renderer.info.memory.textures || 0} tex`);
    set('models', modelSummary(), window.__carsReady ? 'v20d-ok' : 'v20d-warn');
    const audioLabel = audio.ctx ? `${audio.ctx.state} · ${audio.sampleState || 'procedural'}${audio.muted ? ' · mudo' : ''}` : 'aguardando interação';
    set('audio', audioLabel, audio.ctx && audio.ctx.state === 'running' ? 'v20d-ok' : 'v20d-warn');
    let glLost = false; try { glLost = renderer.getContext().isContextLost(); } catch (e) { glLost = true; }
    set('webgl', glLost ? 'contexto perdido' : `ativo · max texture ${renderer.capabilities.maxTextureSize}`, glLost ? 'v20d-warn' : 'v20d-ok');
    set('errors', errors.length ? errors.slice(-5).map(x => `${x.time} [${x.kind}] ${x.message}`).join('\n') : 'Nenhum erro registrado nesta sessão.', errors.length ? 'v20d-warn' : 'v20d-ok');
  }
  window.__apxV20 = {
    toggle: toggleV20Diagnostics,
    report: makeReport,
    update: updateV20Diagnostics,
    get open() { return diagOpen; },
    get errors() { return errors.slice(); }
  };
  window.__APEX_RUSH_VERSION__ = 'V20 Stability & Diagnostics';
  console.info('[Apex Rush V20] Monitor técnico, estados de assets e fallback parcial de áudio ativos. F10 abre o monitor.');
})();

// ================================================================
// APEX RUSH V5.0 — MULTIPLAYER ONLINE (ALPHA / 2 PILOTOS)
// Transporte WebSocket. Cada navegador conserva a simulação local;
// o servidor coordena sala/prontidão e retransmite snapshots dos pilotos.
// ================================================================
const apxNet = {
  ws: null, id: null, room: '', name: 'Piloto', color: '#20c7e8', role: '',
  ready: false, connected: false, raceStarted: false, lastSend: 0,
  serverUrl: '', players: [], status: 'Offline', snapshots: [],clock:clockSync(),slot:0,startAt:0,lastPing:0,sent:0,received:0,phase:"offline"
};
const apxNetOfflineAI=ais.slice();
function apxNetRestoreGrid(){if(ais.length===0){ais.push(...apxNetOfflineAI);racers.splice(1,racers.length-1,...ais);for(const a of ais)a.car.group.visible=true;}if(networkOpponent){networkOpponent.online=false;networkOpponent.hasSnapshot=false;networkOpponent.snapshots=[];networkOpponent.car.group.visible=false;}}
function apxNetDuelGrid(){for(const a of ais)a.car.group.visible=false;ais.length=0;racers.splice(1);}
let apxOriginalStartRace = startRace;
startRace = function () {
  if (apxNet.connected||apxNet.raceStarted) {
    apxNetSetStatus(apxNet.raceStarted?'Corrida online: saia da sala para reiniciar.':'Aguardando os dois pilotos ficarem prontos.');
    apxNetShowPanel(true);
    return;
  }
  return apxOriginalStartRace.apply(this, arguments);
};

function apxNetSetStatus(message, isError = false) {
  apxNet.status = String(message || '');
  const el = document.getElementById('apxNetStatus');
  if (el) { el.textContent = apxNet.status; el.style.color = isError ? '#ff9b91' : '#aab4c5'; }
}
function apxNetShowPanel(show) {
  const panel = document.getElementById('apxNetPanel');
  if (panel) panel.style.display = show ? 'block' : 'none';
}
function apxNetSafeText(value, max = 24) {
  return String(value ?? '').replace(/[<>&"'\u0000-\u001f]/g, '').trim().slice(0, max);
}
function apxNetUpdateRoomUI() {
  const roomEl = document.getElementById('apxNetRoom');
  const listEl = document.getElementById('apxNetPlayers');
  const readyBtn = document.getElementById('apxNetReady');
  const leaveBtn = document.getElementById('apxNetLeave');
  const createBtn = document.getElementById('apxNetCreate');
  const joinBtn = document.getElementById('apxNetJoin');
  if (roomEl && apxNet.room) roomEl.value = apxNet.room;
  const copy=document.getElementById('apxNetCopy');if(copy)copy.hidden=!apxNet.connected;const invite=document.getElementById('apxNetInvite');if(invite){invite.hidden=!apxNet.connected;if(apxNet.connected){const u=new URL('/',apxNet.serverUrl.replace(/^ws/,'http'));u.searchParams.set('room',apxNet.room);u.searchParams.set('track',TRACK_IDX);invite.value=u.href;}}
  if (listEl) {
    if (!apxNet.players.length) listEl.textContent = 'Nenhum piloto conectado.';
    else listEl.innerHTML = apxNet.players.map(p =>
      '<div class="apxNetPlayer"><span class="apxNetDot" style="background:' + (/^#[0-9a-f]{6}$/i.test(p.color)?p.color:'#8b93a7') + '"></span><span>' +
      apxNetSafeText(p.name, 24) + (p.id === apxNet.id ? ' (você)' : '') + (p.role === 'host' ? ' · anfitrião' : '') +
      '</span><b>' + (p.ready ? 'PRONTO' : 'AGUARDANDO') + '</b></div>'
    ).join('');
  }
  const both = apxNet.players.length === 2;
  const me=apxNet.players.find(p=>p.id===apxNet.id);if(me)apxNet.ready=me.ready;
  if (readyBtn) {
    readyBtn.style.display = apxNet.connected ? 'block' : 'none';
    readyBtn.disabled = !both || apxNet.raceStarted;
    readyBtn.textContent = apxNet.raceStarted ? 'CORRIDA EM ANDAMENTO' : (apxNet.ready ? 'CANCELAR PRONTIDÃO' : 'ESTOU PRONTO');
  }
  if (leaveBtn) leaveBtn.style.display = apxNet.connected ? 'block' : 'none';
  if (createBtn) createBtn.disabled = apxNet.connected;
  if (joinBtn) joinBtn.disabled = apxNet.connected;
}
function apxNetEnsureOpponent(info) {
  if (!networkOpponent) {
    const hex = parseInt(String((/^#[0-9a-f]{6}$/i.test(info.color)?info.color:'#20c7e8')).replace('#', ''), 16);
    const car = makeCar(Number.isFinite(hex) ? hex : 0x20c7e8, 0x101820, false, false);car.group.visible=false;
    networkOpponent = {
      id: info.id, name: apxNetSafeText(info.name==='VOCÊ'?'RIVAL':info.name || 'RIVAL', 24), color: (/^#[0-9a-f]{6}$/i.test(info.color)?info.color:'#20c7e8'),
      car, online: true, hasSnapshot: false, dist: 0, s: 0, lat: 0, v: 0, speed: 0,
      x: 0, z: 0, h: 0, renderX: 0, renderZ: 0, renderH: 0, gear: 1, comp: 1,
      wear: 0, finished: false, finishTime: 0, trackLimitWarnings: 0, timePenalty: 0, pitT: 0, drs: false, steer: 0, throttle: 0, brake: 0, hb: false
    };
  } else {
    networkOpponent.id = info.id;
    networkOpponent.name = apxNetSafeText(info.name || networkOpponent.name || 'RIVAL', 24);if(networkOpponent.name==='VOCÊ')networkOpponent.name='RIVAL';
    networkOpponent.color = /^#[0-9a-f]{6}$/i.test(info.color)?info.color:networkOpponent.color;
    networkOpponent.online = true;
  }
  if(!networkOpponent.car.glbModel&&f26Template&&window.__carsReady){networkOpponent.teamIndex=Number.isInteger(info.team)?info.team:0;attachAiModel(networkOpponent,networkOpponent.teamIndex);}
  else if(networkOpponent.car.glbModel&&Number.isInteger(info.team)&&networkOpponent.teamIndex!==info.team){networkOpponent.teamIndex=info.team;applyApexTeamLook(networkOpponent.car,TEAM_DEF[info.team]);}
}
function apxNetNormalizeWs(raw) {
  let value = String(raw || '').trim();
  if (!value) throw new Error('Informe o endereço do servidor.');
  if (!/^wss?:\/\//i.test(value)) {
    if (/^https?:\/\//i.test(value)) {
      const u = new URL(value); value = (u.protocol === 'https:' ? 'wss://' : 'ws://') + u.host + '/ws';
    } else {
      value = (location.protocol === 'https:' ? 'wss://' : 'ws://') + value.replace(/\/+$/, '') + '/ws';
    }
  }
  const u = new URL(value);
  if (u.protocol !== 'ws:' && u.protocol !== 'wss:') throw new Error('Use ws:// ou wss:// para o servidor.');
  u.pathname = '/ws'; u.search = ''; u.hash = '';
  return u.toString();
}
function apxNetConnect(createRoom) {
  if (apxNet.connected || (apxNet.ws && apxNet.ws.readyState <= WebSocket.OPEN)) return;
  const serverInput = document.getElementById('apxNetServer');
  const nameInput = document.getElementById('apxNetName');
  const roomInput = document.getElementById('apxNetRoom');
  try {
    if (location.protocol === 'file:') throw new Error('Abra o jogo pelo servidor Node.js; multiplayer não funciona em arquivo local.');
    if (state !== ST.TITLE) throw new Error('Entre na sala a partir do menu principal, antes de iniciar a corrida.');
    if(!window.__carsReady||!f26Template?.userData.apxModularF1||!player.car.glbModel?.userData.apxModularF1)throw new Error('Aguarde o carregamento do carro antes de entrar.');
    raceMode='race';
    const serverUrl = apxNetNormalizeWs(serverInput && serverInput.value);
    let room = apxNetSafeText(roomInput && roomInput.value, 8).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (createRoom) room = '';
    if (!createRoom&&!/^[A-Z0-9]{8}$/.test(room)) throw new Error('Código da sala deve ter 8 caracteres.');
    apxNet.serverUrl = serverUrl; apxNet.room = room;
    apxNet.name = apxNetSafeText(nameInput && nameInput.value || 'Piloto', 24) || 'Piloto';
    if (roomInput) roomInput.value = room;
    apxNetSetStatus('Conectando a ' + serverUrl + '…');
    apxNet.clock=clockSync();apxNet.sent=apxNet.received=0;apxNet.phase='connecting';
    const ws = new WebSocket(serverUrl); apxNet.ws = ws;
    ws.addEventListener('open', () => {
      if(apxNet.ws!==ws)return;
      ws.send(JSON.stringify({type:'ping',sent:Date.now()}));
      ws.send(JSON.stringify({ type: 'join',version:'12.12', create: !!createRoom, room, name: apxNet.name, track: TRACK_IDX, laps: LAPS,team:selectedTeam }));
    });
    ws.addEventListener('message', ev => {
      if(apxNet.ws!==ws)return;
      let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if(msg.type==='pong'){apxNet.clock.sample(msg.sent,msg.serverAt,Date.now());return;}
      if (msg.type === 'welcome') {
        apxNet.id = msg.id; apxNet.role = msg.role; apxNet.slot=msg.slot;apxNet.room=msg.room;apxNet.connected = true;apxNet.phase='lobby';
        apxNet.ready = false; apxNet.raceStarted = false;
        apxNetSetStatus('Conectado. Compartilhe o endereço e o código da sala com seu amigo.');
        apxNetUpdateRoomUI();
      } else if (msg.type === 'room_state') {
        apxNet.players = Array.isArray(msg.players) ? msg.players : [];
        apxNet.connected = true; apxNet.room = msg.room || apxNet.room;
        apxNet.phase=msg.phase||'lobby';const self=apxNet.players.find(p=>p.id===apxNet.id);if(self){apxNet.slot=self.slot;apxNet.role=self.role;}
        const peer = apxNet.players.find(p => p.id !== apxNet.id);
        if (peer) apxNetEnsureOpponent(peer);
        if (!peer && networkOpponent){networkOpponent.online=false;networkOpponent.hasSnapshot=false;networkOpponent.snapshots=[];}
        apxNetUpdateRoomUI();
        if (apxNet.players.length < 2) apxNetSetStatus('Sala criada. Aguardando o segundo piloto…');
        else apxNetSetStatus('Dois pilotos conectados. Ambos precisam ficar prontos.');
      } else if (msg.type === 'snapshot') {
        const p = msg.player;
        if (!apxNet.raceStarted||!p || p.id === apxNet.id) return;apxNet.received++;
        apxNetEnsureOpponent(p);
        const n = networkOpponent; n.online = true; n.hasSnapshot = true;if(!n.renderReady){n.renderX=Number(p.x)||0;n.renderZ=Number(p.z)||0;n.renderH=Number(p.h)||0;n.renderReady=true;}
        n.snapshots = n.snapshots || [];
        n.snapshots.push({
          x: Number(p.x) || 0, z: Number(p.z) || 0, h: Number(p.h) || 0,
          dist: Number(p.dist) || 0, speed: Number(p.speed) || 0, lat: Number(p.lat) || 0,
          steer: Number(p.steer) || 0, throttle: Number(p.throttle) || 0, brake: Number(p.brake) || 0,
          hb: !!p.hb, drs: !!p.drs, gear: Number(p.gear) || 1, comp: clamp(Number(p.comp) || 0, 0, TYRE.length - 1),
          wear: clamp(Number(p.wear) || 0, 0, 1), finished: !!p.finished, finishTime: Number(p.finishTime) || 0,
          trackLimitWarnings: Math.max(0, Math.min(999, Math.round(Number(p.trackLimitWarnings) || 0))),
          timePenalty: Math.max(0, Math.min(300, Number(p.timePenalty) || 0)),
          pitT: Math.max(0, Number(p.pitT) || 0), at: performance.now()
        });
        if (n.snapshots.length > 16) n.snapshots.shift();
      } else if (msg.type === 'race_start') {
        if(apxNet.raceStarted||!Number.isFinite(msg.startAt))return;
        apxNet.raceStarted = true; apxNet.ready = true;apxNet.resultUpdated=false;apxNet.startAt=msg.startAt;apxNet.phase='race';
        apxNetSetStatus('Largada sincronizada. Boa prova!');apxNetUpdateRoomUI();
        try {window._champRace=false;window._careerRaceActive=false;apx.champBack=false;QUALI.active=false;raceMode='race';applyTeamToPlayer();weather.configure(0);wet=false;applyTimeOfDay('day');paintWeather();apxNetDuelGrid();apxOriginalStartRace();if(networkOpponent){networkOpponent.snapshots=[];networkOpponent.hasSnapshot=true;networkOpponent.renderReady=true;networkOpponent.online=true;networkOpponent.finished=false;networkOpponent.finishTime=0;networkOpponent.timePenalty=0;const slot=1-apxNet.slot,d=-(slot+1)*8,lat=QUALI_LAT(slot);sampleTrack(d,T);Object.assign(networkOpponent,{dist:d,s:mod(d,L),lat,x:T.x+T.nx*lat,z:T.z+T.nz*lat,h:Math.atan2(T.tx,T.tz),v:0,speed:0});networkOpponent.renderX=networkOpponent.x;networkOpponent.renderZ=networkOpponent.z;networkOpponent.renderH=networkOpponent.h;}} catch (e) { console.error('[Apex Rush Multiplayer] falha ao iniciar:', e);apxNetLeave();return; }
        apxNetShowPanel(false);
      } else if(msg.type==='race_end'){
        apxNet.phase='finished';apxNetSetStatus('Os dois pilotos concluíram a corrida.');
      } else if (msg.type === 'error') {
        apxNetSetStatus('Erro: '+(msg.message || 'Erro na sala.'), true);
        if (ws.readyState === WebSocket.OPEN) ws.close();
      } else if (msg.type === 'player_left') {
        if(apxNet.phase==='finished'){apxNetSetStatus('Corrida concluída. O outro piloto saiu da sala.');return;}
        if (networkOpponent) networkOpponent.online = false;
        apxNetSetStatus('O outro piloto saiu da sala.', true);
      }
    });
    ws.addEventListener('close', () => {
      if(apxNet.ws!==ws)return;const racing=apxNet.raceStarted;apxNet.ws=null;
      if(apxNet.phase==='finished'&&state===ST.FINISHED){apxNet.connected=false;apxNetSetStatus('Corrida concluída. Sala encerrada.');apxNetUpdateRoomUI();return;}
      apxNet.connected = false; apxNet.ready = false; apxNet.raceStarted = false;apxNet.phase='offline';
      apxNet.players = [];
      if (networkOpponent) networkOpponent.online = false;
      apxNetUpdateRoomUI();
      if (apxNet.status.indexOf('Erro') !== 0 && apxNet.status.indexOf('Código') !== 0) apxNetSetStatus('Desconectado do servidor.', true);
      if(racing){apxNetRestoreGrid();toMenu();apxNetShowPanel(true);}
    });
    ws.addEventListener('error', () => apxNetSetStatus('Falha de conexão. Confira o endereço, a porta e o firewall.', true));
  } catch (e) { apxNetSetStatus(e.message || 'Não foi possível conectar.', true); }
}
function apxNetLeave(returnMenu=true) {
  const racing=apxNet.raceStarted;
  try { if (apxNet.ws && apxNet.ws.readyState === WebSocket.OPEN) apxNet.ws.send(JSON.stringify({ type: 'leave' })); } catch (e) {}
  try { if (apxNet.ws) apxNet.ws.close(); } catch (e) {}
  apxNet.ws = null; apxNet.connected = false; apxNet.ready = false; apxNet.raceStarted = false;
  apxNet.players = []; apxNet.id = null;
  if (networkOpponent) networkOpponent.online = false;
  apxNet.phase='offline';apxNet.room='';apxNetRestoreGrid();apxNetUpdateRoomUI(); apxNetSetStatus('Você saiu da sala.');if(racing&&returnMenu){toMenu();apxNetShowPanel(true);}
}
function apxNetSetReady() {
  if (!apxNet.connected || !apxNet.ws || apxNet.ws.readyState !== WebSocket.OPEN) return;
  if(apxNet.raceStarted||!window.__carsReady)return;audio.init();
  apxNet.ready = !apxNet.ready;
  apxNet.ws.send(JSON.stringify({ type: 'ready', ready: apxNet.ready }));
  apxNetSetStatus(apxNet.ready ? 'Pronto! Aguardando o outro piloto…' : 'Prontidão cancelada.');
}
function apxNetTick(dt) {
  const now = performance.now();
  if(apxNet.connected&&apxNet.ws?.readyState===WebSocket.OPEN&&now-apxNet.lastPing>2000){apxNet.lastPing=now;apxNet.ws.send(JSON.stringify({type:'ping',sent:Date.now()}));}
  if (apxNet.connected && apxNet.ws && apxNet.ws.readyState === WebSocket.OPEN && apxNet.raceStarted && apxNet.phase==='race' &&
      (state === ST.PLAYING || state === ST.FINISHED) && now - apxNet.lastSend >= 65) {
    apxNet.lastSend = now;
    const payload = {
      type: 'snapshot', player: {
        x: player.x, z: player.z, h: Math.atan2(Math.sin(player.h),Math.cos(player.h)), dist: player.dist, speed: Math.hypot(player.vx || 0, player.vz || 0),
        lat: player.lat, steer: player.steer || 0, throttle: inputGas || 0, brake: inputBrake || 0, hb: !!keys.hb,
        drs: !!player.drs, gear: player.gear, comp: player.comp, wear: player.wear,
        finished: !!player.finished, finishTime: player.finishTime || 0, trackLimitWarnings: player.trackLimitWarnings || 0,
        timePenalty: player.timePenalty || 0, pitT: player.pitT || 0
      }
    };
    try { if(apxNet.ws.bufferedAmount<16384){apxNet.ws.send(JSON.stringify(payload));apxNet.sent++;} } catch (e) {}
  }
  if (networkOpponent && networkOpponent.online && networkOpponent.hasSnapshot && networkOpponent.car) {
    const n = networkOpponent, list = n.snapshots || [];
    if (list.length) {
      const target = list[list.length - 1];
      const pose=interpolatePose(list,now);n.renderX=pose.x;n.renderZ=pose.z;n.renderH=pose.h;n.renderReady=true;
      n.x = target.x; n.z = target.z; n.h = target.h; n.dist = target.dist; n.s = mod(target.dist, L);
      n.lat = target.lat; n.speed = target.speed; n.v = target.speed; n.steer = target.steer;
      n.throttle = target.throttle; n.brake = target.brake; n.hb = target.hb; n.drs = target.drs;
      n.gear = target.gear; const compoundChanged=n.comp!==target.comp;n.comp = target.comp; n.wear = target.wear;if(compoundChanged)syncCompoundVisualsForRacer(n);
      n.finished = target.finished; n.finishTime = target.finishTime; n.trackLimitWarnings = target.trackLimitWarnings;
      n.timePenalty = target.timePenalty; n.pitT = target.pitT;
      n.brakeT = target.brake > 0.15 ? 0.2 : 0;
    }
    const latest = list[list.length - 1];
    if (latest && now - latest.at > 2600 && !n.finished) n.online = false;
    if(state===ST.FINISHED&&player.finished&&n.finished&&!apxNet.resultUpdated){apxNet.resultUpdated=true;finalPos=standings().indexOf(player)+1;const el=$('fPos');if(el)el.textContent=finalPos+'º';renderClass();if(apx.screen==='results'){apxSnapshot();apxRender();}}
  }
}
function apxRaceControlBuildHud() {
  if (document.getElementById('apxRaceControlHud')) return;
  const style = document.createElement('style');
  style.textContent = `
    #apxRaceControlHud{position:fixed;right:16px;top:66px;z-index:10010;display:none;min-width:154px;padding:9px 11px;border:1px solid rgba(255,255,255,.13);border-radius:9px;background:rgba(10,14,22,.78);backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px);box-shadow:0 8px 22px #0003;color:#eaf0fa;font:700 9px/1.45 Inter,system-ui,sans-serif;letter-spacing:.08em;pointer-events:none}
    #apxRaceControlHud .rcHead{color:#9daac0;font-size:8px;letter-spacing:.16em;margin-bottom:4px}
    #apxRaceControlHud .rcLine{display:flex;justify-content:space-between;gap:14px;white-space:nowrap}
    #apxRaceControlHud .rcValue{font-variant-numeric:tabular-nums;color:#f3f6fc}
    #apxRaceControlHud.penalized{border-color:rgba(255,115,94,.48)}
    #apxRaceControlHud.penalized #apxRCPenalty{color:#ff8a78}
    #apxRaceControlHud.warning #apxRCLimits{color:#ffd27a}
    @media(max-width:900px){#apxRaceControlHud{right:8px;top:48px;transform:scale(.9);transform-origin:top right}}
    @media(max-width:520px){#apxRaceControlHud{right:6px;top:43px;min-width:128px;padding:6px 8px;font-size:8px}}
  `;
  document.head.appendChild(style);
  const hud = document.createElement('div');
  hud.id = 'apxRaceControlHud'; hud.setAttribute('aria-live', 'polite');
  hud.innerHTML = '<div class="rcHead">RACE CONTROL</div><div class="rcLine"><span>LIMITES DE PISTA</span><b id="apxRCLimits" class="rcValue">0/3</b></div><div class="rcLine"><span>PENALIDADE</span><b id="apxRCPenalty" class="rcValue">+0.0s</b></div>';
  document.body.appendChild(hud);
  apxRaceControlUpdateHud();
}
function apxRaceControlUpdateHud() {
  const hud = document.getElementById('apxRaceControlHud');
  if (!hud) return;
  hud.style.display = state === ST.TITLE ? 'none' : 'block';
  const warnings = Math.max(0, Number(player.trackLimitWarnings) || 0);
  const penalty = Math.max(0, Number(player.timePenalty) || 0);
  const limits = document.getElementById('apxRCLimits');
  const penaltyEl = document.getElementById('apxRCPenalty');
  if(QUALI.active){const ql=QUALI.laps.get(player.name);if(limits)limits.textContent=ql?.invalid?'INVÁLIDA':ql?.start!=null?'VÁLIDA':'OUT LAP';if(penaltyEl)penaltyEl.textContent=ql?.invalid?'ANULADA':'—';hud.classList.toggle('warning',!!ql?.invalid);hud.classList.remove('penalized');return;}
  if (limits) limits.textContent = warnings + 'x';
  if (penaltyEl) penaltyEl.textContent = '+' + penalty.toFixed(1) + 's';
  hud.classList.toggle('warning', warnings > 0 && penalty <= 0);
  hud.classList.toggle('penalized', penalty > 0);
}

function apxNetBuildUI() {
  if (document.getElementById('apxNetLauncher')) return;
  const style = document.createElement('style');
  style.textContent = `
    #apxNetLauncher{position:fixed;right:16px;top:16px;z-index:10020;border:1px solid #4e6384;background:linear-gradient(135deg,#172235,#0d1420);color:#edf4ff;border-radius:10px;padding:11px 15px;font:700 12px system-ui;letter-spacing:.08em;box-shadow:0 8px 28px #0008;cursor:pointer}
    #apxNetPanel{display:none;position:fixed;inset:0;z-index:10030;background:#05080dcc;backdrop-filter:blur(7px);padding:18px;box-sizing:border-box;overflow:auto;font-family:system-ui;color:#edf4ff}
    #apxNetCard{width:min(460px,100%);margin:5vh auto;background:#111b2b;border:1px solid #354762;border-radius:16px;padding:22px;box-shadow:0 24px 90px #000b;box-sizing:border-box}
    #apxNetCard h2{margin:0 0 5px;font-size:22px;letter-spacing:.04em}#apxNetCard p{color:#aab4c5;font-size:12px;line-height:1.5}
    #apxNetCard label{display:block;margin:12px 0 5px;color:#aebbd0;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
    #apxNetCard input{width:100%;box-sizing:border-box;background:#080e18;border:1px solid #354762;color:#fff;border-radius:8px;padding:11px 12px;font-size:14px;outline:none}
    #apxNetCard button{width:100%;border:0;border-radius:8px;padding:11px 12px;margin-top:9px;background:#31b8d2;color:#06121a;font-weight:800;letter-spacing:.05em;cursor:pointer}
    #apxNetCard button.secondary{background:#27374d;color:#e5edf9}#apxNetCard button:disabled{opacity:.4;cursor:not-allowed}
    #apxNetPlayers{background:#0a111d;border:1px solid #2b3b51;border-radius:8px;padding:10px;margin-top:12px;font-size:12px;min-height:20px}
    .apxNetPlayer{display:flex;align-items:center;gap:8px;padding:5px 0}.apxNetPlayer b{margin-left:auto;font-size:9px;color:#8ce7b2;letter-spacing:.05em}.apxNetDot{width:9px;height:9px;border-radius:50%;display:inline-block}
    #apxNetStatus{min-height:18px;margin:12px 0 0;font-size:12px;color:#aab4c5}
    #apxNetClose{position:absolute;right:calc(50% - min(230px,50% - 18px));top:calc(5vh + 12px);width:auto;padding:4px 9px;background:transparent;color:#aab4c5;font-size:20px}
    @media(max-width:520px){#apxNetLauncher{right:8px;top:8px;padding:9px 11px;font-size:10px}#apxNetCard{margin:2vh auto;padding:17px}}
  `;
  document.head.appendChild(style);
  const root = document.createElement('div');
  root.innerHTML = `
    <button id="apxNetLauncher" type="button">MULTIPLAYER ONLINE</button>
    <div id="apxNetPanel"><div id="apxNetCard">
      <h2>APEX RUSH · ONLINE</h2><p>Crie uma sala e compartilhe o endereço do servidor e o código com outro piloto. Esta primeira versão suporta duas pessoas.</p>
      <label for="apxNetServer">Servidor (endereço HTTP do jogo)</label><input id="apxNetServer" autocomplete="url" spellcheck="false">
      <label for="apxNetName">Nome do piloto</label><input id="apxNetName" maxlength="24" value="Piloto">
      <label for="apxNetRoom">Código da sala</label><input id="apxNetRoom" maxlength="8" placeholder="GERADO AO CRIAR / INFORME PARA ENTRAR">
      <button id="apxNetCreate" type="button">CRIAR SALA</button>
      <button id="apxNetJoin" class="secondary" type="button">ENTRAR NA SALA</button>
      <div id="apxNetPlayers">Nenhum piloto conectado.</div><input id="apxNetInvite" aria-label="Link de convite (copie e envie)" readonly hidden style="margin-top:10px"><button id="apxNetCopy" class="secondary" type="button">COPIAR LINK DE CONVITE</button>
      <button id="apxNetReady" type="button" style="display:none" disabled>ESTOU PRONTO</button>
      <button id="apxNetLeave" class="secondary" type="button" style="display:none">SAIR DA SALA</button>
      <div id="apxNetStatus">Offline.</div>
      <p style="margin-bottom:0">Duelo 1×1 sem IA, clima seco. O link abre o circuito da sala. A física é local: colisões entre jogadores e proteção antitrapaça ainda não existem.</p>
      <button id="apxNetClose" class="secondary" type="button">FECHAR</button>
    </div></div>`;
  document.body.appendChild(root);
  const defaultServer = location.origin && location.origin !== 'null' ? location.origin : '';
  const serverInput = document.getElementById('apxNetServer');
  if (serverInput) serverInput.value = defaultServer;
  const roomQuery=new URLSearchParams(location.search).get('room');if(/^[A-Z0-9]{8}$/.test(roomQuery||''))document.getElementById('apxNetRoom').value=roomQuery;
  document.getElementById('apxNetCopy').onclick=async()=>{const el=document.getElementById('apxNetInvite');if(el.hidden)return;el.select();try{await navigator.clipboard.writeText(el.value);apxNetSetStatus('Link copiado. Envie ao seu amigo.');}catch{apxNetSetStatus('Copie o endereço selecionado (Ctrl+C).');}};
  if(roomQuery)setTimeout(()=>apxNetShowPanel(true),0);
  document.getElementById('apxNetLauncher').addEventListener('click', () => apxNetShowPanel(true));
  document.getElementById('apxNetClose').addEventListener('click', () => apxNetShowPanel(false));
  document.getElementById('apxNetCreate').addEventListener('click', () => apxNetConnect(true));
  document.getElementById('apxNetJoin').addEventListener('click', () => apxNetConnect(false));
  document.getElementById('apxNetReady').addEventListener('click', apxNetSetReady);
  document.getElementById('apxNetLeave').addEventListener('click', apxNetLeave);
  apxNetUpdateRoomUI();
}
apxRaceControlBuildHud();
apxNetBuildUI();
window.addEventListener('beforeunload',()=>apxNetLeave(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden&&apxNet.raceStarted&&apxNet.phase==='race'){apxNetLeave();apxNetSetStatus('Corrida encerrada: a aba ficou em segundo plano.',true);}});
window.__APEX_RUSH_VERSION__ = 'V5.4 Modular 3D';
console.info('[Apex Rush V5.4] Carro F1 modular com rodas/DRS/freios dinâmicos; equipe de box híbrida preservando animações existentes.');



/* ================================================================
   APEX RUSH V5.8 — RACE HUD ACCESSIBILITY + COCKPIT CAMERA ACCESS
   Corrige controles sobrepostos; não altera física, rede ou simulação.
   ================================================================ */
(function initApexRushV58RaceHud() {
  if (window.__apxV58Installed) return;
  window.__apxV58Installed = true;

  const hud = document.getElementById('hud');
  const pauseButton = document.getElementById('btnPause');
  const pauseScreen = document.getElementById('pause');
  if (!hud || !pauseButton || !pauseScreen) return;

  // Race Control passa a ser uma faixa interna da HUD, não um cartão flutuante.
  const raceControl = document.getElementById('apxRaceControlHud');
  if (raceControl && raceControl.parentElement !== hud) hud.appendChild(raceControl);

  // O launcher solto do multiplayer é removido. O acesso permanece no menu principal.
  const multiplayerLauncher = document.getElementById('apxNetLauncher');
  if (multiplayerLauncher) multiplayerLauncher.remove();

  // Reordena os controles dentro da própria barra, sem criar overlays concorrentes.
  const detailsButton = document.getElementById('apxV15DetailsBtn');
  const hudButton = document.getElementById('apxV16HudBtn');
  if (detailsButton) hud.appendChild(detailsButton);
  if (hudButton) hud.appendChild(hudButton);

  // Botão permanente de retorno à cockpit. Um clique seleciona explicitamente a câmera 2.
  const cameraButton = document.createElement('button');
  cameraButton.id = 'apxV58CamBtn';
  cameraButton.type = 'button';
  cameraButton.textContent = 'COCKPIT';
  cameraButton.title = 'Voltar à câmera cockpit com volante';
  cameraButton.setAttribute('aria-label', 'Selecionar câmera cockpit com volante');
  hud.appendChild(cameraButton);

  // O botão de pausa passa a ser um MENU claro e clicável, em vez do ícone pouco evidente.
  pauseButton.textContent = 'MENU';
  pauseButton.setAttribute('aria-label', 'Abrir menu da corrida');
  pauseButton.title = 'Menu da corrida: continuar, reiniciar ou voltar ao menu principal';
  hud.appendChild(pauseButton);

  function setCamera(mode, notify = true) {
    if (state !== ST.PLAYING && state !== ST.PAUSED) return;
    camMode = Math.max(0, Math.min(2, Number(mode) || 0));
    try { cfgSave(); } catch (e) {}
    // Garante visibilidade imediata do volante. O loop principal confirma a visibilidade a cada frame.
    if (camMode === 2 && player && player.car && player.car.wheel) player.car.wheel.visible = true;
    syncCameraUI();
    if (notify) showMsg('CÂMERA: ' + CAM_LBL[camMode], 1.2);
  }

  function syncCameraUI() {
    const labels = ['PERSEGUIÇÃO', 'T-CAM', 'COCKPIT'];
    cameraButton.textContent = camMode === 2 ? 'COCKPIT ✓' : 'COCKPIT';
    cameraButton.setAttribute('aria-pressed', String(camMode === 2));
    cameraButton.title = camMode === 2
      ? 'Câmera cockpit ativa · volante visível'
      : 'Voltar à câmera cockpit com volante (atual: ' + labels[camMode] + ')';
    pauseScreen.querySelectorAll('[data-v58-camera]').forEach(button => {
      const active = Number(button.dataset.v58Camera) === camMode;
      button.classList.toggle('v58Active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }
  window.__apxV58SyncCamUI = syncCameraUI;
  cameraButton.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation(); setCamera(2);
  });
  // Atualiza o estado visual quando a câmera também é escolhida nas configurações iniciais.
  document.querySelectorAll('#optCam button').forEach(button => {
    button.addEventListener('click', () => syncCameraUI());
  });

  // Escolha direta das três câmeras no menu de pausa; cockpit fica explícita.
  if (!pauseScreen.querySelector('.apxV58CamOptions')) {
    const block = document.createElement('div');
    block.className = 'apxV58CamOptions';
    block.innerHTML = '<div class="apxV58CamTitle">CÂMERA</div>' +
      '<div class="apxV58CamButtons">' +
      '<button type="button" data-v58-camera="0">PERSEGUIÇÃO</button>' +
      '<button type="button" data-v58-camera="1">T-CAM</button>' +
      '<button type="button" data-v58-camera="2">COCKPIT + VOLANTE</button>' +
      '</div>';
    const resume = document.getElementById('btnResume');
    if (resume) pauseScreen.insertBefore(block, resume);
    else pauseScreen.appendChild(block);
    block.addEventListener('click', event => {
      const button = event.target.closest('[data-v58-camera]');
      if (!button) return;
      event.preventDefault(); event.stopPropagation();
      setCamera(button.dataset.v58Camera);
    });
  }

  // Escape também abre/fecha o menu, sem depender do remapeamento de teclas.
  window.addEventListener('keydown', event => {
    if (event.code !== 'Escape' || event.repeat || document.getElementById('v66PitCommands')?.classList.contains('open') || document.getElementById('apxMfd')?.classList.contains('mfd-open')) return;
    if (state === ST.PLAYING || state === ST.PAUSED) {
      event.preventDefault(); event.stopImmediatePropagation(); togglePause();
    }
  }, true);

  // Faixa de corrida: controles e Race Control compartilham uma única HUD.
  const style = document.createElement('style');
  style.id = 'apxV58RaceHudStyle';
  style.textContent = `
    #apxNetLauncher{display:none!important;pointer-events:none!important}
    body.racing #hud{
      display:flex!important;flex-wrap:wrap!important;align-content:flex-start!important;
      row-gap:2px!important;overflow:visible!important;
      width:min(660px,calc(100vw - 238px))!important;
      max-width:calc(100vw - 238px)!important;
    }
    body.racing #hud #btnPause,
    body.racing #hud #apxV58CamBtn,
    body.racing #hud #apxV16HudBtn,
    body.racing #hud #apxV15DetailsBtn{
      display:inline-flex!important;align-items:center!important;justify-content:center!important;
      flex:0 0 auto!important;min-width:48px!important;height:34px!important;
      padding:0 9px!important;border:1px solid rgba(210,220,245,.19)!important;
      border-radius:7px!important;background:rgba(12,15,24,.88)!important;
      color:#e9effb!important;font:800 9px/1 Inter,system-ui,sans-serif!important;
      letter-spacing:.06em!important;white-space:nowrap!important;cursor:pointer!important;
      pointer-events:auto!important;position:relative!important;z-index:20!important;
    }
    body.racing #hud #apxV58CamBtn{color:#b9e8ff!important;border-color:rgba(85,174,219,.45)!important}
    body.racing #hud #apxV58CamBtn[aria-pressed="true"]{background:rgba(28,100,128,.68)!important;border-color:#65c8e8!important}
    body.racing #hud #btnPause{min-width:58px!important;color:#fff!important;border-color:rgba(145,132,217,.58)!important;background:rgba(47,42,83,.92)!important}
    #apxRaceControlHud{
      position:relative!important;inset:auto!important;top:auto!important;right:auto!important;
      display:flex!important;align-items:center!important;justify-content:flex-end!important;
      flex:0 0 100%!important;width:100%!important;min-width:0!important;max-width:100%!important;
      gap:clamp(8px,1.5vw,18px)!important;margin:1px 0 0!important;padding:5px 10px!important;
      border:1px solid rgba(255,255,255,.11)!important;border-top:0!important;
      border-radius:0 0 8px 8px!important;background:rgba(10,14,22,.82)!important;
      box-shadow:none!important;backdrop-filter:blur(9px)!important;
      color:#eaf0fa!important;font:700 8px/1.25 Inter,system-ui,sans-serif!important;
      letter-spacing:.07em!important;pointer-events:none!important;box-sizing:border-box!important;
      transform:none!important;order:100!important;
    }
    #apxRaceControlHud .rcHead{margin:0 auto 0 0!important;color:#9daac0!important;font-size:8px!important}
    #apxRaceControlHud .rcLine{display:flex!important;align-items:center!important;gap:7px!important;white-space:nowrap!important}
    #apxRaceControlHud .rcValue{color:#f3f6fc!important;font-variant-numeric:tabular-nums!important}
    #apxRaceControlHud.penalized{border-color:rgba(255,115,94,.48)!important}
    #apxRaceControlHud.penalized #apxRCPenalty{color:#ff8a78!important}
    #apxRaceControlHud.warning #apxRCLimits{color:#ffd27a!important}
    #pause{z-index:10040!important;pointer-events:auto!important}
    #pause .btn,#pause button{pointer-events:auto!important;position:relative;z-index:2}
    .apxV58CamOptions{width:min(520px,92vw);margin:16px auto 12px;padding:12px 14px;
      border:1px solid rgba(145,132,217,.28);border-radius:12px;background:rgba(15,18,30,.76)}
    .apxV58CamTitle{font-size:10px;font-weight:900;letter-spacing:.16em;color:#a9a0ec;margin-bottom:9px}
    .apxV58CamButtons{display:flex;justify-content:center;gap:7px;flex-wrap:wrap}
    .apxV58CamButtons button{min-height:38px;padding:8px 12px;border:1px solid rgba(220,225,245,.15);
      border-radius:7px;background:rgba(36,40,58,.92);color:#eaf0fa;font:800 10px system-ui;letter-spacing:.04em;cursor:pointer}
    .apxV58CamButtons button.v58Active{border-color:#9184d9;background:rgba(96,82,163,.42);color:#fff}
    @media(max-width:900px){
      body.racing #hud{left:8px!important;right:8px!important;top:8px!important;width:calc(100vw - 16px)!important;max-width:calc(100vw - 16px)!important}
      body.racing #hud #btnPause,body.racing #hud #apxV58CamBtn,body.racing #hud #apxV16HudBtn,body.racing #hud #apxV15DetailsBtn{height:31px!important;min-width:40px!important;padding:0 7px!important;font-size:8px!important}
      #apxRaceControlHud{gap:8px!important;padding:5px 7px!important;font-size:7px!important}
    }
    @media(max-width:520px){
      body.racing #hud{left:5px!important;right:5px!important;top:5px!important;width:calc(100vw - 10px)!important;max-width:calc(100vw - 10px)!important}
      body.racing #hud .cell{flex:1 1 16%!important;padding:4px 2px!important}
      body.racing #hud #btnPause,body.racing #hud #apxV58CamBtn,body.racing #hud #apxV16HudBtn,body.racing #hud #apxV15DetailsBtn{height:27px!important;min-width:32px!important;padding:0 4px!important;font-size:7px!important}
      #apxRaceControlHud{justify-content:space-between!important;gap:5px!important;padding:4px 6px!important;font-size:6px!important;letter-spacing:.03em!important}
      #apxRaceControlHud .rcHead{font-size:6px!important}
      .apxV58CamButtons button{font-size:8px;padding:7px 8px}
    }
  `;
  document.head.appendChild(style);
  syncCameraUI();
  console.info('[Apex Rush V5.8] Corrida HUD integrada, menu acessível e câmera cockpit direta.');
})();
window.__APEX_RUSH_VERSION__ = 'V6.1 Garage Atmosphere';


/* V6.0 — paddock broadcast / menu-only 3D scene. Original race simulation retained. */
(function initV6Paddock(){
 const root=$('apx'); if(!root)return;
 let mode='race', busy=false, pitLeaving=false;
 const mainPages=new Set(['menu','teams','tracks','garage']);
 const fade=document.createElement('div'); fade.id='v6Fade'; fade.innerHTML='<strong>EM DIREÇÃO À PISTA…</strong><span></span><div class="load"><i></i></div>';document.body.appendChild(fade);
 const meta=document.createElement('div');meta.id='v6BroadcastMeta';root.appendChild(meta);
 const pitBtn=document.createElement('button');pitBtn.id='v6PitReturn';pitBtn.className='hidden';pitBtn.textContent='ENCERRAR NO BOX';document.body.appendChild(pitBtn);
 function requestBox(){const q=window.__apxPitSession;if(!q)return;q.endRequested=true;pitBtn.classList.add('request');pitBtn.textContent='BOX SOLICITADO';radio('Retorne ao box da sua equipe e pare na marca de parada.','info',6);showMsg('RETORNE AO BOX',2.5);}
 pitBtn.addEventListener('click',requestBox);$('qualiSkip')?.addEventListener('click',()=>{if(QUALI.active&&QUALI.phase==='break')QUALI.breakLeft=0;});
 const showScene=new THREE.Scene();showScene.background=new THREE.Color(0x14191d);showScene.fog=new THREE.Fog(0x14191d,38,105);showScene.environment=dayEnvironment?.texture||proceduralEnvironment;
 const sc=new THREE.PerspectiveCamera(40,innerWidth/innerHeight,.04,140);
 const m=(c,r=.65,metal=.1)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:metal});
 const concrete=m(0x666b6d,.83), asphalt=m(0x34383b,.85), steel=m(0x4a5055,.48,.65), black=m(0x15181a,.78), paint=m(0xe2e4df,.65), ceiling=m(0x30363a,.8);
 const lightMat=new THREE.MeshBasicMaterial({color:0xf4f2e9});
 // V6.1: shared geometry and instanced static garage equipment. No additional external assets.
 const cube=new THREE.BoxGeometry(1,1,1), batches=new Map();
 function box(w,h,d,mat,x,y,z){if(!batches.has(mat))batches.set(mat,[]);batches.get(mat).push([w,h,d,x,y,z]);}
 function flushBoxes(){const tmp=new THREE.Object3D();for(const [mat,items] of batches){const mesh=new THREE.InstancedMesh(cube,mat,items.length);items.forEach(([w,h,d,x,y,z],i)=>{tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);});mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();showScene.add(mesh);}batches.clear();}
 function grain(){const c=document.createElement('canvas');c.width=c.height=256;const ctx=c.getContext('2d'),img=ctx.createImageData(256,256);let seed=19;for(let i=0;i<img.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const n=170+(seed>>>27);img.data[i]=img.data[i+1]=img.data[i+2]=n;img.data[i+3]=255;}ctx.putImageData(img,0,0);const tex=new THREE.CanvasTexture(c);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(36,16);if(THREE.SRGBColorSpace)tex.colorSpace=THREE.SRGBColorSpace;return tex;}
 asphalt.map=grain();concrete.map=asphalt.map;concrete.color.setHex(0xa3a5a0);
 showScene.background.setHex(0x9b9fa1);showScene.fog.color.setHex(0x9b9fa1);
 showScene.add(new THREE.HemisphereLight(0xe4e8ec,0x56524b,1.05));
 const fill=new THREE.DirectionalLight(0xffecd6,1.8);fill.position.set(-10,12,15);showScene.add(fill);
 const spacing=10.4,bayX=i=>(i-(TEAM_DEF.length-1)/2)*spacing;
 const shutter=m(0x454b4f,.52,.35), frame=m(0x22272a,.55,.3), rubber=m(0x111316,.88), aluminum=m(0x91969a,.35,.75), cabinet=m(0x282d31,.55,.25), yellow=m(0xe0ba49,.65), panel=m(0xb4b8b7,.7), glass=new THREE.MeshBasicMaterial({color:0x15242d});
 box(102,.14,46,asphalt,0,-.09,7);box(65,.12,12.8,concrete,0,-.055,-1.15);
 // Pit lane markings, apron, building envelope and overhead catwalk.
 box(65,.025,.15,paint,0,.016,7.8);box(65,.025,.12,yellow,0,.017,11.9);box(65,.28,1.25,concrete,0,5.12,5.4);
 box(65,1.25,.3,steel,0,5.95,5.16);box(65,.15,.42,aluminum,0,6.6,5.16);
 function sign(text,sub,color,x,y,z,w=8.4,h=1.6){const c=document.createElement('canvas');c.width=1024;c.height=192;const ctx=c.getContext('2d');ctx.fillStyle='#171a1c';ctx.fillRect(0,0,1024,192);ctx.fillStyle=color;ctx.fillRect(0,0,1024,14);ctx.fillStyle='#f1f2f3';ctx.font='bold 64px Arial';ctx.fillText(text,34,91,956);ctx.font='32px Arial';ctx.fillStyle='#b7bec0';ctx.fillText(sub,36,151,956);const tex=new THREE.CanvasTexture(c);if(THREE.SRGBColorSpace)tex.colorSpace=THREE.SRGBColorSpace;const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex}));mesh.position.set(x,y,z);showScene.add(mesh);}
 // Soft baked contact shadows keep cars grounded without six shadow-map passes.
 const shadowC=document.createElement('canvas');shadowC.width=shadowC.height=128;const shctx=shadowC.getContext('2d'),gr=shctx.createRadialGradient(64,64,5,64,64,64);gr.addColorStop(0,'rgba(0,0,0,.72)');gr.addColorStop(.52,'rgba(0,0,0,.43)');gr.addColorStop(1,'rgba(0,0,0,0)');shctx.fillStyle=gr;shctx.fillRect(0,0,128,128);const shmat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowC),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 const tyreGeo=new THREE.CylinderGeometry(.34,.34,.27,24);const tyres=[];
 TEAM_DEF.forEach((t,i)=>{const x=bayX(i),accent=m(t.primary,.55,.15);
  // Service bay: back wall, lined rolling shutter, structural frame, side cladding and ceiling rails.
  box(10.25,4.7,.32,black,x,2.35,-7.5);box(10.25,.4,12.8,ceiling,x,4.8,-1.2);box(.22,4.8,12.8,panel,x-5.12,2.4,-1.2);if(i===TEAM_DEF.length-1)box(.22,4.8,12.8,panel,x+5.12,2.4,-1.2);
  box(9.95,1.5,.36,steel,x,4.45,5.05);sign(t.name,t.titleSponsor,t.css,x,4.45,5.26);
  for(const dx of [-4.94,4.94]){box(.35,4.7,.48,frame,x+dx,2.35,5.03);box(.42,.20,12.2,accent,x+dx,.18,-1.0);}
  box(4.6,3.25,.14,shutter,x,1.65,-7.25);for(let k=0;k<19;k++)box(4.55,.035,.055,frame,x,.12+k*.17,-7.13);
  sign(t.name,t.code+' / RACE OPERATIONS',t.css,x,3.84,-7.04,4.6,.7);
  for(let k=0;k<4;k++){box(9.8,.12,.15,frame,x,4.55,-5.5+k*2.8);box(7.9,.055,.16,lightMat,x,4.42,-5.5+k*2.8);}
  // Floor expansion joints, tyre alignment and working area.
  for(let k=0;k<6;k++)box(9.85,.009,.021,frame,x,.013,-6.6+k*2.05);
  box(9.9,.025,.09,paint,x,.019,5.3);for(const dx of [-4.7,4.7])box(.07,.023,5.5,paint,x+dx,.02,8.1);
  for(const dx of [-1.28,1.28]){box(.055,.012,5.7,yellow,x+dx,.019,0);box(.7,.012,.055,paint,x+dx,.019,2.9);}
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(3.7,6.6),shmat);shadow.rotation.x=-Math.PI/2;shadow.position.set(x,.023,0);showScene.add(shadow);
  // Tool cabinets, drawers, handles, monitor rack, tyre stacks and trolley.
  for(const dx of [-3.65,3.65]){box(1.75,1.15,.78,accent,x+dx,.64,-5.98);box(1.85,.09,.85,aluminum,x+dx,1.25,-5.98);for(let k=0;k<5;k++){box(1.62,.16,.035,cabinet,x+dx,.24+k*.19,-5.56);box(.52,.025,.055,aluminum,x+dx,.26+k*.19,-5.52);}}
  box(1.65,.86,.08,frame,x-3.65,1.82,-6.05);box(1.48,.69,.025,glass,x-3.65,1.82,-5.99);box(.04,.48,.04,aluminum,x-3.65,1.43,-6.0);
  for(let k=0;k<4;k++){for(const dx of [3.85,4.55])tyres.push([x+dx,.14+k*.28,-2.5]);}
  box(1.1,.10,1.35,steel,x+3.7,.16,1.7);box(.08,.9,.08,aluminum,x+3.2,.59,2.26);box(.08,.9,.08,aluminum,x+4.2,.59,2.26);box(1.08,.06,.08,aluminum,x+3.7,1.04,2.26);box(.84,.55,.76,black,x+3.7,.45,1.7);
 });
 for(const [name,dx,heightMax,widthMax] of [['toolbox',.23,.38,.65],['wrench',-.35,.07,.30]]){
  const asset=venueAssets.parts[name];if(!asset)continue;
  const height=Math.min(heightMax,widthMax*asset.size.y/Math.max(asset.size.x,asset.size.z));
  const items=TEAM_DEF.map((_,i)=>({x:bayX(i)+3.65+dx,y:1.297,z:-5.98,rot:name==='wrench'?.35:0,height}));
  venueReport.triangles+=addVenue(THREE,showScene,asset,items);venueReport.garageTools+=items.length;
 }
 const tm=new THREE.InstancedMesh(tyreGeo,rubber,tyres.length),dummy=new THREE.Object3D();tyres.forEach(([x,y,z],i)=>{dummy.position.set(x,y,z);dummy.updateMatrix();tm.setMatrixAt(i,dummy.matrix);});tm.instanceMatrix.needsUpdate=true;tm.computeBoundingSphere();showScene.add(tm);
 // Single moving studio key, soft rim and interior fill: constant light count in the menu.
 const spot=new THREE.SpotLight(0xfff6e9,65,24,Math.PI/4,.65,1.7);showScene.add(spot,spot.target);
 const rim=new THREE.PointLight(0xdce8f1,22,13,2);showScene.add(rim);
 const interior=new THREE.PointLight(0xf5f4ec,35,12,2);showScene.add(interior);
 // Crew silhouettes are placeholders until the character/animation pass in V6.3.
 const showCrew=[];let showCrewReady=false;
 const showCars=[];let showCarTemplate=null;
 function buildShowCars(){
  if(!f26Gltf||!f26Template||!f26Template.userData.apxModularF1)return;
  if(showCarTemplate===f26Template)return;
  showCars.forEach(c=>{releaseSponsorDecals(c);ownedResources.dispose(c.glbModel);showScene.remove(c.group);});showCars.length=0;
  TEAM_DEF.forEach((team,i)=>{const g=new THREE.Group(),model=f26Template.clone(true);g.name='Showroom_'+team.code;g.position.set(bayX(i),0,0);g.add(model);const c={group:g,glbModel:model,flapA:0};tintApexModularF1(model,team.primary,team.accent);bindApexModularF1(c,model);applyApexSponsorDecals(c,team);showScene.add(g);showCars.push(c);});showCarTemplate=f26Template;
 }
 TEAM_DEF.forEach((t,i)=>{const g=new THREE.Group();g.position.set(bayX(i)-1.55,0,.65);g.rotation.y=.28;showScene.add(g);showCrew.push(g);});
 function upgradeShowCrew(){if(showCrewReady||!window.__v66CrewAsset)return;showCrewReady=true;const asset=window.__v66CrewAsset;showCrew.forEach((g,i)=>{const o=asset.scene.clone(true),mats=new Map(),team=TEAM_DEF[i];o.traverse(n=>{if(!n.isMesh)return;const color=src=>{if(mats.has(src))return mats.get(src);const c=src.clone(),name=c.name||'';if(/vermilion|corsa/i.test(name))c.color.setHex(team.primary);else if(/scarlet|pewter/i.test(name))c.color.setHex(team.accent);else if(/oxblood/i.test(name))c.color.setHex(team.trim);mats.set(src,c);return c;};n.material=Array.isArray(n.material)?n.material.map(color):color(n.material);n.castShadow=false;});g.add(o);});}
 flushBoxes();
 const monitor=new THREE.Group();monitor.name='AR_Engineering_Monitor';
 const monitorCase=new THREE.Mesh(new THREE.BoxGeometry(2.76,1.40,.11),m(0x171a1e,.48,.45));monitor.add(monitorCase);
 const monitorFace=new THREE.Mesh(new THREE.PlaneGeometry(2.60,1.24),new THREE.MeshBasicMaterial({color:0x13191e,side:THREE.DoubleSide}));monitorFace.position.z=-.061;monitor.add(monitorFace);
 const foot=new THREE.Mesh(new THREE.BoxGeometry(.10,.65,.12),steel);foot.position.set(0,-1.02,0);monitor.add(foot);
 const stand=new THREE.Mesh(new THREE.BoxGeometry(.76,.055,.48),black);stand.position.set(0,-1.345,0);monitor.add(stand);showScene.add(monitor);monitor.visible=false;
 const screenPanel=$('apxPanel');const projectV=new THREE.Vector3();const status=document.createElement('div');status.style.cssText='position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:6000;color:#fff;background:#1b2028;padding:9px 14px;font:600 12px system-ui;border:1px solid #626b74;pointer-events:none';document.body.appendChild(status);
 let monitorRectKey='';
 function positionMonitor(x){
   sc.updateMatrixWorld(true);let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
   for(const dx of [-1.30,1.30])for(const dy of [-.62,.62]){
     projectV.set(x+dx,1.38+dy,1.85-.067).project(sc);
     const px=(projectV.x*.5+.5)*innerWidth,py=(-projectV.y*.5+.5)*innerHeight;
     l=Math.min(l,px);r=Math.max(r,px);t=Math.min(t,py);b=Math.max(b,py);
   }
   const left=Math.max(8,Math.min(innerWidth-16,l)),top=Math.max(64,Math.min(innerHeight-10,t));
   const values=[left,top,Math.max(1,Math.min(innerWidth-8,r)-left),Math.max(1,Math.min(innerHeight-10,b)-top)].map(Math.round);
   const key=values.join(',');if(key===monitorRectKey)return;monitorRectKey=key;
   ['x','y','w','h'].forEach((k,i)=>root.style.setProperty('--monitor-'+k,values[i]+'px'));
 }
 const pos=new THREE.Vector3(),target=new THREE.Vector3(),smoothTarget=new THREE.Vector3();let ready=false,lastPage='',lastTeam=-1,turn=0,zoomPulse=0,lastTime=performance.now();
 function renderPaddock(){
  if(state!==ST.TITLE||!mainPages.has(apx.screen)||document.body.classList.contains('hudEdit')){ready=false;status.style.display='none';return false;}
  upgradeShowCrew();buildShowCars();status.style.display=showCars.length?'none':'block';status.textContent=window.__APEX_MODEL_DIAG.f26==='failed'?'Falha ao preparar modelo modular. Recarregue a página.':'Preparando carro modular…';
  const page=apx.screen, t=performance.now(),dt=Math.min(.08,Math.max(.001,(t-lastTime)/1000));lastTime=t;
  const x=bayX(selectedTeam), setup=page==='garage';const teamChanged=lastTeam!==selectedTeam;if(teamChanged){zoomPulse=1;lastTeam=selectedTeam;} zoomPulse*=Math.exp(-2.8*dt);
  if(page==='menu'){turn+=dt*.095;pos.set(x+3.1+Math.sin(turn)*.65,1.92,14.2);target.set(x,.99,0);sc.fov=35;}
  else if(page==='teams'){pos.set(x+1.65,1.48,8.6-zoomPulse*.18);target.set(x,.85,0);sc.fov=41;}
  else if(page==='tracks'){pos.set(x+4.0,2.1,12.5);target.set(x,.8,-1);sc.fov=45;}
  else {const ck=cockpitCfg();pos.set(x,ck.eye+.06,ck.back-.16);target.set(x,1.12,2.8);sc.fov=58;}
  // Shift framing to the right in exterior screens; cockpit stays centered.
  const W=innerWidth,H=innerHeight;sc.aspect=W/H;if(!setup&&W>800)sc.setViewOffset(W,H,-W*.18,0,W,H);else sc.clearViewOffset();sc.updateProjectionMatrix();
  const k=ready && !(setup&&lastPage!==page)?1-Math.exp(-2.45*dt):1;sc.position.lerp(pos,k);smoothTarget.lerp(target,k);sc.lookAt(smoothTarget);ready=true;lastPage=page;monitor.visible=setup;monitor.position.set(x,1.38,1.85);if(setup)positionMonitor(x);
  const lightX=setup?x:smoothTarget.x;spot.position.set(lightX-2.6,4.25,3.6);spot.target.position.set(lightX,.55,.1);rim.position.set(lightX+2.9,3.4,-2.7);interior.position.set(lightX,4.1,-1.1);
  // Permanent garage models: no reparenting of race cars or previous model.
  for(let i=0;i<showCars.length;i++){const c=showCars[i];c.group.visible=Math.abs(bayX(i)-smoothTarget.x)<26;c.group.visible=c.group.visible||i===selectedTeam;const p=c._apxModularParts;if(i===selectedTeam&&p){if(p.frontFlap)p.frontFlap.node.rotation.x=p.frontFlap.rotation.x+((SETUP.fw-6)/5)*.135;if(p.rearFlap)p.rearFlap.node.rotation.x=p.rearFlap.rotation.x+((SETUP.rw-6)/5)*.105;}}
  const w=player.car.wheel,old=setup&&w?{parent:w.parent,position:w.position.clone(),rotation:w.quaternion.clone(),scale:w.scale.clone(),visible:w.visible}:null;
  try{if(setup&&w){showScene.add(w);const ck=cockpitCfg();w.position.set(x+ck.wheel[0],ck.wheel[1],ck.wheel[2]);w.scale.setScalar(ck.ws);w.rotation.set(0,0,0);w.visible=true;}renderer.setRenderTarget(null);const exposure=renderer.toneMappingExposure;try{renderer.toneMappingExposure=.85;renderer.render(showScene,sc);}finally{renderer.toneMappingExposure=exposure;}return true;}
  finally{if(old){if(old.parent)old.parent.add(w);else showScene.remove(w);w.position.copy(old.position);w.quaternion.copy(old.rotation);w.scale.copy(old.scale);w.visible=old.visible;}}

 }
 window.__apxShowroomRender=renderPaddock;
 window.__v66ShowroomActive=()=>mainPages.has(apx.screen)&&!document.body.classList.contains('hudEdit');
 const oldRender=apxRender;
 const btn=(a,label,primary=false)=>`<button class="v6btn${primary?' primary':''}" data-v6-act="${a}">${label}${primary?'<span>→</span>':''}</button>`;
 const stat=(label,v)=>`<div class="v6stat">${label}<b>${v}</b><div class="v6bar"><i style="width:${v}%"></i></div></div>`;
 const trace=(f)=>`<svg viewBox="0 0 96 60" aria-hidden="true"><path d="${f.d}" fill="none" stroke="#52595e" stroke-width="5" stroke-linejoin="round"/><path d="${f.d}" fill="none" stroke="#edf0f1" stroke-width="1.8" stroke-linejoin="round"/><path class="v6trace" d="${f.d}" pathLength="100" fill="none" stroke="#a7cbb9" stroke-width="2.5"/></svg>`;
 apxRender=function(){
  if(state!==ST.TITLE||!mainPages.has(apx.screen)){meta.style.display='none';return oldRender();}
  const page=apx.screen,t=TEAM_DEF[selectedTeam],trk=TRACKS[TRACK_IDX];root.dataset.page=page;root.style.setProperty('--team',t.css);
  $('apxNav').innerHTML='<div class="apxLogo" data-go="menu"><i></i><span>APEX RUSH</span></div>'+[['Paddock','menu'],['Equipes','teams'],['Circuito','tracks'],['Garagem','garage'],['Resultados','results'],['Campeonato','champ'],['Config','settings']].map(([n,k])=>`<button data-go="${k}" class="${k===page?'on':''}">${n}</button>`).join('');
  meta.style.display=page==='tracks'?'none':'block';meta.innerHTML=`<span>APEX RUSH / ${page==='menu'?'PADDOCK CAM':page==='teams'?'PIT LANE CAM':'ONBOARD CAM'}</span><b>${page==='menu'?'TEMPORADA 2026':esc(t.name)}</b>`;
  let h='';
  if(page==='menu')h=paddockScreen({team:t,track:trk,teams:TEAM_DEF,laps:LAPS});
  if(page==='teams')h=teamsScreen({team:t,teams:TEAM_DEF,index:selectedTeam});
  if(page==='tracks')h=circuitsView();
  if(page==='garage')h=garageScreen({team:t,track:trk,setup:garageSetupState(),compounds:COMP_N.map((name,i)=>({name,color:TYRE[i].col})),compound:tyreIdx,mode,laps:LAPS,qualiLabel:['Q1/Q2/Q3 · 8/6/5 min','Q1/Q2/Q3 · 5/4/3 min','Volta lançada'][qualiMode],engineering:engineeringView(mode)});
  $('apxPanel').innerHTML=h;
 };
 function selectTeam(i){selectedTeam=(i+TEAM_DEF.length)%TEAM_DEF.length;applyTeamToPlayer();cfgSave();apxRender();}
 function blackout(title,sub,fn){if(busy)return;busy=true;fade.querySelector('strong').textContent=title;fade.querySelector('span').textContent=sub;fade.classList.add('on');setTimeout(()=>{try{fn();}catch(e){console.error('[V6] transição',e);showMsg('Falha ao iniciar sessão',3);}finally{fade.classList.remove('on');busy=false;}},1700);}
 function spreadSessionAI(){
  const shuffled=ais.slice();for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
  const parkedTeams=new Set([selectedTeam]);let onTrack=0;
  for(const a of shuffled){
   if(QUALI.active&&(QUALI.phase==='break'||QUALI.eliminated.has(a.name))){a.dist=PITL.boxes[a.teamIndex];a.lat=PIT_SIDE*(PIT_LC+1.15);a.v=0;a.latV=0;a.pitting=true;a.boxDone=true;a.pitT=0;a.react=0;a.wantPit=false;placeAI(a);continue;}
   const park=parkedTeams.size<4 && !parkedTeams.has(a.teamIndex) && (parkedTeams.size===1 || Math.random()<.72);
   a.finished=false;a.finishTime=0;a.react=0;a.pitT=0;a.wantPit=false;a.latV=0;
   if(park){parkedTeams.add(a.teamIndex);a.dist=PITL.boxes[a.teamIndex];a.lat=PIT_SIDE*(PIT_LC+1.15);a.v=0;a.pitting=true;a.boxDone=true;a.pitBox=a.teamIndex;a._pl=Math.abs(a.lat);a.react=4+Math.random()*23;}
   else{const slot=(onTrack++ + .25+Math.random()*.5)/ais.length; a.dist=mod(PITL.B0+120+slot*(L-(PITL.B0-PITL.A0)-240),L);a.lat=(Math.random()-.5)*Math.min(HW,5);a.v=Math.max(12,Math.min(a.vcap*.73,RL.vaAt(a.dist)*.78));a.pitting=false;a.boxDone=false;a._pl=null;}
   placeAI(a);a._v66LapStart=null;a._v66Best=Infinity;a._v66LapIndex=Math.floor(a.dist/L);
  }
 }
 function spawnBox(kind){const p=player,d=PITL.boxes[selectedTeam],lat=PIT_SIDE*(PIT_LC+1.15);sampleTrack(d,T);p.x=T.x+T.nx*lat;p.z=T.z+T.nz*lat;p.h=Math.atan2(T.tx,T.tz);p.dist=d;p.s=mod(d,L);p.lat=lat;p.idx=nearestIndex(p.x,p.z);p.cp=Math.min(NSEC-1,Math.floor(p.s/L*NSEC));p.lap=0;p.boxDone=true;p.inBox=true;p.inLim=true;p.vx=p.vz=p.vf=p.vl=p.v=p.steer=p.yawR=0;p.pitT=0;p.finished=false;p._pitDuration=0;p._throttleFiltered=p._brakeFiltered=0;closePitOverlay();hideMechanics();camYaw=p.h;started=true;countT=4;lightsHideT=0; $('lights').className='hidden';for(const m of gantryLights)m.material=matLightOff;window.__apxPitSession={kind,timeLeft:kind==='practice'?1500:null,endRequested:false,parked:false};spreadSessionAI();pitBtn.classList.remove('hidden','request');pitBtn.textContent='ENCERRAR NO BOX';radio('Saia do box e siga o limite de 80 km/h.','info',7);}
 window.__apxSpawnTimedBox=spawnBox;window.__apxSpreadTimedAI=spreadSessionAI;
 function launch(){if(apxNet.connected||apxNet.raceStarted){apxNetShowPanel(true);return;}if(!f26Template||!f26Template.userData.apxModularF1||!player.car.glbModel?.userData.apxModularF1||!ais.every(a=>a.car.glbModel?.userData.apxModularF1)){showMsg('MODELO MODULAR AINDA INDISPONÍVEL · aguarde o carregamento ou recarregue a página',4);return;}const chosen=mode;audio.init();blackout('EM DIREÇÃO À PISTA…',chosen==='race'?'Largada no grid':'Saindo do box da equipe',()=>{window._champRace=false;apx.champBack=false;raceMode=chosen;if(chosen!=='quali'){QUALI.active=false;const b=$('qualiBanner');if(b)b.style.display='none';}apxStart(chosen==='quali'?'quali':'race');if(state!==ST.PLAYING)return;if(chosen==='practice'){raceMode='practice';spawnBox(chosen);}else if(chosen==='race')window.__apxV6RaceReturn=!apxNet.connected;});}
 document.addEventListener('click',e=>{if(!root.contains(e.target)||state!==ST.TITLE||busy)return;const el=e.target.closest('[data-v6-act],[data-v6-team],[data-v6-track],[data-v6-mode]');if(!el)return;const d=el.dataset;if(d.v6Team!=null)return selectTeam(+d.v6Team);if(d.v6Track!=null){apx.trackSel=+d.v6Track;const top=$('apxPanel').scrollTop,inner=root.querySelector('.ar-tracklist')?.scrollTop||0;apxRender();$('apxPanel').scrollTop=top;const list=root.querySelector('.ar-tracklist');if(list)list.scrollTop=inner;root.querySelector('[data-v6-track="'+apx.trackSel+'"]')?.focus({preventScroll:true});return;}if(d.v6Mode){mode=d.v6Mode;return apxRender();}const a=d.v6Act;if(a==='prev'||a==='next')return selectTeam(selectedTeam+(a==='prev'?-1:1));if(a==='multi')return apxNetShowPanel(true);if(a==='launch')return launch();if(a==='confirmTrack'){if(apxNet.connected){apxNetShowPanel(true);return;}if(apx.trackSel===TRACK_IDX)return apxGo('garage');cfgSave();try{localStorage.setItem('apex_track',String(apx.trackSel));localStorage.setItem('apex_v6_resume',String(apx.trackSel));}catch(err){console.warn(err);return;}return blackout('CARREGANDO CIRCUITO…','Preparando a garagem',()=>{const u=new URL(location.href);u.searchParams.delete('room');u.searchParams.delete('track');history.replaceState(null,'',u.href);location.reload();});}if(a)return apxGo(a);});
 window.addEventListener('keydown',e=>{if(state!==ST.TITLE||busy||!mainPages.has(apx.screen)||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;if(e.key==='Escape'){const back={teams:'menu',tracks:'teams',garage:'tracks'}[apx.screen];if(back){e.preventDefault();apxGo(back);}}else if(apx.screen==='teams'&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();selectTeam(selectedTeam+(e.key==='ArrowLeft'?-1:1));}else if(apx.screen==='tracks'&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.key];apx.trackSel=(apx.trackSel+delta+TRACKS.length)%TRACKS.length;const top=$('apxPanel').scrollTop;apxRender();$('apxPanel').scrollTop=top;root.querySelector('[data-v6-track="'+apx.trackSel+'"]')?.focus({preventScroll:true});root.querySelector('[data-v6-track="'+apx.trackSel+'"]')?.scrollIntoView({block:'nearest'});}},true);
 const prevExtras=_extrasFrameFn;_extrasFrameFn=function(dt){if(prevExtras)prevExtras(dt);const q=window.__apxPitSession;pitBtn.classList.toggle('hidden',!q||q.kind==='quali'||state!==ST.PLAYING);if(!q||q.kind==='quali'||state!==ST.PLAYING||pitLeaving)return;if(q.endRequested){pitBtn.classList.add('request');pitBtn.textContent='BOX SOLICITADO';}if(q.kind==='practice'&&q.timeLeft>0){q.timeLeft=Math.max(0,q.timeLeft-simulationDt);const b=$('qualiBanner');if(b)b.style.display='flex';$('qualiSess').textContent='TL';$('qualiTimer').textContent=Math.floor(q.timeLeft/60)+':'+String(Math.floor(q.timeLeft%60)).padStart(2,'0');$('qualiInfo').textContent='Treino livre';if(q.timeLeft===0)requestBox();}if(q.parked){pitLeaving=true;const b=$('qualiBanner');if(b)b.style.display='none';if(QUALI.active)QUALI.active=false;blackout(q.kind==='race'?'RESULTADO DA CORRIDA':'DE VOLTA AO PADDOCK','Sessão encerrada no box',()=>{if(q.kind==='race'){window.__apxPitSession=null;window.__apxV6RaceReturn=false;state=ST.FINISHED;showUI();}else{const grid=q.kind==='quali'?QUALI_NEXT_GRID:null;apxSnapshot(q.kind);toMenu();if(grid)QUALI_NEXT_GRID=grid;apxGo('results');}pitLeaving=false;});}};
 // restart / menu cleanup, including old wrappers that call resetRace
 const prevMenu=toMenu;toMenu=function(){QUALI.active=false;QUALI.phase='idle';raceMode='race';const b=$('qualiBanner');if(b)b.style.display='none';pitBtn.classList.add('hidden');return prevMenu();};
 document.addEventListener('click',e=>{if(state!==ST.PAUSED||!window.__apxPitSession)return;const b=e.target.closest('#btnMenu,#btnRestart');if(!b)return;e.preventDefault();e.stopImmediatePropagation();if(b.id==='btnMenu'){toMenu();return;}mode=window.__apxPitSession.kind;state=ST.TITLE;apxGo('garage');showUI();launch();},true);
 try{const resume=localStorage.getItem('apex_v6_resume');if(resume!==null){localStorage.removeItem('apex_v6_resume');if(+resume===TRACK_IDX)apx.screen='garage';}}catch(e){}
 apxSync();
})();
// V6.6: consolidated menu/hud access, native engine scope.
(function(){
 const css=document.createElement('style');css.textContent=`
 #apx[data-page=teams],#apx[data-page=garage]{background:transparent!important}
 #apx[data-page=garage] .gl{background:linear-gradient(0deg,#080a0b30,transparent 25%)!important} #apx[data-page=teams] .gl{background:linear-gradient(90deg,#080a0bea,#080a0b75 30%,transparent 65%)!important}
 #apx[data-page=menu]{background:transparent!important} #apx[data-page=menu] .gl{background:linear-gradient(90deg,#080a0bed, #080a0b66 33%,transparent 65%)!important}
 #apx[data-page=garage] #apxPanel{left:var(--monitor-x,25vw)!important;top:var(--monitor-y,18vh)!important;width:var(--monitor-w,50vw)!important;height:var(--monitor-h,55vh)!important;bottom:auto!important;right:auto!important;max-width:none!important;box-sizing:border-box!important;transform:none!important;padding:clamp(8px,1.15vw,20px)!important;gap:6px!important;justify-content:flex-start!important;overflow:auto!important;background:linear-gradient(145deg,#212b32,#11171c)!important;border:1px solid #66737a!important;border-radius:4px!important;box-shadow:inset 0 0 18px #0004!important;scrollbar-width:thin}
 #apx[data-page=teams] .v6h,#apx[data-page=garage] .v6h{font-size:clamp(17px,2.1vw,32px)!important;line-height:1!important;margin:2px 0!important}
 #apx[data-page=teams] .v6btn,#apx[data-page=garage] .v6btn{padding:8px 11px!important;min-height:32px!important;font-size:10px!important}
 #apx[data-page=teams] .v6sub,#apx[data-page=garage] .v6sub{font-size:10px!important;line-height:1.35!important;margin:0!important}
 #apx[data-page=teams] .v6teamselect button{min-height:32px!important;padding:5px!important} #apx[data-page=garage] .v6setup{gap:4px!important;padding:6px!important} #apx[data-page=garage] .dlist{display:flex!important;flex-direction:column;gap:4px}
 #apx[data-page=teams] .v6stats{gap:5px 12px!important} #apx[data-page=teams] #v6BroadcastMeta,#apx[data-page=garage] #v6BroadcastMeta{display:none!important}
 body.apxOn #title,body.apxOn #teamSelect,body.apxOn #garage,body.apxOn #finish,body.apxOn #hud,body.apxOn #dash,body.apxOn #tower,body.apxOn #map{display:none!important}
 #pause:not(.hidden){display:flex!important;z-index:20000!important;pointer-events:auto!important} #hud #btnPause{pointer-events:auto!important;z-index:50!important} #v6PitReturn{display:none!important}
 body.racing #hud,body.racing #dash .cell,body.racing #tower .row,body.racing #map{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
 #v66PitCommands{position:fixed;right:15px;top:110px;z-index:12000;width:min(330px,92vw);padding:14px;background:#11161eef;color:#eee;border:1px solid #737d89;border-radius:8px;font:600 12px system-ui;display:none} #v66PitCommands.open{display:block} #v66PitCommands button{background:#252e37;color:white;border:1px solid #5e6874;padding:8px;margin:3px;cursor:pointer} #v66PitCommands button.sel{border-color:#fff;background:#414b55} #v66PitCommands p{margin:6px 0}
 @media(max-width:760px){#apx[data-page=garage] #apxPanel{left:8px!important;top:70px!important;width:calc(100vw - 16px)!important;height:min(65vh,520px)!important}}
 `;document.head.appendChild(css);
 const panel=document.createElement('div');panel.id='v66PitCommands';document.body.appendChild(panel);let tab='radio',category=0,focusIndex=0,answer='';
 const radioAnswer=document.createElement('div');radioAnswer.id='v67RadioAnswer';document.body.appendChild(radioAnswer);let answerTimer=0;
 const pct=n=>Math.round(clamp(Number(n)||0,0,1)*100);
 const seconds=t=>Number.isFinite(t)?t.toFixed(2)+' s':'sem referência';
 const questions=[
 ['tyres','Como estão meus pneus?',()=>{const w=tireWear4.map(pct),t=tireTemp4.map(x=>Math.round(x));return TYRE[player.comp].n+' · desgaste DE/DD/TE/TD: '+w.join('/ ')+'%. Temperaturas: '+t.join('/ ')+'°C. '+(Math.max(...w)>65?'Pense em parar.':Math.max(...t)>110?'Reduza a derrapagem para resfriar.':'Continue monitorando.');}],
 ['pace','Qual é meu ritmo?',()=>{const st=standings();const leader=st[0];const best=leader===player?bestLap:leader?._v66Best;return 'Sua melhor volta: '+fmtTime(bestLap)+'. '+(raceMode!=='race'&&Number.isFinite(best)&&Number.isFinite(bestLap)?'Diferença para referência: '+seconds(bestLap-best)+'. ':'')+'Volta atual: '+fmtTime(QUALI.active?(QUALI.laps.get(player.name)?.start!=null?clock-QUALI.laps.get(player.name).start:Infinity):raceTime-lapStart)+'.';}],
 ['ahead','Qual a diferença para o carro da frente?',()=>{if(raceMode!=='race')return 'Em treino/classificação, a posição é por tempo de volta. Consulte o ritmo.';const st=standings(),i=st.indexOf(player);if(i<=0)return 'Você está na liderança.';const a=st[i-1];return a.name+' · aproximadamente '+seconds(Math.max(0,a.dist-player.dist)/Math.max(15,Math.abs(player.vf||0),a.v||0))+'.';}],
 ['behind','Qual a diferença para o carro de trás?',()=>{if(raceMode!=='race')return 'Não há disputa de posição nesta sessão.';const st=standings(),i=st.indexOf(player),a=st[i+1];return a?a.name+' · aproximadamente '+seconds(Math.max(0,player.dist-a.dist)/Math.max(15,Math.abs(player.vf||0),a.v||0))+'.':'Não há adversário atrás na classificação.';}],
 ['damage','Tenho danos no carro?',()=>v610Diagnosis(player)],
 ['strategy','Quando devo parar?',()=>{const w=pct(Math.max(...tireWear4));if(v610Peak(player)>.3)return 'Box nesta volta para avaliar danos e pneus.';if(wet&&!TYRE[player.comp].rain)return 'Box nesta volta. Escolha pneus de chuva ou intermediários.';if(w>65)return 'Recomendamos box nesta volta. Desgaste máximo '+w+'%.';return 'Desgaste máximo '+w+'%. '+(raceMode==='race'?'Restam '+Math.max(0,LAPS-player.lap+1)+' voltas. ':'')+'Sem necessidade imediata de parada.';}],
 ['weather','Como estão as condições da pista?',()=> 'Chuva: '+Math.round(weather.rain*100)+'%. Umidade da pista: '+Math.round(weather.water*100)+'%. '+weather.forecast()],
 ['ers','Quanto ERS tenho?',()=> 'ERS disponível: '+pct(player.ers)+'%. '+(player.ers<.25?'Economize energia.':'Energia disponível para ataque.')],
 ['fuel','Quanto combustível resta?',()=> 'Ainda não há simulação de consumo de combustível nesta versão.'],
 ['position','Qual é minha posição?',()=>{const st=standings();return 'P'+(st.indexOf(player)+1)+' de '+st.length+'. '+(raceMode==='race'?'Volta '+player.lap+' de '+LAPS:'Melhor volta: '+fmtTime(bestLap))+'.';}],
 ['flags','Qual a situação da pista?',()=>SC.active?'Safety car ativo. Respeite o ritmo e as regras de ultrapassagem.':'Safety car não está ativo. Observe o Race Control.']
 ];
 function reply(message){answer=message;radioAnswer.textContent='ENGENHEIRO · '+message;radioAnswer.classList.add('open');clearTimeout(answerTimer);answerTimer=setTimeout(()=>radioAnswer.classList.remove('open'),8500);wheelSt.radioT=clock+8;}
 function draw(){panel.innerHTML='<header><b>RÁDIO DA EQUIPE</b><button data-pit="close">×</button></header><div class="v67Tabs"><button data-tab="radio" class="'+(tab==='radio'?'sel':'')+'">PERGUNTAS</button><button data-tab="box" class="'+(tab==='box'?'sel':'')+'">ESTRATÉGIA / BOX</button></div>'+(tab==='radio'?'<div class="radio-categories">'+RADIO_CATEGORIES.map((c,i)=>'<button data-category="'+i+'" class="'+(i===category?'sel':'')+'">'+c.label+'</button>').join('')+'</div><div class="v67Questions">'+radioQuestions(questions,category).map(q=>'<button data-question="'+q[0]+'">'+q[1]+'</button>').join('')+'</div>':'<p>Composto da próxima parada</p>'+TYRE.map((t,i)=>'<button data-tyre="'+i+'" class="'+(window.__v66NextTyre===i?'sel':'')+'">'+t.n+'</button>').join('')+'<p>Mapa de motor</p>'+ENGINE_MAP.map((t,i)=>'<button data-engine="'+(i+1)+'" class="'+(engineMap===i+1?'sel':'')+'">'+t.label+'</button>').join('')+'<p><button data-pit="stop">SOLICITAR PARADA</button><button data-pit="cancel">CANCELAR BOX</button><button data-pit="end">ENCERRAR NO BOX</button></p>')+'<div class="v67Answer"></div><small>B · rádio / X · box · ←→ categorias · ↑↓ pergunta · Enter confirmar · Esc fechar</small>';panel.querySelector('.v67Answer').textContent=answer||'Aguardando sua solicitação.';mark();}
 function buttons(){return [...panel.querySelectorAll(tab==='radio'?'[data-question]':'[data-tyre],[data-engine],[data-pit]:not([data-pit="close"])')];}
 function mark(){const bs=buttons();focusIndex=clamp(focusIndex,0,Math.max(0,bs.length-1));bs.forEach((b,i)=>b.classList.toggle('keyfocus',i===focusIndex));}
 function openTab(which){mfd.setOpen(false);const isOpen=panel.classList.contains('open');if(isOpen&&tab===which){panel.classList.remove('open');return;}tab=which;focusIndex=0;draw();panel.classList.add('open');}
 panel.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.category!==undefined){category=+b.dataset.category;focusIndex=0;draw();return;}if(b.dataset.tab){tab=b.dataset.tab;focusIndex=0;draw();return;}if(b.dataset.question){const q=questions.find(q=>q[0]===b.dataset.question);if(q){try{reply(q[2]());}catch(err){reply('Dados ainda indisponíveis nesta sessão.');}draw();}return;}if(b.dataset.tyre!=null){window.__v66NextTyre=+b.dataset.tyre;draw();}else if(b.dataset.engine){engineMap=+b.dataset.engine;reply('Mapa de motor: '+ENGINE_MAP[engineMap-1].label);draw();}else if(b.dataset.pit==='stop'){wheelSt.box=true;reply('Box solicitado. Pare na marca da sua equipe.');panel.classList.remove('open');}else if(b.dataset.pit==='cancel'){wheelSt.box=false;window.__v66NextTyre=null;const q=window.__apxPitSession;if(q&&!q.parked)q.endRequested=false;reply('Pedido de box cancelado.');draw();}else if(b.dataset.pit==='end'){const q=window.__apxPitSession;if(q){q.endRequested=true;reply('Retorne ao seu box e pare.');}else reply('Encerramento no box disponível após a bandeirada.');panel.classList.remove('open');}else panel.classList.remove('open');});
 window.addEventListener('keydown',e=>{if(state!==ST.PLAYING||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName||''))return;const open=panel.classList.contains('open');if(keyAction(e.code)==='telem'&&e.code!=='KeyB'&&e.code!=='KeyX'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)mfd.toggle();return;}if(mfd.open&&['Escape','PageUp','PageDown'].includes(e.code)){e.preventDefault();e.stopImmediatePropagation();if(e.code==='Escape')mfd.setOpen(false);else if(!e.repeat)mfd.next(e.code==='PageUp'?-1:1);return;}if(e.code==='KeyX'||e.code==='KeyB'){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)openTab(e.code==='KeyB'?'radio':'box');return;}if(open&&['Escape','ArrowUp','ArrowDown','Enter','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();if(e.key==='Escape'){panel.classList.remove('open');return;}if(e.key==='ArrowLeft'||e.key==='ArrowRight'){if(tab==='radio')category=cycleCategory(category,e.key==='ArrowLeft'?-1:1);else tab='radio';focusIndex=0;draw();return;}if(e.key==='Enter'){if(!e.repeat)buttons()[focusIndex]?.click();return;}focusIndex=(focusIndex+(e.key==='ArrowDown'?1:-1)+buttons().length)%buttons().length;mark();buttons()[focusIndex]?.scrollIntoView({block:'nearest'});}},true);
 document.addEventListener('click',e=>{if(e.target.closest('#btnPause')){panel.classList.remove('open');mfd.setOpen(false);}},true);
 const radioCSS=document.createElement('style');radioCSS.textContent=`#v66PitCommands{max-height:72vh;overflow:auto;top:82px;width:min(365px,90vw);background:#111820f5;border-radius:4px;box-shadow:0 8px 25px #0006}#v66PitCommands header{display:flex;align-items:center;justify-content:space-between;letter-spacing:.12em}#v66PitCommands .v67Tabs{display:flex;margin:8px 0}#v66PitCommands .v67Tabs button{flex:1}#v66PitCommands .v67Questions{display:grid;gap:3px}#v66PitCommands .v67Questions button{text-align:left;margin:0;padding:7px 9px}#v66PitCommands button.keyfocus{outline:2px solid #d4e3ec;outline-offset:-2px}#v66PitCommands .v67Answer{padding:10px;margin:10px 0;border-left:3px solid #acc5ce;background:#242d34;line-height:1.4}#v67RadioAnswer{position:fixed;left:50%;bottom:22%;transform:translateX(-50%);max-width:min(570px,80vw);padding:12px 16px;color:#fff;background:#111820ec;border-left:4px solid #a6c6ce;z-index:11000;font:600 13px/1.5 system-ui;display:none;pointer-events:none}#v67RadioAnswer.open{display:block}`;document.head.appendChild(radioCSS);
 const origShow=showUI;showUI=function(){origShow();if(state!==ST.PLAYING){panel.classList.remove('open');radioAnswer.classList.remove('open');clearTimeout(answerTimer);answer='';mfd.setOpen(false);}};
 const oldPit=openPitOverlay;openPitOverlay=function(dur){oldPit(dur);if(Number.isInteger(window.__v66NextTyre)){selectPitCompound(window.__v66NextTyre);window.__v66NextTyre=null;}};
})();
// Avoid expensive postprocessing before sacrificing native resolution; no extra full-scene scans.
const v66SetQuality=setQuality;setQuality=function(q){v66SetQuality(q);if(q===2){post.on=false;}};setQuality(isTouch?0:(perfAuto?2:quality));
// V6.11: inexpensive compositing and consistent race HUD spacing.
const v611Style=document.createElement('style');v611Style.textContent=`
body.racing #hud,body.racing #tower,body.racing #tower .row,body.racing #map,body.racing #dash,body.racing #dash .cell,body.racing #apxRaceControlHud,body.racing #gfHud,body.racing #tyrePanel,body.racing #apxV14Panel,body.racing #radio,body.racing #wheelKeys{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;}
body.racing #map{background:rgba(9,14,22,.70)!important;border:1px solid #ffffff18;}
body.racing #cornerBanner{top:145px!important;}
body.racing #hud{top:34px!important;}
body.racing #tower{top:96px!important;}
body.racing #apxV14Panel{top:96px!important;right:12px!important;}
body.racing #gfHud{right:12px!important;bottom:220px!important;top:auto!important;}
body.racing #tyrePanel{right:12px!important;bottom:12px!important;top:auto!important;}
body.apxV16Off-data #gfHud,body.apxV16Off-data #tyrePanel,body.apxV16Off-data #altGraph,body.apxV16Off-data #apxV14Panel{display:none!important;visibility:hidden!important;}
body.apxV16Off-dash #dash{display:none!important;}
@media(max-width:760px){body.racing #cornerBanner{top:125px!important;}body.racing #tower{top:85px!important;}body.racing #gfHud{bottom:170px!important;}}
`;document.head.appendChild(v611Style);
// V10.4: UI module consumes actual engine state; no second simulation or render loop.
const mfdRoot=document.createElement('div');mfdRoot.id='apxMfd';document.body.appendChild(mfdRoot);
const mfd=createMfd(mfdRoot,{
 read(){const d=player._v610Damage,structural=damageState(player);
  const values=[Math.max(player.dmgL||0,player.dmgR||0),Math.max(...(d?.rear||[0,0])),Math.max(...(d?.floor||[0,0])),d?.pod[0]||0,d?.pod[1]||0,...(d?.wheel||[0,0,0,0])];
  const nextIndex=pitOverlay.classList.contains('active')?pitNextComp:window.__v66NextTyre;
  return {comp:TYRE[player.comp],next:Number.isInteger(nextIndex)?TYRE[nextIndex]:null,nextIndex,temps:tireTemp4,wear:tireWear4,pressure:d?.pressure||[1,1,1,1],damage:PARTS.map(([id],i)=>({id,value:values[i],lost:i===0?structural.frontLost:i===1?structural.rearLost:false})),pit:wheelSt.box,ers:player.ers,boost:player.boost,drs:player.drs,drsReady:player.drsZone&&player.drsElig,engine:ENGINE_MAP[engineMap-1]?.label||'—',brakeTemp,brakeBias,rain:weather.rain,water:weather.water,forecast:weather.forecast()};},
 choose(i){if(state!==ST.PLAYING||!TYRE[i])return;if(pitOverlay.classList.contains('active'))selectPitCompound(i);else window.__v66NextTyre=i;},
 box(){if(state!==ST.PLAYING)return;wheelSt.box=!wheelSt.box;if(!wheelSt.box){window.__v66NextTyre=null;const q=window.__apxPitSession;if(q&&!q.parked)q.endRequested=false;}radio(wheelSt.box?'Box solicitado. Pare na marca da sua equipe.':'Pedido de box cancelado.');},
 closeOther(){document.getElementById('v66PitCommands')?.classList.remove('open');}
});
const resetRaceBeforeMfd=resetRace;resetRace=function(...args){mfd.setOpen(false);window.__v66NextTyre=null;wheelSt.box=false;return resetRaceBeforeMfd(...args);};
// Engineering during the Q1/Q2 intervals. No changes while on track.
const qualiEngineering=document.createElement('section');qualiEngineering.id='arQualiEngineering';qualiEngineering.hidden=true;document.body.appendChild(qualiEngineering);
let qeRound=0,qeSecond=-1;
function canEditQualiEngineering(){return QUALI.active&&QUALI.phase==='break'&&state===ST.PLAYING&&!QUALI.eliminated.has(player.name)&&!apxNet.connected;}
function syncQualiEngineering(){if(!QUALI.active||QUALI.phase!=='break'||state!==ST.PLAYING){qualiEngineering.hidden=true;qeRound=0;return;}const sec=Math.ceil(QUALI.breakLeft);if(qeRound!==QUALI.session){qeRound=QUALI.session;qeSecond=-1;qualiEngineering.innerHTML='<strong>ENGENHARIA · Q'+QUALI.session+'</strong><div id="arQualiWeather"></div><div id="arQualiTimes"></div>'+(canEditQualiEngineering()?'<div class="ar-library-row"><select id="arQualiPreset" aria-label="Preset">'+presetOptions(trackPreset(TRACKS[TRACK_IDX].n,'quali',weather.water>=.18))+'</select><button data-qengine="preset">Aplicar setup</button></div><div class="ar-library-row"><select id="arQualiCompound" aria-label="Composto">'+COMP_N.map((n,i)=>'<option value="'+i+'" '+(i===player.comp?'selected':'')+'>'+n+'</option>').join('')+'</select><button data-qengine="tyre">Montar pneus novos</button></div><div id="arQualiStatus" role="status"></div>':'<p>Eliminado · acompanhe as condições da próxima etapa.</p>');const prev=QUALI.rounds.at(-1);if(prev){const times=prev.order.slice(0,12).map((n,i)=>`${i+1}. ${n} · ${Number.isFinite(prev.times[n])?fmtTime(prev.times[n]):'SEM TEMPO'}`).join(' | ');$('arQualiTimes').textContent='Q'+prev.session+' · '+times;}}qualiEngineering.hidden=false;if(sec!==qeSecond){qeSecond=sec;$('arQualiWeather').innerHTML=weatherPanel(weatherView(weather,'quali',true));}}
window.__apxQualiEngineering=syncQualiEngineering;
maintenance.every(syncQualiEngineering,500);
qualiEngineering.addEventListener('click',e=>{const b=e.target.closest('[data-qengine]');if(!b||!canEditQualiEngineering())return;if(b.dataset.qengine==='preset'){const p=engineeringPreset($('arQualiPreset').value,'quali',weather);if(!p)return;applyEngineeringSetup(p.setup);$('arQualiStatus').textContent='Aplicado: '+p.label;}else if(b.dataset.qengine==='tyre'){const c=Number($('arQualiCompound').value);if(!Number.isInteger(c)||!TYRE[c])return;player.comp=tyreIdx=pitNextComp=c;player.wear=0;tireWear4.fill(0);tireTemp4.fill(65);player.tyreTemp=.35;player.stintLap=0;player.w55=player.w80=false;syncCompoundVisualsForRacer(player);cfgSave();$('arQualiStatus').textContent='Pneus novos: '+COMP_N[c];}});
window.__APEX_RUSH_VERSION__='V12.12 Engineering Garage Alpha';
resetRace();showUI();window.__apxModuleComplete=true;last=performance.now();requestAnimationFrame(frame);
/*<END>*/
