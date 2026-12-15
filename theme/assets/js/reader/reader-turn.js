import { findTurnTarget } from '@/reader/turn-target.js';
import { createTurnLeaf,createTurnStack } from '@/reader/turn-leaf.js';
import { settleWithin } from '@/shared/async-deadline.js';
import { pageFontsReady } from '@/shared/async-deadline.js';
import { createGlbPageContent } from "@/editorial/glb-page-content.js";
import { animationTiming } from "@/shared/animation-timing.js";
import { createPageCurlRenderer, getPageTurnParameters, preparePageTurn } from "@/reader/reader-page-curl-webgl.js";
export function createReaderTurn({ getContent, state, onChange, getPageParameters=()=>({}) }) {
let pageTurnInProgress = false;
let preparing = false, preparationTicket = 0;
let pageTurnTimer;
let cancelPageTurn;
let captureController;
const pageTurnDuration = animationTiming.pageTurn;
async function navigateReaderSpread(direction, { onComplete, instant = false } = {}) {
  if (pageTurnInProgress) return;
  const target=findTurnTarget(getContent(),state.index,direction,onComplete);
  if (!target) return;
  const { readerPages,spreads,targetIndex,currentSpread,targetSpread,turnsForward,singlePage,turningPage,landingPage }=target;
  const pagesBounds = readerPages.getBoundingClientRect();
  const pageBounds = turningPage.getBoundingClientRect();
  const reduced=instant || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const parameters=getPageTurnParameters(getPageParameters());
  const stackSize=reduced ? 0 : Math.min(4,Math.abs(targetIndex-state.index)-1);
  const { leaf,front,back }=createTurnLeaf({turnsForward,pageBounds,pagesBounds,stackSize,parameters,turningPage,landingPage});
  const capture = captureController = new AbortController();
  const ticket = ++preparationTicket;
  preparing = true;
  if (ticket !== preparationTicket || !readerPages.isConnected) return;
  preparing = false;
  targetSpread.classList.add('is-underlay');
  pageTurnInProgress = true;
  currentSpread.classList.remove("is-active");
  currentSpread.classList.add(turnsForward ? "is-turning-forward" : "is-turning-backward");
  turningPage.classList.add("is-turn-source");
  leaf.style.animationPlayState = 'paused';
  for (const face of [front, back]) face.style.animationPlayState = 'paused';
  readerPages.append(leaf);
  const curlRenderer = reduced ? null : createPageCurlRenderer(leaf, turnsForward, { pages: readerPages, turningPage, landingPage, stackSize, pageParameters:parameters });
  if (curlRenderer?.ready) await settleWithin(curlRenderer.ready, 2000, false).catch(() => false);
  if (capture.signal.aborted || ticket !== preparationTicket || !readerPages.isConnected) {
    curlRenderer?.destroy(); leaf.remove();
    targetSpread.classList.remove('is-underlay'); turningPage.classList.remove('is-turn-source');
    currentSpread.classList.remove('is-turning-forward', 'is-turning-backward');
    currentSpread.classList.add('is-active'); pageTurnInProgress=false;
    return;
  }
  // Hide the DOM landing page to prevent double-image with WebGL back face during animation.
  if (curlRenderer && landingPage) landingPage.style.visibility = 'hidden';
  leaf.style.animationPlayState = 'running';
  for (const face of [front, back]) face.style.animationPlayState = 'running';
  const startedAt = performance.now();
  const animation = leaf.getAnimations().find(entry => entry.effect?.target === leaf);
  const duration = Number(animation?.effect.getComputedTiming().duration) || pageTurnDuration;
  const stack=createTurnStack({leaf,stackSize,duration,pageBounds,pagesBounds,turnsForward,turningPage,sheetContents:undefined,readerPages});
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
    if (landingPage) landingPage.style.visibility = '';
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
  captureController?.abort();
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
  return navigateReaderSpread(direction, options);
}
return { turn: requestTurn, jump(index, options) {
  cancel();
  return requestTurn(index - state.index, options);
}, cancel, get busy() { return preparing || pageTurnInProgress; } };
}
