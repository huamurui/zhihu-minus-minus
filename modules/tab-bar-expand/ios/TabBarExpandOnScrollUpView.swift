import ExpoModulesCore
import UIKit
import UIKit.UIGestureRecognizerSubclass

/// Expands a minimized iOS 26 tab bar as soon as the content is dragged back up. With `.onScrollDown` UIKit expands
/// the bar only once the list is back at its top, or on a tap.
///
/// A non-interactive view that finds the tab bar controller it sits in and installs one `TabBarScrollUpExpander` on
/// it. Retried while the tabs mount; does nothing outside a tab bar controller.
///
/// Adapted from hzblj/kara-ui (MIT), packages/native/ios/Views/TabBarExpandOnScrollUp.
public final class TabBarExpandOnScrollUpView: ExpoView {
  private static let attachAttempts = 10

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
  }

  public override func didMoveToWindow() {
    super.didMoveToWindow()
    attach()
  }

  private func attach(attempt: Int = 0) {
    guard #available(iOS 26.0, *), window != nil else {
      return
    }
    guard let tabBarController = owningTabBarController() else {
      guard attempt < Self.attachAttempts else {
        return
      }
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.1 * Double(attempt + 1)) { [weak self] in
        self?.attach(attempt: attempt + 1)
      }
      return
    }
    TabBarScrollUpExpander.install(on: tabBarController, host: self)
  }

  private func owningTabBarController() -> UITabBarController? {
    var responder: UIResponder? = self
    while let current = responder {
      if let controller = current as? UIViewController {
        return controller as? UITabBarController ?? controller.tabBarController ?? Self.descendantTabBarController(of: controller)
      }
      responder = current.next
    }
    return nil
  }

  private static func descendantTabBarController(of controller: UIViewController) -> UITabBarController? {
    var queue = controller.children
    while !queue.isEmpty {
      let child = queue.removeFirst()
      if let tabBarController = child as? UITabBarController {
        return tabBarController
      }
      queue.append(contentsOf: child.children)
    }
    return nil
  }
}

/// Watches every drag of a scroll view on the screen that hosts the marker view. Each time one moves the content
/// 24 pt back up from the deepest offset it reached since the last check, or ends flicked down at 300 pt/s after moving
/// the content up, and the bar is minimized, it expands the bar. Only while the behavior is `.onScrollDown`.
@available(iOS 26.0, *)
private final class TabBarScrollUpExpander: NSObject {
  private static var key: UInt8 = 0
  private static let expandDistance: CGFloat = 24
  private static let expandVelocity: CGFloat = 300

  private weak var tabBarController: UITabBarController?
  /// The marker view. Only scroll views of the screen it sits on are watched; other tabs keep UIKit's behavior.
  private weak var host: UIView?
  private let observedScrollViews = NSHashTable<UIScrollView>.weakObjects()
  private var deepestOffset: CGFloat = 0

