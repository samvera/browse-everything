Rails.application.routes.draw do
  # For details on the DSL available within this file, see http://guides.rubyonrails.org/routing.html
  mount BrowseEverything::Engine => '/browse'

  # Custom actions we use for feature testing
  root :to => "file_handler#index"
  get '/main', :to => "file_handler#main"
  post '/file', :to => "file_handler#update"

  # Pages using Turbo (Hotwire) instead of Turbolinks
  get '/turbo/main', :to => "turbo#main"
  get '/turbo/other', :to => "turbo#other"
  get '/turbo/frame', :to => "turbo#frame"
  get '/turbo/frame_content', :to => "turbo#frame_content"
end
