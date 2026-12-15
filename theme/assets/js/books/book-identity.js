export function hexToRgb(hex) { const m=/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex); return m ? [parseInt(m[1],16)/255,parseInt(m[2],16)/255,parseInt(m[3],16)/255] : [0.212,0.137,0.067]; }
export const bookPalette = Object.freeze({rouge:'#833827',red:'#833827',vert:'#384c37',green:'#384c37',bleu:'#29435b',blue:'#29435b',ambre:'#6d4b28',amber:'#6d4b28',violet:'#563a62',purple:'#563a62',gris:'#403a32',gray:'#403a32'});
export const canonicalBookColors = Object.freeze({'#833827':'Rouge','#384c37':'Vert','#29435b':'Bleu','#6d4b28':'Ambre','#563a62':'Violet','#403a32':'Gris'});
export function resolveBookColor(raw) { const color=String(raw||'').trim().toLowerCase();return Object.hasOwn(bookPalette,color)?bookPalette[color]:/^#[0-9a-f]{6}$/.test(color)?color:''; }
export function defaultBookCover(title) { const index=Array.from(title).reduce((value,letter)=>(value*31+letter.codePointAt(0))>>>0,0)%6;return Object.keys(canonicalBookColors)[index]; }
export function bookColorLabel(color) { return color ? canonicalBookColors[color]||color.toUpperCase() : 'Non classé'; }
export function normalizeBookAuthors(raw) { const people=Array.isArray(raw)?raw:[raw];return people.map(person=>typeof person==='object'&&person?person.name:person).filter(person=>typeof person==='string'&&person.trim()).map(person=>person.trim()).join(', ')||'MyBrain'; }
export const bookEdgePalette = Object.freeze({'#833827':'#e6bd75','#384c37':'#c6bd78','#29435b':'#b9d0d3','#6d4b28':'#e0b673','#563a62':'#dfc4d5','#403a32':'#e1cfac'});
export function bookEdgeColor(cover) { return bookEdgePalette[cover] || '#e6bd75'; }

export function bookCoverInk(color) {
  const luminance=hex=>hex.slice(1).match(/../g).map(channel=>parseInt(channel,16)/255).map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4).reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
  const background=luminance(/^#[0-9a-f]{6}$/i.test(color)?color:'#78412e');
  const contrast=hex=>{const ink=luminance(hex);return(Math.max(ink,background)+.05)/(Math.min(ink,background)+.05);};
  return contrast('#ffe8ad')>=4.5?'#ffe8ad':contrast('#000000')>=contrast('#ffffff')?'#000000':'#ffffff';
}
