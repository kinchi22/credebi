import { useRouter } from 'next/navigation';
import { startTransition } from 'react';

export function useSectionRetry(): () => void {
  const router = useRouter();
  return () => {
    startTransition(() => {
      router.refresh();
    });
  };
}
