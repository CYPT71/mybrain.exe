import { bookCoverInk } from "@/books/book-identity.js";
const storageKey='mybrain:book-covers';
function read(){try{const value=JSON.parse(sessionStorage.getItem(storageKey));return value && typeof value==='object' && !Array.isArray(value) ? value : {};}catch{return {};}}
export function rememberBookCover(href,color){
  if(!/^#[0-9a-f]{6}$/i.test(color))return;
  const values=read(),key=new URL(href,location.href).pathname;
  values[key]=color;
  try{sessionStorage.setItem(storageKey,JSON.stringify(Object.fromEntries(Object.entries(values).slice(-64))));}catch{/* The server-rendered color remains available. */}
}
export function readBookColor(element) { return getComputedStyle(element).getPropertyValue('--book-cover').trim() || '#78412e'; }
export function applyBookCover(article){
  if(!article)return;
  const rendered=article.style.getPropertyValue('--book-cover').trim();
  if(/^#[0-9a-f]{6}$/i.test(rendered)){rememberBookCover(location.href,rendered);return;}
  const color=read()[location.pathname];
  if(/^#[0-9a-f]{6}$/i.test(color||''))article.style.setProperty('--book-cover',color);
}
export function createCoverTexture(title,author,color){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=1024;
  const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,768,1024);
  ctx.strokeStyle=bookCoverInk(color);ctx.lineWidth=4;ctx.strokeRect(35,35,698,954);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=bookCoverInk(color);
  ctx.font='bold 46px Georgia';
  const lines=[];let line='';
  for(const word of title.split(/\s+/)){const next=line?line+' '+word:word;if(ctx.measureText(next).width>620&&line){lines.push(line);line=word;}else line=next;}
  if(line)lines.push(line);
  lines.slice(0,8).forEach((text,index)=>ctx.fillText(text,384,420+(index-(Math.min(8,lines.length)-1)/2)*60,630));
  ctx.font='bold 29px Georgia';ctx.fillText(author,384,800,620);canvas.textureRevision=0;
  return canvas;
}
