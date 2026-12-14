Pod::Spec.new do |s|
  s.name           = 'LayoutRegion'
  s.version        = '1.0.0'
  s.summary        = 'Reports UIKit corner-adapted safe area insets.'
  s.description    = 'Expo module used by Zhihu-- to place custom bars beside system elements in a window corner.'
  s.author         = ''
  s.homepage       = 'https://github.com/huamurui/zhihu-minus-minus'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
