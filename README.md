Mini Torts Bot

How to deploy (Render):

1. Create an account on https://render.com
2. Create a new Web Service (Node)
3. Connect GitHub or upload this project as a repo (or use Deploy from Disk)
4. Set Environment Variables:
   - BOT_TOKEN = <your bot token from BotFather>
   - ADMIN_ID = <your Telegram numeric user id>
   - PROVIDER_TOKEN = <optional: provider token for Telegram Payments>

5. Deploy. The bot runs and will accept orders via Telegram.

Manual payment flow:
- The bot supports manual payments. It will show card number and QR link from config.json (payment.card and payment.qr).
- After paying manually, the customer should send a screenshot/photo of the payment in chat.
- The admin will receive the photo and can confirm the order using /orders and status buttons.

Notes:
- Replace placeholders in config.json with real values.
- For real online payments, obtain a provider token and set PROVIDER_TOKEN.
