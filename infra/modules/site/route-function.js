// CloudFront Function (cloudfront-js-2.0) on viewer requests to the static site.
// The static export writes /workout as workout.html; S3 has no notion of routes.
// Paths with a file extension pass through; a known route maps to its .html
// file, but the admin page is sent on to its own address (admin.tf); anything
// else is served 404.html. Attached to the site behaviour only,
// so API responses are never rewritten.
//
// main.tf substitutes the routes in routes.json, as { "/path": true }, and the
// admin page's address, or null, for the placeholders below.
var routes = ROUTE_TABLE
var adminAddress = ADMIN_ADDRESS

function handler(event) {
  var request = event.request
  var uri = request.uri
  var name = uri.slice(uri.lastIndexOf('/') + 1)
  if (name.indexOf('.') !== -1) return request

  var route = uri.length > 1 && uri.endsWith('/') ? uri.slice(0, -1) : uri
  if (route === '/admin' && adminAddress !== null) {
    return {
      statusCode: 302,
      statusDescription: 'Found',
      headers: { location: { value: adminAddress } },
    }
  }
  if (route === '/') {
    request.uri = '/index.html'
  } else if (routes[route] === true) {
    request.uri = route + '.html'
  } else {
    request.uri = '/404.html'
  }
  return request
}
