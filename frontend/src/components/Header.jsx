import React from 'react'

export default function Header({ muted, setMuted, connected, onLogout }) {
  return (
    <header className="w-full bg-card border-b border-white/10">
      <div className="max-w-6xl mx-auto p-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className={`w-3 h-3 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`} />
          <h1 className="text-xl font-semibold">Sipariş İşleme Paneli</h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setMuted(!muted)} className="px-3 py-1 rounded bg-white/10 hover:bg-white/20">
            {muted ? 'Sesi Aç' : 'Sesi Kapat'}
          </button>
          <button onClick={onLogout} className="px-3 py-1 rounded bg-red-600 hover:bg-red-700">Çıkış</button>
        </div>
      </div>
    </header>
  )
}
