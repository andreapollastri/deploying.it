(() => {
  const panel = document.querySelector("#find-guides");
  const query = panel.querySelector("input");
  const cards = [...document.querySelectorAll(".lesson")];
  const buttons = [...panel.querySelectorAll("button")];
  let topic = "all";
  function refresh() {
    const words = query.value.toLowerCase().trim().split(/\s+/);
    let count = 0;
    for (const card of cards) {
      const text = card.textContent.toLowerCase();
      const tokens = text.split(/[^a-z0-9]+/);
      const match = words.every((word) =>
        ["hub", "conn", "checkin", "go", "ci"].includes(word)
          ? tokens.includes(word)
          : text.includes(word),
      );
      card.hidden = !match || (topic !== "all" && card.dataset.group !== topic);
      if (!card.hidden) count++;
    }
    for (const b of buttons)
      b.setAttribute("aria-pressed", b.dataset.topic === topic);
    panel.querySelector("#matches").textContent = count
      ? count + (count === 1 ? " guide" : " guides")
      : "No matches. Try a shorter search or select All guides.";
  }
  query.addEventListener("input", refresh);
  buttons.forEach((b) =>
    b.addEventListener("click", () => {
      topic = b.dataset.topic;
      refresh();
    }),
  );
  panel.hidden = false;
  refresh();
})();
