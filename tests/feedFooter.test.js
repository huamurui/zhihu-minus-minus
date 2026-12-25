import { readFileSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import React from 'react';
import ts from 'typescript';

// Exercise the actual footer expression without mounting the entire home pager
// and its unrelated native screens, gestures, storage, and query subscriptions.
const source = ts.createSourceFile(
  'index.tsx',
  readFileSync(path.join(__dirname, '../src/app/(tabs)/index.tsx'), 'utf8'),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
let footer;
let keepClear;
function visit(node) {
  if (
    ts.isPropertyAssignment(node) &&
    node.name.getText(source) === 'keepClear'
  ) {
    keepClear = node.initializer;
  }
  if (
    ts.isJsxAttribute(node) &&
    node.name.getText(source) === 'ListFooterComponent' &&
    node.initializer &&
    ts.isJsxExpression(node.initializer)
  ) {
    footer = node.initializer.expression;
  }
  ts.forEachChild(node, visit);
}
visit(source);
if (!footer) throw new Error('Feed footer was not found');
if (!keepClear) throw new Error('Feed bottom space was not found');
const { outputText } = ts.transpileModule(
  `const result = (${footer.getText(source)}); result;`,
  { compilerOptions: { jsx: ts.JsxEmit.React } },
);

function renderFooter(overrides = {}) {
  return runInNewContext(outputText, {
    React,
    ActivityIndicator: 'ActivityIndicator',
    ThemedLoadingIndicator: 'ThemedLoadingIndicator',
    View: 'View',
    ListFooter: 'ListFooter',
    BouncyButton: 'BouncyButton',
    Text: 'Text',
    styles: { footerContainer: {}, footerText: {}, footerActionText: {} },
    tintColor: '#0084ff',
    indicatorTrackColor: '#e0e0e0',
    feedError: null,
    isPendingIntent: false,
    needsScroll: false,
    cancelPendingIntent: jest.fn(),
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    isError: false,
    filterEnabled: true,
    localDedupEnabled: false,
    isRefreshing: false,
    isRefetching: false,
    isLoading: false,
    flattenedData: [],
    MIN_RENDERABLE_ITEMS: 8,
    hasNextPage: false,
    autoFetchExhausted: false,
    fetchNextPage: jest.fn(),
    ...overrides,
  });
}

test.each([
  { filterEnabled: true, localDedupEnabled: false },
  { filterEnabled: false, localDedupEnabled: true },
])(
  'a failed initial feed does not claim filtering exhausted the feed: %j',
  (settings) => {
    const failed = renderFooter({ ...settings, isError: true });
    expect(failed.type).toBe('ListFooter');
    expect(failed.props).toMatchObject({ count: 0, loading: false });
    expect(renderFooter(settings).props.children).toBe(
      '过滤后内容偏少，已无更多可加载',
    );
  },
);

test('a pagination failure retains its retry action instead of a filtering message', () => {
  const fetchNextPage = jest.fn();
  const footer = renderFooter({
    isError: true,
    isFetchNextPageError: true,
    fetchNextPage,
  });
  expect(footer.type).toBe('ListFooter');
  expect(footer.props.failed).toBe(true);
  footer.props.onRetry();
  expect(fetchNextPage).toHaveBeenCalledTimes(1);
});

test.each([{ isFetchingNextPage: true }, { isPendingIntent: true }])(
  'the footer reports loading while a page is on the way: %j',
  (state) => {
    const footer = renderFooter({
      ...state,
      hasNextPage: true,
      flattenedData: ['item-1'],
    });
    expect(footer.type).toBe('ListFooter');
    expect(footer.props.loading).toBe(true);
  },
);

const tenItems = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

test('footer asks for another scroll only once automatic follow-ups are used up', () => {
  // 快速滑到底时底部先露出来；下一页马上会请求，不提示用户再滑
  const waiting = renderFooter({ hasNextPage: true, flattenedData: tenItems });
  expect(waiting.props).toMatchObject({ loading: false, hasMore: true });
  expect(waiting.props.hint).toBeUndefined();

  const stopped = renderFooter({
    hasNextPage: true,
    needsScroll: true,
    flattenedData: tenItems,
  });
  expect(stopped.props.hint).toBe('继续上滑加载');
});

test('the footer knows when the server has reached the end', () => {
  const footer = renderFooter({ hasNextPage: false, flattenedData: tenItems });
  expect(footer.props).toMatchObject({ count: 10, hasMore: false });
});

test('the space for the continue button goes away once the feed has grown', () => {
  const keeps = (overrides) =>
    runInNewContext(`(${keepClear.getText(source)})`, {
      isFetchNextPageError: false,
      hasNextPage: true,
      autoFetchExhausted: true,
      MIN_RENDERABLE_ITEMS: 8,
      ...overrides,
    });
  const few = { flattenedData: ['1', '2', '3'] };
  expect(
    renderFooter({ ...few, hasNextPage: true, autoFetchExhausted: true }).type,
  ).toBe('BouncyButton');
  expect(keeps(few)).toBe(true);

  // 继续加载后内容多了，按钮换成加载圈，下面不该还空着一大块。
  const grown = { flattenedData: tenItems };
  expect(
    renderFooter({ ...grown, hasNextPage: true, autoFetchExhausted: true })
      .type,
  ).toBe('ListFooter');
  expect(keeps(grown)).toBe(false);
  expect(keeps({ ...grown, isFetchNextPageError: true })).toBe(true);
});
