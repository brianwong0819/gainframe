// CloudFront Function (cloudfront-js-2.0) on viewer requests to the admin
// page's own address (admin.tf, ADR-0014). It has one page: any other address,
// the root included, leads to it, so an icon on a home screen cannot open
// anything else. The app's pages and its service worker, which are in the same
// bucket, are not served here.
function handler(event) {
  var request = event.request
  var uri = request.uri
  if (uri === '/admin') {
    request.uri = '/admin.html'
    return request
  }
  var name = uri.slice(uri.lastIndexOf('/') + 1)
  if (name.indexOf('.') !== -1 && !name.endsWith('.html') && uri !== '/sw.js') return request
  return {
    statusCode: 302,
    statusDescription: 'Found',
    headers: { location: { value: '/admin' } },
  }
}
