# Put the dashboards online (one server)

Result: `https://<your address>/staff/sign-in`, where Operations and Admin staff sign in from anywhere. One server runs
the dashboards, the API, PostgreSQL, Redis, HTTPS and a daily database backup. The phone app can use the same address later.

**What the server needs:** a Linux VPS or cloud server (Ubuntu 22.04 or 24.04) with root/sudo access, 2 GB RAM or more
and 20 GB disk or more, with ports 80 and 443 open. Shared hosting (cPanel, public_html) cannot run the API or the database.

## 1. Point the domain at the server
In your domain's DNS add an **A record**: name `dashboard`, value = the server's public IP address.
No domain yet? Skip this. The setup turns the IP address into a free https address (through sslip.io), good for a trial.

## 2. Copy your laptop's data (optional)
Skip this to start with an empty database. To bring your accounts, drivers and vehicles along, run on the laptop:

    pg_dump "postgresql://postgres:PASSWORD@127.0.0.1:5432/YOUR_DB" --schema=public --no-owner --no-acl -f af.sql

`YOUR_DB` is the name at the end of `AF_DATABASE_URL` in `backend\.env`. This file holds patient data and password
hashes: do not send it in chat or e-mail. Test bookings come along too, so an empty start is cleaner for real use.

## 3. Upload and run
From the laptop (PowerShell), with your server's IP address:

    scp ambulance-first-project-2026-12-24-v5.zip root@SERVER_IP:
    ssh root@SERVER_IP

On the server:

    apt update && apt install -y unzip curl
    curl -fsSL https://get.docker.com | sh
    mkdir -p /opt/ambulance-first && unzip ambulance-first-project-2026-12-24-v5.zip -d /opt/ambulance-first
    cd /opt/ambulance-first/deploy/server
    bash setup.sh

If you made `af.sql`, copy it before `bash setup.sh`:
`scp af.sql root@SERVER_IP:/opt/ambulance-first/deploy/server/import/af.sql`. Uploaded documents (`backend\storage` on the
laptop) can go to `import/storage` in the same way. Delete `import/af.sql` from the server afterwards.

The setup asks for the domain or IP address. With an empty database it also asks for the first admin's name and e-mail,
then prints a **one-time password**. Save it: you choose your own at first sign-in. The last line shows the live address.

## 4. After it is live
1. Sign in and create the staff accounts in Admin > Staff. The screen shows each one-time password.
2. For password-reset e-mails, fill in the e-mail lines in `api.env`, then run `docker compose up -d`.
3. Before real daily use, set a Google Maps server key in `api.env`: the free map servers do not allow production traffic.
4. Copy `backups/` to another place regularly. Backups on the same server do not help if that server is lost.

## Everyday commands (in `deploy/server`)
| Need | Command |
|---|---|
| Update to new code | unzip the new version over the old folder, then `bash setup.sh` (saves a database copy first) |
| Is it running? | `docker compose ps` |
| API errors | `docker compose logs --tail 100 api` |
| HTTPS problems | `docker compose logs --tail 100 web` |
| Restore a backup | `docker compose stop api`, then `docker compose exec -T db pg_restore -U postgres -d ambulance_first --clean --if-exists < backups/FILE.dump`, then `bash setup.sh` |

Never delete `.env` (it holds the database password) and never run `docker compose down -v` (it deletes the database).
For several servers and heavy traffic, see `deploy/README.md`.
