export const TARGET=334.5, LOW=326.5, HIGH=342.5;
export const classify=v=>v<LOW?'low':v>HIGH?'high':'ok';
export function parsePages(pages){
  const found=[]; let within=false, header=false, seenSection=false;
  for(const page of pages){
    const text=page.replace(/\u00a0/g,' ');
    const heading=/Valeurs\s+individuelles/i.exec(text);
    let section='';
    if(heading){header=true;within=true;seenSection=true;section=text.slice(heading.index+heading[0].length);}
    else if(within && !/Statistique\s+[12]/i.test(text)){section=text;}
    else {within=false;continue;}
    const end=/\b(?:Tendance|Statistique\s+[12]|Équipement|Equipement|Histogramme)\b/i.exec(section);
    if(end){section=section.slice(0,end.index);within=false;}
    // Numbered weights only; report footer, summary, graph and nominal are excluded.
    for(const m of section.matchAll(/(?:^|\s)(\d{1,6})\s*(?:\.\s*){2,}(\d+(?:[.,]\d+)?)\s*g\b/gim)){
      const id=Number(m[1]), weight=Number(m[2].replace(',','.'));
      if(!Number.isFinite(weight)||weight<=0) throw Error('Une pesée du rapport est invalide.');
      found.push({id,weight});
    }
  }
  if(!header||!seenSection||!found.length)throw Error('Aucune valeur individuelle reconnue. Importe un rapport d’échantillonnage PDF avec des pesées textuelles.');
  found.sort((a,b)=>a.id-b.id);
  if(found.some((p,i)=>p.id!==i+1))throw Error('Les numéros de pesée sont manquants ou en double. Impossible de garantir une analyse complète.');
  const full=pages.join('\n');
  // Statistique 1 can aggregate multiple samples (e.g. 149); only
  // Statistique 2 describes the current sample and its individual weights.
  const sections=[...full.matchAll(/\bStatistique\s+([12])\b([\s\S]*?)(?=\bStatistique\s+[12]\b|\b(?:Équipement|Equipement)\b|$)/gi)];
  const current=sections.filter(m=>m[1]==='2').flatMap(m=>[...m[2].matchAll(/\bn\s*=\s*(\d+)/gi)].map(n=>Number(n[1])));
  const single=sections.filter(m=>m[1]==='1'&&/\b1\s+[ÉE]chantillon\s*\(s\)/i.test(m[2])).flatMap(m=>[...m[2].matchAll(/\bn\s*=\s*(\d+)/gi)].map(n=>Number(n[1])));
  const counts=current.length?current:sections.length?single:[...full.matchAll(/\bn\s*=\s*(\d+)/gi)].map(n=>Number(n[1]));
  if(counts.some(n=>n!==found.length))throw Error('Rapport incomplet : '+found.length+' pesées individuelles extraites, '+counts.join(' / ')+' indiquées pour l’échantillon. Vérifie le PDF.');
  const product=full.match(/\bCDD\s*\d+\b/i)?.[0]||'CDD';
  const date=full.match(/\b\d{2}\/\d{2}\/\d{4}\s*-\s*\d{2}:\d{2}/)?.[0]||'';
  const lot=full.match(/\b(?:NO\s+LOT|N[°º]\s*LOT)\s*([\w-]+)/i)?.[1]||'';
  return {values:found,product,date,lot};
}
export function stats(values){
  const n=values.length, weights=values.map(p=>p.weight), avg=weights.reduce((a,b)=>a+b,0)/n;
  const sd=n>1?Math.sqrt(weights.reduce((a,b)=>a+(b-avg)**2,0)/(n-1)):null;
  const count={low:0,ok:0,high:0}; weights.forEach(v=>count[classify(v)]++);
  return {n,avg,sd,min:weights.reduce((a,b)=>Math.min(a,b)),max:weights.reduce((a,b)=>Math.max(a,b)),count};
}
