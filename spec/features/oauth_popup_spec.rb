# frozen_string_literal: true

require 'browse_everything/driver/dropbox'

# The OAuth popup flow, in headless Chrome, with the remote provider (Dropbox) mocked out.
#
# Capybara runs the dummy app in this same Ruby process, so we can stub the Dropbox driver:
# auth_link points straight at our own OAuth callback (as if the user had already approved
# access at Dropbox), connect stores a fake token, and contents returns a fake file.
#
# Everything else is real: the popup window, the callback action saving the token, the
# callback page signaling the opener and closing itself, and the opener refreshing its list.
# A real provider's login pages (and any Cross-Origin-Opener-Policy they send) aren't covered.
describe 'Connecting to an OAuth provider in a popup', type: :feature, js: true do
  around do |example|
    original_config = BrowseEverything.config
    BrowseEverything.configure(
      'file_system' => { home: File.expand_path('../fixtures/file_system', __dir__) },
      'dropbox' => { client_id: 'FakeClientId', client_secret: 'FakeClientSecret' }
    )
    example.run
  ensure
    BrowseEverything.configure(original_config)
  end

  before do
    allow_any_instance_of(BrowseEverything::Driver::Dropbox).to receive(:auth_link) do |_driver, url_options|
      "http://#{url_options[:host]}:#{url_options[:port]}/browse/connect?code=fake-code"
    end
    allow_any_instance_of(BrowseEverything::Driver::Dropbox).to receive(:connect) do |driver, params|
      driver.token = 'fake-token' if params[:code] == 'fake-code'
    end
    allow_any_instance_of(BrowseEverything::Driver::Dropbox).to receive(:contents).and_return(
      [BrowseEverything::FileEntry.new('/fake.pdf', 'dropbox:/fake.pdf', 'fake.pdf', 1234, Time.current, false)]
    )
  end

  # The mocked popup can open and close faster than Capybara's window_opened_by notices,
  # so record popups in the page instead.
  def record_popups
    execute_script(<<~JS)
      window.testPopups = [];
      var originalOpen = window.open;
      window.open = function () {
        var popup = originalOpen.apply(this, arguments);
        window.testPopups.push(popup);
        return popup;
      };
    JS
  end

  # Waits for the block to return true, for page state Capybara matchers can't check
  def wait_for(description)
    page.document.synchronize do
      raise Capybara::ExpectationNotMet, "timed out waiting for #{description}" unless yield
    end
  end

  shared_examples 'OAuth popup' do
    it 'authorizes in a popup, then shows the provider files' do
      open_be_dialog

      select 'Dropbox', from: 'Source:'
      expect(page).to have_button('Connect to Dropbox')
      wait_until_be_loaded

      record_popups
      click_button('Connect to Dropbox')

      wait_for('the OAuth popup to open') { evaluate_script('window.testPopups.length') == 1 }
      wait_for('the OAuth popup to close itself') { evaluate_script('window.testPopups[0].closed') }
      expect(page).to have_link('fake.pdf')
      expect(page).not_to have_button('Connect to Dropbox')
    end
  end

  describe 'changing provider' do
    before do
      visit '/turbo/modal'
      open_be_dialog
    end

    it 'leaves keyboard focus in the provider menu' do
      find_field('Source:').send_keys('D') # typing in a menu chooses the option starting with it
      expect(page).to have_button('Connect to Dropbox')
      wait_until_be_loaded
      expect(page).to have_css('.ev-providers select:focus')
    end

    it 'ignores a response for a provider that is no longer chosen' do
      # Hold back each response until we release it
      execute_script(<<~JS)
        var realFetch = window.fetch;
        window.release = [];
        window.fetch = function(url, options) {
          return new Promise(function(resolve) {
            release.push(function() { resolve(realFetch(url, options)); });
          });
        };
      JS
      select 'Dropbox', from: 'Source:'
      select 'File System', from: 'Source:'
      execute_script('release[1]()')
      expect(page).to have_css('.ev-browser.loading') # still waiting for Dropbox
      execute_script('release[0]()')
      wait_until_be_loaded

      expect(page).to have_link('file_1.pdf')
      expect(page).not_to have_button('Connect to Dropbox')
    end
  end

  context 'with Turbolinks' do
    before do
      visit '/'
      click_link('Enter Test App (Turbolinks)')
    end

    it_behaves_like 'OAuth popup'
  end

  context 'with Turbo Drive navigation' do
    before do
      visit '/turbo/other'
      click_link('Modal page') # a Turbo Drive navigation
    end

    it_behaves_like 'OAuth popup'
  end
end
