# BrowseEverything

Code:
[![Gem Version](https://badge.fury.io/rb/browse-everything.png)](http://badge.fury.io/rb/browse-everything)
[![CI](https://github.com/samvera/browse-everything/actions/workflows/ci.yml/badge.svg)](https://github.com/samvera/browse-everything/actions/workflows/ci.yml)

Docs:
[![Contribution Guidelines](http://img.shields.io/badge/CONTRIBUTING-Guidelines-blue.svg)](./CONTRIBUTING.md)
[![Apache 2.0 License](http://img.shields.io/badge/APACHE2-license-blue.svg)](./LICENSE.txt)

Community Support: [![Samvera Community Slack](https://img.shields.io/badge/samvera-slack-blueviolet)](http://slack.samvera.org/)

# What is BrowseEverything?

This Gem allows your rails application to access user files from cloud storage.
Currently there are drivers implemented for [Dropbox](http://www.dropbox.com),
[Google Drive](http://drive.google.com),
[Box](http://www.box.com), [Amazon S3](https://aws.amazon.com/s3/), [Sharepoint](https://www.microsoft.com/en-us/microsoft-365/sharepoint/collaboration)
and a server-side directory share.

The gem uses [OAuth](http://oauth.net/) to connect to a user's account and
generate a list of single use urls that your application can then use to
download the files.

**This gem does not depend on hydra-head**

## Technical Debt/Legacy warning

This project has been receiving very limited maintenance for at least 2-4 years
now  -- just enough to keep it working for present users. Caution is indicated in
considering adoption for new projects.

### Known issues (Nov 2024)

* The S3 local file system adapters are known working. It's not clear if any other
adapters are working properly -- or if the browse_everything architecture as is
is sufficient to support OAuth2 integration flows that may be required to get them
working.

### Possible path to a revived gem

If there are interest and resources, assuming a major version release.

* Figure out what adapters actually work, drop those that don't work from the gem.
  * Possibly find adapters in PR's or forks that work and can be added.

* Testing overhaul
  * Adapters have their network communication with cloud mocked for good reason,
    but that makes them false negative and unreliable at detecting breakage.
  * Testing is done with an in-repo Rails app instead of engine_cart, which
    is probably reasonable, but that makes it harder to really test integration
    with differnet rails versions or test the installer works, as Rails has had
    churn in JS.  go back to engine_cart, or consider [combustion](https://github.com/pat/combustion)

## Product Owner & Maintenance

`browse-everything` was a Core Component of the Samvera Community. Given a decline in available labor required for maintenance, this project no longer has a dedicated Product Owner. The documentation for what this means can be found [here](http://samvera.github.io/core_components.html#requirements-for-a-core-component).

### Product Owner

**Vacant**

_Until a Product Owner has been identified, we ask that you please direct all requests for support, bug reports, and general questions to the [`#dev` Channel on the Samvera Slack](https://samvera.slack.com/app_redirect?channel=dev)._

# Getting Started

## Supported Ruby Releases
Currently, the following releases of Ruby are tested:
- 3.3
- 3.2
- 3.1

## Supported Rails Releases
The supported Rail releases follow those specified by [the security policy of the Rails Community](https://rubyonrails.org/security/).  As is the case with the supported Ruby releases, it is recommended that one upgrades from any Rails release no longer receiving security updates.
- 8.0
- 7.2
- 7.1
- 7.0
- 6.1

## Installation

Add this line to your application's Gemfile:

    gem 'browse-everything'

Then run:

    $ bundle
    $ rails g browse_everything:install

The generator adds the browse-everything engine to your routes, at `/browse`, and creates
_config/browse_everything_providers.yml_.

Then [load the CSS and JavaScript](#css-and-js-asset-setup),
[configure your providers](#configuring-providers), and
[put browse-everything on a page](#putting-browse-everything-on-the-page).

## CSS and JS Asset Setup

You can show browse-everything inline in your page, or in a modal. Inline has no dependencies. The modal needs
Bootstrap's JavaScript: Bootstrap 5, or Bootstrap 3 or 4 with jQuery.

### JavaScript with Sprockets

In `app/assets/javascripts/application.js`:

```javascript
//= require browse_everything

// Only for the modal. You can leave out jQuery with Bootstrap 5.
//= require jquery3
//= require bootstrap
//= require browse_everything/modal
```

`jquery3` and `bootstrap` here are from the [jquery-rails](https://github.com/rails/jquery-rails) and
[bootstrap](https://github.com/twbs/bootstrap-rubygem) gems.

If your app minifies JavaScript with Uglifier, switch to [terser](https://github.com/ahorek/terser-ruby), or
use `Uglifier.new(harmony: true)`. browse-everything uses ES2017 syntax, which Uglifier can't read by default.

### JavaScript with importmap-rails

In `app/javascript/application.js`:

```javascript
import "browse-everything"

// Only for the modal
import "bootstrap"
import "browse-everything/modal"
```

The gem adds the pins for browse-everything. You need your own for Bootstrap, and for Popper, which it uses.
If Bootstrap is an ES module, such as `bootstrap.esm.js`, also set `window.bootstrap`, as in the next section.

### JavaScript with esbuild, Vite or another bundler

As well as the gem, install the npm package from GitHub, using the tag for your version of the gem:

    $ npm install github:samvera/browse-everything#v2.0.0

With pnpm, Bun or Yarn 1, use `add` in place of `install`. With Yarn 2 or later, it's
`yarn add browse-everything@github:samvera/browse-everything#v2.0.0`.

Then, in your main JavaScript file:

```javascript
import "browse-everything"

// Only for the modal
import * as bootstrap from "bootstrap"
import "browse-everything/modal"
window.bootstrap = bootstrap; // where browse-everything looks for it
```

When you update the gem, update the package too. If the version tag in your `package.json` doesn't match the
gem, browse-everything logs a warning when your app starts. You can change that in `config/application.rb`:

```ruby
config.browse_everything.npm_version_mismatch = :raise # or :ignore. The default is :warn
```

### jQuery with importmap or a bundler

If you use Bootstrap 3 or 4, or our jQuery plugin, `window.jQuery` has to be set before
`browse-everything/modal` loads. Imports run before the rest of a file, so set it in a file of its own, and
import that first:

```javascript
// jquery_global.js
import jQuery from "jquery"
window.jQuery = window.$ = jQuery;
```

### CSS

It's one plain CSS file, the same with or without Bootstrap. Load it in your layout:

```erb
<%= stylesheet_link_tag "browse_everything" %>
```

Or in your app's own CSS, in one of these ways:

| In | Add |
|----|-----|
| a Sass file | `@import "browse_everything";` |
| a CSS file, with Sprockets | `*= require browse_everything` |
| JavaScript, with a bundler | `import "browse-everything/browse_everything.css"` |

(esbuild puts CSS imported in `application.js` in `application.css`. If your app already has a file with that
name, load ours in your layout instead.)

It only does layout. Buttons, links and menus look the way they do in the rest of your app. Without Bootstrap,
you may want to style them, using these classes:

- `ev-button`: every button, along with `ev-button--primary` (Submit and Connect) or `ev-button--danger`
  (Cancel)
- `ev-select`: the provider menu
- `ev-link`: file and folder names

### Migrating CSS from 1.x

Replace `@import "browse_everything/browse_everything_bootstrap3"` or
`@import "browse_everything/browse_everything_bootstrap4"` with `@import "browse_everything"`.

If your app has a `browse_everything.scss`, generated by an old version of browse-everything, delete it, and
put the import in your main Sass file. It has the same name as our file, so your app would load it in place of
ours.

## Configuring Providers

Providers are the places your users can choose files from. Set them up in
_config/browse_everything_providers.yml_, which the generator creates with commented-out examples.

Cloud providers need API keys, which you get from the provider. For each provider's settings, see
[Configuring browse-everything](https://github.com/samvera/browse-everything/wiki/Configuring-browse-everything)
in the wiki.

The `file_system` provider shows a folder on your server:

```yaml
file_system:
  home: /path/to/a/folder
```

**Change this before you deploy.** The generator sets `home` to your app's own folder, so users could choose any
file in it, including your app's configuration.

### Dropbox and Box

These drivers depend on gems that are no longer maintained, so you have to add the gems yourself. The drivers
need more work to be fully supported again.

| | Add to your Gemfile | Add to `config/application.rb` | More information |
|-|-|-|-|
| Dropbox | `gem 'dropbox_api', '>= 0.1.20'` | `require 'browse_everything/driver/dropbox'` | dropbox_api [needs the old `oauth2` 1.x](https://github.com/Jesus/dropbox_api/issues/96). See [#448](https://github.com/samvera/browse-everything/pull/448). |
| Box | `gem 'ruby-box'` | `require 'browse_everything/driver/box'` | [ruby-box](https://github.com/attachmentsme/ruby-box) should probably be replaced with [boxr](https://github.com/cburnette/boxr). See unfinished work in [#185](https://github.com/samvera/browse-everything/pull/185). |

## Putting browse-everything on the Page

You can set up the modal, or browse-everything inline, with data attributes or with JavaScript. Use JavaScript
if you want [callbacks](#options-and-callbacks), such as to show the user what they chose.

Either way, the files the user selects are added to a form in your page, as hidden fields. Your app
[receives them](#the-results-data-structure) when the user submits that form.

### In a Bootstrap modal

**With data attributes**, on a button:

```erb
<%= form_with url: "/works", id: "work-form" do |f| %>
  <button type="button" data-toggle="browse-everything" data-route="<%= browse_everything_engine.root_path %>"
    data-target="#work-form">Choose files</button>
  <%= f.submit "Save" %>
<% end %>
```

**With JavaScript**, for `<button type="button" id="browse">`:

```javascript
// With Turbo, use "turbo:load" instead
document.addEventListener("DOMContentLoaded", () => {
  const button = document.getElementById("browse");
  if (!button) { return; } // not on this page

  BrowseEverything.bootstrapModal(button, { route: "/browse", target: "#work-form" })
    .done((files) => { console.log(files.map((file) => file.file_name)); })
    .cancel(() => { console.log("cancelled"); });
});
```

Or with our jQuery plugin, `$("#browse").browseEverything(options)`, which takes the same options and
callbacks. See [JavaScript Methods](https://github.com/samvera/browse-everything/wiki/JavaScript-Methods).

#### If browse-everything can't find your Bootstrap, or picks the wrong one

It looks for Bootstrap 5 in `window.bootstrap`, then for Bootstrap 3 or 4 in `window.jQuery`, when the user
clicks the button. If yours isn't there, or your page has more than one, pass in the one to use, as `bootstrap`
(Bootstrap 5) or `jQuery` (Bootstrap 3 or 4):

```javascript
import * as bootstrap from "bootstrap"

BrowseEverything.bootstrapModal(button, { route: "/browse", target: "#work-form", bootstrap: bootstrap });
```

Buttons set up with only data attributes can't be given these options. For those, set `window.bootstrap` or
`window.jQuery` instead.

### Inline

**With data attributes**, on any element that isn't inside a form (browse-everything has forms of its own):

```erb
<div data-browse-everything-inline data-route="<%= browse_everything_engine.root_path %>"
  data-target="#work-form"></div>

<%= form_with url: "/works", id: "work-form" do |f| %>
  <%= f.submit "Save" %>
<% end %>
```

**With JavaScript**, for `<div id="browser"></div>`:

```javascript
// With Turbo, use "turbo:load" instead
document.addEventListener("DOMContentLoaded", () => {
  if (!document.getElementById("browser")) { return; } // not on this page

  BrowseEverything.mount("#browser", { route: "/browse", target: "#work-form" })
    .done((files) => { console.log(files.map((file) => file.file_name)); });
});
```

browse-everything stays on the page after the user submits or cancels, so they can choose more files. To
remove it, call `unmount()` on what `mount()` returned. You can also call `mount(element)` on an element set up
with data attributes, to add callbacks to it or unmount it.

### Options and Callbacks

| Name            | Type            | Default         | Description |
|-----------------|-----------------|-----------------|----------------------------------------------------------------|
| route           | path (required) | ''              | The base route of the browse-everything engine.                |
| target          | selector, element or jQuery object | null | A form to add the selected files to, as hidden fields.         |
| context         | text            | null            | App-specific context information (passed with each request)    |
| accept          | MIME mask       | */*             | A list of acceptable MIME types to browse (e.g., 'video/*')    |
| bootstrap       | object          | `window.bootstrap` | Modal only: the Bootstrap 5 to use, [if it isn't found](#if-browse-everything-cant-find-your-bootstrap-or-picks-the-wrong-one). |
| jQuery          | function        | `window.jQuery` | Modal only: the jQuery to use, with Bootstrap 3 or 4 loaded, [if it isn't found](#if-browse-everything-cant-find-your-bootstrap-or-picks-the-wrong-one). |

The first four can also be data attributes: `data-route`, `data-target`, `data-context` and `data-accept`.
Options passed in JavaScript override them, one by one.

If the user selects files more than once before submitting the `target` form, each selection is added to the
ones before.

| Callback                             | Called when |
|--------------------------------------|-------------|
| `show()`                             | The file browser has loaded. |
| `done(files)`                        | The user submits their selection. `files` is described in [The Results](#the-results-data-structure). |
| `cancel()`                           | The user cancels. |
| `fail(status, error, responseText)`  | Submitting the selection fails or, inline, the file browser can't be loaded. |

### The `ev` prefix

browse-everything's own names start with `ev`, for "ev"erything, so they don't clash with your app's
or Bootstrap's. That includes CSS classes (`ev-root`, `ev-browser`, `ev-files`), data attributes
(`data-ev-location`), and custom events (`ev.refresh`). It's handy to know when styling the browser or
overriding its views.

The `ev.refresh` event, fired on `document`, reloads the file list, in an open modal or inline. The
OAuth popup fires it once the user has connected a provider, and your app can fire it too, either as
`document.dispatchEvent(new CustomEvent('ev.refresh'))` or with jQuery as
`$(document).trigger('ev.refresh')`.

## Using the Selected Files

### The Results (Data Structure)

browse-everything returns a JSON data structure consisting of an array of URL specifications. Each URL specification
is a plain object with the following properties:

| Property           | Description |
|--------------------|--------------------------------------------------------------------------------------|
| url                | The URL of the selected remote file. |
| auth_header        | Any headers that need to be added to the request in order to access the remote file. |
| expires            | The expiration date/time of the specified URL. |
| file_name          | The base name (filename.ext) of the selected file.                                   |

For example, after picking two files from Dropbox, the `files` passed to the `.done()` callback looks like this:
```json
[
  {
    "url": "https://dl.dropbox.com/fake/filepicker-demo.txt.txt",
    "expires": "2014-03-31T20:37:36.214Z",
    "file_name": "filepicker-demo.txt.txt"
  }, {
    "url": "https://dl.dropbox.com/fake/Getting%20Started.pdf",
    "expires": "2014-03-31T20:37:36.731Z",
    "file_name": "Getting Started.pdf"
  }
]
```
With a `target`, the same results are added to the target form as hidden fields. When the user submits that form, the params look like this:
```ruby
"selected_files" => {
  "0"=>{
    "url"=>"https://dl.dropbox.com/fake/filepicker-demo.txt.txt",
    "expires"=>"2014-03-31T20:37:36.214Z",
    "file_name"=>"filepicker-demo.txt.txt"
  },
  "1"=>{
    "url"=>"https://dl.dropbox.com/fake/Getting%20Started.pdf",
    "expires"=>"2014-03-31T20:37:36.731Z",
    "file_name"=>"Getting Started.pdf"
  }
}
```

### Retrieving Files

The `BrowseEverything::Retriever` class has two methods, `#retrieve` and `#download`, that
can be used to retrieve selected content. `#retrieve` streams the file by yielding it, chunk
by chunk, to a block, while `#download` saves it to a local file.

Given the above response data:

```ruby
retriever = BrowseEverything::Retriever.new
download_spec = params['selected_files']['1']

# Retrieve the file, yielding each chunk to a block
retriever.retrieve(download_spec) do |chunk, retrieved, total|
  # do something with the `chunk` of data received, and/or
  # display some progress using `retrieved` and `total` bytes.
end

# Download the file. If `target_file` isn't specified, the
# retriever will create a tempfile and return the name.
retriever.download(download_spec, target_file) do |filename, retrieved, total|
  # The block is still useful for showing progress, but the
  # first argument is the filename instead of a chunk of data.
end
```

## Examples

See the pages in `spec/dummy_test_app/app/views/pages` for example uses. You can also run `rake app:generate` to
create a fully-functioning demo app in `spec/internal` (though you will have to create
`spec/internal/config/browse_everything.providers.yml` file with your own configuration info.)

## Development Testing

This is a Rails Engine which is tested using an in-repo "dummy" app, in the style of skeletons
generated by `rails plugin new --full`.

### Rails utilities

This gives you Rails-provided tools you can run in project home dir, like: `./bin/rails console`, `./bin/rails server` (to start the dummy app in dev mode), `bundle exec rake db:drop db:create db:migrate` (db management in dummy app).

### Test suite

Full CI/test suite may be executed with the following invocation:

```bash
bundle exec rake
```

Or individually, `bundle exec rubocop`, `bundle exec rspec`.

The specs for browse-everything as an npm package aren't included, because they need Node. To run them:

```bash
(cd spec/dummy_test_app && npm run build)
bundle exec rspec --tag npm_package
```

Run `npm run build` again after changing the JavaScript or CSS.

The version in `package.json` has to match the one in `lib/browse_everything/version.rb`. A spec checks it.

### Testing with different versions of dependencies

You can test with different versions of rails by setting ENV variable `RAILS_VERSION` to a specific version like `"6.1.2"` or `"7.0.0"`, perhaps by `export RAILS_ENV=7.0.0` to set it in your shell session.

After changing `RAILS_VERSION` you may have to run `rm Gemfile.lock` and `bundle install` again. If you get a `Bundler could not find compatible versions...` error, for instance.

# Help

The Samvera community is here to help. Please see our [support guide](./SUPPORT.md).

# Acknowledgments

This software has been developed by and is brought to you by the Samvera community.  Learn more at the
[Samvera website](http://samvera.org/).

![Samvera Logo](https://wiki.duraspace.org/download/thumbnails/87459292/samvera-fall-font2-200w.png?version=1&modificationDate=1498550535816&api=v2)
