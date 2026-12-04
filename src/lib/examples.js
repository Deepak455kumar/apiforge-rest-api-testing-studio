import { blankRequest } from './request.js'
import { DEFAULT_SETTINGS } from './storage.js'

const API = 'https://jsonplaceholder.typicode.com'
const jsonBody = JSON.stringify({
  title: 'New Post',
  body: 'This is a sample post created from APIForge.',
  userId: 1,
}, null, 2)
const row = (id, key, value, description) => ({ id, key, value, description, enabled: true })
const status = expected => ({ id: 'status', type: 'status', path: '', expected })
const hasId = { id: 'exists-id', type: 'exists', path: 'id', expected: '' }
const sample = (id, name, path, options = {}) => ({ ...blankRequest(), id, name, url: API + path, ...options })
const singleUser = sample('get-user', 'Get User by ID', '/users/1', {
  params: [row('expand', '_expand', 'company', 'Include related company data')],
  headers: [row('accept', 'Accept', 'application/json', 'Request a JSON response')],
  assertions: [status('200'), hasId],
})
const posts = sample('get-posts', 'Get All Posts', '/posts')
const singlePost = sample('get-post', 'Get Single Post', '/posts/1', { assertions: [status('200'), hasId] })
const create = sample('create-post', 'Create Post', '/posts', { method: 'POST', body: jsonBody, assertions: [status('201'), hasId] })
const filter = sample('filter-posts', 'Filter Posts by User', '/posts', { params: [row('user-id', 'userId', '1', 'Filter by user ID')] })
const head = sample('head-post', 'Inspect Post Headers', '/posts/1', { method: 'HEAD', assertions: [status('200')] })

export const initialRequest = singleUser
export const seedWorkspace = {
  settings: DEFAULT_SETTINGS,
  history: [],
  collections: [
    { id: 'samples', name: 'Sample APIs', requests: [posts, singlePost, create] },
    { id: 'users', name: 'Users', requests: [singleUser, sample('get-users', 'Get All Users', '/users')] },
    { id: 'posts', name: 'Post Operations', requests: [
      filter,
      sample('replace-post', 'Replace Post', '/posts/1', { method: 'PUT', body: jsonBody }),
      sample('edit-post', 'Update Post Title', '/posts/1', { method: 'PATCH', body: '{\n  "title": "Updated title"\n}' }),
      sample('delete-post', 'Delete Post', '/posts/1', { method: 'DELETE' }),
    ] },
    { id: 'http', name: 'HTTP Examples', requests: [head, sample('options-post', 'Inspect API Options', '/posts', { method: 'OPTIONS' })] },
  ],
}

export const lessons = [
  { title: 'What is an API?', text: 'An API gives one application a defined way to request information or actions from another.', example: 'Request a user record from JSONPlaceholder and inspect the JSON it sends back.', request: singleUser },
  { title: 'REST basics', text: 'A REST API organizes resources under URLs. A collection URL can list resources and a resource URL can select one record.', example: 'Compare /posts with /posts/1. This example requests one post.', request: singlePost },
  { title: 'HTTP methods', text: 'GET reads a resource, POST creates or submits data, PUT replaces, PATCH updates part of a resource, and DELETE asks to remove it.', example: 'Send a POST to the testing service. It returns a sample creation result.', request: create },
  { title: 'Status codes', text: 'HTTP status codes describe the result of a request. A 2xx usually means success, 4xx indicates a client-side request issue, and 5xx signals a server issue.', example: 'Request a nonexistent post and inspect the 404 response.', request: sample(null, 'Missing Post', '/posts/999999', { assertions: [status('404')] }) },
  { title: 'Query parameters', text: 'Query parameters are key–value pairs after the question mark. APIs often use them to filter, sort, or paginate results.', example: 'Set userId to 1, then change it and send the example again.', request: filter },
  { title: 'Headers', text: 'Headers carry metadata. Accept describes the response formats a client prefers and Content-Type describes the format of a message body.', example: 'Use HEAD to inspect the metadata for a post without reading a response body.', request: head },
  { title: 'JSON', text: 'JSON represents objects, arrays, strings, numbers, booleans, and null. Object keys and strings use double quotes.', example: 'Read one post and inspect its id, title, and body properties.', request: singlePost },
  { title: 'Request bodies', text: 'A body carries data with a request. The Content-Type header tells the API how to interpret those bytes.', example: 'Edit the example JSON, format it, and send it to the sample posts endpoint.', request: create },
  { title: 'Authentication concepts', text: 'Some APIs identify a caller using an Authorization header or an API key. Credentials should come from a trusted source and be kept private.', example: 'Open a public endpoint and inspect the Headers tab. This example works with a public endpoint and includes zero credentials.', request: singleUser },
  { title: 'CORS', text: 'Cross-origin resource sharing controls whether a page can read a response from another origin. The destination API controls which origins and headers it allows.', example: 'Send a cross-origin request to a public example API and inspect the headers exposed to JavaScript.', request: posts },
]
