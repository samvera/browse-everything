# frozen_string_literal: true

# Turbo (Hotwire) behavior that Turbolinks specs don't cover, in headless Chrome, on the
# dummy app's /turbo pages (app/views/pages/turbo). The basic choose-files flow under
# Turbo is covered in select_files_spec.rb.
describe 'Using browse-everything with Turbo', type: :feature, js: true do
  around do |example|
    original_config = BrowseEverything.config
    BrowseEverything.configure('file_system' => { home: File.expand_path('../fixtures/file_system', __dir__) })
    example.run
  ensure
    BrowseEverything.configure(original_config)
  end

  describe 'pages restored from the Turbo cache' do
    before do
      visit '/turbo/other'
      click_link('Modal page') # a Turbo Drive navigation
    end

    it 'opens the browser after going away and back' do
      open_be_dialog
      accept_alert('Canceled!') { find('button.ev-cancel').click }

      click_link('Other page')
      expect(page).to have_css('#other-page')
      go_back
      expect(page).to have_button('Browse')

      open_be_dialog
      expect(page).to have_css('#browse-everything', visible: true)
    end

    it 'does not restore a modal that was open when the page was left' do
      open_be_dialog

      # The open modal covers the page's links, so navigate with Turbo directly
      execute_script("Turbo.visit('/turbo/other')")
      expect(page).to have_css('#other-page')
      go_back
      expect(page).to have_button('Browse')

      expect(page).not_to have_css('#browse-everything', visible: true)
      expect(page).not_to have_css('.modal-backdrop')
      expect(page).not_to have_css('body.modal-open')
    end
  end

  it 'opens the browser from a button loaded by a Turbo Frame' do
    visit '/turbo/frame'
    # The button shows a moment before turbo:frame-load, when it's set up, and until then clicks do
    # nothing. The frame's inline browser is set up on the same event, so wait for that.
    expect(page).to have_css('turbo-frame#browse_frame #browser table#file-list.treetable')

    open_be_dialog
    expect(page).to have_css('#browse-everything', visible: true)
  end
end
