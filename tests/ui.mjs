import assert from 'node:assert/strict';
import {createTower} from '../src/ui/hud/tower.js';
const doc={createElement(){return {ownerDocument:doc,children:[],dataset:{},style:{},textContent:'',hidden:false,classList:{toggle(){}},append(n){n.parent=this;this.children.push(n)},remove(){this.parent.children=this.parent.children.filter(x=>x!==this)}}}};
const root=doc.createElement('div'),tower=createTower(root), row={position:1,me:true,color:'#ff792e',name:'Jogador',compound:'S',compoundColor:'#f00',gap:'V1/3'};
tower.update([row,{...row,position:2,name:'IA'}],'race');assert.equal(root.children.length,2);const first=root.children[0];assert.equal(first.children[2].textContent,'Jogador');
tower.update([{...row,gap:'BOX'}],'quali');assert.equal(root.children[0],first);assert.equal(first.children[4].textContent,'BOX');assert.equal(root.children[1].hidden,true);assert.equal(root.dataset.title,'CLASSIFICAÇÃO');
tower.update([row,row],'practice');assert.equal(root.children[1].hidden,false);tower.dispose();assert.equal(root.children.length,0);console.log('OK: torre reutiliza nós, atualiza dados, oculta linhas extras e descarta recursos.');
