# frozen_string_literal: true

# The pages our feature specs visit. Each one is just a view, in a folder named for the JavaScript
# it's loaded with (see layouts/application.html.erb), and its URL matches its location:
# /turbo/modal shows app/views/pages/turbo/modal.html.erb. To add a page, add a view.
#
#   turbolinks: Turbolinks, jQuery and Bootstrap
#   turbo:      Turbo (Hotwire), jQuery and Bootstrap
#   plain:      only browse-everything, with no Bootstrap JavaScript or CSS
class PagesController < ApplicationController
  def show
    render "pages/#{params[:js_stack]}/#{params[:page]}"
  end

  # Where the pages' forms are submitted. Shows the selected files the server received.
  def submit
    render json: params[:selected_files].to_json
  end
end
