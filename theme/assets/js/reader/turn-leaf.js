let nextCloneId = 0;

function cloneTurnLeafNode(node) {
  const clone = node.cloneNode(true);
  if (!(clone instanceof Element)) return clone;

  const elements = [clone, ...clone.querySelectorAll("*")];
  const references = new Map();
  const prefix = `reader-leaf-${++nextCloneId}-`;

  for (const element of elements) {
    if (!element.id) continue;
    if (element.namespaceURI === "http://www.w3.org/2000/svg" || element.closest("svg")) {
      references.set(element.id, prefix + element.id);
      element.id = prefix + element.id;
    } else {
      element.removeAttribute("id");
    }
  }

  for (const element of elements) {
    for (const attribute of [...element.attributes]) {
      if (attribute.name === "id") continue;
      let value = attribute.value;
      for (const [oldId, newId] of references) value = value.replaceAll(`#${oldId}`, `#${newId}`);
      if (value !== attribute.value) element.setAttribute(attribute.name, value);
    }
    if (element.matches("svg style")) {
      for (const [oldId, newId] of references) {
        element.textContent = element.textContent.replaceAll(`#${oldId}`, `#${newId}`);
      }
    }
    if (element.matches("a, button, input, select, textarea, [tabindex]")) {
      element.setAttribute("tabindex", "-1");
    }
  }
  return clone;
}

function createTurnLeafFace(faceClass, sourcePage) {
  const face = document.createElement("div");
  face.className = `reader-turn-leaf-face ${faceClass}`;
  // The landing face must share the static page's paper, gutter and padding.
  const paper = getComputedStyle(sourcePage);
  for (const property of ["background", "box-shadow", "padding", "border-radius"]) {
    face.style.setProperty(property, paper.getPropertyValue(property));
  }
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

export function createTurnLeaf({ turnsForward, pageBounds, pagesBounds, stackSize, parameters, turningPage, landingPage }) {
  const leaf = document.createElement("div");
  leaf.className = `reader-turn-leaf reader-turn-leaf--${turnsForward ? "forward" : "backward"}`;
  leaf.setAttribute("aria-hidden", "true");
  leaf.style.left = `${pageBounds.left - pagesBounds.left}px`;
  leaf.style.top = `${pageBounds.top - pagesBounds.top}px`;
  leaf.style.width = `${pageBounds.width}px`;
  leaf.style.height = `${pageBounds.height}px`;
  const durationMs = stackSize ? parameters.chapterDurationMs : parameters.durationMs;
  leaf.style.setProperty("--reader-turn-duration", `${durationMs}ms`);
  leaf.style.animationDuration = `${durationMs}ms`;
  if (stackSize) leaf.classList.add("reader-turn-leaf--jump");

  const front = createTurnLeafFace("reader-turn-leaf-face--front", turningPage);
  const back = createTurnLeafFace("reader-turn-leaf-face--back", landingPage);
  leaf.append(front, back);

  return { leaf, front, back };
}

export function createTurnStack({ leaf, stackSize, duration, pageBounds, pagesBounds, turnsForward, turningPage, sheetContents, readerPages }) {
  const stack = [];
  for (let index = 1; index <= stackSize; index++) {
    const sheet = document.createElement("div");
    sheet.className = `reader-turn-leaf reader-turn-leaf--stack reader-turn-leaf--${turnsForward ? "forward" : "backward"}`;
    sheet.setAttribute("aria-hidden", "true");
    sheet.style.cssText = leaf.style.cssText;
    sheet.style.setProperty("--stack-order", String(index));
    const stackDuration = `${Math.max(1, duration - 80)}ms`;
    sheet.style.setProperty("--reader-turn-duration", stackDuration);
    sheet.style.animationDuration = stackDuration;
    sheet.style.animationDelay = `${index * 18}ms`;
    sheet.style.top = `${pageBounds.top - pagesBounds.top + index * .7}px`;
    for (const side of ["front", "back"]) {
      const face = document.createElement("div");
      face.className = `reader-turn-leaf-face reader-turn-leaf-face--${side}`;
      face.style.animationDelay = sheet.style.animationDelay;
      face.style.background = getComputedStyle(turningPage).background;
      const printed = sheetContents?.[index]?.[side === "front" ? 0 : 1];
      if (printed) {
        face.style.padding = "0";
        printed.classList.add("reader-turn-print");
        face.append(printed);
      }
      sheet.append(face);
    }
    readerPages.insertBefore(sheet, leaf);
    stack.push(sheet);
  }
  return stack;
}
