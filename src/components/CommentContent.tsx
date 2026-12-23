import React, { useMemo, useState } from 'react';
import {
  Image,
  Text as NativeText,
  View as NativeView,
  useWindowDimensions,
} from 'react-native';
import type { CommentStickers } from '@/api/zhihu/comment';
import { BouncyButton } from '@/components/BouncyButton';
import { ImagePreviewModal } from '@/components/ImagePreviewModal';
import { useAppRouter as useRouter } from '@/hooks/useAppRouter';
import { useSettingsStore } from '@/store/useSettingsStore';
import { parseCommentContent } from '@/utils/commentContent';
import { getCachedImageSource } from '@/utils/imageSource';
import { getCommentOriginalImageUrl } from '@/utils/zhihuContent';
import { Text, useThemeColor, View } from './Themed';

interface CommentContentProps {
  htmlContent: string;
  stickers?: CommentStickers;
  width: number;
}

function CommentImage({
  url,
  label,
  size,
}: {
  url: string;
  label: string;
  size: number;
}) {
  const [failedUrl, setFailedUrl] = useState<string>();
  if (url === failedUrl) return <Text>{label}</Text>;
  return (
    <Image
      accessibilityLabel={label}
      fadeDuration={0}
      source={getCachedImageSource(url)}
      style={{ width: size, height: size }}
      resizeMode="cover"
      onError={() => setFailedUrl(url)}
    />
  );
}

const STICKER_SIZE = 19;
const LINE_HEIGHT = 20;
// Letters are centred about this far above the baseline of 15-point text.
const TEXT_MIDDLE = 5.5;

/**
 * Android gives a line its height through its letters. A line of nothing but
 * stickers would be as low as their boxes, and reach into the line above.
 */
const LINE_KEEPER = '\u200b';

/**
 * A box inside text stands on the baseline and makes its line taller. This one
 * is lower than the letters, and the picture reaches out of it to be centred
 * on them.
 */
function InlineSticker({ url, label }: { url: string; label: string }) {
  const { fontScale } = useWindowDimensions();
  const fontSizeScale = useSettingsStore((state) => state.fontSizeScale);
  const lineHeightScale = useSettingsStore((state) => state.lineHeightScale);
  // The same scales as the text around it, see Themed.
  const scale = fontScale * fontSizeScale;
  const [failedUrl, setFailedUrl] = useState<string>();
  if (url === failedUrl) return <NativeText>{label}</NativeText>;
  // With tight lines the picture shrinks rather than touch the next line.
  const size =
    scale * Math.min(STICKER_SIZE, (LINE_HEIGHT * lineHeightScale) / 1.5);
  return (
    <NativeView style={{ width: size + 1, height: size / 2 }}>
      <Image
        accessibilityLabel={label}
        fadeDuration={0}
        source={getCachedImageSource(url)}
        style={{
          position: 'absolute',
          left: 0.5,
          bottom: TEXT_MIDDLE * scale - size / 2,
          width: size,
          height: size,
        }}
        resizeMode="contain"
        onError={() => setFailedUrl(url)}
      />
    </NativeView>
  );
}

export const CommentContent = React.memo(function CommentContent({
  htmlContent,
  stickers,
  width,
}: CommentContentProps) {
  const router = useRouter();
  const linkColor = useThemeColor({}, 'link');
  const [gallery, setGallery] = useState<{
    urls: string[];
    initialIndex: number;
  } | null>(null);
  const parts = useMemo(() => parseCommentContent(htmlContent), [htmlContent]);
  const images = parts.filter((part) => part.kind === 'image');
  const inline = parts.filter((part) => part.kind !== 'image');

  return (
    <View className="bg-transparent w-full">
      {inline.some((part) => part.text.trim()) && (
        <Text className="text-[15px] leading-5 mb-2">
          {inline.map((part) => {
            if (part.kind === 'text') return part.text;
            if (part.kind === 'mention')
              return (
                <NativeText
                  key={part.offset}
                  accessibilityRole="link"
                  style={{ color: linkColor }}
                  onPress={(event) => {
                    event.stopPropagation();
                    router.push({
                      pathname: '/user/[id]',
                      params: { id: part.member },
                    });
                  }}
                >
                  {part.text}
                </NativeText>
              );
            const url =
              part.kind === 'placeholder' ? stickers?.[part.text] : part.url;
            if (!url) return part.text;
            return (
              <React.Fragment key={part.offset}>
                <InlineSticker url={url} label={part.text} />
                {LINE_KEEPER}
              </React.Fragment>
            );
          })}
        </Text>
      )}
      {images.length > 0 && (
        <View className="flex-row flex-wrap gap-2 my-1.5 bg-transparent">
          {images.map((image, index) => (
            <BouncyButton
              key={image.offset}
              accessibilityRole="button"
              accessibilityLabel={`查看评论图片 ${index + 1}`}
              onPress={(event) => {
                event.stopPropagation();
                // FlashList may recycle this comment while its viewer is open.
                setGallery({
                  urls: images.map((part) => part.url),
                  initialIndex: index,
                });
              }}
              className="rounded-2xl overflow-hidden bg-gray-100 dark:bg-gray-800/60 border border-gray-200/40 dark:border-gray-700/40"
            >
              <CommentImage
                url={image.url}
                label={image.text}
                size={Math.min(width, images.length === 1 ? 130 : 88)}
              />
            </BouncyButton>
          ))}
        </View>
      )}
      {gallery && (
        <ImagePreviewModal
          visible
          imageUrls={gallery.urls}
          originalUrls={gallery.urls.map(getCommentOriginalImageUrl)}
          initialIndex={gallery.initialIndex}
          onClose={() => setGallery(null)}
        />
      )}
    </View>
  );
});
