const $ = (id) => document.getElementById(id);
const icons = {
  check: "M9 12l2 2 4-5 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  cross: "M9 9l6 6m0-6-6 6 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  close: "M5 5l14 14M5 19 19 5",
  down: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6",
  moon: "M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2",
  open: "M14 3h7v7M21 3 10 14M10 4H4v16h16v-6",
  log: "M3 4h18v16H3ZM7 9l3 3-3 3m6 0h4",
  time: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  image: "M3 4h18v16H3ZM3 17l6-6 5 5 3-3 4 4M16 9h.1",
  play: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M10 8l6 4-6 4z",
  compare: "M3 5h5v14H3ZM16 5h5v14h-5ZM12 2v20",
  commit: "M1 12h6m10 0h6M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0",
  zip: "M3 7h18v14H3ZM2 3h20v4H2ZM9 12h6",
};
const icon = (k) =>
  '<i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  icons[k] +
  '"/></svg></i>';
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => (el.outerHTML = icon(el.dataset.icon)));
function theme(value) {
  document.documentElement.dataset.theme = value;
  $("theme").innerHTML = icon(value === "dark" ? "sun" : "moon");
  $("theme").title = value === "dark" ? "Use light theme" : "Use dark theme";
}
theme(localStorage.getItem("theme") || "light");
$("theme").onclick = () => {
  theme(document.documentElement.dataset.theme === "light" ? "dark" : "light");
  localStorage.setItem("theme", document.documentElement.dataset.theme);
};
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const short = (r) => esc(r.commit.slice(0, 9));
const date = (r) =>
  new Date(r.finished).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
const duration = (r) => ((r.finished - r.started) / 1000).toFixed(1) + "s";
const pill = (ok, label) =>
  '<span class="pill ' +
  (ok ? "" : "bad") +
  '">' +
  icon(ok ? "check" : "cross") +
  esc(label) +
  "</span>";
const state = (r) =>
  r.digest && !r.intact
    ? pill(false, "Modified")
    : pill(
        r.status === "green",
        { green: "Passed", red: "Failed", error: "Error" }[r.status] ||
          "Unknown",
      );
const url = (r, f) => "/runs/" + r.id + "/" + f;
const link = (r, f, label, k, style = "") =>
  '<a target="_blank" rel="noopener" class="' +
  style +
  '" href="' +
  url(r, f) +
  '">' +
  icon(k) +
  label +
  "</a>";
let data,
  selected,
  last = "",
  follow = true;
