KaringPOS (karingpos.shop) is a custom-built, enterprise-grade Point of Sale (POS) and inventory management platform designed to handle multi-terminal retail operations, supermarkets, and service-based businesses.

Here is a breakdown of what makes KaringPOS tick:

1. Key Capabilities & Features
Multi-Terminal Checkout & Speed: Engineered for quick billing at checkout counters, with native support for USB/Bluetooth barcode scanners, ESC/POS thermal receipt printers, and cash drawers.

Offline Resilience: Built with background data-syncing mechanisms so cashiers can continue processing sales during internet blips or power fluctuations without losing transaction logs.

Payment Integrations: Configured for local payment workflows, including M-Pesa Express (STK Push), mobile money, card terminals, and cash management.

Inventory & Multi-Store Control: Provides real-time stock deduction, low-stock notifications, multi-branch transfers, and purchase order tracking across warehouses.

Financial Analytics & Reporting: Interactive owner/manager dashboards for tracking daily revenue, top-selling SKUs, cashier performance, and audit trails.

2. System Architecture & Tech Stack
Frontend: Built with React 19 / Next.js, Tailwind CSS, and TypeScript for a fast, responsive user interface.

Backend: Microservices architecture using Go / Python (FastAPI) / Node.js with WebSockets for real-time terminal synchronization.

Database & Caching: Powered by PostgreSQL for ACID-compliant ledger storage and Redis for high-speed caching and session handling.

Deployment & DevOps: Fully containerized via Docker and Kubernetes with automated CI/CD pipelines.

## 3. Local Development & M-PESA Testing (PayHero Integration)

KaringPOS uses PayHero for M-PESA STK Push processing with a dual confirmation mechanism:
1. **Asynchronous Webhook Callback**: PayHero sends a POST request to `PAYHERO_CALLBACK_URL` upon payment completion.
2. **Synchronous Polling Fallback**: The POS interface queries `/api/mpesa/status` every 4 seconds (for up to 90 seconds). The backend checks internal transaction records and, if still pending, queries the PayHero transaction lookup endpoint using both the transaction reference and the POS external reference (`KE-XXXX`).

### Testing Webhook Callbacks Locally with ngrok
Because PayHero's servers cannot send webhooks directly to `http://localhost:3000`, configure an HTTPS tunnel for local webhook testing:

1. Start your local server:
   ```bash
   npm run dev
   ```
2. Start an ngrok tunnel to port 3000:
   ```bash
   ngrok http 3000
   ```
3. Copy the forwarding HTTPS URL (e.g., `https://abc123-your-tunnel.ngrok-free.app`).
4. Update `PAYHERO_CALLBACK_URL` in your `.env`:
   ```bash
   PAYHERO_CALLBACK_URL=https://abc123-your-tunnel.ngrok-free.app/api/mpesa-callback
   ```
5. Restart your local server or restart the dev process to reload `.env`.

*Note: Even without an active ngrok tunnel on localhost, the POS polling fallback will successfully confirm payments and deduct inventory by reconciling directly with PayHero's transactions API.*

