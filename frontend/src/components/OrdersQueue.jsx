import React from 'react'
import OrderCard from './OrderCard'

export default function OrdersQueue({ orders = [], onApprove, onReprint }) {
  const current = orders[0]
  return (
    <div className="space-y-4">
      <OrderCard order={current} />
      <div className="flex gap-2">
        <button onClick={onApprove} className="px-4 py-2 rounded bg-green-600 hover:bg-green-700">Onayla (Enter)</button>
        <button onClick={onReprint} className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-700">Yazdır (Space)</button>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {orders.slice(1, 9).map((o) => (
          <div key={o.id} className="bg-card border border-white/10 rounded p-3 text-sm opacity-80">
            <div className="font-mono">#{o.orderNumber}</div>
            <div>{o.lines?.[0]?.productName}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
