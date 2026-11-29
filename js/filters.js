export const filterSettings = {
  brightness: { label: "亮度", max: 200, initial: 100 },
  saturate: { label: "饱和度", max: 200, initial: 100 },
  invert: { label: "反相", max: 100, initial: 0 },
  grayscale: { label: "灰度", max: 100, initial: 0 }
};

export function defaultFilters() {
  return Object.fromEntries(
    Object.entries(filterSettings).map(([name, setting]) => [name, setting.initial])
  );
}

export function filterString(filters) {
  return Object.keys(filterSettings).map(name => `${name}(${filters[name]}%)`).join(" ");
}
