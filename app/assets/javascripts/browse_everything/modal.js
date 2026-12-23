//= require browse_everything
//
// Shows browse-everything in a Bootstrap 3, 4 or 5 modal, opened by a button.
//
// It needs the core, browse_everything.js, to have run first. With Sprockets, the require above
// includes it, so apps that use the modal load just this file. importmap and JavaScript bundlers
// ignore the require, so there apps import both: "browse-everything", then "browse-everything/modal".
// Apps that only show browse-everything inline load just the core.
//
// Buttons are set up in one of three ways, which all go through setupModalButton:
//   - data attributes: data-toggle="browse-everything" buttons, found when the page loads
//   - our jQuery plugin: $(button).browseEverything(options)
//   - plain JavaScript: BrowseEverything.bootstrapModal(button, options)
//
// A classic script, with the same syntax limits as browse_everything.js.
(() => {
  'use strict';

  const BrowseEverything = window.BrowseEverything;
  if (!BrowseEverything) {
    throw new Error('browse-everything: import "browse-everything" before "browse-everything/modal".');
  }
  const { FileBrowser, onPageLoad } = BrowseEverything.internals;

  // Loading this file twice would set up every page event listener twice.
  if (BrowseEverything.bootstrapModal) { return; }

  // =========================================================================================
  // 1. Bootstrap: the only part that depends on its version
  // =========================================================================================

  // Bootstrap 5: its own JavaScript API
  const bootstrap5Adapter = (bootstrap) => ({
    show: (el) => bootstrap.Modal.getOrCreateInstance(el, { backdrop: 'static' }).show(),
    hide: (el) => bootstrap.Modal.getOrCreateInstance(el).hide(),
    dispose: (el) => {
      const instance = bootstrap.Modal.getInstance(el);
      if (instance) { instance.dispose(); }
    }
  });

  // Bootstrap 3 or 4: their jQuery plugin
  const jQueryAdapter = (jQuery) => ({
    show: (el) => jQuery(el).modal({ backdrop: 'static', show: false }).modal('show'),
    hide: (el) => jQuery(el).modal('hide'),
    dispose: () => {}
  });

  // How to show, hide and dispose of a modal element, with the Bootstrap or jQuery given in the
  // app's options, or else the ones on window. Logs an error and returns null if they can't.
  const findAdapter = (options) => {
    // Given only a jQuery, don't look at window.bootstrap: the app is telling us to use jQuery
    const bootstrap = options.bootstrap || (options.jQuery ? null : window.bootstrap);
    const jQuery = options.jQuery || window.jQuery;

    if (bootstrap && bootstrap.Modal && parseInt(bootstrap.Modal.VERSION, 10) >= 5) {
      return bootstrap5Adapter(bootstrap);
    }
    if (jQuery && jQuery.fn && jQuery.fn.modal) { return jQueryAdapter(jQuery); }

    if (options.jQuery) {
      console.error('browse-everything: the jQuery given in the jQuery option has no .modal(). ' +
        "Load Bootstrap 3 or 4's JavaScript with that same jQuery.");
    } else {
      console.error("browse-everything: opening the file browser needs Bootstrap's modal JavaScript: " +
        'Bootstrap 3 or 4 with jQuery, or Bootstrap 5. If it is loaded but not found, give it in the ' +
        'bootstrap (Bootstrap 5) or jQuery (Bootstrap 3 or 4) option.');
    }
    return null;
  };

  // =========================================================================================
  // 2. The modal: one element, div#browse-everything, shared by all the buttons
  // =========================================================================================

  let current = null; // the FileBrowser in the modal
  let currentAdapter = null; // the adapter it was opened with

  // The modal element, created the first time it's needed. No "fade" class, so it opens without
  // an animation. The file browser is attached to the inner modal-dialog div.
  const build = () => {
    if (!document.getElementById('browse-everything')) {
      document.body.insertAdjacentHTML('beforeend', `
        <div id="browse-everything" class="ev-browser modal" tabindex="-1" role="dialog"
             aria-labelledby="beModalLabel">
          <div class="modal-dialog modal-lg" role="document"></div>
        </div>`);
      // Make Escape do the same as the Cancel button. Bootstrap would only close the modal, without
      // running our cancel callbacks.
      document.getElementById('browse-everything').addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && current) { current.cancel(); }
      });
    }
    return document.getElementById('browse-everything');
  };

  // Makes the file browser's own elements the modal's content, by adding Bootstrap's classes
  const addModalClasses = (dialog) => {
    for (const [selector, modalClass] of [
      ['.ev-root', 'modal-content'],
      ['.ev-header', 'modal-header'],
      ['.ev-body', 'modal-body'],
      ['.ev-footer', 'modal-footer']
    ]) {
      for (const el of dialog.querySelectorAll(selector)) { el.classList.add(modalClass); }
    }
  };

  // Opens fileBrowser in the modal, from button
  const open = async (fileBrowser, button) => {
    const adapter = findAdapter(fileBrowser.opts);
    if (!adapter) { return; }

    const el = build();
    if (current && current !== fileBrowser) { current.detach(); }
    current = fileBrowser;
    currentAdapter = adapter;
    fileBrowser.onClose = () => {
      adapter.hide(el);
      button.focus();
    };
    await fileBrowser.attach(el.querySelector('.modal-dialog'), { focusOnLoad: true });
    if (current === fileBrowser) { adapter.show(el); }
  };

  // Removes the modal before Turbo or Turbolinks caches the page, so an open one isn't
  // restored when the user comes back. It's built again when needed.
  const removeBeforeCache = () => {
    const el = document.getElementById('browse-everything');
    if (current) {
      current.detach();
      currentAdapter.dispose(el);
      current = null;
      currentAdapter = null;
    }
    if (el) { el.remove(); }
    for (const backdrop of document.querySelectorAll('.modal-backdrop')) { backdrop.remove(); }
    document.body.classList.remove('modal-open');
    document.body.style.paddingRight = '';
    document.body.style.overflow = '';
  };

  // =========================================================================================
  // 3. Buttons and public API
  // =========================================================================================

  // The FileBrowser for each button set up. A WeakMap, not a DOM attribute, so a page restored
  // from the Turbo cache (a copy of the original elements) gets set up again.
  const fileBrowserForButton = new WeakMap();

  // Sets up button to open browse-everything when clicked. The options are button's data
  // attributes, with any given in options overriding them.
  //
  // If button is already set up, calling this with no options leaves it as it is, and with
  // options sets it up again: options and callbacks from before are gone.
  //
  // Returns its FileBrowser's callbacks object: .show(fn), .done(fn), .cancel(fn), .fail(fn).
  //
  // This is the public BrowseEverything.bootstrapModal().
  const setupModalButton = (button, options) => {
    const isNew = !fileBrowserForButton.has(button);

    if (isNew || options != null) {
      // dataset has data-route as route, etc., as strings
      const fileBrowser = new FileBrowser(Object.assign({}, button.dataset, options));
      // Added before the app can add its own show callbacks, so they run with the classes in place
      fileBrowser.on('show', () => addModalClasses(fileBrowser.container));
      fileBrowserForButton.set(button, fileBrowser);
    }

    if (isNew) {
      button.addEventListener('click', () => open(fileBrowserForButton.get(button), button));
    }

    return fileBrowserForButton.get(button).callbacks;
  };

  BrowseEverything.bootstrapModal = setupModalButton;

  if (window.jQuery) {
    // A regular function, not an arrow function, as jQuery passes the elements as `this`.
    window.jQuery.fn.browseEverything = function (options) {
      // For an empty selection, callbacks that never run, so chained calls don't throw
      let result = new FileBrowser().callbacks;
      this.each((i, el) => {
        const callbacks = setupModalButton(el, options);
        if (i === 0) { result = callbacks; }
      });
      return result;
    };
  }

  onPageLoad(() => {
    for (const button of document.querySelectorAll('[data-toggle="browse-everything"]')) {
      if (!fileBrowserForButton.has(button)) { setupModalButton(button); }
    }
  });

  for (const name of ['turbo:before-cache', 'turbolinks:before-cache']) {
    document.addEventListener(name, removeBeforeCache);
  }
})();
