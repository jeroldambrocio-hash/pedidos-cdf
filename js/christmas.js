/* This visual layer is shared by all signed-in sections. */
const christmasKey = "cdf-christmas";
const seasonSelect = $("seasonSelect");
const christmasQuery = new URL(location.href).searchParams.get("holiday");
let christmasOn = christmasQuery === null ? pref(christmasKey) === "on" : christmasQuery === "1";
let christmasScene, christmasOrnaments;
const drawChristmas = () => {
  if (!christmasScene) {
    christmasScene = el("div", { class: "christmas-scene", "aria-hidden": "true" });
    christmasScene.innerHTML = '<svg class="christmas-hills" viewBox="0 0 1440 145" preserveAspectRatio="none" focusable="false"><defs><linearGradient id="christmas-drift" x2="0" y2="1"><stop stop-color="#a4b4aa" stop-opacity=".16"/><stop offset="1" stop-color="#26352f" stop-opacity="0"/></linearGradient></defs><path fill="url(#christmas-drift)" d="M0 107C132 67 210 124 351 91S522 89 643 105 852 88 1001 64s287 36 439 6v75H0Z"/><path fill="url(#christmas-drift)" opacity=".65" d="M0 126C112 106 246 140 409 113S582 135 744 120s270-27 399-11 217 1 297-9v45H0Z"/></svg>';
    const flakes = [[13,4],[17,16],[20,7],[22,25],[24,3],[26,13],[78,8],[89,3],[91,17],[97,9],[93,29],[98,33]];
    flakes.forEach(([x, y], i) => christmasScene.append(el("i", { class: "christmas-flake",
      style: `--x:${x}%;--y:${y}%;--size:${2 + i % 2}px;--opacity:${.19 + (i % 4) * .07};--duration:${13 + i % 5}s;--delay:-${(i * 3) % 13}s` })));
    document.body.prepend(christmasScene);
    christmasOrnaments = el("div", { class: "christmas-ornaments", "aria-hidden": "true" });
    christmasOrnaments.innerHTML = '<svg viewBox="0 0 88 72" fill="none" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" focusable="false"><g stroke="#c4a46c"><path opacity=".45" d="M12 0v30"/><path d="M10 30h4v4h-4z"/><circle cx="12" cy="42" r="8"/><path d="M4.5 42q7.5 5 15 0m-14 3q6 4 13 0"/></g><g stroke="#b9bcb9"><path opacity=".45" d="M44 0v17"/><path d="m44 17 6 8-6 5-6-5 6-8Zm-5 8h10"/></g><g stroke="#79a990"><path opacity=".45" d="M71 0v42"/><path d="m71 42-4 7h2l-5 7h3l-6 7h8v3h4v-3h8l-6-7h3l-5-7h2Z"/></g></svg>';
    $("workspace").prepend(christmasOrnaments);
  }
};
function paintChristmas() {
  const visible = christmasOn && !!S.me;
  if (visible) drawChristmas();
  document.body.classList.toggle("christmas", visible);
  if (christmasScene) christmasScene.hidden = christmasOrnaments.hidden = !visible;
  $("seasonRow").hidden = !isAdmin();
  seasonSelect.value = christmasOn ? "christmas" : "standard";
}
seasonSelect.onchange = () => {
  if (!isAdmin()) return;
  christmasOn = seasonSelect.value === "christmas";
  savePref(christmasKey, christmasOn ? "on" : "off");
  const url = new URL(location.href);
  url.searchParams.delete("holiday");
  history.replaceState(history.state, "", url);
  paintChristmas();
};
