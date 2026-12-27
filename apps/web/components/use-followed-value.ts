import { useState } from 'react';

export function useFollowedValue(given: boolean | string, show: () => void): (save: Promise<void>) => void {
  const [lastGiven, setLastGiven] = useState(given);
  const [unanswered, setUnanswered] = useState(0);
  if (lastGiven !== given) {
    setLastGiven(given);
    if (unanswered === 0) {
      show();
    }
  }
  return (save) => {
    setUnanswered((count) => count + 1);
    const answered = (): void => {
      setUnanswered((count) => count - 1);
    };
    save.then(answered, answered);
  };
}
