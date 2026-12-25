package com.zhihuminus.richtext

import org.junit.Assert.*
import org.junit.Test

class TextGapsTest {
  // 用|代表间距，便于核对位置。
  private val text = "从React到Vue3版"
  private val gaps = TextGaps.of(listOf(1, 6, 7, 11), text)
  private val shown = gaps.insert(text, '|')

  @Test fun insertsOneCharacterPerGap() {
    assertEquals("从|React|到|Vue3|版", shown)
    assertEquals(text, TextGaps.NONE.insert(text, '|'))
  }

  @Test fun rangesNeverCoverTheGapsAroundThem() {
    fun cover(start: Int, end: Int) = shown.substring(gaps.displayStart(start), gaps.displayEnd(end))
    assertEquals("React", cover(1, 6))
    assertEquals("从", cover(0, 1))
    assertEquals("到", cover(6, 7))
    assertEquals("版", cover(11, 12))
    assertEquals("React|到|Vue3", cover(1, 11))
    assertEquals(shown, cover(0, text.length))
  }

  @Test fun everyDisplayOffsetMapsBackToItsSource() {
    for (offset in 0..text.length) {
      assertEquals(offset, gaps.source(gaps.displayStart(offset)))
      assertEquals(offset, gaps.source(gaps.displayEnd(offset)))
    }
    for (offset in 0..shown.length) {
      assertEquals(shown.substring(0, offset).replace("|", "").length, gaps.source(offset))
    }
    // 只选中间距时，原文里什么都没选。
    assertEquals(gaps.source(1), gaps.source(2))
  }

  @Test fun tapsBesideAGapHitWhatFollowsIt() {
    fun displayed(start: Int, end: Int) = TextRange(gaps.displayStart(start), gaps.displayEnd(end))
    val react = displayed(1, 6)
    val to = displayed(6, 7)
    // 「从」右半边：光标落在间距前，和不留空时一样算到后面的 React。
    assertTrue(gaps.covers(react, 1))
    assertTrue(gaps.covers(react, 2))
    // React 和「到」首尾相接，中间的间距不能谁都点不中。
    for (offset in listOf(gaps.displayEnd(6), gaps.displayStart(6))) {
      assertFalse(gaps.covers(react, offset))
      assertTrue(gaps.covers(to, offset))
    }
    assertFalse(gaps.covers(to, gaps.displayEnd(7)))
  }

  @Test fun outOfRangeOffsetsStayInvalid() {
    assertTrue(gaps.displayEnd(text.length + 1) > shown.length)
  }

  @Test fun malformedGapsDisableSpacing() {
    for (values in listOf(listOf(0), listOf(12), listOf(3, 2), listOf(3, 3), listOf("3"), listOf(1.5), listOf<Any?>(null), emptyList())) {
      assertTrue(TextGaps.of(values, text).isEmpty)
    }
    assertTrue(TextGaps.of(listOf(1), "😀A").isEmpty)
    assertFalse(TextGaps.of(listOf(2), "𠮷A").isEmpty)
  }
}
