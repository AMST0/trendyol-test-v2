import React from 'react'

export default function OrderCard({ order }) {
  if (!order) return null
  const firstLine = order.lines?.[0]
  return (
    <div className="bg-card border border-white/10 rounded-xl p-6">
      <div className="flex items-start gap-4">
        <div className="w-40 h-40 bg-white/5 rounded-md flex items-center justify-center text-white/40">
          IMG
        </div>
        <div className="flex-1">
          <div className="flex items-center justify-between">
            <div className="text-lg font-semibold">#{order.orderNumber}</div>
            <div className="text-sm opacity-70">{new Date(order.orderDate).toLocaleString('tr-TR')}</div>
          </div>
          <div className="mt-2 text-xl">{firstLine?.productName || 'Ürün'}</div>
          <div className="opacity-80">Adet: {firstLine?.quantity || 1}</div>
          <div className="opacity-80">Müşteri: {order.customer?.firstName} {order.customer?.lastName}</div>
          <div className="mt-3 text-sm opacity-70">Enter: Onayla • Space: Yazdır</div>
        </div>
      </div>
    </div>
  )
}
