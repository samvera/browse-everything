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

## Certain drivers needing maintenance require extra setup

Certain drivers need additional development work if they are to be fully
supported again, and for now require extra opt-in setup.

### Dropbox

The driver has a dependency on unmaintained dropbox_api gem with it's [own
dependency on old unmaintained `oauth2` 1.x](https://github.com/Jesus/dropbox_api/issues/96), so requires some opt-in setup and configuration. https://github.com/samvera/browse-everything/pull/448

* Add `dropbox_api, '>= 0.1.20'` to your Gemfile.
* Add `require 'browse_everything/driver/dropbox'` to a startup file, eg
  `config/application.rb`.

### Box.com

The driver uses unmaintained [ruby-box](https://github.com/attachmentsme/ruby-box)
gem, which should probably be replaced with [boxr](https://github.com/cburnette/boxr).
See unfinished work at https://github.com/samvera/browse-everything/pull/185

* Add `ruby-box` to your Gemfile.
* Add `require 'browse_everything/driver/box'` to a startup file, eg
  `config/application.rb`.


## Technical Debt/Legacy warning

This project has been receiving very limited maintenance for at least 2-4 years
now  -- just enough to keep it working for present users. Caution is indicated in
considering adoption for new projects.

### Known issues (Nov 2024)

* The S3 local file system adapters are known working. It's not clear if any other
adapters are working properly -- or if the browse_everything architecture as is
is sufficient to support OAuth2 integration flows that may be required to get them
working.

* CSS and Javascript were both written for use with sprockets asset pipeline, and are
currently only tested with sprockets -- even in Rails 8, where `rails new` cannot
generate a sprockets using app.
  * For use with Rails 8, you could consider adding sprockets to your app manually,
    or copying browse_everything JS and CSS assets into your local app and including
    them that way. The browse_everything installer is not capable of doing this
    in an automated fashion.

* Good news: The `bootstrap4` CSS is tentatively demonstrated working with bootstrap 5
too.

### Possible path to a revived gem

If there are interest and resources, assuming a major version release.

* Make the JS useable by either `importmap-rails` or an npm-based rails JS bundler.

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

And then execute:

    $ bundle

Or install it yourself as:

    $ gem install browse-everything

## Configuring the gem in your host app

After installing the gem, run the generator

    $ rails g browse_everything:install

This generator will set up the _config/browse_everything_providers.yml_ file and add the browse-everything engine to your application's routes.

If you prefer not to use the generator, or need info on how to set up providers in the browse_everything_providers.yml, use the info on [Configuring browse-everything](https://github.com/samvera/browse-everything/wiki/Configuring-browse-everything).

Browse-everything depends on bootstrap, it can work with bootstrap 3 or bootstrap 4.

### CSS

**For bootstrap3 support**, your app should include the [bootstrap-sass](https://github.com/twbs/bootstrap-sass) gem in it's Gemfile, and following the install directions for bootstrap-sass, should have `@import 'bootstrap-sprockets'` and `@import 'bootstrap'` in it's application.scss. After those lines, add `@import "browse_everything/browse_everything_bootstrap3";` to your application.scss.

**For bootstrap4 support**, your app should include the [bootstrap](https://github.com/twbs/bootstrap-rubygem) gem in it's Gemfile, and following the install directions for that gem should have `@import "bootstrap";` in it's application.scss. After that line, add `@import 'browse_everything/browse_everything_bootstrap4'` to your application.scss.

### Javascript

browse-everything's JavaScript is plain JavaScript, with no dependencies of its own. It opens in a
Bootstrap modal, using whichever version of Bootstrap's JavaScript your app loads: Bootstrap 3, 4 or 5.
Bootstrap 3 and 4's modal needs jQuery; Bootstrap 5's doesn't.

In `app/assets/javascripts/application.js`, load Bootstrap's JavaScript (and jQuery, for Bootstrap 3
or 4) first, then browse_everything. For example, with Bootstrap 4 from the
[bootstrap](https://github.com/twbs/bootstrap-rubygem) gem and jQuery from
[jquery-rails](https://github.com/rails/jquery-rails):

```javascript
//= require jquery3
//= require bootstrap
//= require browse_everything
```

With Bootstrap 5 and no jQuery, you can leave out the `jquery3` line. Use
`BrowseEverything.bootstrapModal(button, options)` in place of `$(button).browseEverything(options)`.

browse_everything no longer loads Bootstrap's JavaScript for you, as it did before 2.0.

If jQuery is on the page, load it before browse_everything, so that `$(el).browseEverything()` is
available.

The JavaScript uses ES2017 syntax (classes, arrow functions, `async`/`await`). If your app minifies
JavaScript with Uglifier (`config.assets.js_compressor = :uglifier`), switch to the
[terser](https://github.com/ahorek/terser-ruby) gem (`:terser`), or use
`Uglifier.new(harmony: true)`; Uglifier's default mode only reads ES5.

### Migration CSS inclusion from pre-1.0

If your app has installed a previous version of browse-everything, you may have a generated file at `./app/assets/stylesheets/browse_everything.scss`, which has a line in it `@import "browse_everything/browse_everything";`.  That import should no longer be used; it can be changed to `@import "browse_everything/browse_everything_bootstrap3"` instead.

However, we also recommend merging the contents of this file into your main `application.scss` file, as documented in the current install instructions. With the separate generated file with bootstrap imports, you may likely be including bootstrap CSS in your generated CSS bundle twice, if you also have that import in your main application.scss already.

## Usage

### Adding Providers
In order to connect to a provider like [Dropbox](http://www.dropbox.com),
[Google Drive](http://drive.google.com), or
[Box](http://www.box.com), you must provide API keys in _config/browse_everything_providers.yml_.  For info on how to edit this file, see [Configuring browse-everything](https://github.com/samvera/browse-everything/wiki/Configuring-browse-everything)

### Views

browse-everything opens from a button on your page, which you set up in one of two ways:

- **Data attributes:** add `data-toggle="browse-everything"` to the button, and browse-everything sets
  it up when the page loads. No JavaScript to write.
- **JavaScript:** call `.browseEverything()` on the button yourself. Only this style gives you
  callbacks, such as when the user selects files or cancels.

Either way, the button takes these options. As data attributes, they're `data-route`, `data-target`,
`data-context` and `data-accept`.

| Name            | Type            | Default         | Description |
|-----------------|-----------------|-----------------|----------------------------------------------------------------|
| route           | path (required) | ''              | The base route of the browse-everything engine.                |
| target          | selector, element or jQuery object | null | A form to add the selected files to, as hidden fields.         |
| context         | text            | null            | App-specific context information (passed with each request)    |
| accept          | MIME mask       | */*             | A list of acceptable MIME types to browse (e.g., 'video/*')    |

With a `target`, the selected files are added to that form as hidden fields, which post back to Rails
as the array described in [The Results](#the-results-data-structure).

#### Init via Data attributes

```erb
<button type="button" data-toggle="browse-everything" data-route="<%= browse_everything_engine.root_path %>"
  data-target="#myForm" class="btn btn-large btn-success">Browse!</button>
```

#### Init via JavaScript

Call `.browseEverything()` once the page has loaded, and optionally chain on any callbacks you want:

```javascript
$(function() {
  $('#browse').browseEverything({ route: "/browse", target: "#myForm" })
    .done(function(data) { /* data: the selected files, see The Results below */ })
    .cancel(function() { /* the user cancelled */ });
});
```

| Callback                             | Called when |
|--------------------------------------|-------------|
| `show()`                             | The dialog opens. |
| `done(data)`                         | The user submits their selection. |
| `cancel()`                           | The user cancels. |
| `fail(status, error, responseText)`  | Submitting the selection fails. |

Without jQuery, call `BrowseEverything.bootstrapModal(button, options)` instead, which returns the same
callbacks object:

```javascript
BrowseEverything.bootstrapModal(document.getElementById('browse'), { route: "/browse", target: "#myForm" })
  .done(function(data) { /* ... */ });
```

You can also give the options as data attributes on the button (without `data-toggle`) and call
`.browseEverything()` with no arguments. That's handy when an option comes from a Rails helper, like
`data-route="<%= browse_everything_engine.root_path %>"`.

See [JavaScript Methods](https://github.com/samvera/browse-everything/wiki/JavaScript-Methods) for more.

#### The `ev` prefix

browse-everything's own names start with `ev`, for "ev"erything, so they don't clash with your app's
or Bootstrap's. That includes CSS classes (`ev-browser`, `ev-files`, `ev-submit`), data attributes
(`data-ev-location`), and custom events (`ev.refresh`). It's handy to know when styling the browser or
overriding its views.

The `ev.refresh` event, fired on `document`, reloads the open browser's file list. The OAuth popup
fires it once the user has connected a provider, and your app can fire it too, either as
`document.dispatchEvent(new CustomEvent('ev.refresh'))` or with jQuery as
`$(document).trigger('ev.refresh')`.

### The Results (Data Structure)

browse-everything returns a JSON data structure consisting of an array of URL specifications. Each URL specification
is a plain object with the following properties:

| Property           | Description |
|--------------------|--------------------------------------------------------------------------------------|
| url                | The URL of the selected remote file. |
| auth_header        | Any headers that need to be added to the request in order to access the remote file. |
| expires            | The expiration date/time of the specified URL. |
| file_name          | The base name (filename.ext) of the selected file.                                   |

For example, after picking two files from Dropbox, the `data` passed to the `.done()` callback looks like this:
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

### Examples

See `spec/support/app/views/file_handler/index.html` for an example use case. You can also run `rake app:generate` to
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

### Testing with different versions of dependencies

You can test with different versions of rails by setting ENV variable `RAILS_VERSION` to a specific version like `"6.1.2"` or `"7.0.0"`, perhaps by `export RAILS_ENV=7.0.0` to set it in your shell session.

After changing `RAILS_VERSION` you may have to run `rm Gemfile.lock` and `bundle install` again. If you get a `Bundler could not find compatible versions...` error, for instance.

# Help

The Samvera community is here to help. Please see our [support guide](./SUPPORT.md).

# Acknowledgments

This software has been developed by and is brought to you by the Samvera community.  Learn more at the
[Samvera website](http://samvera.org/).

![Samvera Logo](https://wiki.duraspace.org/download/thumbnails/87459292/samvera-fall-font2-200w.png?version=1&modificationDate=1498550535816&api=v2)
