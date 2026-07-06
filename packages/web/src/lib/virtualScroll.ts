export type ScrollOffsetRef = { current: number | null };

export function restoreVirtualScrollTop(
  element: { scrollTop: number } | null,
  savedScrollTop: ScrollOffsetRef,
) {
  if (!element || savedScrollTop.current === null) return;
  element.scrollTop = savedScrollTop.current;
  savedScrollTop.current = null;
}
