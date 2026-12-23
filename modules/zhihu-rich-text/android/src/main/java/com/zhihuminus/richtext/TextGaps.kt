package com.zhihuminus.richtext

/**
 * Display-only gaps between CJK and Western text. JS sends the UTF-16 offsets;
 * each gap becomes one narrow space in the displayed text, so line breaking and
 * line-end trimming stay native. Everything crossing the bridge keeps source offsets.
 */
internal class TextGaps private constructor(private val offsets: IntArray) {
  val isEmpty: Boolean get() = offsets.isEmpty()

  fun insert(text: String, gap: Char): String {
    if (isEmpty) return text
    val result = StringBuilder(text.length + offsets.size)
    var cursor = 0
    for (offset in offsets) {
      result.append(text, cursor, offset).append(gap)
      cursor = offset
    }
    return result.append(text, cursor, text.length).toString()
  }

  /** A range starting at a gap begins after it, so links and code never cover the space. */
  fun displayStart(offset: Int): Int = offset + count { it <= offset }

  /** A range ending at a gap stops before it. */
  fun displayEnd(offset: Int): Int = offset + count { it < offset }

  /** Both sides of a gap are the same source position. */
  fun source(offset: Int): Int {
    var low = 0
    var high = offsets.size
    while (low < high) {
      val middle = (low + high) ushr 1
      // The nth gap is displayed n characters later than its source offset.
      if (offsets[middle] + middle < offset) low = middle + 1 else high = middle
    }
    return offset - low
  }

  /** Hit testing in source positions: a caret beside a gap belongs to whatever follows it. */
  fun covers(displayed: TextRange, offset: Int): Boolean =
    source(offset) in source(displayed.start) until source(displayed.end)

  private inline fun count(before: (Int) -> Boolean): Int {
    var low = 0
    var high = offsets.size
    while (low < high) {
      val middle = (low + high) ushr 1
      if (before(offsets[middle])) low = middle + 1 else high = middle
    }
    return low
  }

  companion object {
    val NONE = TextGaps(IntArray(0))

    /** Malformed input disables spacing instead of shifting ranges. */
    fun of(values: List<Any?>, text: String): TextGaps {
      val offsets = IntArray(values.size)
      var previous = 0
      for ((index, value) in values.withIndex()) {
        val offset = richTextOffset(value) ?: return NONE
        if (offset <= previous || offset >= text.length || !validRichTextBoundary(offset, text)) return NONE
        offsets[index] = offset
        previous = offset
      }
      return if (offsets.isEmpty()) NONE else TextGaps(offsets)
    }
  }
}
