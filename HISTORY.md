### Unreleased (2.0.0)

- browse-everything's JavaScript is rewritten in plain JavaScript, without jQuery or the
  jquery.treetable plugin. It works with Bootstrap 3, 4 or 5; Bootstrap 5 needs no jQuery
  (use `BrowseEverything.bootstrapModal(button, options)` in place of
  `$(button).browseEverything(options)`).
  - **Breaking:** The front end JS and CSS is all new, so expect to redo anything in your app that
    customizes or builds on its internals.
    - JS and CSS files to require may have changed.
    - Overridden views may have changed.
    - HTML is now fetched with HTML5 `fetch` instead of jQuery, so `$.ajaxSetup` and jQuery's global
      ajax events don't apply, and a `<script>` in an overridden view doesn't run.
    - Apps that used only the browse-everything API, with no customization, may work without changes,
      other than to the JavaScript files they load, below.
  - **Breaking:** Apps that use the modal must require `browse_everything/modal` instead of
    `browse_everything`.
  - **Breaking:** Bootstrap's JavaScript is no longer loaded for you. Load it before
    `browse_everything/modal`, along with jQuery for Bootstrap 3 or 4.
  - **Breaking:** JS now uses ES2017 syntax.

- Added: browse-everything can be shown inline in the page, in any element, with no modal, jQuery or
  Bootstrap JavaScript. Use `BrowseEverything.mount(container, options)` or the
  `data-browse-everything-inline` attribute. See the README.

- Added: the JavaScript can be loaded with importmap-rails, and with JavaScript bundlers such as esbuild
  or Vite by installing it as an npm package from GitHub. Your app logs a warning when it starts if the
  package and the gem are different versions. See the README.

- Added: CSS rewrite. the CSS supports Bootstrap 5, and apps without Bootstrap. All of browse-everything's CSS is now plain CSS, not Sass, so your app doesn't need Sass to use it. Table widths are handled by CSS now, not Javascript.

- **Breaking:** load the CSS file `browse_everything` in place of
  `browse_everything/browse_everything_bootstrap3` or `browse_everything/browse_everything_bootstrap4`.

- Added: `bootstrap` and `jQuery` options for `BrowseEverything.bootstrapModal` and
  `$(button).browseEverything`, for when browse-everything can't find your app's Bootstrap or
  misidentifies its version.

- **Breaking:** options passed to `$(button).browseEverything(options)` are now merged over the button's
  data attributes. Before, passing any options meant the data attributes were ignored.

- **Breaking:** the markup of the `index` view (`browse_everything/index.html.erb`) changed. The modal
  wrapper (`.modal-dialog` and `.modal-content`) moved into the JavaScript, and the view is now a
  `.ev-root` element holding `.ev-header`, `.ev-body` and `.ev-footer`. If your app overrides this
  view, update your copy.

- Accessibility improvements, in the modal and inline:
  - Files, folders, checkboxes and the provider menu have names that screen readers can read, and
    folders say whether they're open.
  - Screen readers are told when files are loading, when loading finishes or fails, and how many files
    are selected, instead of having the whole file list read out.
  - Choosing a provider leaves keyboard focus in the provider menu. Closing the modal with Escape
    returns focus to the button that opened it.
  - The keyboard, like the mouse, can't be used in the file list while it's loading.
  - **Breaking:** the markup of the `index`, `_files` and `_providers` views changed. If your app
    overrides them, update your copies. The provider menu's id is no longer `provider-select`, but
    different each time: find it by its label, "Source:", or its class, `ev-select`.

- Closing the modal with Escape now runs the `cancel` callbacks, as the Cancel button does.

- Fix: if you choose another provider while one is still loading, the first one's files no longer
  replace the second's when they arrive.

- Drop support for Rails older than 7.2.0.

- Turbo (Hotwire) support:
  - `data-toggle="browse-everything"` buttons are set up after Turbo Drive visits and in content
    loaded by Turbo Frames, not just on the first page load.
  - `$.fn.browseEverything` is defined as soon as the script loads, rather than on jQuery DOM
    ready, so it can be called from a `turbo:load` handler on a first page load.
  - Opening browse-everything works on a page restored from the Turbo or Turbolinks cache.
  - An open browse-everything modal is removed before Turbo or Turbolinks caches the page, so it
    isn't restored when the user comes back.

