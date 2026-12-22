# frozen_string_literal: true

# How the modal finds Bootstrap, and what happens when something it needs isn't loaded, in headless
# Chrome. Choosing files in the modal is covered in select_files_spec.rb.
#
# The dummy app's /turbo pages load Bootstrap 4 and jQuery. Bootstrap 5 is stood in for by a fake
# with the few functions browse-everything calls.
describe 'Setting up the browse-everything modal', type: :feature, js: true do
  around do |example|
    original_config = BrowseEverything.config
    BrowseEverything.configure('file_system' => { home: File.expand_path('../fixtures/file_system', __dir__) })
    example.run
  ensure
    BrowseEverything.configure(original_config)
  end

  def record_console_errors
    execute_script(<<~JS)
      window.consoleErrors = [];
      console.error = function(message) { consoleErrors.push(message); };
    JS
  end

  describe 'the bootstrap and jQuery options' do
    before do
      visit '/turbo/modal'
      expect(page).to have_button('Browse')
      record_console_errors
      # fakeBootstrap5 records the calls made to it in fakeCalls
      execute_script(<<~JS)
        window.fakeCalls = [];
        var fakeInstanceFor = function(el) {
          return {
            show: function() { fakeCalls.push('show'); el.style.display = 'block'; },
            hide: function() { fakeCalls.push('hide'); el.style.display = 'none'; },
            dispose: function() { fakeCalls.push('dispose'); }
          };
        };
        window.fakeBootstrap5 = {
          Modal: { VERSION: '5.3.3', getOrCreateInstance: fakeInstanceFor, getInstance: fakeInstanceFor }
        };
      JS
    end

    # options is JavaScript source. The route and target come from the button's data attributes.
    def set_up_button(options = '')
      execute_script("BrowseEverything.bootstrapModal(document.getElementById('browse-btn'), { #{options} })")
    end

    def expect_opened_with_jquery
      expect(page).to have_css('.modal-backdrop') # which the fake doesn't add
      expect(evaluate_script('fakeCalls')).to be_empty
    end

    def expect_opened_with_fake
      expect(evaluate_script('fakeCalls')).to eq(['show'])
      expect(page).not_to have_css('.modal-backdrop')
    end

    it 'finds Bootstrap when the button is clicked, if given neither' do
      set_up_button
      execute_script('window.bootstrap = fakeBootstrap5')
      open_be_dialog
      expect_opened_with_fake
    end

    it 'uses a jQuery it is given, even if window.bootstrap is Bootstrap 5' do
      execute_script('window.bootstrap = fakeBootstrap5')
      set_up_button('jQuery: window.jQuery')
      open_be_dialog
      expect_opened_with_jquery
    end

    it 'takes the options through the jQuery plugin too' do
      execute_script("$('#browse-btn').browseEverything({ bootstrap: fakeBootstrap5 })")
      open_be_dialog
      expect_opened_with_fake
    end

    it 'uses Bootstrap 4 it is given, with window.jQuery' do
      set_up_button('bootstrap: window.bootstrap')
      execute_script('window.bootstrap = fakeBootstrap5')
      open_be_dialog
      expect_opened_with_jquery
    end

    it 'uses Bootstrap 4 it is given, with the jQuery it is given' do
      set_up_button('bootstrap: window.bootstrap, jQuery: window.jQuery')
      execute_script('window.jQuery = undefined')
      open_be_dialog
      expect_opened_with_jquery
    end

    it 'closes the modal with the Bootstrap that opened it' do
      set_up_button('bootstrap: fakeBootstrap5')
      open_be_dialog
      expect_opened_with_fake

      find('button.ev-cancel').click
      expect(page).not_to have_css('#browse-everything', visible: true)
      expect(evaluate_script('fakeCalls')).to eq(%w[show hide])
    end

    it 'cleans up before Turbo caches the page with the Bootstrap that opened it' do
      set_up_button('bootstrap: fakeBootstrap5')
      open_be_dialog

      execute_script("Turbo.visit('/turbo/other')")
      expect(page).to have_css('#other-page')
      expect(evaluate_script('fakeCalls')).to eq(%w[show dispose])
    end

    it 'logs an error if the jQuery it is given has no .modal()' do
      set_up_button('jQuery: { fn: {} }')
      click_button('Browse')
      expect(evaluate_script('consoleErrors')).to contain_exactly(/jQuery option has no \.modal\(\)/)
      expect(page).not_to have_css('#browse-everything', visible: :all)
    end

    it 'logs an error if it finds no Bootstrap' do
      set_up_button
      execute_script('window.bootstrap = undefined; window.jQuery = undefined')
      click_button('Browse')
      expect(evaluate_script('consoleErrors')).to contain_exactly(/needs Bootstrap's modal JavaScript/)
    end
  end

  describe "a button's data attributes" do
    before do
      visit '/turbo/modal'
      expect(page).to have_button('Browse')
    end

    # Passes options, JavaScript source, to a button with data-route and data-target
    def submit_a_file_with(options)
      execute_script(<<~JS)
        BrowseEverything.bootstrapModal(document.getElementById('browse-btn'), #{options})
          .done(function() { document.getElementById('status').textContent = 'Done'; });
      JS
      open_be_dialog
      click_link('file_1.pdf')
      find('button.ev-submit').click
      expect(page).to have_css('#status', text: 'Done')
    end

    it 'are used for options that are not passed' do
      submit_a_file_with("{ context: 'some context' }")
      expect(page).to have_css('#main_form input[name="selected_files[0][url]"]', visible: false)
    end

    it 'are overridden by options that are passed' do
      submit_a_file_with('{ target: null }')
      expect(page).not_to have_css('#main_form input[name^="selected_files"]', visible: false)
    end
  end

  describe 'a data-toggle button without browse_everything/modal.js' do
    before { visit '/plain/modal_button' }

    it 'logs an error naming the file' do
      expect(page).to have_button('Browse')
      expect(evaluate_script('consoleErrors')).to contain_exactly(%r{Load browse_everything/modal instead})
    end

    # In browse_everything/modal, the core comes first. If the script runs once the page has loaded,
    # the core finds the button before modal.js has run.
    it 'does not log it when browse_everything/modal is loaded late' do
      expect(page).to have_button('Browse')
      execute_script(<<~JS)
        consoleErrors = [];
        delete window.BrowseEverything;
        var script = document.createElement('script');
        script.src = '/assets/browse_everything/modal.js';
        script.onload = function() { setTimeout(function() { document.body.id = 'modal-js-loaded'; }, 100); };
        document.head.append(script);
      JS
      expect(page).to have_css('#modal-js-loaded')
      expect(evaluate_script('consoleErrors')).to be_empty

      click_button('Browse') # the button was set up: it now looks for Bootstrap
      expect(evaluate_script('consoleErrors')).to contain_exactly(/needs Bootstrap's modal JavaScript/)
    end
  end
end
