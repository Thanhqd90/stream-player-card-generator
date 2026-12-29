import React, { useEffect, useLayoutEffect, useRef } from "react";

const MIN_FONT_SIZE = 1;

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
  const paddingTop = parseFloat(boxStyle.paddingTop);
  // Text is only cut off at the edge of the box, so it may run into the padding.
  // The first line always counts as fitting: small boxes with a large padding
  // are common, and look fine.
  const isTooTall = text.offsetHeight > Math.max(box.clientHeight - paddingTop, lineHeight) + 1;
  const isTooWide = () => text.scrollWidth > text.clientWidth;
  if (!isTooTall && !isTooWide()) return;

  const roomInPadding = box.clientHeight - paddingTop - parseFloat(boxStyle.paddingBottom);
  const room = Math.max(roomInPadding, lineHeight);
  const isOneLine = !isLongText && room < lineHeight * 2;
  if (isOneLine) {
    // Keep the line as tall as it was, so smaller text stays centered in it.
    text.style.whiteSpace = "nowrap";
    text.style.lineHeight = `${lineHeight}px`;
  }

  let fits = MIN_FONT_SIZE;
  let tooLarge = fontSize;
  while (tooLarge - fits > 0.25) {
    const size = (fits + tooLarge) / 2;
    text.style.fontSize = `${size}px`;
    if (isTooWide() || (!isOneLine && text.offsetHeight > room)) tooLarge = size;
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
