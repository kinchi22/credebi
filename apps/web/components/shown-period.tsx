'use client';

import { useEffect } from 'react';
import { useActiveTooltipLabel } from 'recharts';

export function ShownPeriod({ onShow }: { readonly onShow: (period: string) => void }): null {
  const label = useActiveTooltipLabel();
  useEffect(() => {
    if (label !== undefined) {
      onShow(String(label));
    }
  }, [label, onShow]);
  return null;
}
