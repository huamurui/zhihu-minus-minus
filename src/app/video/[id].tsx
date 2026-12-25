import { useQuery } from '@tanstack/react-query';
import { Stack, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { getZhihuVideoPlayback } from '@/api/zhihu/video';
import { VideoDownloadButton } from '@/features/video/VideoDownloadButton';
import {
  type PlaybackSource,
  VideoPlayback,
} from '@/features/video/VideoPlayback';
import { VideoStage } from '@/features/video/VideoStage';
import { useAppRouter } from '@/hooks/useAppRouter';
import { useImmersiveScreen } from '@/hooks/useImmersiveScreen';
import { getAuthSessionVersion, useAuthStore } from '@/store/useAuthStore';
import { isPlayableVideoUrl } from '@/utils/zhihuVideo';
import { getVideoCoverUrl } from '@/utils/zhihuVideoRoute';

export default function VideoDetailScreen() {
  const params = useLocalSearchParams<{
    id: string;
    title?: string;
    source?: string;
    uri?: string;
    cover?: string;
  }>();
  const router = useAppRouter();
  const id = typeof params.id === 'string' ? params.id : '';
  const kind = params.source ?? 'zvideo';
  const uri = typeof params.uri === 'string' ? params.uri : '';
  const title =
    typeof params.title === 'string' ? params.title.slice(0, 300) : '';
  const direct = kind === 'direct';
  const valid = direct
    ? id === 'direct' && isPlayableVideoUrl(uri)
    : (kind === 'lens' || kind === 'zvideo') && /^\d+$/.test(id);
  const focused = useIsFocused();
  useImmersiveScreen(focused);
  const sessionVersion = useAuthStore(() => getAuthSessionVersion());
  const [attempt, setAttempt] = useState(0);
  const query = useQuery({
    queryKey: ['video-playback', sessionVersion, kind, id, attempt],
    queryFn: async ({ signal }) => {
      if (kind !== 'lens' && kind !== 'zvideo') throw new Error('视频地址无效');
      const detail = await getZhihuVideoPlayback(id, kind, { signal });
      if (sessionVersion !== getAuthSessionVersion())
        throw new Error('登录状态已变化');
      return detail;
    },
    enabled: valid && !direct && focused,
    // Signed playback URLs expire. Fetch them when opening, keep no inactive cache.
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const retry = () => setAttempt((current) => current + 1);
  const sources: readonly PlaybackSource[] =
    direct && valid
      ? [
          {
            url: uri,
            format: /\.m3u8$/i.test(new URL(uri).pathname) ? 'hls' : 'mp4',
          },
        ]
      : (query.data?.sources ?? []);

  const back = () => router.back();
  const shownTitle = title || query.data?.title;
  const coverUrl =
    getVideoCoverUrl(params.cover) ?? getVideoCoverUrl(query.data?.coverUrl);

  return (
    <>
      <Stack.Screen
        options={{ headerShown: false, title: shownTitle || '视频' }}
      />
      {focused ? <StatusBar style="light" /> : null}
      {!valid ? (
        <VideoStage title={title} message="无效的视频地址" onBack={back} />
      ) : !direct && query.isError && !query.isFetching ? (
        <VideoStage
          title={shownTitle}
          message="视频信息加载失败"
          onRetry={retry}
          onBack={back}
        />
      ) : sources.length && !query.isFetching ? (
        <VideoPlayback
          key={`${sessionVersion}:${kind}:${id}:${attempt}:${direct ? uri : query.dataUpdatedAt}`}
          sources={sources}
          title={shownTitle}
          coverUrl={coverUrl}
          action={
            <VideoDownloadButton
              request={{
                key: direct ? uri : `${kind}:${id}`,
                title: shownTitle,
                sources,
              }}
            />
          }
          onRetry={retry}
          onBack={back}
        />
      ) : (
        <VideoStage title={shownTitle} coverUrl={coverUrl} onBack={back} />
      )}
    </>
  );
}
