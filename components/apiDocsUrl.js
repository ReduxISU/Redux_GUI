// The Redux API's Swagger page, linked from the About, Help and Contribute pages. Set NEXT_PUBLIC_REDUX_API_DOCS_URL to
// point a deployment at its own API (Redux #143). NEXT_PUBLIC_ vars are inlined at build time, so overriding this
// requires a rebuild. It is a separate setting from REDUX_BASE_URL, which the server reads and which may be an address
// only the server can reach (such as a Docker network name).
const API_DOCS_URL =
  process.env.NEXT_PUBLIC_REDUX_API_DOCS_URL ||
  "https://api.redux.portneuf.cose.isu.edu/swagger/index.html";

export default API_DOCS_URL;
