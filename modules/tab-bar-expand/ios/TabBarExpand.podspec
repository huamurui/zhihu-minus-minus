Pod::Spec.new do |s|
  s.name           = 'TabBarExpand'
  s.version        = '1.0.0'
  s.summary        = 'Expands a minimized iOS 26 tab bar when the content is scrolled back up.'
  s.description    = 'Expo module used by Zhihu-- to bring the system tab bar back as soon as a list is dragged back up.'
  s.author         = ''
  s.homepage       = 'https://github.com/huamurui/zhihu-minus-minus'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
