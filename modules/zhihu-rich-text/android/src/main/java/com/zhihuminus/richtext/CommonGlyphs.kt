package com.zhihuminus.richtext

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import java.nio.charset.Charset
import kotlin.concurrent.thread

/** GB 2312 的一级汉字：3755 个日常用字，占正文用字的绝大部分。 */
internal fun commonHanCharacters(): String {
  val bytes = ArrayList<Byte>(3755 * 2)
  for (row in 0xB0..0xD7) {
    for (cell in 0xA1..(if (row == 0xD7) 0xF9 else 0xFE)) {
      bytes.add(row.toByte())
      bytes.add(cell.toByte())
    }
  }
  return String(bytes.toByteArray(), Charset.forName("GB2312"))
}

/**
 * 系统按「字 + 字体 + 字号」缓存量过的宽度，整个进程共用。刚启动时缓存是空的，第一篇
 * 长正文要在界面线程逐字去量，正赶上页面滑入。趁空闲在后台把常用字量一遍，正文排版
 * 就只剩查缓存。画笔取自正文用的控件，保证缓存对得上。
 */
internal fun warmCommonGlyphs(context: Context, fontSize: Float) {
  Handler(Looper.getMainLooper()).post {
    val metrics = context.resources.displayMetrics
    val paint = TextPaint(FlowTextView(context).paint)
    paint.textSize = fontSize * metrics.density * context.resources.configuration.fontScale
    thread(name = "zhihu-glyph-warmup") {
      Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND)
      // 个别系统可能裁掉这个编码；预热不成只是慢一点，不能让应用退出。
      val text = runCatching { commonHanCharacters() }.getOrNull() ?: return@thread
      StaticLayout.Builder.obtain(text, 0, text.length, paint, metrics.widthPixels)
        .setBreakStrategy(Layout.BREAK_STRATEGY_HIGH_QUALITY)
        .setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NONE)
        .setIncludePad(false)
        .build()
    }
  }
}
