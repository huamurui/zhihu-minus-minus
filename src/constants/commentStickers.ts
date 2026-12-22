/**
 * 表情目录接口只返回一部分表情，doge 等旧表情已经不在里面，但评论里仍然很多。
 * 知乎网页端把它们写在自己的脚本里，这里是同一份，2026-12-23 取自网页端。
 */
export const RETIRED_COMMENT_STICKERS: Readonly<Record<string, string>> = {
  '[放平心态]':
    'https://picx.zhimg.com/v2-43971c41eb303aae4bf1ea2b42411125.png',
  '[跪了]': 'https://picx.zhimg.com/v2-5f98ae37d404af62333f0d94a278903c.png',
  '[丞相]': 'https://picx.zhimg.com/v2-486e80773877135b29a25470a197b55d.png',
  '[我吗]': 'https://picx.zhimg.com/v2-f1390e8bd832c821e1b88da4d163f7f3.png',
  '[鼠了]': 'https://pic1.zhimg.com/v2-a33882dedf8a9ce493b9fc430bc011a0.png',
  '[抱抱]': 'https://pic2.zhimg.com/v2-b2e3fa9e0b6f431bd18d4a9d5d3c6596.png',
  '[doge]': 'https://pic4.zhimg.com/v2-501ff2e1fb7cf3f9326ec5348dc8d84f.png',
  '[666]': 'https://pic3.zhimg.com/v2-35808905e85664eda2125a334fc7dff8.png',
  '[闭嘴]': 'https://pic1.zhimg.com/v2-1b6c8a81fe19f2ceda77241733aadf8b.png',
  '[吃瓜中]': 'https://pic1.zhimg.com/v2-36ee7432e619319d858b202015a80d3f.png',
  '[打脸]': 'https://pic4.zhimg.com/v2-bb0c68fefe47605ebc91c55b7f0a167d.png',
  '[哈士奇]': 'https://pic1.zhimg.com/v2-ffb16dd9ff04470d4efc37130ec82542.png',
  '[加油]': 'https://pic1.zhimg.com/v2-13d3fcb823a2d323704cd74e48260627.png',
  '[纠结]': 'https://pic1.zhimg.com/v2-57502a494dceb07009c68de3f98f7c73.png',
  '[哭]': 'https://pic2.zhimg.com/v2-5507bf46889ec156eb781f60859ae415.png',
  '[流口水]': 'https://pic2.zhimg.com/v2-43496a438dbde374d53c3e09dafde6c8.png',
  '[社会人]': 'https://pic2.zhimg.com/v2-43496a438dbde374d53c3e09dafde6c8.png',
  '[生气了]': 'https://pic2.zhimg.com/v2-76230e3ed1edcc8d3cb7047a5b78ba0e.png',
  '[思考中]': 'https://pic1.zhimg.com/v2-9de57d1821502441814913e963f502c7.png',
  '[酸了]': 'https://pic1.zhimg.com/v2-d53a13cbc6dac54eb406b47652fc66b8.png',
  '[偷看]': 'https://pic1.zhimg.com/v2-a31cd513ddc2b487587805d17629d570.png',
  '[头秃]': 'https://pic2.zhimg.com/v2-0e52bbdc84106d8a64edd043b53e8775.png',
  '[吐血]': 'https://pic1.zhimg.com/v2-e9df774ecb65c03f359eadff6872ce02.png',
  '[旺柴]': 'https://pic4.zhimg.com/v2-56873671e39c80904f745a895d93d0b8.png',
  '[学到了]': 'https://pic4.zhimg.com/v2-0b0cabfad4695a46347ea494034b2c9c.png',
  '[疑问]': 'https://pic4.zhimg.com/v2-57d961f9da6b0601c0f48686cbc848aa.png',
  '[晕]': 'https://pic4.zhimg.com/v2-34af8e9abc783c171bb47496a7773e89.png',
  '[裂开]': 'https://pic1.zhimg.com/v2-5533319c4f5740bd45897429c1ad3553.png',
};
