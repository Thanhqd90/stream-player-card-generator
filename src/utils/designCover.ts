// Covers sample text and photos that are part of an uploaded design.
export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

// The most typical color of RGBA pixels, or null when they are transparent.
// The median ignores a few pixels of text or line art among the background.
export function medianColor(data: ArrayLike<number>): string | null {
  const channels: number[][] = [[], [], []];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    channels.forEach((channel, c) => channel.push(data[i + c]));
  }
  if (channels[0].length === 0) return null;

  return `#${channels
    .map((channel) => {
      channel.sort((a, b) => a - b);
      return channel[channel.length >> 1].toString(16).padStart(2, "0");
    })
    .join("")}`;
}

/** Black or white, whichever is readable on the given #rrggbb color. */
export function readableOn(color: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? "#000000" : "#ffffff";
}

// The part of the design to paint over. Photos get a margin, because their
// frame or soft edge often reaches just past the box.
export function getCoverArea(
  box: Area,
  isPhoto: boolean,
  design: { width: number; height: number },
): Area {
  const margin = isPhoto ? Math.round(design.width * 0.01) : 0;
  const left = Math.max(0, Math.floor(box.x) - margin);
  const top = Math.max(0, Math.floor(box.y) - margin);
  return {
    x: left,
    y: top,
    width: Math.min(design.width, Math.ceil(box.x + box.width) + margin) - left,
    height:
      Math.min(design.height, Math.ceil(box.y + box.height) + margin) - top,
  };
}

// The background color of a box: just inside its edge for text, which usually
// has some room around it, and just outside for a photo, which fills its box.
export function findBackgroundColor(
  context: CanvasRenderingContext2D,
  box: Area,
  isPhoto: boolean,
): string | null {
  const { width, height } = context.canvas;
  const inner = getCoverArea(box, isPhoto, { width, height });
  const strip = clamp(
    Math.round(Math.min(inner.width, inner.height) * 0.1),
    2,
    12,
  );
  const grow = isPhoto ? strip : 0;
  const left = Math.max(0, inner.x - grow);
  const top = Math.max(0, inner.y - grow);
  const right = Math.min(width, inner.x + inner.width + grow);
  const bottom = Math.min(height, inner.y + inner.height + grow);

  const pixels: number[] = [];
  const add = (x: number, y: number, w: number, h: number) => {
    const { data } = context.getImageData(x, y, w, h);
    for (let i = 0; i < data.length; i++) pixels.push(data[i]);
  };
  // A photo that reaches the edge of the card has nothing outside it there.
  if (!isPhoto || top < inner.y) add(left, top, right - left, strip);
  if (!isPhoto || bottom > inner.y + inner.height)
    add(left, bottom - strip, right - left, strip);
  if (!isPhoto || left < inner.x) add(left, top, strip, bottom - top);
  if (!isPhoto || right > inner.x + inner.width)
    add(right - strip, top, strip, bottom - top);
  return medianColor(pixels);
}
