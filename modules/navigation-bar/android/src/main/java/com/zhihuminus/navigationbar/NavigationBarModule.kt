package com.zhihuminus.navigationbar

import android.graphics.Color
import android.os.Build
import android.view.WindowInsetsController
import androidx.core.view.WindowInsetsControllerCompat
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class NavigationBarModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ZhihuNavigationBar")

    // React Native picks the button bar's appearance once, when the window is
    // created. The activity survives a theme change, so it has to be told.
    AsyncFunction("setDark") { dark: Boolean ->
      appContext.currentActivity?.window?.let { window ->
        if (Build.VERSION.SDK_INT > Build.VERSION_CODES.R) {
          // Not through AndroidX, which sets the older view flags: Android ignores
          // those once React Native's status bar has used this controller. On
          // Android 11 React Native still sets the flags, and using the controller
          // there would make Android ignore its status bar style.
          val light = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
          window.insetsController?.setSystemBarsAppearance(if (dark) 0 else light, light)
        } else {
          WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightNavigationBars = !dark
        }
        if (Build.VERSION.SDK_INT in Build.VERSION_CODES.O until Build.VERSION_CODES.Q) {
          // The same colors as React Native. Later versions draw their own scrim.
          @Suppress("DEPRECATION")
          window.navigationBarColor =
            if (dark) Color.argb(0x80, 0x1b, 0x1b, 0x1b) else Color.argb(0xe6, 0xff, 0xff, 0xff)
        }
      }
      Unit
    }.runOnQueue(Queues.MAIN)
  }
}
