import { getCoverImage, stripImageLabels } from '@/utils/coverImage';

const PHOTO = 'https://picx.zhimg.com/v2-photo_720w.jpg';

test('prefers the thumbnail the endpoint provides', () => {
  const content = `<img src="${PHOTO}">`;
  expect(getCoverImage({ thumbnail: 'https://a/t.jpg', content })).toBe(
    'https://a/t.jpg',
  );
  expect(
    getCoverImage({
      thumbnail: '',
      thumbnail_info: { thumbnails: [{ url: 'https://a/i.jpg' }] },
      content,
    }),
  ).toBe('https://a/i.jpg');
  expect(getCoverImage({ content_img: ['https://a/c.jpg'], content })).toBe(
    'https://a/c.jpg',
  );
});

test('falls back to the first real image of the body', () => {
  expect(
    getCoverImage({
      content: `<p>文字</p>
        <img src="https://www.zhihu.com/equation?tex=x" alt="x" eeimg="1">
        <img class="ee_img" src="https://pic1.zhimg.com/formula.svg">
        <img src="https://pic1.zhimg.com/v2-small.png" data-rawwidth="48">
        <figure><img src="data:image/svg+xml;utf8,&lt;svg&gt;" data-rawwidth="1080" data-actualsrc="${PHOTO}?a=1&amp;b=2"></figure>`,
    }),
  ).toBe(`${PHOTO}?a=1&b=2`);
});

test('never loads images from other hosts', () => {
  expect(
    getCoverImage({ content: '<img src="https://tracker.example/p.gif">' }),
  ).toBeNull();
});

test('reads the image segment of a pin and tolerates missing fields', () => {
  expect(
    getCoverImage({
      content: [
        { type: 'text', content: '想法' },
        { type: 'image', url: PHOTO },
      ],
    }),
  ).toBe(PHOTO);
  expect(getCoverImage({})).toBeNull();
  expect(getCoverImage({ content: '<p>没有图</p>' })).toBeNull();
});

test('drops image labels unless nothing else is left', () => {
  expect(stripImageLabels('第几代了啊？ [图片]')).toBe('第几代了啊？');
  expect(stripImageLabels('前 [图片] 后')).toBe('前 后');
  expect(stripImageLabels('[图片]')).toBe('[图片]');
});
