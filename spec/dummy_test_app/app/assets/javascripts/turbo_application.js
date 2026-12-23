// For the dummy app's Turbo pages (app/views/pages/turbo).
// Same stack as turbolinks_application.js, but with Turbo instead of Turbolinks and rails-ujs. Turbo itself
// is loaded by the layout, as an ES module. (Turbo and Turbolinks can't be used on the same page.)

//= require jquery3
//= require bootstrap
//= require browse_everything/modal

// The app's own callbacks for the button on the modal page
document.addEventListener('turbo:load', function() {
  $('#browse-btn').browseEverything()
    .done(function(data) { $('#status').html(data.length.toString() + " items selected") })
    .cancel(function()   { window.alert('Canceled!') });
});
