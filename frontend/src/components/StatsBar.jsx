import React from 'react'

export default function StatsBar({ stats = {}, queueCount = 0 }) {
  const { pending = 0, processed = 0, today = 0, last7Days = 0, total = 0 } = stats
  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      <Stat label="Kuyruk" value={queueCount} />
      <Stat label="Bekleyen" value={pending} />
      <Stat label="İşlenen" value={processed} />
      <Stat label="Bugün" value={today} />
      <Stat label="7 Gün" value={last7Days} />
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div className="bg-card border border-white/10 rounded p-3 text-center">
      <div className="text-2xl font-bold text-accent">{value}</div>
      <div className="text-xs opacity-70">{label}</div>
    </div>
  )
}
