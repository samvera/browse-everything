# frozen_string_literal: true

module BrowseEverything
  class Engine < ::Rails::Engine
    # What to do if the app uses our npm package, and its version isn't the gem's: :warn, :raise or
    # :ignore. See NpmVersionCheck.
    config.browse_everything = ActiveSupport::OrderedOptions.new
    config.browse_everything.npm_version_mismatch = :warn

    # The files Sprockets should serve on their own. An app may have no asset pipeline gem, and so
    # no config.assets.
    #
    # This is done in an initializer rather than at class-definition time, because
    # sprockets-rails resets `config.assets.precompile` to an empty list when its railtie
    # is loaded -- if that happened after this engine was loaded, our precompile entries
    # were lost, and the engine's own layout (used by the OAuth callback page) raised
    # Sprockets::Rails::Helper::AssetNotPrecompiledError.
    initializer 'browse_everything.assets' do |app|
      if app.config.respond_to?(:assets)
        app.config.assets.precompile += %w[browse_everything.js browse_everything/modal.js browse_everything.css]
      end
    end

    # Adds our pins to the app's importmap, if it uses importmap-rails. The "importmap" initializer,
    # in importmap-rails, reads the files listed in these paths, so ours has to be there before it runs.
    initializer 'browse_everything.importmap', before: 'importmap' do |app|
      app.config.importmap.paths << root.join('config/importmap.rb') if app.config.respond_to?(:importmap)
    end

    config.after_initialize do |app|
      NpmVersionCheck.new(app.root, on_mismatch: app.config.browse_everything.npm_version_mismatch).run
    end
  end
end
