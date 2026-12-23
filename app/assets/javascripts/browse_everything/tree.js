// browse-everything's file tree.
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
//
// Internal to browse-everything, not a public API. browse_everything.js requires this file
// and uses it as window.BrowseEverything.Tree. A classic script, like browse_everything.js.
(() => {
  'use strict';

  const BrowseEverything = window.BrowseEverything = window.BrowseEverything || {};
  if (BrowseEverything.Tree) { return; } // already loaded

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
      node.row.classList.replace('collapsed', 'expanded');
      if (node.expander) { node.expander.title = 'Collapse'; }
      this.onExpand(node);
    }

    collapse(node) {
      if (!node || !this.isExpanded(node)) { return; }
      node.row.classList.replace('expanded', 'collapsed');
      if (node.expander) { node.expander.title = 'Expand'; }
      this.removeChildren(node);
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
        row.querySelector('td').prepend(indenter);

        if (this.isBranch(node)) {
          node.expander = document.createElement('a');
          node.expander.href = '#';
          node.expander.title = 'Expand';
          node.expander.innerHTML = '&nbsp;';
          indenter.append(node.expander);
          row.classList.add('branch');
        } else {
          row.classList.add('leaf');
        }
        row.classList.add('collapsed');
      }
    }
  }

  BrowseEverything.Tree = Tree;
})();
