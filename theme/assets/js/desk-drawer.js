const drawer = document.querySelector(".desk-drawer-handle");
const navigation = document.querySelector("#main-navigation");

if (drawer && navigation) {
  const close = () => {
    navigation.classList.remove("is-open");
    navigation.inert = true;
    drawer.setAttribute("aria-expanded", "false");
  };
  const open = () => {
    navigation.classList.add("is-open");
    navigation.inert = false;
    drawer.setAttribute("aria-expanded", "true");
  };

  document.documentElement.dataset.deskReady = "";
  close();
  drawer.addEventListener("click", () => navigation.classList.contains("is-open") ? close() : open());
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") close();
  });
  document.addEventListener("pointerdown", event => {
    if (!event.target.closest(".header-inner")) close();
  });
}
