import { CardTemplate, TemplateElement } from "../types/template";

// Longest side of a card, and of the artwork stored for it.
export const MAX_CARD_SIDE = 2400;

// Clamp an element's position/size to fit within the given canvas bounds.
export function clampElementToBounds(
  element: TemplateElement,
  boundsWidth: number,
  boundsHeight: number,
): TemplateElement {
  return {
    ...element,
    x: Math.max(0, Math.min(element.x, boundsWidth - element.width)),
    y: Math.max(0, Math.min(element.y, boundsHeight - element.height)),
    width: Math.max(20, Math.min(element.width, boundsWidth - element.x)),
    height: Math.max(20, Math.min(element.height, boundsHeight - element.y)),
  };
}

// Resize a template's canvas, re-clamping every element into the new bounds.
export function resizeTemplateCanvas(
  template: CardTemplate,
  width: number,
  height: number,
): CardTemplate {
  const safeWidth = Math.max(50, Math.round(width));
  const safeHeight = Math.max(50, Math.round(height));
  return {
    ...template,
    width: safeWidth,
    height: safeHeight,
    elements: template.elements.map((el) =>
      clampElementToBounds(el, safeWidth, safeHeight),
    ),
  };
}

// Change the card's size and take the layout along. When the shape of the card
// changes too, the boxes spread out over it, while text, photos and circles
// grow evenly so that they are not distorted.
export function scaleTemplate(
  template: CardTemplate,
  width: number,
  height: number,
): CardTemplate {
  const newWidth = Math.max(50, Math.round(width));
  const newHeight = Math.max(50, Math.round(height));
  const scaleX = newWidth / template.width;
  const scaleY = newHeight / template.height;
  const scale = Math.min(scaleX, scaleY);
  const size = (value: number, by: number) =>
    value > 0 ? Math.max(1, Math.round(value * by)) : value;

  const scaleElement = (el: TemplateElement): TemplateElement => {
    const coversCard =
      el.width >= template.width || el.height >= template.height;
    const keepsShape =
      !coversCard && (el.type === "image" || el.shapeType === "ellipse");
    const newElementWidth = size(el.width, keepsShape ? scale : scaleX);
    const newElementHeight = size(el.height, keepsShape ? scale : scaleY);
    const scaled: TemplateElement = {
      ...el,
      x: Math.round(
        el.x * scaleX + (el.width * scaleX - newElementWidth) / 2,
      ),
      y: Math.round(
        el.y * scaleY + (el.height * scaleY - newElementHeight) / 2,
      ),
      width: newElementWidth,
      height: newElementHeight,
    };
    for (const style of ["padding", "borderWidth", "borderRadius"] as const) {
      const value = el[style];
      if (value !== undefined) scaled[style] = size(value, scale);
    }
    for (const style of ["fontSize", "letterSpacing"] as const) {
      const value = el[style];
      if (value !== undefined)
        scaled[style] = Math.round(value * scale * 10) / 10;
    }
    return scaled;
  };

  return {
    ...template,
    width: newWidth,
    height: newHeight,
    elements: template.elements.map(scaleElement),
  };
}

// Read the natural pixel dimensions of an image from a data URL.
export function getImageDimensions(
  dataUrl: string,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () =>
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error("Failed to read image dimensions"));
    img.src = dataUrl;
  });
}
