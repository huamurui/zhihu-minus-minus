import ExpoModulesCore

public final class LayoutRegionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LayoutRegion")

    View(TopBarRegionView.self) {
      Events("onRegionChange")
    }
  }
}
