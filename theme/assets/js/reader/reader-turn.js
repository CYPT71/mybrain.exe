import { pageFontsReady } from '../shared/async-deadline.js';
import { createGlbPageContent } from "../editorial/glb-page-content.js";
import { animationTiming } from "../shared/animation-timing.js";
import { createPageCurlRenderer, getPageTurnParameters, preparePageTurn } from "./reader-page-curl-webgl.js";
export function createReaderTurn({ getContent, state, onChange, getPageParameters=()=>({}) }) {
let pageTurnInProgress = false;
let preparing = false, preparationTicket = 0;
let pageTurnTimer;
let cancelPageTurn;
const pageTurnDuration = animationTiming.pageTurn;
let nextCloneId=0;
function cloneTurnLeafNode(node) {
  const clone=node.cloneNode(true);
  if(!(clone instanceof Element))return clone;
  const elements=[clone,...clone.querySelectorAll('*')];
  const references=new Map(),prefix=`reader-leaf-${++nextCloneId}-`;
  for(const element of elements){
    if(!element.id)continue;
    if(element.namespaceURI==='http://www.w3.org/2000/svg' || element.closest('svg')){
      references.set(element.id,prefix+element.id);element.id=prefix+element.id;
    }else element.removeAttribute('id');
  }
  for(const element of elements){
    for(const attribute of [...element.attributes]){
      if(attribute.name==='id')continue;
      let value=attribute.value;
      for(const [oldId,newId] of references)value=value.replaceAll(`#${oldId}`,`#${newId}`);
      if(value!==attribute.value)element.setAttribute(attribute.name,value);
    }
    if(element.matches('svg style')){
      for(const [oldId,newId] of references)element.textContent=element.textContent.replaceAll(`#${oldId}`,`#${newId}`);
    }
    if(element.matches('a,button,input,select,textarea,[tabindex]'))element.setAttribute('tabindex','-1');
  }
  return clone;
}

function createTurnLeafFace(faceClass, sourcePage) {
  const face = document.createElement("div");
  face.className = `reader-turn-leaf-face ${faceClass}`;
  // The landing face must share the static page's paper, gutter and padding.
  const paper = getComputedStyle(sourcePage);
  for (const property of ['background', 'box-shadow', 'padding', 'border-radius']) face.style.setProperty(property, paper.getPropertyValue(property));
  const sourceContent = sourcePage?.querySelector(".reader-page-content");
  const sourceFooter = sourcePage?.querySelector(".reader-page-footer");
  const content = document.createElement("div");
  content.className = "reader-turn-leaf-content";
  if (sourceContent) content.append(...[...sourceContent.childNodes].map(cloneTurnLeafNode));
  face.append(content);
  if (sourceFooter) {
    const footer = sourceFooter.cloneNode(true);
    footer.removeAttribute("id");
    face.append(footer);
  }
  return face;
}

function navigateReaderSpread(direction, { onComplete, instant = false } = {}) {
  const readerPages = getContent()?.querySelector(".reader-pages");
  if (!readerPages) return;

  if (pageTurnInProgress) return;
  const spreads = [...readerPages.querySelectorAll(":scope > .reader-spread")];
  if (!spreads.length) return;
  const targetIndex = Math.max(0, Math.min(spreads.length - 1, state.index + direction));
  if (targetIndex === state.index) { onComplete?.(); return; }

  const currentSpread = spreads[state.index];
  const targetSpread = spreads[targetIndex];
  if (!currentSpread || !targetSpread) return;
  const turnsForward = direction > 0;
  const singlePage = readerPages.dataset.layout === "single";
  const turningPage = currentSpread.querySelector(
    singlePage ? ".reader-page:not(.reader-page--blank)" : turnsForward ? ".reader-page--right:not(.reader-page--blank)" : ".reader-page--left:not(.reader-page--blank)",
  );
  const landingPage = targetSpread.querySelector(
    singlePage ? ".reader-page:not(.reader-page--blank)" : turnsForward ? ".reader-page--left:not(.reader-page--blank)" : ".reader-page--right:not(.reader-page--blank)",
  );
  if (!turningPage || !landingPage) return;

  const pagesBounds = readerPages.getBoundingClientRect();
  const pageBounds = turningPage.getBoundingClientRect();
  const leaf = document.createElement("div");
  leaf.className = `reader-turn-leaf reader-turn-leaf--${turnsForward ? "forward" : "backward"}`;
  leaf.setAttribute("aria-hidden", "true");
  leaf.style.left = `${pageBounds.left - pagesBounds.left}px`;
  leaf.style.top = `${pageBounds.top - pagesBounds.top}px`;
  leaf.style.width = `${pageBounds.width}px`;
  leaf.style.height = `${pageBounds.height}px`;
  const reduced = instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const parameters=getPageTurnParameters(getPageParameters());
  const stackSize = reduced ? 0 : Math.min(4, Math.abs(targetIndex - state.index) - 1);
  leaf.style.setProperty("--reader-turn-duration", `${stackSize ? parameters.chapterDurationMs : parameters.durationMs}ms`);
  leaf.style.animationDuration = `${stackSize ? parameters.chapterDurationMs : parameters.durationMs}ms`;
  if (stackSize) leaf.classList.add("reader-turn-leaf--jump");
  const front = createTurnLeafFace("reader-turn-leaf-face--front", turningPage);
  const back = createTurnLeafFace("reader-turn-leaf-face--back", landingPage);
  leaf.append(front, back);

  // Snapshot before hiding/transforming the source. Sample the actual spread
  // passed by each leaf, including its verso, rather than fanning blank paper.
  const sheetContents=[];
  targetSpread.classList.add('is-underlay');
  if(!reduced){
    const sourceIndex=state.index;
    const spreadPage=(spread,front)=>spread.querySelector(singlePage ? '.reader-page' : front === turnsForward ? '.reader-page--right' : '.reader-page--left');
    for(let sheet=0;sheet<=stackSize;sheet++){
      const fromIndex=sourceIndex+Math.round((targetIndex-sourceIndex)*sheet/(stackSize+1));
      const toIndex=sourceIndex+Math.round((targetIndex-sourceIndex)*(sheet+1)/(stackSize+1));
      const from=spreads[fromIndex],to=spreads[toIndex];
      const temporarilyVisible=[...new Set([from,to])].filter(spread=>!spread.classList.contains('is-active')&&!spread.classList.contains('is-underlay'));
      temporarilyVisible.forEach(spread=>spread.classList.add('is-underlay'));
      sheetContents.push([createGlbPageContent(spreadPage(from,true), {faceBudget:2*(stackSize+1)}),createGlbPageContent(spreadPage(to,false), {faceBudget:2*(stackSize+1)})]);
      temporarilyVisible.forEach(spread=>spread.classList.remove('is-underlay'));
    }
  }
  pageTurnInProgress = true;
  currentSpread.classList.remove("is-active");
  currentSpread.classList.add(turnsForward ? "is-turning-forward" : "is-turning-backward");
  turningPage.classList.add("is-turn-source");
  readerPages.append(leaf);
  const curlRenderer = reduced ? null : createPageCurlRenderer(leaf, turnsForward, { pages: readerPages, turningPage, landingPage, stackSize, sheetContents, pageParameters:parameters });
  const startedAt = performance.now();
  const animation = leaf.getAnimations().find(entry => entry.effect?.target === leaf);
  const duration = Number(animation?.effect.getComputedTiming().duration) || pageTurnDuration;
  const stack = [];
  for (let index = 1; index <= stackSize; index++) {
    const sheet = document.createElement("div");
    sheet.className = `reader-turn-leaf reader-turn-leaf--stack reader-turn-leaf--${turnsForward ? "forward" : "backward"}`;
    sheet.setAttribute("aria-hidden", "true");
    sheet.style.cssText = leaf.style.cssText;
    sheet.style.setProperty("--stack-order", String(index));
    sheet.style.setProperty("--reader-turn-duration", `${Math.max(1, duration - 80)}ms`);
    sheet.style.animationDuration = `${Math.max(1, duration - 80)}ms`;
    sheet.style.animationDelay = `${index * 18}ms`;
    sheet.style.top = `${pageBounds.top - pagesBounds.top + index * .7}px`;
    for (const side of ["front", "back"]) {
      const face = document.createElement("div");
      face.className = `reader-turn-leaf-face reader-turn-leaf-face--${side}`;
      face.style.animationDelay = sheet.style.animationDelay;
      face.style.background = getComputedStyle(turningPage).background;
      const printed=sheetContents[index]?.[side==='front'?0:1];
      if(printed){face.style.padding='0';printed.classList.add('reader-turn-print');face.append(printed);}
      sheet.append(face);
    }
    readerPages.insertBefore(sheet, leaf);
    stack.push(sheet);
  }
  let curlFrame;
  const animateCurl = (now) => {
    const progress = Math.min(1, (now - startedAt) / duration);
    if(progress>=1){finishTurn();return;}
    curlRenderer?.render(progress, now - startedAt);
    if (progress < 1) curlFrame = window.requestAnimationFrame(animateCurl);
  };
  curlFrame = window.requestAnimationFrame(animateCurl);

  let settled = false;
  const finishTurn = (commit = true) => {
    if (settled) return;
    settled = true;
    cancelPageTurn = undefined;
    window.clearTimeout(pageTurnTimer);
    window.cancelAnimationFrame(curlFrame);
    curlRenderer?.destroy();
    leaf.remove();
    stack.forEach(sheet => sheet.remove());
    turningPage.classList.remove("is-turn-source");
    if (!commit || !readerPages.contains(targetSpread)) {
      currentSpread.classList.remove("is-turning-forward", "is-turning-backward");
      currentSpread.classList.add("is-active");
      currentSpread.setAttribute("aria-hidden", "false");
      targetSpread.classList.remove("is-underlay");
      pageTurnInProgress = false;
      return;
    }

    currentSpread.classList.remove("is-turning-forward", "is-turning-backward");
    currentSpread.setAttribute("aria-hidden", "true");
    targetSpread.classList.remove("is-underlay");
    targetSpread.classList.add("is-active");
    targetSpread.setAttribute("aria-hidden", "false");
    state.index = targetIndex;
    pageTurnInProgress = false;
    onChange();
    onComplete?.();
  };

  cancelPageTurn = () => finishTurn(false);

  if (reduced) {
    finishTurn();
    return;
  }

  leaf.addEventListener("animationend", (event) => {
    if (event.target === leaf) finishTurn();
  });
  pageTurnTimer = window.setTimeout(() => finishTurn(), duration + 260);
}


function cancel() {
  preparationTicket++; preparing = false;
  cancelPageTurn?.();
}
async function requestTurn(direction, options = {}) {
  if (preparing || pageTurnInProgress) return;
  if (!options.instant && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const ticket = ++preparationTicket;
    preparing = true;
    // The model's clock is resolved before capturing/starting the first frame.
    // Network failures are bounded by the asset loader; the DOM stays usable.
    await Promise.all([preparePageTurn(), pageFontsReady()]);
    if (ticket !== preparationTicket) return;
    preparing = false;
    if (!getContent()?.isConnected) return;
  }
  navigateReaderSpread(direction, options);
}
return { turn: requestTurn, jump(index, options) {
  cancel();
  return requestTurn(index - state.index, options);
}, cancel, get busy() { return preparing || pageTurnInProgress; } };
}
