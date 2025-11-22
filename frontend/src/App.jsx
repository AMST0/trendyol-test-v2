import React, { useEffect, useMemo, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import Header from './components/Header'
import OrdersQueue from './components/OrdersQueue'
import StatsBar from './components/StatsBar'
import Login from './components/Login'
import { getPendingOrders, approveOrder, printLabel } from './api/client'

const socketUrl = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000'

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '')
  const [orders, setOrders] = useState([])
  const [stats, setStats] = useState({})
  const [muted, setMuted] = useState(false)
  const [connected, setConnected] = useState(false)
  const audioRef = useRef(null)

  const socket = useMemo(() => io(socketUrl, { transports: ['websocket'] }), [])

  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=')
    }
  }, [])

  useEffect(() => {
    socket.on('connect', () => setConnected(true))
    socket.on('disconnect', () => setConnected(false))

    socket.on('newOrderReceived', ({ order, message }) => {
      setOrders((prev) => [order, ...prev])
      if (!muted) {
        try { audioRef.current?.play?.() } catch {}
      }
      // simple popup
      const el = document.createElement('div')
      el.textContent = 'Yeni Sipariş Geldi: ' + order.orderNumber
      el.className = 'fixed top-4 right-4 bg-green-600 text-white px-4 py-2 rounded shadow z-50'
      document.body.appendChild(el)
      setTimeout(() => el.remove(), 3000)
    })

    socket.on('statsUpdate', (s) => setStats(s))

    return () => {
      socket.off('connect')
      socket.off('disconnect')
      socket.off('newOrderReceived')
      socket.off('statsUpdate')
      socket.disconnect()
    }
  }, [socket, muted])

  useEffect(() => {
    if (!token) return
    load()
  }, [token])

  async function load() {
    try {
      const data = await getPendingOrders(token)
      setOrders(data)
    } catch (e) {
      console.error(e)
    }
  }

  function onLogout() {
    setToken('')
    localStorage.removeItem('token')
  }

  async function handleApproveCurrent() {
    if (!orders.length) return
    const current = orders[0]
    try {
      await approveOrder(current.id, token)
      setOrders((prev) => prev.slice(1))
    } catch (e) {
      console.error(e)
    }
  }

  async function handleReprintCurrent() {
    if (!orders.length) return
    const current = orders[0]
    try {
      await printLabel(current.id, token)
    } catch (e) {
      console.error(e)
    }
  }

  useEffect(() => {
    const handler = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
      if (e.code === 'Enter') {
        e.preventDefault()
        handleApproveCurrent()
      } else if (e.code === 'Space') {
        e.preventDefault()
        handleReprintCurrent()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [orders, token])

  if (!token) {
    return <Login onLogin={(t) => { setToken(t); localStorage.setItem('token', t) }} />
  }

  return (
    <div className="min-h-screen bg-bg text-text">
      <Header muted={muted} setMuted={setMuted} connected={connected} onLogout={onLogout} />
      <div className="max-w-6xl mx-auto p-4 space-y-4">
        <StatsBar stats={stats} queueCount={orders.length} />
        <OrdersQueue orders={orders} onApprove={handleApproveCurrent} onReprint={handleReprintCurrent} />
      </div>
    </div>
  )
}
