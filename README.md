# Trendyol Sipariş Otomasyon Sistemi

Tam entegre Frontend + Backend çözüm: Trendyol siparişleri, otomatik yazdırma, ENTER/Space ile hızlı işleme, WebSocket bildirimleri.

## Özellikler
- Webhook + polling (fallback)
- Socket.io real-time
- PrintNode ile ZPL yazdırma (opsiyonel QZ Tray)
- JSON dosya DB (opsiyonel SQLite)
- JWT admin login

## Kurulum

1) .env ayarlarını yapın (aşağıdaki örneği kopyalayın):

```bash
copy .env.example .env
```

2) Bağımlılıkları kurun:

```powershell
npm run setup
```

3) Geliştirme:

```powershell
npm run dev
```

- Backend: http://localhost:3000
- Frontend: http://localhost:5173

## API Örnekleri
- GET /api/orders/pending
- POST /api/orders/approve/:id
- POST /api/orders/print/:id
- POST /webhook/trendyol
- POST /api/auth/login
- GET /api/stats

## Postman Collection
`.postman_collection.json` dosyası bu istekleri içerir. Import edip kullanın.

## Webhook (ngrok)
Public URL için ngrok kullanın:

```powershell
# Windows PowerShell
choco install ngrok -y
ngrok http 3000
```

Ngrok URL'ini Trendyol webhook ayarına girin: `https://<ngrok-id>.ngrok.io/webhook/trendyol`

## PrintNode
- PRINTNODE_API_KEY ve PRINTER_ID .env içinde ayarlanmalı.
- Test: backend POST `/api/orders/print/:id`

## Klavye Kısayolları
- Enter: mevcut siparişi onayla
- Space: etiketi yeniden yazdır

## Notlar
- Webhook gelirse polling durdurulabilir (`STOP_POLLING_ON_WEBHOOK=true`).
- Ürün görselleri mock (IMG placeholder) kullanır.
