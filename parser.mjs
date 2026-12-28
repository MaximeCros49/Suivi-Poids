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
  const full=pages.join('\n').replace(/\u00a0/g,' ');
  // Statistique 1 and 2 are independent cumulative windows. Neither label
  // guarantees that its count refers to the current individual sample.
  const currentBlock=/Échantillonnage\s*\(([^)]*)\)\s*:\s*([\s\S]*?)(?=Valeurs\s+individuelles)/i.exec(full);
  const normalizePeriod=v=>v.replace(/\s+/g,'').toLowerCase();
  const period=currentBlock?normalizePeriod(currentBlock[1]):null;
  const summary=currentBlock?.[2]||'';
  const sections=[...full.matchAll(/\bStatistique\s+([12])\b([\s\S]*?)(?=\bStatistique\s+[12]\b|(?:Équipement|Equipement)|$)/gi)];
  const countsIn=t=>[...t.matchAll(/\bn\s*=\s*(\d+)/gi)].map(m=>Number(m[1]));
  const exact=sections.filter(m=>{
    const window=/^\s*\(([^)]*)\)/.exec(m[2]);
    const one=/\b1\s+[ÉE]chantillon\s*\(s\)/i.test(m[2]);
    return one&&(period?window&&normalizePeriod(window[1])===period:!window);
  });
  const counts=[...countsIn(summary),...exact.flatMap(m=>countsIn(m[2]))];
  if(!period&&!sections.length)counts.push(...countsIn(full));
  if(counts.some(n=>n!==found.length))throw Error('Rapport incomplet : '+found.length+' pesées individuelles extraites, '+[...new Set(counts)].join(' / ')+' indiquées pour cet échantillon. Vérifie le PDF.');

  // When neither of the cumulative windows describes the sample, verify the
  // local summary (mean, SD, bounds and count/percentage ratios). The fixed
  // nominal and tolerance thresholds aren't used to classify these checks.
  const calculated=stats(found);
  const numeric='(\\d+(?:[.,]\\d+)?)';
  const toNumber=s=>Number(s.replace(',','.'));
  const roundedMatches=(value,printed)=>{
    const digits=(printed.split(/[.,]/)[1]||'').length;
    return Number.isFinite(value)&&Math.abs(value-toNumber(printed))<=.5*10**(-digits)+1e-7;
  };
  const error=label=>Error('Rapport incohérent : '+label+' ne correspond pas aux '+found.length+' pesées individuelles extraites. Vérifie le PDF.');
  const first=new RegExp('^\\s*\\S+\\s+'+numeric+'\\s*%\\s*'+numeric+'\\s*g\\b','i').exec(summary);
  if(first&&!roundedMatches(calculated.avg,first[2]))throw error('la moyenne');
  for(const [label,value] of [['s',calculated.sd],['Min',calculated.min],['Max',calculated.max],['R',calculated.max-calculated.min]]){
    const row=new RegExp('(?:^|\\n)\\s*'+label+'\\s+'+numeric+'\\s*%\\s*'+numeric+'\\s*g\\b','i').exec(summary);
    if(row&&value!==null&&!roundedMatches(value,row[2]))throw error(label==='s'?'l’écart-type':label==='R'?'l’étendue':label==='Min'?'le minimum':'le maximum');
  }
  for(const row of summary.matchAll(/<\s*T[12]\s*-\s*(\d+)\s+(\d+(?:[.,]\d+)?)\s*%/gi)){
    const count=Number(row[1]);
    if(count>found.length||!roundedMatches(100*count/found.length,row[2]))throw error('le nombre de pesées (pourcentages de l’échantillon)');
  }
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
