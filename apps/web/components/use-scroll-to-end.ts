import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

const AT_END_WITHIN = 2;

const toEnd = (element: HTMLElement | null): void => {
  if (element !== null) element.scrollTop = element.scrollHeight;
};

export function useScrollToEnd(region: RefObject<HTMLElement | null>, ...added: readonly unknown[]): () => void {
  const atEnd = useRef(true);

  useLayoutEffect(() => {
    atEnd.current = true;
    toEnd(region.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- what was added is what the region scrolls for, not what the effect reads
  }, added);

  useEffect(() => {
    const element = region.current;
    if (element === null) return undefined;
    const observer = new ResizeObserver(() => {
      if (atEnd.current) toEnd(element);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [region]);

  return () => {
    const element = region.current;
    if (element !== null) {
      atEnd.current = element.scrollHeight - element.scrollTop - element.clientHeight < AT_END_WITHIN;
    }
  };
}
