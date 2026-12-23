// For the dummy app's Turbo pages (app/views/pages/turbo), loaded with importmap-rails. The names
// imported here are pinned in config/importmap.rb and, for browse-everything, in the gem.

import "@hotwired/turbo-rails"

// These set window.Popper and window.bootstrap, where browse-everything looks for Bootstrap
import "popper"
import "bootstrap"

import "browse-everything"
import "browse-everything/modal"

// The app's own callbacks for the button on the modal page
document.addEventListener("turbo:load", () => {
  const button = document.getElementById("browse-btn");
  if (!button) { return; }

  BrowseEverything.bootstrapModal(button)
    .done((files) => { document.getElementById("status").textContent = `${files.length} items selected`; })
    .cancel(() => { window.alert("Canceled!"); });
});
