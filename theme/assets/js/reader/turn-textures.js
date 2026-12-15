import { createGlbPageContent } from "@/editorial/glb-page-content.js";
// Both printed faces are captured while their actual source spread is measurable.
// A sheet's back belongs to the destination spread, never an empty DOM clone.
export async function captureTurnTextures({ spreads, sourceIndex, targetIndex, stackSize, singlePage, turnsForward, signal }) {
  const faces = [];
  const temporary = new Set();
  const page = (spread, front) => spread.querySelector(singlePage
    ? ".reader-page:not(.reader-page--blank)"
    : front === turnsForward ? ".reader-page--right:not(.reader-page--blank)" : ".reader-page--left:not(.reader-page--blank)");
  const reveal = (spread) => {
    if (!spread.classList.contains("is-active") && !spread.classList.contains("is-underlay")) {
      spread.classList.add("is-underlay");
      temporary.add(spread);
    }
  };
  try {
    for (let sheet = 0; sheet <= stackSize; sheet++) {
      const from = spreads[sourceIndex + Math.round((targetIndex - sourceIndex) * sheet / (stackSize + 1))];
      const to = spreads[sourceIndex + Math.round((targetIndex - sourceIndex) * (sheet + 1) / (stackSize + 1))];
      reveal(from);
      reveal(to);
      const front = page(from, true);
      const back = page(to, false);
      if (!front || !back) throw new Error("Une face imprimée de la feuille est absente.");
      faces.push([front, back].map((element) => createGlbPageContent(element, { faceBudget: 2 * (stackSize + 1) })));
    }
    await Promise.all(faces.flat().map((canvas) => canvas.ready));
    if (signal?.aborted) throw signal.reason;
    return faces;
  } finally {
    temporary.forEach((spread) => spread.classList.remove("is-underlay"));
  }
}
