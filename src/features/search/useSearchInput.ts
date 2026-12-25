import { useCallback, useState } from 'react';
import { Keyboard } from 'react-native';
import { useSearchStore } from '@/store/useSearchStore';

/** `initialQuery` 是从别处带来的词，直接出结果；不是读者自己输入的，不记进历史。 */
export function useSearchInput(initialQuery = '') {
  const [query, setQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState<string | null>(
    initialQuery || null,
  );
  // 停在搜索页时又点开另一个词，路由只换参数，页面不会重建。
  const [openedQuery, setOpenedQuery] = useState(initialQuery);
  if (openedQuery !== initialQuery) {
    setOpenedQuery(initialQuery);
    setQuery(initialQuery);
    setSubmittedQuery(initialQuery || null);
  }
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
