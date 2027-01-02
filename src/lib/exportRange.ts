/** Strict, one-based page ranges such as 1,3-5; output preserves carousel order. */
export function parseExportRange(value:string,count:number):{indices:number[];error:string|null}{
 const raw=value.trim();
 if(!raw)return{indices:Array.from({length:count},(_,i)=>i),error:null};
 const pages=new Set<number>();
 for(const part of raw.split(",")){
  const m=part.trim().match(/^(\d+)(?:\s*[-–—~]\s*(\d+))?$/);
  if(!m)return{indices:[],error:"1, 3-5 형식으로 입력하세요."};
  const a=Number(m[1]),b=m[2]?Number(m[2]):a;
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<1||b<a||b>count)return{indices:[],error:"1~"+count+"번 사이의 올바른 범위를 입력하세요."};
  for(let n=a;n<=b;n++)pages.add(n-1);
 }
 return{indices:[...pages].sort((a,b)=>a-b),error:null};
}
