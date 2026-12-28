import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 10000,
})

const TOKEN_KEY = 'sweety_token'
export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

api.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Turn every failure into an Error whose message is safe to show on screen.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    let message = 'Something went wrong. Please try again.'
    if (error.response?.data?.message) message = error.response.data.message
    else if (error.code === 'ECONNABORTED') message = 'The request took too long. Please try again.'
    else if (!error.response) message = 'Cannot reach the Sweety server. Check that the backend is running.'

    const friendly = new Error(message)
    friendly.status = error.response?.status
    // An expired or invalid session on a private call: tell the app to log out.
    const isAuthAttempt = /\/auth\/(login|signup)$/.test(error.config?.url || '')
    if (friendly.status === 401 && !isAuthAttempt) window.dispatchEvent(new Event('sweety:unauthorized'))
    return Promise.reject(friendly)
  },
)

export const signup = (payload) => api.post('/auth/signup', payload).then((r) => r.data.data)
export const login = (payload) => api.post('/auth/login', payload).then((r) => r.data.data)
export const getMe = () => api.get('/auth/me').then((r) => r.data.data.user)

export const createReading = (payload) => api.post('/readings', payload).then((r) => r.data)
export const updateReading = (id, payload) => api.put(`/readings/${id}`, payload).then((r) => r.data)
export const deleteReading = (id) => api.delete(`/readings/${id}`).then((r) => r.data)
export const listReadings = (page = 1, limit = 10) =>
  api.get('/readings', { params: { page, limit } }).then((r) => r.data.data)

export const getReport = (type, date) =>
  api.get(`/reports/${type}`, { params: { date } }).then((r) => r.data.data.report)

export default api
