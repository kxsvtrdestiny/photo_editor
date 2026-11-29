export function defaultTransform() {
  return { rotation: 0, flipX: 1, flipY: 1 };
}

export function applyTransform(transform, operation) {
  switch (operation) {
    case "left": transform.rotation = (transform.rotation + 270) % 360; break;
    case "right": transform.rotation = (transform.rotation + 90) % 360; break;
    case "flip-x": transform.flipX *= -1; break;
    case "flip-y": transform.flipY *= -1; break;
  }
}

export function outputDimensions(image, rotation) {
  const { naturalWidth: width, naturalHeight: height } = image;
  return rotation % 180 === 0 ? { width, height } : { width: height, height: width };
}
