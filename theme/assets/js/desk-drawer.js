const drawer = document.querySelector(".desk-drawer-handle");
const navigation = document.querySelector("#main-navigation");

if (drawer && navigation) {
  const close = () => {
    navigation.classList.remove("is-open");
    navigation.inert = true;
    drawer.setAttribute("aria-expanded", "false");
    drawer.setAttribute("aria-label", "Ouvrir la navigation principale");
  };
  const open = () => {
    navigation.classList.add("is-open");
    navigation.inert = false;
    drawer.setAttribute("aria-expanded", "true");
    drawer.setAttribute("aria-label", "Fermer la navigation principale");
  };

  document.documentElement.dataset.deskReady = "";
  close();
  drawer.addEventListener("click", () => navigation.classList.contains("is-open") ? close() : open());
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && navigation.classList.contains("is-open")) {
      close();
      drawer.focus();
    }
  });
  document.addEventListener("pointerdown", event => {
    if (event.target instanceof Element && !event.target.closest(".header-inner")) close();
  });
  document.addEventListener("site:navigation", close);
}
