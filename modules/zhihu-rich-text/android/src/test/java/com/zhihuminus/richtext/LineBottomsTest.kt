package com.zhihuminus.richtext

import org.junit.Assert.assertEquals
import org.junit.Test

class LineBottomsTest {
  /** 第一段折成两行（0-9、9-12），第二段一行（12-15），段后间距 14。 */
  private val lines = listOf(LineBox(0, 30, 9), LineBox(30, 74, 12), LineBox(74, 118, 15))
  private val paragraphs = listOf(ParagraphGap(12, 14), ParagraphGap(15, 14))

  @Test fun aLineEndingItsParagraphLeavesOutTheGapBelow() {
    assertEquals(listOf(30, 60, 104), textLineBottoms(lines, paragraphs))
  }

  @Test fun aGapNeverReachesAboveItsLine() {
    assertEquals(listOf(5), textLineBottoms(listOf(LineBox(5, 10, 3)), listOf(ParagraphGap(3, 40))))
  }
}
