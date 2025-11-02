INSTRUCTIONS (automated)
1. This project was sanitized: any Telegram token found was replaced with the placeholder BOT_TOKEN_PLACEHOLDER.
2. DO NOT store real tokens in source files. Instead, set environment variable BOT_TOKEN in your Render (or hosting) settings.
3. To run on Render:
   - Ensure package.json is at project root.
   - Add Environment Variable: Key = BOT_TOKEN, Value = <your_real_token_here>
   - Deploy. After deploy, set webhook:
     https://api.telegram.org/bot<YOUR_TOKEN>/setWebhook?url=https://<YOUR_RENDER_URL>/webhook
4. If you need me to re-insert the token locally, do it yourself or follow the README.
