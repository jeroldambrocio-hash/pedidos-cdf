/* This visual layer is shared by all signed-in sections. */
const christmasKey = "cdf-christmas";
const seasonSelect = $("seasonSelect");
const christmasQuery = new URL(location.href).searchParams.get("holiday");
// The team's season comes from config.js (season: "christmas" | "standard"), so everyone sees the same one.
// An admin's choice in Preferences → Season only changes his own device (a preview); ?holiday=1/0 too.
const christmasTeam = () => window.CDF_CONFIG?.season === "christmas";
const christmasOwn = () => { const v = pref(christmasKey); return v === "on" ? true : v === "off" ? false : null; };
let christmasOn = christmasQuery !== null ? christmasQuery === "1" : christmasOwn() ?? christmasTeam();
let christmasScene, christmasOrnaments;
const drawChristmas = () => {
  if (!christmasScene) {
    christmasScene = el("div", { class: "christmas-scene", "aria-hidden": "true" });
    christmasScene.innerHTML = '<svg class="christmas-hills" viewBox="0 0 1440 145" preserveAspectRatio="none" focusable="false"><defs><linearGradient id="christmas-drift" x2="0" y2="1"><stop stop-color="#a4b4aa" stop-opacity=".16"/><stop offset="1" stop-color="#26352f" stop-opacity="0"/></linearGradient></defs><path fill="url(#christmas-drift)" d="M0 107C132 67 210 124 351 91S522 89 643 105 852 88 1001 64s287 36 439 6v75H0Z"/><path fill="url(#christmas-drift)" opacity=".65" d="M0 126C112 106 246 140 409 113S582 135 744 120s270-27 399-11 217 1 297-9v45H0Z"/></svg>';
    const flakes = [[13,4],[17,16],[20,7],[22,25],[24,3],[26,13],[78,8],[89,3],[91,17],[97,9],[93,29],[98,33]];
    flakes.forEach(([x, y], i) => christmasScene.append(el("i", { class: "christmas-flake",
      style: `--x:${x}%;--y:${y}%;--size:${2 + i % 2}px;--opacity:${.19 + (i % 4) * .07};--duration:${13 + i % 5}s;--delay:-${(i * 3) % 13}s` })));
    document.body.prepend(christmasScene);
    const delivery = el("div", { class: "christmas-delivery", "aria-hidden": "true" });
    delivery.innerHTML = '<svg viewBox="0 0 152 104" focusable="false"><defs><clipPath id="christmas-chimney"><path d="M0 0h152v44H0z"/></clipPath><g id="chimney-reindeer"><path d="M3 13c3-2 8.5-2.5 12.5-.5l2.6-4.4 3.7 1 1.6 3.2-3.3 1.4-3 4.1-10.8 1-3.1-3Z" fill="#ae8265"/><path d="m8 17-3 5 3 1.5m6.3-5 3.5 4.7 3.4-1m-1.1-12.6-1.2-5.1 2.5-3.6m-2.1 5.2-3.2-2.1.1-2.7" fill="none" stroke="#bf987b" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/><path d="m4 13-2.3-2" stroke="#ae8265" stroke-width="1.5" stroke-linecap="round"/><circle cx="22.7" cy="12.1" r="1.15" fill="#de7774"/></g></defs><g class="christmas-reindeer"><path d="M39 32q9 5 23 2m12 1 12-2" fill="none" stroke="#c1a07a" stroke-opacity=".6" stroke-width=".7"/><use href="#chimney-reindeer" transform="translate(40 19) scale(-.95 .95)"/><use href="#chimney-reindeer" transform="translate(71 21) scale(-.83 .83)" opacity=".88"/></g><path d="M9 96q58-15 137 0" fill="none" stroke="#9eb1a8" stroke-opacity=".25" stroke-width="2" stroke-linecap="round"/><path d="M48 77l37-24 37 24v17H48z" fill="#2b3733" stroke="#53695d"/><path d="M103 51v-8h12v19z" fill="#85504c"/><path d="m103 43 12 0" stroke="#d8d1c2" stroke-width="3" stroke-linecap="round"/><path d="m43 76 40-25q2-1 4 0l40 25" fill="none" stroke="#84978c" stroke-width="3.5" stroke-linecap="round"/><path d="m44 74 39-25q2-1 4 0l39 25" fill="none" stroke="#e1e5dd" stroke-opacity=".8" stroke-width="2" stroke-linecap="round"/><rect x="58" y="79" width="12" height="10" rx="1" fill="#ddb579"/><rect x="96" y="79" width="12" height="10" rx="1" fill="#ddb579"/><path d="M64 79v10m-6-5h12m32-5v10m-6-5h12" stroke="#6c503d" stroke-width="1"/><path d="M79 94V82a5 5 0 0 1 10 0v12" fill="#52665a"/><g clip-path="url(#christmas-chimney)"><g class="christmas-gift"><rect x="105" y="23" width="8" height="7" rx="1" fill="#c98a61"/><path d="M109 22v8m-4-5h8" stroke="#f2d492" stroke-width="1"/><path d="M109 22q-4-4-4-1 0 2 4 1 4-4 4-1 0 2-4 1" fill="none" stroke="#f2d492" stroke-width=".75"/></g><g class="christmas-santa"><path d="M78 31q1-10 10-10 9 0 10 10l-2 5H79z" fill="#ca595d"/><path d="M82 34h5v6h-6zm8 0h5l2 6h-6z" fill="#ac414a"/><path d="M81 39h6v3h-7a1 1 0 0 1 1-3Zm10 0h5l2 3h-7z" fill="#5f514e"/><path d="M81 38.8h6m4 0h5" stroke="#eee6d9" stroke-width="1.3" stroke-linecap="round"/><path d="M80 33h16" stroke="#eee6d9" stroke-width="1.6" stroke-linecap="round"/><path d="M79.7 30.8h17" stroke="#413432" stroke-width="2" stroke-linecap="round"/><rect x="86.4" y="29.4" width="3.4" height="2.8" rx=".5" fill="#d2aa65"/><path d="m94 24 7 3" stroke="#c95b60" stroke-width="4" stroke-linecap="round"/><path d="m99.6 26.6 1.3.6" stroke="#f4ebe1" stroke-width="2.8" stroke-linecap="round"/><circle cx="103" cy="28" r="1.8" fill="#e7ba9c"/><circle cx="88" cy="17" r="5.3" fill="#edc1a2"/><path d="M82 16q2 7 7 8 4-2 4-6l-3 1-4-1z" fill="#eee6d9"/><path d="M82 15q1-8 7-8 4 0 5 6l-3-1-7 5z" fill="#c5575b"/><path d="m82 16 10-3" stroke="#f4ebe1" stroke-width="2" stroke-linecap="round"/><circle cx="94" cy="13" r="1.7" fill="#f4ebe1"/><circle cx="90.4" cy="16.5" r=".55" fill="#433630"/></g></g><path d="M103 43h12v2h-12z" fill="#d4b7a6"/></svg>';
    $("rail").prepend(delivery);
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
  // Back to the team's season: nothing kept on this device, so a later change in config.js reaches it too
  savePref(christmasKey, christmasOn === christmasTeam() ? "" : christmasOn ? "on" : "off");
  const url = new URL(location.href);
  url.searchParams.delete("holiday");
  history.replaceState(history.state, "", url);
  paintChristmas();
};
