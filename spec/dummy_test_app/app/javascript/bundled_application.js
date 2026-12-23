// For the dummy app's bundled pages (app/views/pages/bundled). The browser can't run this file as it is:
// `npm run build` combines it with the packages it imports, and writes the result to app/assets/builds,
// as bundled_application.js and, from the CSS imported here, bundled_application.css.
//
// It's in app/javascript, not app/assets/javascripts with the others, so that Sprockets doesn't serve it
// in place of the built file, which has the same name.
//
// The build isn't automatic, so that only the specs tagged :npm_package need Node. See spec/spec_helper.rb.

import "bootstrap/dist/css/bootstrap.css"
import "browse-everything/browse_everything.css"

import * as bootstrap from "bootstrap"
import "browse-everything"
import "browse-everything/modal"

// Imported scripts run after the page is parsed, so there's no need to wait for an event
const status = document.getElementById("status");
const button = document.getElementById("browse-btn");
// Bootstrap imported this way isn't on window, so give it to browse-everything
const callbacks = button ? BrowseEverything.bootstrapModal(button, { bootstrap }) : BrowseEverything.mount("#browser");
callbacks
  .done((files) => { status.textContent = `${files.length} items selected`; })
  .cancel(() => { window.alert("Canceled!"); });
