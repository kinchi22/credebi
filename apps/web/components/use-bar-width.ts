import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

export type BarWidth = {
  readonly box: RefObject<HTMLDivElement | null>;
  readonly width: number;
};

export function useBarWidth(): BarWidth {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const measure = (): void => {
      setWidth(box.current?.getBoundingClientRect().width ?? 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (box.current !== null) {
      observer.observe(box.current);
    }
    return () => {
      observer.disconnect();
    };
  }, []);

  return { box, width };
}
