const storageKey = "mybrain:library-navigation";

export function readLibrarySession() {
  let saved;
  try {
    saved = JSON.parse(sessionStorage.getItem(storageKey));
  } catch {
    /* Storage is optional. */
  }

  const states = new Map();
  for (const entry of Array.isArray(saved?.states) ? saved.states : []) {
    if (!Array.isArray(entry) || typeof entry[0] !== "string") continue;
    const state = entry[1];
    if (!state || !Number.isSafeInteger(state.page) || state.page < 0 || typeof state.query !== "string") continue;
    states.set(entry[0], {
      page: state.page,
      query: state.query,
      focus: typeof state.focus === "string" ? state.focus : null,
      color: typeof state.color === "string" ? state.color : "",
      sort: state.sort === "color" ? "color" : "date",
    });
  }

  let lastLibrary;
  try {
    if (saved?.lastLibrary && new URL(saved.lastLibrary).origin === location.origin) {
      lastLibrary = saved.lastLibrary;
    }
  } catch {
    /* Ignore stale state. */
  }

  return { states, lastLibrary };
}

export function saveLibrarySession(states, lastLibrary) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ states: [...states], lastLibrary }));
  } catch {
    /* Optional storage. */
  }
}
