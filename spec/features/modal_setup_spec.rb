# frozen_string_literal: true

# How the modal finds Bootstrap, and what happens when something it needs isn't loaded, in headless
# Chrome. Choosing files in the modal is covered in select_files_spec.rb.
#
# The dummy app's /turbolinks pages load Bootstrap 5 and jQuery; its /turbo pages load Bootstrap 5 and
# no jQuery. Bootstrap 4 is stood in for by a fake version of its .modal() jQuery plugin.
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

  def put_bootstrap4_on_window
    execute_script("window.bootstrap = { Modal: { VERSION: '4.6.2' } }")
  end

  describe 'the bootstrap and jQuery options' do
    before do
      visit '/turbolinks/modal'
      expect(page).to have_button('Browse')
      record_console_errors
      # The fake .modal() records the calls made to it in fakeCalls. It replaces the one Bootstrap 5
      # adds to jQuery.
      execute_script(<<~JS)
        window.fakeCalls = [];
        window.jQuery.fn.modal = function(action) {
          if (action === 'show') { fakeCalls.push('show'); this.show(); }
          if (action === 'hide') { fakeCalls.push('hide'); this.hide(); }
          return this;
        };
      JS
    end

    # options is JavaScript source. The route and target come from the button's data attributes.
    def set_up_button(options = '')
      execute_script("BrowseEverything.bootstrapModal(document.getElementById('browse-btn'), { #{options} })")
    end

    def expect_opened_with_bootstrap5
      expect(page).to have_css('.modal-backdrop') # which the fake doesn't add
      expect(evaluate_script('fakeCalls')).to be_empty
    end

    def expect_opened_with_fake
      expect(evaluate_script('fakeCalls')).to eq(['show'])
      expect(page).not_to have_css('.modal-backdrop')
    end

    it 'finds Bootstrap when the button is clicked, if given neither' do
      set_up_button
      put_bootstrap4_on_window
      open_be_dialog
      expect_opened_with_fake
    end

    it 'uses a jQuery it is given, even if window.bootstrap is Bootstrap 5' do
      set_up_button('jQuery: window.jQuery')
      open_be_dialog
      expect_opened_with_fake
    end

    it 'takes the options through the jQuery plugin too' do
      execute_script("$('#browse-btn').browseEverything({ jQuery: window.jQuery })")
      open_be_dialog
      expect_opened_with_fake
    end

    it 'uses a Bootstrap 5 it is given, even if Bootstrap 4 is on window' do
      set_up_button('bootstrap: window.bootstrap')
      put_bootstrap4_on_window
      open_be_dialog
      expect_opened_with_bootstrap5
    end

    it 'closes the modal with the Bootstrap that opened it' do
      set_up_button('jQuery: window.jQuery')
      open_be_dialog
      expect_opened_with_fake

      find('button.ev-cancel').click
      expect(page).not_to have_css('#browse-everything', visible: true)
      expect(evaluate_script('fakeCalls')).to eq(%w[show hide])
    end

    it 'logs an error if the jQuery it is given has no .modal()' do
      set_up_button('jQuery: { fn: {} }')
      click_button('Browse')
      expect(evaluate_script('consoleErrors')).to contain_exactly(/jQuery option has no \.modal\(\)/)
      expect(page).not_to have_css('#browse-everything', visible: :all)
    end
  end

  it 'cleans up before Turbo caches the page with the Bootstrap that opened it' do
    visit '/turbo/modal'
    open_be_dialog
    execute_script(<<~JS)
      window.bootstrap5 = window.bootstrap;
      window.modalElement = document.getElementById('browse-everything');
    JS
    expect(evaluate_script('!!bootstrap5.Modal.getInstance(modalElement)')).to be(true)
    put_bootstrap4_on_window

    execute_script("Turbo.visit('/turbo/other')")
    expect(page).to have_css('#other-page')
    expect(evaluate_script('!!bootstrap5.Modal.getInstance(modalElement)')).to be(false)
  end

  it "overrides a button's data attributes with the options it is given" do
    visit '/turbo/modal'
    expect(page).to have_button('Browse')
    execute_script(<<~JS) # the button has data-route and data-target
      BrowseEverything.bootstrapModal(document.getElementById('browse-btn'), { target: null })
        .done(function() { document.getElementById('status').textContent = 'Done'; });
    JS
    open_be_dialog
    click_link('file_1.pdf')
    find('button.ev-submit').click
    expect(page).to have_css('#status', text: 'Done')
    expect(page).not_to have_css('#main_form input[name^="selected_files"]', visible: false)
  end

  # The file as Propshaft or a bundler loads it. Sprockets would include the core, for the require.
  it 'stops with a clear error if modal.js runs without the core' do
    visit '/plain/modal_button'
    expect(page).to have_button('Browse')
    modal_js = BrowseEverything::Engine.root.join('app/assets/javascripts/browse_everything/modal.js').read
    error = evaluate_script(<<~JS)
      (function() {
        delete window.BrowseEverything;
        try { (0, eval)(#{modal_js.to_json}); } catch (e) { return e.message; }
      })()
    JS
    expect(error).to eq('browse-everything: import "browse-everything" before "browse-everything/modal".')
  end

  describe 'a data-toggle button without browse_everything/modal.js' do
    before { visit '/plain/modal_button' }

    it 'logs an error naming the file' do
      expect(page).to have_button('Browse')
      expect(evaluate_script('consoleErrors')).to contain_exactly(%r{load browse_everything/modal instead})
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
