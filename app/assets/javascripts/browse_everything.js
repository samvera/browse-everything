// browse-everything's front end, in plain JavaScript: no jQuery, no plugins.
//
// It sets one global, window.BrowseEverything. It's a classic script, with no import or export, so
// that this one file works everywhere: Sprockets can add it to a bundle, where import or export
// would be a syntax error that stops the app's whole bundle, and importmap and JavaScript bundlers
// can import it, which runs it.
//
// This is the core, enough to show browse-everything inline in a page. Showing it in a Bootstrap
// modal is in browse_everything/modal.js. With Sprockets, apps that use the modal load that file
// instead of this one (it includes this one). With importmap or a bundler, they import both.
//
// Sections, in order:
//   1. Helpers
//   2. Tree: the expandable file list
//   3. FileBrowser: one browse-everything instance, shown in a container element
//   4. Public API: window.BrowseEverything, and inline containers
//   5. Page events: setup, Turbo/Turbolinks, ev.refresh
//
// Syntax is limited to ES2017 (classes, arrow functions, async/await), which asset pipeline
// minifiers have handled for years: Terser, and Uglifier with harmony: true. Not ES2020's
// ?. and ?? (Terser 4 and Uglifier can't parse them), nor class fields or #private names.
(() => {
  'use strict';

  // Loading this file twice would set up every page event listener twice. That happens with
  // importmap on Sprockets, where modal.js includes a copy of this file and apps import both.
  if (window.BrowseEverything) { return; }

  const BrowseEverything = window.BrowseEverything = {};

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
  // 2. Tree
  //
  // Turns the file list <table> into an expandable tree. It replaces the parts of the
  // jquery.treetable plugin browse-everything used, and produces the same markup and
  // classes, which the CSS styles:
  //   - table.treetable
  //   - each row: tr.branch (a folder) or tr.leaf (a file); and tr.expanded or tr.collapsed
  //   - in each row: --ev-depth, a CSS custom property, how many folders deep it is
  //   - in each row's first cell, a span.indenter, holding an <a> expander for folders
  //
  // It builds the tree from these row attributes, which the server renders:
  //   data-tt-id         the row's id (its contents URL)
  //   data-tt-parent-id  its parent row's id; empty for top-level rows
  //   data-tt-branch     "true" for folders
  //
  // A folder's rows are loaded from the server when it's expanded (by the onExpand
  // function given to the Tree), and removed again when it's collapsed.
  // =========================================================================================

  class Tree {
    constructor(table, onExpand) {
      this.table = table;
      this.onExpand = onExpand;
      this.nodes = new Map(); // id -> node

      table.classList.add('treetable');
      this.addRows(table.querySelectorAll('tbody tr'));

      table.addEventListener('click', (event) => {
        const expander = event.target.closest('span.indenter > a');
        if (!expander) { return; }
        event.preventDefault();
        this.toggleBranch(this.nodeForRow(expander.closest('tr')));
      });
    }

    node(id) {
      return this.nodes.get(id);
    }

    nodeForRow(row) {
      return row && this.nodes.get(row.getAttribute('data-tt-id'));
    }

    isBranch(node) {
      return node.row.getAttribute('data-tt-branch') === 'true';
    }

    isExpanded(node) {
      return node.row.classList.contains('expanded');
    }

    toggleBranch(node) {
      if (!node) { return; }
      if (this.isExpanded(node)) {
        this.collapse(node);
      } else {
        this.expand(node);
      }
    }

    expand(node) {
      if (!node || this.isExpanded(node)) { return; }
      this.setExpanded(node, true);
      this.onExpand(node);
    }

    collapse(node) {
      if (!node || !this.isExpanded(node)) { return; }
      this.setExpanded(node, false);
      this.removeChildren(node);
    }

    setExpanded(node, expanded) {
      node.row.classList.toggle('expanded', expanded);
      node.row.classList.toggle('collapsed', !expanded);
      if (node.expander) { // a folder
        node.expander.title = expanded ? 'Collapse' : 'Expand';
        const link = node.row.querySelector('a.ev-link');
        if (link) { link.setAttribute('aria-expanded', expanded); } // an overridden view may not have it
      }
    }

    // All of node's loaded descendants, depth first, in table order
    descendants(node) {
      return node.children.flatMap((child) => [child, ...this.descendants(child)]);
    }

    // Adds rows (loaded from the server) as node's children, right after its row.
    addChildren(node, rows) {
      node.row.after(...rows);
      this.addRows(rows);
    }

    removeChildren(node) {
      for (const child of node.children) {
        this.removeChildren(child);
        child.row.remove();
        this.nodes.delete(child.id);
      }
      node.children = [];
    }

    addRows(rows) {
      for (const row of rows) {
        const id = row.getAttribute('data-tt-id');
        if (id == null) { continue; }

        const parent = this.nodes.get(row.getAttribute('data-tt-parent-id')) || null;
        const node = { id, row, parent, children: [], expander: null };
        if (parent) { parent.children.push(node); }
        this.nodes.set(id, node);

        let depth = 0;
        for (let ancestor = parent; ancestor; ancestor = ancestor.parent) { depth++; }
        row.style.setProperty('--ev-depth', depth); // browse_everything.css indents the row by this

        const indenter = document.createElement('span');
        indenter.className = 'indenter';
        indenter.setAttribute('aria-hidden', 'true');
        row.querySelector('td').prepend(indenter);

        if (this.isBranch(node)) {
          node.expander = document.createElement('a'); // no href, so the keyboard skips it
          node.expander.innerHTML = '&nbsp;';
          indenter.append(node.expander);
          row.classList.add('branch');
        } else {
          row.classList.add('leaf');
        }
        this.setExpanded(node, false);
      }
    }
  }

  // =========================================================================================
  // 3. FileBrowser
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
      this.onClose = null; // set by modal.js: called after the user submits or cancels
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
    // list when it first loads. Normally used only in modal.
    async attach(container, { focusOnLoad } = {}) {
      this.detach();
      this.container = container;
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
      this.refresh({ takeFocus: focusOnLoad });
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
      // Ignore clicks in the file list while it's loading. Our CSS already blocks mouse clicks then,
      // but pressing Enter or Space on a link or checkbox also fires a click event.
      if (this.eventTarget(event, '.ev-browser.loading')) {
        event.preventDefault();
        return;
      }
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
        window.open(el.getAttribute('data-ev-auth-url'));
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

    // Loads or reloads the file list for the provider chosen in the provider <select>. With
    // takeFocus, moves keyboard focus into it.
    async refresh({ takeFocus } = {}) {
      const select = this.find('.ev-providers select');
      if (!select) { return; }

      const url = select.value;
      this.setLoadingIndicator(true);
      try {
        const html = await request(withQuery(url, { accept: this.opts.accept, context: this.opts.context }));
        const files = this.find('.ev-files');
        if (!files || select.value !== url) { return; } // another provider was chosen meanwhile
        // If focus is in the content being replaced, as on a provider's Connect button the user just
        // used, it would be lost, so move it into the new content.
        const hadFocus = files.contains(document.activeElement);
        files.innerHTML = html;
        this.indicateSelected();
        this.setupTable();
        const focusEl = this.find('#provider_auth, #file-list'); // Connect button, or the table
        if ((takeFocus || hadFocus) && focusEl) { focusEl.focus(); }
      } catch (error) {
        if (!(error instanceof RequestError)) { throw error; }
        const files = this.find('.ev-files');
        if (!files || select.value !== url) { return; }
        const message = error.responseText.includes('Refresh token has expired') ?
          'Your session has expired. Please clear your cookies.' : error.responseText;
        files.innerHTML = `<div role="alert">${message}</div>`; // an alert, so screen readers read it out
      } finally {
        this.setLoadingIndicator(false);
      }
    }

    setupTable() {
      const table = this.find('table#file-list');
      this.tree = null;
      if (!table) { return; }
      this.tree = new Tree(table, (node) => this.loadFolder(node));
    }

    // Loads a folder's contents, when the tree expands it
    async loadFolder(node) {
      const tree = this.tree;
      this.setLoadingIndicator(true);
      try {
        const html = await request(withQuery(node.id, { parent: node.id, accept: this.opts.accept, context: this.opts.context }));
        if (this.tree !== tree || !tree.node(node.id)) { return; } // list reloaded meanwhile
        tree.addChildren(node, rowElementsFromTableHtml(html));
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

      const hadFocus = button === document.activeElement;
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
        // Disabling the button while loading made it lose focus
        if (hadFocus && document.activeElement === document.body) { button.focus(); }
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

      // Visually hidden text for screen-readers to announce current status, update with status
      const status = loading ? 'Loading' : 'Finished loading';
      for (const el of container.querySelectorAll('.ev-loading-status')) {
        if (el.textContent !== status) { el.textContent = status; } // only if changed, so it isn't repeated
      }
    }
  }

  // =========================================================================================
  // 4. Public API
  //
  // Containers that show browse-everything inline in the page are set up in one of two ways:
  //   - data attributes: data-browse-everything-inline elements, found by setupPage in section 5
  //   - plain JavaScript: window.BrowseEverything.mount(container, options)
  //
  // Also window.BrowseEverything.refresh(). modal.js adds window.BrowseEverything.bootstrapModal().
  // =========================================================================================

  // The FileBrowser mounted in each container. A WeakMap, not a DOM attribute, so a page restored
  // from the Turbo cache (a copy of the original elements) gets set up again.
  const fileBrowserForContainer = new WeakMap();

  // Shows browse-everything in container: an Element, a selector or a jQuery object.
  //
  // The options are container's data attributes, with any given in options overriding them.
  //
  // If it's already mounted there, calling this with no options leaves it as it is, and with
  // options, even empty ones ({}), replaces it: options and callbacks from before are gone.
  //
  // Returns an object for adding callbacks, .show(fn), .done(fn), .cancel(fn) and .fail(fn),
  // which also has unmount().
  //
  // This is the public BrowseEverything.mount().
  const mount = (container, options) => {
    const el = findElement(container);
    if (!el) { throw new Error(`browse-everything: mount() found no container element for: ${container}`); }

    const existing = fileBrowserForContainer.get(el);
    if (existing && existing.container) {
      if (options == null) { return existing.callbacks; }
      existing.detach();
    }

    const fileBrowser = new FileBrowser(Object.assign({}, el.dataset, options));
    fileBrowser.callbacks.unmount = () => { fileBrowser.detach(); };
    fileBrowserForContainer.set(el, fileBrowser);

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

  // =========================================================================================
  // 5. Page events
  // =========================================================================================

  // Runs fn whenever the page may have new content for us to set up. It can run more than once for
  // the same page (as on a first page load under Turbo or Turbolinks), so fn should skip what's
  // already set up.
  //
  // - DOM ready: a first page load, the only event on a page without Turbo or Turbolinks
  // - turbo:load (Turbo, from Hotwire): a first page load, each Turbo Drive visit, and each
  //   restore from Turbo's cache
  // - turbo:frame-load (Turbo): content loaded into a Turbo Frame, which fires no turbo:load
  // - turbolinks:load (Turbolinks 5): a first page load, each visit, and each cache restore
  // - page:change (Turbolinks Classic, before version 5): the same, for that older version
  const onPageLoad = (fn) => {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else {
      fn();
    }
    for (const name of ['turbo:load', 'turbo:frame-load', 'turbolinks:load', 'page:change']) {
      document.addEventListener(name, fn);
    }
  };

  // Sets up inline containers
  const setupPage = () => {
    // Inline file browsers from a page Turbo or Turbolinks has since replaced
    for (const fileBrowser of attachedFileBrowsers) {
      if (!fileBrowser.container.isConnected) { fileBrowser.detach(); }
    }
    for (const el of document.querySelectorAll('[data-browse-everything-inline]')) {
      if (!fileBrowserForContainer.has(el)) { mount(el); }
    }
  };

  // Logs an error, once, if the page has a button for the modal but modal.js isn't loaded.
  let modalErrorLogged = false;
  const checkForModalFile = () => {
    const check = () => {
      if (modalErrorLogged || BrowseEverything.bootstrapModal) { return; }
      const button = document.querySelector('[data-toggle="browse-everything"]');
      if (!button) { return; }
      modalErrorLogged = true;
      console.error('browse-everything: a data-toggle="browse-everything" button needs ' +
        'browse_everything/modal.js. With Sprockets, load browse_everything/modal instead of ' +
        'browse_everything. With importmap or a bundler, import "browse-everything/modal" too.', button);
    };
    // modal.js always runs after this file, so wait until all the page's scripts have run. If the
    // page had already loaded, wait for the script we're in, which may have modal.js further down.
    if (document.readyState === 'complete') {
      setTimeout(check);
    } else {
      window.addEventListener('load', check);
    }
  };

  Object.assign(BrowseEverything, {
    mount: mount,
    refresh: refreshAll,
    // For modal.js, not a public API
    internals: { FileBrowser, onPageLoad }
  });

  onPageLoad(setupPage);
  onPageLoad(checkForModalFile);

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
