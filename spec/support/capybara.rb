# frozen_string_literal: true

require 'selenium-webdriver'

# Temporary pin until chromedriver-helper patched to deal with change in chromedriver versioning
# See https://github.com/flavorjones/chromedriver-helper/pull/63
Capybara.register_driver :selenium_chrome_headless_sandboxless do |app|
  browser_options = ::Selenium::WebDriver::Chrome::Options.new
  browser_options.args << '--headless'
  browser_options.args << '--disable-gpu'
  browser_options.args << '--no-sandbox'
  Capybara::Selenium::Driver.new(app, browser: :chrome, options: browser_options)
end

Capybara.default_max_wait_time = 5
Capybara.javascript_driver = :selenium_chrome_headless_sandboxless

# Chrome 158 rejects the origin: '*' that Capybara::Selenium::Driver::ChromeDriver#reset! passes
# to Storage.clearDataForOrigin, so every JS feature spec failed in teardown.
# https://github.com/teamcapybara/capybara/issues/2865
#
# Fixed in Capybara by https://github.com/teamcapybara/capybara/pull/2868 (merged 2026-12-02),
# but not yet released as of capybara 3.40.0, so only patch 3.40.0 and earlier. (Capybara run
# from its main branch still reports 3.40.0 and gets the patch too, which is harmless: with the
# fix, reset! no longer sends the '*' origin, so the execute_cdp override passes through.)
require 'capybara/selenium/driver'
if Gem::Version.new(Capybara::VERSION) <= Gem::Version.new('3.40.0')
  Capybara::Selenium::Driver::ChromeDriver.prepend(Module.new do
    # remember the app origin before super navigates to about:blank
    def reset!
      @origin_before_reset = current_http_origin
      super
    end

    def current_http_origin
      uri = URI.parse(current_url.to_s) if @browser
      "#{uri.scheme}://#{uri.host}:#{uri.port}" if uri&.scheme&.start_with?('http')
    rescue StandardError
      nil
    end

    # Replace the wildcard clear: cookies globally, storage only for the origin the test used.
    def execute_cdp(cmd, params = {})
      return super unless cmd == 'Storage.clearDataForOrigin' && params[:origin] == '*'

      delete_all_cookies
      if @origin_before_reset && storage_types_to_clear.include?('local_storage')
        super(cmd, params.merge(origin: @origin_before_reset, storageTypes: 'local_storage'))
      end
    end
  end)
else
  warn "#{__FILE__}: capybara #{Capybara::VERSION} should include the fix for " \
       'https://github.com/teamcapybara/capybara/issues/2865 -- if JS feature specs pass, ' \
       'remove this Chrome 158 workaround.'
end
