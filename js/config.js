// Global API configuration for remote backend hosting.
// Set API_BASE_URL to your deployed backend host URL.
// Example:
// window.API_BASE_URL = 'https://your-backend-host.onrender.com';
// Leave it blank to use relative paths for local development.

// Remote backend deployment URL for GitHub Pages frontend
window.API_BASE_URL = 'https://amruth-bar-qr.onrender.com';

window.apiUrl = function (path) {
  if (!path.startsWith('/')) {
    path = '/' + path;
  }
  if (!window.API_BASE_URL) {
    return path;
  }
  return window.API_BASE_URL.replace(/\/+$/, '') + path;
};
