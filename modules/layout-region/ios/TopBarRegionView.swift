import ExpoModulesCore
import UIKit

/// Reports where UIKit places a top bar inside this view.
///
/// The safe area alone cannot describe that: on iPhone Duo's inner display the
/// status items sit in one corner, so system bars share their row and stop
/// short of them, while the safe area simply starts below the whole row.
final class TopBarRegionView: ExpoView {
  let onRegionChange = EventDispatcher()
  private var lastReported: [String: Double]?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    reportIfNeeded()
  }

  override func safeAreaInsetsDidChange() {
    super.safeAreaInsetsDidChange()
    setNeedsLayout()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    setNeedsLayout()
  }

  private func reportIfNeeded() {
    guard window != nil, #available(iOS 27.2, *) else { return }
    let bar = edgeInsets(for: .bar(onEdge: UIRectEdge.top))
    let region: [String: Double] = [
      "top": bar.top,
      "left": bar.left,
      "right": bar.right,
    ]
    guard region != lastReported else { return }
    lastReported = region
    onRegionChange(region)
  }
}
