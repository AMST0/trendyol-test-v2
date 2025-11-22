import React, { useState } from 'react'
import { login } from '../api/client'

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('admin@example.com')
  const [password, setPassword] = useState('admin123')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await login(email, password)
      onLogin(res.token)
    } catch (e) {
      setError(e?.response?.data?.message || 'Giriş başarısız')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen grid place-items-center bg-bg text-text">
      <form onSubmit={submit} className="bg-card border border-white/10 rounded-xl p-6 w-96 space-y-3">
        <h2 className="text-xl font-semibold">Admin Girişi</h2>
        {error && <div className="text-red-400 text-sm">{error}</div>}
        <div>
          <label className="text-sm opacity-70">Email</label>
          <input value={email} onChange={e => setEmail(e.target.value)} className="w-full mt-1 px-3 py-2 rounded bg-white/10 outline-none" />
        </div>
        <div>
          <label className="text-sm opacity-70">Şifre</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} className="w-full mt-1 px-3 py-2 rounded bg-white/10 outline-none" />
        </div>
        <button disabled={loading} className="w-full px-4 py-2 rounded bg-green-600 hover:bg-green-700 disabled:opacity-50">
          {loading ? 'Giriş yapılıyor...' : 'Giriş Yap'}
        </button>
      </form>
    </div>
  )
}
