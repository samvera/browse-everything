# frozen_string_literal: true

# This file is added to the app's importmap in lib/browse_everything/engine.rb, so these
# pins are available automatically. An app can override one by pinning the same name itself.
#
# preload: false, because these pins are in every importmap app that has this gem, and preloading
# would download the files on every page, even pages that don't use them.
pin 'browse-everything', to: 'browse_everything.js', preload: false
pin 'browse-everything/modal', to: 'browse_everything/modal.js', preload: false
