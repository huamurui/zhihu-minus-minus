package com.zhihuminus.richtext

internal const val REPORTED_LINES = 5

/** One laid out line; [end] must be Layout.getLineEnd, which includes the paragraph separator. */
internal data class LineBox(val top: Int, val bottom: Int, val end: Int)

/** The gap a paragraph ending at [end] adds below its last line. */
internal data class ParagraphGap(val end: Int, val height: Int)

/** Where the text of each line ends, so a host can cut between lines without the paragraph gap. */
internal fun textLineBottoms(lines: List<LineBox>, gaps: List<ParagraphGap>): List<Int> {
  var start = 0
  return lines.map { line ->
    val gap = gaps.filter { it.end > start && it.end <= line.end }.maxOfOrNull { it.height } ?: 0
    start = line.end
    (line.bottom - gap).coerceAtLeast(line.top)
  }
}
