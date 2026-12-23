# frozen_string_literal: true

require 'json'

module BrowseEverything
  # Apps that use a JavaScript bundler install our JavaScript as an npm package, separately from the
  # gem, so the two can end up at different versions. This compares them when the app starts (see
  # engine.rb).
  #
  # It compares the version the app's package.json asks for, not what's installed, because every
  # package manager uses package.json, but they don't all install to node_modules.
  #
  # It does nothing if the app doesn't use the npm package, or if package.json doesn't ask for one
  # exact version: a branch, a commit or a range like ^2.0.0 doesn't tell us which version that is.
  class NpmVersionCheck
    class MismatchError < StandardError; end

    PACKAGE_NAME = 'browse-everything'

    # The version in a git tag, "github:samvera/browse-everything#v2.0.0", or on its own, "2.0.0"
    EXACT_VERSION = /(?:\A|#)v?(\d+\.\d+\.\d+[\w.-]*)\z/.freeze

    # @param app_root [Pathname] the app's root folder, with its package.json
    # @param on_mismatch [Symbol] :warn (log a warning), :raise or :ignore. Apps set it with
    #   config.browse_everything.npm_version_mismatch
    def initialize(app_root, on_mismatch:)
      unless %i[warn raise ignore].include?(on_mismatch)
        raise ArgumentError, "config.browse_everything.npm_version_mismatch must be :warn, :raise or :ignore, not #{on_mismatch.inspect}"
      end

      @app_root = app_root
      @on_mismatch = on_mismatch
    end

    def run
      return if @on_mismatch == :ignore

      version = package_json_version
      return if version.nil? || matches_gem?(version)

      raise MismatchError, message(version) if @on_mismatch == :raise
      Rails.logger.warn(message(version))
    end

    private

    # nil if there's no package.json, it doesn't list our package, or it doesn't give an exact version
    def package_json_version
      package = JSON.parse(File.read(@app_root.join('package.json')))
      requested = package.dig('dependencies', PACKAGE_NAME) || package.dig('devDependencies', PACKAGE_NAME)
      requested.to_s[EXACT_VERSION, 1]
    rescue SystemCallError, JSON::ParserError
      nil
    end

    # npm writes the gem's 2.0.0.alpha.2 as 2.0.0-alpha.2. Our git tags are written like the gem's.
    def matches_gem?(npm_version)
      npm_version.tr('-', '.') == VERSION
    end

    def message(version)
      "browse-everything: package.json asks for version #{version}, but the gem is version #{VERSION}. " \
        'They need to match. Install the package for this gem version, for example with: ' \
        "npm install github:samvera/browse-everything#v#{VERSION} " \
        '(To change or turn off this check, set config.browse_everything.npm_version_mismatch to :raise or :ignore.)'
    end
  end
end
