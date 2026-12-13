<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy the STOCKTINE app

This contains everything you need to run your app locally.

This app runs locally with Node.js.

## Run Locally

**Prerequisites:** Node.js 20.19+ or 22.12+ and a MongoDB database


1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env`, then set `MONGODB_URI`, a private, randomly generated `JWT_SECRET` (at least 32 characters), and `ADMIN_USERNAME` / `ADMIN_PASSWORD`. Never commit `.env`.
3. Check types and build the frontend:
   `npm run lint && npm run build`
4. Run the app:
   `npm run dev`

## Deploy Publicly on Render

1. Push this project to a GitHub repository.
2. In Render, choose **New +** -> **Blueprint** and select the repository.
3. Set `MONGODB_URI`, `JWT_SECRET`, `ADMIN_USERNAME`, and a unique `ADMIN_PASSWORD` in the Render environment. Use a unique random JWT secret of at least 32 characters and an admin password of at least 12 characters.
4. Render will run type checks and build the frontend before starting the server.

Login uses an eight-hour JWT in an HttpOnly cookie. Roles are loaded from MongoDB. Existing plaintext passwords in MongoDB are hashed the next time the backend starts.

The private, unlinked admin portal is at `/control-room`. Admin credentials are configured only through environment variables; the dashboard uses a separate 30-minute HttpOnly session and shows aggregate business totals. The route is not linked in app navigation, but its URL is not a security control. Use a unique password of at least 12 characters in production. For local demos, set the requested demo credentials in the ignored `.env` file only; never use demo credentials on a public deployment.

The admin portal also lists paid-plan businesses, manages UPI/payee and plan prices, reviews plan activation requests, and can ban or unban accounts. Banning a business owner blocks that owner's staff logins too. Paid-plan customers scan a locally generated UPI QR, submit the UPI transaction reference, and remain on their current plan until an admin verifies the payment in the merchant account and approves the request. This is manual verification, not an automatic payment gateway or bank reconciliation. Lower-tier changes cannot take effect during an active paid term; approved subscriptions expire at their stored renewal date and then fall back to the free plan.
