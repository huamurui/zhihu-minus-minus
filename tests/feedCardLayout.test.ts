import { getFeedCardLayoutType } from '../src/utils/feedCardLayout';

test('groups cards by the structure they render', () => {
  expect(getFeedCardLayoutType({ type: 'answers', image: null })).toBe('text');
  expect(getFeedCardLayoutType({ type: 'articles', image: null })).toBe('text');
  expect(getFeedCardLayoutType({ type: 'answers', image: 'a.jpg' })).toBe(
    'text-image',
  );
  expect(getFeedCardLayoutType({ type: 'pins', image: null })).toBe('pins');
  expect(getFeedCardLayoutType({ type: 'questions', image: null })).toBe(
    'questions',
  );
});
