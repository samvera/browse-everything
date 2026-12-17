# frozen_string_literal: true

# Pages using Turbo (Hotwire) instead of Turbolinks. No action methods needed: Rails renders
# app/views/turbo/<action>.html.erb for each route.
class TurboController < ApplicationController
  layout 'turbo'
end
