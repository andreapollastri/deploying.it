const menu = document.getElementById("menu");
function showMenu(open) {
  document.getElementById("links").classList.toggle("open", open);
  menu.setAttribute("aria-expanded", String(open));
}
document.addEventListener("click", (e) =>
  showMenu(
    menu.contains(e.target) && menu.getAttribute("aria-expanded") === "false",
  ),
);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") showMenu(false);
});
