package com.zhihuminus.richtext

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CommonGlyphsTest {
  @Test fun coversTheEverydayCharactersOnce() {
    val text = commonHanCharacters()
    assertEquals(text.length, text.toSet().size)
    assertTrue(text.all { it in '\u4e00'..'\u9fff' })
    // 系统的缓存一共约五千条，太多会把自己先量的又挤出去。
    assertTrue(text.length in 3000..4000)
    for (character in "的一是我不在人有这为什么如何评价知乎回答龄咱吧呢") {
      assertTrue("缺少 $character", character in text)
    }
  }
}
