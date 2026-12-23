// For the dummy app's Turbolinks pages (app/views/pages/turbolinks).
// Turbolinks needs rails-ujs.

//= require rails-ujs
//= require turbolinks

// Bootstrap for the modal, and jQuery for our jQuery plugin, used below
//= require jquery3
//= require bootstrap
//= require browse_everything/modal

// The app's own callbacks for the button on the modal page
document.addEventListener('turbolinks:load', function() {
  $('#browse-btn').browseEverything()
    .done(function(data) { $('#status').html(data.length.toString() + " items selected") })
    .cancel(function()   { window.alert('Canceled!') });
});