function renderRuns() {
  const q = $("query").value.trim().toLowerCase();
  const rows = data.rows.filter((r) =>
    [r.commit, r.subject, r.status, ...r.checks.map((t) => t.name)]
      .join(" ")
      .toLowerCase()
      .includes(q),
  );
  $("total").textContent = rows.length + (rows.length === 1 ? " run" : " runs");
  $("runs").replaceChildren(
    ...rows.map((r) => {
      const b = document.createElement("button");
      b.className = "run";
      b.dataset.id = r.id;
      b.setAttribute("aria-pressed", r.id === selected);
      b.innerHTML =
        '<div class="row"><span class="line">' +
        icon("commit") +
        "<code>" +
        short(r) +
        "</code></span>" +
        state(r) +
        "</div><strong>" +
        esc(r.subject || "Build verification") +
        '</strong><div class="row"><small>' +
        date(r) +
        '</small><small class="good">' +
        (data.best?.id === r.id
          ? "Recommended"
          : r === data.rows[0]
            ? "Latest"
            : duration(r)) +
        "</small></div>";
      b.onclick = () => {
        follow = r === data.rows[0];
        show(r.id);
      };
      return b;
    }),
  );
  if (!rows.length)
    $("runs").innerHTML =
      '<p class="empty">' + (q ? "No matching runs." : "No runs yet.") + "</p>";
}
$("query").oninput = () => {
  if (data) renderRuns();
};
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && e.target !== $("query") && !$("viewer").open) {
    e.preventDefault();
    $("query").focus();
  }
});
function media(r, i, kind, other) {
  const t = r.checks[i];
  $("mediaTitle").textContent = t.name;
  const image = (x) =>
    '<img alt="Check screenshot for ' +
    short(x) +
    '" src="' +
    url(x, i + ".png") +
    '">';
  if (kind === "compare") {
    $("media").innerHTML =
      '<div class="row"><small>Reference · ' +
      short(other) +
      "</small><small>Selected · " +
      short(r) +
      '</small></div><div class="stage" style="--split:50%">' +
      image(other) +
      image(r) +
      '</div><input type="range" id="split" aria-label="Screenshot split position" min="0" max="100" value="50"><small>Drag the divider to compare the two screenshots.</small>';
    const stage = document.querySelector(".stage"),
      slider = $("split");
    slider.oninput = () =>
      stage.style.setProperty("--split", slider.value + "%");
    function move(e) {
      const box = stage.getBoundingClientRect();
      slider.value = ((e.clientX - box.left) * 100) / box.width;
      slider.oninput();
    }
    stage.onpointerdown = (e) => {
      stage.setPointerCapture(e.pointerId);
      move(e);
    };
    stage.onpointermove = (e) => {
      if (stage.hasPointerCapture(e.pointerId)) move(e);
    };
  } else
    $("media").innerHTML =
      kind === "image"
        ? image(r)
        : '<video controls autoplay muted src="' +
          url(r, i + ".webm") +
          '"></video>';
  $("viewer").showModal();
}
$("close").onclick = () => $("viewer").close();
$("viewer").onclose = () => $("media").replaceChildren();
// Find the changed area in the two actual screenshots. Never use pixels to grade a check.
async function highlight(el, a, b, index) {
  const images = await Promise.all(
    [a, b].map(async (r) => {
      const image = new Image();
      image.src = url(r, index + ".png");
      await image.decode();
      return image;
    }),
  );
  const w = images[0].naturalWidth,
    h = images[0].naturalHeight;
  if (
    !el.isConnected ||
    w !== images[1].naturalWidth ||
    h !== images[1].naturalHeight ||
    w * h > 4000000
  )
    return;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const [ref, now] = images.map((img) => {
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, w, h).data;
  });
  let x1 = w,
    x2 = 0,
    y1 = h,
    y2 = 0,
    count = 0;
  for (let j = 0; j < ref.length; j += 4) {
    if (
      Math.max(
        Math.abs(ref[j] - now[j]),
        Math.abs(ref[j + 1] - now[j + 1]),
        Math.abs(ref[j + 2] - now[j + 2]),
      ) <= 24
    )
      continue;
    const x = (j / 4) % w,
      y = Math.floor(j / 4 / w);
    x1 = Math.min(x1, x);
    x2 = Math.max(x2, x);
    y1 = Math.min(y1, y);
    y2 = Math.max(y2, y);
    count++;
  }
  if (!count) {
    el.textContent =
      "The screenshots look the same. Review the replay for timing changes.";
    return;
  }
  const width = Math.min(w, Math.max(280, x2 - x1 + 48)),
    height = Math.min(h, Math.max(64, y2 - y1 + 32));
  const left = Math.max(
    0,
    Math.min(w - width, Math.floor((x1 + x2 - width) / 2)),
  );
  const top = Math.max(
    0,
    Math.min(h - height, Math.floor((y1 + y2 - height) / 2)),
  );
  el.innerHTML =
    "<small>Visual changes · " +
    count.toLocaleString("en-US") +
    ' pixels</small><div class="pair"></div>';
  images.forEach((img, i) => {
    const tile = document.createElement("div");
    tile.innerHTML =
      "<small>" +
      (i ? "Selected · " + short(b) : "Reference · " + short(a)) +
      "</small>";
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    c.setAttribute(
      "aria-label",
      i ? "Selected screenshot detail" : "Reference screenshot detail",
    );
    c.getContext("2d").drawImage(
      img,
      left,
      top,
      width,
      height,
      0,
      0,
      width,
      height,
    );
    tile.append(c);
    el.querySelector(".pair").append(tile);
  });
}
function show(id) {
  selected = id;
  const r = data.rows.find((x) => x.id === id);
  for (const b of $("runs").querySelectorAll("button"))
    b.setAttribute("aria-pressed", b.dataset.id === id);
  if (!r) {
    $("detail").innerHTML =
      '<p class="empty">Run <code>lastgreen check</code> to verify your first commit.</p>';
    return;
  }
  const other =
    data.best?.id === id
      ? data.rows.find((x) => x.id !== id && x.checks.length)
      : data.best;
  const passed = r.checks.filter((t) => t.ok).length;
  const delta = passed - (other?.checks.filter((t) => t.ok).length ?? 0);
  const controls = (i, k, label, symbol) =>
    '<button class="action ' +
    k +
    '" data-index="' +
    i +
    '" data-kind="' +
    k +
    '">' +
    icon(symbol) +
    label +
    "</button>";
  $("detail").innerHTML =
    '<div class="top"><div class="row"><h2>' +
    esc(r.subject || "Run details") +
    "</h2>" +
    state(r) +
    "</div>" +
    '<div class="line meta">' +
    icon("commit") +
    "<code>" +
    short(r) +
    "</code> · " +
    date(r) +
    " · " +
    icon("time") +
    duration(r) +
    "</div>" +
    '<div class="row tools"><b>Check results</b><div class="line">' +
    link(r, "build.log", "Build log", "log") +
    (r.intact ? link(r, "open", "Preview", "open") : "") +
    "</div></div></div>" +
    '<div class="summary row"><div class="line"><div class="meter">' +
    r.checks
      .map((t) => '<span class="' + (t.ok ? "" : "fail") + '"></span>')
      .join("") +
    "</div>" +
    passed +
    " of " +
    r.checks.length +
    " passed</div>" +
    (other && r.checks.length && other.checks.length
      ? "<small>" +
        (delta === 0
          ? "Same pass count"
          : (delta > 0 ? "+" : "") +
            delta +
            " passing " +
            (Math.abs(delta) === 1 ? "check" : "checks")) +
        " vs. " +
        short(other) +
        "</small>"
      : "") +
    "</div>" +
    (r.error ? '<pre class="bad">' + esc(r.error) + "</pre>" : "") +
    (r.digest && !r.intact
      ? '<p class="empty">Files changed or disappeared. Run the checks again.</p>'
      : "") +
    r.checks
      .map(
        (t, i) =>
          '<div class="test"><div class="row"><div><h3>' +
          esc(t.name) +
          "</h3><small>" +
          (t.required ? "Required" : "Optional") +
          "</small></div>" +
          pill(t.ok, t.ok ? "Passed" : "Failed") +
          "</div>" +
          (t.error
            ? '<details class="failure"><summary>Error details</summary><pre class="bad">' +
              esc(t.error) +
              "</pre></details>"
            : "") +
          (!t.ok && t.image && other?.checks[i]?.ok && other.checks[i].image
            ? '<div class="crop" data-check="' + i + '"></div>'
            : "") +
          '<div class="line actions">' +
          (t.image ? controls(i, "image", "Screenshot", "image") : "") +
          (t.video ? controls(i, "video", "Replay", "play") : "") +
          (t.image && other?.checks[i]?.image
            ? controls(i, "compare", "Compare", "compare")
            : "") +
          "</div></div>",
      )
      .join("");
  for (const el of $("detail").querySelectorAll("[data-check]"))
    highlight(el, other, r, Number(el.dataset.check)).catch(() => el.remove());
  $("detail")
    .querySelectorAll("[data-kind]")
    .forEach(
      (b) =>
        (b.onclick = () => media(r, +b.dataset.index, b.dataset.kind, other)),
    );
}
async function update() {
  try {
    const res = await fetch("/api");
    if (!res.ok) throw Error();
    const raw = await res.text();
    data = JSON.parse(raw);
    const { rows, best, active } = data;
    $("alert").textContent = "";
    $("live").className = "";
    $("live").textContent = active
      ? "Checking " + active.slice(0, 9)
      : "Local server";
    if (last === raw) return;
    $("project").textContent = data.name;
    $("demo").hidden = !data.demo;
    $("label").innerHTML = best
      ? icon("check") + "Recommended build"
      : "Build status";
    $("title").innerHTML = best
      ? esc(best.subject || "Verified build") +
        " <code>" +
        short(best) +
        "</code>"
      : "No verified build yet";
    if (best) {
      const failed = rows[0].checks.filter((t) => t.required && !t.ok);
      const why =
        best.id === rows[0].id
          ? "This is the latest run."
          : failed.length
            ? "Failed in the latest run: " +
              failed.map((t) => t.name).join(", ") +
              "."
            : "An earlier run still ranks highest.";
      $("caption").textContent =
        best.checks.filter((t) => t.ok).length +
        " of " +
        best.checks.length +
        " checks passed. " +
        why;
    } else
      $("caption").textContent =
        "A build must pass every required check and retain its original files.";
    $("open").innerHTML = best
      ? link(best, "open", "Open verified build", "open", "btn") +
        '<a class="btn secondary" href="/bundle/' +
        best.id +
        '.zip" title="Includes the verified site, handoff notes and test evidence">' +
        icon("zip") +
        "Download ZIP</a>"
      : "";
    if (follow || !rows.some((x) => x.id === selected)) selected = rows[0]?.id;
    renderRuns();
    show(selected);
    last = raw;
  } catch {
    $("live").textContent = "Offline";
    $("live").className = "off";
    $("alert").textContent =
      "Connection lost. Check your local LastGreen server. Retrying in five seconds.";
  } finally {
    setTimeout(update, 5000);
  }
}
update();
