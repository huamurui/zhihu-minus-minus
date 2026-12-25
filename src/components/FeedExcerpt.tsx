import type { Href } from 'expo-router';
import React, { useCallback, useMemo } from 'react';
import { Linking, View as RawView } from 'react-native';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { usePaneRouter as useRouter } from '@/features/adaptive-layout/usePaneRouter';
import { LinkCard } from '@/features/rich-content';
import type { ZhihuContentSegment } from '@/types/zhihu';
import { htmlToPlainText } from '@/utils/plainText';
import {
  extractZhihuRedirectTarget,
  getSafeExternalUrl,
  parseZhihuUrl,
} from '@/utils/url';
import { PaidTag } from './PaidTag';
import { Text, View } from './Themed';

interface ExcerptLink {
  url: string;
  title?: string;
}

function parseExcerpt(
  html: string,
  singleLine: boolean,
): { text: string; links: ExcerptLink[] } {
  const links: ExcerptLink[] = [];
  const linkRegex = /<a[^>]*data-draft-type="link-card"[^>]*href="([^"]*)"/gi;
  while (true) {
    const m = linkRegex.exec(html);
    if (m === null) break;
    links.push({ url: m[1] });
  }
  return { text: htmlToPlainText(html, { singleLine }), links };
}

function parsePinContent(contentArray: readonly ZhihuContentSegment[]): {
  text: string;
  links: ZhihuContentSegment[];
} {
  const textBlocks: string[] = [];
  const links: ZhihuContentSegment[] = [];
  for (const item of contentArray) {
    if (item.type === 'text') {
      const text = htmlToPlainText(item.content || item.own_text, {
        singleLine: true,
      });
      if (text) textBlocks.push(text);
    } else if (item.type === 'link_card') {
      links.push(item);
    }
  }
  return { text: textBlocks.join(' ').trim(), links };
}

/** Whether the excerpt has words, not just pictures or link cards. */
export function hasFeedExcerptText(
  html?: React.ReactNode,
  contentArray?: readonly ZhihuContentSegment[],
): boolean {
  if (contentArray) return Boolean(parsePinContent(contentArray).text);
  return Boolean(typeof html === 'string' ? htmlToPlainText(html) : html);
}

function isString(v: unknown): v is string {
  return typeof v === 'string';
}

export const FeedExcerpt: React.FC<{
  html?: string | React.ReactNode;
  isPlainText?: boolean;
  contentArray?: readonly ZhihuContentSegment[];
  numberOfLines?: number;
  /** Opens the first line, for example with who wrote it. */
  prefix?: React.ReactNode;
  /** 没有标题的卡片，付费标记放在摘要最前面。 */
  paid?: boolean;
}> = React.memo(
  ({ html, isPlainText, contentArray, numberOfLines = 3, prefix, paid }) => {
    const router = useRouter();
    const colorScheme = useColorScheme();
    const surfaceColor = Colors[colorScheme].backgroundSecondary;

    const parsed = useMemo(() => {
      if (contentArray) {
        const result = parsePinContent(contentArray);
        return {
          text: result.text as React.ReactNode,
          links: result.links.map((l) => ({
            url: l.url || '',
            title: l.data_draft_title || l.title,
          })),
        };
      }
      if (html && !isPlainText && isString(html))
        return parseExcerpt(html, numberOfLines !== 0);
      return { text: html || null, links: [] as ExcerptLink[] };
    }, [html, isPlainText, contentArray, numberOfLines]);

    const handleLinkPress = useCallback(
      (url: string) => {
        if (!url) return;
        const realUrl = extractZhihuRedirectTarget(url);
        const internalPath = parseZhihuUrl(realUrl);
        if (internalPath) {
          router.push(internalPath as Href);
        } else {
          const externalUrl = getSafeExternalUrl(realUrl);
          if (!externalUrl) return;
          Linking.openURL(externalUrl).catch(() =>
            console.error('Failed to open external URL'),
          );
        }
      },
      [router],
    );

    const limitLines = numberOfLines === 0 ? undefined : numberOfLines;
    if (!parsed.text && parsed.links.length === 0) return null;

    return (
      <View className="bg-transparent">
        {parsed.text ? (
          isString(parsed.text) ? (
            <Text
              type="secondary"
              className="text-[15px]"
              style={{ lineHeight: 27 }}
              numberOfLines={limitLines}
            >
              {paid ? <PaidTag /> : null}
              {prefix}
              {parsed.text}
            </Text>
          ) : (
            <Text
              type="secondary"
              className="text-[15px]"
              style={{ lineHeight: 27 }}
              numberOfLines={limitLines}
            >
              {paid ? <PaidTag /> : null}
              {prefix}
              {parsed.text}
            </Text>
          )
        ) : null}
        {parsed.links.map((link, i) => (
          <RawView
            // biome-ignore lint/suspicious/noArrayIndexKey: link 不能当 key —— 缺 url 的 link_card 会回落成空串(见上方 parsePinContent 的 map),多张卡片就会撞;正则提取的那条路径也不去重。
            key={i}
            className="my-3"
          >
            <LinkCard
              url={link.url}
              title={link.title}
              onPress={handleLinkPress}
              surfaceColor={surfaceColor}
              colorScheme={colorScheme}
            />
          </RawView>
        ))}
      </View>
    );
  },
);
