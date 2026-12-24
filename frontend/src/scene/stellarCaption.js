export function createStellarCaption() {
  const caption = document.createElement("span");
  caption.addEventListener("pointerenter", () => {
    const full = caption.querySelector?.(".stellar-caption-full");
    if (full) caption.style.setProperty("--full-caption-width", full.offsetWidth + "px");
  });
  return caption;
}

export function setStellarCaption(button, caption, short, full) {
  const expandable = Boolean(full && full !== short);
  caption.classList.toggle("is-expandable", expandable);
  button.title = full ? "" : short;
  button.ariaLabel = full ?? short;
  if (!expandable) {
    caption.textContent = short;
    return;
  }

  const compact = document.createElement("i");
  compact.className = "stellar-caption-short";
  compact.textContent = short;
  const expanded = document.createElement("i");
  expanded.className = "stellar-caption-full";
  expanded.textContent = full;
  caption.replaceChildren(compact, expanded);
}
