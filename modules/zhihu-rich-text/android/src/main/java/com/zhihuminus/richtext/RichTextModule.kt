package com.zhihuminus.richtext

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class RichTextModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ZhihuRichText")

    Function("warmCommonGlyphs") { fontSize: Float ->
      appContext.reactContext?.let { warmCommonGlyphs(it, fontSize) }
    }

    View(RichTextView::class) {
      Events("onSelectionChange", "onHeightChange", "onAction")

      Prop("flowJson") { view: RichTextView, value: String -> view.setFlowJson(value) }
      Prop("configJson") { view: RichTextView, value: String -> view.setConfigJson(value) }
      Prop("contentWidth") { view: RichTextView, value: Float -> view.setContentWidth(value) }
      Prop("layoutKey") { view: RichTextView, value: String -> view.setLayoutKey(value) }
      Prop("selectable") { view: RichTextView, value: Boolean -> view.setSelectable(value) }
      Prop("suppressDoubleTapSelection") { view: RichTextView, value: Boolean -> view.setSuppressDoubleTapSelection(value) }

      OnViewDidUpdateProps { view: RichTextView -> view.commitProps() }
      OnViewDestroys { view: RichTextView -> view.dispose() }
    }
  }
}
