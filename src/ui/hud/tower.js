// Real race snapshots only. Reuse one node per position; no timers or listeners.
export function createTower(root) {
  const doc = root.ownerDocument, rows = [];
  function text(node, value) { const s=String(value ?? '—'); if(node.textContent!==s) node.textContent=s; }
  function color(node, prop, value) { if(node.dataset[prop]!==value){node.dataset[prop]=value;node.style[prop]=value;} }
  function add() {
    const row=doc.createElement('div'); row.className='row';
    const cells=['p','c','n','t','g'].map(c=>{const n=doc.createElement('span'); n.className=c; row.append(n); return n;});
    root.append(row); const item={row,cells}; rows.push(item); return item;
  }
  return {
    update(snapshot, mode) {
      const label=mode==='race'?'CORRIDA':mode==='quali'?'CLASSIFICAÇÃO':mode==='practice'?'TREINO LIVRE':'CLASSIFICAÇÃO';
      if(root.dataset.title!==label) root.dataset.title=label;
      snapshot.forEach((r,i)=>{const {row,cells:[p,c,n,t,g]}=rows[i]||add();
        if(row.hidden) row.hidden=false; row.classList.toggle('me',!!r.me);
        text(p,r.position); color(c,'backgroundColor',r.color); text(n,r.name); text(t,r.compound); color(t,'color',r.compoundColor); text(g,r.gap);
      });
      for(let i=snapshot.length;i<rows.length;i++) if(!rows[i].row.hidden) rows[i].row.hidden=true;
    },
    dispose(){for(const {row} of rows) row.remove(); rows.length=0; delete root.dataset.title;}
  };
}
