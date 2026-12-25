import { render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { Text } from '../src/components/Themed';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { getTextClassSize } from '../src/utils/textClassSize';

const initial = useSettingsStore.getState();
afterEach(() => useSettingsStore.setState(initial, true));

async function renderedStyle(element: React.ReactElement) {
  const host = await render(element);
  return StyleSheet.flatten(host.getByText('文字').props.style);
}

test.each([
  ['text-xs mt-1', 12],
  ['font-bold text-sm', 13],
  ['text-base', 15],
  ['text-lg', 17],
  ['text-xl', 20],
  ['text-[10px]', 10],
  ['text-[13.5px]', 13.5],
])('%s asks for %d', (className, size) => {
  expect(getTextClassSize(className)).toBe(size);
});

test('ignores classes that are not a plain font size', () => {
  for (const className of [
    undefined,
    '',
    'text-center text-secondary',
    'text-[#666]',
    'md:text-lg',
    'mt-[13px]',
  ])
    expect(getTextClassSize(className)).toBeUndefined();
});

test('the size in a className is shown and follows the reader’s font scale', async () => {
  expect(
    (await renderedStyle(<Text className="text-xs">文字</Text>)).fontSize,
  ).toBe(12);
  useSettingsStore.setState({ fontSizeScale: 1.5, lineHeightScale: 1.5 });
  const scaled = await renderedStyle(<Text className="text-xs">文字</Text>);
  expect(scaled.fontSize).toBe(18);
  expect(scaled.lineHeight).toBe(27);
});

test('an inline size still wins, and text without either keeps its type’s size', async () => {
  const inline = await renderedStyle(
    <Text className="text-xs" style={{ fontSize: 18 }}>
      文字
    </Text>,
  );
  expect(inline.fontSize).toBe(18);
  expect((await renderedStyle(<Text>文字</Text>)).fontSize).toBe(15);
  expect((await renderedStyle(<Text type="title">文字</Text>)).fontSize).toBe(
    20,
  );
});
