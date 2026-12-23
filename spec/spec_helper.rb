# frozen_string_literal: true

ENV['RAILS_ENV'] ||= 'test'
require 'bundler/setup'

dummy_app_path = File.expand_path("../dummy_test_app", __FILE__)
require File.join(dummy_app_path, "config/environment")

require 'capybara/rails'
require 'capybara/rspec'
require 'rspec'
require 'rspec/rails'
require 'rspec/its'

# Requires supporting ruby files with custom matchers and macros, etc,
# in spec/support/ and its subdirectories.
Dir[Pathname.new(File.expand_path('support/**/*.rb', __dir__))].each { |f| require f }

require 'webmock/rspec'
WebMock.disable_net_connect!(allow_localhost: true)

RSpec.configure do |config|
  # wait_until_be_loaded, open_be_dialog (spec/support/browse_everything_helpers.rb)
  config.include BrowseEverythingHelpers, type: :feature

  # Specs tagged :npm_package use the dummy app's /bundled pages: browse-everything installed as an npm
  # package and bundled with esbuild, the way jsbundling-rails does it. They're only run when asked
  # for, because they need Node, and the bundle created first:
  #
  #   (cd spec/dummy_test_app && npm run build)
  #   bundle exec rspec --tag npm_package
  #
  # Run the build again after changing our JavaScript or CSS. npm runs the "prebuild" script in the
  # dummy app's package.json first, which installs a fresh copy of browse-everything from this repo's
  # root folder. See also the .npmrc there.
  config.filter_run_excluding :npm_package

  config.before(:each, type: :feature) { WebMock.disable! }
  config.after(:each, type: :feature) do
    WebMock.enable!
    WebMock.disable_net_connect!(allow_localhost: true)
  end

  config.expect_with :rspec do |c|
    c.syntax = %i[should expect]
  end
end

module BrowserConfigHelper
  def url_options
    {
      protocol: 'http://',
      host: 'browse-everything.example.edu',
      script_name: ''
    }
  end

  def stub_configuration
    BrowseEverything.configure('file_system' => {
                                 home: File.expand_path('fixtures/file_system', __dir__)
                               },
                               'box' => {
                                 client_id: 'BoxClientId',
                                 client_secret: 'BoxClientSecret'
                               },
                               'dropbox' => {
                                 client_id: 'DropboxId',
                                 client_secret: 'DropboxClientSecret'
                               },
                               'google_drive' => {
                                 client_id: 'GoogleClientId',
                                 client_secret: 'GoogleClientSecret'
                               },
                               's3' => {
                                 app_key: 'S3AppKey',
                                 app_secret: 'S3AppSecret',
                                 bucket: 's3.bucket',
                                 region: 'us-east-1'
                               },
                               'sharepoint' => {
                                 client_id: 'SharepointClientID',
                                 client_secret: 'SharepointClientSecret',
                                 tenant_id: 'SharepointTenantID',
                                 redirect_uri: 'http://example.com/browse/connect',
                                 scope: 'offline_access https://graph.microsoft.com/.default'
                               })
  end

  def unstub_configuration
    BrowseEverything.configure(nil)
  end
end
