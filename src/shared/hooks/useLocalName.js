import { useState } from 'react';

/**
 * Persists a user display name in localStorage, scoped by app.
 * Each mini-app gets its own key so names don't cross-contaminate.
 *
 * @param {string} appKey  e.g. 'retro' | 'plan'
 */
export function useLocalName(appKey) {
  const storageKey = `1scrum_${appKey}_userName`;
  const [name, setNameState] = useState(() => localStorage.getItem(storageKey) || '');

  const setName = (value) => {
    localStorage.setItem(storageKey, value);
    setNameState(value);
  };

  const clearName = () => {
    localStorage.removeItem(storageKey);
    setNameState('');
  };

  return { name, setName, clearName };
}
