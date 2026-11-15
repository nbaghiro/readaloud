Pod::Spec.new do |s|
  s.name           = 'Narrate'
  s.version        = '0.1.0'
  s.summary        = 'Renders sections with the system voices and plays them with word timings.'
  s.description    = 'Renders sections with the system voices and plays them with word timings.'
  s.license        = 'UNLICENSED'
  s.author         = 'GalleoApp, Inc.'
  s.homepage       = 'https://readaloud.live'
  s.platforms      = { :ios => '26.0' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.swift"
  # Pure Swift tests run on the Mac with test.sh and stay out of the app.
  s.exclude_files = "**/*Tests.swift"
  s.frameworks = 'AVFoundation', 'MediaPlayer', 'UIKit'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
