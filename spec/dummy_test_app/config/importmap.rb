# For the dummy app's Turbo pages (app/views/pages/turbo). browse-everything's own pins,
# "browse-everything" and "browse-everything/modal", come from the gem.

pin "turbo_application"
pin "@hotwired/turbo-rails", to: "turbo.min.js"

# From the bootstrap gem, and the popper_js gem it depends on
pin "popper", to: "popper.js"
pin "bootstrap", to: "bootstrap.min.js"
