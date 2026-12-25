/**
 * 被盖住的上一页错开的比例，返回时逐渐归位。归位的终点固定，所以刚开始滑时错开最多，
 * 比例大了会显得滑一点点就偏开一大截。打开页面和点返回共用；
 * 系统返回手势在 modules/predictive-back 的 BackSurface.kt 里有同样的值，要一起改。
 */
export const PARALLAX = 0.1;
/** 被盖住的上一页最暗时黑色遮罩的不透明度，同样和 BackSurface.kt 一致。 */
export const UNDERLAY_DIM = 0.12;