  static func install(on tabBarController: UITabBarController, host: UIView) {
    if let expander = objc_getAssociatedObject(tabBarController, &key) as? TabBarScrollUpExpander {
      // A remounted screen brings a new marker view.
      expander.host = host
      return
    }
    let expander = TabBarScrollUpExpander(tabBarController: tabBarController, host: host)
    objc_setAssociatedObject(tabBarController, &key, expander, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
    tabBarController.view.addGestureRecognizer(ScrollViewTouchObserver { [weak expander] scrollView in
      expander?.observe(scrollView)
    })
  }

  private init(tabBarController: UITabBarController, host: UIView) {
    self.tabBarController = tabBarController
    self.host = host
  }

  /// The root view of the nearest view controller that contains the marker: the hosting screen, which excludes
  /// other tabs and screens pushed on top of it.
  private var hostScreenView: UIView? {
    var responder: UIResponder? = host
    while let current = responder {
      if let controller = current as? UIViewController {
        return controller.viewIfLoaded
      }
      responder = current.next
    }
    return nil
  }

  /// Adds a target to the scroll view's own pan recognizer, so nothing competes with the scroll for the touch.
  private func observe(_ scrollView: UIScrollView) {
    guard !observedScrollViews.contains(scrollView), let screen = hostScreenView, scrollView.isDescendant(of: screen)
    else {
      return
    }
    observedScrollViews.add(scrollView)
    scrollView.panGestureRecognizer.addTarget(self, action: #selector(handlePan(_:)))
  }

  @objc private func handlePan(_ pan: UIPanGestureRecognizer) {
    guard let scrollView = pan.view as? UIScrollView else {
      return
    }
    let offset = scrollView.contentOffset.y
    switch pan.state {
    case .began:
      deepestOffset = offset
    case .changed:
      deepestOffset = max(deepestOffset, offset)
      if deepestOffset - offset >= Self.expandDistance {
        expandIfMinimized(from: scrollView)
        // Measure the next reversal from here: the bar can minimize again later in the same drag.
        deepestOffset = offset
      }
    case .ended:
      // A sideways pager swipe never moves contentOffset.y, so a downward finger velocity alone does not count.
      if deepestOffset > offset, pan.velocity(in: scrollView).y >= Self.expandVelocity {
        expandIfMinimized(from: scrollView)
      }
    default:
      break
    }
  }

  private func expandIfMinimized(from scrollView: UIScrollView) {
    guard let tabBarController, tabBarController.tabBarMinimizeBehavior == .onScrollDown else {
      return
    }
    // Without the interaction, keep UIKit's own behavior: an expansion without its animation would
    // look different from tapping the minimized bar.
    guard let interaction = TabBarScrollAwayInteraction(tabBar: tabBarController.tabBar) else {
      return
    }
    if interaction.isMinimized {
      interaction.expand(fallbackScrollView: scrollView)
    }
  }
}

/// UIKit's `_UIScrollAwayInteraction` of the floating tab bar, the one that minimizes it on scroll down. Its
/// `_observeScrollViewWillScrollToTop:` is the path of a status bar tap: it expands the bar with UIKit's own animation
/// and resets its own progress, so the next scroll down minimizes it again. The state is read through `Mirror`; nothing
/// on `UITabBar` is called, since `_isMinimized` and `_setMinimized:` throw "This can only be called by an approved
/// app". Without the interaction the expander does nothing, and the bar keeps UIKit's default behavior.
@available(iOS 26.0, *)
private struct TabBarScrollAwayInteraction {
  private typealias WillScrollToTop = @convention(c) (AnyObject, Selector, UIScrollView) -> Bool

  private static let willScrollToTopSelector = NSSelectorFromString("_observeScrollViewWillScrollToTop:")

  private let interaction: NSObject
  private let fields: [String: Any]

  init?(tabBar: UITabBar) {
    guard let ivar = class_getInstanceVariable(UITabBar.self, "_visualProvider"),
      let provider = object_getIvar(tabBar, ivar),
      let interaction = Self.field("scrollAwayInteraction", of: provider) as? NSObject,
      interaction.responds(to: Self.willScrollToTopSelector)
    else {
      return nil
    }
    self.interaction = interaction
    var fields: [String: Any] = [:]
    for child in Self.allChildren(of: interaction) {
      if let label = child.label, fields[label] == nil {
        fields[label] = child.value
      }
    }
    self.fields = fields
  }

  var isMinimized: Bool {
    guard let progress = fields["progress"] else {
      return true
    }
    if let progress = progress as? CGFloat {
      return progress > 0
    }
    if let progress = progress as? Double {
      return progress > 0
    }
    return true
  }

  func expand(fallbackScrollView: UIScrollView) {
    let scrollView = fields["contentScrollView"] as? UIScrollView ?? fallbackScrollView
    let method = interaction.method(for: Self.willScrollToTopSelector)
    _ = unsafeBitCast(method, to: WillScrollToTop.self)(interaction, Self.willScrollToTopSelector, scrollView)
  }

  private static func field(_ name: String, of object: Any) -> Any? {
    allChildren(of: object).first { $0.label == name }?.value
  }

  /// The provider's dynamic class can be a subclass without stored properties of its own (on iOS 27.3,
  /// `_UITabBarVisualProvider_FloatingLandscape`, whose `scrollAwayInteraction` lives in
  /// `_UITabBarVisualProvider_Floating`), so walk up the superclass mirrors too.
  private static func allChildren(of object: Any) -> [Mirror.Child] {
    var children: [Mirror.Child] = []
    var mirror: Mirror? = Mirror(reflecting: object)
    while let current = mirror {
      children.append(contentsOf: current.children)
      mirror = current.superclassMirror
    }
    return children
  }
}

/// Learns which scroll views are under a finger without ever taking a touch: it fails in `touchesBegan`, so React
/// Native's touch handler, which waits for recognizers outside its root view to fail, is never held up.
private final class ScrollViewTouchObserver: UIGestureRecognizer, UIGestureRecognizerDelegate {
  private let onScrollView: (UIScrollView) -> Void

  init(onScrollView: @escaping (UIScrollView) -> Void) {
    self.onScrollView = onScrollView
    super.init(target: nil, action: nil)
    cancelsTouchesInView = false
    delaysTouchesBegan = false
    delaysTouchesEnded = false
    delegate = self
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    for touch in touches {
      var current = touch.view
      while let view = current, view !== self.view {
        if let scrollView = view as? UIScrollView {
          onScrollView(scrollView)
        }
        current = view.superview
      }
    }
    state = .failed
  }

  override func canPrevent(_ preventedGestureRecognizer: UIGestureRecognizer) -> Bool {
    false
  }

  override func canBePrevented(by preventingGestureRecognizer: UIGestureRecognizer) -> Bool {
    false
  }

  func gestureRecognizer(
    _ gestureRecognizer: UIGestureRecognizer,
    shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer
  ) -> Bool {
    true
  }
}
