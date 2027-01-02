package com.zhihuminus.predictiveback

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.view.View
import android.view.animation.DecelerateInterpolator
import androidx.annotation.RequiresApi

// Shared with PARALLAX and UNDERLAY_DIM in src/features/adaptive-layout/pageSlide.ts.
private const val PARALLAX = 0.1f
private const val UNDERLAY_DIM = 0.12f

/** The page underneath: starts shifted aside and dimmed, and ends in place. */
@RequiresApi(33)
private class PageBelow(val view: View, private val direction: Int) {
  private val originalTranslation = view.translationX
  private val dim = ColorDrawable(Color.BLACK).apply { setBounds(0, 0, view.width, view.height) }

  init {
    view.overlay.add(dim)
  }

  /** 0 when fully covered, 1 when fully shown. */
  fun reveal(fraction: Float) {
    view.translationX = originalTranslation - direction * PARALLAX * view.width * (1f - fraction)
    dim.alpha = (255 * UNDERLAY_DIM * (1f - fraction)).toInt()
  }

  fun restore() {
    view.translationX = originalTranslation
    view.overlay.remove(dim)
  }
}

/** Owns the dedicated Fabric hosts' visual properties for one gesture. */
@RequiresApi(33)
internal class SlideBackSurface(
  private val view: View,
  destination: View?,
  fromRight: Boolean,
) : BackSurface, View.OnAttachStateChangeListener {
  // Pages leave the way the finger moves: rightwards from the left edge.
  private val direction = if (fromRight) -1 else 1
  private val originalTranslation = view.translationX
  private var below = destination?.let { PageBelow(it, direction) }
  /** Share of the page's width it has moved by. */
  private var moved = 0f
  /** Whether this gesture reports where the finger is. */
  private var tracksFinger = false
  private var released = false
  private var animator: ValueAnimator? = null
  override var onRelease: (() -> Unit)? = null
  override val attached get() = !released && view.isAttachedToWindow

  init {
    view.addOnAttachStateChangeListener(this)
    below?.view?.addOnAttachStateChangeListener(this)
    move(0f)
  }

  override fun owns(candidate: View) = view === candidate || below?.view === candidate

  /**
   * Keeps the page under the finger. [dragged] is how far the finger has moved
   * to the right since the gesture began, in pixels. The system's [progress] is
   * only a fallback: it drops to 0 when the finger turns back halfway, counts
   * from there when it goes on, and vendors may bend its curve.
   */
  override fun follow(dragged: Float, progress: Float) {
    if (released) return
    if (!dragged.isNaN() && dragged != 0f) tracksFinger = true
    val fraction = if (tracksFinger) direction * dragged / view.width else progress
    if (!fraction.isNaN()) move(fraction.coerceIn(0f, 1f))
  }

  private fun move(fraction: Float) {
    moved = fraction
    view.translationX = originalTranslation + direction * view.width * fraction
    below?.reveal(fraction)
  }

  override fun settle(committing: Boolean, onEnd: () -> Unit) {
    stopAnimator()
    if (released || (!committing && moved == 0f)) {
      onEnd()
      return
    }
    val end = if (committing) 1f else 0f
    animator = ValueAnimator.ofFloat(moved, end).apply {
      duration = if (committing) (220 * (1f - moved)).toLong().coerceAtLeast(80L) else 180L
      interpolator = DecelerateInterpolator()
      addUpdateListener { move(it.animatedValue as Float) }
      addListener(object : AnimatorListenerAdapter() {
        override fun onAnimationEnd(animation: Animator) {
          animator = null
          restoreBelow()
          onEnd()
        }
      })
      start()
    }
  }

  private fun stopAnimator() {
    animator?.removeAllListeners()
    animator?.removeAllUpdateListeners()
    animator?.cancel()
    animator = null
  }

  private fun restoreBelow() {
    below?.let {
      it.view.removeOnAttachStateChangeListener(this)
      it.restore()
    }
    below = null
  }

  override fun restore() {
    if (released) return
    released = true
    stopAnimator()
    view.removeOnAttachStateChangeListener(this)
    restoreBelow()
    view.translationX = originalTranslation
    onRelease?.invoke()
    onRelease = null
  }

  override fun onViewAttachedToWindow(v: View) = Unit
  override fun onViewDetachedFromWindow(v: View) {
    if (v === view) restore() else restoreBelow()
  }
}
