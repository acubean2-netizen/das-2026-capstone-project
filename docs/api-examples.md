# Build 4 API examples

Start the server with `npm start`, then run these in Windows PowerShell in a second terminal. Run them in order in the same terminal, because later steps use variables from earlier ones. Each example writes its JSON to `body.json` so the quotes are not mangled, and sends it with `curl.exe`.

```powershell
$base = "http://127.0.0.1:3000"
```

```powershell
# 1. Create an event (organizer-1)
Set-Content -Path body.json -Value '{"title":"Lagos Tech Meetup","city":"Lagos","venue":"Yaba Hub","startsAt":"2026-12-20T17:00:00Z"}'
$event = curl.exe -s -X POST "$base/api/events" -H "Content-Type: application/json" -H "x-user-id: organizer-1" --data "@body.json" | ConvertFrom-Json
$event
```

```powershell
# 2. Add a ticket tier
Set-Content -Path body.json -Value '{"name":"General","priceCents":500000,"capacity":100}'
$tier = curl.exe -s -X POST "$base/api/events/$($event.id)/tiers" -H "Content-Type: application/json" -H "x-user-id: organizer-1" --data "@body.json" | ConvertFrom-Json
$tier
```

```powershell
# 3. Publish the event
curl.exe -s -X POST "$base/api/events/$($event.id)/publish" -H "x-user-id: organizer-1"
```

```powershell
# 4. Search, filter and sort published events
curl.exe -s "$base/api/events?q=tech&city=lagos&sortBy=price"
```

```powershell
# 5. Book 2 tickets (ada)
Set-Content -Path body.json -Value ('{"tierId":"' + $tier.id + '","quantity":2}')
$booking = curl.exe -s -X POST "$base/api/bookings" -H "Content-Type: application/json" -H "x-user-id: ada" --data "@body.json" | ConvertFrom-Json
$booking
```

```powershell
# 6. Pay with a declined mock card: PAYMENT_DECLINED, booking stays pending
Set-Content -Path body.json -Value '{"mockCard":"declined"}'
curl.exe -s -X POST "$base/api/bookings/$($booking.reference)/pay" -H "Content-Type: application/json" -H "x-user-id: ada" --data "@body.json"
```

```powershell
# 7. Pay again with a successful mock card: booking becomes paid
Set-Content -Path body.json -Value '{"mockCard":"success"}'
curl.exe -s -X POST "$base/api/bookings/$($booking.reference)/pay" -H "Content-Type: application/json" -H "x-user-id: ada" --data "@body.json"
```

```powershell
# 8. Book once more, cancel it while unpaid, then try to pay it: INVALID_TRANSITION
Set-Content -Path body.json -Value ('{"tierId":"' + $tier.id + '","quantity":1}')
$second = curl.exe -s -X POST "$base/api/bookings" -H "Content-Type: application/json" -H "x-user-id: ada" --data "@body.json" | ConvertFrom-Json
curl.exe -s -X POST "$base/api/bookings/$($second.reference)/cancel" -H "x-user-id: ada"
Set-Content -Path body.json -Value '{"mockCard":"success"}'
curl.exe -s -X POST "$base/api/bookings/$($second.reference)/pay" -H "Content-Type: application/json" -H "x-user-id: ada" --data "@body.json"
```

```powershell
# 9. Clean up
Remove-Item body.json
```
