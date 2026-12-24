import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

export type BarRoom = {
  readonly box: RefObject<HTMLDivElement | null>;
  readonly label: RefObject<HTMLSpanElement | null>;
  readonly width: number;
  readonly figure: number;
};

export function useBarRoom(text: string): BarRoom {
  const box = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const [room, setRoom] = useState({ width: 0, figure: 0 });

  useLayoutEffect(() => {
    const measure = (): void => {
      setRoom({
        width: box.current?.getBoundingClientRect().width ?? 0,
        figure: label.current?.getBoundingClientRect().width ?? 0,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const element of [box.current, label.current]) {
      if (element !== null) {
        observer.observe(element);
      }
    }
    return () => {
      observer.disconnect();
    };
  }, [text]);

  return { box, label, ...room };
}
