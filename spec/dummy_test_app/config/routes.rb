Rails.application.routes.draw do
  # For details on the DSL available within this file, see http://guides.rubyonrails.org/routing.html
  mount BrowseEverything::Engine => '/browse'

  # Pages for feature testing: /turbo/modal shows app/views/pages/turbo/modal.html.erb. See
  # PagesController.
  root to: 'pages#show', js_stack: 'turbolinks', page: 'index'
  get '/:js_stack/:page', to: 'pages#show', constraints: { js_stack: /turbolinks|turbo|plain|bundled/ }
  post '/file', to: 'pages#submit'
end
