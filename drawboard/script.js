"use strict";

const logicalWidth = 1000;
const logicalHeight = 650;
const pixelScale = 2;
const board = document.querySelector("#board");
const preview = document.querySelector("#preview");
for (const canvas of [board, preview]) {
  canvas.width = logicalWidth * pixelScale;
  canvas.height = logicalHeight * pixelScale;
}
const paint = board.getContext("2d", { alpha: false });
const draft = preview.getContext("2d");
for (const context of [paint, draft]) {
  context.scale(pixelScale, pixelScale);
  context.lineCap = "round";
  context.lineJoin = "round";
}

const toolLabels = {
  brush: ["画笔", "按住并拖动绘制线条"],
  eraser: ["橡皮", "按住并拖动擦除笔迹"],
  rectangle: ["长方形", "拖动确定长方形范围"],
  circle: ["圆形", "拖动确定圆形大小"],
  triangle: ["三角形", "拖动确定三角形范围"]
};
const tools = document.querySelectorAll("[data-tool]");
const swatches = document.querySelectorAll("[data-color]");
const modes = document.querySelectorAll("[data-mode]");
const widthInput = document.querySelector("#width");
const widthValue = document.querySelector("#width-value");
const colorInput = document.querySelector("#color");
const colorValue = document.querySelector("#color-value");
const toolName = document.querySelector("#active-tool");
const hint = document.querySelector("#hint");
const status = document.querySelector("#status");
const saveButton = document.querySelector("#save");

const settings = { tool: "brush", width: Number(widthInput.value), color: colorInput.value, mode: "stroke" };
let gesture = null;

function updateSelection(buttons, key, value) {
  for (const button of buttons) button.setAttribute("aria-pressed", button.dataset[key] === value);
}

function setTool(tool) {
  settings.tool = tool;
  updateSelection(tools, "tool", tool);
  [toolName.textContent, hint.textContent] = toolLabels[tool];
}

function setColor(color) {
  settings.color = color;
  colorInput.value = color;
  colorValue.textContent = color.toUpperCase();
  updateSelection(swatches, "color", color);
}

function report(message, failed = false) {
  status.textContent = message;
  status.toggleAttribute("data-error", failed);
}

function whiteBackground() {
  paint.fillStyle = "#ffffff";
  paint.fillRect(0, 0, logicalWidth, logicalHeight);
}

function clearPreview() {
  draft.clearRect(0, 0, logicalWidth, logicalHeight);
}

function pointFromEvent(event) {
  const rect = board.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(logicalWidth, (event.clientX - rect.left) * logicalWidth / rect.width)),
    y: Math.max(0, Math.min(logicalHeight, (event.clientY - rect.top) * logicalHeight / rect.height))
  };
}

function drawDot(point, width) {
  draft.beginPath();
  draft.arc(point.x, point.y, width / 2, 0, Math.PI * 2);
  draft.fill();
}

function drawLine(from, to) {
  draft.beginPath();
  draft.moveTo(from.x, from.y);
  draft.lineTo(to.x, to.y);
  draft.stroke();
}

function drawShape(start, end, { tool, mode }) {
  clearPreview();
  const left = Math.min(start.x, end.x);
  const top = Math.min(start.y, end.y);
  const width = Math.abs(end.x - start.x);
  const height = Math.abs(end.y - start.y);
  if (!width || !height) return;

  draft.beginPath();
  switch (tool) {
    case "rectangle":
      draft.rect(left, top, width, height);
      break;
    case "circle": {
      const radius = Math.min(width, height) / 2;
      draft.arc(left + width / 2, top + height / 2, radius, 0, Math.PI * 2);
      break;
    }
    case "triangle":
      draft.moveTo(left + width / 2, top);
      draft.lineTo(left + width, top + height);
      draft.lineTo(left, top + height);
      draft.closePath();
      break;
  }
  if (mode === "fill") draft.fill();
  else draft.stroke();
}

function startDrawing(event) {
  if (gesture || event.button !== 0) return;
  const start = pointFromEvent(event);
  const style = { ...settings };
  const isFreehand = style.tool === "brush" || style.tool === "eraser";
  const color = style.tool === "eraser" ? "#ffffff" : style.color;

  gesture = { pointerId: event.pointerId, start, last: start, style, isFreehand };
  draft.lineWidth = style.width;
  draft.strokeStyle = color;
  draft.fillStyle = color;
  board.setPointerCapture(event.pointerId);
  if (isFreehand) drawDot(start, style.width);
  report("");
}

function extendDrawing(event) {
  if (gesture?.pointerId !== event.pointerId) return;
  if (!gesture.isFreehand) {
    drawShape(gesture.start, pointFromEvent(event), gesture.style);
    return;
  }

  const samples = event.getCoalescedEvents?.();
  for (const sample of samples?.length ? samples : [event]) {
    const point = pointFromEvent(sample);
    if (point.x === gesture.last.x && point.y === gesture.last.y) continue;
    drawLine(gesture.last, point);
    gesture.last = point;
  }
}

function discardDrawing() {
  if (!gesture) return;
  const { pointerId } = gesture;
  gesture = null;
  clearPreview();
  if (board.hasPointerCapture(pointerId)) board.releasePointerCapture(pointerId);
}

function finishDrawing(event) {
  if (gesture?.pointerId !== event.pointerId) return;
  extendDrawing(event);
  paint.drawImage(preview, 0, 0, logicalWidth, logicalHeight);
  discardDrawing();
}

function cancelPointer(event) {
  if (gesture?.pointerId === event.pointerId) discardDrawing();
}

async function saveImage() {
  saveButton.disabled = true;
  saveButton.querySelector("span").textContent = "正在保存…";
  report("");
  try {
    const blob = await new Promise(resolve => board.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("PNG encoding failed");

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "drawing-board.png";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    report("已发起 PNG 下载。");
  } catch {
    report("无法保存图片，请重试。", true);
  } finally {
    saveButton.disabled = false;
    saveButton.querySelector("span").textContent = "保存图片";
  }
}

for (const button of tools) button.addEventListener("click", () => setTool(button.dataset.tool));
for (const button of swatches) button.addEventListener("click", () => setColor(button.dataset.color));
for (const button of modes) {
  button.addEventListener("click", () => {
    settings.mode = button.dataset.mode;
    updateSelection(modes, "mode", settings.mode);
  });
}
widthInput.addEventListener("input", () => {
  settings.width = Number(widthInput.value);
  widthValue.value = `${settings.width} px`;
});
colorInput.addEventListener("input", () => setColor(colorInput.value));

board.addEventListener("pointerdown", startDrawing);
board.addEventListener("pointermove", extendDrawing);
board.addEventListener("pointerup", finishDrawing);
board.addEventListener("pointercancel", cancelPointer);
board.addEventListener("lostpointercapture", cancelPointer);
document.querySelector("#clear").addEventListener("click", () => {
  discardDrawing();
  whiteBackground();
  report("画布已清空。");
});
saveButton.addEventListener("click", saveImage);
whiteBackground();
