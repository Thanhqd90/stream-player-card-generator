import React, { useEffect, useLayoutEffect, useRef } from "react";

const MIN_FONT_SIZE = 1;
// How far letters like "g" reach below the middle of their line, as a part of
// the font size. The same for every text, so all players get the same size.
const REACH_BELOW_MIDDLE = 0.57;
// Losing this much of the lowest letters is not noticed, so it is no reason to
// change how a card looks.
const UNNOTICED = 0.11;

// Shrinks the text until all of it is visible in the box around it. Text that
// already fits is left exactly as the template says.
function fitText(text: HTMLElement, isLongText: boolean) {
  text.style.fontSize = "";
  text.style.lineHeight = "";
  text.style.whiteSpace = "";
  delete text.dataset.shrunkTo;

  const box = text.parentElement;
  if (!box || text.clientWidth === 0) return;

  const style = getComputedStyle(text);
  const fontSize = parseFloat(style.fontSize);
  const lineHeight = parseFloat(style.lineHeight) || fontSize * 1.2;
  const boxStyle = getComputedStyle(box);
  // Text in the middle of a low box has the padding above it to use as well.
  const isCentered = boxStyle.alignItems === "center";
  const paddingTop = isCentered ? 0 : parseFloat(boxStyle.paddingTop);
  // Text is only cut off at the edge of the box, so it may run into the padding.
  const visibleHeight = box.clientHeight - paddingTop;
  // The space around the letters of a single line may be cut off. That is
  // common in small boxes with a large padding, and looks fine.
  const isLineCut =
    visibleHeight > 0 &&
    lineHeight / 2 + fontSize * (REACH_BELOW_MIDDLE - UNNOTICED) > visibleHeight;
  const isTooTall =
    text.offsetHeight >
    (isCentered ? lineHeight : Math.max(visibleHeight, lineHeight)) + 1;
  const isTooWide = () => text.scrollWidth > text.clientWidth;
  if (!isLineCut && !isTooTall && !isTooWide()) return;

  const roomInPadding = visibleHeight - parseFloat(boxStyle.paddingBottom);
  const room = isLineCut ? visibleHeight : Math.max(roomInPadding, lineHeight);
  const isOneLine = isCentered || (!isLongText && room < lineHeight * 2);
  if (isOneLine) {
    // Keep the line as tall as it was, so smaller text stays centered in it,
    // unless the line itself is too tall for the box.
    text.style.whiteSpace = "nowrap";
    text.style.lineHeight = `${isLineCut ? visibleHeight : lineHeight}px`;
  }

  const isTooLarge = (size: number) =>
    isTooWide() ||
    (isOneLine
      ? isLineCut && size * REACH_BELOW_MIDDLE * 2 > visibleHeight
      : text.offsetHeight > room);
  if (!isTooLarge(fontSize)) return;

  let fits = MIN_FONT_SIZE;
  let tooLarge = fontSize;
  while (tooLarge - fits > 0.25) {
    const size = (fits + tooLarge) / 2;
    text.style.fontSize = `${size}px`;
    if (isTooLarge(size)) tooLarge = size;
    else fits = size;
  }
  text.style.fontSize = `${fits}px`;
  // Read by findTinyText.
  text.dataset.shrunkTo = String(fits);
}

interface FittedTextProps {
  isLongText: boolean;
  children: string;
}

const FittedText: React.FC<FittedTextProps> = ({ isLongText, children }) => {
  const ref = useRef<HTMLDivElement>(null);

  // After every render, because the box, font and text can all change the fit.
  useLayoutEffect(() => {
    if (ref.current) fitText(ref.current, isLongText);
  });

  // A font that arrives late has other widths than the one measured first.
  useEffect(() => {
    const refit = () => {
      if (ref.current) fitText(ref.current, isLongText);
    };
    document.fonts?.addEventListener("loadingdone", refit);
    return () => document.fonts?.removeEventListener("loadingdone", refit);
  }, [isLongText]);

  return (
    <div
      ref={ref}
      className={isLongText ? "whitespace-pre-line" : undefined}
      style={{ width: "100%" }}
    >
      {children}
    </div>
  );
};

export default FittedText;
