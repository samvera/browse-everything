# frozen_string_literal: true

# Choosing files in the browse-everything modal, in headless Chrome, on the dummy app's
# /turbolinks/modal, /turbo/modal and /bundled/modal pages. Each page's "Browse" button has data-toggle="browse-everything"
# and data-target="#main_form"; its done() callback writes "N items selected" to #status,
# and its cancel() callback shows a "Canceled!" alert.
#
# These pages load browse-everything in different ways, with and without jQuery (see the dummy app's
# PagesController), so the basics are checked on each. The rest works the same however the page
# loaded, so it's checked once.
#
# The file_system provider is pointed at spec/fixtures/file_system:
#
#     dir_1/
#       dir_3/
#         file_3.m4v
#       file_2.txt
#     dir_2/
#       file_4.docx
#     file 1.pdf
#     file_1.pdf
describe 'Choosing files', type: :feature, js: true do
  let(:fixture_root) { File.expand_path('../fixtures/file_system', __dir__) }

  around do |example|
    original_config = BrowseEverything.config
    BrowseEverything.configure('file_system' => { home: fixture_root })
    example.run
  ensure
    BrowseEverything.configure(original_config)
  end

  # CSS selector for a file list row, by path relative to the fixture root
  def row_selector(relative_path)
    "#file-list tr[data-ev-location='file_system:#{File.join(fixture_root, relative_path)}']"
  end

  # { name => value } for the hidden fields browse-everything added to #main_form
  def target_hidden_fields
    all('#main_form input[type=hidden][name^="selected_files"]', visible: false).to_h { |f| [f[:name], f.value] }
  end

  shared_examples 'choosing files' do
    it 'selects a file and submits it to the done callback and the target form' do
      open_be_dialog

      find(row_selector('file_1.pdf')).check
      expect(page).to have_css("#{row_selector('file_1.pdf')}.ev-selected")
      expect(page).to have_css('.ev-status', text: '1 file selected')

      find('button.ev-submit').click

      expect(page).to have_css('#status', text: '1 items selected')
      expect(page).not_to have_css('#browse-everything', visible: true)

      # Host apps post the target form and read params[:selected_files], so these
      # exact field names are part of the public API.
      file_path = File.join(fixture_root, 'file_1.pdf')
      expect(target_hidden_fields).to eq(
        'selected_files[0][url]' => "file://#{file_path}",
        'selected_files[0][file_name]' => 'file_1.pdf',
        'selected_files[0][file_size]' => File.size(file_path).to_s
      )
    end

    it 'cancels, firing the cancel callback and clearing the selection' do
      open_be_dialog
      find(row_selector('file_1.pdf')).check
      expect(page).to have_css('.ev-status', text: '1 file selected')

      accept_alert('Canceled!') { find('button.ev-cancel').click }

      expect(page).not_to have_css('#browse-everything', visible: true)
      expect(page).not_to have_css('#main_form input[name^="selected_files"]', visible: false)

      open_be_dialog
      expect(page).to have_css('.ev-status', text: '0 files selected')
      expect(find(row_selector('file_1.pdf'))).to have_unchecked_field
    end
  end

  context 'with Turbo, on a first page load' do
    before { visit '/turbo/modal' }

    it_behaves_like 'choosing files'

    it 'runs with no jQuery on the page' do
      open_be_dialog
      expect(evaluate_script('typeof window.jQuery')).to eq('undefined')
    end

    it 'lists the provider top-level files and folders' do
      open_be_dialog

      expect(page).to have_css(row_selector('dir_1'))
      expect(page).to have_css(row_selector('dir_2'))
      expect(page).to have_css(row_selector('file 1.pdf'))
      expect(page).to have_css(row_selector('file_1.pdf'))
      expect(page).to have_css('.ev-status', text: '0 files selected')
    end

    it 'adds to the files already in the target form when opened and submitted again' do
      ['file 1.pdf', 'file_1.pdf'].each_with_index do |name, i|
        open_be_dialog
        find(row_selector(name)).check
        find('button.ev-submit').click
        expect(page).to have_css("#main_form input[name='selected_files[#{i}][url]']", visible: false)
        expect(page).not_to have_css('#browse-everything', visible: true)
      end

      expect(target_hidden_fields).to include('selected_files[0][file_name]' => 'file 1.pdf',
                                              'selected_files[1][file_name]' => 'file_1.pdf')
    end

    it 'moves keyboard focus into the file list' do
      open_be_dialog
      expect(page).to have_css('#file-list:focus')
    end

    it 'cancels with Escape, giving focus back to the button that opened it' do
      open_be_dialog
      accept_alert('Canceled!') { page.active_element.send_keys(:escape) }
      expect(page).not_to have_css('#browse-everything', visible: true)
      expect(page).to have_css('#browse-btn:focus')
    end

    it 'calls the show callback once the modal markup is complete' do
      expect(page).to have_button('Browse') # wait for the page before running a script in it
      execute_script(<<~JS)
        BrowseEverything.bootstrapModal(document.getElementById('browse-btn')).show(function() {
          window.footersAtShow = document.querySelectorAll('#browse-everything .modal-content .modal-footer').length;
        });
      JS
      open_be_dialog
      expect(evaluate_script('window.footersAtShow')).to eq(1)
    end

    it 'toggles selection by clicking the file name' do
      open_be_dialog

      click_link('file_1.pdf')
      expect(page).to have_css('.ev-status', text: '1 file selected')
      expect(find(row_selector('file_1.pdf'))).to have_checked_field

      click_link('file_1.pdf')
      expect(page).to have_css('.ev-status', text: '0 files selected')
      expect(find(row_selector('file_1.pdf'))).to have_unchecked_field
    end

    it 'loads folder contents on expand, and removes them on collapse' do
      open_be_dialog
      expect(page).not_to have_css(row_selector('dir_1/file_2.txt'))

      click_link('dir_1')
      expect(page).to have_css("#{row_selector('dir_1')}.expanded")
      expect(page).to have_css(row_selector('dir_1/file_2.txt'))
      wait_until_be_loaded

      click_link('dir_3')
      expect(page).to have_css(row_selector('dir_1/dir_3/file_3.m4v'))
      wait_until_be_loaded

      click_link('dir_1') # collapse
      expect(page).to have_css("#{row_selector('dir_1')}.collapsed")
      expect(page).not_to have_css(row_selector('dir_1/file_2.txt'))
      expect(page).not_to have_css(row_selector('dir_1/dir_3/file_3.m4v'))
    end

    it 'selects all files in a folder, including nested folders' do
      open_be_dialog

      find(row_selector('dir_1')).check
      expect(page).to have_css(row_selector('dir_1/dir_3/file_3.m4v'))
      wait_until_be_loaded
      expect(page).to have_css('.ev-status', text: '2 files selected')

      find('button.ev-submit').click

      expect(page).to have_css('#status', text: '2 items selected')
      file_names = target_hidden_fields.select { |name, _| name.end_with?('[file_name]') }.values
      expect(file_names).to contain_exactly('file_2.txt', 'file_3.m4v')
    end
  end

  context 'with Turbo Drive navigation' do
    before do
      visit '/turbo/other'
      click_link('Modal page') # a Turbo Drive navigation
    end

    it_behaves_like 'choosing files'
  end

  context 'with Turbolinks, on a first page load' do
    before { visit '/turbolinks/modal' }

    it_behaves_like 'choosing files'
  end

  context 'with Turbolinks navigation' do
    before do
      visit '/'
      click_link('Enter Test App (Turbolinks)')
    end

    it_behaves_like 'choosing files'
  end

  # Not run by default: see spec_helper.rb
  context 'when installed with npm and bundled with esbuild', :npm_package do
    before { visit '/bundled/modal' }

    it_behaves_like 'choosing files'
  end
end
