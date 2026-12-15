(() => {
"use strict";
const prefix = "mallouestan:service-worker:";
const loader = document.getElementById("precache-loader");
if (!loader) return;

const message = document.getElementById("precache-message");
const progress = document.getElementById("precache-progress");
const progressFill = document.getElementById("precache-progress-fill");
const count = document.getElementById("precache-count");
const percent = document.getElementById("precache-percent");
let dismissTimer = null;
let hideTimer = null;
let setupTimer = null;
let setupComplete = false;

function showLoader() {
  clearTimeout(dismissTimer);
  if (!loader.hidden) return;
  loader.hidden = false;
  loader.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => loader.classList.add("is-visible"));
}

function updateProgress({ total: rawTotal, completed: rawCompleted }) {
  const total = Math.max(Number(rawTotal) || 0, 0);
  const completed = Math.min(Math.max(Number(rawCompleted) || 0, 0), total);
  const value = total ? Math.round(completed / total * 100) : 100;
  progress.setAttribute("aria-valuenow", String(value));
  progressFill.style.transform = `scaleX(${value / 100})`;
  count.textContent = total ? `${completed} sur ${total} ressources` : "Préparation des ressources";
  percent.textContent = `${value}%`;
}

function hideLoader(delay) {
  clearTimeout(dismissTimer);
  clearTimeout(hideTimer);
  dismissTimer = setTimeout(() => {
    loader.classList.remove("is-visible");
    loader.setAttribute("aria-hidden", "true");
    hideTimer = setTimeout(() => { loader.hidden = true; }, 450);
  }, delay);
}

function onRegistered({ detail }) {
  if (!detail?.initialSetup) return;
  showLoader();
  clearTimeout(setupTimer);
  setupTimer = setTimeout(() => {
    if (setupComplete) return;
    message.textContent = "La préparation prend plus de temps que prévu. Vous pouvez continuer à consulter le site en ligne.";
    hideLoader(1800);
  }, 60000);
}

function onProgress({ detail }) {
  if (!detail?.initialSetup) return;
  showLoader();
  updateProgress(detail);
  if (detail.failed > 0) message.textContent = "Enregistrement de votre sélection. Certaines ressources devront peut-être être chargées à nouveau.";
}

function onComplete({ detail }) {
  if (!detail?.initialSetup) return;
  setupComplete = true;
  clearTimeout(setupTimer);
  showLoader();
  updateProgress(detail);
  message.textContent = detail.failed > 0
    ? "Votre espace de lecture est prêt. Certaines ressources se chargeront à la demande."
    : "Tout est prêt. Actualisation pour ouvrir votre site hors ligne.";
}

function onReady({ detail = {} }) {
  if (!detail.initialSetup) return;
  setupComplete = true;
  clearTimeout(setupTimer);
  showLoader();
  progress.setAttribute("aria-valuenow", "100");
  progressFill.style.transform = "scaleX(1)";
  percent.textContent = "100%";
  message.textContent = detail.failed > 0
    ? "La préparation est terminée. Actualisation ; certaines ressources se chargeront à la demande."
    : "Tout est prêt. Actualisation pour ouvrir votre espace de lecture.";
}

function onError() {
  if (loader.hidden) return;
  setupComplete = true;
  clearTimeout(setupTimer);
  message.textContent = "La préparation hors ligne a échoué. Vous pouvez continuer à consulter le site en ligne.";
  hideLoader(1800);
}

window.addEventListener(`${prefix}registered`, onRegistered);
window.addEventListener(`${prefix}progress`, onProgress);
window.addEventListener(`${prefix}complete`, onComplete);
window.addEventListener(`${prefix}ready`, onReady);
window.addEventListener(`${prefix}error`, onError);
})();
