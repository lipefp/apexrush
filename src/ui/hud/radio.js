// Presentation grouping; engine callbacks stay the single source for radio answers.
export const RADIO_CATEGORIES=[{label:'Carro',ids:['tyres','damage','ers','fuel']},{label:'Ritmo',ids:['pace','ahead','behind','position']},{label:'Sessão',ids:['strategy','weather','flags']}];
export function radioQuestions(questions,category){const ids=RADIO_CATEGORIES[category]?.ids||[];return ids.map(id=>questions.find(q=>q[0]===id)).filter(Boolean);}
export function cycleCategory(index,delta){return (index+delta+RADIO_CATEGORIES.length)%RADIO_CATEGORIES.length;}
