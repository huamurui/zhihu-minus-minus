import ExpoModulesCore

public final class TabBarExpandModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TabBarExpand")

    View(TabBarExpandOnScrollUpView.self) {}
  }
}
