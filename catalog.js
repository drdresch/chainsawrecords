"use strict";

const get = selector => document.querySelector(selector);
const entries = [...document.querySelectorAll("[data-release]")];
const dialog = get("dialog");
const search = get(".search input");
const pageTitle = document.title;
let current;
let filter = "all";
let view = "grid";
let visible = entries;

// Allow e.g. "sleater kinney", "CHSW11" and straight or curly apostrophes.
function normalize(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

const index = entries.map(entry => {
  const fields = entry.querySelectorAll(".number, .caption > *, .notes p, li, .shops a");
  return [...fields].map(field => normalize(field.textContent));
});

function renderCatalog() {
  const term = normalize(search.value);
  const number = term.match(/^chsw(\d+)$/);
  visible = entries.filter((entry, i) => {
    const shops = entry.querySelector(".shops");
    if (shops) shops.hidden = filter !== "shop";
    const match = filter === "all" || (filter === "shop"
      ? shops
      : entry.dataset.formats.split(" ").includes(filter));
    const found = number ? entry.dataset.release === "chsw-" + number[1]
      : index[i].some(field => field.includes(term));
    entry.hidden = !match || !found;
    return !entry.hidden;
  });
  for (const button of document.querySelectorAll(".tools button")) {
    button.setAttribute("aria-pressed", button.value === filter || button.value === view);
  }
  get(".wall").classList.toggle("list", view === "list");
  get(".results").hidden = filter === "all" && !search.value;
  const count = visible.length;
  get(".results span").textContent = count ? count + (count === 1 ? " result" : " results") : "No matches";
}

// Keep searches in this history entry. Shared links only contain the catalog number.
function saveCatalog() {
  const hash = filter === "shop" ? "#shop" : "#catalog";
  history.replaceState({filter, view, query: search.value}, "", hash);
}
function update() {
  saveCatalog();
  renderCatalog();
}
search.addEventListener("input", renderCatalog);
search.addEventListener("change", saveCatalog);
get("#reset").onclick = () => {
  search.value = "";
  filter = "all";
  update();
  search.focus();
};
for (const button of document.querySelectorAll("#filters button")) {
  button.onclick = () => {
    filter = button.value;
    update();
  };
}
for (const button of document.querySelectorAll("#view button")) {
  button.onclick = () => {
    view = button.value;
    update();
  };
}

function showEntry(entry) {
  current = entry;
  const tile = entry.querySelector(".tile");
  const caption = tile.querySelector(".caption");
  const name = [...caption.children].map(part => part.textContent).join(" · ");
  const number = tile.querySelector(".number").textContent;
  document.title = name + " | " + pageTitle;
  get("#detail-number").textContent = number;
  get("#detail-title").replaceChildren(...caption.cloneNode(true).children);
  const art = tile.querySelector("img, .secret").cloneNode(true);
  if (art instanceof HTMLImageElement) {
    art.loading = "eager";
    art.alt = name + " artwork";
  }
  get("#cover").replaceChildren(art);
  const notes = entry.querySelector(".notes");
  get("#description").replaceChildren(...(notes ? notes.cloneNode(true).children : []));
  const shops = entry.querySelector(".shops");
  if (shops) {
    const links = shops.cloneNode(true);
    links.hidden = false;
    get("#description .format").after(links);
  }
  const original = get("#original");
  original.hidden = !tile.dataset.archive;
  if (original.hidden) original.removeAttribute("href");
  else original.href = tile.dataset.archive;
  get("#feedback").textContent = "";
  get("#url").hidden = true;
  get("#prev").disabled = get("#next").disabled = visible.length < 2;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

// A cover adds one history entry. Flipping through records replaces it, so
// Back always returns to the same filtered wall, even after several records.
for (const entry of entries) {
  const tile = entry.querySelector(".tile");
  const hash = "#" + entry.dataset.release;
  if (tile.href) {
    tile.dataset.archive = tile.href;
    tile.href = hash;
  } else {
    tile.disabled = false;
  }
  tile.setAttribute("aria-haspopup", "dialog");
  tile.onclick = event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    saveCatalog();
    history.pushState({filter, view, query: search.value, fromWall: true}, "", hash);
    showEntry(entry);
  };
}

function move(offset) {
  if (visible.length < 2) return;
  const i = (visible.indexOf(current) + offset + visible.length) % visible.length;
  history.replaceState(history.state, "", "#" + visible[i].dataset.release);
  showEntry(visible[i]);
}

function restore() {
  const state = history.state;
  if (state) {
    filter = state.filter;
    view = state.view;
    search.value = state.query;
  } else if (location.hash === "#shop") {
    filter = "shop";
  }
  renderCatalog();
  const entry = entries.find(item => "#" + item.dataset.release === location.hash);
  if (entry) {
    if (entry.hidden) {
      filter = "all";
      search.value = "";
      renderCatalog();
    }
    showEntry(entry);
  } else if (dialog.open) {
    dialog.close();
    document.title = pageTitle;
    const tile = current.querySelector(".tile");
    // Let the browser finish restoring the fragment before returning focus.
    setTimeout(() => {
      if (!dialog.open) tile.focus();
    }, 0);
    current = null;
  }
}

function closeEntry() {
  if (history.state?.fromWall) {
    history.back();
  } else {
    history.replaceState(null, "", "#catalog");
    restore();
  }
}

get("#prev").onclick = () => move(-1);
get("#next").onclick = () => move(1);
get("#close").onclick = closeEntry;
dialog.oncancel = event => {
  event.preventDefault();
  closeEntry();
};
dialog.onclick = event => {
  if (event.target === dialog) closeEntry();
};
dialog.onkeydown = event => {
  if (event.target.matches("input") || event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key === "ArrowLeft") move(-1);
  if (event.key === "ArrowRight") move(1);
};
get("#copy").onclick = async () => {
  const entry = current;
  const url = location.origin + location.pathname + location.hash;
  const field = get("#url");
  try {
    await navigator.clipboard.writeText(url);
    if (entry === current) get("#feedback").textContent = "Link copied";
  } catch {
    if (entry !== current) return;
    field.hidden = false;
    field.value = url;
    field.focus();
    field.select();
  }
};

get(".search").hidden = get(".tools").hidden = false;
window.addEventListener("popstate", restore);
restore();
