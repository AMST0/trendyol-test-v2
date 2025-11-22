import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
})

api.interceptors.request.use((config) => {
  return config
})

export async function login(email, password) {
  const { data } = await api.post('/api/auth/login', { email, password })
  return data
}

export async function getPendingOrders(token) {
  const { data } = await api.get('/api/orders/pending', {
    headers: { Authorization: `Bearer ${token}` }
  })
  return data.data
}

export async function approveOrder(id, token) {
  const { data } = await api.post(`/api/orders/approve/${id}`, {}, {
    headers: { Authorization: `Bearer ${token}` }
  })
  return data.data
}

export async function printLabel(id, token) {
  const { data } = await api.post(`/api/orders/print/${id}`, {}, {
    headers: { Authorization: `Bearer ${token}` }
  })
  return data.data
}
