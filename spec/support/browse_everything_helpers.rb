# frozen_string_literal: true

# Helpers for feature specs. "be" in the method names is short for browse-everything.
module BrowseEverythingHelpers
  # Wait for the browse-everything browser to finish loading. While it's loading, it
  # ignores clicks (pointer-events: none), so call this before clicking in it.
  def wait_until_be_loaded
    expect(page).not_to have_css('.ev-browser.loading')
  end

  # Open the browse-everything dialog with the page's Browse button, and wait for its
  # file list to load.
  #
  # The dialog first shows a file list, then 50ms later reloads it, which moves the rows
  # (the reloaded list is indented as a tree). A click in between can land where a row used
  # to be and do nothing. So wait for the reloaded list: only it has the treetable class.
  def open_be_dialog
    click_button('Browse')
    expect(page).to have_css('#browse-everything table#file-list.treetable')
    wait_until_be_loaded
  end
end