- Calling `.browseEverything()` more than once for the same element now cleanly replaces first
  init with second, instead of installing double click handlers.

- Fix: selecting files more than once before submitting the `target` form now keeps all of them, not
  just the last selection.

- Fix: the engine's asset precompile declarations could be lost depending on gem load order
  (sprockets-rails resets the precompile list when it loads), making the OAuth callback page
  raise `Sprockets::Rails::Helper::AssetNotPrecompiledError`. They are now set in an initializer.

### 0.10.5 (2016-09-23)
  Fix naming conflict that broke the `context` option in 0.10.4.

### 0.10.4 (2016-08-05)
  Don't wait for auto-toggle if the explicit browseEverything() call is seen first.

### 0.10.3 (2016-07-12)
  Support turbolinks 5 and previous versions
  Optionally adding state to url so box and dropbox will work

### 0.10.2 (2016-05-31)
  Pin google-api-client to 0.8.x

### 0.10.1 (2016-05-31)
  Fix dropbox integration
  Change badge URLs to reflect promotion out of labs
  Fix String.prototype.replace() global flag deprecation warning

### 0.10.0 (2016-04-04)
  Add browse_everything:install generator, delegating to the assets and config generators, to install the dependencies into the application
  Extract browse_everything css into a separate file that can be included without also including bootstrap and font-awesome
  Drop Ruby 1.9 support
  Use bootstrap-sprockets instead
  Disable bundler caching between test runs
  Update to engine_cart v0.8.0
  Add Coveralls support
  Allow ERB in YAML config

### 0.9.1 (2015-10-22)
- Properly scope "Select All" checkbox triggers (Bug: @awead / Fix: @awead)

### 0.9.0 (2015-10-21)
- Add Select All and Recursive Select capabilities
- Speed up Box API calls
- Add Jasmine tests

### 0.8.4 (2015-10-01)
- Bug fixes for Box provider
- Text fixture fixes for Dropbox provider

### 0.8.3 (2015-09-30)
- Improve compatibility with Rails 4.2.x
- Minor bug fixes

### 0.8.2 (2015-04-15)
- Add support for latest 4.1 and 4.2 Rails versions
- Add support for %20 encoded URLs
- Use Dropbox name consistently

### 0.8.1 (2015-03-03)
- Use numeric size from Dropbox instead of string value

### 0.8.0 (2015-02-27)
- Add `max_upload_file_size` option to configuration
- Disable selection of files that are larger than `max_upload_file_size`

### 0.7.1 (2014-12-23)
- Rails 4.2 support

### 0.7.0 (2014-12-10)
- Add BrowseEverything::Retriever
- Accessibility improvements
- Bug fixes

### 0.6.3 (2014-08-06)
- Treat FontAwesome version issues independently of Bootstrap version issues

### 0.6.2 (2014-08-06)
- Fix Bootstrap/FontAwesome cross-version styling issues

### 0.6.1 (2014-07-31)
- Fix auto-refresh after authorizing cloud provider

### 0.6.0 (2014-07-31)
- Move provider list from left column to dropdown in header

### 0.5.2 (2014-07-30)
- Allow MIME type filtering to work on Rack < 1.5.0

### 0.5.1 (2014-07-30)
- Fix for busted responsive layouts when using Bootstrap 2.x

### 0.5.0 (2014-07-29)
- New, prettier tree-oriented UI
- Added app-specific `context` parameter
- Added `accept` parameter to allow filtering of results based on MIME type
- Added `show()` callback

### 0.4.5 (2014-06-20)
- Fix for filenames with special entities in them

### 0.4.4 (2014-06-19)
- Add browse-everything assets to asset precompile

### 0.4.3 (2014-05-07)
- More robust Turbolinks/non-Turbolinks initialization support

### 0.4.2 (2014-04-25)
- Fixed TurboLinks-related initialization bugs
- Added TurboLinks testing options to internal test app

### 0.4.1 (2014-04-03)
- Bug fixes
- TurboLinks compatibility

### 0.4.0 (2014-04-01)
- Added configuration generator
- Improved documentation

### 0.3.0 (2014-03-24)
- Additional response parameters
- Refresh token fixes for Box, SkyDrive, and Google Drive

### 0.2.0 (2013-12-03)
- Bootstrap 2/3 cross-compatibility

### 0.1.0 (2013-09-24)
- Initial release
