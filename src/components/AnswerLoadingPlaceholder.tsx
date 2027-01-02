import { useEffect, useState } from 'react';
import { View } from '@/components/Themed';
import { ThemedLoadingIndicator } from '@/components/ThemedLoadingIndicator';
import type { RichContentLoadingPhase } from '@/features/rich-content';

type AnswerLoadingPhase = 'fetching-answer' | RichContentLoadingPhase;

const loadingMessages: Record<AnswerLoadingPhase, string> = {
  'fetching-answer': '正在获取回答…',
  'container-layout': '正在确认正文宽度…',
  'text-layout': '正在排版文字…',
  'content-layout': '正在布局正文内容…',
};

function LoadingIndicator({ message }: { message: string }) {
  return (
    <View
      className="items-center bg-transparent"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={message}
    >
      <ThemedLoadingIndicator initial size={28} />
    </View>
  );
}

function LayoutLoadingIndicator({ message }: { message: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 120);
    return () => clearTimeout(timer);
  }, []);
  return visible ? <LoadingIndicator message={message} /> : null;
}

export function AnswerLoadingPlaceholder({
  phase,
  minHeight = 200,
}: {
  phase: AnswerLoadingPhase;
  minHeight?: number;
}) {
  const message = loadingMessages[phase];
  return (
    <View
      className="justify-center items-center bg-transparent"
      style={{ minHeight }}
    >
      {phase === 'fetching-answer' ? (
        <LoadingIndicator message={message} />
      ) : (
        // Layout phases share one timer; entering from a fetch mounts a new wait.
        <LayoutLoadingIndicator message={message} />
      )}
    </View>
  );
}
