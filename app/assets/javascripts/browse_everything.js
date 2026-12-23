//= require browse_everything/tree
//
// browse-everything's front end, in plain JavaScript: no jQuery, no plugins.
//
// A classic script, not an ES module, so Sprockets can serve it. It sets one global,
// window.BrowseEverything. The file tree is in browse_everything/tree.js, which Sprockets
// includes before this file (the require above).
//
// Sections, in order:
//   1. Helpers
//   2. FileBrowser: one browse-everything instance, shown in a container element
//   3. Modal: shows a FileBrowser in a Bootstrap 3, 4 or 5 modal
//   4. Setup and Public API: data-toggle buttons, $(el).browseEverything(), inline containers,
//      window.BrowseEverything
//   5. Page events: setup, Turbo/Turbolinks, ev.refresh
//
// Syntax is limited to ES2017 (classes, arrow functions, async/await), which asset pipeline
// minifiers have handled for years: Terser, and Uglifier with harmony: true. Not ES2020's
// ?. and ?? (Terser 4 and Uglifier can't parse them), nor class fields or #private names.
(() => {
  'use strict';

  // tree.js has already created window.BrowseEverything, with Tree in it.
  const BrowseEverything = window.BrowseEverything;
  const { Tree } = BrowseEverything;

  // Loading this file twice would set up every page event listener twice.
  if (BrowseEverything.mount) { return; }

  // =========================================================================================
  // 1. Helpers
  // =========================================================================================

  // Flattens value, which may be nested objects and arrays, into a list of [name, value]
  // pairs of strings, using Rails' bracket naming for nested params, so Rails reads them back
  // as the same structure. Every name starts with namePrefix.
  //
  // Used for the `target` option: the app's own form, which browse-everything adds the
  // selected files to. addToTargetForm adds a hidden <input> to that form for each pair, so
  // when the user later submits the app's form, its controller gets params[:selected_files].
  // For example:
  //
  //   railsParamPairs('selected_files[0]', { url: 'u1', auth_header: { Authorization: 'x' } })
  //   // => [['selected_files[0][url]', 'u1'],
  //   //     ['selected_files[0][auth_header][Authorization]', 'x']]
  //
  //   railsParamPairs('tags', ['a', 'b'])
  //   // => [['tags[]', 'a'], ['tags[]', 'b']]     (Rails reads: tags == ['a', 'b'])
  //
  // It's a list of pairs, not an object, because a field name can repeat, as tags[] does.
  //
  // It calls itself for each nested level, adding to the name each time, and pushes a
  // pair onto `pairs` (the list being built up) when it reaches a plain value.
  const railsParamPairs = (namePrefix, value, pairs = []) => {
    if (Array.isArray(value)) {
      value.forEach((item, i) => {
        // An object in an array gets its index, [0]; a plain value gets just [], as above.
        const isObject = item !== null && typeof item === 'object';
        railsParamPairs(`${namePrefix}[${isObject ? i : ''}]`, item, pairs);
      });
    } else if (value !== null && typeof value === 'object') {
      for (const [key, v] of Object.entries(value)) { railsParamPairs(`${namePrefix}[${key}]`, v, pairs); }
    } else {
      pairs.push([namePrefix, value == null ? '' : String(value)]); // null or undefined -> ''
    }
    return pairs;
  };

  // url with params added to its query string, leaving out unset (null or undefined) ones.
  // Returns a full URL; a relative url is resolved against the current page's. For example,
  // on a page at http://example.com/works/new:
  //
  //   withQuery('/browse/browse/file_system', { accept: 'image/*', context: undefined })
  //   // => 'http://example.com/browse/browse/file_system?accept=image%2F*'
  const withQuery = (url, params) => {
    const result = new URL(url, window.location.href);
    for (const [key, value] of Object.entries(params)) {
      if (value != null) { result.searchParams.set(key, value); }
    }
    return result.toString();
  };

  // A failed request. status, error and responseText are what jQuery passed to its fail
  // callbacks; status is 'error', or 'parsererror' for a response that isn't valid JSON.
  class RequestError extends Error {
    constructor(status, error, responseText) {
      super(String(error));
      this.status = status;
      this.error = error;
      this.responseText = responseText;
    }
  }

  // Makes a request the way jQuery.ajax did. As an XHR, so Rails renders without a layout,
  // and with the page's CSRF token. Returns the response text, or throws a RequestError.
  const request = async (url, { method = 'GET', body, accept } = {}) => {
    const headers = { 'X-Requested-With': 'XMLHttpRequest' };
    const csrfMeta = document.querySelector('meta[name="csrf-token"]');
    if (csrfMeta) { headers['X-CSRF-Token'] = csrfMeta.content; }
    if (accept) { headers.Accept = accept; }
    if (body) { headers['Content-Type'] = 'application/x-www-form-urlencoded; charset=UTF-8'; }

    let response;
    try {
      response = await fetch(url, { method, headers, body, credentials: 'same-origin' });
    } catch (networkError) {
      throw new RequestError('error', networkError.message, '');
    }
    const text = await response.text();
    if (!response.ok) {
      throw new RequestError('error', response.statusText, text);
    }
    return text;
  };

  /**
   * Finds the element an app gave us, for the `target` option (a form) or mount()'s container.
   *
   * @param {string|Element|jQuery} value - A selector, an Element already, or a jQuery object.
   *   If a selector or jQuery object has more than one element, the first is used.
   *
   * @returns {Element|null|undefined} null or undefined if value is empty or matches nothing.
   */
  const findElement = (value) => {
    if (!value) { return null; }
    if (typeof value === 'string') { return document.querySelector(value); }
    return value.jquery ? value[0] : value;
  };

  // Takes a string with HTML source for a table, parses it and returns just the body
  // <tr> rows from inside, as DOM elements.  Used when a folder is expanded: the server
  // sends the folder's contents as a table, and its rows are added to the table already
  // on the page, under the folder's row.
  const rowElementsFromTableHtml = (html) => {
    const template = document.createElement('template');
    template.innerHTML = html;
    return [...template.content.querySelectorAll('tbody tr')];
  };

  // =========================================================================================
  // 2. FileBrowser
  //
  // One browse-everything instance: its options, callbacks and selected files. attach()
  // loads the file browser's HTML from the server into a container element, and handles the
  // user's clicks in it.
  // =========================================================================================

  const attachedFileBrowsers = new Set();

  class FileBrowser {
    constructor(options = {}) {
      // A copy, so later changes to the caller's options object don't affect this file browser
      this.opts = Object.assign({}, options);
      // The functions added with on(name, fn), for each callback name
      this.callbackLists = { show: [], done: [], cancel: [], fail: [] };
      // What the app gets back to add callbacks: .show(fn), .done(fn), .cancel(fn) and
      // .fail(fn), each returning the object, so calls can be chained
      this.callbacks = {};
      for (const name of Object.keys(this.callbackLists)) {
        this.callbacks[name] = (fn) => { this.on(name, fn); return this.callbacks; };
      }
      this.selected = new Set(); // the selected files' data-ev-location values, in selection order
      this.container = null;
      this.tree = null;
      this.requestsRunning = 0; // see setLoadingIndicator
      this.onClose = null; // set by the modal: called after the user submits or cancels
      this.handleClick = this.handleClick.bind(this);
      this.handleChange = this.handleChange.bind(this);
    }

    // Adds a callback: 'show', 'done', 'cancel' or 'fail'.
    on(name, fn) {
      this.callbackLists[name].push(fn);
      return this;
    }

    // Calls the callbacks added with on(name), with args
    runCallbacks(name, ...args) {
      for (const fn of this.callbackLists[name].slice()) { fn(...args); }
    }

    // Shows the file browser in container. With focusOnLoad, keyboard focus moves into the file
    // list each time it loads: right for a modal, but inline it would take focus from the page.
    async attach(container, { focusOnLoad } = {}) {
      this.detach();
      this.container = container;
      this.focusOnLoad = focusOnLoad;
      // A page restored from the Turbo cache has a dead copy of an earlier file browser. Remove
      // it, but leave anything else, such as a loading message from the app, until ours loads.
      for (const el of container.querySelectorAll('.ev-root')) { el.remove(); }
      container.addEventListener('click', this.handleClick);
      container.addEventListener('change', this.handleChange);
      attachedFileBrowsers.add(this);

      // Get the framing UI for the file browser, wait for it
      const html = await request(this.opts.route);
      if (this.container !== container) { return; } // detached meanwhile
      container.innerHTML = html;
      this.runCallbacks('show');

      // Call refresh to get the actual contents of the file browser for
      // selected provider, happens async with loading message.
      this.refresh();
    }

    detach() {
      if (!this.container) { return; }
      this.container.removeEventListener('click', this.handleClick);
      this.container.removeEventListener('change', this.handleChange);
      document.body.style.cursor = ''; // in case we were loading
      attachedFileBrowsers.delete(this);
      this.container.innerHTML = '';
      this.selected.clear();
      this.container = null;
      this.tree = null;
    }

    find(selector) {
      return this.container && this.container.querySelector(selector);
    }

    // The element matching selector that event happened in, if it's inside our container
    eventTarget(event, selector) {
      const el = event.target.closest(selector);
      return el && this.container.contains(el) ? el : null;
    }

    handleClick(event) {
      let el;
      if ((el = this.eventTarget(event, 'button.ev-cancel'))) {
        event.preventDefault();
        this.cancel();
      } else if ((el = this.eventTarget(event, 'button.ev-submit'))) {
        event.preventDefault();
        this.submit(el);
      } else if ((el = this.eventTarget(event, '.ev-container a.ev-link'))) {
        // a folder's name: expand or collapse it
        event.preventDefault();
        if (this.tree) { this.tree.toggleBranch(this.tree.nodeForRow(el.closest('tr'))); }
      } else if ((el = this.eventTarget(event, '.ev-file a'))) {
        // a file's name: select or unselect it
        event.preventDefault();
        this.toggleFileSelect(el.closest('[data-ev-location]'));
      } else if ((el = this.eventTarget(event, '.ev-auth'))) {
        // Opens the provider's login page in a popup. When the user has authorized us, the
        // popup's page (browse_everything/auth.html.erb) fires ev.refresh on this page and
        // closes itself, and the file list refreshes.
        event.preventDefault();
        window.open(el.getAttribute('href'));
      }
    }

    // Called for any form input change -- the ones we care about and act on are
    // to theprovider select, or checkbox on folder or file.
    handleChange(event) {
      let el;
      if ((el = this.eventTarget(event, '.ev-providers select'))) {
        this.refresh();
      } else if ((el = this.eventTarget(event, 'input.ev-select-all'))) {
        const node = this.tree && this.tree.nodeForRow(el.closest('tr'));
        if (!node) { return; }
        if (this.tree.isExpanded(node)) {
          this.selectDescendants(node, el.checked);
        } else {
          this.tree.expand(node); // loadFolder selects the loaded files, as the box is checked
        }
      } else if ((el = this.eventTarget(event, 'input.ev-select-file'))) {
        this.toggleFileSelect(el.closest('tr'));
      }
    }

    // Loads or reloads the file list for the provider chosen in the provider <select>
    async refresh() {
      const select = this.find('.ev-providers select');
      if (!select) { return; }

      this.setLoadingIndicator(true);
      try {
        const html = await request(withQuery(select.value, { accept: this.opts.accept, context: this.opts.context }));
        const files = this.find('.ev-files');
        if (!files) { return; }
        // If focus is in the content being replaced, as on a provider's Connect link the user just
        // used, it would be lost, so move it into the new content.
        const takeFocus = this.focusOnLoad || files.contains(document.activeElement);
        files.innerHTML = html;
        this.indicateSelected();
        this.setupTable();
        const focusEl = this.find('#provider_auth, #file-list tr'); // Connect link, or first row
        if (takeFocus && focusEl) { focusEl.focus(); }
      } catch (error) {
        if (!(error instanceof RequestError)) { throw error; }
        const files = this.find('.ev-files');
        if (!files) { return; }
        if (error.responseText.includes('Refresh token has expired')) {
          files.textContent = 'Your session has expired. Please clear your cookies.';
        } else {
          files.innerHTML = error.responseText;
        }
      } finally {
        this.setLoadingIndicator(false);
      }
    }

    setupTable() {
      const table = this.find('table#file-list');
      this.tree = null;
      if (!table) { return; }
      this.tree = new Tree(table, (node) => this.loadFolder(node));
      this.sizeColumns();
    }

    // Loads a folder's contents, when the tree expands it
    async loadFolder(node) {
      const tree = this.tree;
      this.setLoadingIndicator(true);
      try {
        const html = await request(withQuery(node.id, { parent: node.id, accept: this.opts.accept, context: this.opts.context }));
        if (this.tree !== tree || !tree.node(node.id)) { return; } // list reloaded meanwhile
        tree.addChildren(node, rowElementsFromTableHtml(html));
        this.sizeColumns();
        this.indicateSelected();
        // A folder expanded by checking its "select all": select what was just loaded
        const selectAllBox = node.row.querySelector('input.ev-select-all');
        if (selectAllBox && selectAllBox.checked) { this.selectDescendants(node, true); }
      } catch (error) {
        if (!(error instanceof RequestError)) { throw error; }
        // otherwise the folder stays empty, as before
      } finally {
        this.setLoadingIndicator(false);
      }
    }

    // ----- Selecting files -----

    setFileSelected(row, selected) {
      const location = row.getAttribute('data-ev-location');
      if (selected) {
        this.selected.add(location);
      } else {
        this.selected.delete(location);
      }
      row.classList.toggle('ev-selected', selected);
      const box = row.querySelector('.ev-select-file');
      if (box) { box.checked = selected; }
    }

    toggleFileSelect(row) {
      if (!row) { return; }
      this.setFileSelected(row, !row.classList.contains('ev-selected'));
      this.updateFileCount();
    }

    isSelected(row) {
      return this.selected.has(row.getAttribute('data-ev-location'));
    }

    // Marks the rows of selected files, after the list is (re)loaded
    indicateSelected() {
      if (!this.container) { return; }
      for (const row of this.container.querySelectorAll('[data-ev-location]')) {
        if (this.isSelected(row)) { this.setFileSelected(row, true); }
      }
    }

    updateFileCount() {
      const count = this.selected.size;
      const status = this.find('.ev-status');
      if (status) { status.textContent = `${count} ${count === 1 ? 'file' : 'files'} selected`; }
    }

    clearSelection() {
      if (!this.container) { return; } // detached, which cleared it
      this.selected.clear();
      for (const row of this.container.querySelectorAll('[data-ev-location]')) {
        this.setFileSelected(row, false);
        this.checkSelectAll(row, false);
      }
      this.updateFileCount();
    }

    checkSelectAll(row, checked) {
      const box = row.querySelector('input.ev-select-all');
      if (box) { box.checked = checked; }
    }

    // A folder's "select all" changed: select or unselect everything loaded inside it, and
    // check and expand its collapsed subfolders when selecting (which selects their files
    // once they load).
    selectDescendants(node, checked) {
      for (const child of this.tree.descendants(node)) {
        if (this.tree.isBranch(child)) {
          this.checkSelectAll(child.row, checked);
          if (checked) { this.tree.expand(child); }
        } else {
          this.setFileSelected(child.row, checked);
        }
      }
      this.updateFileCount();
    }

    // ----- Submitting and cancelling -----

    cancel() {
      this.clearSelection();
      this.runCallbacks('cancel');
      if (this.onClose) { this.onClose(); }
    }

    // Asks the server to resolve the selected files to URLs, then calls the done callbacks
    // with them, and adds them to the target form as hidden fields. If that fails, an inline
    // file browser keeps the selection, so the user can try again. All this happens even if the
    // file browser was detached meanwhile, as the server has already handled the submit.
    async submit(button) {
      const form = button.closest('form');
      const contextInput = form.querySelector('input[name="context"]');
      if (contextInput) { contextInput.value = this.opts.context == null ? '' : this.opts.context; }

      const body = new URLSearchParams(new FormData(form));
      for (const location of this.selected) { body.append('selected_files[]', location); }

      this.setLoadingIndicator(true);
      try {
        const text = await request(form.getAttribute('data-resolver'), {
          method: 'POST',
          body: body.toString(),
          accept: 'application/json, text/javascript, */*; q=0.01'
        });
        let data;
        try {
          data = JSON.parse(text);
        } catch (e) {
          throw new RequestError('parsererror', e, text);
        }
        this.addToTargetForm(data);
        this.clearSelection();
        this.runCallbacks('done', data);
      } catch (error) {
        if (!(error instanceof RequestError)) { throw error; }
        this.runCallbacks('fail', error.status, error.error, error.responseText);
      } finally {
        this.setLoadingIndicator(false);
        if (this.onClose) { this.onClose(); }
      }
    }

    // Adds the selected files (data, from the server), as hidden fields, to the form given as
    // the target option, if any.
    //
    // Files already in the form, from submitting before, are kept: the new ones get numbers not
    // used yet. (With the same numbers, Rails would keep only the later ones.)
    addToTargetForm(data) {
      const form = findElement(this.opts.target);
      if (!form) { return; }

      let index = 0;
      for (const file of data) {
        while (form.querySelector(`[name^="selected_files[${index}]"]`)) { index += 1; } // already used
        // e.g. [['selected_files[0][url]', 'https://...'], ['selected_files[0][file_name]', 'a.pdf'], ...]
        for (const [name, value] of railsParamPairs(`selected_files[${index}]`, file)) {
          const input = document.createElement('input');
          input.type = 'hidden';
          input.name = name;
          input.value = value;
          form.append(input);
        }
      }
    }

    // ----- Display -----

    // Shows or hides the loading indicator. While loading, the CSS ignores clicks in the file browser.
    // Call with true when a request starts, and false when it finishes. Requests can overlap, as
    // when a folder's "select all" loads its subfolders, so it shows until all have finished.
    setLoadingIndicator(waiting) {
      this.requestsRunning += waiting ? 1 : -1;
      const container = this.container;
      if (!container) { return; }
      const loading = this.requestsRunning > 0;
      document.body.style.cursor = loading ? 'wait' : '';
      for (const el of container.querySelectorAll('.loading-progress')) { el.classList.toggle('hidden', !loading); }
      for (const el of container.querySelectorAll('.ev-browser')) { el.classList.toggle('loading', loading); }
      for (const button of container.querySelectorAll('.ev-submit')) { button.disabled = loading; }
    }

    // Fits the table, and its name column, to the width of the file browser
    sizeColumns() {
      const table = this.find('table#file-list');
      const files = this.find('.ev-files');
      // clientWidth is 0 if we're hidden, e.g. inline in an inactive tab
      if (!table || !files || files.clientWidth === 0) { return; }
      const style = window.getComputedStyle(files);
      const width = files.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      table.style.width = `${width}px`;
      for (const cell of table.querySelectorAll('.ev-file, .ev-container')) {
        cell.style.width = `${width * 0.4}px`;
        cell.style.maxWidth = `${width * 0.4}px`;
      }
    }
  }

  // =========================================================================================
  // 3. Modal
  //
  // Shows a FileBrowser in a Bootstrap modal, div#browse-everything, using whichever Bootstrap
  // the page has loaded:
  //   - Bootstrap 5: its own JavaScript API. No jQuery needed.
  //   - Bootstrap 3 or 4: their jQuery plugin, $(el).modal().
  // bootstrapModal() is the only Bootstrap-specific part.
  // =========================================================================================

  const Modal = (() => {
    let current = null; // the FileBrowser in the modal

    // How to show, hide and dispose of a modal element with the Bootstrap the page has
    // loaded, or null if it has none.
    const bootstrapModal = () => {
      const { bootstrap, jQuery } = window;
      if (bootstrap && bootstrap.Modal && parseInt(bootstrap.Modal.VERSION, 10) >= 5) {
        return {
          show: (el) => bootstrap.Modal.getOrCreateInstance(el, { backdrop: 'static' }).show(),
          hide: (el) => bootstrap.Modal.getOrCreateInstance(el).hide(),
          dispose: (el) => {
            const instance = bootstrap.Modal.getInstance(el);
            if (instance) { instance.dispose(); }
          }
        };
      }
      if (jQuery && jQuery.fn && jQuery.fn.modal) { // Bootstrap 3 or 4
        return {
          show: (el) => jQuery(el).modal({ backdrop: 'static', show: false }).modal('show'),
          hide: (el) => jQuery(el).modal('hide'),
          dispose: () => {}
        };
      }
      return null;
    };

    // The modal element, div#browse-everything, created the first time it's needed. No
    // "fade" class, so it opens without an animation. The file browser is attached to the inner
    // modal-dialog div.
    const build = () => {
      if (!document.getElementById('browse-everything')) {
        document.body.insertAdjacentHTML('beforeend', `
          <div id="browse-everything" class="ev-browser modal" tabindex="-1" role="dialog"
               aria-live="polite" aria-labelledby="beModalLabel">
            <div class="modal-dialog modal-lg" role="document"></div>
          </div>`);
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
      const modal = bootstrapModal();
      if (!modal) {
        console.error("browse-everything: opening the file browser needs Bootstrap's modal JavaScript " +
          '(Bootstrap 3 or 4 with jQuery, or Bootstrap 5) loaded on the page before browse_everything.');
        return;
      }
      const el = build();
      if (current && current !== fileBrowser) { current.detach(); }
      current = fileBrowser;
      fileBrowser.onClose = () => {
        modal.hide(el);
        button.focus();
      };
      await fileBrowser.attach(el.querySelector('.modal-dialog'), { focusOnLoad: true });
      if (current === fileBrowser) { modal.show(el); }
    };

    // Removes the modal before Turbo or Turbolinks caches the page, so an open one isn't
    // restored when the user comes back. It's built again when needed.
    const removeBeforeCache = () => {
      if (current) {
        current.detach();
        current = null;
      }
      const el = document.getElementById('browse-everything');
      if (el) {
        const modal = bootstrapModal();
        if (modal) { modal.dispose(el); }
        el.remove();
      }
      for (const backdrop of document.querySelectorAll('.modal-backdrop')) { backdrop.remove(); }
      document.body.classList.remove('modal-open');
      document.body.style.paddingRight = '';
      document.body.style.overflow = '';
    };

    return { open, addModalClasses, removeBeforeCache };
  })();

  // =========================================================================================
  // 4. Setup and Public API
  //
  // Buttons that open browse-everything in the modal, set up in one of three ways:
  //   - data attributes: data-toggle="browse-everything" buttons, found by
  //     setupPage in section 5
  //   - our jQuery plugin: $(button).browseEverything(options)
  //   - plain JavaScript: window.BrowseEverything.bootstrapModal(button, options)
  // The plugin and bootstrapModal return an object for adding callbacks: .show(fn),
  // .done(fn), .cancel(fn), .fail(fn). All three go through setupModalButton.
  //
  // Containers that show browse-everything inline in the page, with no modal and no
  // Bootstrap JavaScript, set up in one of two ways:
  //   - data attributes: data-browse-everything-inline elements, found by setupPage in section 5
  //   - plain JavaScript: window.BrowseEverything.mount(container, options)
  //
  // Also window.BrowseEverything.refresh().
  // =========================================================================================

  // The FileBrowser for each element set up: a button that opens it in the modal, or a container
  // it's mounted in. A WeakMap, not a DOM attribute, so a page restored from the Turbo cache (a
  // copy of the original elements) gets set up again, and private to this code.
  const fileBrowserFor = new WeakMap();

  // Sets up el to open browse-everything when clicked. With options, (re)initializes it.
  // With no options and no earlier setup, reads them from el's data attributes. Returns
  // its FileBrowser's callbacks object, for adding callbacks.
  //
  // Used by our various methods of public API for making a browse-everything button.
  const setupModalButton = (el, options) => {
    const isNew = !fileBrowserFor.has(el);
    if (isNew && options == null) { options = el.dataset; } // data-route -> route, etc., as strings

    if (options != null) {
      const fileBrowser = new FileBrowser(options);
      // Added before the app can add its own show callbacks, so they run with the classes in place
      fileBrowser.on('show', () => Modal.addModalClasses(fileBrowser.container));
      fileBrowserFor.set(el, fileBrowser);
    }

    if (isNew) {
      el.addEventListener('click', () => Modal.open(fileBrowserFor.get(el), el));
    }

    return fileBrowserFor.get(el).callbacks;
  };

  // Shows browse-everything in container: an Element, a selector or a jQuery object.
  //
  // - without options: reads them from container's data attributes. If it's
  //   already mounted there, leaves it as it is.
  // - with options: uses only those options, even if empty ({}), and ignores
  //   container's data attributes. If it's already mounted there, replaces it, and callbacks
  //   added to the old one are gone.
  //
  // Returns an object for adding callbacks, like setupModalButton, which also has unmount().
  //
  // This is the public BrowseEverything.mount().
  const mount = (container, options) => {
    const el = findElement(container);
    if (!el) { throw new Error(`browse-everything: mount() found no container element for: ${container}`); }

    const existing = fileBrowserFor.get(el);
    if (existing && existing.container) {
      if (options == null) { return existing.callbacks; }
      existing.detach();
    }

    const fileBrowser = new FileBrowser(options == null ? el.dataset : options);
    fileBrowser.callbacks.unmount = () => { fileBrowser.detach(); };
    fileBrowserFor.set(el, fileBrowser);

    if (el.closest('form')) {
      // The file browser has its own forms, and browsers drop a form nested in another
      console.error("browse-everything: can't be shown inline inside a <form>. Put the container " +
        'outside it, and use the target option to add the selected files to the form.', el);
      return fileBrowser.callbacks;
    }

    fileBrowser.attach(el).catch((error) => {
      if (!(error instanceof RequestError)) { throw error; }
      if (!fileBrowser.container) { return; } // detached meanwhile
      fileBrowser.detach();
      fileBrowser.runCallbacks('fail', error.status, error.error, error.responseText);
    });
    return fileBrowser.callbacks;
  };

  const refreshAll = () => {
    for (const fileBrowser of attachedFileBrowsers) { fileBrowser.refresh(); }
  };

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

  Object.assign(BrowseEverything, {
    mount: mount,
    // Like $(el).browseEverything(options), for apps without jQuery
    bootstrapModal: setupModalButton,
    refresh: refreshAll
  });

  // =========================================================================================
  // 5. Page events
  // =========================================================================================

  // Set up data-toggle buttons and inline containers whenever new content may contain them.
  // Ones already set up are skipped, so running this more than once for the same page (as on a
  // first page load under Turbo or Turbolinks) is harmless.
  //
  // - DOM ready: a first page load, the only event on a page without Turbo or Turbolinks
  // - turbo:load (Turbo, from Hotwire): a first page load, each Turbo Drive visit, and each
  //   restore from Turbo's cache
  // - turbo:frame-load (Turbo): content loaded into a Turbo Frame, which fires no turbo:load
  // - turbolinks:load (Turbolinks 5): a first page load, each visit, and each cache restore
  // - page:change (Turbolinks Classic, before version 5): the same, for that older version
  const setupPage = () => {
    // Inline file browsers from a page Turbo or Turbolinks has since replaced
    for (const fileBrowser of attachedFileBrowsers) {
      if (!fileBrowser.container.isConnected) { fileBrowser.detach(); }
    }
    for (const el of document.querySelectorAll('[data-toggle="browse-everything"]')) {
      if (!fileBrowserFor.has(el)) { setupModalButton(el); }
    }
    for (const el of document.querySelectorAll('[data-browse-everything-inline]')) {
      if (!fileBrowserFor.has(el)) { mount(el); }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupPage);
  } else {
    setupPage();
  }
  for (const name of ['turbo:load', 'turbo:frame-load', 'turbolinks:load', 'page:change']) {
    document.addEventListener(name, setupPage);
  }

  for (const name of ['turbo:before-cache', 'turbolinks:before-cache']) {
    document.addEventListener(name, Modal.removeBeforeCache);
  }

  window.addEventListener('resize', () => {
    for (const fileBrowser of attachedFileBrowsers) { fileBrowser.sizeColumns(); }
  });

  // The ev.refresh event on document reloads the file list. The OAuth popup fires it when
  // the user has authorized a provider, and apps can fire it too.
  document.addEventListener('ev.refresh', refreshAll);
  // jQuery's $(document).trigger('ev.refresh') reaches only jQuery handlers, so listen there
  // too. A native event reaches both; event.originalEvent is set then, so skip it here.
  if (window.jQuery) {
    window.jQuery(document).on('ev.refresh', (event) => {
      if (!event.originalEvent) { refreshAll(); }
    });
  }
})();
