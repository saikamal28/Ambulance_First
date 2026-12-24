# Test on phones over mobile data (Cloudflare quick tunnel)

For local testing only. While the tunnel is open, anyone who has its address can reach your backend, so use test
bookings, share the address only with your testers, and close the tunnel window when you finish.

## 1. Once, on the laptop
In PowerShell:

    winget install --id Cloudflare.cloudflared

Close PowerShell and open it again so the command is found.

## 2. Each time you test
1. Start the project as usual, from the project folder:

       powershell -ExecutionPolicy Bypass -File scripts\windows\start-all.ps1

2. Open http://localhost:8000/health in the laptop's browser. It must show `{"status":"ok"}`.
3. In a second PowerShell window:

       cloudflared tunnel --url http://127.0.0.1:8000

4. Copy the `https://<some-words>.trycloudflare.com` address it prints. Keep both windows open and stop the laptop
   from sleeping. A new address is made every time you restart the tunnel.
5. Open `<that address>/health` on a phone with Wi-Fi off. It must also show `{"status":"ok"}`.

If the tunnel gives errors and you have used cloudflared before, rename `config.yml` in `%USERPROFILE%\.cloudflared`.

The dashboard needs no change. Open it on the laptop at http://localhost:5173/staff/sign-in.

## 3. Install the app
Uninstall any older Ambulance First app from both phones first (a build signed by another computer cannot update it),
then install the new APK.

## 4. Paste the address in the app (both phones)
1. Open the app. If you are signed in, sign out, so you see the "Welcome back" screen.
2. Scroll to the bottom and tap **Server: http://192.168.0.162:8000 · Change**.
3. In the **Server address** box, clear the **Address** field and paste the `https://...trycloudflare.com` address.
4. Tap **Check and save**. You should see "Connected to https://...".
5. Sign in.

The app remembers the address. When you restart the tunnel, sign out and repeat these steps with the new address.
**Use default** goes back to `http://192.168.0.162:8000` for testing on your own Wi-Fi.

## 5. Moving driver test
Phone A is the driver, phone B is the customer. Turn Wi-Fi off on both.

1. **Driver:** sign in and go **ON DUTY**. Allow location and notifications. A notification "Ambulance First: you are on
   duty" must stay at the top of the phone. Set the app's battery use to "Unrestricted" (Android Settings > Apps):
   Xiaomi, Oppo, Vivo, Realme and Samsung phones can otherwise stop it.
2. **Customer:** sign in and book an ambulance.
3. **Laptop:** in Operations, verify the booking and send the quote. **Customer:** accept it.
4. **Laptop:** allocate the ambulance linked to that driver. **Driver:** tap **Accept & Navigate**.
5. **Customer:** open the booking and tap **Track Live Vehicle**.
6. **Driver:** drive or walk at least 300 m. A passenger should hold the phone, not the driver.

| Check | Pass |
|---|---|
| Driver moving, app open | The ambulance moves on the customer's map and the label says "Live" |
| Driver locks the screen for 2 minutes while moving | The ambulance keeps moving |
| Driver opens Google Maps while moving | The ambulance keeps moving |
| Driver turns mobile data off for 1 minute, then on | "Updated ... ago" or "Last seen ..." shows, then it catches up |
| Operations > Active Trips on the laptop | The position changes there too |

A phone lying still sends new positions less often, so test while moving.
