import { useCallback, useState } from 'react';
import { Keyboard } from 'react-native';
import { useSearchStore } from '@/store/useSearchStore';

export function useSearchInput() {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState<string | null>(null);
  const { addHistory } = useSearchStore();
  const change = useCallback((text: string) => {
    setQuery(text);
    setSubmittedQuery(null);
  }, []);
  const submit = useCallback(
    (value: string) => {
      const term = value.trim();
      if (!term) return;
      setQuery(term);
      setSubmittedQuery(term);
      addHistory(term);
      Keyboard.dismiss();
    },
    [addHistory],
  );
  return { query, submittedQuery, change, submit };
}
