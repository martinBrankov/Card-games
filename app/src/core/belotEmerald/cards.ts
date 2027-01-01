const icons: Record<string,string> ={
 share:'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',
 home:'M3 10.5 12 3l9 7.5M5 9v11h5v-6h4v6h5V9',
 menu:'M3 6H21M3 12H21M3 18H21',
 sound:'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q26 12 19 19',
 mute:'M3 9H7L12 5V19L7 15H3ZM16 9L22 15M22 9L16 15',
 full:'M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15',
 shrink:'M4 9H9V4M15 4V9H20M20 15H15V20M9 20V15H4',
 history:'M3 5V10H8M3.3 10A9 9 0 1 1 4.5 17M12 7V12L15.5 14',
 hint:'M9 17Q9 15 7 13A7 7 0 1 1 17 13Q15 15 15 17ZM10 21H14',
 close:'M6 6L18 18M6 18L18 6',
 play:'M7 4L20 12L7 20Z', renew:'M4 4V10H10M4 10A8.4 8.4 0 1 1 5 17',
 rules:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
 win:'M6 4H18V9Q18 15 12 16Q6 15 6 9ZM6 6H2Q2 12 7 12M18 6H22Q22 12 17 12M12 16V20M8 21H16'
}
export function icon(id: string){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[id]+'"/></svg>'}
export const suits=['C','D','H','S'], suitNames=['Спатия','Каро','Купа','Пика','Без коз','Всичко коз'],ranks=['7','8','9','10','J','Q','K','A']
export const rank=(c: string)=>c.slice(0,-1), suit=(c: string)=>c.slice(-1), red=(s: string)=>'HD'.includes(s)
export const label=(c: string)=>rank(c)+' '+suitNames[suits.indexOf(suit(c))]
const pip=(s: string,x: number,y: number,w: number,flip=false)=>'<use href="#'+s+'" transform="translate('+x+' '+y+') scale('+w/100+') '+(flip?'rotate(180)':'')+' translate(-50 -50)"/>'
export function symbol(s: string){return '<svg viewBox="0 0 100 100" fill="'+(red(s)?'#e13446':'currentColor')+'">'+pip(s,50,50,98)+'</svg>'}
function royal(r: string,s: string){
 const king=r==='K',queen=r==='Q',gold='#eab14c',dark='#122642',robe=red(s)?'#bf2637':'#224983'
 return `<g stroke="${dark}" stroke-width="1" stroke-linejoin="round">
 <path fill="${robe}" d="M25 81V63L41 51H59L75 66V81Z"/>
 <path d="M25 62L34 56 70 81H57Z" fill="${gold}"/><path d="M65 56L75 62V81H70L55 70Z" fill="#c92b3e"/>
 <path d="M25 70L42 81H25ZM68 59L73 63 68 72 63 68Z" fill="${gold}"/>
 <path fill="${queen?'#e1a346':dark}" d="M34 55Q30 49 37 29L62 30Q69 44 66 59L52 55L50 62Z"/>
 <path d="M41 32L58 34V51L50 59L39 49L37 41Z" fill="#ffdeb4"/>
 <path d="M40 39Q43 37 47 39M41 41H45M42 42H44M43 43L40 46H44M42 49H47" fill="none"/>
 <path d="M54 33Q52 41 59 44L55 54 62 55 64 43 60 33Z" fill="${queen?gold:dark}"/>
 ${king?'<path d="M39 48Q46 45 51 49L56 43L56 54L47 67L39 55L43 51H48Z" fill="#14233d"/><path d="M47 61L51 53M52 60L56 51" stroke="#f9d99d"/>':''}
 ${r==='J'?'<path d="M33 35L32 29Q54 16 65 25L68 34L56 30Z" fill="#b82339"/>':'<path d="M36 34L31 19 42 25 48 15 54 24 65 18 61 34Z" fill="#edb641"/>'}
 <path d="M34 31L62 28V34L35 37Z" fill="#ffd46a"/>
 <path d="M46 32L50 29L54 32L50 35Z" fill="#ba1930"/>
 <path d="M32 58L66 81M64 60L71 65" stroke="#fff1cd" stroke-width="2"/>
 <path d="M28 52V79M25 47L28 38L31 47L28 54Z" fill="${gold}"/>
 </g>`
}
/** The same deck for very narrow columns („Паяк“): the rank and the suit as big as the width allows, side by side over one big suit or the figure. */
export function bigCard(c: string){
 const r=rank(c),s=suit(c),color=red(s)?'#dc233d':'#111f30'
 const index=`<text x="${r==='10'?29:28}" y="48" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="58" ${r==='10'?'textLength="52" lengthAdjust="spacingAndGlyphs"':''}>${r}</text>${pip(s,76,28,42)}`
 const face='JQK'.includes(r)
  ?'<svg x="9" y="57" width="82" height="80" viewBox="25 15 50 49" preserveAspectRatio="xMidYMid slice">'+royal(r,s)+'</svg><rect x="9" y="57" width="82" height="80" fill="none" stroke="#1b2840" stroke-width="1.6"/>'
  :pip(s,50,98,80)
 return `<svg class="front" viewBox="0 0 100 144" fill="${color}" aria-hidden="true">${index}${face}</svg>`
}
export function card(c: string){
 const r=rank(c),s=suit(c),n=Number(r),color=red(s)?'#dc233d':'#111f30'
 const corner=`<text x="14" y="26" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="${r==='10'?21:26}" letter-spacing="-1.4">${r}</text>${pip(s,14,39,18)}`
 let face=''
 if(n && n<=3){
   for(const y of n===2?[26,118]:[26,72,118])face+=pip(s,50,y,25,y>72)
 }else if(n){
   let rows=n>=9?[19,54,90,125]:n>=6?[19,72,125]:[19,125]
   for(let x of [36,64])for(let y of rows)face+=pip(s,x,y,21,y>72)
   for(let y of ({4:[],5:[72],6:[],7:[45],8:[45,99],9:[72],10:[36,108]} as Record<number, number[]>)[n])face+=pip(s,50,y,21,y>72)
 }else if(r==='A')face=pip(s,50,72,53)
 else{
   let art=royal(r,s)
   face='<svg x="24" y="11" width="52" height="61" viewBox="24 11 52 61">'+art+'</svg>'
   face+='<g transform="rotate(180 50 72)">'+face+'</g><rect x="24" y="11" width="52" height="122" fill="none" stroke="#1b2840" stroke-width="1.4"/>'
 }
 return `<svg class="front" viewBox="0 0 100 144" fill="${color}" aria-hidden="true">${corner}<g transform="rotate(180 50 72)">${corner}</g>${face}</svg>`
}
