# frozen_string_literal: true

# browse-everything shown inline in the page, not in a modal, in headless Chrome. The dummy
# app's /plain pages load no jQuery and no Bootstrap JavaScript; its /turbo pages load
# Turbo and Bootstrap.
#
# The file_system provider is pointed at spec/fixtures/file_system; its contents are listed in
# select_files_spec.rb.
describe 'Showing browse-everything inline', type: :feature, js: true do
  let(:fixture_root) { File.expand_path('../fixtures/file_system', __dir__) }

  around do |example|
    original_config = BrowseEverything.config
    BrowseEverything.configure('file_system' => { home: File.expand_path('../fixtures/file_system', __dir__) })
    example.run
  ensure
    BrowseEverything.configure(original_config)
  end

  # CSS selector for a file list row, by path relative to the fixture root
  def row_selector(relative_path)
    "#browser tr[data-ev-location='file_system:#{File.join(fixture_root, relative_path)}']"
  end

  def wait_for_inline_browser
    expect(page).to have_css('#browser table#file-list.treetable')
    wait_until_be_loaded
  end

  # { name => value } for the hidden fields browse-everything added to #main_form
  def target_hidden_fields
    all('#main_form input[type=hidden][name^="selected_files"]', visible: false).to_h { |f| [f[:name], f.value] }
  end

  shared_examples 'choosing files inline' do
    it 'browses, expands a folder, selects and submits' do
      wait_for_inline_browser
      expect(page).not_to have_css('#browse-everything', visible: :all) # no modal
      # Our CSS is loaded: a table's default is auto
      expect(find('#browser table#file-list')).to match_style('table-layout' => 'fixed')

      click_link('dir_1')
      expect(page).to have_css("#{row_selector('dir_1')}.expanded")
      expect(page).to have_css(row_selector('dir_1/file_2.txt'))
      wait_until_be_loaded

      find(row_selector('dir_1/file_2.txt')).check
      expect(page).to have_css('.ev-status', text: '1 file selected')

      find('button.ev-submit').click

      file_path = File.join(fixture_root, 'dir_1/file_2.txt')
      expect(page).to have_css('#main_form input[name="selected_files[0][url]"]', visible: false)
      expect(target_hidden_fields).to eq(
        'selected_files[0][url]' => "file://#{file_path}",
        'selected_files[0][file_name]' => 'file_2.txt',
        'selected_files[0][file_size]' => File.size(file_path).to_s
      )

      # still there, ready for another selection
      expect(page).to have_css('.ev-status', text: '0 files selected')
      expect(find(row_selector('dir_1/file_2.txt'))).to have_unchecked_field
    end
  end

  describe 'BrowseEverything.mount()' do
    before { visit '/plain/inline_mount' }

    it 'runs with no jQuery and no Bootstrap JavaScript on the page' do
      wait_for_inline_browser
      expect(evaluate_script('typeof window.jQuery')).to eq('undefined')
      expect(evaluate_script('typeof window.bootstrap')).to eq('undefined')
    end

    it_behaves_like 'choosing files inline'

    it 'calls the show and done callbacks' do
      wait_for_inline_browser
      expect(page).to have_css('#status', text: 'Shown')

      find(row_selector('file_1.pdf')).check
      find('button.ev-submit').click
      expect(page).to have_css('#status', text: '1 items selected')
    end

    it 'adds to the files already in the target form when submitting again' do
      wait_for_inline_browser
      find(row_selector('file 1.pdf')).check
      find('button.ev-submit').click
      expect(page).to have_css('#status', text: '1 items selected')
      wait_until_be_loaded

      click_link('dir_1')
      expect(page).to have_css(row_selector('dir_1/file_2.txt'))
      wait_until_be_loaded
      find(row_selector('dir_1/file_2.txt')).check
      find(row_selector('file_1.pdf')).check
      find('button.ev-submit').click
      expect(page).to have_css('#status', text: '2 items selected')

      click_button('Save') # the page shows the selected_files params the server received
      expect(page).not_to have_css('#main_form')
      received = JSON.parse(page.text)
      expect(received.transform_values { |f| f['file_name'] })
        .to eq('0' => 'file 1.pdf', '1' => 'file_2.txt', '2' => 'file_1.pdf')
    end

    it 'gives new files numbers not used yet in the target form' do
      wait_for_inline_browser
      # As left by an app that lets the user remove a chosen file: number 0 is free, 1 is used
      execute_script(<<~JS)
        document.getElementById('main_form').insertAdjacentHTML('beforeend',
          '<input type="hidden" name="selected_files[1][file_name]" value="earlier.pdf">');
      JS
      find(row_selector('file 1.pdf')).check
      find(row_selector('file_1.pdf')).check
      find('button.ev-submit').click

      expect(page).to have_css('#status', text: '2 items selected')
      expect(target_hidden_fields).to include('selected_files[0][file_name]' => 'file 1.pdf',
                                              'selected_files[1][file_name]' => 'earlier.pdf',
                                              'selected_files[2][file_name]' => 'file_1.pdf')
    end

    it 'finishes a submit already under way when unmounted' do
      wait_for_inline_browser
      find(row_selector('file_1.pdf')).check
      execute_script("document.querySelector('#browser .ev-submit').click(); inlineBrowser.unmount();")

      expect(page).to have_css('#status', text: '1 items selected')
      expect(target_hidden_fields).to include('selected_files[0][file_name]' => 'file_1.pdf')
      expect(page).not_to have_css('#browser *')
    end

    it 'does not take focus from the page when it loads' do
      wait_for_inline_browser
      expect(evaluate_script('document.activeElement === document.body')).to be(true)
    end

    it 'keeps focus in the file list when the list reloads while focus is in it' do
      wait_for_inline_browser
      execute_script(<<~JS)
        document.querySelector('#browser a.ev-link').focus();
        document.dispatchEvent(new CustomEvent('ev.refresh'));
      JS
      expect(page).to have_css('#browser #file-list:focus')
    end

    it 'calls the cancel callback and clears the selection' do
      wait_for_inline_browser
      find(row_selector('dir_2')).check # its "select all", which loads and selects file_4.docx
      expect(page).to have_css('.ev-status', text: '1 file selected')
      wait_until_be_loaded

      find('button.ev-cancel').click

      expect(page).to have_css('#status', text: 'Canceled')
      expect(page).to have_css('.ev-status', text: '0 files selected')
      expect(find(row_selector('dir_2'))).to have_unchecked_field
      expect(find(row_selector('dir_2/file_4.docx'))).to have_unchecked_field
      expect(page).not_to have_css('#main_form input[name^="selected_files"]', visible: false)
    end

    it 'calls the fail callback and keeps the selection when submitting fails' do
      allow_any_instance_of(BrowseEverythingController).to receive(:resolve) { |c| c.head :bad_gateway }
      wait_for_inline_browser
      find(row_selector('file_1.pdf')).check
      find('button.ev-submit').click

      expect(page).to have_css('#status', text: 'Failed: error')
      expect(page).to have_css('.ev-status', text: '1 file selected')
      expect(find(row_selector('file_1.pdf'))).to have_checked_field
    end

    it 'calls the fail callback when the file browser cannot be loaded' do
      wait_for_inline_browser
      execute_script(<<~JS)
        BrowseEverything.mount('#browser', { route: '/no-such-page' })
          .fail(function(status) { statusEl.textContent = 'Failed to load: ' + status; });
      JS
      expect(page).to have_css('#status', text: 'Failed to load: error')
    end

    it 'stays in the loading state until every folder being loaded has loaded' do
      wait_for_inline_browser
      # Hold back the response for the subfolder dir_3 until we release it
      execute_script(<<~JS)
        var realFetch = window.fetch;
        var held = new Promise(function(resolve) { window.releaseDir3 = resolve; });
        window.fetch = function(url, options) {
          var response = realFetch(url, options);
          return url.indexOf('dir_3') === -1 ? response : held.then(function() { return response; });
        };
      JS

      find(row_selector('dir_1')).check # select all: loads dir_1, then dir_3 inside it
      expect(page).to have_css(row_selector('dir_1/file_2.txt'))
      expect(page).to have_css('.ev-status', text: '1 file selected')
      expect(page).to have_css('#browser .ev-browser.loading')
      expect(page).to have_css('button.ev-submit:disabled')

      execute_script('releaseDir3()')
      expect(page).to have_css('.ev-status', text: '2 files selected')
      wait_until_be_loaded
      expect(page).to have_css('button.ev-submit:enabled')
    end

    it 'leaves a placeholder in the container until the file browser loads' do
      wait_for_inline_browser
      right_after_mount = evaluate_script(<<~JS)
        (function() {
          inlineBrowser.unmount();
          var container = document.getElementById('browser');
          container.textContent = 'Loading files';
          BrowseEverything.mount(container, { route: '/browse' });
          return container.textContent;
        })()
      JS
      expect(right_after_mount).to eq('Loading files')

      wait_for_inline_browser
      expect(page).not_to have_content('Loading files')
    end

    it 'unmounts, and can be mounted again' do
      wait_for_inline_browser
      execute_script('inlineBrowser.unmount()')
      expect(page).not_to have_css('#browser *')

      execute_script("BrowseEverything.mount('#browser', { route: '/browse', target: '#main_form' })")
      wait_for_inline_browser
      expect(page).to have_css('#browser .ev-root', count: 1)
    end

    it 'does not mount inside a form, where its own forms would not work' do
      wait_for_inline_browser
      execute_script(<<~JS)
        window.consoleErrors = [];
        console.error = function(message) { consoleErrors.push(message); };
        document.getElementById('main_form').insertAdjacentHTML('beforeend', '<div id="in_form"></div>');
        BrowseEverything.mount('#in_form', { route: '/browse' });
      JS
      expect(evaluate_script('consoleErrors')).to contain_exactly(/can't be shown inline inside a <form>/)
      expect(page).not_to have_css('#in_form .ev-root')
    end

    it 'accepts elements as the container and target' do
      wait_for_inline_browser
      execute_script(<<~JS)
        document.querySelector('#browser .ev-root').id = 'first-one';
        BrowseEverything.mount(document.getElementById('browser'),
          { route: '/browse', target: document.getElementById('main_form') });
      JS
      expect(page).not_to have_css('#first-one') # replaced
      wait_for_inline_browser

      find(row_selector('file_1.pdf')).check
      find('button.ev-submit').click
      expect(page).to have_css('#main_form input[name="selected_files[0][url]"]', visible: false)
    end
  end

  describe 'accessibility' do
    before do
      visit '/plain/inline_mount'
      wait_for_inline_browser
    end

    # The name a screen reader reads out for the element
    def accessible_name(element)
      element.native.accessible_name.squish
    end

    it 'names the links and checkboxes after their file or folder' do
      file = find(row_selector('file_1.pdf'))
      expect(accessible_name(file.find('a.ev-link'))).to eq('file_1.pdf , file')
      expect(accessible_name(file.find('input'))).to eq('Select file_1.pdf')

      folder = find(row_selector('dir_1'))
      expect(accessible_name(folder.find('a.ev-link'))).to eq('dir_1 , folder')
      expect(accessible_name(folder.find('input'))).to eq('Select all files in dir_1')
    end

    it 'names each provider menu when the page has several file browsers' do
      execute_script(<<~JS)
        document.body.insertAdjacentHTML('beforeend', '<div id="browser_2"></div>');
        BrowseEverything.mount('#browser_2', { route: '/browse' });
      JS
      expect(page).to have_select('Source:', count: 2)
    end

    it 'says whether a folder is open, on its one keyboard-focusable link' do
      folder = find(row_selector('dir_1'))
      expect(folder).to have_css('a[href]', count: 1)
      expect(folder).to have_css('a.ev-link[aria-expanded="false"]')

      folder.find('a.ev-link').send_keys(:enter)
      expect(folder).to have_css('a.ev-link[aria-expanded="true"]:focus')
      wait_until_be_loaded

      folder.find('a.ev-link').send_keys(:enter)
      expect(folder).to have_css('a.ev-link[aria-expanded="false"]:focus')
    end

    it 'announces loading and the number of files selected' do
      expect(page).to have_css('.ev-loading-status[role="status"]', text: 'Finished loading', visible: :all)
      find(row_selector('file_1.pdf')).check
      expect(page).to have_css('.ev-status[role="status"]', text: '1 file selected')
    end

    it 'announces an error loading the file list' do
      allow_any_instance_of(BrowseEverythingController).to receive(:show) do |controller|
        controller.render plain: 'Something went wrong', status: :internal_server_error
      end
      execute_script('BrowseEverything.refresh()')
      expect(page).to have_css('.ev-files [role="alert"]', text: 'Something went wrong')
    end

    it 'ignores the keyboard in the file list while it loads, without losing focus' do
      execute_script(<<~JS)
        window.fetch = function() { return new Promise(function() {}); }; // never finishes
        BrowseEverything.refresh();
      JS
      expect(page).to have_css('.ev-browser.loading')

      find("#{row_selector('file_1.pdf')} input").send_keys(:space)
      expect(page).to have_css("#{row_selector('file_1.pdf')} input:focus")
      find("#{row_selector('dir_1')} a.ev-link").send_keys(:enter)
      expect(page).to have_css("#{row_selector('dir_1')} a.ev-link:focus")

      expect(find(row_selector('file_1.pdf'))).to have_unchecked_field
      expect(page).to have_css('.ev-status', text: '0 files selected')
      expect(page).to have_css("#{row_selector('dir_1')}.collapsed")
    end

    it 'keeps focus on the submit button after submitting' do
      find(row_selector('file_1.pdf')).check
      find('button.ev-submit').send_keys(:enter)
      expect(page).to have_css('#status', text: '1 items selected')
      expect(page).to have_css('button.ev-submit:focus')
    end
  end

  describe 'data-browse-everything-inline' do
    before { visit '/plain/inline_data_attributes' }

    it_behaves_like 'choosing files inline'

    it 'is used for options not passed to mount(), and overridden by those that are' do
      wait_for_inline_browser
      execute_script(<<~JS)
        document.querySelector('#browser .ev-root').id = 'first-one';
        BrowseEverything.mount('#browser', { target: null }).done(function() {
          document.getElementById('status').textContent = 'Done';
        });
      JS
      expect(page).not_to have_css('#first-one') # replaced, using data-route
      wait_for_inline_browser

      find(row_selector('file_1.pdf')).check
      find('button.ev-submit').click
      expect(page).to have_css('#status', text: 'Done')
      expect(page).not_to have_css('#main_form input[name^="selected_files"]', visible: false)
    end

    it 'gives access to its callbacks through mount(), without mounting it again' do
      wait_for_inline_browser
      find(row_selector('file_1.pdf')).check
      execute_script(<<~JS)
        BrowseEverything.mount('#browser').done(function(data) {
          document.getElementById('status').textContent = data.length + ' items selected';
        });
      JS
      expect(page).to have_css('.ev-status', text: '1 file selected')

      find('button.ev-submit').click
      expect(page).to have_css('#status', text: '1 items selected')
    end
  end

  describe 'with Turbo' do
    context 'on a first page load' do
      before { visit '/turbo/inline' }

      it_behaves_like 'choosing files inline'
    end

    context 'after Turbo Drive navigation' do
      before do
        visit '/turbo/other'
        click_link('Inline page')
      end

      it_behaves_like 'choosing files inline'
    end

    context 'in a Turbo Frame' do
      before { visit '/turbo/frame' }

      it_behaves_like 'choosing files inline'
    end

    context 'when restored from the Turbo cache' do
      before do
        visit '/turbo/inline'
        wait_for_inline_browser
        find(row_selector('file_1.pdf')).check
        expect(page).to have_css('.ev-status', text: '1 file selected')

        click_link('Other page')
        expect(page).to have_css('#other-page')
        go_back
        # The restored page is a copy, with the old selection until the file browser reloads
        expect(page).to have_css('#browser .ev-status', text: '0 files selected')
      end

      it_behaves_like 'choosing files inline'

      it 'shows one file browser' do
        wait_for_inline_browser
        expect(page).to have_css('#browser .ev-root', count: 1)
      end
    end
  end

  # Not run by default: see spec_helper.rb
  describe 'when installed with npm and bundled with esbuild', :npm_package do
    before { visit '/bundled/inline' }

    it_behaves_like 'choosing files inline'
  end
end
