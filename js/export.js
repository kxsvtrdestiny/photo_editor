import { filterString } from "./filters.js";
import { outputDimensions } from "./transform.js";

export async function downloadImage(image, filters, { rotation, flipX, flipY }) {
  const canvas = document.createElement("canvas");
  const { width, height } = outputDimensions(image, rotation);
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("无法创建绘图画布。");

  if ("filter" in context) {
    context.filter = filterString(filters);
  } else if (filters.brightness !== 100 || filters.saturate !== 100 || filters.invert || filters.grayscale) {
    throw new Error("当前浏览器无法导出滤镜，请使用支持 Canvas 滤镜的浏览器。");
  }

  context.translate(width / 2, height / 2);
  context.rotate(rotation * Math.PI / 180);
  context.scale(flipX, flipY);
  context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);

  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob || !blob.size) throw new Error("无法生成 PNG。请尝试尺寸较小的图片。");

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "pixel-studio-edited.png";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
