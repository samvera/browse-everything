# frozen_string_literal: true

# The pages our feature specs visit. Each one is just a view, in a folder named for the JavaScript
# it's loaded with (see layouts/application.html.erb), and its URL matches its location:
# /turbo/modal shows app/views/pages/turbo/modal.html.erb. To add a page, add a view.
#
#   turbolinks: Turbolinks, jQuery and Bootstrap, loaded with Sprockets. Keep this one on Sprockets, so
#               that apps using Sprockets stay tested.
#   turbo:      Turbo (Hotwire) and Bootstrap, loaded with importmap-rails, with no jQuery
#   plain:      only browse-everything, loaded with Sprockets, with no Bootstrap JavaScript or CSS
#   bundled:    browse-everything and Bootstrap, installed with npm and bundled with esbuild, the way
#               jsbundling-rails does it. Run `npm run build` in the dummy app first, to create the
#               bundle. Tested by the specs tagged :npm_package.
class PagesController < ApplicationController
  def show
    render "pages/#{params[:js_stack]}/#{params[:page]}"
  end

  # Where the pages' forms are submitted. Shows the selected files the server received.
  def submit
    render json: params[:selected_files].to_json
  end
end
