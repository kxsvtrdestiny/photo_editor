import { defaultFilters, filterSettings, filterString } from "./filters.js";
import { applyTransform, defaultTransform, outputDimensions } from "./transform.js";
import { downloadImage } from "./export.js";

const state = {
  image: null,
  imageUrl: null,
  filters: defaultFilters(),
  transform: defaultTransform(),
  activeFilter: "brightness",
  saving: false
};

const find = selector => document.querySelector(selector);
const stage = find("#stage");
const fileInput = find("#file");
const slot = find("#image-slot");
const slider = find("#intensity");
const filterButtons = document.querySelectorAll("[data-filter]");
const transformButtons = document.querySelectorAll("[data-transform]");
const resetButton = find("#reset");
const saveButton = find("#save");
const status = find("#status");
let uploadVersion = 0;

function notify(message = "", error = false) {
  status.textContent = message;
  status.toggleAttribute("data-error", error);
}

function fitPreview() {
  if (!state.image) return;
  const { width, height } = outputDimensions(state.image, state.transform.rotation);
  const scale = Math.min(1, (stage.clientWidth - 28) / width, (stage.clientHeight - 28) / height);
  state.image.style.width = `${state.image.naturalWidth * scale}px`;
  state.image.style.height = `${state.image.naturalHeight * scale}px`;
}

function renderPreview() {
  if (!state.image) return;
  const { rotation, flipX, flipY } = state.transform;
  state.image.style.filter = filterString(state.filters);
  state.image.style.transform = `rotate(${rotation}deg) scale(${flipX}, ${flipY})`;
  const { width, height } = outputDimensions(state.image, rotation);
  find("#dimensions").textContent = `${width} × ${height} px`;
  fitPreview();
}

function renderControls() {
  const { label, max } = filterSettings[state.activeFilter];
  find('label[for="intensity"]').textContent = label;
  find("#range-max").textContent = `${max}%`;
  slider.max = max;
  slider.value = state.filters[state.activeFilter];
  find("#filter-value").value = `${slider.value}%`;
  for (const button of filterButtons) {
    button.setAttribute("aria-pressed", button.dataset.filter === state.activeFilter);
  }
  find('[data-transform="flip-x"]').setAttribute("aria-pressed", state.transform.flipX === -1);
  find('[data-transform="flip-y"]').setAttribute("aria-pressed", state.transform.flipY === -1);
  find("#controls").disabled = !state.image || state.saving;
  resetButton.disabled = !state.image || state.saving;
  saveButton.disabled = !state.image || state.saving;
  saveButton.querySelector("span").textContent = state.saving ? "正在保存…" : "保存图片";
  saveButton.setAttribute("aria-busy", state.saving);
  fileInput.disabled = state.saving;
  for (const button of document.querySelectorAll(".choose")) button.disabled = state.saving;
}

function resetEdits() {
  state.filters = defaultFilters();
  state.transform = defaultTransform();
  state.activeFilter = "brightness";
  renderControls();
  renderPreview();
}

async function loadImage(file) {
  if (!file || state.saving) return;
  const version = ++uploadVersion;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.alt = "正在编辑的图片";
  image.src = url;

  try {
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("Invalid image dimensions");
  } catch {
    URL.revokeObjectURL(url);
    if (version === uploadVersion) notify("无法打开这张图片，请选择有效的 JPG、PNG 或 WebP 文件。", true);
    return;
  }

  if (version !== uploadVersion || state.saving) {
    URL.revokeObjectURL(url);
    return;
  }

  const previousUrl = state.imageUrl;
  state.image = image;
  state.imageUrl = url;
  slot.replaceChildren(image);
  if (previousUrl) URL.revokeObjectURL(previousUrl);
  slot.hidden = false;
  find("#empty").hidden = true;
  find("#filename").textContent = file.name;
  find("#filename").title = file.name;
  resetEdits();
  notify();
}

for (const button of document.querySelectorAll(".choose")) {
  button.addEventListener("click", () => fileInput.click());
}
fileInput.addEventListener("change", () => {
  loadImage(fileInput.files[0]);
  fileInput.value = "";
});
stage.addEventListener("dragover", event => {
  if (!event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = state.saving ? "none" : "copy";
  stage.classList.toggle("dragging", !state.saving);
});
stage.addEventListener("dragleave", event => {
  if (!stage.contains(event.relatedTarget)) stage.classList.remove("dragging");
});
stage.addEventListener("drop", event => {
  event.preventDefault();
  stage.classList.remove("dragging");
  loadImage(event.dataTransfer.files[0]);
});

for (const button of filterButtons) {
  button.addEventListener("click", () => {
    state.activeFilter = button.dataset.filter;
    renderControls();
  });
}
slider.addEventListener("input", () => {
  state.filters[state.activeFilter] = Number(slider.value);
  find("#filter-value").value = `${slider.value}%`;
  renderPreview();
});
for (const button of transformButtons) {
  button.addEventListener("click", () => {
    applyTransform(state.transform, button.dataset.transform);
    renderControls();
    renderPreview();
  });
}
resetButton.addEventListener("click", () => {
  resetEdits();
  notify("已恢复原图设置。");
});
saveButton.addEventListener("click", async () => {
  if (!state.image || state.saving) return;
  state.saving = true;
  renderControls();
  notify("正在生成 PNG…");
  try {
    await downloadImage(state.image, state.filters, state.transform);
    notify("已发起 PNG 下载。");
  } catch (error) {
    notify(`保存失败。${error.message || "请重试。"}`, true);
  } finally {
    state.saving = false;
    renderControls();
  }
});

new ResizeObserver(fitPreview).observe(stage);
