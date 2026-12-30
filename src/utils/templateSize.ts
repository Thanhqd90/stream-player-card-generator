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
    designSize: undefined,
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
  const { width: designWidth, height: designHeight } =
    template.designSize ?? template;
  const scale =
    Math.min(newWidth / designWidth, newHeight / designHeight) /
    Math.min(template.width / designWidth, template.height / designHeight);
  const size = (value: number, by: number) =>
    value > 0 ? Math.max(1, Math.round(value * by)) : value;

  const scaleElement = (el: TemplateElement): TemplateElement => {
    const coversCard =
      el.width >= template.width || el.height >= template.height;
    const keepsShape =
      !coversCard && (el.type === "image" || el.shapeType === "ellipse");
    const evenScale = Math.min(
      scale,
      newWidth / el.width,
      newHeight / el.height,
    );
    const newElementWidth = size(el.width, keepsShape ? evenScale : scaleX);
    const newElementHeight = size(el.height, keepsShape ? evenScale : scaleY);
    // Growing evenly can take more room than there is at the edge of the card.
    const place = (
      center: number,
      newSize: number,
      cardSize: number,
      wasInside: boolean,
    ) => {
      const start = Math.round(center - newSize / 2);
      return wasInside
        ? Math.max(0, Math.min(start, cardSize - newSize))
        : start;
    };
    const scaled: TemplateElement = {
      ...el,
      x: place(
        (el.x + el.width / 2) * scaleX,
        newElementWidth,
        newWidth,
        el.x >= 0 && el.x + el.width <= template.width,
      ),
      y: place(
        (el.y + el.height / 2) * scaleY,
        newElementHeight,
        newHeight,
        el.y >= 0 && el.y + el.height <= template.height,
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
    // Text that is centered by a line as high as its box needs that line to
    // follow the box.
    const isLineAsHighAsBox =
      el.type === "text" &&
      !!el.lineHeight &&
      !!el.fontSize &&
      Math.abs(el.lineHeight * el.fontSize - el.height) < 1;
    if (isLineAsHighAsBox && scaled.fontSize)
      scaled.lineHeight = newElementHeight / scaled.fontSize;
    return scaled;
  };

  return {
    ...template,
    width: newWidth,
    height: newHeight,
    designSize: { width: designWidth, height: designHeight },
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
